import { useEffect, useMemo, useState } from 'react';
import { Search, Download, ChevronDown, ChevronRight } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmtTime, downloadCsv } from '../ctx.js';
import { ENTITY } from '../fieldmeta.js';
import { Pager, usePaged, Empty, Chip, FilterToggle } from '../components/ui.jsx';
import ChangeList from '../components/ChangeList.jsx';

export const KINDS = { change: ['blue', 'Changed'], request: ['amber', 'Requested'], approved: ['green', 'Approved'], rejected: ['red', 'Rejected'], cancelled: ['gray', 'Cancelled'], login: ['gray', 'Signed in'], logout: ['gray', 'Signed out'], export: ['blue', 'Exported'], denied: ['red', 'Blocked'], system: ['gray', 'System'] };

export default function Activity() {
  const { isAdmin, meta, uname, cname } = useApp();
  const [rows, setRows] = useState(null); const [q, setQ] = useState(''); const [kind, setKind] = useState(''); const [who, setWho] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [open, setOpen] = useState({}); const [fopen, setFopen] = useState(false);
  useEffect(() => { api.get('/audit?limit=1000').then(setRows); }, []);
  const shown = useMemo(() => (rows || []).filter((a) => (!kind || a.kind === kind) && (!who || String(a.userId) === who || String(a.requestedBy) === who) && (!from || a.at.slice(0, 10) >= from) && (!to || a.at.slice(0, 10) <= to) && (!q || (a.summary + uname(a.userId)).toLowerCase().includes(q.toLowerCase()))), [rows, kind, who, from, to, q]);
  const pg = usePaged(shown, 30);
  if (!rows) return <div className="muted">Loading…</div>;
  return (
    <div className="panel">
      <div className="toolbar">
        <div className="search"><Search size={17} /><input className="input" placeholder="Search activity" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" /></div>
        <FilterToggle open={fopen} onToggle={() => setFopen(!fopen)} count={[kind, who, from, to].filter(Boolean).length} onClear={() => { setKind(''); setWho(''); setFrom(''); setTo(''); }} />
        <button className="btn" onClick={() => downloadCsv('activity-log.csv', [['When', 'Who', 'Type', 'What', 'Company', 'Details'], ...shown.map((a) => [fmtTime(a.at), uname(a.userId), KINDS[a.kind]?.[1], a.summary, a.companyId ? cname(a.companyId) : '', (a.changes || []).map((c) => `${c.field}: ${c.from ?? '—'} -> ${c.to ?? '—'}`).join('; ')])])}><Download size={16} />Export Excel</button>
      </div>
      {fopen && <div className="filters">
        <div><label className="label">Type</label><select className="select" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type"><option value="">All types</option>{Object.entries(KINDS).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
        {isAdmin && <div><label className="label">Person</label><select className="select" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Person"><option value="">Everyone</option>{meta.staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>}
        <div><label className="label">From date</label><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className="label">To date</label><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>}
      <div className="tablewrap">{shown.length ? <table className="t"><thead><tr><th style={{ width: 28 }} /><th>When</th><th>Who</th><th>Type</th><th>What</th><th>Company</th></tr></thead><tbody>
        {pg.slice.map((a) => { const [col, lab] = KINDS[a.kind] || ['gray', a.kind]; const has = a.changes?.length > 0 || a.items?.length > 0; return [
          <tr key={a.id} className={has ? 'click' : ''} onClick={() => has && setOpen((o) => ({ ...o, [a.id]: !o[a.id] }))}>
            <td>{has ? (open[a.id] ? <ChevronDown size={16} /> : <ChevronRight size={16} />) : null}</td><td className="num" style={{ whiteSpace: 'nowrap' }}>{fmtTime(a.at)}</td>
            <td>{uname(a.userId)}{a.requestedBy && a.requestedBy !== a.userId ? <div className="muted" style={{ fontSize: '.82rem' }}>for {uname(a.requestedBy)}</div> : null}</td>
            <td><Chip color={col}>{lab}</Chip></td><td>{a.summary}{a.ip ? <div className="muted" style={{ fontSize: '.82rem' }}>{a.ip}{a.device ? ` · ${a.device}` : ''}</div> : null}{a.note ? <div className="muted" style={{ fontSize: '.86rem' }}>“{a.note}”</div> : null}</td><td>{a.companyId ? cname(a.companyId) : a.companyIds?.length ? `${a.companyIds.length} companies` : <span className="muted">—</span>}</td></tr>,
          open[a.id] && <tr key={a.id + 'c'}><td /><td colSpan={5} style={{ background: '#fafcfa' }}>{a.items?.length ? <table className="t changes"><thead><tr><th>Company</th><th>Was assigned to</th><th /><th>Now assigned to</th></tr></thead><tbody>{a.items.map((i) => <tr key={i.companyId}><td>{cname(i.companyId)}</td><td>{i.from ? uname(i.from) : <span className="muted">Unassigned</span>}</td><td className="arrow">→</td><td><b>{i.to ? uname(i.to) : 'Unassigned'}</b></td></tr>)}</tbody></table> : <ChangeList entity={a.entity} changes={a.changes} entityLabel={ENTITY[a.entity]?.name} />}</td></tr>]; })}
      </tbody></table> : <Empty title="No activity found.">{isAdmin ? 'Changes, requests and decisions will be listed here.' : 'Your requests and changes to your companies will be listed here.'}</Empty>}</div>
      <Pager p={pg} />
    </div>
  );
}
