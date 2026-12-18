import { useEffect, useMemo, useState } from 'react';
import { Search, Download } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmtMonth, downloadCsv, plural } from '../ctx.js';
import { Pager, usePaged, Empty, CompanyPicker, FilterToggle } from '../components/ui.jsx';

// One status dropdown. `pending` = an employee's change that is waiting for the owner.
function Cell({ value, pending, onChange, label }) {
  const { opt, meta } = useApp();
  const col = opt('challan_status', value)?.color || 'gray';
  return (
    <select className={`select chip-${value ? col : 'gray'} ${pending ? 'pendcell' : ''}`} style={{ minWidth: 112, fontWeight: 500 }} value={value || ''} onChange={(e) => onChange(e.target.value)} aria-label={label} title={pending ? 'Waiting for owner approval' : undefined}>
      <option value="">—</option>{meta.lookups.challan_status.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
    </select>
  );
}

// the financial year (April to March) that a given date falls in
const fyStart = (iso) => (+iso.slice(5, 7) >= 4 ? +iso.slice(0, 4) : +iso.slice(0, 4) - 1);
const isDueInMonth = (item, ym) => {
  if (!item.dueMonths || !item.dueMonths.length) return true;
  return item.dueMonths.includes(+ym.slice(5, 7));
};

const TRACK_ITEMS = [
  { code: 'PF_CHALLAN', label: 'PF Return' },
  { code: 'ESIC_CHALLAN', label: 'ESIC Return' },
  { code: 'PF_RECEIPT', label: 'PF Receipt' },
  { code: 'ESIC_RECEIPT', label: 'ESIC Receipt' },
];

export default function Challans({ params = {} }) {
  const { today, meta, isAdmin, saved, notify } = useApp();
  const [view, setView] = useState('month'); // 'month' | 'company' | 'pending'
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
        <button className={view === 'pending' ? 'on in' : ''} onClick={() => setView('pending')}>Pending months</button>
      </div>
      {!isAdmin && <div className="note" style={{ marginBottom: 12 }}>Changes you make here go to the owner for approval. A cell with an amber outline is waiting for approval.</div>}
      {view === 'month'
        ? <ByMonth items={items} pend={pend} set={set} today={today} params={params} />
        : view === 'company'
          ? <ByCompany items={items} pend={pend} set={set} today={today} />
          : <PendingMonths today={today} />}
    </>
  );
}

