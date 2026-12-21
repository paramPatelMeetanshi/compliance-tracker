import express from 'express';
import cors from 'cors';
import { today, addDays, addYears, endOfMonth, applyWorkRules, delayDays, isPending, isActiveCompany, dscExpiringBy, bothInactive, stabilityDueBy, pendingRegistrations, makeLookups } from './rules.js';
import { dashboardGrid, SECTIONS } from './metrics.js';
import * as store from './store.js';

let db;
const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (msg, status = 400) => { throw new HttpError(status, msg); };
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------------------------------------------------------------------------------- gate + load + auth
const PASS = process.env.DEMO_PASSCODE || '';
// On Vercel the disk is read-only: without a Redis database nothing could be saved, so say so clearly.
const storageMissing = !!process.env.VERCEL && store.driver === 'file';
app.get('/api/gate', (_q, res) => res.json({ required: !!PASS, storage: store.driver, storageMissing }));
app.use('/api', (req, res, next) => (req.path === '/gate' || !PASS || req.header('x-passcode') === PASS ? next() : res.status(401).json({ error: 'passcode' })));
app.use('/api', (_req, res, next) => (storageMissing ? res.status(503).json({ error: 'storage', message: 'No database is connected. In Vercel open Storage, add Upstash Redis and connect it to this project, then redeploy.' }) : next()));
app.use('/api', h(async (_req, _res, next) => { db = await store.load(); next(); }));
app.post('/api/gate/check', (_q, res) => res.json({ ok: true }));
app.get('/api/users', (_q, res) => res.json(db.users.filter((u) => u.active).map(({ id, name, role }) => ({ id, name, role }))));
app.use('/api', (req, res, next) => {
  req.user = db.users.find((u) => u.id === Number(req.header('x-user-id')) && u.active);
  return req.user ? next() : res.status(401).json({ error: 'Please sign in.' });
});
const adminOnly = (req, _res, next) => (req.user.role === 'admin' ? next() : next(new HttpError(403, 'Only the owner can change this.')));

// ---------------------------------------------------------------------------------- helpers
const now = () => new Date().toISOString();
const nextId = (arr) => arr.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1;
const lab = (k, code) => db.lookups[k]?.options.find((o) => o.code === code)?.label || code || '—';
const company = (id) => db.companies.find((c) => c.id === Number(id));
const cname = (id) => { const c = company(id); return c ? c.name || `File #${c.fileNo}` : 'a company'; };
const uname = (id) => db.users.find((u) => u.id === id)?.name || 'Someone';
const visibleCompanies = (u) => (u.role === 'admin' ? db.companies : db.companies.filter((c) => c.assignedTo === u.id));
const canSee = (u, id) => u.role === 'admin' || company(id)?.assignedTo === u.id;
const admins = () => db.users.filter((u) => u.role === 'admin' && u.active);

const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim().replace('::ffff:', '');
const uaOf = (req) => String(req.headers['user-agent'] || '').slice(0, 90);
function notify(userId, { type, title, body, link }) { db.notifications.unshift({ id: nextId(db.notifications), userId, type, title, body, link, at: now(), read: false }); }
function audit(e) { db.audit.unshift({ id: nextId(db.audit), at: now(), ...e }); }

// Gives companies to one person (or nobody). Logged once with the full before/after list, and the people involved are told.
function assignCompanies(actor, ids, to) {
  const items = [];
  for (const id of ids) { const c = company(id); if (!c || (c.assignedTo ?? null) === to) continue; items.push({ companyId: c.id, from: c.assignedTo ?? null, to }); c.assignedTo = to; }
  if (!items.length) return 0;
  audit({ kind: 'change', userId: actor.id, entity: 'company', companyId: items.length === 1 ? items[0].companyId : null, companyIds: items.map((i) => i.companyId), summary: `Assigned ${items.length} ${items.length === 1 ? 'company' : 'companies'} to ${to ? uname(to) : 'nobody (unassigned)'}`, changes: [], items });
  if (to && to !== actor.id) notify(to, { type: 'assigned', title: `${items.length} ${items.length === 1 ? 'company was' : 'companies were'} assigned to you`, body: items.length === 1 ? cname(items[0].companyId) : `${cname(items[0].companyId)} and ${items.length - 1} more`, link: { page: 'companies', params: {} } });
  const lost = {}; for (const i of items) if (i.from && i.from !== to) lost[i.from] = (lost[i.from] || 0) + 1;
  for (const [uid, n] of Object.entries(lost)) notify(Number(uid), { type: 'unassigned', title: `${n} ${n === 1 ? 'company was' : 'companies were'} taken off your list`, body: to ? `Now assigned to ${uname(to)}` : 'Now unassigned', link: { page: 'companies', params: {} } });
  return items.length;
}

// ---------------------------------------------------------------------------------- change operations
// op = { entity: 'company'|'task'|'claim'|'note'|'register'|'challan', action: 'create'|'update'|'set', id?, data }
const COLL = { company: 'companies', task: 'tasks', claim: 'claims', note: 'notes', register: 'register' };
const WORK = { task: { work: 'compliance_work', status: 'task_status', noun: 'KYC job' }, claim: { work: 'claim_work', status: 'claim_status', noun: 'claim' } };
const findRec = (op) => db[COLL[op.entity]]?.find((x) => x.id === Number(op.id));
const challanRow = (d) => db.challans.find((c) => c.companyId === Number(d.companyId) && c.month === d.month && c.item === d.item);

