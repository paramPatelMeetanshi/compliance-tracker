import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ShieldAlert, ClipboardList, AlertTriangle, Clock, Factory, ShieldCheck, StickyNote, IndianRupee } from 'lucide-react';
import { api } from '../api.js';
import { useApp, weekdayIso } from '../ctx.js';

const GRAPH_CARDS = [
  { section: 'Compliance pending', title: 'Compliance', color: '#0ea5e9', sub: 'PF, ESIC, PT, ER-1 & receipts (this month)' },
  { section: 'KYC pending', title: 'KYC', color: '#3b6fe0', sub: 'Open KYC jobs by work type' },
  { section: 'Claims pending', title: 'Claims & complaints', color: '#e9a21b', sub: 'Open claims by work type' },
  { section: 'eSign', title: 'eSign status', color: '#e5484d', sub: 'Active companies by eSign status' },
  { section: 'DSC', title: 'DSC status', color: '#8b5cf6', sub: 'Active companies by DSC status' },
  { section: 'Documents pending', title: 'Documents pending', color: '#17a05d', sub: 'Form 5, Specimen card & Documents' },
];

function ModuleGraphCard({ cfg, rows, who, sched, onOpen }) {
  const val = (r) => r.cells.total || 0;
  const sorted = [...rows].sort((a, b) => val(b) - val(a));
  const nonZero = sorted.filter((r) => val(r) > 0);
  const shown = nonZero.length ? nonZero : sorted;
  const max = Math.max(1, ...shown.map(val));
  const sum = rows.reduce((s, r) => s + val(r), 0);

  return (
    <section className="sec-card" aria-label={cfg.title}>
      <div className="sec-card-head">
        <div>
          <div className="sec-card-title">
            <span className="hbar-dot" style={{ background: cfg.color }} />
            <h3>{cfg.title}</h3>
            <span className="sec-badge num">{sum}</span>
          </div>
          <div className="muted" style={{ fontSize: '.8rem', marginTop: 2 }}>{cfg.sub}</div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {shown.length ? shown.map((r) => {
          const n = val(r);
          const isSched = !!who && sched.has(`${who}|${r.key}`);
          return (
            <button key={r.key} className="srow" onClick={() => onOpen(r)}>
              <div className="srow-top">
                <span className="srow-lbl">
                  <span>{r.label}</span>
                  {r.days != null && <span className="srow-days num">{r.days}d</span>}
                  {isSched && <span className="srow-sched">Today</span>}
                </span>
                <span className="srow-val num">{n}</span>
              </div>
              <div className="srow-track">
                <div className="srow-fill" style={{ width: `${(n / max) * 100}%`, background: cfg.color }} />
              </div>
            </button>
          );
        }) : <div className="muted" style={{ padding: 12, fontSize: '.9rem' }}>No items yet.</div>}
      </div>
    </section>
  );
}

