import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp, weekdayIso } from '../ctx.js';

export default function Dashboard() {
  const { go, meta, today } = useApp();
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/dashboard').then(setD); }, []);
  if (!d) return <div className="muted">Loading…</div>;
  const wd = weekdayIso(today);
  const sched = new Set(meta.schedule.filter((s) => s.weekday === wd).map((s) => `${s.user}|${s.metric}`));
  const cols = [...d.groups, ...(d.showUnassigned ? ['none'] : [])];
  const cid = (g) => (g === 'none' ? 'none' : g.id);
  const link = (row, g) => go(row.link.page, { ...row.link.params, ...(g && g !== 'total' ? { assignee: g === 'none' ? '__none' : String(g) } : {}) });
  const A = d.alerts;
  const sections = [...new Set(d.rows.map((r) => r.section))];
  return (
    <>
      <div className="alerts">
        <button className="alert amber" onClick={() => go('dsc', { tab: 'this_month' })}><div className="big num">{A.dscThisMonth}</div>DSC expiring this month</button>
        <button className="alert red" onClick={() => go('dsc', { tab: 'both_inactive' })}><div className="big num">{A.bothInactive}</div>eSign and DSC both not active</button>
        <button className="alert red" onClick={() => go('tasks', { tab: 'overdue' })}><div className="big num">{A.overdueTasks}</div>Overdue compliance jobs</button>
        <button className="alert blue" onClick={() => go('claims', { tab: 'overdue' })}><div className="big num">{A.overdueClaims}</div>Overdue claims</button>
        <button className={`alert ${A.pendingApprovals ? 'amber' : 'blue'}`} onClick={() => go('approvals', { tab: 'pending' })}><div className="big num">{A.pendingApprovals}</div>{meta.me.role === 'admin' ? 'Changes waiting for your approval' : 'Your changes waiting for approval'}</button>
      </div>
      <div className="row" style={{ marginBottom: 10 }}>
        <h2 style={{ fontSize: '1.15rem' }}>Pending work by staff member</h2><div className="grow" />
        <span className="legend"><i /> Scheduled for today</span>
      </div>
      <div className="panel tablewrap">
        <table className="t grid">
          <thead><tr><th>Work</th><th style={{ textAlign: 'center' }}>Days</th>{cols.map((g) => <th key={g.id ?? g} className="g">{g === 'none' ? 'Unassigned' : g.name}</th>)}<th className="g">Total</th></tr></thead>
          <tbody>
            {sections.map((s) => [
              <tr className="sec" key={s}><td colSpan={cols.length + 3}>{s}</td></tr>,
              ...d.rows.filter((r) => r.section === s).map((r) => (
                <tr key={r.key}>
                  <td className="lbl">{r.label}</td><td className="days num">{r.days ?? ''}</td>
                  {cols.map((g) => { const n = r.cells[cid(g)] || 0; const on = sched.has(`${cid(g)}|${r.key}`);
                    return <td key={cid(g)} className={`c ${on ? 'sched' : ''}`}>{n ? <a className="num" role="button" tabIndex={0} onClick={() => link(r, cid(g))} onKeyDown={(e) => e.key === 'Enter' && link(r, cid(g))}>{n}</a> : null}</td>; })}
                  <td className="tot num">{r.cells.total ? <a style={{ cursor: 'pointer' }} onClick={() => link(r)}>{r.cells.total}</a> : ''}</td>
                </tr>)),
            ])}
          </tbody>
        </table>
      </div>
    </>
  );
}