function companyIdOf(op) {
  if (op.entity === 'company') return op.action === 'create' ? null : Number(op.id);
  if (op.action === 'update') return findRec(op)?.companyId ?? null;
  return op.data.companyId ? Number(op.data.companyId) : null;
}
// A few fields of the record the request is about, so the owner can read the request without opening anything.
const CONTEXT = { company: ['fileNo', 'name', 'assignedTo'], task: ['companyId', 'work', 'details', 'date', 'due'], claim: ['companyId', 'work', 'employee', 'uan', 'due'], note: ['companyId', 'companyName', 'type', 'details', 'date', 'due'] };
function contextOf(op) {
  if (op.entity === 'challan') return { companyId: op.data.companyId, month: op.data.month, item: op.data.item };
  const rec = op.action === 'update' ? findRec(op) : null; if (!rec || !CONTEXT[op.entity]) return {};
  return Object.fromEntries(CONTEXT[op.entity].map((k) => [k, rec[k] ?? null]));
}
function diff(op) {
  const out = [];
  if (op.entity === 'challan') {
    if (op.data.item === 'GOVT_BENEFITS') {
      const from = challanRow(op.data)?.text ?? null;
      const to = (op.data.text || '').trim() || null;
      if (from !== to) out.push({ field: 'text', from, to });
      return out;
    }
    out.push({ field: 'status', from: challanRow(op.data)?.status ?? null, to: op.data.status ?? null }); return out;
  }
  const rec = op.action === 'update' ? findRec(op) : null;
  for (const [k, v] of Object.entries(op.data)) {
    if (k === 'id') continue;
    const from = rec ? rec[k] ?? null : null; const to = v === '' || v === undefined ? null : v;
    if (rec ? JSON.stringify(from) !== JSON.stringify(to) : to !== null && to !== false) out.push({ field: k, from, to });
  }
  return out;
}
function describe(op) {
  const d = op.data;
  switch (op.entity) {
    case 'company': return op.action === 'create' ? `Add company “${d.name || 'New company'}”` : `Edit company “${cname(op.id)}”`;
    case 'task': case 'claim': {
      const w = WORK[op.entity]; const rec = op.action === 'update' ? findRec(op) : null;
      const co = cname(rec ? rec.companyId : d.companyId); const wt = lab(w.work, rec ? d.work || rec.work : d.work);
      if (op.action === 'create') return `Add ${w.noun}: ${wt} for ${co}`;
      return `${db.lookups[w.status]?.options.find((o) => o.code === d.status)?.flag === 'done' ? 'Mark done' : 'Edit'} ${w.noun}: ${wt} for ${co}`;
    }
    case 'register': return `New ${d.direction === 'OUTWARD' ? 'outward' : 'inward'} register entry${d.details ? `: ${d.details}` : ''}${d.companyId ? ` (${cname(d.companyId)})` : ''}`;
    case 'note': {
      const rec = op.action === 'update' ? findRec(op) : null;
      const who = (rec ? rec.companyId : d.companyId) ? cname(rec ? rec.companyId : d.companyId) : (rec ? rec.companyName : d.companyName) || 'General';
      const tp = lab('note_type', rec ? d.type || rec.type : d.type);
      if (op.action === 'create') return `Add note (${tp}) for ${who}`;
      return `${makeLookups(db).flag('note_status', d.status) === 'done' ? 'Mark done' : 'Edit'} note (${tp}) for ${who}`;
    }
    case 'challan': return d.item === 'GOVT_BENEFITS'
      ? `GOVT Benefits ${d.month} for ${cname(d.companyId)}: ${challanRow(d)?.text || '—'} → ${(d.text || '').trim() || '—'}`
      : `${lab('challan_item', d.item)} ${d.month} for ${cname(d.companyId)}: ${lab('challan_status', challanRow(d)?.status)} → ${lab('challan_status', d.status)}`;
    default: return 'Change';
  }
}
function applyOp(op, actorName = null) {
  const { entity, action, data } = op;
  if (entity === 'company') {
    if (action === 'create') {
      const fileNo = Number(data.fileNo) || db.companies.reduce((m, x) => Math.max(m, x.fileNo || 0), 0) + 1;
      if (db.companies.some((x) => x.fileNo === fileNo)) bad(`File no. ${fileNo} is already used by another company.`);
      const c = { ...data, id: nextId(db.companies), fileNo };
      if (c.hp && !c.hpHistory?.length) c.hpHistory = [{ date: today(), from: null, to: c.hp, by: actorName || 'System', at: now() }];
      if (c.employees && !c.workerHistory?.length) c.workerHistory = [{ date: today(), from: null, to: c.employees, by: actorName || 'System', at: now() }];
      db.companies.push(c); return c;
    }
    const c = findRec(op); if (!c) bad('This company no longer exists.', 404);
    const b = { ...data };
    if (b.fileNo !== undefined) { b.fileNo = Number(b.fileNo); if (!b.fileNo || db.companies.some((x) => x.fileNo === b.fileNo && x.id !== c.id)) bad(`File no. ${b.fileNo || ''} is empty or already used by another company.`); }
    const norm = (v) => (v === '' || v === undefined ? null : v);
    if (b.hp !== undefined && norm(b.hp) !== norm(c.hp)) {
      const base = Array.isArray(b.hpHistory) ? b.hpHistory : (c.hpHistory || []);
      b.hpHistory = [{ date: today(), from: norm(c.hp), to: norm(b.hp), by: actorName || 'Admin', at: now() }, ...base];
    }
    if (b.employees !== undefined && norm(b.employees) !== norm(c.employees)) {
      const base = Array.isArray(b.workerHistory) ? b.workerHistory : (c.workerHistory || []);
      b.workerHistory = [{ date: today(), from: norm(c.employees), to: norm(b.employees), by: actorName || 'Admin', at: now() }, ...base];
    }
    return Object.assign(c, b, { id: c.id });
  }
  if (entity === 'task' || entity === 'claim') {
    const coll = db[COLL[entity]];
    if (action === 'create') { const item = applyWorkRules(db, { id: nextId(coll), date: today(), ...data, companyId: Number(data.companyId) }, entity); coll.push(item); return item; }
    const item = findRec(op); if (!item) bad('This item no longer exists.', 404);
    Object.assign(item, data, { id: item.id }); return applyWorkRules(db, item, entity);
  }
  if (entity === 'note') {
    const doneFlag = (st) => makeLookups(db).flag('note_status', st) === 'done';
    if (action === 'create') {
      const item = { id: nextId(db.notes), date: today(), ...data, companyId: data.companyId ? Number(data.companyId) : null };
      if (doneFlag(item.status) && !item.done) item.done = today();
      if (!doneFlag(item.status)) item.done = null;
      db.notes.unshift(item); return item;
    }
    const item = findRec(op); if (!item) bad('This note no longer exists.', 404);
    Object.assign(item, data, { id: item.id, companyId: data.companyId !== undefined ? (data.companyId ? Number(data.companyId) : null) : item.companyId });
    if (doneFlag(item.status) && !item.done) item.done = today();
    if (!doneFlag(item.status)) item.done = null;
    return item;
  }
  if (entity === 'register') {
    const { updateCompany, ...b } = data;
    const r = { id: nextId(db.register), date: today(), ...b, companyId: b.companyId ? Number(b.companyId) : null, price: b.price === '' || b.price == null ? null : Number(b.price) };
    db.register.unshift(r);
    if (updateCompany && r.companyId) {
      const c = company(r.companyId);
      if (c) {
        const where = r.direction === 'INWARD' ? 'IN' : 'OUT';
        if (/DSC/i.test(r.details || '')) {
          c.dscToken = where;
          if (where === 'IN') c.dscInDate = r.date || today();
          else c.dscOutDate = r.date || today();
        } else {
          c.fileLocation = where;
        }
      }
    }
    return r;
  }
  if (entity === 'challan') {
    const row = challanRow(data);
    if (data.item === 'GOVT_BENEFITS') {
      const text = (data.text || '').trim() || null;
      if (row) row.text = text;
      else if (text) db.challans.push({ companyId: Number(data.companyId), month: data.month, item: 'GOVT_BENEFITS', status: null, text });
      return { ok: true };
    }
    const status = data.status || null;
    if (row) row.status = status; else db.challans.push({ companyId: Number(data.companyId), month: data.month, item: data.item, status });
    return { ok: true };
  }
  return bad('Unknown change.');
}
const isNotePending = (n) => makeLookups(db).flag('note_status', n.status) !== 'done';
const decorate = (entity, r) => (entity === 'task' || entity === 'claim' ? { ...r, delay: delayDays(r), pending: isPending(db, r, entity) } : entity === 'note' ? { ...r, delay: delayDays(r), pending: isNotePending(r) } : r);

