import { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, Plus, Download, X, Columns3, UserCheck, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmt, fmtTime, downloadCsv } from '../ctx.js';
import ChangeList from '../components/ChangeList.jsx';
import { KINDS } from './Activity.jsx';
import { Tabs, Modal, Field, LookupSelect, Pager, usePaged, Empty, Help, Chip } from '../components/ui.jsx';
import { LK, DEF, changeText } from '../fieldmeta.js';
import usePending from '../hooks/usePending.js';

// filters shown in the Filters panel (assignedTo is added separately for the owner)
const FILTER_FIELDS = [
  'status', 'method', 'site', 'pf', 'esic', 'bonus', 'pt', 'shop', 'minimumWages', 'glwf', 'factory', 'gratuityAct', 'contractLabourAct',
  'esign', 'dsc', 'documents', 'form5', 'specimenCard', 'designation', 'fileLocation', 'dscToken', 'letterStatus', 'fileRemark',
];
// every column the table can show (company name is always first)
const COLS = [
  ['fileNo', 'num'], ['status'], ['method'], ['site'], ['closingDate', 'date'], ['natureOfBusiness'],
  ['contactPerson'], ['contactNumber'], ['email'], ['companyAddress'], ['factoryAddress'],
  ['fileLocation'], ['dscToken'], ['letterStatus'], ['fileRemark'], ['instruction'],
  ['pf'], ['esic'], ['bonus'], ['pt'], ['shop'], ['minimumWages'], ['glwf'], ['glwfNumber'], ['factory'], ['gratuityAct'], ['contractLabourAct'],
  ['authorityName'], ['designation'], ['authorityName2'], ['designation2'], ['authorityName3'], ['designation3'],
  ['pfNumber'], ['pfRegion'], ['pfCoverageDate', 'date'], ['pfEmail'], ['pfMobile'],
  ['esign'], ['dsc'], ['dscValidOn', 'date'], ['dscInDate', 'date'], ['dscOutDate', 'date'], ['form5'], ['specimenCard'], ['documents'], ['pfRemarks'],
  ['esicNumber'], ['esicRegion'], ['esicCoverageDate', 'date'], ['esicEmail'], ['esicMobile'],
  ['factoryLicenseNumber'], ['finNumber'], ['planApproval'], ['factoryValidFrom', 'date'], ['factoryExpireDate', 'date'],
  ['hp'], ['employees'], ['stabilityDate', 'date'], ['factoryEmail'], ['factoryMobile'],
  ['panNumber'], ['gstNumber'], ['msmeNumber'], ['shopLicenseNumber'], ['ptRcNumber'], ['ptEcNumber'],
];
const DEFAULT_COLS = ['fileNo', 'status', 'method', 'pf', 'esic', 'esign', 'dsc', 'dscValidOn', 'authorityName', 'contactPerson'];
const STORE = 'trk.companyCols.v2';
const TABS_DEF = {
  Basic: [
    ['fileNo', 'num'], ['name', 'text'], ['assignedTo', 'staff'], ['site', 'select'],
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
    ['dsc', 'select'], ['dscValidOn', 'date'], ['dscInDate', 'date'], ['dscOutDate', 'date'], ['esign', 'select'],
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
    ['shopLicenseNumber', 'text'], ['ptRcNumber', 'text'], ['ptEcNumber', 'text'], ['glwfNumber', 'text'],
  ],
};

const ONLY_CODES = {
  form5: ['DONE', 'PENDING', 'ERROR', 'DSC'],
  specimenCard: ['DONE', 'PENDING'],
  documents: ['DONE', 'PENDING'],
};

const REG_ACTS = [
  ['pf', 'PF', 'registration_status'], ['esic', 'ESIC', 'registration_status'], ['bonus', 'Bonus', 'yes_no'],
  ['pt', 'PT', 'registration_status'], ['shop', 'Shop', 'yes_no'], ['minimumWages', 'Minimum Wages', 'yes_no'],
  ['glwf', 'GLWF', 'yes_no'], ['factory', 'Factory Act', 'registration_status'],
  ['gratuityAct', 'Gratuity Act', 'yes_no'], ['contractLabourAct', 'Contract Labour Act', 'yes_no'],
];

