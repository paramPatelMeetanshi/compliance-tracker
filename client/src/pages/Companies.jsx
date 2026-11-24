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
const FILTER_FIELDS = ['status', 'pf', 'pfLock', 'esic', 'pt', 'factory', 'er1', 'esign', 'dsc', 'documents', 'form5', 'specimenCard', 'pmvbry', 'cFee', 'weeklyOff', 'designation', 'fileLocation', 'dscToken', 'letterStatus', 'site', 'fileRemark'];
// every column the table can show (company name is always first)
const COLS = [['fileNo', 'num'], ['assignedTo', 'staff'], ['status'], ['site'], ['contactPerson'], ['email'], ['weeklyOff'], ['cFee'], ['pmvbry'], ['pf'], ['pfLock'], ['esic'], ['pt'], ['factory'], ['er1'], ['esign'], ['dsc'], ['dscValidOn', 'date'], ['authorityName'], ['designation'], ['documents'], ['form5'], ['specimenCard'], ['fileLocation'], ['letterStatus'], ['dscToken'], ['fileRemark'], ['hp'], ['employees'], ['stability'], ['validUpTo'], ['instruction']];
const DEFAULT_COLS = ['fileNo', 'assignedTo', 'status', 'pf', 'esic', 'esign', 'dsc', 'dscValidOn', 'contactPerson'];
const STORE = 'trk.companyCols';
const TABS_DEF = {
  Basic: [['fileNo', 'num'], ['name', 'text'], ['assignedTo', 'staff'], ['status', 'select'], ['site', 'select'], ['contactPerson', 'text'], ['email', 'text'], ['weeklyOff', 'select'], ['cFee', 'select'], ['instruction', 'area']],
  Registrations: [['pf', 'select'], ['pfLock', 'select'], ['esic', 'select'], ['pt', 'select'], ['factory', 'select'], ['er1', 'select'], ['pmvbry', 'select']],
  'Factory licence': [['hp', 'text'], ['employees', 'text'], ['stability', 'text'], ['validUpTo', 'text']],
  'eSign & DSC': [['esign', 'select'], ['dsc', 'select'], ['dscValidOn', 'date'], ['authorityName', 'text'], ['designation', 'select'], ['followUpOn', 'date'], ['followUpNote', 'area']],
  Documents: [['documents', 'select'], ['form5', 'select'], ['specimenCard', 'select']],
  'File location': [['fileLocation', 'select'], ['letterStatus', 'select'], ['dscToken', 'select'], ['fileRemark', 'select']],
};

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
  const match = (c) => {
    for (const k of FILTER_FIELDS) {
      const v = f[k]; if (!v) continue;
      if (v === '__active' || v === '__pending') { if (flag(LK[k], c[k]) !== v.slice(2)) return false; } else if (c[k] !== v) return false;
    }
    if (f.assignedTo) { if (f.assignedTo === '__none') { if (c.assignedTo) return false; } else if (String(c.assignedTo) !== f.assignedTo) return false; }
    if (f.hideClosed && flag('company_status', c.status) === 'closed') return false;
    return true;
  };
  const tabFn = { all: () => true, active: (c) => !['closed', 'na'].includes(flag('company_status', c.status)), statement: (c) => c.status === 'STATEMENT', call: (c) => c.status === 'CALL', closed: (c) => flag('company_status', c.status) === 'closed',
    dsc_this_month: (c) => (dscIds.this_month || []).includes(c.id) || (dscIds.expired || []).includes(c.id), both_inactive: (c) => (dscIds.both_inactive || []).includes(c.id) };
  const base = useMemo(() => companies.filter(match), [companies, f, dscIds]);
  const counts = Object.fromEntries(Object.keys(tabFn).map((k) => [k, base.filter(tabFn[k]).length]));
  const rows = useMemo(() => { const s = q.trim().toLowerCase(); return base.filter(tabFn[tab]).filter((c) => !s || [c.name, c.fileNo, c.contactPerson, c.authorityName].some((x) => String(x || '').toLowerCase().includes(s))); }, [base, tab, q, dscIds]);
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
      <Tabs value={tab} onChange={setTab} tabs={[['all', 'All'], ['active', 'Active'], ['statement', 'Statement'], ['call', 'Call Karva'], ['closed', 'Closed'], ['dsc_this_month', 'DSC due this month'], ['both_inactive', 'eSign & DSC not active']].map(([key, label]) => ({ key, label, n: counts[key] }))} />
      <div className="panel">
        <div className="toolbar">
          <div className="search"><Search size={17} /><input className="input" placeholder="Search by company, file no., contact person" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search companies" /></div>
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
  const { byId, help, notify, saved, reloadCompanies, chip, companies, isAdmin, meta, uname } = useApp();
  const company = id ? byId.get(id) : null;
  const nextNo = companies.reduce((m, c) => Math.max(m, c.fileNo || 0), 0) + 1;
  const [d, setD] = useState(company || { fileNo: nextNo, site: 'BHAVNAGAR', status: 'STATEMENT' }); const [tab, setTab] = useState('Basic'); const [work, setWork] = useState(null);
  useEffect(() => { if (id) Promise.all([api.get('/tasks'), api.get('/claims')]).then(([t, c]) => setWork({ t: t.filter((x) => x.companyId === id), c: c.filter((x) => x.companyId === id) })); }, [id]);
  const save = async () => {
    if (!d.name && !id) return notify('Enter the company name first.', true);
    try { const res = id ? await api.patch(`/companies/${id}`, d) : await api.post('/companies', d); await reloadCompanies(); saved(res, id ? 'Company saved.' : 'Company added.'); onClose(); } catch (e) { notify(e.message, true); setTab('Basic'); }
  };
  const tabs = id ? [...Object.keys(TABS_DEF), 'Work', 'History'] : Object.keys(TABS_DEF);
  const [hist, setHist] = useState(null);
  useEffect(() => { if (id && tab === 'History' && !hist) api.get(`/audit?companyId=${id}&limit=100`).then(setHist); }, [id, tab, hist]);
  const set = (k, v) => setD((x) => ({ ...x, [k]: v === '' ? null : v }));
  return (
    <Modal right title={d.name || (id ? `File #${d.fileNo}` : 'New company')} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button>{tab !== 'Work' && tab !== 'History' && <button className="btn pri" onClick={save}>{id ? (isAdmin ? 'Save changes' : 'Send for approval') : 'Add company'}</button>}</>}>
      <Tabs value={tab} onChange={setTab} tabs={tabs.map((t) => ({ key: t, label: t }))} />
      {!isAdmin && id && tab !== 'Work' && tab !== 'History' && <div className="note" style={{ marginBottom: 12 }}>Your changes are sent to the owner. They take effect once approved.</div>}
      {tab === 'History' ? (!hist ? 'Loading…' : hist.length ? <div>{hist.map((a) => <div key={a.id} className="hist"><div className="row"><b className="grow">{a.summary}</b><Chip color={KINDS[a.kind]?.[0]}>{KINDS[a.kind]?.[1]}</Chip></div><div className="muted" style={{ fontSize: '.9rem', marginBottom: 6 }}>{uname(a.userId)} · {fmtTime(a.at)}</div><ChangeList entity={a.entity} changes={a.changes} /></div>)}</div> : <p className="muted">No changes recorded for this company yet.</p>)
      : tab === 'Work' ? (!work ? 'Loading…' : <>
        <h3>Compliance / KYC ({work.t.length})</h3>{work.t.length ? <table className="t"><tbody>{work.t.map((x) => <tr key={x.id}><td>{chip('compliance_work', x.work)}</td><td>{x.details}</td><td>{chip('task_status', x.status)}</td></tr>)}</tbody></table> : <p className="muted">No jobs yet.</p>}
        <h3 style={{ marginTop: 18 }}>Claims ({work.c.length})</h3>{work.c.length ? <table className="t"><tbody>{work.c.map((x) => <tr key={x.id}><td>{chip('claim_work', x.work)}</td><td>{x.employee}</td><td>{chip('claim_status', x.status)}</td></tr>)}</tbody></table> : <p className="muted">No claims yet.</p>}</>)
        : <div className="form">{TABS_DEF[tab].map(([k, type]) => { const h = help(k, DEF[k]); return (
          <Field key={k} label={h.label} help={h.description} full={type === 'area'} hint={k === 'fileNo' ? 'Your own number for this company. Must be unique.' : k === 'assignedTo' && !isAdmin ? 'Only the owner can change who a company is assigned to.' : undefined}>
            {type === 'text' ? <input className="input" value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
              : type === 'num' ? <input type="number" min="1" className="input" value={d[k] ?? ''} onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))} />
              : type === 'area' ? <textarea className="input" rows={2} value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
              : type === 'date' ? <input type="date" className="input" value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
              : type === 'staff' ? <select className="select" value={d[k] ?? ''} disabled={!isAdmin} onChange={(e) => set(k, e.target.value ? Number(e.target.value) : null)}><option value="">— Unassigned —</option>{meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
              : <LookupSelect lk={LK[k]} value={d[k]} onChange={(v) => set(k, v)} />}
          </Field>); })}</div>}
    </Modal>
  );
}
