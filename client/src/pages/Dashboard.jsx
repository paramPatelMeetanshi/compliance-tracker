import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ShieldAlert, ClipboardList, AlertTriangle, Clock, Factory, ShieldCheck } from 'lucide-react';
import { api } from '../api.js';
import { useApp, weekdayIso } from '../ctx.js';

const MODULES = [
  { key: 'Compliance pending', label: 'Compliance', color: '#0ea5e9', filter: (r) => r.section === 'Compliance pending' },
  { key: 'KYC pending', label: 'KYC', color: '#3b6fe0', filter: (r) => r.section === 'KYC pending' },
  { key: 'Claims pending', label: 'Claims', color: '#e9a21b', filter: (r) => r.section === 'Claims pending' },
  { key: 'eSign', label: 'eSign pending', color: '#e5484d', filter: (r) => r.section === 'eSign' && r.key !== 'esign.ACTIVE' },
  { key: 'DSC', label: 'DSC pending', color: '#8b5cf6', filter: (r) => r.section === 'DSC' && r.key !== 'dsc.ACTIVE' },
  { key: 'Documents pending', label: 'Documents', color: '#17a05d', filter: (r) => r.section === 'Documents pending' },
];

const GRAPH_CARDS = [
  { section: 'Compliance pending', title: 'Compliance', color: '#0ea5e9', sub: 'PF, ESIC, PT, ER-1 & receipts (this month)' },
  { section: 'KYC pending', title: 'KYC', color: '#3b6fe0', sub: 'Open KYC jobs by work type' },
  { section: 'Claims pending', title: 'Claims & complaints', color: '#e9a21b', sub: 'Open claims by work type' },
  { section: 'eSign', title: 'eSign status', color: '#e5484d', sub: 'Active companies by eSign status' },
  { section: 'DSC', title: 'DSC status', color: '#8b5cf6', sub: 'Active companies by DSC status' },
  { section: 'Documents pending', title: 'Documents pending', color: '#17a05d', sub: 'Form 5, Specimen card & Documents' },
];

const BUCKET_COLORS = [
  { key: 'tasks', label: 'KYC', color: '#3b6fe0', page: 'tasks' },
  { key: 'claims', label: 'Claims', color: '#e9a21b', page: 'claims' },
  { key: 'notes', label: 'Notes', color: '#17a05d', page: 'notes' },
];

function Donut({ items, total, activeKey, onSelect }) {
  const r = 58, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 150 150" width="160" height="160" role="img" aria-label="Module-wise pending work">
        <circle cx="75" cy="75" r={r} fill="none" stroke="#f1f3f5" strokeWidth="18" />
        {total > 0 && items.map((m) => {
          if (!m.total) return null;
          const len = (m.total / total) * c;
          const dash = `${Math.max(len - 2, 1)} ${c - Math.max(len - 2, 1)}`;
          const curOffset = -offset;
          offset += len;
          const dim = activeKey && activeKey !== m.key;
          return (
            <circle key={m.key} cx="75" cy="75" r={r} fill="none" stroke={m.color} strokeWidth={activeKey === m.key ? 21 : 18}
              strokeDasharray={dash} strokeDashoffset={curOffset} transform="rotate(-90 75 75)"
              style={{ cursor: 'pointer', opacity: dim ? 0.3 : 1, transition: 'opacity .2s, stroke-width .2s' }}
              onClick={() => onSelect(activeKey === m.key ? null : m.key)}>
              <title>{m.label}: {m.total}</title>
            </circle>
          );
        })}
      </svg>
      <div className="donut-center">
        <b className="num">{total}</b>
        <span>{activeKey ? MODULES.find((m) => m.key === activeKey)?.label : 'Total pending'}</span>
      </div>
    </div>
  );
}