function ByMonth({ items, pend, set, today, params = {} }) {
  const { companies, meta, opt, isAdmin, uname } = useApp();
  const [month, setMonth] = useState(params.month || today.slice(0, 7));
  const [cells, setCells] = useState({});
  const [q, setQ] = useState('');
  const [who, setWho] = useState(params.assignee && params.assignee !== '__none' ? params.assignee : '');
  const [onlyPending, setOnly] = useState(!!params.onlyPending);
  const [itemFilter, setItemFilter] = useState('');
  const [fopen, setFopen] = useState(false);

  useEffect(() => { api.get(`/challans?month=${month}`).then((r) => setCells(Object.fromEntries(r.map((x) => [`${x.companyId}|${x.item}`, x.status])))); }, [month]);

  const val = (c, i) => (`${c.id}|${month}|${i.code}` in pend ? pend[`${c.id}|${month}|${i.code}`] : cells[`${c.id}|${i.code}`]);
  const isMarkedPending = (c, i) => opt('challan_status', val(c, i))?.flag === 'pending';
  const open = (c, i) => { const f = opt('challan_status', val(c, i))?.flag; return f !== 'done' && f !== 'na'; };

  const activeCompanies = useMemo(() => companies.filter((c) => c.name && !['closed', 'na'].includes(opt('company_status', c.status)?.flag) && (!who || String(c.assignedTo) === who) && (!q || c.name.toLowerCase().includes(q.toLowerCase()))), [companies, q, who]);

  const itemPendingCounts = useMemo(() => {
    const out = {};
    for (const i of items) out[i.code] = activeCompanies.filter((c) => isMarkedPending(c, i)).length;
    return out;
  }, [activeCompanies, items, cells, pend, month]);

  const totalPendingAny = useMemo(() => activeCompanies.filter((c) => items.some((i) => isMarkedPending(c, i))).length, [activeCompanies, items, cells, pend, month]);

  const rows = useMemo(() => activeCompanies.filter((c) => {
    if (itemFilter) return isMarkedPending(c, { code: itemFilter });
    if (onlyPending) return items.some((i) => open(c, i));
    return true;
  }), [activeCompanies, itemFilter, onlyPending, cells, pend, month, items]);

  const pg = usePaged(rows, 30);

  return (
    <>
      {/* Work-type-wise pending cards: core items + any periodic return that has pending > 0 */}
      <div className="mini-cards" aria-label="Compliance pending summary">
        <button className={`mcard ${!itemFilter ? 'on' : ''}`} onClick={() => setItemFilter('')}>
          <b className="num">{totalPendingAny}</b>
          <span>Companies pending</span>
        </button>
        {items.filter((i) => ['PF_CHALLAN', 'ESIC_CHALLAN', 'PT', 'PF_RECEIPT', 'ESIC_RECEIPT', 'ER_1'].includes(i.code) || (itemPendingCounts[i.code] || 0) > 0 || itemFilter === i.code).map((i) => (
          <button key={i.code} className={`mcard ${itemFilter === i.code ? 'on' : ''}`} onClick={() => setItemFilter(itemFilter === i.code ? '' : i.code)}>
            <b className="num">{itemPendingCounts[i.code] || 0}</b>
            <span>{i.label}</span>
          </button>
        ))}
      </div>

      <div className="panel">
        <div className="toolbar">
          <input type="month" className="input" style={{ width: 170 }} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
          <div className="search"><Search size={17} /><input className="input" placeholder="Search company" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <FilterToggle open={fopen} onToggle={() => setFopen(!fopen)} count={(who ? 1 : 0) + (onlyPending ? 1 : 0) + (itemFilter ? 1 : 0)} onClear={() => { setWho(''); setOnly(false); setItemFilter(''); }} />
        </div>
        {fopen && (
          <div className="filters">
            {isAdmin && <div><label className="label">Assigned to</label><select className="select" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Assigned to"><option value="">All staff</option>{meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>}
            <div><label className="label">Pending only</label><label className="row" style={{ gap: 8, minHeight: 40 }}><input type="checkbox" checked={onlyPending} onChange={(e) => setOnly(e.target.checked)} />Only companies with something open</label></div>
          </div>
        )}
        <div className="tablewrap" style={{ maxHeight: '66vh' }}>
          {rows.length ? (
            <table className="t">
              <thead>
                <tr>
                  <th className="sticky1" style={{ zIndex: 2 }}>Company</th>
                  <th>Assigned to</th>
                  {items.map((i) => {
                    const dueNow = isDueInMonth(i, month);
                    return (
                      <th key={i.code} style={dueNow && i.dueMonths?.length ? { background: 'var(--saffron-bg)', color: 'var(--saffron-ink)' } : undefined}>
                        <div>{i.label}</div>
                        {i.dueNote && <div style={{ fontSize: '.7rem', fontWeight: 400, opacity: 0.85, whiteSpace: 'normal', maxWidth: 112 }}>{i.dueNote}</div>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {pg.slice.map((c) => (
                  <tr key={c.id}>
                    <td className="sticky1"><b>{c.name}</b></td>
                    <td>{c.assignedTo ? uname(c.assignedTo) : '—'}</td>
                    {items.map((i) => (
                      <td key={i.code}>
                        <Cell value={val(c, i)} pending={`${c.id}|${month}|${i.code}` in pend} label={`${c.name} ${i.label}`}
                          onChange={(s) => set(c.id, month, i.code, s, (v) => setCells((x) => ({ ...x, [`${c.id}|${i.code}`]: v })))} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty title="No companies to show.">Change the filters or click another card above.</Empty>}
        </div>
        <Pager p={pg} />
      </div>
    </>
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
      {cid ? (
        <div className="tablewrap">
          <table className="t">
            <thead>
              <tr>
                <th>Month</th>
                {items.map((i) => (
                  <th key={i.code}>
                    <div>{i.label}</div>
                    {i.dueNote && <div style={{ fontSize: '.7rem', fontWeight: 400, color: 'var(--muted)', whiteSpace: 'normal', maxWidth: 112 }}>{i.dueNote}</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m} style={m === today.slice(0, 7) ? { background: 'var(--saffron-bg)' } : undefined}>
                  <td><b>{fmtMonth(m)}</b></td>
                  {items.map((i) => {
                    const dueNow = isDueInMonth(i, m);
                    return (
                      <td key={i.code} style={!dueNow && i.dueMonths?.length ? { opacity: 0.45 } : undefined}>
                        <Cell value={val(m, i)} pending={`${cid}|${m}|${i.code}` in pend} label={`${byId.get(cid)?.name} ${fmtMonth(m)} ${i.label}`}
                          onChange={(s) => set(cid, m, i.code, s, (v) => setCells((x) => ({ ...x, [`${m}|${i.code}`]: v })))} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty title="Pick a company.">You will see its monthly returns &amp; receipts for all 12 months of the financial year.</Empty>}
    </div>
  );
}

function PendingMonths() {
  const { byId, meta, isAdmin, uname } = useApp();
  const [all, setAll] = useState(null);
  const [q, setQ] = useState('');
  const [who, setWho] = useState('');
  const [item, setItem] = useState(''); // '' | PF_CHALLAN | ESIC_CHALLAN | PF_RECEIPT | ESIC_RECEIPT
  const [minMonths, setMinMonths] = useState(1);

  useEffect(() => { api.get('/challans?all=1').then(setAll); }, []);

  const summary = useMemo(() => {
    if (!all) return [];
    const byComp = new Map();
    for (const r of all) {
      if (r.status !== 'PENDING') continue;
      if (!TRACK_ITEMS.some((t) => t.code === r.item)) continue;
      if (!byComp.has(r.companyId)) byComp.set(r.companyId, { companyId: r.companyId, byItem: { PF_CHALLAN: [], ESIC_CHALLAN: [], PF_RECEIPT: [], ESIC_RECEIPT: [] } });
      byComp.get(r.companyId).byItem[r.item].push(r.month);
    }
    return [...byComp.values()].map((row) => {
      for (const k of Object.keys(row.byItem)) row.byItem[k].sort();
      const total = Object.values(row.byItem).reduce((s, arr) => s + arr.length, 0);
      return { ...row, total };
    }).sort((a, b) => b.total - a.total);
  }, [all]);

  const cardCounts = useMemo(() => {
    const out = {};
    for (const t of TRACK_ITEMS) out[t.code] = summary.filter((r) => r.byItem[t.code].length > 0).length;
    return out;
  }, [summary]);

  const shown = useMemo(() => summary.filter((r) => {
    const c = byId.get(r.companyId); if (!c) return false;
    if (who && String(c.assignedTo) !== who) return false;
    if (q && !(c.name || '').toLowerCase().includes(q.toLowerCase()) && String(c.fileNo) !== q.trim()) return false;
    if (item) return r.byItem[item].length >= minMonths;
    return TRACK_ITEMS.some((t) => r.byItem[t.code].length >= minMonths);
  }), [summary, byId, who, q, item, minMonths]);

  const pg = usePaged(shown, 30);
  if (!all) return <div className="muted">Loading…</div>;

  const renderCell = (months) => months.length ? (
    <div>
      <span className={`chip num ${months.length >= 3 ? 'chip-red' : 'chip-amber'}`}>{plural(months.length, 'month')}</span>
      <div className="muted" style={{ fontSize: '.78rem', marginTop: 2 }}>{months.map(fmtMonth).join(', ')}</div>
    </div>
  ) : <span className="muted">—</span>;

  return (
    <>
      <div className="mini-cards" aria-label="Pending months summary">
        <button className={`mcard ${!item ? 'on' : ''}`} onClick={() => setItem('')}>
          <b className="num">{summary.length}</b>
          <span>Total companies</span>
        </button>
        {TRACK_ITEMS.map((t) => (
          <button key={t.code} className={`mcard ${item === t.code ? 'on' : ''}`} onClick={() => setItem(item === t.code ? '' : t.code)}>
            <b className="num">{cardCounts[t.code] || 0}</b>
            <span>{t.label} pending</span>
          </button>
        ))}
      </div>

      <div className="panel">
        <div className="toolbar">
          <div className="search"><Search size={17} /><input className="input" placeholder="Search company or file no." value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="select" style={{ width: 170 }} value={item} onChange={(e) => setItem(e.target.value)} aria-label="Pending item">
            <option value="">Any PF / ESIC item</option>
            {TRACK_ITEMS.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
          </select>
          <select className="select" style={{ width: 140 }} value={minMonths} onChange={(e) => setMinMonths(Number(e.target.value))} aria-label="Minimum months">
            <option value={1}>1+ months</option>
            <option value={2}>2+ months</option>
            <option value={3}>3+ months</option>
            <option value={6}>6+ months</option>
          </select>
          {isAdmin && (
            <select className="select" style={{ width: 160 }} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Assigned to">
              <option value="">All staff</option>
              {meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}
          <button className="btn" onClick={() => downloadCsv('pending-months.csv', [
            ['Company', 'Assigned to', 'PF Return (months)', 'ESIC Return (months)', 'PF Receipt (months)', 'ESIC Receipt (months)'],
            ...shown.map((r) => { const c = byId.get(r.companyId); return [c?.name, uname(c?.assignedTo), `${r.byItem.PF_CHALLAN.length} (${r.byItem.PF_CHALLAN.join(', ')})`, `${r.byItem.ESIC_CHALLAN.length} (${r.byItem.ESIC_CHALLAN.join(', ')})`, `${r.byItem.PF_RECEIPT.length} (${r.byItem.PF_RECEIPT.join(', ')})`, `${r.byItem.ESIC_RECEIPT.length} (${r.byItem.ESIC_RECEIPT.join(', ')})`]; }),
          ])}><Download size={16} />Export Excel</button>
        </div>

        <div className="tablewrap">
          {shown.length ? (
            <table className="t">
              <thead><tr><th>Company</th><th>Assigned to</th><th>PF Return</th><th>ESIC Return</th><th>PF Receipt</th><th>ESIC Receipt</th></tr></thead>
              <tbody>
                {pg.slice.map((r) => {
                  const c = byId.get(r.companyId);
                  return (
                    <tr key={r.companyId}>
                      <td><b>{c?.name}</b><div className="muted" style={{ fontSize: '.78rem' }}>File #{c?.fileNo}</div></td>
                      <td>{c?.assignedTo ? uname(c.assignedTo) : '—'}</td>
                      <td>{renderCell(r.byItem.PF_CHALLAN)}</td>
                      <td>{renderCell(r.byItem.ESIC_CHALLAN)}</td>
                      <td>{renderCell(r.byItem.PF_RECEIPT)}</td>
                      <td>{renderCell(r.byItem.ESIC_RECEIPT)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <Empty title="No pending months found.">Try lowering the minimum months filter.</Empty>}
        </div>
        <Pager p={pg} />
      </div>
    </>
  );
}
