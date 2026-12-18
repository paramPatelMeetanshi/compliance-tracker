import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer, Search } from 'lucide-react';
import { api } from '../api.js';
import { useApp, downloadCsv, fmt, fmtMonth } from '../ctx.js';
import { Pager, usePaged, Empty, CompanyPicker, Chip } from '../components/ui.jsx';

const PAY_ITEMS = new Set(['PF_CHALLAN', 'ESIC_CHALLAN', 'PF_RECEIPT', 'ESIC_RECEIPT']);

export default function Reports() {
  const { byId, chip, lab, opt, today, meta, isAdmin, uname } = useApp();
  const [period, setPeriod] = useState('month'); // 'month' | 'quarter' | 'half' | 'year'
  const [ref, setRef] = useState(today.slice(0, 7));
  const [selectedId, setSelectedId] = useState(null);
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);
  const [q, setQ] = useState('');
  const [who, setWho] = useState('');
  const [status, setStatus] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);

  useEffect(() => {
    setData(null);
    api.get(`/report/working?period=${period}&ref=${ref}`).then(setData);
  }, [period, ref]);

  useEffect(() => {
    if (!selectedId) { setDetail(null); return; }
    setDetail(null);
    api.get(`/report/working?period=${period}&ref=${ref}&companyId=${selectedId}`).then(setDetail);
  }, [selectedId, period, ref]);

  const rangeLabel = (d) => {
    if (!d?.months?.length) return '';
    return d.months.length === 1 ? fmtMonth(d.months[0]) : `${fmtMonth(d.months[0])} – ${fmtMonth(d.months[d.months.length - 1])}`;
  };

  const hasPending = (r) => r.kycPending > 0 || r.compPending > 0 || r.claimsPending > 0 || r.feesPendingCount > 0 || (r.pendingRegs?.length || 0) > 0 || opt('document_status', r.form5)?.flag === 'pending';

  const shown = useMemo(() => (data?.rows || []).filter((r) => {
    const c = byId.get(r.companyId); if (!c) return false;
    if (onlyPending && !hasPending(r)) return false;
    if (who && (who === '__none' ? c.assignedTo : String(c.assignedTo) !== who)) return false;
    if (status && c.status !== status) return false;
    if (q && !`${c.name} ${c.fileNo}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }).sort((a, b) => (b.kycPending + b.compPending + b.claimsPending + b.feesPendingCount) - (a.kycPending + a.compPending + a.claimsPending + a.feesPendingCount)), [data, byId, who, status, q, onlyPending]);

  const pg = usePaged(shown, 40);

  const exportCsv = () => {
    if (selectedId && detail?.detail) {
      const d = detail.detail; const c = byId.get(selectedId);
      const rows = [
        ['Section', 'Date / Month', 'Item / Work', 'Details', 'Status'],
        ['DSC & eSign', fmt(d.dscValidOn), `eSign: ${lab('signature_status', d.esign)}`, `DSC: ${lab('signature_status', d.dsc)} | Auth: ${d.authorityName || '—'}`, `Form 5: ${lab('document_status', d.form5)}`],
        ...d.kycRows.map((x) => ['KYC', fmt(x.date), lab('compliance_work', x.work), x.details || '', lab('task_status', x.status)]),
        ...d.compRows.map((x) => ['Compliance', fmtMonth(x.month), lab('challan_item', x.item), PAY_ITEMS.has(x.item) ? 'Payment / Receipt' : 'Return', lab('challan_status', x.status)]),
        ...d.claimRows.map((x) => ['Claim', fmt(x.date), lab('claim_work', x.work), `${x.claimType || ''} ${x.employee || ''}`.trim(), lab('claim_status', x.status)]),
        ...d.fees.map((x) => ['Fees', fmt(x.effectDate), x.dept || '—', `₹${x.revisionAmt || x.fees || 0} (${x.period})`, x.status || 'Pending']),
      ];
      return downloadCsv(`working-report-${c?.fileNo || selectedId}-${ref}.csv`, rows);
    }
    downloadCsv(`company-working-report-${period}-${ref}.csv`, [
      ['Company', 'File No', 'Assigned to', 'Status', 'KYC Done', 'KYC Pending', 'Compliance OK', 'Compliance Pending', 'Payment/Receipt Pending', 'Return Pending', 'Claims Pending', 'Claims Submit', 'Claims Settle', 'eSign', 'DSC', 'Authority', 'DSC Valid', 'Form 5', 'Fees Pending (₹)'],
      ...shown.map((r) => {
        const c = byId.get(r.companyId);
        return [c?.name, c?.fileNo, uname(c?.assignedTo), lab('company_status', c?.status), r.kycDone, r.kycPending, r.compOk, r.compPending, r.compPaymentPending, r.compReturnPending, r.claimsPending, r.claimsSubmit, r.claimsSettle, lab('signature_status', r.esign), lab('signature_status', r.dsc), r.authorityName || '', fmt(r.dscValidOn), lab('document_status', r.form5), r.feesPendingAmt];
      }),
    ]);
  };

  return (
    <>
      {/* Period & Company Selector Bar */}
      <div className="panel panel-pad" style={{ marginBottom: 14 }}>
        <div className="row" style={{ gap: 10 }}>
          <div className="seg" role="tablist" aria-label="Report period">
            {[['month', 'Monthly'], ['quarter', 'Quarterly'], ['half', 'Half Yearly'], ['year', 'Yearly']].map(([k, l]) => (
              <button key={k} className={period === k ? 'on in' : ''} onClick={() => setPeriod(k)}>{l}</button>
            ))}
          </div>
          <input type="month" className="input" style={{ width: 170 }} value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Reference month" />
          <div style={{ minWidth: 260, flex: 1 }}>
            <CompanyPicker value={selectedId} onChange={setSelectedId} placeholder="Pick a company for full list-wise report…" />
          </div>
          {selectedId && <button className="btn sm" onClick={() => setSelectedId(null)}><ArrowLeft size={14} />All companies</button>}
          <button className="btn" onClick={exportCsv}><Download size={16} />Export Excel</button>
          <button className="btn" onClick={() => window.print()}><Printer size={16} />Print</button>
        </div>
        {data && <div className="muted" style={{ fontSize: '.85rem', marginTop: 8 }}>Period: <b>{rangeLabel(data)}</b> ({fmt(data.startDate)} – {fmt(data.endDate)})</div>}
      </div>

      {/* Mode B: Single Company Full List-Wise Report */}
      {selectedId ? (
        !detail ? <div className="muted">Loading company report…</div> : (
          <CompanyDetail c={byId.get(selectedId)} d={detail.detail} chip={chip} lab={lab} uname={uname} range={rangeLabel(detail)} />
        )
      ) : (
        /* Mode A: Overall Company Working Summary Table */
        <div className="panel">
          <div className="toolbar">
            <div className="search"><Search size={17} /><input className="input" placeholder="Search company or file no." value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {isAdmin && (
              <select className="select" style={{ width: 165 }} value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">All staff</option><option value="__none">Unassigned</option>
                {meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            )}
            <select className="select" style={{ width: 150 }} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {meta.lookups.company_status.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
            </select>
            <label className="row" style={{ gap: 6, fontSize: '.9rem' }}>
              <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} />Pending only
            </label>
          </div>
          {!data ? <div className="muted" style={{ padding: 20 }}>Loading…</div> : (
            <>
              <div className="tablewrap">
                {shown.length ? (
                  <table className="t">
                    <thead>
                      <tr>
                        <th>Company</th><th>Assigned to</th><th>KYC (Done / Pend)</th><th>Compliance (OK / Pend)</th>
                        <th>Claims (Pend / Sub / Set)</th><th>Reg. / Lic.</th><th>DSC &amp; eSign</th><th>Form 5</th><th>Fees Pending</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pg.slice.map((r) => {
                        const c = byId.get(r.companyId);
                        return (
                          <tr key={r.companyId} className="click" onClick={() => setSelectedId(r.companyId)}>
                            <td><b>{c?.name}</b><div className="muted" style={{ fontSize: '.78rem' }}>File #{c?.fileNo}</div></td>
                            <td>{c?.assignedTo ? uname(c.assignedTo) : '—'}</td>
                            <td className="num">
                              <span className="chip chip-green">{r.kycDone}</span>{' '}
                              {r.kycPending > 0 ? <span className="chip chip-amber">{r.kycPending}</span> : <span className="muted">0</span>}
                            </td>
                            <td className="num">
                              <span className="chip chip-green">{r.compOk}</span>{' '}
                              {r.compPending > 0 ? <span className="chip chip-amber">{r.compPending}</span> : <span className="muted">0</span>}
                              {r.compPaymentPending > 0 && <div className="muted" style={{ fontSize: '.74rem' }}>Pay/Rcpt: {r.compPaymentPending}{r.compReturnPending > 0 ? ` · Ret: ${r.compReturnPending}` : ''}</div>}
                            </td>
                            <td className="num">
                              {r.claimsPending + r.claimsSubmit + r.claimsSettle > 0 ? (
                                <>{r.claimsPending > 0 && <span className="chip chip-amber">{r.claimsPending}P</span>}{' '}
                                  {r.claimsSubmit > 0 && <span className="chip chip-blue">{r.claimsSubmit}Sub</span>}{' '}
                                  {r.claimsSettle > 0 && <span className="chip chip-green">{r.claimsSettle}Set</span>}</>
                              ) : <span className="muted">—</span>}
                            </td>
                            <td>{r.pendingRegs?.length ? <span className="chip chip-amber num" title={r.pendingRegs.join(', ')}>{r.pendingRegs.length} pending</span> : <span className="chip chip-green">OK</span>}</td>
                            <td>{chip('signature_status', r.dsc)} <span className="muted" style={{ fontSize: '.75rem' }}>eSign: {lab('signature_status', r.esign)}</span></td>
                            <td>{chip('document_status', r.form5)}</td>
                            <td className="num">{r.feesPendingCount > 0 ? <span className="chip chip-red">₹{r.feesPendingAmt} ({r.feesPendingCount})</span> : <span className="muted">—</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : <Empty title="No companies match.">Try clearing filters or switching period.</Empty>}
              </div>
              <Pager p={pg} />
            </>
          )}
        </div>
      )}
    </>
  );
}

function CompanyDetail({ c, d, chip, lab, uname, range }) {
  const form5Done = d.form5 === 'DONE' || d.form5 === 'YES';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Company Header */}
      <div className="panel panel-pad">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ fontSize: '1.35rem' }}>{c?.name}</h2>
            <div className="muted" style={{ fontSize: '.9rem' }}>
              File #{c?.fileNo} · Staff: <b>{c?.assignedTo ? uname(c.assignedTo) : 'Unassigned'}</b> · Period: <b>{range}</b>
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {chip('company_status', c?.status)}
            {c?.method && chip('company_method', c.method)}
          </div>
        </div>
      </div>

      {/* 1. Pending Registrations / Licenses */}
      {d.pendingRegs?.length > 0 && (
        <div className="panel panel-pad" style={{ borderLeft: '5px solid var(--amber)' }}>
          <h3 style={{ marginBottom: 8 }}>Registrations &amp; Licenses Pending / Missing Numbers ({d.pendingRegs.length})</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {d.pendingRegs.map((lbl) => <Chip key={lbl} color="amber">{lbl}</Chip>)}
          </div>
        </div>
      )}

      {/* 2. DSC & eSign */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>DSC &amp; eSign</h3>
        <div className="facts">
          <div className="fact"><span>eSign</span><b>{chip('signature_status', d.esign)}</b></div>
          <div className="fact"><span>DSC</span><b>{chip('signature_status', d.dsc)}</b></div>
          <div className="fact"><span>Authority Name</span><b>{d.authorityName || '—'}</b></div>
          <div className="fact"><span>DSC Valid Upto</span><b className="num">{fmt(d.dscValidOn)}</b></div>
          <div className="fact"><span>Form 5</span><b>{form5Done ? <Chip color="green">Done</Chip> : chip('document_status', d.form5)}</b></div>
          <div className="fact"><span>Specimen Card</span><b>{chip('document_status', d.specimenCard)}</b></div>
          <div className="fact"><span>Documents</span><b>{chip('document_status', d.documents)}</b></div>
        </div>
      </div>

      {/* 2. KYC */}
      <div className="panel panel-pad">
        <div className="row" style={{ marginBottom: 10 }}>
          <h3 className="grow">KYC ({d.kycDone} Done · {d.kycPending} Pending)</h3>
        </div>
        {d.kycRows.length ? (
          <table className="t">
            <thead><tr><th>Date</th><th>Work</th><th>Details</th><th>Due</th><th>Status</th><th>Done</th></tr></thead>
            <tbody>
              {d.kycRows.map((x) => (
                <tr key={x.id}><td className="num">{fmt(x.date)}</td><td>{chip('compliance_work', x.work)}</td><td>{x.details || '—'}</td><td className="num">{fmt(x.due)}</td><td>{chip('task_status', x.status)}</td><td className="num">{fmt(x.done)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No KYC entries in this period.</p>}
      </div>

      {/* 3. Compliance */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>Compliance ({d.compOk} OK · {d.compPending} Pending — {d.compPaymentPending} Payment/Receipt · {d.compReturnPending} Return)</h3>
        {d.compRows.length ? (
          <table className="t">
            <thead><tr><th>Month</th><th>Item</th><th>Type</th><th>Status</th></tr></thead>
            <tbody>
              {d.compRows.map((x, i) => (
                <tr key={i}><td className="num"><b>{fmtMonth(x.month)}</b></td><td>{lab('challan_item', x.item)}</td><td className="muted">{PAY_ITEMS.has(x.item) ? 'Payment / Receipt' : 'Return'}</td><td>{chip('challan_status', x.status)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No Compliance records in this period.</p>}
      </div>

      {/* 4. Claims (Pending / Submit / Settle only) */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>Claims · Pending / Submit / Settle ({d.claimRows.length})</h3>
        {d.claimRows.length ? (
          <table className="t">
            <thead><tr><th>Date</th><th>Work</th><th>Claim type</th><th>Employee</th><th>PF No.</th><th>Status</th><th>Done</th></tr></thead>
            <tbody>
              {d.claimRows.map((x) => (
                <tr key={x.id}><td className="num">{fmt(x.date)}</td><td>{chip('claim_work', x.work)}</td><td>{x.claimType || '—'}</td><td>{x.employee || '—'}</td><td className="num">{x.pf || '—'}</td><td>{chip('claim_status', x.status)}</td><td className="num">{fmt(x.done)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No Pending, Submit, or Settle claims in this period.</p>}
      </div>

      {/* 5. Fees */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>Fees ({d.feesPendingCount > 0 ? `${d.feesPendingCount} pending · ₹${d.feesPendingAmt}` : 'All clear'})</h3>
        {d.fees.length ? (
          <table className="t">
            <thead><tr><th>Dept</th><th>Fees (₹)</th><th>Period</th><th>Revision Amt (₹)</th><th>Effect Date</th><th>Status</th></tr></thead>
            <tbody>
              {d.fees.map((f, i) => (
                <tr key={i}>
                  <td><b>{f.dept || '—'}</b></td><td className="num">₹{f.fees ?? 0}</td><td>{f.period || '—'}</td>
                  <td className="num">{f.revisionAmt ? `₹${f.revisionAmt}` : '—'}</td><td className="num">{fmt(f.effectDate)}</td>
                  <td><Chip color={(f.status || 'Pending') === 'Paid' ? 'green' : 'red'}>{f.status || 'Pending'}</Chip></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No fees configured for this company yet.</p>}
      </div>
    </div>
  );
}
