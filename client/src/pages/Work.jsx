import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Download, Check, Pencil, Eye, EyeOff } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmt, downloadCsv, plural } from '../ctx.js';
import { Tabs, Modal, Field, LookupSelect, CompanyPicker, Pager, usePaged, Empty, FilterToggle } from '../components/ui.jsx';
import usePending from '../hooks/usePending.js';
import { changeText } from '../fieldmeta.js';

const CFG = {
  tasks: { entity: 'task', workKey: 'compliance_work', statusKey: 'task_status', doneCode: 'DONE', who: 'Employee / work details', add: 'Add KYC job', edit: 'Edit KYC job' },
  claims: { entity: 'claim', workKey: 'claim_work', statusKey: 'claim_status', doneCode: 'SETTLE', who: 'Employee name', add: 'Add claim', edit: 'Edit claim' },
};

export default function Work({ kind, params }) {
  const cfg = CFG[kind]; const app = useApp(); const { chip, cname, byId, meta, notify, saved, isAdmin, uname } = app;
  const pend = usePending(cfg.entity); const [fopen, setFopen] = useState(false);
  const [rows, setRows] = useState(null); const [tab, setTab] = useState(params.tab || 'pending'); const [work, setWork] = useState(params.work || ''); const [tg, setTg] = useState(params.assignee || ''); const [q, setQ] = useState(''); const [adding, setAdding] = useState(false); const [editing, setEditing] = useState(null);
  const load = () => api.get(`/${kind}`).then(setRows);
  useEffect(() => { load(); }, [kind]);
  const T = { pending: (r) => r.pending, overdue: (r) => r.pending && r.delay > 0, done: (r) => !r.pending, all: () => true };
  const scopedNoWork = useMemo(() => (rows || []).filter((r) => (!tg || (tg === '__none' ? !byId.get(r.companyId)?.assignedTo : String(byId.get(r.companyId)?.assignedTo) === tg)) && (!q || (cname(r.companyId) + ' ' + (r.details || r.employee || '') + ' ' + (r.uan || '') + ' ' + (r.pf || '') + ' ' + (r.claimType || '') + ' ' + (r.ppoNumber || '')).toLowerCase().includes(q.toLowerCase()))), [rows, tg, q, byId]);
  const base = useMemo(() => scopedNoWork.filter((r) => !work || r.work === work), [scopedNoWork, work]);
  const shown = base.filter(T[tab] || T.pending); const pg = usePaged(shown);
  const activeTypes = meta.lookups[cfg.workKey].options.filter((o) => o.active);
  const cardSource = scopedNoWork.filter(T[tab] || T.pending);
  const cardTypes = useMemo(() => {
    const withCount = activeTypes.map((o) => ({ o, n: cardSource.filter((r) => r.work === o.code).length }));
    if (kind !== 'claims') return withCount;
    const top = withCount.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5);
    if (work && !top.some((x) => x.o.code === work)) {
      const sel = withCount.find((x) => x.o.code === work);
      if (sel) top.push(sel);
    }
    return top;
  }, [activeTypes, cardSource, kind, work]);
  if (!rows) return <div className="muted">Loading…</div>;
  const newRows = tab === 'pending' || tab === 'all' ? pend.creates : []; // entries you sent that do not exist until approved
  const markDone = async (r) => { try { const res = await api.patch(`/${kind}/${r.id}`, { status: cfg.doneCode }); saved(res, 'Marked done.'); load(); pend.reload(); } catch (e) { notify(e.message, true); } };
  return (
    <>
      <div className="mini-cards" aria-label="Work type summary">
        <button className={`mcard ${!work ? 'on' : ''}`} onClick={() => setWork('')}>
          <b className="num">{cardSource.length}</b>
          <span>All {tab === 'all' ? '' : tab}</span>
        </button>
        {cardTypes.map(({ o, n }) => (
          <button key={o.code} className={`mcard ${work === o.code ? 'on' : ''}`} onClick={() => setWork(work === o.code ? '' : o.code)}>
            <b className="num">{n}</b>
            <span>{o.label}</span>
          </button>
        ))}
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[['pending', 'Pending'], ['overdue', 'Overdue'], ['done', 'Done'], ['all', 'All']].map(([key, label]) => ({ key, label, n: base.filter(T[key]).length }))} />
      <div className="panel">
        <div className="toolbar">
          <div className="search"><Search size={17} /><input className="input" placeholder="Search company or employee" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" /></div>
          <FilterToggle open={fopen} onToggle={() => setFopen(!fopen)} count={(work ? 1 : 0) + (tg ? 1 : 0)} onClear={() => { setWork(''); setTg(''); }} />
          <button className="btn" onClick={() => downloadCsv(`${kind}.csv`, kind === 'claims'
            ? [['Date', 'Company', 'Assigned to', 'Work', 'Claim type', 'Employee', 'PF No.', 'UAN', 'PPO / Scheme Cert.', 'Remarks', 'Due', 'Status', 'Done', 'Delay'], ...shown.map((r) => [r.date, cname(r.companyId), uname(byId.get(r.companyId)?.assignedTo), r.work, r.claimType || '', r.employee, r.pf || '', r.uan || '', r.ppoNumber || '', r.remarks || '', r.due, r.status, r.done, r.delay])]
            : [['Date', 'Company', 'Assigned to', 'Work', 'Details', 'Remarks', 'Due', 'Status', 'Done', 'Delay'], ...shown.map((r) => [r.date, cname(r.companyId), uname(byId.get(r.companyId)?.assignedTo), r.work, r.details, r.remarks || '', r.due, r.status, r.done, r.delay])])}><Download size={16} />Export Excel</button>
          <button className="btn pri" onClick={() => setAdding(true)}><Plus size={16} />{cfg.add}</button>
        </div>
        {fopen && <div className="filters">
          <div><label className="label">Work type</label><select className="select" value={work} onChange={(e) => setWork(e.target.value)} aria-label="Work type"><option value="">All work types</option>{activeTypes.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</select></div>
          {isAdmin && <div><label className="label">Assigned to</label><select className="select" value={tg} onChange={(e) => setTg(e.target.value)} aria-label="Assigned to"><option value="">All staff</option><option value="__none">Unassigned</option>{meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>}
        </div>}
        <div className="tablewrap">{shown.length || newRows.length ? <table className="t"><thead><tr><th>Date</th><th>Company</th><th>Assigned to</th><th>Work</th>{kind === 'claims' && <th>Claim type</th>}<th>{kind === 'claims' ? 'Employee' : 'Details'}</th>{kind === 'claims' && <><th>PF No.</th><th>UAN</th></>}<th>Due</th><th>Status</th><th>Done</th><th>Late</th><th /></tr></thead><tbody>
          {newRows.map((p) => { const d = p.data; return <tr key={`n${p.id}`} className="pendrow"><td className="num">{fmt(d.date || p.createdAt.slice(0, 10))}</td><td><b>{cname(d.companyId)}</b></td><td>{byId.get(d.companyId)?.assignedTo ? uname(byId.get(d.companyId).assignedTo) : '—'}</td><td>{chip(cfg.workKey, d.work)}</td>{kind === 'claims' && <td>{d.claimType || '—'}</td>}<td>{d.details || d.employee || '—'}</td>{kind === 'claims' && <><td className="num">{d.pf || '—'}</td><td className="num">{d.uan || '—'}</td></>}<td className="num">{fmt(d.due)}</td><td><div className="pendnote"><span className="chip chip-amber">New · sent for approval</span><small>{isAdmin ? `Sent by ${uname(p.createdBy)}` : 'Not added until the owner approves'}</small></div></td><td>—</td><td>—</td><td /></tr>; })}
          {pg.slice.map((r) => <tr key={r.id} className={pend.byId.get(r.id) ? 'pendrow' : ''}><td className="num">{fmt(r.date)}</td><td><b>{cname(r.companyId)}</b></td><td>{byId.get(r.companyId)?.assignedTo ? uname(byId.get(r.companyId).assignedTo) : '—'}</td><td>{chip(cfg.workKey, r.work)}</td>{kind === 'claims' && <td>{r.claimType || '—'}</td>}<td>{r.details || r.employee || '—'}{r.remarks && <div className="muted" style={{ fontSize: '.78rem' }}>{r.remarks}</div>}</td>{kind === 'claims' && <><td className="num">{r.pf || '—'}</td><td className="num">{r.uan || '—'}</td></>}
            <td className="num">{fmt(r.due)}</td><td>{chip(cfg.statusKey, r.status)}{pend.byId.get(r.id) && <div className="pendnote"><span className="chip chip-amber">Sent for approval</span><small>{changeText(app, cfg.entity, pend.byId.get(r.id).changes)}{isAdmin ? ` · by ${uname(pend.byId.get(r.id).createdBy)}` : ''}</small></div>}</td><td className="num">{fmt(r.done)}</td><td>{r.delay > 0 ? <span className="chip chip-red num">{plural(r.delay, 'day')}</span> : <span className="muted">—</span>}</td>
            <td>
              <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <button className="btn sm ghost" onClick={() => setEditing(r)} aria-label="Edit"><Pencil size={14} />Edit</button>
                {r.pending && (pend.byId.get(r.id) ? <span className="muted" style={{ fontSize: '.85rem' }}>Waiting for owner</span> : <button className="btn sm" onClick={() => markDone(r)}><Check size={14} />Mark done</button>)}
              </div>
            </td></tr>)}
        </tbody></table> : <Empty title={tab === 'overdue' ? 'Nothing overdue.' : 'No entries.'}>{tab === 'pending' ? 'Add a job with the button above.' : 'Try another tab.'}</Empty>}</div>
        <Pager p={pg} />
      </div>
      {adding && <WorkModal kind={kind} cfg={cfg} onClose={() => setAdding(false)} onSaved={(res) => { setAdding(false); saved(res, 'Saved.'); load(); pend.reload(); }} />}
      {editing && <WorkModal kind={kind} cfg={cfg} initial={editing} onClose={() => setEditing(null)} onSaved={(res) => { setEditing(null); saved(res, 'Changes saved.'); load(); pend.reload(); }} />}
    </>
  );
}