// Owner: applied at once and written to the activity log.  Employee: stored as a request for the owner to approve.
async function mutate(req, res, op) {
  const u = req.user; const summary = describe(op); const changes = diff(op); const cid = companyIdOf(op);
  if (u.role === 'admin') {
    const before = op.entity === 'company' && op.action === 'update' ? findRec(op)?.assignedTo ?? null : null;
    const out = applyOp(op, u.name);
    if (op.entity === 'company' && op.action === 'update' && op.data.assignedTo !== undefined && (out.assignedTo ?? null) !== before) {
      if (out.assignedTo && out.assignedTo !== u.id) notify(out.assignedTo, { type: 'assigned', title: '1 company was assigned to you', body: cname(out.id), link: { page: 'companies', params: {} } });
      if (before && before !== out.assignedTo) notify(before, { type: 'unassigned', title: '1 company was taken off your list', body: cname(out.id), link: { page: 'companies', params: {} } });
    }
    audit({ kind: 'change', userId: u.id, entity: op.entity, entityId: out?.id ?? op.id ?? null, companyId: cid ?? out?.companyId ?? out?.id ?? null, summary, changes });
    await store.save(db); return res.json(decorate(op.entity, out));
  }
  if (op.entity === 'company' && op.action === 'create') bad('Only the owner can add companies.', 403);
  if (cid && !canSee(u, cid)) bad('You do not have access to this company.', 403);
  if (op.entity === 'company') delete op.data.assignedTo; // only the owner hands a company to someone else
  if (op.action === 'update' && !diff(op).length) { return res.status(200).json({ pending: false, unchanged: true }); }
  const key = op.action === 'create' ? null : `${op.entity}:${op.entity === 'challan' ? `${op.data.companyId}|${op.data.month}|${op.data.item}` : op.id}`;
  let r = key && db.requests.find((x) => x.status === 'pending' && x.createdBy === u.id && x.key === key);
  if (r) { // same employee already has this item waiting: update that request instead of piling up new ones
    r.data = op.entity === 'challan' || op.action === 'create' ? op.data : { ...r.data, ...op.data };
    r.changes = diff({ ...op, data: r.data }); r.summary = describe({ ...op, data: r.data }); r.updatedAt = now();
  } else {
    r = { id: nextId(db.requests), key, entity: op.entity, action: op.action, entityId: op.id != null ? Number(op.id) : null, companyId: cid, summary, data: op.data, changes, status: 'pending', createdBy: u.id, createdAt: now(), context: contextOf(op), decidedBy: null, decidedAt: null, note: null };
    db.requests.unshift(r);
    audit({ kind: 'request', userId: u.id, entity: op.entity, entityId: r.entityId, companyId: cid, summary, changes, requestId: r.id });
    for (const a of admins()) notify(a.id, { type: 'request_new', title: `${u.name} sent a change for approval`, body: summary, link: { page: 'approvals', params: { tab: 'pending' } } });
  }
  await store.save(db);
  res.status(202).json({ pending: true, requestId: r.id });
}

async function decide(admin, id, action, note) {
  const r = db.requests.find((x) => x.id === Number(id));
  if (!r || r.status !== 'pending') bad('This request is no longer waiting for approval.');
  if (action === 'approve') {
    const actor = r.createdBy === admin.id ? admin.name : `${uname(r.createdBy)} (approved by ${admin.name})`;
    const out = applyOp({ entity: r.entity, action: r.action, id: r.entityId, data: r.data }, actor); // throws (and leaves it pending) if it cannot be applied
    r.status = 'approved'; r.appliedId = out?.id ?? null;
  } else { r.status = 'rejected'; }
  r.decidedBy = admin.id; r.decidedAt = now(); r.note = note || null;
  audit({ kind: r.status, userId: admin.id, requestedBy: r.createdBy, entity: r.entity, entityId: r.appliedId ?? r.entityId, companyId: r.companyId ?? (r.entity === 'company' ? r.appliedId : null), summary: r.summary, changes: r.changes, requestId: r.id, note: r.note });
  notify(r.createdBy, { type: `request_${r.status}`, title: r.status === 'approved' ? 'Your change was approved' : 'Your change was rejected', body: r.summary + (r.note ? ` — ${r.note}` : ''), link: { page: 'approvals', params: { tab: r.status } } });
  return r;
}

