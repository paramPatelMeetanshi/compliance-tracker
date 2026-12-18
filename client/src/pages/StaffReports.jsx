import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { api } from '../api.js';
import { useApp, downloadCsv, fmt, fmtMonth, fmtTime } from '../ctx.js';
import { Empty, Chip } from '../components/ui.jsx';

const PAY_ITEMS = new Set(['PF_CHALLAN', 'ESIC_CHALLAN', 'PF_RECEIPT', 'ESIC_RECEIPT']);

export default function StaffReports({ params = {} }) {
  const { cname, chip, lab, today, meta, me, isAdmin } = useApp();
  const [period, setPeriod] = useState('day'); // 'day' | 'month' | 'quarter' | 'half' | 'year'
  const [refDate, setRefDate] = useState(today);
  const [refMonth, setRefMonth] = useState(today.slice(0, 7));
  const [staffId, setStaffId] = useState(isAdmin ? (params.assignee || '') : String(me.id));
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);

  const activeRef = period === 'day' ? refDate : refMonth;

  useEffect(() => {
    setData(null);
    api.get(`/report/staff-working?period=${period}&ref=${activeRef}`).then(setData);
  }, [period, activeRef]);

  useEffect(() => {
    if (!staffId) { setDetail(null); return; }
    setDetail(null);
    api.get(`/report/staff-working?period=${period}&ref=${activeRef}&staffId=${encodeURIComponent(staffId)}`).then(setDetail);
  }, [staffId, period, activeRef]);

  const rangeLabel = (d) => {
    if (!d) return '';
    if (d.period === 'day') return fmt(d.startDate);
    if (!d.months?.length) return '';
    return d.months.length === 1 ? fmtMonth(d.months[0]) : `${fmtMonth(d.months[0])} – ${fmtMonth(d.months[d.months.length - 1])}`;
  };

  const staffOptions = data?.staff || meta.staff.filter((u) => u.role === 'employee' && u.active).map((u) => ({ id: u.id, name: u.name }));

  const exportCsv = () => {
    if (staffId && detail?.detail) {
      const d = detail.detail;
      const rows = [
        ['Section', 'Date / Time', 'Company', 'Item / Work', 'Details', 'Status'],
        ...(d.auditRows || []).map((a) => ['Daily Action', fmtTime(a.at), a.companyId ? cname(a.companyId) : '—', a.entity || 'change', a.summary, 'Logged']),
        ...d.kycRows.map((x) => ['KYC', fmt(x.date), cname(x.companyId), lab('compliance_work', x.work), x.details || '', lab('task_status', x.status)]),
        ...d.compRows.map((x) => ['Compliance', fmtMonth(x.month), cname(x.companyId), lab('challan_item', x.item), PAY_ITEMS.has(x.item) ? 'Payment / Receipt' : 'Return', lab('challan_status', x.status)]),
        ...d.claimRows.map((x) => ['Claim', fmt(x.date), cname(x.companyId), lab('claim_work', x.work), `${x.claimType || ''} ${x.employee || ''}`.trim(), lab('claim_status', x.status)]),
        ...d.noteRows.map((x) => ['Note', fmt(x.date), x.companyId ? cname(x.companyId) : (x.companyName || 'General'), lab('note_type', x.type), x.details || '', lab('note_status', x.status)]),
        ...(d.regRows || []).map((r) => ['Register', fmt(r.date), r.companyId ? cname(r.companyId) : (r.party || '—'), lab('register_direction', r.direction), r.details || '', r.docket || '—']),
      ];
      return downloadCsv(`staff-working-report-${d.name.toLowerCase().replace(/\s+/g, '-')}-${activeRef}.csv`, rows);
    }
    const rows = data?.rows || [];
    downloadCsv(`staff-working-report-${period}-${activeRef}.csv`, [
      ['Staff', 'Active Companies', 'Actions Logged', 'Register', 'KYC Done', 'KYC Pending', 'Compliance OK', 'Compliance Pending', 'Claims Pending', 'Claims Submit', 'Claims Settle', 'Notes Done', 'Notes Pending', 'Overdue Works', 'eSign & DSC Inactive', 'Form 5 Pending', 'Reg./Lic. Pending Companies', 'Fees Pending (₹)'],
      ...rows.map((r) => [
        r.name, r.companyCount, r.auditCount || 0, r.regCount || 0, r.kycDone, r.kycPending, r.compOk, r.compPending,
        r.claimsPending, r.claimsSubmit, r.claimsSettle, r.notesDone, r.notesPending, r.overdueCount, r.dscIssues, r.form5Pending, r.regPendingCompanies, r.feesPendingAmt,
      ]),
    ]);
  };

  return (
    <>
      {/* Period & Staff Dropdown Bar */}
      <div className="panel panel-pad" style={{ marginBottom: 14 }}>
        <div className="row" style={{ gap: 10 }}>
          <div className="seg" role="tablist" aria-label="Report period">
            {[['day', 'Daily'], ['month', 'Monthly'], ['quarter', 'Quarterly'], ['half', 'Half Yearly'], ['year', 'Yearly']].map(([k, l]) => (
              <button key={k} className={period === k ? 'on in' : ''} onClick={() => setPeriod(k)}>{l}</button>
            ))}
          </div>
          {period === 'day' ? (
            <input type="date" className="input" style={{ width: 170 }} value={refDate} onChange={(e) => setRefDate(e.target.value)} aria-label="Report date" />
          ) : (
            <input type="month" className="input" style={{ width: 170 }} value={refMonth} onChange={(e) => setRefMonth(e.target.value)} aria-label="Reference month" />
          )}
          {isAdmin && (
            <select className="select" style={{ width: 210 }} value={staffId} onChange={(e) => setStaffId(e.target.value)} aria-label="Filter by staff">
              <option value="">All staff (summary)</option>
              {staffOptions.map((u) => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            </select>
          )}
          {isAdmin && staffId && (
            <button className="btn sm" onClick={() => setStaffId('')}><ArrowLeft size={14} />All staff</button>
          )}
          <div className="grow" />
          <button className="btn" onClick={exportCsv}><Download size={16} />Export Excel</button>
          <button className="btn" onClick={() => window.print()}><Printer size={16} />Print</button>
        </div>
        {data && (
          <div className="muted" style={{ fontSize: '.85rem', marginTop: 8 }}>
            {period === 'day' ? <>Date: <b>{rangeLabel(data)}</b></> : <>Period: <b>{rangeLabel(data)}</b> ({fmt(data.startDate)} – {fmt(data.endDate)})</>}
          </div>
        )}
      </div>

      {/* Mode B: Single Staff Detailed Report */}
      {staffId ? (
        !detail ? <div className="muted">Loading staff report…</div> : (
          <StaffDetail period={period} d={detail.detail} cname={cname} chip={chip} lab={lab} range={rangeLabel(detail)} />
        )
      ) : (
        /* Mode A: All Staff Summary Table */
        <div className="panel">
          {!data ? <div className="muted" style={{ padding: 20 }}>Loading…</div> : (
            <div className="tablewrap">
              {data.rows.length ? (
                <table className="t">
                  <thead>
                    <tr>
                      <th>Staff</th>
                      <th>Companies</th>
                      <th>Actions Logged</th>
                      <th>KYC (Done / Pend)</th>
                      {period !== 'day' && <th>Compliance (OK / Pend)</th>}
                      <th>Claims (Pend / Sub / Set)</th>
                      <th>Notes (Done / Pend)</th>
                      <th>Register</th>
                      <th>Overdue</th>
                      <th>DSC / Form 5</th>
                      <th>Reg. / Lic.</th>
                      <th>Fees Pending</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={r.staffId} className="click" onClick={() => setStaffId(String(r.staffId))}>
                        <td><b>{r.name}</b></td>
                        <td className="num">{r.companyCount}</td>
                        <td className="num">{r.auditCount > 0 ? <span className="chip chip-blue">{r.auditCount}</span> : <span className="muted">0</span>}</td>
                        <td className="num">
                          <span className="chip chip-green">{r.kycDone}</span>{' '}
                          {r.kycPending > 0 ? <span className="chip chip-amber">{r.kycPending}</span> : <span className="muted">0</span>}
                        </td>
                        {period !== 'day' && (
                          <td className="num">
                            <span className="chip chip-green">{r.compOk}</span>{' '}
                            {r.compPending > 0 ? <span className="chip chip-amber">{r.compPending}</span> : <span className="muted">0</span>}
                            {r.compPaymentPending > 0 && <div className="muted" style={{ fontSize: '.74rem' }}>Pay/Rcpt: {r.compPaymentPending}{r.compReturnPending > 0 ? ` · Ret: ${r.compReturnPending}` : ''}</div>}
                          </td>
                        )}
                        <td className="num">
                          {r.claimsPending + r.claimsSubmit + r.claimsSettle > 0 ? (
                            <>{r.claimsPending > 0 && <span className="chip chip-amber">{r.claimsPending}P</span>}{' '}
                              {r.claimsSubmit > 0 && <span className="chip chip-blue">{r.claimsSubmit}Sub</span>}{' '}
                              {r.claimsSettle > 0 && <span className="chip chip-green">{r.claimsSettle}Set</span>}</>
                          ) : <span className="muted">—</span>}
                        </td>
                        <td className="num">
                          <span className="chip chip-green">{r.notesDone}</span>{' '}
                          {r.notesPending > 0 ? <span className="chip chip-amber">{r.notesPending}</span> : <span className="muted">0</span>}
                        </td>
                        <td className="num">{r.regCount > 0 ? <span className="chip chip-blue">{r.regCount}</span> : <span className="muted">0</span>}</td>
                        <td className="num">{r.overdueCount > 0 ? <span className="chip chip-red">{r.overdueCount}</span> : <span className="chip chip-green">0</span>}</td>
                        <td className="num">
                          {r.dscIssues > 0 && <span className="chip chip-red">{r.dscIssues} No DSC/eSign</span>}{' '}
                          {r.form5Pending > 0 ? <span className="chip chip-amber">{r.form5Pending} F5</span> : (r.dscIssues ? null : <span className="chip chip-green">OK</span>)}
                        </td>
                        <td className="num">{r.regPendingCompanies > 0 ? <span className="chip chip-amber">{r.regPendingCompanies} cos</span> : <span className="chip chip-green">OK</span>}</td>
                        <td className="num">{r.feesPendingCount > 0 ? <span className="chip chip-red">₹{r.feesPendingAmt} ({r.feesPendingCount})</span> : <span className="muted">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <Empty title="No staff data available." />}
            </div>
          )}
        </div>
      )}
    </>
  );
}

function StaffDetail({ period, d, cname, chip, lab, range }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Staff Header & Quick Stats */}
      <div className="panel panel-pad">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: '1.35rem' }}>{d.name}</h2>
            <div className="muted" style={{ fontSize: '.9rem' }}>
              <b>{d.companyCount}</b> active companies · {period === 'day' ? 'Date' : 'Period'}: <b>{range}</b>
            </div>
          </div>
          {d.overdueCount > 0
            ? <Chip color="red">{d.overdueCount} overdue works</Chip>
            : <Chip color="green">No overdue works</Chip>}
        </div>
        <div className="mini-cards" style={{ marginBottom: 0 }}>
          <div className="mcard"><b className="num">{d.auditCount || 0}</b><span>Actions Logged</span></div>
          <div className="mcard"><b className="num">{d.kycDone} / {d.kycPending}</b><span>KYC Done / Pend</span></div>
          {period !== 'day' && <div className="mcard"><b className="num">{d.compOk} / {d.compPending}</b><span>Compliance OK / Pend</span></div>}
          <div className="mcard"><b className="num">{d.claimsPending} / {d.claimsSettle}</b><span>Claims Pend / Settle</span></div>
          <div className="mcard"><b className="num">{d.notesDone} / {d.notesPending}</b><span>Notes Done / Pend</span></div>
          <div className="mcard"><b className="num">{d.regCount || 0}</b><span>Register In / Out</span></div>
          <div className="mcard"><b className="num">₹{(d.feesPendingAmt || 0).toLocaleString('en-IN')}</b><span>Fees Pending ({d.feesPendingCount})</span></div>
        </div>
      </div>

      {/* 0. Activity / Daily Work Logged */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>Work Logged / Actions ({(d.auditRows || []).length})</h3>
        {d.auditRows?.length ? (
          <table className="t">
            <thead><tr><th>When</th><th>Module</th><th>Company</th><th>Work / Change</th></tr></thead>
            <tbody>
              {d.auditRows.map((a) => (
                <tr key={a.id}>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>{fmtTime(a.at)}</td>
                  <td><Chip color="blue">{a.entity || 'change'}</Chip></td>
                  <td><b>{a.companyId ? cname(a.companyId) : '—'}</b></td>
                  <td>{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No actions logged in this {period === 'day' ? 'day' : 'period'}.</p>}
      </div>

      {/* 1. KYC */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>KYC ({d.kycDone} Done · {d.kycPending} Pending)</h3>
        {d.kycRows.length ? (
          <table className="t">
            <thead><tr><th>Date</th><th>Company</th><th>Work</th><th>Details</th><th>Due</th><th>Status</th><th>Done</th></tr></thead>
            <tbody>
              {d.kycRows.map((x) => (
                <tr key={x.id}><td className="num">{fmt(x.date)}</td><td><b>{cname(x.companyId)}</b></td><td>{chip('compliance_work', x.work)}</td><td>{x.details || '—'}</td><td className="num">{fmt(x.due)}</td><td>{chip('task_status', x.status)}</td><td className="num">{fmt(x.done)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No KYC entries in this {period === 'day' ? 'day' : 'period'}.</p>}
      </div>

      {/* 2. Compliance (Monthly+ periods) */}
      {period !== 'day' && (
        <div className="panel panel-pad">
          <h3 style={{ marginBottom: 10 }}>Compliance ({d.compOk} OK · {d.compPending} Pending — {d.compPaymentPending} Payment/Receipt · {d.compReturnPending} Return)</h3>
          {d.compRows.length ? (
            <table className="t">
              <thead><tr><th>Month</th><th>Company</th><th>Item</th><th>Type</th><th>Status</th></tr></thead>
              <tbody>
                {d.compRows.map((x, i) => (
                  <tr key={i}><td className="num"><b>{fmtMonth(x.month)}</b></td><td><b>{cname(x.companyId)}</b></td><td>{lab('challan_item', x.item)}</td><td className="muted">{PAY_ITEMS.has(x.item) ? 'Payment / Receipt' : 'Return'}</td><td>{chip('challan_status', x.status)}</td></tr>
                ))}
              </tbody>
            </table>
          ) : <p className="muted" style={{ margin: 0 }}>No Compliance records in this period.</p>}
        </div>
      )}

      {/* 3. Claims */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>Claims &amp; complaints ({d.claimsPending} Pending · {d.claimsSubmit} Submit · {d.claimsSettle} Settle)</h3>
        {d.claimRows.length ? (
          <table className="t">
            <thead><tr><th>Date</th><th>Company</th><th>Work</th><th>Claim type</th><th>Employee</th><th>PF No.</th><th>Status</th><th>Done</th></tr></thead>
            <tbody>
              {d.claimRows.map((x) => (
                <tr key={x.id}><td className="num">{fmt(x.date)}</td><td><b>{cname(x.companyId)}</b></td><td>{chip('claim_work', x.work)}</td><td>{x.claimType || '—'}</td><td>{x.employee || '—'}</td><td className="num">{x.pf || '—'}</td><td>{chip('claim_status', x.status)}</td><td className="num">{fmt(x.done)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No Pending, Submit, or Settle claims in this {period === 'day' ? 'day' : 'period'}.</p>}
      </div>

      {/* 4. Notes & reminders */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>Notes &amp; reminders ({d.notesDone} Done · {d.notesPending} Pending)</h3>
        {d.noteRows.length ? (
          <table className="t">
            <thead><tr><th>Date</th><th>Category</th><th>Company / Inquiry</th><th>Details</th><th>Reminder</th><th>Status</th></tr></thead>
            <tbody>
              {d.noteRows.map((x) => (
                <tr key={x.id}><td className="num">{fmt(x.date)}</td><td>{chip('note_type', x.type)}</td><td><b>{x.companyId ? cname(x.companyId) : (x.companyName || 'General')}</b></td><td>{x.details || '—'}</td><td className="num">{fmt(x.due)}</td><td>{chip('note_status', x.status)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No Notes &amp; reminders in this {period === 'day' ? 'day' : 'period'}.</p>}
      </div>

      {/* 5. Inward / Outward Register */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>Inward / Outward Register ({(d.regRows || []).length})</h3>
        {d.regRows?.length ? (
          <table className="t">
            <thead><tr><th>Date</th><th>Direction</th><th>Company / Party</th><th>Details</th><th>Sent to / By</th><th>Docket</th></tr></thead>
            <tbody>
              {d.regRows.map((r) => (
                <tr key={r.id}><td className="num">{fmt(r.date)}</td><td>{chip('register_direction', r.direction)}</td><td><b>{r.companyId ? cname(r.companyId) : (r.party || '—')}</b></td><td>{r.details || '—'}</td><td>{r.counterparty || '—'}</td><td className="num">{r.docket || '—'}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>No Register entries in this {period === 'day' ? 'day' : 'period'}.</p>}
      </div>

      {/* 6. Companies with DSC/eSign, Form 5, Reg/Lic, or Fees pending */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 10 }}>Companies with Pending DSC / Form 5 / Reg. &amp; Lic. / Fees ({d.companyIssues.length})</h3>
        {d.companyIssues.length ? (
          <table className="t">
            <thead><tr><th>Company</th><th>DSC &amp; eSign</th><th>Form 5</th><th>Registrations / Licenses</th><th>Fees Pending</th></tr></thead>
            <tbody>
              {d.companyIssues.map((x) => (
                <tr key={x.companyId}>
                  <td><b>{cname(x.companyId)}</b></td>
                  <td>{x.bothInactive ? <Chip color="red">Both not active</Chip> : <span className="muted">OK</span>}</td>
                  <td>{x.form5Pending ? <Chip color="amber">Pending</Chip> : <span className="muted">OK</span>}</td>
                  <td>{x.pendingRegs.length ? <span className="chip chip-amber" title={x.pendingRegs.join(', ')}>{x.pendingRegs.slice(0, 3).join(', ')}{x.pendingRegs.length > 3 ? ` +${x.pendingRegs.length - 3}` : ''}</span> : <span className="muted">OK</span>}</td>
                  <td className="num">{x.feesPendingCount > 0 ? <Chip color="red">₹{x.feesPendingAmt} ({x.feesPendingCount})</Chip> : <span className="muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted" style={{ margin: 0 }}>All assigned companies are clear on DSC, Form 5, registrations, and fees.</p>}
      </div>
    </div>
  );
}
