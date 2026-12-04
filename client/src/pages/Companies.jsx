import { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, Plus, Download, X, Columns3, UserCheck } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmt, fmtTime, downloadCsv } from '../ctx.js';
import ChangeList from '../components/ChangeList.jsx';
import { KINDS } from './Activity.jsx';
import { Tabs, Modal, Field, LookupSelect, Pager, usePaged, Empty, Help, Chip } from '../components/ui.jsx';
import { LK, DEF, changeText } from '../fieldmeta.js';
import usePending from '../hooks/usePending.js';

// filters shown in the Filters panel (assignedTo is added separately for the owner)
const FILTER_FIELDS = [
  'status', 'method', 'pf', 'esic', 'bonus', 'pt', 'shop', 'minimumWages', 'glwf', 'factory', 'gratuityAct', 'contractLabourAct',
  'esign', 'dsc', 'documents', 'form5', 'specimenCard', 'designation', 'fileLocation', 'dscToken', 'letterStatus', 'fileRemark',
];
// every column the table can show (company name is always first)
const COLS = [
  ['fileNo', 'num'], ['assignedTo', 'staff'], ['status'], ['method'], ['closingDate', 'date'], ['natureOfBusiness'],
  ['contactPerson'], ['contactNumber'], ['email'], ['companyAddress'], ['factoryAddress'],
  ['fileLocation'], ['dscToken'], ['letterStatus'], ['fileRemark'], ['instruction'],
  ['pf'], ['esic'], ['bonus'], ['pt'], ['shop'], ['minimumWages'], ['glwf'], ['factory'], ['gratuityAct'], ['contractLabourAct'],
  ['authorityName'], ['designation'], ['authorityName2'], ['designation2'], ['authorityName3'], ['designation3'],
  ['pfNumber'], ['pfRegion'], ['pfCoverageDate', 'date'], ['pfEmail'], ['pfMobile'],
  ['esign'], ['dsc'], ['dscValidOn', 'date'], ['form5'], ['specimenCard'], ['documents'], ['pfRemarks'],
  ['esicNumber'], ['esicRegion'], ['esicCoverageDate', 'date'], ['esicEmail'], ['esicMobile'],
  ['factoryLicenseNumber'], ['finNumber'], ['planApproval'], ['factoryValidFrom', 'date'], ['factoryExpireDate', 'date'],
  ['hp'], ['employees'], ['stabilityDate', 'date'], ['factoryEmail'], ['factoryMobile'],
  ['panNumber'], ['gstNumber'], ['msmeNumber'], ['shopLicenseNumber'], ['ptRcNumber'], ['ptEcNumber'],
];
const DEFAULT_COLS = ['fileNo', 'assignedTo', 'status', 'method', 'pf', 'esic', 'esign', 'dsc', 'dscValidOn', 'contactPerson'];
const STORE = 'trk.companyCols';
const TABS_DEF = {
  Basic: [
    ['fileNo', 'num'], ['name', 'text'], ['assignedTo', 'staff'],
    ['fileLocation', 'select'], ['dscToken', 'select'], ['letterStatus', 'select'], ['fileRemark', 'select'],
    ['status', 'select'], ['method', 'select'], ['closingDate', 'date'], ['natureOfBusiness', 'text'],
    ['contactPerson', 'text'], ['contactNumber', 'text'], ['email', 'text'],
    ['companyAddress', 'area'], ['factoryAddress', 'area'], ['instruction', 'area'],
  ],
  Registration: [
    ['pf', 'select'], ['esic', 'select'], ['bonus', 'select'], ['pt', 'select'], ['shop', 'select'],
    ['minimumWages', 'select'], ['glwf', 'select'], ['factory', 'select'], ['gratuityAct', 'select'], ['contractLabourAct', 'select'],
  ],
  'Signing Authority': [
    ['authorityName', 'text'], ['designation', 'select'],
    ['authorityName2', 'text'], ['designation2', 'select'],
    ['authorityName3', 'text'], ['designation3', 'select'],
  ],
  'PF Department': [
    ['pfNumber', 'text'], ['pfRegion', 'text'], ['pfCoverageDate', 'date'], ['pfEmail', 'text'], ['pfMobile', 'text'],
    ['dsc', 'select'], ['dscValidOn', 'date'], ['esign', 'select'],
    ['form5', 'select'], ['specimenCard', 'select'], ['documents', 'select'], ['pfRemarks', 'area'],
  ],
  'ESIC Department': [
    ['esicNumber', 'text'], ['esicRegion', 'text'], ['esicCoverageDate', 'date'], ['esicEmail', 'text'], ['esicMobile', 'text'],
  ],
  'Factory Department': [
    ['factoryLicenseNumber', 'text'], ['finNumber', 'text'], ['planApproval', 'text'],
    ['factoryValidFrom', 'date'], ['factoryExpireDate', 'date'],
    ['hp', 'text'], ['employees', 'text'], ['stabilityDate', 'date'],
    ['factoryEmail', 'text'], ['factoryMobile', 'text'],
  ],
  Documents: [
    ['panNumber', 'text'], ['gstNumber', 'text'], ['msmeNumber', 'text'],
    ['shopLicenseNumber', 'text'], ['ptRcNumber', 'text'], ['ptEcNumber', 'text'],
  ],
};