// ---------------------------------------------------------------------------------- meta / badges / notifications / requests / audit
// sign-in / sign-out / exports are actions too
app.post('/api/session', h(async (req, res) => {
  const event = req.body.event === 'logout' ? 'logout' : 'login';
  audit({ kind: event, userId: req.user.id, summary: `${req.user.name} ${event === 'login' ? 'signed in' : 'signed out'}`, ip: ipOf(req), device: uaOf(req) });
  await store.save(db); res.json({ ok: true });
}));
app.post('/api/audit/event', h(async (req, res) => {
  const summary = String(req.body.summary || '').slice(0, 200); if (!summary) bad('Nothing to log.');
  audit({ kind: 'export', userId: req.user.id, summary, ip: ipOf(req) });
  await store.save(db); res.json({ ok: true });
}));
app.get('/api/meta', (req, res) => res.json({ today: today(), me: req.user, staff: db.users.filter((u) => u.active).map(({ id, name, role }) => ({ id, name, role })), lookups: db.lookups, fieldHelp: db.fieldHelp, schedule: db.schedule, sections: SECTIONS, storage: store.driver }));
app.get('/api/badges', (req, res) => {
  const mine = req.user.role === 'admin' ? db.requests : db.requests.filter((r) => r.createdBy === req.user.id);
  res.json({ unread: db.notifications.filter((n) => n.userId === req.user.id && !n.read).length, pending: mine.filter((r) => r.status === 'pending').length });
});
app.get('/api/notifications', (req, res) => res.json(db.notifications.filter((n) => n.userId === req.user.id).slice(0, 40)));
app.post('/api/notifications/read', h(async (req, res) => {
  const ids = new Set(req.body.ids || []);
  for (const n of db.notifications) if (n.userId === req.user.id && (req.body.all || ids.has(n.id))) n.read = true;
  await store.save(db); res.json({ ok: true });
}));
app.get('/api/requests', (req, res) => {
  let list = req.user.role === 'admin' ? db.requests : db.requests.filter((r) => r.createdBy === req.user.id);
  if (req.query.status && req.query.status !== 'all') list = list.filter((r) => r.status === req.query.status);
  if (req.query.entity) list = list.filter((r) => r.entity === req.query.entity);
  res.json(list.slice(0, 500));
});
app.post('/api/requests/bulk', adminOnly, h(async (req, res) => {
  const done = []; const failed = [];
  for (const id of req.body.ids || []) { try { await decide(req.user, id, req.body.action, req.body.note); done.push(id); } catch (e) { failed.push({ id, error: e.message }); } }
  await store.save(db); res.json({ done, failed });
}));
app.post('/api/requests/:id/approve', adminOnly, h(async (req, res) => { const r = await decide(req.user, req.params.id, 'approve'); await store.save(db); res.json(r); }));
app.post('/api/requests/:id/reject', adminOnly, h(async (req, res) => { const r = await decide(req.user, req.params.id, 'reject', req.body.note); await store.save(db); res.json(r); }));
app.post('/api/requests/:id/cancel', h(async (req, res) => {
  const r = db.requests.find((x) => x.id === Number(req.params.id));
  if (!r || r.createdBy !== req.user.id || r.status !== 'pending') bad('Only your own pending requests can be cancelled.', 403);
  r.status = 'cancelled'; r.decidedAt = now();
  audit({ kind: 'cancelled', userId: req.user.id, requestedBy: r.createdBy, entity: r.entity, entityId: r.entityId, companyId: r.companyId, summary: r.summary, changes: r.changes, requestId: r.id });
  await store.save(db); res.json(r);
}));
app.get('/api/audit', (req, res) => {
  const u = req.user; const cid = req.query.companyId ? Number(req.query.companyId) : null;
  let list = db.audit;
  if (u.role !== 'admin') {
    list = list.map((a) => (a.items ? { ...a, items: a.items.filter((i) => canSee(u, i.companyId)), companyIds: a.companyIds.filter((id) => canSee(u, id)) } : a))
      .filter((a) => a.userId === u.id || a.requestedBy === u.id || (a.companyId && canSee(u, a.companyId)) || (a.companyIds && a.companyIds.length));
  }
  if (cid) list = list.filter((a) => a.companyId === cid || a.companyIds?.includes(cid));
  res.json(list.slice(0, Math.min(Number(req.query.limit) || 400, 1000)));
});

// ---------------------------------------------------------------------------------- companies
app.get('/api/companies', (req, res) => res.json(visibleCompanies(req.user)));
app.post('/api/companies', h((req, res) => mutate(req, res, { entity: 'company', action: 'create', data: req.body })));
app.patch('/api/companies/:id', h((req, res) => {
  if (!canSee(req.user, Number(req.params.id))) bad('You do not have access to this company.', 403);
  return mutate(req, res, { entity: 'company', action: 'update', id: Number(req.params.id), data: req.body });
}));
app.get('/api/dsc', (req, res) => {
  const t = today(), eom = endOfMonth(t), vis = visibleCompanies(req.user); const { flag } = makeLookups(db);
  const tabs = {
    expired: vis.filter((c) => dscExpiringBy(db, c, addDays(t, -1))),
    this_month: vis.filter((c) => dscExpiringBy(db, c, eom) && c.dscValidOn >= t),
    next_30: vis.filter((c) => dscExpiringBy(db, c, addDays(t, 30)) && c.dscValidOn >= t),
    next_90: vis.filter((c) => dscExpiringBy(db, c, addDays(t, 90)) && c.dscValidOn >= t),
    both_inactive: vis.filter((c) => bothInactive(db, c)),
    rejected: vis.filter((c) => c.status && flag('company_status', c.status) !== 'closed' && (c.esign === 'REJECT' || c.dsc === 'REJECT')),
    all: vis.slice(),
  };
  res.json(Object.fromEntries(Object.entries(tabs).map(([k, v]) => [k, v.map((c) => c.id)])));
});

// ---------------------------------------------------------------------------------- tasks & claims
for (const [entity, coll] of [['task', 'tasks'], ['claim', 'claims']]) {
  const list = (u) => db[coll].filter((x) => canSee(u, x.companyId)).map((x) => decorate(entity, x));
  const mask = (u, x) => (entity === 'claim' && u.role !== 'admin' ? { ...x, uanPassword: undefined } : x);
  app.get(`/api/${coll}`, (req, res) => res.json(list(req.user).map((x) => mask(req.user, x))));
  app.post(`/api/${coll}`, h((req, res) => {
    if (!req.body.companyId || !req.body.work) bad('Choose a company and a work type first.');
    return mutate(req, res, { entity, action: 'create', data: { ...req.body, companyId: Number(req.body.companyId) } });
  }));
  app.patch(`/api/${coll}/:id`, h((req, res) => {
    const item = db[coll].find((x) => x.id === Number(req.params.id));
    if (!item || !canSee(req.user, item.companyId)) bad('You do not have access to this item.', 403);
    return mutate(req, res, { entity, action: 'update', id: item.id, data: req.body });
  }));
}

