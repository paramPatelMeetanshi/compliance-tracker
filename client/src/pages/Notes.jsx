import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Download, Check } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmt, downloadCsv, plural } from '../ctx.js';
import { Tabs, Modal, Field, LookupSelect, CompanyPicker, Pager, usePaged, Empty, FilterToggle } from '../components/ui.jsx';
import usePending from '../hooks/usePending.js';
import { changeText } from '../fieldmeta.js';

export default function Notes({ params = {} }) {
  const app = useApp();
  const { chip, cname, byId, meta, notify, saved, isAdmin, uname } = app;
  const pend = usePending('note');
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState(params.tab || 'pending');
  const [type, setType] = useState(params.type || '');
  const [kind, setKind] = useState(''); // '' | 'existing' | 'new'
  const [tg, setTg] = useState(params.assignee || '');
  const [q, setQ] = useState('');
  const [fopen, setFopen] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = () => api.get('/notes').then(setRows);
  useEffect(() => { load(); }, []);

  const whoLabel = (r) => (r.companyId ? cname(r.companyId) : r.companyName || 'General');
  const staffOf = (r) => {
    const uid = r.companyId ? byId.get(r.companyId)?.assignedTo : r.createdBy;
    return uid ? uname(uid) : '—';
  };

  const base = useMemo(() => (rows || []).filter((r) =>
    (!type || r.type === type) &&
    (!kind || (kind === 'existing' ? !!r.companyId : !r.companyId)) &&
    (!tg || (tg === '__none' ? !(r.companyId ? byId.get(r.companyId)?.assignedTo : r.createdBy) : String(r.companyId ? byId.get(r.companyId)?.assignedTo : r.createdBy) === tg)) &&
    (!q || (whoLabel(r) + ' ' + (r.details || '') + ' ' + (r.contactNumber || '')).toLowerCase().includes(q.toLowerCase()))
  ), [rows, type, kind, tg, q, byId]);

  const T = {
    pending: (r) => r.pending,
    overdue: (r) => r.pending && r.delay > 0,
    done: (r) => !r.pending,
    all: () => true,
  };
  const shown = base.filter(T[tab] || T.pending);
  const pg = usePaged(shown);

  if (!rows) return <div className="muted">Loading…</div>;
  const newRows = tab === 'pending' || tab === 'all' ? pend.creates : [];
  const markDone = async (r) => {
    try {
      const res = await api.patch(`/notes/${r.id}`, { status: 'DONE' });
      saved(res, 'Marked done.');
      load();
      pend.reload();
    } catch (e) { notify(e.message, true); }
  };

  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[['pending', 'Pending'], ['overdue', 'Overdue'], ['done', 'Done'], ['all', 'All']].map(([k, label]) => ({ k, key: k, label, n: base.filter(T[k]).length }))} />
      <div className="panel">
        <div className="toolbar">
          <div className="search"><Search size={17} /><input className="input" placeholder="Search company, inquiry, phone or note" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search notes" /></div>
          <FilterToggle open={fopen} onToggle={() => setFopen(!fopen)} count={(type ? 1 : 0) + (kind ? 1 : 0) + (tg ? 1 : 0)} onClear={() => { setType(''); setKind(''); setTg(''); }} />
          <button className="btn" onClick={() => downloadCsv('notes-reminders.csv', [['Date', 'Category', 'Company / Inquiry', 'Phone', 'Staff', 'Details', 'Reminder', 'Status', 'Done'], ...shown.map((r) => [r.date, r.type, whoLabel(r), r.contactNumber || '', staffOf(r), r.details, r.due, r.status, r.done])])}>
            <Download size={16} />Export Excel
          </button>
          <button className="btn pri" onClick={() => setAdding(true)}><Plus size={16} />Add note</button>
        </div>

        {fopen && (
          <div className="filters">
            <div><label className="label">Category</label>
              <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">All categories</option>
                {meta.lookups.note_type.options.filter((o) => o.active).map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
              </select>
            </div>
            <div><label className="label">Company type</label>
              <select className="select" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">All</option>
                <option value="existing">Existing client company</option>
                <option value="new">New company / inquiry</option>
              </select>
            </div>
            {isAdmin && (
              <div><label className="label">Staff</label>
                <select className="select" value={tg} onChange={(e) => setTg(e.target.value)}>
                  <option value="">All staff</option>
                  {meta.staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="tablewrap">
          {shown.length || newRows.length ? (
            <table className="t">
              <thead><tr><th>Date</th><th>Category</th><th>Company / Inquiry</th><th>Staff</th><th>Details</th><th>Reminder</th><th>Status</th><th>Done</th><th>Late</th><th /></tr></thead>
              <tbody>
                {newRows.map((p) => {
                  const d = p.data;
                  return (
                    <tr key={`n${p.id}`} className="pendrow">
                      <td className="num">{fmt(d.date || p.createdAt.slice(0, 10))}</td>
                      <td>{chip('note_type', d.type)}</td>
                      <td><b>{d.companyId ? cname(d.companyId) : d.companyName || 'General'}</b>{!d.companyId && <div className="muted" style={{ fontSize: '.8rem' }}>New inquiry{d.contactNumber ? ` · ${d.contactNumber}` : ''}</div>}</td>
                      <td>{uname(p.createdBy)}</td>
                      <td>{d.details || '—'}</td>
                      <td className="num">{fmt(d.due)}</td>
                      <td><div className="pendnote"><span className="chip chip-amber">New · sent for approval</span><small>{isAdmin ? `Sent by ${uname(p.createdBy)}` : 'Not added until the owner approves'}</small></div></td>
                      <td>—</td><td>—</td><td />
                    </tr>
                  );
                })}
                {pg.slice.map((r) => (
                  <tr key={r.id} className={pend.byId.get(r.id) ? 'pendrow' : ''}>
                    <td className="num">{fmt(r.date)}</td>
                    <td>{chip('note_type', r.type)}</td>
                    <td>
                      <b>{whoLabel(r)}</b>
                      {!r.companyId && <div className="muted" style={{ fontSize: '.8rem' }}>New inquiry{r.contactNumber ? ` · ${r.contactNumber}` : ''}</div>}
                    </td>
                    <td>{staffOf(r)}</td>
                    <td style={{ maxWidth: 320 }}>{r.details || '—'}</td>
                    <td className="num">{fmt(r.due)}</td>
                    <td>
                      {chip('note_status', r.status)}
                      {pend.byId.get(r.id) && (
                        <div className="pendnote">
                          <span className="chip chip-amber">Sent for approval</span>
                          <small>{changeText(app, 'note', pend.byId.get(r.id).changes)}{isAdmin ? ` · by ${uname(pend.byId.get(r.id).createdBy)}` : ''}</small>
                        </div>
                      )}
                    </td>
                    <td className="num">{fmt(r.done)}</td>
                    <td>{r.delay > 0 ? <span className="chip chip-red num">{plural(r.delay, 'day')}</span> : <span className="muted">—</span>}</td>
                    <td>{r.pending && (pend.byId.get(r.id) ? <span className="muted" style={{ fontSize: '.85rem' }}>Waiting for owner</span> : <button className="btn sm" onClick={() => markDone(r)}><Check size={14} />Mark done</button>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty title={tab === 'overdue' ? 'Nothing overdue.' : 'No notes yet.'}>Click "+ Add note" to log a call, notice, inspection, or new company inquiry.</Empty>}
        </div>
        <Pager p={pg} />
      </div>
      {adding && <AddNote onClose={() => setAdding(false)} onSaved={(res) => { setAdding(false); saved(res, 'Note saved.'); load(); pend.reload(); }} />}
    </>
  );
}

function AddNote({ onClose, onSaved }) {
  const { today, notify, isAdmin } = useApp();
  const [mode, setMode] = useState('existing'); // 'existing' | 'new'
  const [d, setD] = useState({ date: today, type: 'MISC_CALL', status: 'PENDING', companyId: null, companyName: '', contactNumber: '', details: '', due: '' });
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v }));
  const inp = (k) => (e) => set(k)(e.target.value);

  const switchMode = (m) => {
    setMode(m);
    setD((x) => ({
      ...x,
      companyId: m === 'existing' ? x.companyId : null,
      companyName: m === 'new' ? x.companyName : '',
      type: m === 'new' ? 'NEW_INQUIRY' : (x.type === 'NEW_INQUIRY' ? 'MISC_CALL' : x.type),
    }));
  };

  const save = async () => {
    if (mode === 'existing' && !d.companyId) return notify('Choose a company first (or switch to New company / inquiry).', true);
    if (mode === 'new' && !d.companyName.trim()) return notify('Enter the new company or caller name.', true);
    if (!d.details.trim()) return notify('Enter note details.', true);
    try {
      const payload = {
        ...d,
        companyId: mode === 'existing' ? d.companyId : null,
        companyName: mode === 'new' ? d.companyName.trim() : null,
        contactNumber: mode === 'new' ? (d.contactNumber.trim() || null) : null,
        due: d.due || null,
      };
      const res = await api.post('/notes', payload);
      onSaved(res);
    } catch (e) { notify(e.message, true); }
  };

  return (
    <Modal title="Add note / reminder" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>{isAdmin ? 'Save note' : 'Send for approval'}</button></>}>
      <div className="seg" style={{ marginBottom: 14 }} role="tablist" aria-label="Company type">
        <button type="button" className={mode === 'existing' ? 'on in' : ''} onClick={() => switchMode('existing')}>Existing company</button>
        <button type="button" className={mode === 'new' ? 'on out' : ''} onClick={() => switchMode('new')}>New company / inquiry</button>
      </div>
      <div className="form">
        <Field label="Date"><input type="date" className="input" value={d.date} onChange={inp('date')} /></Field>
        <Field label="Category"><LookupSelect lk="note_type" value={d.type} onChange={set('type')} allowEmpty={false} /></Field>
        {mode === 'existing' ? (
          <Field label="Company" full><CompanyPicker value={d.companyId} onChange={set('companyId')} /></Field>
        ) : (
          <>
            <Field label="New company / caller name"><input className="input" value={d.companyName} onChange={inp('companyName')} placeholder="e.g. Patel Engineering Inquiry" /></Field>
            <Field label="Phone / contact number"><input className="input" value={d.contactNumber} onChange={inp('contactNumber')} placeholder="Optional" /></Field>
          </>
        )}
        <Field label="Reminder date (optional)"><input type="date" className="input" value={d.due} onChange={inp('due')} /></Field>
        <Field label="Status"><LookupSelect lk="note_status" value={d.status} onChange={set('status')} allowEmpty={false} /></Field>
        <Field label="Note / details" full hint={d.type === 'REGISTRATION_LICENSE' ? 'Track new PF/ESIC registrations, Factory License, Plan Approval, or Stability Certificate in process.' : undefined}>
          <textarea className="input" rows={3} value={d.details} onChange={inp('details')}
            placeholder={d.type === 'REGISTRATION_LICENSE' ? 'e.g. Plan Approval in process, Stability Certificate pending, New PF registration applied…' : 'Call details, notice, inspection, or inquiry summary…'} />
        </Field>
      </div>
    </Modal>
  );
}

