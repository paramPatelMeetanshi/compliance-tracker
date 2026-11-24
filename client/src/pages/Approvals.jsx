import { useEffect, useMemo, useState } from 'react';
import { Check, X, Undo2, Search } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmtTime } from '../ctx.js';
import { ENTITY, CONTEXT_FIELDS, CONTEXT_LABELS, describeValue } from '../fieldmeta.js';
import { Tabs, Empty, Chip, FilterToggle } from '../components/ui.jsx';
import ChangeList from '../components/ChangeList.jsx';

const STATUS = { pending: ['amber', 'Waiting for approval'], approved: ['green', 'Approved'], rejected: ['red', 'Rejected'], cancelled: ['gray', 'Cancelled'] };

// "Sent → Waiting / Approved by X" progress line
function Timeline({ r, who, decider }) {
  const step = (state, title, sub) => <li className={state}><i /><div><b>{title}</b><span>{sub}</span></div></li>;
  const last = r.status === 'pending' ? step('now', 'Waiting for the owner', 'Not changed yet')
    : r.status === 'approved' ? step('ok', `Approved by ${decider}`, `${fmtTime(r.decidedAt)} · the change is live`)
    : r.status === 'rejected' ? step('no', `Rejected by ${decider}`, `${fmtTime(r.decidedAt)} · nothing was changed`)
    : step('off', 'Cancelled by the sender', fmtTime(r.decidedAt));
  return <ol className="timeline">{step('ok', `Sent by ${who}`, fmtTime(r.createdAt))}{last}</ol>;
}