// ---------------------------------------------------------------------------------- notes & reminders
const canSeeNote = (u, n) => u.role === 'admin' || (n.companyId ? canSee(u, n.companyId) : n.createdBy === u.id);
app.get('/api/notes', (req, res) => res.json((db.notes || []).filter((n) => canSeeNote(req.user, n)).map((n) => decorate('note', n))));
app.post('/api/notes', h((req, res) => {
  if (!req.body.details && !req.body.type) bad('Enter a note or choose a category first.');
  return mutate(req, res, { entity: 'note', action: 'create', data: { ...req.body, createdBy: req.user.id, companyId: req.body.companyId ? Number(req.body.companyId) : null } });
}));
app.patch('/api/notes/:id', h((req, res) => {
  const item = (db.notes || []).find((x) => x.id === Number(req.params.id));
  if (!item || !canSeeNote(req.user, item)) bad('You do not have access to this note.', 403);
  return mutate(req, res, { entity: 'note', action: 'update', id: item.id, data: req.body });
}));

// ---------------------------------------------------------------------------------- register, challans
app.get('/api/register', (req, res) => {
  const vis = new Set(visibleCompanies(req.user).map((c) => c.id));
  res.json(db.register.filter((r) => (r.companyId ? vis.has(r.companyId) : req.user.role === 'admin')));
});
app.post('/api/register', h((req, res) => mutate(req, res, { entity: 'register', action: 'create', data: req.body })));
app.get('/api/challans', (req, res) => {
  if (req.query.all === '1') { return res.json(db.challans.filter((c) => canSee(req.user, c.companyId))); }
  if (req.query.companyId) { const id = Number(req.query.companyId); return res.json(canSee(req.user, id) ? db.challans.filter((c) => c.companyId === id) : []); }
  res.json(db.challans.filter((c) => c.month === req.query.month && canSee(req.user, c.companyId)));
});
app.put('/api/challans', h((req, res) => {
  const { companyId, month, item, status, text } = req.body;
  if (!canSee(req.user, Number(companyId))) bad('You do not have access to this company.', 403);
  const data = item === 'GOVT_BENEFITS'
    ? { companyId: Number(companyId), month, item, text: text ?? '' }
    : { companyId: Number(companyId), month, item, status: status || null };
  return mutate(req, res, { entity: 'challan', action: 'set', data });
}));

// ---------------------------------------------------------------------------------- dashboard / report
app.get('/api/dashboard', (req, res) => {
  const { flag } = makeLookups(db);
  const t = today(), eom = endOfMonth(t), soon = addDays(t, 7), curYear = t.slice(0, 4);
  const staffParam = req.user.role === 'admin' && req.query.staff ? String(req.query.staff) : '';
  const matchStaff = (id) => {
    if (!staffParam || staffParam === 'total') return true;
    if (staffParam === 'none') return !id || id === 'none';
    return String(id) === staffParam;
  };
  const vis = visibleCompanies(req.user).filter((c) => matchStaff(c.assignedTo));
  const visIds = new Set(vis.map((c) => c.id));
  const groups = (req.user.role === 'admin' ? db.users.filter((u) => u.role === 'employee' && u.active) : [req.user]).map(({ id, name }) => ({ id, name }));
  const reqs = (req.user.role === 'admin' ? db.requests : db.requests.filter((r) => r.createdBy === req.user.id))
    .filter((r) => matchStaff(r.createdBy));

  const isUpcoming = (x) => !!x.due && x.due >= t && x.due <= soon;
  const openTasks = db.tasks.filter((x) => visIds.has(x.companyId) && isPending(db, x, 'task'));
  const openClaims = db.claims.filter((x) => visIds.has(x.companyId) && isPending(db, x, 'claim'));
  const allNotes = (db.notes || []).filter((x) => canSeeNote(req.user, x) && matchStaff(x.companyId ? company(x.companyId)?.assignedTo : x.createdBy));
  const openNotes = allNotes.filter(isNotePending);
  const notesPendingOnly = openNotes.filter((x) => x.status === 'PENDING').length;
  const notesInProgress = openNotes.filter((x) => x.status === 'IN_PROGRESS').length;
  const notesDone = allNotes.filter((x) => !isNotePending(x)).length;
  const notesByType = (db.lookups.note_type?.options || []).filter((o) => o.active).map((o) => ({
    code: o.code, label: o.label, count: openNotes.filter((x) => x.type === o.code).length,
  }));

  const staffCols = [...groups, ...(req.user.role === 'admin' ? [{ id: 'none', name: 'Unassigned' }] : [])];
  const staffOf = (x) => (x.companyId ? company(x.companyId)?.assignedTo : x.createdBy) || 'none';
  const bucketByStaff = (pred) => staffCols.map((g) => {
    const tasks = openTasks.filter((x) => staffOf(x) === g.id && pred(x)).length;
    const claims = openClaims.filter((x) => staffOf(x) === g.id && pred(x)).length;
    const notes = openNotes.filter((x) => staffOf(x) === g.id && pred(x)).length;
    return { id: g.id, name: g.name, tasks, claims, notes, total: tasks + claims + notes };
  });

  const isActiveNamed = (c) => !!c.name && flag('company_status', c.status) !== 'closed';
  const factoryRenewalThisYear = vis.filter((c) => {
    if (!isActiveNamed(c)) return false;
    if (c.factoryExpireDate) return String(c.factoryExpireDate).startsWith(curYear + '-');
    return String(c.validUpTo || '').trim() === curYear;
  }).length;
  const stabilityExpireThisYear = vis.filter((c) => {
    if (!isActiveNamed(c)) return false;
    if (c.stabilityDate) { const d = addYears(c.stabilityDate, 5); return !!d && d.startsWith(curYear + '-'); }
    return String(c.stability || '').trim() === curYear;
  }).length;

  const overdueTasks = openTasks.filter((x) => delayDays(x) > 0).length;
  const overdueClaims = openClaims.filter((x) => delayDays(x) > 0).length;
  const overdueNotes = openNotes.filter((x) => delayDays(x) > 0).length;
  const upcomingTasks = openTasks.filter(isUpcoming).length;
  const upcomingClaims = openClaims.filter(isUpcoming).length;
  const upcomingNotes = openNotes.filter(isUpcoming).length;

  let feesPendingCount = 0, feesPendingCompanies = 0, feesPendingAmt = 0;
  for (const c of vis) {
    const pf = (Array.isArray(c.fees) ? c.fees : []).filter((f) => (f.status || 'Pending') === 'Pending');
    if (pf.length) {
      feesPendingCompanies++;
      feesPendingCount += pf.length;
      feesPendingAmt += pf.reduce((s, f) => s + (Number(f.revisionAmt || f.fees) || 0), 0);
    }
  }

  res.json({
    groups, showUnassigned: req.user.role === 'admin', rows: dashboardGrid(db, vis.map((c) => c.id)),
    overdueByStaff: bucketByStaff((x) => delayDays(x) > 0),
    upcomingByStaff: bucketByStaff(isUpcoming),
    notesSummary: {
      total: allNotes.length,
      open: openNotes.length,
      pending: notesPendingOnly,
      inProgress: notesInProgress,
      overdue: overdueNotes,
      done: notesDone,
      byType: notesByType,
    },
    alerts: {
      dscThisMonth: vis.filter((c) => dscExpiringBy(db, c, eom)).length,
      bothInactive: vis.filter((c) => bothInactive(db, c)).length,
      overdueTasks, overdueClaims, overdueNotes, overdueTotal: overdueTasks + overdueClaims + overdueNotes,
      upcomingTasks, upcomingClaims, upcomingNotes, upcomingTotal: upcomingTasks + upcomingClaims + upcomingNotes,
      pendingApprovals: reqs.filter((r) => r.status === 'pending').length,
      pendingNotes: openNotes.length,
      notesPendingOnly, notesInProgress,
      feesPendingCount, feesPendingCompanies, feesPendingAmt,
      stabilityDue: vis.filter((c) => stabilityDueBy(db, c, addDays(t, 90))).length,
      regPendingCount: vis.filter((c) => pendingRegistrations(db, c).length > 0).length,
      factoryRenewalThisYear,
      stabilityExpireThisYear,
      currentYear: curYear,
    },
  });
});
function periodRange(period, ref) {
  if (period === 'day') {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(ref || '') ? ref : today();
    return { months: [day.slice(0, 7)], startDate: day, endDate: day };
  }
  const ym = /^\d{4}-\d{2}$/.test(ref || '') ? ref : today().slice(0, 7);
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
  const pad = (n) => String(n).padStart(2, '0');
  const lastDay = (yr, mo) => new Date(Date.UTC(yr, mo, 0)).toISOString().slice(0, 10);
  let months = [];
  if (period === 'quarter') {
    const startM = Math.floor((m - 1) / 3) * 3 + 1;
    months = [0, 1, 2].map((i) => `${y}-${pad(startM + i)}`);
  } else if (period === 'half') {
    const fy = m >= 4 ? y : y - 1;
    const isH1 = m >= 4 && m <= 9;
    months = Array.from({ length: 6 }, (_, i) => {
      const mm = isH1 ? 4 + i : ((9 + i) % 12) + 1;
      const yy = mm >= 4 ? fy : fy + 1;
      return `${yy}-${pad(mm)}`;
    });
  } else if (period === 'year') {
    const fy = m >= 4 ? y : y - 1;
    months = Array.from({ length: 12 }, (_, i) => {
      const mm = ((i + 3) % 12) + 1;
      const yy = mm >= 4 ? fy : fy + 1;
      return `${yy}-${pad(mm)}`;
    });
  } else {
    months = [ym];
  }
  const first = months[0];
  const last = months[months.length - 1];
  return { months, startDate: `${first}-01`, endDate: lastDay(Number(last.slice(0, 4)), Number(last.slice(5, 7))) };
}