function NotesGraphCard({ summary, onOpen }) {
  if (!summary) return null;
  const statusRows = [
    { key: 'pending', label: 'Pending', count: summary.pending || 0, color: '#e9a21b', tab: 'pending' },
    { key: 'inProgress', label: 'In progress', count: summary.inProgress || 0, color: '#3b6fe0', tab: 'pending' },
    { key: 'overdue', label: 'Overdue', count: summary.overdue || 0, color: '#e5484d', tab: 'overdue' },
    { key: 'done', label: 'Done', count: summary.done || 0, color: '#17a05d', tab: 'done' },
  ];
  const maxSt = Math.max(1, ...statusRows.map((r) => r.count));
  const sortedTypes = [...(summary.byType || [])].sort((a, b) => b.count - a.count);
  const nonZeroTypes = sortedTypes.filter((x) => x.count > 0);
  const shownTypes = nonZeroTypes.length ? nonZeroTypes : sortedTypes;
  const maxTy = Math.max(1, ...shownTypes.map((x) => x.count));

  return (
    <section className="sec-card" style={{ gridColumn: '1 / -1' }} aria-label="Notes & reminders">
      <div className="sec-card-head">
        <div>
          <div className="sec-card-title">
            <span className="hbar-dot" style={{ background: '#0d9488' }} />
            <h3>Notes &amp; reminders</h3>
            <span className="sec-badge num">{summary.open || 0} open</span>
          </div>
          <div className="muted" style={{ fontSize: '.8rem', marginTop: 2 }}>Status breakdown and open notes by category</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="muted" style={{ fontSize: '.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 2 }}>By status</div>
          {statusRows.map((r) => (
            <button key={r.key} className="srow" onClick={() => onOpen({ tab: r.tab })}>
              <div className="srow-top">
                <span className="srow-lbl"><span>{r.label}</span></span>
                <span className="srow-val num">{r.count}</span>
              </div>
              <div className="srow-track">
                <div className="srow-fill" style={{ width: `${(r.count / maxSt) * 100}%`, background: r.color }} />
              </div>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="muted" style={{ fontSize: '.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 2 }}>Open by category</div>
          {shownTypes.length ? shownTypes.map((x) => (
            <button key={x.code} className="srow" onClick={() => onOpen({ tab: 'pending', type: x.code })}>
              <div className="srow-top">
                <span className="srow-lbl"><span>{x.label}</span></span>
                <span className="srow-val num">{x.count}</span>
              </div>
              <div className="srow-track">
                <div className="srow-fill" style={{ width: `${(x.count / maxTy) * 100}%`, background: '#0d9488' }} />
              </div>
            </button>
          )) : <div className="muted" style={{ padding: 12, fontSize: '.9rem' }}>No open notes.</div>}
        </div>
      </div>
    </section>
  );
}

export default function Dashboard() {
  const { go, meta, today } = useApp();
  const [d, setD] = useState(null);
  const [staff, setStaff] = useState('');

  useEffect(() => {
    api.get(staff ? `/dashboard?staff=${encodeURIComponent(staff)}` : '/dashboard').then(setD);
  }, [staff]);

  const staffCols = useMemo(
    () => (d ? [...d.groups, ...(d.showUnassigned ? [{ id: 'none', name: 'Unassigned' }] : [])] : []),
    [d],
  );

  if (!d) return <div className="muted">Loading…</div>;

  const wd = weekdayIso(today);
  const sched = new Set(meta.schedule.filter((s) => s.weekday === wd).map((s) => `${s.user}|${s.metric}`));
  const assigneeParam = staff ? { assignee: staff === 'none' ? '__none' : String(staff) } : {};
  const link = (row) => go(row.link.page, { ...row.link.params, ...assigneeParam });
  const activeStaffName = staff ? staffCols.find((g) => String(g.id) === staff)?.name : '';
  const A = d.alerts;

  return (
    <>
      {staffCols.length > 1 && (
        <div className="row" style={{ marginBottom: 14 }}>
          <span className="muted" style={{ fontSize: '.9rem' }}>Showing dashboard for:</span>
          <select className="select" style={{ width: 200 }} value={staff} onChange={(e) => setStaff(e.target.value)} aria-label="Filter dashboard by staff">
            <option value="">All staff</option>
            {staffCols.map((g) => <option key={g.id} value={String(g.id)}>{g.name}</option>)}
          </select>
          {staff && <button className="btn sm" onClick={() => setStaff('')}>Show all</button>}
        </div>
      )}

      {/* 1. Primary KPI Cards (3x3 grid) */}
      <div className="kpi-grid-3">
        <button className="kpi red" onClick={() => go('tasks', { tab: 'overdue', ...assigneeParam })}>
          <div>
            <div className="big num">{A.overdueTotal ?? (A.overdueTasks + A.overdueClaims + (A.overdueNotes || 0))}</div>
            <div className="klabel">Overdue works</div>
            <div className="ksub">{A.overdueTasks} KYC · {A.overdueClaims} claims · {A.overdueNotes || 0} notes</div>
          </div>
          <div className="kpi-ico"><AlertTriangle size={22} /></div>
        </button>

        <button className="kpi amber" onClick={() => go('today')}>
          <div>
            <div className="big num">{A.upcomingTotal ?? 0}</div>
            <div className="klabel">Upcoming due (7 days)</div>
            <div className="ksub">{A.upcomingTasks || 0} KYC · {A.upcomingClaims || 0} claims · {A.upcomingNotes || 0} notes</div>
          </div>
          <div className="kpi-ico"><Clock size={22} /></div>
        </button>

        <button className="kpi amber" onClick={() => go('companies', { tab: 'dsc_this_month', ...assigneeParam })}>
          <div>
            <div className="big num">{A.dscThisMonth}</div>
            <div className="klabel">DSC expired up to this month</div>
            <div className="ksub">Click to follow up</div>
          </div>
          <div className="kpi-ico"><CalendarClock size={22} /></div>
        </button>

        <button className="kpi red" onClick={() => go('companies', { tab: 'both_inactive', ...assigneeParam })}>
          <div>
            <div className="big num">{A.bothInactive}</div>
            <div className="klabel">eSign &amp; DSC both not active</div>
            <div className="ksub">Cannot file online</div>
          </div>
          <div className="kpi-ico"><ShieldAlert size={22} /></div>
        </button>

        <button className="kpi blue" onClick={() => go('companies', { tab: 'active', ...assigneeParam })}>
          <div>
            <div className="big num">{A.factoryRenewalThisYear ?? 0}</div>
            <div className="klabel">Factory license renewal ({A.currentYear || today.slice(0, 4)})</div>
            <div className="ksub">Renewals due in current year</div>
          </div>
          <div className="kpi-ico"><Factory size={22} /></div>
        </button>

        <button className="kpi purple" onClick={() => go('companies', { tab: 'stability_due', ...assigneeParam })}>
          <div>
            <div className="big num">{A.stabilityExpireThisYear ?? 0}</div>
            <div className="klabel">Stability expiring ({A.currentYear || today.slice(0, 4)})</div>
            <div className="ksub">{A.stabilityDue > 0 ? `${A.stabilityDue} due within 90 days / overdue` : '5-year renewal tracking'}</div>
          </div>
          <div className="kpi-ico"><ShieldCheck size={22} /></div>
        </button>

        <button className={`kpi ${A.pendingNotes ? 'amber' : 'green'}`} onClick={() => go('notes', { tab: 'pending', ...assigneeParam })}>
          <div>
            <div className="big num">{A.pendingNotes ?? 0}</div>
            <div className="klabel">Notes &amp; reminders pending</div>
            <div className="ksub">{A.notesPendingOnly || 0} pending · {A.notesInProgress || 0} in progress · {A.overdueNotes || 0} overdue</div>
          </div>
          <div className="kpi-ico"><StickyNote size={22} /></div>
        </button>

        <button className={`kpi ${A.feesPendingCount ? 'amber' : 'green'}`} onClick={() => go('report', { onlyPending: true, ...assigneeParam })}>
          <div>
            <div className="big num">{A.feesPendingCount ?? 0}</div>
            <div className="klabel">Fees status pending</div>
            <div className="ksub">{A.feesPendingCompanies || 0} {(A.feesPendingCompanies || 0) === 1 ? 'company' : 'companies'} · ₹{(A.feesPendingAmt || 0).toLocaleString('en-IN')} pending</div>
          </div>
          <div className="kpi-ico"><IndianRupee size={22} /></div>
        </button>

        <button className={`kpi ${A.pendingApprovals ? 'amber' : 'green'}`} onClick={() => go('approvals', { tab: 'pending' })}>
          <div>
            <div className="big num">{A.pendingApprovals}</div>
            <div className="klabel">{meta.me.role === 'admin' ? 'Authorized requests pending' : 'Your requests pending'}</div>
            <div className="ksub">{meta.me.role === 'admin' ? 'Waiting for your approval' : 'Waiting for owner'}</div>
          </div>
          <div className="kpi-ico"><ClipboardList size={22} /></div>
        </button>
      </div>

      {A.regPendingCount > 0 && (
        <div className="note row" style={{ marginBottom: 18, justifyContent: 'space-between' }}>
          <span><b>Registrations &amp; licenses pending / missing numbers:</b> {A.regPendingCount} active {A.regPendingCount === 1 ? 'company needs' : 'companies need'} a PF/ESIC/GLWF/PT/Shop/Factory number, Plan Approval, Stability Certificate, or is marked Pending / In Process.</span>
          <button className="btn sm pri" onClick={() => go('companies', { tab: 'reg_pending', ...assigneeParam })}>View list</button>
        </div>
      )}

      {/* 3. Module-wise Breakdown Graph Cards */}
      <div className="sec-head">
        <h2>Module-wise graphs{activeStaffName ? ` · ${activeStaffName}` : ''}</h2>
        <span className="muted" style={{ fontSize: '.9rem' }}>Click a bar to open the list.</span>
      </div>

      <div className="sec-grid">
        {GRAPH_CARDS.map((cfg) => (
          <ModuleGraphCard key={cfg.section} cfg={cfg} rows={d.rows.filter((r) => r.section === cfg.section)}
            who={staff} sched={sched} onOpen={link} />
        ))}
        <NotesGraphCard summary={d.notesSummary} onOpen={(p) => go('notes', { ...p, ...assigneeParam })} />
      </div>
    </>
  );
}
