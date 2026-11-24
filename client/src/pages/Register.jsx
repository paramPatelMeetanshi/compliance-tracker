import { useEffect, useMemo, useState } from 'react';
import { Search, Download, ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmt, downloadCsv } from '../ctx.js';
import { Tabs, Field, CompanyPicker, Pager, usePaged, Empty, FilterToggle } from '../components/ui.jsx';
import usePending from '../hooks/usePending.js';

export default function Register() {
  const { today, notify, saved, meta, cname, reloadCompanies, isAdmin, uname } = useApp();
  const [rows, setRows] = useState(null); const [tab, setTab] = useState('all'); const [q, setQ] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const blank = { date: today, direction: 'INWARD', companyId: null, party: '', details: '', counterparty: '', docket: '', price: '', updateCompany: false };
  const [d, setD] = useState(blank); const [fopen, setFopen] = useState(false); const pend = usePending('register');
  const load = () => api.get('/register').then(setRows);
  useEffect(() => { load(); }, []);
  const label = (r) => (r.companyId ? cname(r.companyId) : r.party || '—');
  const base = useMemo(() => (rows || []).filter((r) => (!from || (r.date || '') >= from) && (!to || (r.date || '') <= to) && (!q || (label(r) + ' ' + (r.details || '') + (r.counterparty || '') + (r.docket || '')).toLowerCase().includes(q.toLowerCase()))), [rows, q, from, to]);
  const month = today.slice(0, 7); const mrows = (rows || []).filter((r) => (r.date || '').startsWith(month));
  const shown = base.filter((r) => tab === 'all' || r.direction === tab.toUpperCase()); const pg = usePaged(shown);
  const newRows = pend.creates.filter((p) => tab === 'all' || p.data.direction === tab.toUpperCase()); // sent by you / employees, waiting for the owner
  if (!rows) return <div className="muted">Loading…</div>;
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v })); const inp = (k) => (e) => set(k)(e.target.value);
  const save = async () => { try { const res = await api.post('/register', { ...d, party: d.companyId ? null : d.party || null }); saved(res, 'Entry saved.'); setD(blank); load(); reloadCompanies(); pend.reload(); } catch (e) { notify(e.message, true); } };
  return (
    <>
      <div className="panel panel-pad" style={{ marginBottom: 18 }}>
        <div className="row" style={{ marginBottom: 12 }}><h2 style={{ fontSize: '1.1rem' }}>New entry</h2><div className="grow" />
          <span className="muted num">This month: {mrows.length} entries · courier ₹{mrows.reduce((s, r) => s + (r.price || 0), 0)}</span></div>
        <div className="form" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
          <Field label="Date"><input type="date" className="input" value={d.date} onChange={inp('date')} /></Field>
          <Field label="Direction"><div className="seg"><button className={d.direction === 'INWARD' ? 'on in' : ''} onClick={() => set('direction')('INWARD')}>Inward</button><button className={d.direction === 'OUTWARD' ? 'on out' : ''} onClick={() => set('direction')('OUTWARD')}>Outward</button></div></Field>
          <Field label="Company" hint="Or type a party name below"><CompanyPicker value={d.companyId} onChange={set('companyId')} /></Field>
          <Field label="Party name (if not a client)"><input className="input" value={d.party} onChange={inp('party')} disabled={!!d.companyId} /></Field>
          <Field label="Details"><input className="input" list="rd" value={d.details} onChange={inp('details')} placeholder="DSC token, letter…" /><datalist id="rd">{meta.lookups.register_detail.options.map((o) => <option key={o.code} value={o.label} />)}</datalist></Field>
          <Field label="Sent to / received by"><input className="input" value={d.counterparty} onChange={inp('counterparty')} /></Field>
          <Field label="Docket no."><input className="input" value={d.docket} onChange={inp('docket')} /></Field>
          <Field label="Courier price (₹)"><input type="number" className="input" value={d.price} onChange={inp('price')} /></Field>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <label className="row" style={{ gap: 8, opacity: d.companyId ? 1 : .5 }}><input type="checkbox" disabled={!d.companyId} checked={d.updateCompany} onChange={(e) => set('updateCompany')(e.target.checked)} />Also update the company's file / DSC token location</label>
          <div className="grow" /><button className="btn pri" onClick={save}>{isAdmin ? 'Save entry' : 'Send for approval'}</button>
        </div>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[['all', 'All'], ['inward', 'Inward'], ['outward', 'Outward']].map(([key, label]) => ({ key, label, n: base.filter((r) => key === 'all' || r.direction === key.toUpperCase()).length }))} />
      <div className="panel">
        <div className="toolbar">
          <div className="search"><Search size={17} /><input className="input" placeholder="Search company, details, docket" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search register" /></div>
          <FilterToggle open={fopen} onToggle={() => setFopen(!fopen)} count={(from ? 1 : 0) + (to ? 1 : 0)} onClear={() => { setFrom(''); setTo(''); }} />
          <button className="btn" onClick={() => downloadCsv('register.csv', [['Date', 'Direction', 'Company', 'Details', 'Sent to / received by', 'Docket', 'Price'], ...shown.map((r) => [r.date, r.direction, label(r), r.details, r.counterparty, r.docket, r.price])])}><Download size={16} />Export Excel</button>
        </div>
        {fopen && <div className="filters">
          <div><label className="label">From date</label><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label className="label">To date</label><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        </div>}
        <div className="tablewrap" style={{ maxHeight: '60vh' }}>{shown.length || newRows.length ? <table className="t"><thead><tr><th>Date</th><th>In / Out</th><th>Company</th><th>Details</th><th>Sent to / received by</th><th>Docket</th><th>₹</th></tr></thead><tbody>
          {newRows.map((p) => { const x = p.data; return <tr key={`n${p.id}`} className="pendrow"><td className="num">{fmt(x.date || p.createdAt.slice(0, 10))}</td><td>{x.direction === 'INWARD' ? <span className="chip chip-green"><ArrowDownToLine size={12} /> Inward</span> : <span className="chip chip-amber"><ArrowUpFromLine size={12} /> Outward</span>}</td><td>{x.companyId ? cname(x.companyId) : x.party || '—'}<div className="pendnote"><span className="chip chip-amber">Sent for approval</span><small>{isAdmin ? `Sent by ${uname(p.createdBy)}` : 'Not added until the owner approves'}</small></div></td><td>{x.details || '—'}</td><td>{x.counterparty || '—'}</td><td className="num">{x.docket || '—'}</td><td className="num">{x.price ?? ''}</td></tr>; })}
          {pg.slice.map((r) => <tr key={r.id}><td className="num">{fmt(r.date)}</td><td>{r.direction === 'INWARD' ? <span className="chip chip-green"><ArrowDownToLine size={12} /> Inward</span> : <span className="chip chip-amber"><ArrowUpFromLine size={12} /> Outward</span>}</td><td>{label(r)}</td><td>{r.details || '—'}</td><td>{r.counterparty || '—'}</td><td className="num">{r.docket || '—'}</td><td className="num">{r.price ?? ''}</td></tr>)}
        </tbody></table> : <Empty title="No entries to show.">Older entries without a client company are visible to the owner only.</Empty>}</div>
        <Pager p={pg} />
      </div>
    </>
  );
}