const ONLY_CODES = {
  form5: ['DONE', 'PENDING', 'ERROR', 'DSC'],
  specimenCard: ['DONE', 'PENDING'],
  documents: ['DONE', 'PENDING'],
};

const addDaysIso = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addYearsIso = (s, n) => { if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const d = new Date(s + 'T00:00:00Z'); d.setUTCFullYear(d.getUTCFullYear() + n); return d.toISOString().slice(0, 10); };
const daysDiff = (a, b) => Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 864e5);

export default function Companies({ params }) {
  const { companies, chip, opt, lab, help, isAdmin, today, meta, uname, notify, reloadCompanies } = useApp();
  const initF = {};
  for (const [k, v] of Object.entries(params)) { if (k === 'assignee') initF.assignedTo = v; else if (FILTER_FIELDS.includes(k) || k === 'hideClosed') initF[k] = v; }
  const [f, setF] = useState(initF); const [q, setQ] = useState(''); const [tab, setTab] = useState(params.tab || 'all');
  const [open, setOpen] = useState(false); // filters start closed; the button shows how many are in use
  const pend = usePending('company'); const app = useApp();
  const [bulk, setBulk] = useState(!!params.assignTo); const [picked, setPicked] = useState(() => new Set()); const [target, setTarget] = useState(params.assignTo || ''); const [assigning, setAssigning] = useState(false); const [sel, setSel] = useState(null); const [adding, setAdding] = useState(false); const [dscIds, setDscIds] = useState({});
  const [vis, setVis] = useState(() => { try { const v = JSON.parse(localStorage.getItem(STORE)); return Array.isArray(v) ? v : DEFAULT_COLS; } catch { return DEFAULT_COLS; } });
  const [pick, setPick] = useState(false);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(vis)); } catch { /* ignore */ } }, [vis]);
  useEffect(() => { api.get('/dsc').then(setDscIds); }, []);

  const flag = (k, code) => opt(k, code)?.flag;
  const stabilityCutoff = addDaysIso(today, 90);
  const isStabilityDue = (c) => {
    if (!c.stabilityDate || flag('company_status', c.status) === 'closed') return false;
    const due = addYearsIso(c.stabilityDate, 5);
    return !!due && due <= stabilityCutoff;
  };
  const match = (c) => {
    for (const k of FILTER_FIELDS) {
      const v = f[k]; if (!v) continue;
      if (v === '__active' || v === '__pending') { if (flag(LK[k], c[k]) !== v.slice(2)) return false; } else if (c[k] !== v) return false;
    }
    if (f.assignedTo) { if (f.assignedTo === '__none') { if (c.assignedTo) return false; } else if (String(c.assignedTo) !== f.assignedTo) return false; }
    if (f.hideClosed && flag('company_status', c.status) === 'closed') return false;
    return true;
  };
  const tabFn = {
    all: () => true,
    active: (c) => c.status === 'ACTIVE',
    hold: (c) => c.status === 'HOLD',
    closed: (c) => flag('company_status', c.status) === 'closed',
    statement: (c) => c.method === 'STATEMENT',
    call: (c) => c.method === 'CALL',
    dsc_this_month: (c) => (dscIds.this_month || []).includes(c.id) || (dscIds.expired || []).includes(c.id),
    both_inactive: (c) => (dscIds.both_inactive || []).includes(c.id),
    stability_due: isStabilityDue,
  };
  const base = useMemo(() => companies.filter(match), [companies, f, dscIds]);
  const counts = Object.fromEntries(Object.keys(tabFn).map((k) => [k, base.filter(tabFn[k]).length]));
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return base.filter(tabFn[tab] || tabFn.all).filter((c) => !s || [c.name, c.fileNo, c.contactPerson, c.contactNumber, c.natureOfBusiness, c.pfNumber, c.esicNumber, c.factoryLicenseNumber, c.panNumber, c.gstNumber, c.authorityName].some((x) => String(x || '').toLowerCase().includes(s)));
  }, [base, tab, q, dscIds]);
  const pg = usePaged(rows);
  const nActive = Object.keys(f).filter((k) => f[k]).length;
  const setFilter = (k, v) => setF((x) => ({ ...x, [k]: v || undefined }));
  const shownCols = COLS.filter(([k]) => vis.includes(k));
  const colLabel = (k) => help(k, DEF[k]).label;
  const cell = (c, [k, type]) => {
    const v = c[k];
    if (LK[k]) return chip(LK[k], v);
    if (type === 'staff') return v ? uname(v) : <span className="muted">Unassigned</span>;
    if (type === 'date') return v ? <span className="num" style={{ color: k === 'dscValidOn' && v < today ? 'var(--red)' : undefined }}>{fmt(v)}</span> : '—';
    if (type === 'num') return <span className="num muted">{v ?? '—'}</span>;
    return v || '—';
  };
  const text = (c, [k, type]) => (LK[k] ? lab(LK[k], c[k]) : type === 'staff' ? (c[k] ? uname(c[k]) : '') : type === 'date' ? fmt(c[k]) : c[k] ?? '');
  const exp = () => downloadCsv('companies.csv', [[colLabel('name'), ...shownCols.map(([k]) => colLabel(k))], ...rows.map((c) => [c.name || `File #${c.fileNo}`, ...shownCols.map((col) => text(c, col))])]);
  const staffList = meta.staff.filter((u) => u.role === 'employee');
  const pageIds = pg.slice.map((c) => c.id); const pageAll = pageIds.length > 0 && pageIds.every((id) => picked.has(id));
  const toggleOne = (id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const apply = async () => {
    setAssigning(true);
    try { const r = await api.post('/admin/assign', { companyIds: [...picked], to: target === '__none' ? null : Number(target) }); await reloadCompanies(); notify(r.moved ? `${r.moved} ${r.moved === 1 ? 'company' : 'companies'} ${target === '__none' ? 'unassigned' : `assigned to ${uname(Number(target))}`}.` : 'Nothing changed. They were already assigned to this person.'); setPicked(new Set()); }
    catch (e) { notify(e.message, true); } finally { setAssigning(false); }
  };
  const toggleCol = (k) => setVis((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]));

  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[['all', 'All'], ['active', 'Active'], ['hold', 'Hold'], ['closed', 'Closed'], ['statement', 'Statement'], ['call', 'Call'], ['dsc_this_month', 'DSC due this month'], ['both_inactive', 'eSign & DSC not active'], ['stability_due', 'Stability due']].map(([key, label]) => ({ key, label, n: counts[key] }))} />
      <div className="panel">
        <div className="toolbar">
          <div className="search"><Search size={17} /><input className="input" placeholder="Search company, file no., contact, PF/ESIC/PAN/GST" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search companies" /></div>
          <button className="btn" onClick={() => setOpen(!open)}><SlidersHorizontal size={16} />Filters{nActive ? ` (${nActive})` : ''}</button>
          {nActive > 0 && <button className="btn ghost" onClick={() => setF({})}><X size={16} />Clear filters</button>}
          <div className="colpick">
            <button className="btn" onClick={() => setPick(!pick)} aria-expanded={pick}><Columns3 size={16} />Columns ({shownCols.length + 1})</button>
            {pick && <div className="colpanel" role="dialog" aria-label="Choose columns">
              <div className="row" style={{ marginBottom: 8 }}><b className="grow">Show these columns</b><button className="btn sm ghost" onClick={() => setVis(COLS.map(([k]) => k))}>All</button><button className="btn sm ghost" onClick={() => setVis(DEFAULT_COLS)}>Reset</button></div>
              <label className="colrow muted"><input type="checkbox" checked disabled />{colLabel('name')} (always shown)</label>
              {COLS.map(([k]) => <label key={k} className="colrow"><input type="checkbox" checked={vis.includes(k)} onChange={() => toggleCol(k)} />{colLabel(k)}</label>)}
              <div className="row" style={{ marginTop: 8, justifyContent: 'flex-end' }}><button className="btn sm pri" onClick={() => setPick(false)}>Done</button></div>
            </div>}
          </div>
          <button className="btn" onClick={exp}><Download size={16} />Export Excel</button>
          {isAdmin && <button className={`btn ${bulk ? 'sun' : ''}`} onClick={() => { setBulk(!bulk); setPicked(new Set()); }}><UserCheck size={16} />{bulk ? 'Done assigning' : 'Assign to staff'}</button>}
          {isAdmin && <button className="btn pri" onClick={() => setAdding(true)}><Plus size={16} />Add company</button>}
        </div>
        {open && <div className="filters">
          {isAdmin && <div><label className="label">{colLabel('assignedTo')}</label>
            <select className="select" value={f.assignedTo || ''} onChange={(e) => setFilter('assignedTo', e.target.value)}><option value="">All</option><option value="__none">Unassigned</option>{meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>}
          {FILTER_FIELDS.map((k) => { const h = help(k, DEF[k]); return (
            <div key={k}><label className="label">{h.label}<Help text={h.description} /></label>
              <select className="select" value={f[k] || ''} onChange={(e) => setFilter(k, e.target.value)}>
                <option value="">All</option>
                {f[k] === '__active' && <option value="__active">Active (any)</option>}{f[k] === '__pending' && <option value="__pending">Pending (any)</option>}
                {meta.lookups[LK[k]].options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</select></div>); })}
          <div><label className="label">Hide closed companies</label><select className="select" value={f.hideClosed || ''} onChange={(e) => setFilter('hideClosed', e.target.value)}><option value="">No</option><option value="1">Yes</option></select></div>
        </div>}
        {bulk && isAdmin && <div className="bulkbar" role="region" aria-label="Assign companies">
          <div><b>{picked.size} selected</b>{picked.size < rows.length && rows.length > 0 && <button className="btn sm ghost" onClick={() => setPicked(new Set(rows.map((c) => c.id)))}>Select all {rows.length} in this list</button>}{picked.size > 0 && <button className="btn sm ghost" onClick={() => setPicked(new Set())}>Clear</button>}</div>
          <div className="row" style={{ gap: 8 }}>
            <label htmlFor="assignto" className="muted">Assign to</label>
            <select id="assignto" className="select" style={{ width: 200 }} value={target} onChange={(e) => setTarget(e.target.value)}><option value="">— Choose a person —</option><option value="__none">Nobody (unassign)</option>{staffList.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            <button className="btn pri" disabled={!picked.size || !target || assigning} onClick={apply}>Assign {picked.size || ''}</button>
          </div>
          {!picked.size && <div className="muted" style={{ width: '100%' }}>Tick the companies in the table below{target && target !== '__none' ? `, then press Assign to give them to ${uname(Number(target))}` : '. Tip: use the filters (for example Assigned to → Unassigned) to find companies without an owner'}.</div>}
        </div>}
        <div className="tablewrap" style={{ maxHeight: '68vh' }}>
          {rows.length ? <table className="t"><thead><tr>{bulk && isAdmin && <th style={{ width: 34 }}><input type="checkbox" checked={pageAll} onChange={() => setPicked((p) => { const n = new Set(p); pageIds.forEach((id) => (pageAll ? n.delete(id) : n.add(id))); return n; })} aria-label="Select all on this page" /></th>}<th>{colLabel('name')}</th>{shownCols.map(([k]) => <th key={k}>{colLabel(k)}</th>)}</tr></thead><tbody>
            {pg.slice.map((c) => <tr key={c.id} className={`click ${picked.has(c.id) ? 'picked' : ''}`} onClick={() => (bulk && isAdmin ? toggleOne(c.id) : setSel(c))}>
              {bulk && isAdmin && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={picked.has(c.id)} onChange={() => toggleOne(c.id)} aria-label={`Select ${c.name || `file ${c.fileNo}`}`} /></td>}
              <td>{c.name ? <b>{c.name}</b> : <span className="nm-miss">File #{c.fileNo}</span>}{pend.byId.get(c.id) && <div className="pendnote"><span className="chip chip-amber">Change sent for approval</span><small>{changeText(app, 'company', pend.byId.get(c.id).changes)}</small></div>}</td>
              {shownCols.map((col) => <td key={col[0]}>{cell(c, col)}</td>)}</tr>)}
          </tbody></table> : <Empty title="No companies match.">Try clearing a filter{companies.length === 0 ? '. No companies are assigned to you yet.' : '.'}</Empty>}
        </div>
        <Pager p={pg} />
      </div>
      {sel && <Profile id={sel.id} onClose={() => { setSel(null); pend.reload(); }} />}
      {adding && <Profile id={null} onClose={() => { setAdding(false); pend.reload(); }} />}
    </>
  );
}

export function Profile({ id, onClose }) {
  const { byId, help, notify, saved, reloadCompanies, chip, companies, isAdmin, meta, uname, today } = useApp();
  const company = id ? byId.get(id) : null;
  const nextNo = companies.reduce((m, c) => Math.max(m, c.fileNo || 0), 0) + 1;
  const [d, setD] = useState(company || { fileNo: nextNo, status: 'ACTIVE', method: 'STATEMENT' }); const [tab, setTab] = useState('Basic'); const [work, setWork] = useState(null);
  useEffect(() => { if (id) Promise.all([api.get('/tasks'), api.get('/claims')]).then(([t, c]) => setWork({ t: t.filter((x) => x.companyId === id), c: c.filter((x) => x.companyId === id) })); }, [id]);
  const save = async () => {
    if (!d.name && !id) return notify('Enter the company name first.', true);
    try { const res = id ? await api.patch(`/companies/${id}`, d) : await api.post('/companies', d); await reloadCompanies(); saved(res, id ? 'Company saved.' : 'Company added.'); onClose(); } catch (e) { notify(e.message, true); setTab('Basic'); }
  };
  const tabs = id ? [...Object.keys(TABS_DEF), 'Work', 'History'] : Object.keys(TABS_DEF);
  const [hist, setHist] = useState(null);
  useEffect(() => {
    if (id && (tab === 'History' || tab === 'Factory Department') && !hist) {
      api.get(`/audit?companyId=${id}&limit=400`).then(setHist);
    }
  }, [id, tab, hist]);
  const set = (k, v) => setD((x) => ({ ...x, [k]: v === '' ? null : v }));

  const stabilityRenewal = addYearsIso(d.stabilityDate, 5);
  const stabilityDaysLeft = stabilityRenewal ? daysDiff(stabilityRenewal, today) : null;

  const fieldHint = (k) => {
    if (k === 'fileNo') return 'Your own number for this company. Must be unique.';
    if (k === 'assignedTo' && !isAdmin) return 'Only the owner can change who a company is assigned to.';
    if (k === 'factoryExpireDate' && !d.factoryExpireDate && d.validUpTo) return `Legacy valid up to: ${d.validUpTo}`;
    if (k === 'stabilityDate') {
      if (stabilityRenewal) {
        const tone = stabilityDaysLeft <= 0 ? 'var(--red)' : stabilityDaysLeft <= 90 ? 'var(--amber)' : 'var(--green)';
        const label = stabilityDaysLeft <= 0 ? `Renewal overdue by ${-stabilityDaysLeft} days` : stabilityDaysLeft <= 90 ? `Renewal due in ${stabilityDaysLeft} days` : 'Valid';
        return <span style={{ color: tone, fontWeight: 600 }}>5-year renewal: {fmt(stabilityRenewal)} · {label}</span>;
      }
      if (d.stability) return `Legacy stability year: ${d.stability}. Enter full certificate date for 5-year renewal reminders.`;
      return 'Automatically tracks a 5-year renewal reminder.';
    }
    return undefined;
  };

  const [pastAdd, setPastAdd] = useState(null); // { field: 'hp'|'employees', key: 'hpHistory'|'workerHistory', date, from, to }

  const addPastEntry = () => {
    if (!pastAdd || (!pastAdd.from && !pastAdd.to)) return notify('Enter old or new value first.', true);
    const entry = { date: pastAdd.date || today, from: pastAdd.from || null, to: pastAdd.to || null, by: meta.me.name, at: new Date().toISOString() };
    setD((x) => ({ ...x, [pastAdd.key]: [entry, ...(x[pastAdd.key] || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '')) }));
    setPastAdd(null);
  };

  const mergedHistory = (histKey, auditField) => {
    const stored = (d[histKey] || []).map((x, idx) => ({ id: `s-${idx}`, date: x.date, from: x.from, to: x.to, by: x.by || '—', at: x.at }));
    const fromAudit = [];
    for (const a of (hist || [])) {
      if (!['change', 'approved'].includes(a.kind)) continue;
      for (const c of (a.changes || [])) {
        if (c.field !== auditField) continue;
        const dStr = (a.at || '').slice(0, 10);
        const dup = stored.some((s) => s.date === dStr && String(s.from ?? '') === String(c.from ?? '') && String(s.to ?? '') === String(c.to ?? ''));
        if (!dup) fromAudit.push({ id: `a-${a.id}-${c.field}`, date: dStr, from: c.from, to: c.to, by: uname(a.userId), at: a.at });
      }
    }
    return [...stored, ...fromAudit].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || ''));
  };

  const hpHistRows = useMemo(() => mergedHistory('hpHistory', 'hp'), [d.hpHistory, hist]);
  const workerHistRows = useMemo(() => mergedHistory('workerHistory', 'employees'), [d.workerHistory, hist]);

  return (
    <Modal right title={d.name || (id ? `File #${d.fileNo}` : 'New company')} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button>{tab !== 'Work' && tab !== 'History' && <button className="btn pri" onClick={save}>{id ? (isAdmin ? 'Save changes' : 'Send for approval') : 'Add company'}</button>}</>}>
      <Tabs value={tab} onChange={setTab} tabs={tabs.map((t) => ({ key: t, label: t }))} />
      {!isAdmin && id && tab !== 'Work' && tab !== 'History' && <div className="note" style={{ marginBottom: 12 }}>Your changes are sent to the owner. They take effect once approved.</div>}
      {tab === 'History' ? (!hist ? 'Loading…' : hist.length ? <div>{hist.map((a) => <div key={a.id} className="hist"><div className="row"><b className="grow">{a.summary}</b><Chip color={KINDS[a.kind]?.[0]}>{KINDS[a.kind]?.[1]}</Chip></div><div className="muted" style={{ fontSize: '.9rem', marginBottom: 6 }}>{uname(a.userId)} · {fmtTime(a.at)}</div><ChangeList entity={a.entity} changes={a.changes} /></div>)}</div> : <p className="muted">No changes recorded for this company yet.</p>)
      : tab === 'Work' ? (!work ? 'Loading…' : <>
        <h3>KYC ({work.t.length})</h3>{work.t.length ? <table className="t"><tbody>{work.t.map((x) => <tr key={x.id}><td>{chip('compliance_work', x.work)}</td><td>{x.details}</td><td>{chip('task_status', x.status)}</td></tr>)}</tbody></table> : <p className="muted">No KYC jobs yet.</p>}
        <h3 style={{ marginTop: 18 }}>Claims ({work.c.length})</h3>{work.c.length ? <table className="t"><tbody>{work.c.map((x) => <tr key={x.id}><td>{chip('claim_work', x.work)}</td><td>{x.employee}</td><td>{chip('claim_status', x.status)}</td></tr>)}</tbody></table> : <p className="muted">No claims yet.</p>}</>)
        : <>
          <div className="form">{TABS_DEF[tab].map(([k, type]) => { const h = help(k, DEF[k]); return (
            <Field key={k} label={h.label} help={h.description} full={type === 'area'} hint={fieldHint(k)}>
              {type === 'text' ? <input className="input" value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
                : type === 'num' ? <input type="number" min="1" className="input" value={d[k] ?? ''} onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))} />
                : type === 'area' ? <textarea className="input" rows={2} value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
                : type === 'date' ? <input type="date" className="input" value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
                : type === 'staff' ? <select className="select" value={d[k] ?? ''} disabled={!isAdmin} onChange={(e) => set(k, e.target.value ? Number(e.target.value) : null)}><option value="">— Unassigned —</option>{meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
                : <LookupSelect lk={LK[k]} value={d[k]} onlyCodes={ONLY_CODES[k]} onChange={(v) => set(k, v)} />}
            </Field>); })}</div>
          {tab === 'Factory Department' && (
            <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {[
                { title: 'Current HP · Past Changes', field: 'hp', key: 'hpHistory', rows: hpHistRows, unit: 'HP' },
                { title: 'Current Worker · Past Changes', field: 'employees', key: 'workerHistory', rows: workerHistRows, unit: 'Workers' },
              ].map((sec) => (
                <div key={sec.key} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: '12px 14px', background: '#fafbfc' }}>
                  <div className="row" style={{ marginBottom: 8 }}>
                    <b className="grow">{sec.title} ({sec.rows.length})</b>
                    <button type="button" className="btn sm" onClick={() => setPastAdd(pastAdd?.key === sec.key ? null : { field: sec.field, key: sec.key, date: today, from: '', to: d[sec.field] ?? '' })}>
                      {pastAdd?.key === sec.key ? 'Close' : '+ Add past change'}
                    </button>
                  </div>
                  {pastAdd?.key === sec.key && (
                    <div className="row" style={{ gap: 8, marginBottom: 10, padding: 10, background: '#fff', borderRadius: 10, border: '1px solid var(--line-2)' }}>
                      <input type="date" className="input" style={{ width: 150 }} value={pastAdd.date} onChange={(e) => setPastAdd((p) => ({ ...p, date: e.target.value }))} aria-label="Change date" />
                      <input className="input" style={{ width: 110 }} placeholder={`Old ${sec.unit}`} value={pastAdd.from} onChange={(e) => setPastAdd((p) => ({ ...p, from: e.target.value }))} />
                      <span className="muted">→</span>
                      <input className="input" style={{ width: 110 }} placeholder={`New ${sec.unit}`} value={pastAdd.to} onChange={(e) => setPastAdd((p) => ({ ...p, to: e.target.value }))} />
                      <button type="button" className="btn sm pri" onClick={addPastEntry}>Add</button>
                    </div>
                  )}
                  {sec.rows.length ? (
                    <table className="t changes">
                      <thead><tr><th>Date</th><th>Before</th><th /><th>After</th><th>By</th></tr></thead>
                      <tbody>
                        {sec.rows.map((r) => (
                          <tr key={r.id}>
                            <td className="num muted">{fmt(r.date)}</td>
                            <td>{r.from ?? '—'}</td>
                            <td className="arrow">→</td>
                            <td><b>{r.to ?? '—'}</b></td>
                            <td className="muted">{r.by}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : <p className="muted" style={{ margin: 0, fontSize: '.9rem' }}>No past changes recorded yet. Updating {sec.unit} above or using "+ Add past change" will record history here.</p>}
                </div>
              ))}
            </div>
          )}
        </>}
    </Modal>
  );
}