function getPendingRegs(c, opt) {
  const flag = (k, code) => opt(k, code)?.flag;
  if (!c.name || flag('company_status', c.status) === 'closed') return [];
  const out = [];
  for (const [f, label, lk] of REG_ACTS) {
    if (flag(lk, c[f]) === 'pending') out.push(`${label}: ${c[f] === 'IN_PROCESS' ? 'In Process' : 'Pending'}`);
  }
  if (flag('registration_status', c.pf) === 'active' && !c.pfNumber) out.push('PF Number missing');
  if (flag('registration_status', c.esic) === 'active' && !c.esicNumber) out.push('ESIC Number missing');
  if (flag('yes_no', c.glwf) === 'active' && !c.glwfNumber) out.push('GLWF No. missing');
  if (flag('registration_status', c.pt) === 'active' && !c.ptRcNumber && !c.ptEcNumber) out.push('PT RC/EC No. missing');
  if (flag('yes_no', c.shop) === 'active' && !c.shopLicenseNumber) out.push('Shop License No. missing');
  if (flag('registration_status', c.factory) === 'active') {
    if (!c.factoryLicenseNumber) out.push('Factory License No. missing');
    if (!c.planApproval) out.push('Plan Approval missing');
    if (!c.stabilityDate && !c.stability) out.push('Stability Certificate missing');
  }
  return out;
}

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
  const [vis, setVis] = useState(() => { try { const v = JSON.parse(localStorage.getItem(STORE)); return Array.isArray(v) ? v.filter((k) => k !== 'assignedTo') : DEFAULT_COLS; } catch { return DEFAULT_COLS; } });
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
    reg_pending: (c) => getPendingRegs(c, opt).length > 0,
  };
  const base = useMemo(() => companies.filter(match), [companies, f, dscIds]);
  const counts = Object.fromEntries(Object.keys(tabFn).map((k) => [k, base.filter(tabFn[k]).length]));
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return base.filter(tabFn[tab] || tabFn.all).filter((c) => !s || [c.name, c.fileNo, c.contactPerson, c.contactNumber, c.natureOfBusiness, c.pfNumber, c.esicNumber, c.glwfNumber, c.factoryLicenseNumber, c.panNumber, c.gstNumber, c.authorityName].some((x) => String(x || '').toLowerCase().includes(s)));
  }, [base, tab, q, dscIds]);
  const pg = usePaged(rows);
  const nActive = Object.keys(f).filter((k) => f[k]).length;
  const setFilter = (k, v) => setF((x) => ({ ...x, [k]: v || undefined }));
  const shownCols = COLS.filter(([k]) => vis.includes(k));
  const colLabel = (k) => (k === 'authorityName' ? 'Authority' : help(k, DEF[k]).label);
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
  const cardScope = useMemo(() => companies.filter((c) => !f.assignedTo || (f.assignedTo === '__none' ? !c.assignedTo : String(c.assignedTo) === f.assignedTo)), [companies, f.assignedTo]);
  const cardCounts = useMemo(() => ({
    total: cardScope.length,
    active: cardScope.filter((c) => c.status === 'ACTIVE').length,
    closed: cardScope.filter((c) => flag('company_status', c.status) === 'closed').length,
    hold: cardScope.filter((c) => c.status === 'HOLD').length,
    statement: cardScope.filter((c) => c.method === 'STATEMENT').length,
    call: cardScope.filter((c) => c.method === 'CALL').length,
    pf: cardScope.filter((c) => flag('registration_status', c.pf) === 'active').length,
    esic: cardScope.filter((c) => flag('registration_status', c.esic) === 'active').length,
    pt: cardScope.filter((c) => flag('registration_status', c.pt) === 'active').length,
    factory: cardScope.filter((c) => flag('registration_status', c.factory) === 'active').length,
    regPending: cardScope.filter((c) => getPendingRegs(c, opt).length > 0).length,
  }), [cardScope]);
  const HIDDEN_TAB_LABELS = { dsc_this_month: 'DSC due this month', both_inactive: 'eSign & DSC not active', stability_due: 'Stability due / expiring', reg_pending: 'Registrations & licenses pending / missing numbers' };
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
      {isAdmin && (
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="muted" style={{ fontSize: '.9rem' }}>Showing company summary for:</span>
          <select className="select" style={{ width: 190 }} value={f.assignedTo || ''} onChange={(e) => setFilter('assignedTo', e.target.value)} aria-label="Summary staff filter">
            <option value="">All staff</option>
            {staffList.map((u) => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            <option value="__none">Unassigned</option>
          </select>
        </div>
      )}

      {/* Top status summary cards */}
      <div className="kpi-grid" style={{ marginBottom: 12 }}>
        <button className="kpi blue" onClick={() => { setTab('all'); }}>
          <div><div className="big num">{cardCounts.total}</div><div className="klabel">Total companies</div></div>
        </button>
        <button className="kpi green" onClick={() => { setTab('active'); }}>
          <div><div className="big num">{cardCounts.active}</div><div className="klabel">Active companies</div></div>
        </button>
        <button className="kpi" onClick={() => { setTab('closed'); }}>
          <div><div className="big num">{cardCounts.closed}</div><div className="klabel">Closed companies</div></div>
        </button>
        <button className="kpi amber" onClick={() => { setTab('hold'); }}>
          <div><div className="big num">{cardCounts.hold}</div><div className="klabel">Hold companies</div></div>
        </button>
      </div>

      {/* Method & registration summary cards */}
      <div className="mini-cards">
        {[
          ['Statement', cardCounts.statement, tab === 'statement', () => setTab(tab === 'statement' ? 'all' : 'statement')],
          ['Call', cardCounts.call, tab === 'call', () => setTab(tab === 'call' ? 'all' : 'call')],
          ['PF', cardCounts.pf, f.pf === '__active', () => setFilter('pf', f.pf === '__active' ? undefined : '__active')],
          ['ESIC', cardCounts.esic, f.esic === '__active', () => setFilter('esic', f.esic === '__active' ? undefined : '__active')],
          ['PT', cardCounts.pt, f.pt === '__active', () => setFilter('pt', f.pt === '__active' ? undefined : '__active')],
          ['Factory Act', cardCounts.factory, f.factory === '__active', () => setFilter('factory', f.factory === '__active' ? undefined : '__active')],
          ['Reg. / Lic. Pending', cardCounts.regPending, tab === 'reg_pending', () => setTab(tab === 'reg_pending' ? 'all' : 'reg_pending')],
        ].map(([label, n, on, click]) => (
          <button key={label} className={`mcard ${on ? 'on' : ''}`} onClick={click}>
            <b className="num">{n}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>

      {HIDDEN_TAB_LABELS[tab] && (
        <div className="note row" style={{ marginBottom: 12, justifyContent: 'space-between' }}>
          <span>Filtered from Dashboard: <b>{HIDDEN_TAB_LABELS[tab]}</b> ({counts[tab]} companies)</span>
          <button className="btn sm" onClick={() => setTab('all')}><X size={14} />Show all</button>
        </div>
      )}

      <Tabs value={tab} onChange={setTab} tabs={[['all', 'All'], ['active', 'Active'], ['hold', 'Hold'], ['closed', 'Closed'], ['statement', 'Statement'], ['call', 'Call']].map(([key, label]) => ({ key, label, n: counts[key] }))} />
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
              <td>{c.name ? <b>{c.name}</b> : <span className="nm-miss">File #{c.fileNo}</span>}{tab === 'reg_pending' && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>{getPendingRegs(c, opt).map((lbl) => <span key={lbl} className="chip chip-amber" style={{ fontSize: '.74rem' }}>{lbl}</span>)}</div>}{pend.byId.get(c.id) && <div className="pendnote"><span className="chip chip-amber">Change sent for approval</span><small>{changeText(app, 'company', pend.byId.get(c.id).changes)}</small></div>}</td>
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
  const { byId, help, notify, saved, reloadCompanies, chip, companies, isAdmin, meta, uname, today, go } = useApp();
  const company = id ? byId.get(id) : null;
  const nextNo = companies.reduce((m, c) => Math.max(m, c.fileNo || 0), 0) + 1;
  const [d, setD] = useState(company || { fileNo: nextNo, status: 'ACTIVE', method: 'STATEMENT' }); const [tab, setTab] = useState('Basic'); const [work, setWork] = useState(null);
  useEffect(() => { if (id) Promise.all([api.get('/tasks'), api.get('/claims')]).then(([t, c]) => setWork({ t: t.filter((x) => x.companyId === id), c: c.filter((x) => x.companyId === id) })); }, [id]);
  const save = async () => {
    if (!d.name && !id) return notify('Enter the company name first.', true);
    try { const res = id ? await api.patch(`/companies/${id}`, d) : await api.post('/companies', d); await reloadCompanies(); saved(res, id ? 'Company saved.' : 'Company added.'); onClose(); } catch (e) { notify(e.message, true); setTab('Basic'); }
  };
  const tabs = id ? [...Object.keys(TABS_DEF), 'Fees', 'Work', 'History'] : [...Object.keys(TABS_DEF), 'Fees'];
  const feeRows = Array.isArray(d.fees) ? d.fees : [];
  const addFeeRow = () => setD((x) => ({ ...x, fees: [...(x.fees || []), { dept: '', fees: '', period: 'Monthly', revisionAmt: '', effectDate: '', status: 'Pending' }] }));
  const setFeeRow = (idx, key, val) => setD((x) => ({ ...x, fees: (x.fees || []).map((row, i) => (i === idx ? { ...row, [key]: val } : row)) }));
  const removeFeeRow = (idx) => setD((x) => ({ ...x, fees: (x.fees || []).filter((_, i) => i !== idx) }));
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
      : tab === 'Fees' ? (
        <div>
          <div className="row" style={{ marginBottom: 12 }}>
            <div className="grow muted" style={{ fontSize: '.9rem' }}>Department-wise fees, billing period, revisions, and payment status.</div>
            <button type="button" className="btn sm pri" onClick={addFeeRow}><Plus size={14} />Add fee</button>
          </div>
          <datalist id="fee-depts">
            <option value="PF" /><option value="ESIC" /><option value="PT" /><option value="Factory" /><option value="GLWF" /><option value="Bonus" /><option value="All / Package" />
          </datalist>
          {feeRows.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {feeRows.map((row, idx) => (
                <div key={idx} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 12, background: '#fafbfc' }}>
                  <div className="form" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                    <Field label="Dept"><input className="input" list="fee-depts" value={row.dept ?? ''} onChange={(e) => setFeeRow(idx, 'dept', e.target.value)} placeholder="PF / ESIC / Factory…" /></Field>
                    <Field label="Fees (₹)"><input type="number" className="input" value={row.fees ?? ''} onChange={(e) => setFeeRow(idx, 'fees', e.target.value === '' ? '' : Number(e.target.value))} /></Field>
                    <Field label="Period">
                      <select className="select" value={row.period || 'Monthly'} onChange={(e) => setFeeRow(idx, 'period', e.target.value)}>
                        <option value="Monthly">Monthly</option>
                        <option value="Quarterly">Quarterly</option>
                        <option value="Half Yearly">Half Yearly</option>
                        <option value="Yearly">Yearly</option>
                      </select>
                    </Field>
                    <Field label="Revision Amt (₹)"><input type="number" className="input" value={row.revisionAmt ?? ''} onChange={(e) => setFeeRow(idx, 'revisionAmt', e.target.value === '' ? '' : Number(e.target.value))} /></Field>
                    <Field label="Effect Date"><input type="date" className="input" value={row.effectDate ?? ''} onChange={(e) => setFeeRow(idx, 'effectDate', e.target.value)} /></Field>
                    <Field label="Status">
                      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        <select className="select" value={row.status || 'Pending'} onChange={(e) => setFeeRow(idx, 'status', e.target.value)}>
                          <option value="Pending">Pending</option>
                          <option value="Paid">Paid</option>
                        </select>
                        <button type="button" className="btn sm ghost danger" onClick={() => removeFeeRow(idx)} aria-label="Remove fee row"><Trash2 size={15} /></button>
                      </div>
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          ) : <Empty title="No fees added yet.">Click "+ Add fee" to add department fees, period, and revision details.</Empty>}
        </div>
      )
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
          {tab === 'Registration' && (() => {
            const missing = getPendingRegs(d, (k, code) => meta.lookups[k]?.options.find((o) => o.code === code));
            return (
              <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {missing.length > 0 && (
                  <div style={{ border: '1px solid var(--amber)', background: 'var(--amber-bg)', borderRadius: 12, padding: '10px 14px' }}>
                    <b style={{ fontSize: '.9rem', color: 'var(--amber)' }}>Pending / Missing registrations &amp; numbers ({missing.length}):</b>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                      {missing.map((lbl) => <span key={lbl} className="chip chip-amber" style={{ background: '#fff', fontSize: '.8rem' }}>{lbl}</span>)}
                    </div>
                  </div>
                )}
                <div className="note row" style={{ justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '.9rem' }}>Need dated reminders for <b>Plan Approval, Factory License, Stability, PF, or ESIC</b>? Track them in <b>Notes &amp; reminders</b>.</span>
                  <button type="button" className="btn sm" onClick={() => { onClose(); go('notes', { type: 'REGISTRATION_LICENSE', tab: 'pending' }); }}>Open Notes</button>
                </div>
              </div>
            );
          })()}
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
