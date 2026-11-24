import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp, weekdayIso, DAYS, fmt, plural } from '../ctx.js';
import { Empty } from '../components/ui.jsx';
import usePending from '../hooks/usePending.js';

export default function Today() {
  const { meta, me, isAdmin, go, today, cname, chip, notify, saved, byId, uname } = useApp();
  const wd = weekdayIso(today);
  const groups = isAdmin ? meta.staff.filter((u) => u.role === 'employee').map((u) => u.id) : [me.id];
  const [g, setG] = useState(groups[0]);
  const [d, setD] = useState(null); const [tasks, setTasks] = useState([]); const [claims, setClaims] = useState([]);
  const load = () => Promise.all([api.get('/dashboard').then(setD), api.get('/tasks').then(setTasks), api.get('/claims').then(setClaims)]);
  useEffect(() => { load(); }, []);
  const pt = usePending('task'); const pc = usePending('claim');
  if (!d) return <div className="muted">Loading…</div>;
  const mine = new Set([g]);
  const planned = meta.schedule.filter((s) => s.weekday === wd && s.user === g).map((s) => d.rows.find((r) => r.key === s.metric)).filter(Boolean);
  const overdue = [
    ...tasks.filter((t) => t.pending && t.delay > 0).map((t) => ({ ...t, kind: 'tasks', type: 'Compliance', lk: 'compliance_work' })),
    ...claims.filter((t) => t.pending && t.delay > 0).map((t) => ({ ...t, kind: 'claims', type: 'Claim', lk: 'claim_work' })),
  ].filter((x) => mine.has(byId.get(x.companyId)?.assignedTo)).sort((a, b) => b.delay - a.delay);
  const done = async (x) => { try { const res = await api.patch(`/${x.kind}/${x.id}`, { status: x.kind === 'tasks' ? 'DONE' : 'SETTLE' }); saved(res, 'Marked done.'); load(); pt.reload(); pc.reload(); } catch (e) { notify(e.message, true); } };
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}>
        <h2>{DAYS[wd - 1]}, {fmt(today)}</h2>
        {isAdmin && <select className="select" style={{ width: 170 }} value={g} onChange={(e) => setG(Number(e.target.value))} aria-label="Staff member">{groups.map((x) => <option key={x} value={x}>{uname(x)}</option>)}</select>}
      </div>
      {planned.length ? (
        <div className="today-cards">{planned.map((r) => { const n = r.cells[g] || 0; return (
          <button key={r.key} className={`tcard ${n ? '' : 'zero'}`} onClick={() => go(r.link.page, { ...r.link.params, assignee: String(g) })}>
            <div className="big num">{n || '✓'}</div><div><b>{r.label}</b><br /><small>{r.section}{n ? '' : ' · nothing pending'}</small></div>
          </button>); })}</div>
      ) : <div className="panel"><Empty title="Nothing scheduled for today.">The weekly plan has no work set for {uname(g)} on {DAYS[wd - 1]}.</Empty></div>}
      <h2 style={{ fontSize: '1.15rem', margin: '28px 0 10px' }}>Overdue ({overdue.length})</h2>
      <div className="panel tablewrap">
        {overdue.length ? <table className="t"><thead><tr><th>Type</th><th>Company</th><th>Work</th><th>Due</th><th>Late by</th><th /></tr></thead><tbody>
          {overdue.slice(0, 25).map((x) => <tr key={x.kind + x.id}><td>{x.type}</td><td>{cname(x.companyId)}</td><td>{chip(x.lk, x.work)}</td><td className="num">{fmt(x.due)}</td><td><span className="chip chip-red num">{plural(x.delay, 'day')}</span></td><td>{(x.kind === 'tasks' ? pt : pc).byId.get(x.id) ? <span className="chip chip-amber" title="Waiting for the owner to approve">Sent for approval</span> : <button className="btn sm" onClick={() => done(x)}>Mark done</button>}</td></tr>)}
        </tbody></table> : <Empty title="All caught up.">No overdue work for your companies.</Empty>}
      </div>
    </>
  );
}
