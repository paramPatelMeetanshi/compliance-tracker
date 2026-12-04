import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ShieldAlert, ClipboardList, AlertTriangle } from 'lucide-react';
import { api } from '../api.js';
import { useApp, weekdayIso } from '../ctx.js';

const MODULES = [
  { key: 'KYC pending', label: 'KYC', color: '#3b6fe0', filter: (r) => r.section === 'KYC pending' },
  { key: 'Compliance pending', label: 'Compliance', color: '#0ea5e9', filter: (r) => r.section === 'Compliance pending' },
  { key: 'Claims pending', label: 'Claims', color: '#e9a21b', filter: (r) => r.section === 'Claims pending' },
  { key: 'eSign', label: 'eSign pending', color: '#e5484d', filter: (r) => r.section === 'eSign' && r.key !== 'esign.ACTIVE' },
  { key: 'DSC', label: 'DSC pending', color: '#8b5cf6', filter: (r) => r.section === 'DSC' && r.key !== 'dsc.ACTIVE' },
  { key: 'Documents pending', label: 'Documents', color: '#17a05d', filter: (r) => r.section === 'Documents pending' },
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

export default function Dashboard() {
  const { go, meta, today } = useApp();
  const [d, setD] = useState(null);
  const [modKey, setModKey] = useState(null);
  const [tip, setTip] = useState(null);

  useEffect(() => { api.get('/dashboard').then(setD); }, []);

  const { moduleData, totalPending, subRows, staffData, maxStaff } = useMemo(() => {
    if (!d) return { moduleData: [], totalPending: 0, subRows: [], staffData: [], maxStaff: 1 };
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
      const gid = g.id;
      const byMod = mData.map((m) => ({
        key: m.key, label: m.label, color: m.color,
        count: m.rows.reduce((s, r) => s + (r.cells[gid] || 0), 0),
        firstRow: m.rows.find((r) => (r.cells[gid] || 0) > 0) || m.rows[0],
      }));
      const sum = byMod.reduce((s, x) => s + x.count, 0);
      return { id: gid, name: g.name, total: sum, byMod };
    });
    const maxS = Math.max(1, ...sData.map((s) => s.total));
    return { moduleData: mData, totalPending: tot, subRows: subs, staffData: sData, maxStaff: maxS };
  }, [d, modKey]);

  if (!d) return <div className="muted">Loading…</div>;

  const wd = weekdayIso(today);
  const sched = new Set(meta.schedule.filter((s) => s.weekday === wd).map((s) => `${s.user}|${s.metric}`));
  const cols = [...d.groups, ...(d.showUnassigned ? ['none'] : [])];
  const cid = (g) => (g === 'none' ? 'none' : g.id);
  const link = (row, g) => go(row.link.page, { ...row.link.params, ...(g && g !== 'total' ? { assignee: g === 'none' ? '__none' : String(g) } : {}) });
  const A = d.alerts;
  const sections = [...new Set(d.rows.map((r) => r.section))];
  const maxMod = Math.max(1, ...moduleData.map((m) => m.total));
  const maxSub = Math.max(1, ...subRows.map((r) => r.cells.total || 0));

  return (
    <>
      {/* 1. Top KPI Cards */}
      <div className="kpi-grid">
        <button className="kpi amber" onClick={() => go('dsc', { tab: 'this_month' })}>
          <div>
            <div className="big num">{A.dscThisMonth}</div>
            <div className="klabel">DSC expiring this month</div>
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

        <button className={`kpi ${A.pendingApprovals ? 'amber' : 'blue'}`} onClick={() => go('approvals', { tab: 'pending' })}>
          <div>
            <div className="big num">{A.pendingApprovals}</div>
            <div className="klabel">{meta.me.role === 'admin' ? 'Authorized requests pending' : 'Your requests pending'}</div>
            <div className="ksub">{meta.me.role === 'admin' ? 'Waiting for your approval' : 'Waiting for owner'}</div>
          </div>
          <div className="kpi-ico"><ClipboardList size={22} /></div>
        </button>

        <button className="kpi red" onClick={() => go('tasks', { tab: 'overdue' })}>
          <div>
            <div className="big num">{A.overdueTasks + A.overdueClaims}</div>
            <div className="klabel">Overdue KYC &amp; claims</div>
            <div className="ksub">{A.overdueTasks} KYC · {A.overdueClaims} claims</div>
          </div>
          <div className="kpi-ico"><AlertTriangle size={22} /></div>
        </button>
      </div>

      {A.stabilityDue > 0 && (
        <div className="note row" style={{ marginBottom: 18, justifyContent: 'space-between' }}>
          <span><b>Factory Stability Certificate (5-year renewal):</b> {A.stabilityDue} {A.stabilityDue === 1 ? 'company is' : 'companies are'} due for renewal within 90 days or overdue.</span>
          <button className="btn sm pri" onClick={() => go('companies', { tab: 'stability_due' })}>View companies</button>
        </div>
      )}

      {/* 2. Overview Charts: Module-wise & Staff-wise */}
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

        <section className="chart-card" aria-label="Staff-wise pending work">
          <div className="chart-head">
            <div>
              <h2>Pending work · staff wise</h2>
              <p>Stacked by module. Click any bar segment to open that list.</p>
            </div>
            <span className="hover-pill" aria-live="polite">
              {tip ? <><span className="hbar-dot" style={{ background: tip.color }} />{tip.staff} · {tip.module}: <b className="num">{tip.count}</b></> : <span className="muted">Hover a bar for details</span>}
            </span>
          </div>

          <div className="staff-chart">
            {staffData.map((s) => (
              <div key={s.id} className="sbar-row">
                <div className="sbar-name" title={s.name}>{s.name}</div>
                <div className="sbar-track">
                  {s.byMod.map((m) => m.count > 0 && (
                    <button key={m.key} className="sbar-seg"
                      style={{ width: `${(m.count / maxStaff) * 100}%`, background: m.color }}
                      title={`${s.name} · ${m.label}: ${m.count}`}
                      onMouseEnter={() => setTip({ staff: s.name, module: m.label, count: m.count, color: m.color })}
                      onMouseLeave={() => setTip(null)}
                      onClick={() => m.firstRow && link(m.firstRow, s.id)}>
                      {m.count / maxStaff >= 0.08 ? m.count : ''}
                    </button>
                  ))}
                </div>
                <div className="sbar-tot num">{s.total}</div>
              </div>
            ))}
          </div>

          <div className="clegend">
            {MODULES.map((m) => <span key={m.key}><i style={{ background: m.color }} />{m.label}</span>)}
          </div>
        </section>
      </div>

      {/* 3. Tabular Breakdown — each section in its own card with employee headers */}
      <div className="row" style={{ marginBottom: 12 }}>
        <h2 style={{ fontSize: '1.15rem' }}>Pending work by staff member</h2>
        <div className="grow" />
        <span className="legend"><i /> Scheduled for today</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {sections.map((s) => (
          <div key={s} className="panel tablewrap">
            <table className="t grid">
              <thead>
                <tr>
                  <th>{s}</th>
                  <th style={{ textAlign: 'center' }}>Days</th>
                  {cols.map((g) => <th key={g.id ?? g} className="g">{g === 'none' ? 'Unassigned' : g.name}</th>)}
                  <th className="g">Total</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.filter((r) => r.section === s).map((r) => (
                  <tr key={r.key}>
                    <td className="lbl">{r.label}</td>
                    <td className="days num">{r.days ?? ''}</td>
                    {cols.map((g) => {
                      const n = r.cells[cid(g)] || 0;
                      const on = sched.has(`${cid(g)}|${r.key}`);
                      return (
                        <td key={cid(g)} className={`c ${on ? 'sched' : ''}`}>
                          {n ? <a className="num" role="button" tabIndex={0} onClick={() => link(r, cid(g))} onKeyDown={(e) => e.key === 'Enter' && link(r, cid(g))}>{n}</a> : null}
                        </td>
                      );
                    })}
                    <td className="tot num">{r.cells.total ? <a style={{ cursor: 'pointer' }} onClick={() => link(r)}>{r.cells.total}</a> : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </>
  );
}
