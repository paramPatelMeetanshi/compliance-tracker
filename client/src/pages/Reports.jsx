import { useEffect, useMemo, useState } from 'react';
import { Download, Printer, Search, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../api.js';
import { useApp, downloadCsv } from '../ctx.js';
import { Pager, usePaged, Empty, FilterToggle } from '../components/ui.jsx';

const DOCS = [['documents', 'DOC'], ['form5', 'FORM 5'], ['specimenCard', 'SPE.CARD']];

export default function Reports() {
  const { byId, chip, lab, go, help, meta, isAdmin, uname } = useApp();
  const [rows, setRows] = useState(null); const [open, setOpen] = useState(false);
  const [f, setF] = useState({ q: '', who: '', status: '', esign: '', dsc: '', jobs: '', jobType: '', claims: '', claimType: '', docs: '', showAll: false });
  useEffect(() => { api.get('/report/company-wise').then(setRows); }, []);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const docName = Object.fromEntries(DOCS.map(([k, d]) => [k, help(k, d).label]));
  const shown = useMemo(() => (rows || []).filter((r) => {
    const c = byId.get(r.companyId); if (!c) return false;
    const nothing = !r.tasks && !r.claims && !r.docs.length;
    if (nothing && !f.showAll) return false;
    if (f.q && !`${c.name} ${c.fileNo}`.toLowerCase().includes(f.q.toLowerCase())) return false;
    if (f.who && (f.who === '__none' ? c.assignedTo : String(c.assignedTo) !== f.who)) return false;
    if (f.status && c.status !== f.status) return false;
    if (f.esign && r.esign !== f.esign) return false;
    if (f.dsc && r.dsc !== f.dsc) return false;
    const jobs = f.jobType ? r.tasksByWork[f.jobType] || 0 : r.tasks; if (f.jobs === 'yes' && !jobs) return false; if (f.jobs === 'no' && jobs) return false;
    if (f.jobType && !f.jobs && !jobs) return false;
    const cl = f.claimType ? r.claimsByWork[f.claimType] || 0 : r.claims; if (f.claims === 'yes' && !cl) return false; if (f.claims === 'no' && cl) return false;
    if (f.claimType && !f.claims && !cl) return false;
    if (f.docs === 'any' && !r.docs.length) return false; if (f.docs === 'none' && r.docs.length) return false;
    if (DOCS.some(([k]) => f.docs === k) && !r.docs.includes(f.docs)) return false;
    return true;
  }).sort((a, b) => b.tasks + b.claims + b.docs.length - (a.tasks + a.claims + a.docs.length)), [rows, f, byId]);
  const pg = usePaged(shown, 40);
  if (!rows) return <div className="muted">Loading…</div>;
  const nActive = Object.entries(f).filter(([k, v]) => k !== 'q' && v).length;
  const clear = () => setF({ q: '', who: '', status: '', esign: '', dsc: '', jobs: '', jobType: '', claims: '', claimType: '', docs: '', showAll: false });
  const Sel = ({ k, label, children, w }) => <div><label className="label">{label}</label><select className="select" value={f[k]} onChange={set(k)} style={w ? { width: w } : undefined}>{children}</select></div>;
  const breakdown = (by, lk) => Object.entries(by).map(([w, n]) => `${lab(lk, w)} ${n}`).join(' · ');
  return (
    <div className="panel">
      <div className="toolbar">
        <div className="search"><Search size={17} /><input className="input" placeholder="Search company or file no." value={f.q} onChange={set('q')} aria-label="Search" /></div>
        <FilterToggle open={open} onToggle={() => setOpen(!open)} count={nActive} onClear={clear} />
        <button className="btn" onClick={() => downloadCsv('company-wise-pending.csv', [['Company', 'Assigned to', 'Status', 'Pending KYC', 'Pending claims', 'Documents pending', 'eSign', 'DSC'], ...shown.map((r) => { const c = byId.get(r.companyId); return [c?.name, uname(c?.assignedTo), lab('company_status', c?.status), r.tasks, r.claims, r.docs.map((d) => docName[d]).join(' / '), lab('signature_status', r.esign), lab('signature_status', r.dsc)]; })])}><Download size={16} />Export Excel</button>
        <button className="btn" onClick={() => window.print()}><Printer size={16} />Print</button>
      </div>
      {open && <div className="filters">
        {isAdmin && <Sel k="who" label="Assigned to"><option value="">All staff</option><option value="__none">Unassigned</option>{meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Sel>}
        <Sel k="status" label="Company status"><option value="">All</option>{meta.lookups.company_status.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</Sel>
        <Sel k="jobs" label="Pending KYC"><option value="">Any</option><option value="yes">Has pending KYC</option><option value="no">No pending KYC</option></Sel>
        <Sel k="jobType" label="KYC type"><option value="">All types</option>{meta.lookups.compliance_work.options.filter((o) => o.active).map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</Sel>
        <Sel k="claims" label="Pending claims"><option value="">Any</option><option value="yes">Has pending claims</option><option value="no">No pending claims</option></Sel>
        <Sel k="claimType" label="Claim type"><option value="">All types</option>{meta.lookups.claim_work.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</Sel>
        <Sel k="docs" label="Documents pending"><option value="">Any</option><option value="any">Something pending</option><option value="none">Nothing pending</option>{DOCS.map(([k]) => <option key={k} value={k}>{docName[k]} pending</option>)}</Sel>
        <Sel k="esign" label="eSign status"><option value="">All</option>{meta.lookups.signature_status.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</Sel>
        <Sel k="dsc" label="DSC status"><option value="">All</option>{meta.lookups.signature_status.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</Sel>
        <div><label className="label">Companies with nothing pending</label><label className="row" style={{ gap: 8, minHeight: 40 }}><input type="checkbox" checked={f.showAll} onChange={set('showAll')} />Show them too</label></div>
      </div>}
      <div className="muted" style={{ padding: '8px 14px' }}>{shown.length} companies{f.showAll ? '' : ' with open work'}.</div>
      <div className="tablewrap">{shown.length ? <table className="t"><thead><tr><th>#</th><th>Company</th><th>Assigned to</th><th>Pending KYC</th><th>Pending claims</th><th>Documents pending</th><th>eSign</th><th>DSC</th></tr></thead><tbody>
        {pg.slice.map((r, i) => { const c = byId.get(r.companyId); const q = { assignee: c?.assignedTo ? String(c.assignedTo) : '__none' }; return <tr key={r.companyId}><td className="num muted">{pg.page * pg.size + i + 1}</td><td><b>{c?.name}</b><div className="muted" style={{ fontSize: '.82rem' }}>File {c?.fileNo}</div></td><td>{c?.assignedTo ? uname(c.assignedTo) : '—'}</td>
          <td>{r.tasks ? <a style={{ cursor: 'pointer' }} className="chip chip-amber num" title={breakdown(r.tasksByWork, 'compliance_work')} onClick={() => go('tasks', { tab: 'pending', ...q })}>{r.tasks}</a> : '—'}{r.tasks > 0 && <div className="muted" style={{ fontSize: '.82rem' }}>{breakdown(r.tasksByWork, 'compliance_work')}</div>}</td>
          <td>{r.claims ? <a style={{ cursor: 'pointer' }} className="chip chip-blue num" title={breakdown(r.claimsByWork, 'claim_work')} onClick={() => go('claims', { tab: 'pending', ...q })}>{r.claims}</a> : '—'}{r.claims > 0 && <div className="muted" style={{ fontSize: '.82rem' }}>{breakdown(r.claimsByWork, 'claim_work')}</div>}</td>
          <td>{r.docs.length ? r.docs.map((d) => <span key={d} className="chip chip-amber" style={{ marginRight: 4 }}>{docName[d]}</span>) : '—'}</td><td>{chip('signature_status', r.esign)}</td><td>{chip('signature_status', r.dsc)}</td></tr>; })}
      </tbody></table> : <Empty title="Nothing matches.">Clear a filter, or turn on “Show them too”.</Empty>}</div>
      <Pager p={pg} />
    </div>
  );
}