app.get('/api/report/working', (req, res) => {
  const period = ['month', 'quarter', 'half', 'year'].includes(req.query.period) ? req.query.period : 'month';
  const { months, startDate, endDate } = periodRange(period, req.query.ref);
  const monthSet = new Set(months);
  const { flag } = makeLookups(db);
  const inRange = (x) => {
    const dt = x.date || x.due || '';
    return dt >= startDate && dt <= endDate;
  };
  const isClaimReportRow = (x) => {
    const stPending = flag('claim_status', x.status) === 'pending';
    const isSubmit = x.work === 'SUBMIT';
    const isSettle = x.work === 'SETTLE' || x.status === 'SETTLE' || x.status === 'SETTLED_BY_MEMBER';
    return stPending || isSubmit || isSettle;
  };
  const isPayItem = (code) => ['PF_CHALLAN', 'ESIC_CHALLAN', 'PF_RECEIPT', 'ESIC_RECEIPT'].includes(code);

  const summarize = (c) => {
    const kycRows = db.tasks.filter((x) => x.companyId === c.id && inRange(x));
    const compRows = db.challans.filter((x) => x.companyId === c.id && monthSet.has(x.month) && x.item !== 'GOVT_BENEFITS');
    const claimRows = db.claims.filter((x) => x.companyId === c.id && inRange(x) && isClaimReportRow(x));
    const fees = Array.isArray(c.fees) ? c.fees : [];
    const pendingFees = fees.filter((f) => (f.status || 'Pending') === 'Pending');
    return {
      companyId: c.id,
      kycDone: kycRows.filter((x) => !isPending(db, x, 'task')).length,
      kycPending: kycRows.filter((x) => isPending(db, x, 'task')).length,
      compOk: compRows.filter((x) => flag('challan_status', x.status) === 'done').length,
      compPending: compRows.filter((x) => flag('challan_status', x.status) === 'pending').length,
      compPaymentPending: compRows.filter((x) => isPayItem(x.item) && flag('challan_status', x.status) === 'pending').length,
      compReturnPending: compRows.filter((x) => !isPayItem(x.item) && flag('challan_status', x.status) === 'pending').length,
      claimsPending: claimRows.filter((x) => flag('claim_status', x.status) === 'pending').length,
      claimsSubmit: claimRows.filter((x) => x.work === 'SUBMIT').length,
      claimsSettle: claimRows.filter((x) => x.work === 'SETTLE' || x.status === 'SETTLE' || x.status === 'SETTLED_BY_MEMBER').length,
      esign: c.esign,
      dsc: c.dsc,
      dscValidOn: c.dscValidOn,
      authorityName: c.authorityName,
      form5: c.form5,
      specimenCard: c.specimenCard,
      documents: c.documents,
      feesPendingCount: pendingFees.length,
      feesPendingAmt: pendingFees.reduce((s, f) => s + (Number(f.revisionAmt || f.fees) || 0), 0),
      pendingRegs: pendingRegistrations(db, c),
      kycRows, compRows, claimRows, fees,
    };
  };

  if (req.query.companyId) {
    const c = company(req.query.companyId);
    if (!c || !canSee(req.user, c.id)) bad('You do not have access to this company.', 403);
    return res.json({ period, months, startDate, endDate, detail: summarize(c) });
  }

  const rows = visibleCompanies(req.user)
    .filter((c) => c.name && isActiveCompany(db, c))
    .map((c) => {
      const { kycRows, compRows, claimRows, fees, ...summary } = summarize(c);
      return summary;
    });
  res.json({ period, months, startDate, endDate, rows });
});