const CLAIM_TYPES = ['Advance', 'Form 19', 'Form 10C', 'Form 10D', 'Form 20', '5IF', 'Form 13 Transfer'];

function ComboInput({ value, onChange, options, placeholder }) {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const s = (value || '').trim().toLowerCase();
  const list = options.filter((o) => !s || o.toLowerCase().includes(s));
  return (
    <div className="combo" ref={ref}>
      <input className="input" value={value || ''} placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }} />
      {open && list.length > 0 && (
        <ul>
          {list.map((o) => (
            <li key={o} onMouseDown={() => { onChange(o); setOpen(false); }}>{o}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function WorkModal({ kind, cfg, initial, onClose, onSaved }) {
  const { today, opt, notify, isAdmin } = useApp();
  const isEdit = !!initial;
  const [d, setD] = useState(initial ? { ...initial, due: initial.due || '' } : { date: today, status: 'PENDING' });
  const [showPw, setShowPw] = useState(false);
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v })); const inp = (k) => (e) => set(k)(e.target.value);
  const days = opt(cfg.workKey, d.work)?.days;
  const due = d.due || (d.work && days && d.date ? new Date(new Date(d.date + 'T00:00:00Z').getTime() + days * 864e5).toISOString().slice(0, 10) : null);
  const save = async () => {
    if (!d.companyId || !d.work) return notify('Choose a company and a work type first.', true);
    try {
      const payload = { ...d, due: d.due || null };
      const res = isEdit ? await api.patch(`/${kind}/${initial.id}`, payload) : await api.post(`/${kind}`, payload);
      onSaved(res);
    } catch (e) { notify(e.message, true); }
  };
  return (
    <Modal title={isEdit ? cfg.edit : cfg.add} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>{isAdmin ? (isEdit ? 'Save changes' : 'Save') : 'Send for approval'}</button></>}>
      {!isAdmin && isEdit && <div className="note" style={{ marginBottom: 12 }}>Your changes are sent to the owner. They take effect once approved.</div>}
      <div className="form">
        <Field label="Date"><input type="date" className="input" value={d.date || ''} onChange={inp('date')} /></Field>
        <Field label="Company"><CompanyPicker value={d.companyId} onChange={set('companyId')} /></Field>
        <Field label="Work" hint={due ? `Due on ${fmt(due)}${days ? ` (${days} days)` : ''}` : d.work ? 'No time limit set for this work.' : ''}><LookupSelect lk={cfg.workKey} value={d.work} onChange={set('work')} /></Field>
        <Field label="Status"><LookupSelect lk={cfg.statusKey} value={d.status} onChange={set('status')} allowEmpty={false} /></Field>
        <Field label={cfg.who} full><input className="input" value={(kind === 'claims' ? d.employee : d.details) || ''} onChange={inp(kind === 'claims' ? 'employee' : 'details')} /></Field>
        {kind === 'claims' && <>
          <Field label="Claim type" hint="Pick from list or type manually">
            <ComboInput value={d.claimType || ''} onChange={set('claimType')} options={CLAIM_TYPES} placeholder="Advance, Form 19, Form 10C…" />
          </Field>
          <Field label="PF Number"><input className="input" value={d.pf || ''} onChange={inp('pf')} /></Field>
          <Field label="UAN"><input className="input" value={d.uan || ''} onChange={inp('uan')} /></Field>
          <Field label="Mobile"><input className="input" value={d.mobile || ''} onChange={inp('mobile')} /></Field>
          {isAdmin && (
            <Field label="UAN password" hint="Only the owner can see it.">
              <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <input type={showPw ? 'text' : 'password'} className="input" value={d.uanPassword || ''} onChange={inp('uanPassword')} />
                <button type="button" className="btn sm ghost" onClick={() => setShowPw(!showPw)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>
          )}
          <Field label="PPO / Scheme Certificate No."><input className="input" value={d.ppoNumber || ''} onChange={inp('ppoNumber')} /></Field>
          <Field label="PF / advance (₹)"><input type="number" className="input" value={d.pfAdvance || ''} onChange={inp('pfAdvance')} /></Field>
          <Field label="Pension (₹)"><input type="number" className="input" value={d.pension || ''} onChange={inp('pension')} /></Field></>}
        <Field label="Due date (optional)" hint="Leave empty to calculate from the work type."><input type="date" className="input" value={d.due || ''} onChange={inp('due')} /></Field>
        <Field label="Remarks" full><textarea className="input" rows={2} value={d.remarks || ''} onChange={inp('remarks')} /></Field>
      </div>
    </Modal>
  );
}
