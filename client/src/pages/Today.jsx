import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp, weekdayIso, DAYS, fmt, plural } from '../ctx.js';
import { Empty, Tabs } from '../components/ui.jsx';
import usePending from '../hooks/usePending.js';

export default function Today() {
  const { meta, me, isAdmin, go, today, cname, chip, notify, saved, byId, uname } = useApp();
  const wd = weekdayIso(today);
  const staff = meta.staff.filter((u) => u.role === 'employee');
  const [who, setWho] = useState(isAdmin ? '' : String(me.id)); // '' = All staff (Admin default)
  const [tab, setTab] = useState('today'); // 'today' | 'overdue' | 'all'
  const [d, setD] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [claims, setClaims] = useState([]);
  const [notes, setNotes] = useState([]);

  const load = () => Promise.all([
    api.get('/dashboard').then(setD),
    api.get('/tasks').then(setTasks),
    api.get('/claims').then(setClaims),
    api.get('/notes').then(setNotes),
  ]);
  useEffect(() => { load(); }, []);

  const pt = usePending('task');
  const pc = usePending('claim');
  const pn = usePending('note');

  const ownerOf = (x) => (x.companyId ? (byId.get(x.companyId)?.assignedTo ?? 'none') : (x.createdBy ?? 'none'));
  const matchWho = (x) => !who || String(ownerOf(x)) === who;

  const { dueToday, overdue, scheduledCards } = useMemo(() => {
    const allOpen = [
      ...tasks.filter((t) => t.pending).map((t) => ({ ...t, kind: 'tasks', type: 'KYC', lk: 'compliance_work' })),
      ...claims.filter((c) => c.pending).map((c) => ({ ...c, kind: 'claims', type: 'Claim', lk: 'claim_work' })),
      ...notes.filter((n) => n.pending).map((n) => ({ ...n, work: n.type, kind: 'notes', type: 'Note', lk: 'note_type' })),
    ].filter(matchWho);

    const dueT = allOpen.filter((x) => x.due === today);
    const over = allOpen.filter((x) => x.delay > 0).sort((a, b) => b.delay - a.delay);

    let cards = [];
    if (d) {
      const staffIds = who === '' ? staff.map((u) => u.id) : who === 'none' ? [] : [Number(who)];
      const byMetric = new Map();
      for (const s of meta.schedule) {
        if (s.weekday !== wd || !staffIds.includes(s.user)) continue;
        const row = d.rows.find((r) => r.key === s.metric);
        if (!row) continue;
        const prev = byMetric.get(row.key) || { row, count: 0 };
        prev.count += row.cells[s.user] || 0;
        byMetric.set(row.key, prev);
      }
      cards = [...byMetric.values()].sort((a, b) => b.count - a.count);
    }
    return { dueToday: dueT, overdue: over, scheduledCards: cards };
  }, [tasks, claims, notes, d, who, today, wd, meta.schedule, byId]);

  if (!d) return <div className="muted">Loading…</div>;

  const done = async (x) => {
    try {
      const res = await api.patch(`/${x.kind}/${x.id}`, { status: x.kind === 'claims' ? 'SETTLE' : 'DONE' });
      saved(res, 'Marked done.');
      load(); pt.reload(); pc.reload(); pn.reload();
    } catch (e) { notify(e.message, true); }
  };

  const countBy = (arr, kind) => arr.filter((x) => x.kind === kind).length;
  const rows = tab === 'today' ? dueToday : tab === 'overdue' ? overdue : [...dueToday, ...overdue];

  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}>
        <h2>{DAYS[wd - 1]}, {fmt(today)}</h2>
        <div className="grow" />
        {isAdmin && (
          <select className="select" style={{ width: 190 }} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Filter by staff">
            <option value="">All staff</option>
            {staff.map((u) => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            <option value="none">Unassigned</option>
          </select>
        )}
      </div>

      {/* Summary cards: Due today & Overdue (all staff or filtered staff) */}
      <div className="today-cards" style={{ marginBottom: 18 }}>
        <button className={`tcard ${dueToday.length ? '' : 'zero'}`} onClick={() => setTab('today')}>
          <div className="big num">{dueToday.length || '✓'}</div>
          <div>
            <b>Due today (deadline)</b><br />
            <small>{countBy(dueToday, 'tasks')} KYC · {countBy(dueToday, 'claims')} claims · {countBy(dueToday, 'notes')} notes</small>
          </div>
        </button>

        <button className={`tcard ${overdue.length ? '' : 'zero'}`} onClick={() => setTab('overdue')}>
          <div className="big num" style={overdue.length ? { background: 'var(--red-bg)', color: 'var(--red)' } : undefined}>{overdue.length || '✓'}</div>
          <div>
            <b>Overdue</b><br />
            <small>{countBy(overdue, 'tasks')} KYC · {countBy(overdue, 'claims')} claims · {countBy(overdue, 'notes')} notes</small>
          </div>
        </button>

        {scheduledCards.map(({ row, count }) => (
          <button key={row.key} className={`tcard ${count ? '' : 'zero'}`} onClick={() => go(row.link.page, { ...row.link.params, ...(who ? { assignee: who } : {}) })}>
            <div className="big num">{count || '✓'}</div>
            <div>
              <b>{row.label}</b><br />
              <small>{row.section}{count ? '' : ' · nothing pending'}</small>
            </div>
          </button>
        ))}
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[
        { key: 'today', label: 'Due today', n: dueToday.length },
        { key: 'overdue', label: 'Overdue', n: overdue.length },
        { key: 'all', label: 'All (due today + overdue)', n: dueToday.length + overdue.length },
      ]} />

      <div className="panel tablewrap">
        {rows.length ? (
          <table className="t">
            <thead>
              <tr><th>Type</th><th>Staff</th><th>Company</th><th>Work</th><th>Due</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {rows.slice(0, 60).map((x) => {
                const ownerId = ownerOf(x);
                const pend = (x.kind === 'tasks' ? pt : x.kind === 'claims' ? pc : pn).byId.get(x.id);
                return (
                  <tr key={x.kind + x.id}>
                    <td>{x.type}</td>
                    <td>{ownerId === 'none' ? <span className="muted">Unassigned</span> : uname(ownerId)}</td>
                    <td><b>{x.companyId ? cname(x.companyId) : (x.companyName || 'General')}</b></td>
                    <td>{chip(x.lk, x.work)}</td>
                    <td className="num">{fmt(x.due)}</td>
                    <td>
                      {x.delay > 0
                        ? <span className="chip chip-red num">Late by {plural(x.delay, 'day')}</span>
                        : <span className="chip chip-amber">Due today</span>}
                    </td>
                    <td>
                      {pend
                        ? <span className="chip chip-amber" title="Waiting for the owner to approve">Sent for approval</span>
                        : <button className="btn sm" onClick={() => done(x)}>Mark done</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Empty title={tab === 'today' ? 'Nothing due today.' : 'All caught up.'}>
            {tab === 'today'
              ? `No KYC jobs, claims, or notes have a deadline of ${fmt(today)}${who ? ` for ${who === 'none' ? 'Unassigned' : uname(Number(who))}` : ''}.`
              : 'No overdue work for this selection.'}
          </Empty>
        )}
      </div>
    </>
  );
}