app.get('/api/report/staff-working', (req, res) => {
  const period = ['day', 'month', 'quarter', 'half', 'year'].includes(req.query.period) ? req.query.period : 'day';
  const { months, startDate, endDate } = periodRange(period, req.query.ref);
  const monthSet = new Set(months);
  const { flag } = makeLookups(db);
  const inRange = (x) => {
    if (period === 'day') return x.date === startDate || x.done === startDate || x.due === startDate;
    const dt = x.date || x.due || '';
    return dt >= startDate && dt <= endDate;
  };
  const inAuditRange = (a) => { const d = (a.at || '').slice(0, 10); return d >= startDate && d <= endDate; };
  const isPayItem = (code) => ['PF_CHALLAN', 'ESIC_CHALLAN', 'PF_RECEIPT', 'ESIC_RECEIPT'].includes(code);
  const isClaimReportRow = (x) => flag('claim_status', x.status) === 'pending' || x.work === 'SUBMIT' || x.work === 'SETTLE' || x.status === 'SETTLE' || x.status === 'SETTLED_BY_MEMBER';

  const activeNamed = visibleCompanies(req.user).filter((c) => c.name && isActiveCompany(db, c));
  const staffPool = req.user.role === 'admin'
    ? db.users.filter((u) => u.role === 'employee' && u.active).map((u) => ({ id: u.id, name: u.name }))
    : [{ id: req.user.id, name: req.user.name }];
  if (req.user.role === 'admin' && activeNamed.some((c) => !c.assignedTo)) staffPool.push({ id: 'none', name: 'Unassigned' });

  const summarizeStaff = (s) => {
    const isMine = (uid) => (s.id === 'none' ? !uid : uid === s.id);
    const comps = activeNamed.filter((c) => isMine(c.assignedTo));
    const compIds = new Set(comps.map((c) => c.id));

    const kycRows = db.tasks.filter((x) => compIds.has(x.companyId) && inRange(x));
    const compRows = period === 'day' ? [] : db.challans.filter((x) => compIds.has(x.companyId) && monthSet.has(x.month) && x.item !== 'GOVT_BENEFITS');
    const claimRows = db.claims.filter((x) => compIds.has(x.companyId) && inRange(x) && isClaimReportRow(x));
    const noteRows = (db.notes || []).filter((x) => {
      if (!canSeeNote(req.user, x) || !inRange(x)) return false;
      const owner = x.companyId ? company(x.companyId)?.assignedTo : x.createdBy;
      return isMine(owner);
    });
    const regRows = (db.register || []).filter((x) => x.date >= startDate && x.date <= endDate && isMine(x.companyId ? company(x.companyId)?.assignedTo : null));
    const auditRows = (db.audit || []).filter((a) => {
      if (a.kind !== 'change' || !inAuditRange(a)) return false;
      if (s.id !== 'none' && a.userId === s.id) return true;
      return !!(a.companyId && isMine(company(a.companyId)?.assignedTo));
    });

    const overdueCount =
      db.tasks.filter((x) => compIds.has(x.companyId) && isPending(db, x, 'task') && delayDays(x) > 0).length +
      db.claims.filter((x) => compIds.has(x.companyId) && isPending(db, x, 'claim') && delayDays(x) > 0).length +
      (db.notes || []).filter((x) => canSeeNote(req.user, x) && isNotePending(x) && delayDays(x) > 0 && isMine(x.companyId ? company(x.companyId)?.assignedTo : x.createdBy)).length;

    let dscIssues = 0, form5Pending = 0, regPendingCompanies = 0, feesPendingCount = 0, feesPendingAmt = 0;
    const companyIssues = [];
    for (const c of comps) {
      const bothBad = bothInactive(db, c);
      const f5Pend = flag('document_status', c.form5) === 'pending';
      const regs = pendingRegistrations(db, c);
      const pf = (Array.isArray(c.fees) ? c.fees : []).filter((f) => (f.status || 'Pending') === 'Pending');
      const amt = pf.reduce((acc, f) => acc + (Number(f.revisionAmt || f.fees) || 0), 0);
      if (bothBad) dscIssues++;
      if (f5Pend) form5Pending++;
      if (regs.length) regPendingCompanies++;
      feesPendingCount += pf.length;
      feesPendingAmt += amt;
      if (bothBad || f5Pend || regs.length || pf.length) {
        companyIssues.push({ companyId: c.id, bothInactive: bothBad, form5Pending: f5Pend, pendingRegs: regs, feesPendingCount: pf.length, feesPendingAmt: amt });
      }
    }

    return {
      staffId: s.id,
      name: s.name,
      companyCount: comps.length,
      auditCount: auditRows.length,
      regCount: regRows.length,
      kycDone: kycRows.filter((x) => !isPending(db, x, 'task')).length,
      kycPending: kycRows.filter((x) => isPending(db, x, 'task')).length,
      compOk: compRows.filter((x) => flag('challan_status', x.status) === 'done').length,
      compPending: compRows.filter((x) => flag('challan_status', x.status) === 'pending').length,
      compPaymentPending: compRows.filter((x) => isPayItem(x.item) && flag('challan_status', x.status) === 'pending').length,
      compReturnPending: compRows.filter((x) => !isPayItem(x.item) && flag('challan_status', x.status) === 'pending').length,
      claimsPending: claimRows.filter((x) => flag('claim_status', x.status) === 'pending').length,
      claimsSubmit: claimRows.filter((x) => x.work === 'SUBMIT').length,
      claimsSettle: claimRows.filter((x) => x.work === 'SETTLE' || x.status === 'SETTLE' || x.status === 'SETTLED_BY_MEMBER').length,
      notesDone: noteRows.filter((x) => !isNotePending(x)).length,
      notesPending: noteRows.filter(isNotePending).length,
      overdueCount,
      dscIssues,
      form5Pending,
      regPendingCompanies,
      feesPendingCount,
      feesPendingAmt,
      auditRows, regRows, kycRows, compRows, claimRows, noteRows, companyIssues,
    };
  };

  if (req.query.staffId) {
    const sid = req.query.staffId === 'none' ? 'none' : Number(req.query.staffId);
    if (req.user.role !== 'admin' && sid !== req.user.id) bad('You do not have access to this staff report.', 403);
    const target = staffPool.find((u) => u.id === sid);
    if (!target) bad('Staff member not found.', 404);
    return res.json({ period, months, startDate, endDate, staff: staffPool, detail: summarizeStaff(target) });
  }

  const rows = staffPool.map((s) => {
    const { auditRows, regRows, kycRows, compRows, claimRows, noteRows, companyIssues, ...summary } = summarizeStaff(s);
    return summary;
  });
  res.json({ period, months, startDate, endDate, staff: staffPool, rows });
});