export default function Approvals({ params }) {
  const app = useApp(); const { isAdmin, me, meta, uname, notify, refreshBadges, reloadCompanies, cname } = app;
  const [all, setAll] = useState(null); const [tab, setTab] = useState(params.tab || 'pending'); const [q, setQ] = useState(''); const [who, setWho] = useState(''); const [open, setOpen] = useState(false);
  const [sel, setSel] = useState([]); const [rejecting, setRejecting] = useState(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const load = () => api.get('/requests?status=all').then(setAll);
  useEffect(() => { load(); }, []);
  const rows = useMemo(() => (all || []).filter((r) => (tab === 'all' || r.status === tab) && (!who || String(r.createdBy) === who) && (!q || (r.summary + uname(r.createdBy)).toLowerCase().includes(q.toLowerCase()))), [all, tab, q, who]);
  if (!all) return <div className="muted">Loading…</div>;
  const count = (s) => all.filter((r) => s === 'all' || r.status === s).length;
  const refresh = async () => { setSel([]); setRejecting(null); setNote(''); await Promise.all([load(), refreshBadges(), reloadCompanies()]); };
  const act = async (fn, okMsg) => { setBusy(true); try { await fn(); notify(okMsg); await refresh(); } catch (e) { notify(e.message, true); await refresh(); } finally { setBusy(false); } };
  const pendingRows = rows.filter((r) => r.status === 'pending');
  const tabs = [['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected'], ...(isAdmin ? [] : [['cancelled', 'Cancelled']]), ['all', 'All']];
  const name = (id) => (id === me.id ? 'You' : uname(id));
  return (
    <>
      <div className="note" style={{ marginBottom: 14 }}>{isAdmin
        ? 'Employees cannot change data directly. Every change they make waits here until you approve it. Nothing changes if you reject it.'
        : 'Your changes are sent to the owner first. They take effect only after approval. Every request you send is listed here with its status.'}</div>
      <Tabs value={tab} onChange={(t) => { setTab(t); setSel([]); }} tabs={tabs.map(([key, label]) => ({ key, label, n: count(key) }))} />
      <div className="panel" style={{ marginBottom: 14 }}>
        <div className="toolbar">
          <div className="search"><Search size={17} /><input className="input" placeholder="Search requests" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search requests" /></div>
          {isAdmin && <FilterToggle open={open} onToggle={() => setOpen(!open)} count={who ? 1 : 0} onClear={() => setWho('')} />}
          {isAdmin && tab === 'pending' && pendingRows.length > 0 && <>
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={sel.length === pendingRows.length} onChange={(e) => setSel(e.target.checked ? pendingRows.map((r) => r.id) : [])} />Select all</label>
            <button className="btn pri" disabled={!sel.length || busy} onClick={() => act(() => api.post('/requests/bulk', { ids: sel, action: 'approve' }), `${sel.length} approved.`)}><Check size={16} />Approve selected ({sel.length})</button></>}
        </div>
        {isAdmin && open && <div className="filters"><div><label className="label">Sent by</label><select className="select" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Sent by"><option value="">All employees</option>{meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div></div>}
      </div>
      {rows.length ? rows.map((r) => {
        const [col, text] = STATUS[r.status]; const E = ENTITY[r.entity]; const ctxFields = (CONTEXT_FIELDS[r.entity] || []).filter((k) => r.context?.[k] !== undefined && r.context[k] !== null && r.context[k] !== '');
        const sender = name(r.createdBy);
        return (
          <article key={r.id} className={`panel req st-${r.status}`}>
            <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
              {isAdmin && r.status === 'pending' && <input type="checkbox" style={{ marginTop: 6 }} checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} aria-label="Select request" />}
              <div className="grow">
                <div className="muted" style={{ fontSize: '.85rem' }}>Request #{r.id} · {E?.name} · {r.action === 'create' ? 'New entry' : 'Change to an existing entry'}</div>
                <h3 style={{ fontSize: '1.08rem', margin: '2px 0 6px' }}>{r.summary}</h3>
                <div className="sender"><span className="avatar sm">{uname(r.createdBy)[0]}</span><span><b>{sender}</b> sent this on {fmtTime(r.createdAt)}{r.updatedAt && Math.abs(new Date(r.updatedAt) - new Date(r.createdAt)) > 60000 ? ` · edited ${fmtTime(r.updatedAt)}` : ''}</span></div>
              </div>
              <Chip color={col}>{text}</Chip>
            </div>
            {(ctxFields.length > 0 || r.companyId) && <div className="facts" aria-label="About this record">
              {ctxFields.map((k) => <div key={k} className="fact"><span>{CONTEXT_LABELS[k] || k}</span><b>{describeValue(app, r.entity, k, r.context[k])}</b></div>)}
              {!ctxFields.includes('companyId') && !ctxFields.includes('name') && r.companyId && <div className="fact"><span>Company</span><b>{cname(r.companyId)}</b></div>}
            </div>}
            <div className="subhead">{r.action === 'create' ? (r.status === 'approved' ? 'Entry that was added' : r.status === 'pending' ? 'Details of the new entry' : 'Entry that was asked for (not added)') : r.status === 'pending' ? 'What will change' : r.status === 'approved' ? 'What was changed' : 'What was asked for (not changed)'}</div>
            <ChangeList entity={r.entity} changes={r.changes} created={r.action === 'create'} />
            <Timeline r={r} who={sender} decider={name(r.decidedBy)} />
            {r.note && <div className="reason"><b>Reason given:</b> {r.note}</div>}
            {r.status === 'pending' && (isAdmin ? (
              rejecting === r.id ? <div className="row" style={{ marginTop: 12 }}>
                <input className="input grow" autoFocus placeholder="Reason (optional). The employee will see this." value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && act(() => api.post(`/requests/${r.id}/reject`, { note }), 'Rejected.')} />
                <button className="btn danger" disabled={busy} onClick={() => act(() => api.post(`/requests/${r.id}/reject`, { note }), 'Rejected.')}>Confirm reject</button><button className="btn ghost" onClick={() => setRejecting(null)}>Back</button></div>
                : <div className="row" style={{ marginTop: 12 }}><button className="btn pri" disabled={busy} onClick={() => act(() => api.post(`/requests/${r.id}/approve`), 'Approved. The change is now live.')}><Check size={16} />Approve</button>
                  <button className="btn" onClick={() => { setRejecting(r.id); setNote(''); }}><X size={16} />Reject</button></div>
            ) : <div className="row" style={{ marginTop: 12 }}><button className="btn sm" disabled={busy} onClick={() => act(() => api.post(`/requests/${r.id}/cancel`), 'Request cancelled.')}><Undo2 size={14} />Cancel request</button></div>)}
          </article>);
      }) : <div className="panel"><Empty title={tab === 'pending' ? 'Nothing waiting.' : 'No requests here.'}>{tab === 'pending' ? (isAdmin ? 'New change requests from employees will appear here.' : 'When you change something, it will show up here until the owner approves it.') : 'Try another tab.'}</Empty></div>}
    </>
  );
}