function ModuleGraphCard({ cfg, rows, staffCols, sched, onOpen }) {
  const [who, setWho] = useState('total');
  const val = (r) => (who === 'total' ? r.cells.total || 0 : r.cells[who] || 0);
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
        {staffCols.length > 1 && (
          <select className="sec-select" value={who} onChange={(e) => setWho(e.target.value)} aria-label={`Filter ${cfg.title} by staff`}>
            <option value="total">All staff</option>
            {staffCols.map((g) => <option key={g.id} value={String(g.id)}>{g.name}</option>)}
          </select>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {shown.length ? shown.map((r) => {
          const n = val(r);
          const isSched = who !== 'total' && sched.has(`${who}|${r.key}`);
          return (
            <button key={r.key} className="srow" onClick={() => onOpen(r, who)}>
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

export default function Dashboard() {
  const { go, meta, today } = useApp();
  const [d, setD] = useState(null);
  const [modKey, setModKey] = useState(null);
  const [staffMode, setStaffMode] = useState('pending'); // 'pending' | 'overdue' | 'upcoming'
  const [tip, setTip] = useState(null);

  useEffect(() => { api.get('/dashboard').then(setD); }, []);

  const { moduleData, totalPending, subRows, staffCols, pendingStaff, maxPendingStaff } = useMemo(() => {
    if (!d) return { moduleData: [], totalPending: 0, subRows: [], staffCols: [], pendingStaff: [], maxPendingStaff: 1 };
    const cols = [...d.groups, ...(d.showUnassigned ? [{ id: 'none', name: 'Unassigned' }] : [])];
    const mData = MODULES.map((m) => {
      const matched = d.rows.filter(m.filter);
      const total = matched.reduce((s, r) => s + (r.cells.total || 0), 0);
      return { ...m, total, rows: matched };
    });
    const tot = mData.reduce((s, m) => s + m.total, 0);
    const activeMod = mData.find((m) => m.key === modKey);
    const subs = activeMod ? activeMod.rows.filter((r) => r.cells.total > 0).sort((a, b) => b.cells.total - a.cells.total) : [];

    const sData = cols.map((g) => {
      const byMod = mData.map((m) => ({
        key: m.key, label: m.label, color: m.color,
        count: m.rows.reduce((s, r) => s + (r.cells[g.id] || 0), 0),
        firstRow: m.rows.find((r) => (r.cells[g.id] || 0) > 0) || m.rows[0],
      }));
      return { id: g.id, name: g.name, total: byMod.reduce((s, x) => s + x.count, 0), byMod };
    });
    return { moduleData: mData, totalPending: tot, subRows: subs, staffCols: cols, pendingStaff: sData, maxPendingStaff: Math.max(1, ...sData.map((s) => s.total)) };
  }, [d, modKey]);

  if (!d) return <div className="muted">Loading…</div>;

  const wd = weekdayIso(today);
  const sched = new Set(meta.schedule.filter((s) => s.weekday === wd).map((s) => `${s.user}|${s.metric}`));
  const link = (row, g) => go(row.link.page, { ...row.link.params, ...(g && g !== 'total' ? { assignee: g === 'none' ? '__none' : String(g) } : {}) });
  const A = d.alerts;
  const maxMod = Math.max(1, ...moduleData.map((m) => m.total));
  const maxSub = Math.max(1, ...subRows.map((r) => r.cells.total || 0));

  const bucketList = staffMode === 'overdue' ? (d.overdueByStaff || []) : (d.upcomingByStaff || []);
  const maxBucket = Math.max(1, ...bucketList.map((s) => s.total));

  return (
    <>
      {/* 1. Primary KPI Cards */}
      <div className="kpi-grid">
        <button className="kpi red" onClick={() => go('tasks', { tab: 'overdue' })}>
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

        <button className="kpi amber" onClick={() => go('dsc', { tab: 'this_month' })}>
          <div>
            <div className="big num">{A.dscThisMonth}</div>
            <div className="klabel">DSC expired up to this month</div>
            <div className="ksub">Click to follow up</div>
          </div>
          <div className="kpi-ico"><CalendarClock size={22} /></div>
        </button>

        <button className="kpi red" onClick={() => go('dsc', { tab: 'both_inactive' })}>
          <div>
            <div className="big num">{A.bothInactive}</div>
            <div className="klabel">eSign &amp; DSC both not active</div>
            <div className="ksub">Cannot file online</div>
          </div>
          <div className="kpi-ico"><ShieldAlert size={22} /></div>
        </button>
      </div>

      {/* 2. Factory License & Approvals Row */}
      <div className="kpi-grid-3">
        <button className="kpi blue" onClick={() => go('companies', { tab: 'active' })}>
          <div>
            <div className="big num">{A.factoryRenewalThisYear ?? 0}</div>
            <div className="klabel">Factory license renewal ({A.currentYear || today.slice(0, 4)})</div>
            <div className="ksub">Renewals due in current year</div>
          </div>
          <div className="kpi-ico"><Factory size={22} /></div>
        </button>

        <button className="kpi purple" onClick={() => go('companies', { tab: 'stability_due' })}>
          <div>
            <div className="big num">{A.stabilityExpireThisYear ?? 0}</div>
            <div className="klabel">Stability expiring ({A.currentYear || today.slice(0, 4)})</div>
            <div className="ksub">{A.stabilityDue > 0 ? `${A.stabilityDue} due within 90 days / overdue` : '5-year renewal tracking'}</div>
          </div>
          <div className="kpi-ico"><ShieldCheck size={22} /></div>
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
          <button className="btn sm pri" onClick={() => go('companies', { tab: 'reg_pending' })}>View list</button>
        </div>
      )}

      {/* 3. Overview Graphs: Module-wise Donut & Staff-wise Stacked Bars */}
      <div className="charts-grid">
        <section className="chart-card" aria-label="Module-wise pending work">
          <div className="chart-head">
            <div>
              <h2>Pending work · module wise</h2>
              <p>{modKey ? `Showing breakdown inside ${MODULES.find((m) => m.key === modKey)?.label}` : 'Click a module to see its breakdown'}</p>
            </div>
            {modKey && <button className="cpill on" onClick={() => setModKey(null)}>All modules</button>}
          </div>

          {!modKey ? (
            <div className="mod-layout">
              <Donut items={moduleData} total={totalPending} activeKey={modKey} onSelect={setModKey} />
              <div className="hbar-list">
                {moduleData.map((m) => (
                  <button key={m.key} className="hbar-row" onClick={() => setModKey(m.key)}>
                    <div className="hbar-top">
                      <span className="hbar-name"><span className="hbar-dot" style={{ background: m.color }} />{m.label}</span>
                      <span className="num"><b>{m.total}</b> <span className="muted">({totalPending ? Math.round((m.total / totalPending) * 100) : 0}%)</span></span>
                    </div>
                    <div className="hbar-track"><div className="hbar-fill" style={{ width: `${(m.total / maxMod) * 100}%`, background: m.color }} /></div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="hbar-list">
              {subRows.length ? subRows.map((r) => {
                const mod = moduleData.find((m) => m.key === modKey);
                return (
                  <button key={r.key} className="hbar-row" onClick={() => link(r)}>
                    <div className="hbar-top">
                      <span className="hbar-name">{r.label}</span>
                      <span className="num"><b>{r.cells.total}</b></span>
                    </div>
                    <div className="hbar-track"><div className="hbar-fill" style={{ width: `${((r.cells.total || 0) / maxSub) * 100}%`, background: mod?.color || 'var(--blue)' }} /></div>
                  </button>
                );
              }) : <div className="muted" style={{ padding: 16 }}>Nothing pending in this module.</div>}
            </div>
          )}
        </section>

        <section className="chart-card" aria-label="Staff-wise work">
          <div className="chart-head">
            <div>
              <h2>Staff-wise workload</h2>
              <p>Switch between all pending, overdue, and upcoming due works.</p>
            </div>
            <div className="chart-pills">
              {[['pending', 'Pending'], ['overdue', 'Overdue'], ['upcoming', 'Upcoming (7d)']].map(([k, lbl]) => (
                <button key={k} className={`cpill ${staffMode === k ? 'on' : ''}`} onClick={() => { setStaffMode(k); setTip(null); }}>{lbl}</button>
              ))}
            </div>
          </div>

          {staffMode === 'pending' ? (
            <div className="staff-chart">
              {pendingStaff.map((s) => (
                <div key={s.id} className="sbar-row">
                  <div className="sbar-name" title={s.name}>{s.name}</div>
                  <div className="sbar-track">
                    {s.byMod.map((m) => m.count > 0 && (
                      <button key={m.key} className="sbar-seg"
                        style={{ width: `${(m.count / maxPendingStaff) * 100}%`, background: m.color }}
                        title={`${s.name} · ${m.label}: ${m.count}`}
                        onMouseEnter={() => setTip({ staff: s.name, label: m.label, count: m.count, color: m.color })}
                        onMouseLeave={() => setTip(null)}
                        onClick={() => m.firstRow && link(m.firstRow, s.id)}>
                        {m.count / maxPendingStaff >= 0.08 ? m.count : ''}
                      </button>
                    ))}
                  </div>
                  <div className="sbar-tot num">{s.total}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="staff-chart">
              {bucketList.map((s) => (
                <div key={s.id} className="sbar-row">
                  <div className="sbar-name" title={s.name}>{s.name}</div>
                  <div className="sbar-track">
                    {BUCKET_COLORS.map((b) => s[b.key] > 0 && (
                      <button key={b.key} className="sbar-seg"
                        style={{ width: `${(s[b.key] / maxBucket) * 100}%`, background: b.color }}
                        title={`${s.name} · ${b.label}: ${s[b.key]}`}
                        onMouseEnter={() => setTip({ staff: s.name, label: b.label, count: s[b.key], color: b.color })}
                        onMouseLeave={() => setTip(null)}
                        onClick={() => go(b.page, { tab: staffMode === 'overdue' ? 'overdue' : 'pending', ...(s.id !== 'none' ? { assignee: String(s.id) } : {}) })}>
                        {s[b.key] / maxBucket >= 0.1 ? s[b.key] : ''}
                      </button>
                    ))}
                  </div>
                  <div className="sbar-tot num">{s.total}</div>
                </div>
              ))}
            </div>
          )}

          <div className="clegend" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px' }}>
              {(staffMode === 'pending' ? MODULES : BUCKET_COLORS).map((m) => (
                <span key={m.key}><i style={{ background: m.color }} />{m.label}</span>
              ))}
            </div>
            <span className="hover-pill" aria-live="polite">
              {tip ? <><span className="hbar-dot" style={{ background: tip.color }} />{tip.staff} · {tip.label}: <b className="num">{tip.count}</b></> : <span className="muted">Hover a bar for details</span>}
            </span>
          </div>
        </section>
      </div>

      {/* 4. Module-wise Breakdown Graph Cards (Table removed) */}
      <div className="sec-head">
        <h2>Module-wise graphs</h2>
        <span className="muted" style={{ fontSize: '.9rem' }}>Filter any card by staff member, or click a bar to open the list.</span>
      </div>

      <div className="sec-grid">
        {GRAPH_CARDS.map((cfg) => (
          <ModuleGraphCard key={cfg.section} cfg={cfg} rows={d.rows.filter((r) => r.section === cfg.section)}
            staffCols={staffCols} sched={sched} onOpen={link} />
        ))}
      </div>
    </>
  );
}