app.get('/api/report/company-wise', (req, res) => {
  const out = [];
  for (const c of visibleCompanies(req.user).filter((c) => c.name && isActiveCompany(db, c))) {
    const t = db.tasks.filter((x) => x.companyId === c.id && isPending(db, x, 'task'));
    const cl = db.claims.filter((x) => x.companyId === c.id && isPending(db, x, 'claim'));
    const docs = ['documents', 'form5', 'specimenCard'].filter((f) => makeLookups(db).flag('document_status', c[f]) === 'pending');
    const by = (arr) => arr.reduce((m, x) => ((m[x.work] = (m[x.work] || 0) + 1), m), {});
    out.push({ companyId: c.id, tasks: t.length, claims: cl.length, docs, tasksByWork: by(t), claimsByWork: by(cl), esign: c.esign, dsc: c.dsc });
  }
  res.json(out);
});

// ---------------------------------------------------------------------------------- owner settings (applied at once, logged)
const logSetting = async (req, summary, changes = []) => { audit({ kind: 'change', userId: req.user.id, entity: 'setting', summary, changes }); await store.save(db); };
app.post('/api/lookups/:key', adminOnly, h(async (req, res) => {
  const l = db.lookups[req.params.key]; if (!l) bad('Unknown list.', 404);
  const code = String(req.body.label).trim().toUpperCase().replace(/&/g, '_').replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (!code || l.options.some((o) => o.code === code)) bad('This value already exists.');
  l.options.push({ code, label: req.body.label.trim(), flag: null, days: null, color: 'blue', active: true, ...req.body, code });
  await logSetting(req, `Added “${req.body.label.trim()}” to ${l.name}`); res.json(l);
}));
app.patch('/api/lookups/:key/:code', adminOnly, h(async (req, res) => {
  const l = db.lookups[req.params.key]; const o = l?.options.find((x) => x.code === req.params.code); if (!o) bad('Not found.', 404);
  const { code, ...rest } = req.body; const changes = Object.entries(rest).filter(([k, v]) => o[k] !== v).map(([field, to]) => ({ field, from: o[field] ?? null, to }));
  Object.assign(o, rest); if (changes.length) await logSetting(req, `Changed “${o.label}” in ${l.name}`, changes); res.json(o);
}));
app.patch('/api/fieldhelp/:entity/:field', adminOnly, h(async (req, res) => {
  const f = db.fieldHelp.find((x) => x.entity === req.params.entity && x.field === req.params.field); if (!f) bad('Not found.', 404);
  Object.assign(f, { label: req.body.label ?? f.label, description: req.body.description ?? f.description }); await logSetting(req, `Changed field name or description: ${f.label}`); res.json(f);
}));
app.post('/api/schedule/toggle', adminOnly, h(async (req, res) => {
  const { user, metric, weekday } = req.body; const i = db.schedule.findIndex((s) => s.user === user && s.metric === metric && s.weekday === weekday);
  if (i >= 0) db.schedule.splice(i, 1); else db.schedule.push({ user, metric, weekday });
  await logSetting(req, `Weekly schedule for ${uname(user)}: ${metric} on day ${weekday} ${i < 0 ? 'added' : 'removed'}`); res.json({ on: i < 0 });
}));
app.get('/api/admin/users', adminOnly, (_q, res) => res.json(db.users));
app.patch('/api/admin/users/:id', adminOnly, h(async (req, res) => {
  const u = db.users.find((x) => x.id === Number(req.params.id)); if (!u) bad('Not found.', 404);
  Object.assign(u, req.body, { id: u.id }); await logSetting(req, `Updated user ${u.name}`); res.json(u);
}));
app.post('/api/admin/users', adminOnly, h(async (req, res) => {
  const u = { role: 'employee', active: true, ...req.body, id: nextId(db.users) }; db.users.push(u); await logSetting(req, `Added employee ${u.name}`); res.json(u);
}));
app.post('/api/admin/assign', adminOnly, h(async (req, res) => {
  const ids = [...new Set((req.body.companyIds || []).map(Number))]; const to = req.body.to ? Number(req.body.to) : null;
  if (!ids.length) bad('Select at least one company first.');
  if (to && !db.users.some((u) => u.id === to && u.role === 'employee' && u.active)) bad('Choose an active employee.');
  const moved = assignCompanies(req.user, ids, to); await store.save(db); res.json({ moved });
}));
app.post('/api/admin/reassign', adminOnly, h(async (req, res) => {
  const from = req.body.from === 'none' ? null : Number(req.body.from); const to = req.body.to ? Number(req.body.to) : null;
  const moved = assignCompanies(req.user, db.companies.filter((c) => (c.assignedTo ?? null) === from).map((c) => c.id), to); await store.save(db); res.json({ moved });
}));
app.post('/api/reset', adminOnly, h(async (req, res) => { db = await store.reset(); audit({ kind: 'system', userId: req.user.id, summary: 'Demo data was reset to the starting data. Earlier history was cleared.', ip: ipOf(req) }); await store.save(db); res.json({ ok: true }); }));

app.use((err, req, res, _next) => {
  if (!err.status) console.error(err);
  if (err.status === 403 && req.user && db) { // someone tried something they may not do
    audit({ kind: 'denied', userId: req.user.id, summary: `Blocked: ${err.message} (${req.method} ${req.path})`, ip: ipOf(req) });
    store.save(db).catch(() => {});
  }
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong on the server. Please try again.' });
});

export default app;
