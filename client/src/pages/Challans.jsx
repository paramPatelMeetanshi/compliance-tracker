import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmtMonth } from '../ctx.js';
import { Pager, usePaged, Empty, CompanyPicker, FilterToggle } from '../components/ui.jsx';

// One status dropdown. `pending` = an employee's change that is waiting for the owner.
function Cell({ value, pending, onChange, label }) {
  const { opt, meta } = useApp();
  const col = opt('challan_status', value)?.color || 'gray';
  return (
    <select className={`select chip-${value ? col : 'gray'} ${pending ? 'pendcell' : ''}`} style={{ minWidth: 98, fontWeight: 500 }} value={value || ''} onChange={(e) => onChange(e.target.value)} aria-label={label} title={pending ? 'Waiting for owner approval' : undefined}>
      <option value="">—</option>{meta.lookups.challan_status.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
    </select>
  );
}

// the financial year (April to March) that a given date falls in
const fyStart = (iso) => (+iso.slice(5, 7) >= 4 ? +iso.slice(0, 4) : +iso.slice(0, 4) - 1);

export default function Challans({ params = {} }) {
  const { today, meta, isAdmin, saved, notify } = useApp();
  const [view, setView] = useState('month'); // 'month' = all companies, one month | 'company' = one company, 12 months
  const [pend, setPend] = useState({}); // my requests waiting for approval: `${companyId}|${month}|${item}` -> status
  const items = meta.lookups.challan_item.options.filter((o) => o.active);
  const loadPend = () => { if (!isAdmin) api.get('/requests?status=pending&entity=challan').then((r) => setPend(Object.fromEntries(r.map((x) => [`${x.data.companyId}|${x.data.month}|${x.data.item}`, x.data.status || ''])))); };
  useEffect(loadPend, []);
  const set = async (companyId, month, item, status, apply) => {
    try {
      const res = await api.put('/challans', { companyId, month, item, status: status || null });
      if (res?.pending) setPend((p) => ({ ...p, [`${companyId}|${month}|${item}`]: status || '' })); else apply(status || undefined);
      saved(res, 'Saved.');
    } catch (e) { notify(e.message, true); }
  };
  return (
    <>
      <div className="seg" style={{ marginBottom: 14 }} role="tablist" aria-label="Compliance view">
        <button className={view === 'month' ? 'on in' : ''} onClick={() => setView('month')}>All companies · one month</button>
        <button className={view === 'company' ? 'on in' : ''} onClick={() => setView('company')}>One company · 12 months</button>
      </div>
      {!isAdmin && <div className="note" style={{ marginBottom: 12 }}>Changes you make here go to the owner for approval. A cell with an amber outline is waiting for approval.</div>}
      {view === 'month' ? <ByMonth items={items} pend={pend} set={set} today={today} params={params} /> : <ByCompany items={items} pend={pend} set={set} today={today} />}
    </>
  );
}

function ByMonth({ items, pend, set, today, params = {} }) {
  const { companies, meta, opt, isAdmin, uname } = useApp();
  const [month, setMonth] = useState(params.month || today.slice(0, 7)); const [cells, setCells] = useState({}); const [q, setQ] = useState(''); const [who, setWho] = useState(params.assignee || ''); const [onlyPending, setOnly] = useState(!!params.onlyPending); const [fopen, setFopen] = useState(false);
  useEffect(() => { api.get(`/challans?month=${month}`).then((r) => setCells(Object.fromEntries(r.map((x) => [`${x.companyId}|${x.item}`, x.status])))); }, [month]);
  const val = (c, i) => (`${c.id}|${month}|${i.code}` in pend ? pend[`${c.id}|${month}|${i.code}`] : cells[`${c.id}|${i.code}`]);
  const open = (c, i) => { const f = opt('challan_status', val(c, i))?.flag; return f !== 'done' && f !== 'na'; };
  const rows = useMemo(() => companies.filter((c) => c.name && !['closed', 'na'].includes(opt('company_status', c.status)?.flag) && (!who || (who === '__none' ? !c.assignedTo : String(c.assignedTo) === who)) && (!q || c.name.toLowerCase().includes(q.toLowerCase())) && (!onlyPending || items.some((i) => open(c, i)))), [companies, q, who, onlyPending, cells, pend]);
  const pg = usePaged(rows, 30);
  return (
    <div className="panel">
      <div className="toolbar">
        <input type="month" className="input" style={{ width: 170 }} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
        <div className="search"><Search size={17} /><input className="input" placeholder="Search company" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <FilterToggle open={fopen} onToggle={() => setFopen(!fopen)} count={(who ? 1 : 0) + (onlyPending ? 1 : 0)} onClear={() => { setWho(''); setOnly(false); }} />
      </div>
      {fopen && <div className="filters">
        {isAdmin && <div><label className="label">Assigned to</label><select className="select" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Assigned to"><option value="">All staff</option><option value="__none">Unassigned</option>{meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>}
        <div><label className="label">Pending only</label><label className="row" style={{ gap: 8, minHeight: 40 }}><input type="checkbox" checked={onlyPending} onChange={(e) => setOnly(e.target.checked)} />Only companies with something pending</label></div>
      </div>}
      <div className="tablewrap" style={{ maxHeight: '66vh' }}>{rows.length ? <table className="t"><thead><tr><th>Company</th><th>Assigned to</th>{items.map((i) => <th key={i.code}>{i.label}</th>)}</tr></thead><tbody>
        {pg.slice.map((c) => <tr key={c.id}><td className="sticky1"><b>{c.name}</b></td><td>{c.assignedTo ? uname(c.assignedTo) : '—'}</td>
          {items.map((i) => <td key={i.code}><Cell value={val(c, i)} pending={`${c.id}|${month}|${i.code}` in pend} label={`${c.name} ${i.label}`}
            onChange={(s) => set(c.id, month, i.code, s, (v) => setCells((x) => ({ ...x, [`${c.id}|${i.code}`]: v })))} /></td>)}</tr>)}
      </tbody></table> : <Empty title="No companies to show.">Change the filters above.</Empty>}</div>
      <Pager p={pg} />
    </div>
  );
}

function ByCompany({ items, pend, set, today }) {
  const { cname, byId } = useApp();
  const [cid, setCid] = useState(null); const [fy, setFy] = useState(fyStart(today)); const [cells, setCells] = useState({});
  useEffect(() => { if (cid) api.get(`/challans?companyId=${cid}`).then((r) => setCells(Object.fromEntries(r.map((x) => [`${x.month}|${x.item}`, x.status])))); else setCells({}); }, [cid]);
  const months = Array.from({ length: 12 }, (_, i) => { const m = ((i + 3) % 12) + 1; const y = m >= 4 ? fy : fy + 1; return `${y}-${String(m).padStart(2, '0')}`; });
  const val = (m, i) => (`${cid}|${m}|${i.code}` in pend ? pend[`${cid}|${m}|${i.code}`] : cells[`${m}|${i.code}`]);
  const years = []; for (let y = fyStart(today) + 1; y >= fyStart(today) - 3; y--) years.push(y);
  return (
    <div className="panel">
      <div className="toolbar">
        <div style={{ minWidth: 300, flex: 1 }}><CompanyPicker value={cid} onChange={setCid} placeholder="Choose a company…" /></div>
        <select className="select" style={{ width: 240 }} value={fy} onChange={(e) => setFy(Number(e.target.value))} aria-label="Financial year">{years.map((y) => <option key={y} value={y}>Apr {y} – Mar {y + 1}</option>)}</select>
        {cid && <b>{cname(cid)}</b>}
      </div>
      {cid ? <div className="tablewrap"><table className="t"><thead><tr><th>Month</th>{items.map((i) => <th key={i.code}>{i.label}</th>)}</tr></thead><tbody>
        {months.map((m) => <tr key={m} style={m === today.slice(0, 7) ? { background: 'var(--saffron-bg)' } : undefined}><td><b>{fmtMonth(m)}</b></td>
          {items.map((i) => <td key={i.code}><Cell value={val(m, i)} pending={`${cid}|${m}|${i.code}` in pend} label={`${byId.get(cid)?.name} ${fmtMonth(m)} ${i.label}`}
            onChange={(s) => set(cid, m, i.code, s, (v) => setCells((x) => ({ ...x, [`${m}|${i.code}`]: v })))} /></td>)}</tr>)}
      </tbody></table></div> : <Empty title="Pick a company.">You will see its monthly returns &amp; receipts for all 12 months of the financial year.</Empty>}
    </div>
  );
}
