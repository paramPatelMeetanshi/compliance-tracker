import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp, fmt, downloadCsv, plural } from '../ctx.js';
import { Tabs, Modal, Field, LookupSelect, Pager, usePaged, Empty } from '../components/ui.jsx';
import usePending from '../hooks/usePending.js';
import { changeText } from '../fieldmeta.js';
import { Download, Phone } from 'lucide-react';

const TABS = [['all', 'All'], ['expired', 'Expired'], ['this_month', 'Expiring this month'], ['next_30', 'Next 30 days'], ['next_90', 'Next 90 days'], ['both_inactive', 'eSign & DSC not active'], ['rejected', 'Rejected']];

export default function Dsc({ params }) {
  const app = useApp(); const { byId, chip, lab, saved, reloadCompanies, today, uname, isAdmin } = app; const pend = usePending('company');
  const [ids, setIds] = useState(null); const [tab, setTab] = useState(params.tab || 'this_month'); const [edit, setEdit] = useState(null);
  const load = () => api.get('/dsc').then(setIds);
  useEffect(() => { load(); }, []);
  const rows = useMemo(() => (ids ? ids[tab].map((i) => byId.get(i)).filter(Boolean).sort((a, b) => (a.dscValidOn || '9') < (b.dscValidOn || '9') ? -1 : 1) : []), [ids, tab, byId]);
  const pg = usePaged(rows);
  if (!ids) return <div className="muted">Loading…</div>;
  const left = (d) => { if (!d) return null; const n = Math.round((new Date(d) - new Date(today)) / 864e5); return <span className={`chip num chip-${n <= 0 ? 'red' : n <= 30 ? 'amber' : 'green'}`}>{n <= 0 ? `${plural(-n, 'day')} ago` : plural(n, 'day')}</span>; };
  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={TABS.map(([key, label]) => ({ key, label, n: ids[key].length }))} />
      <div className="panel">
        <div className="toolbar"><div className="grow muted">Sorted by earliest DSC expiry first. Companies without a date come last.</div>
          <button className="btn" onClick={() => downloadCsv(`dsc-${tab}.csv`, [['File no', 'Company', 'Assigned to', 'eSign', 'DSC', 'DSC valid', 'Authority', 'Follow up', 'Remarks'], ...rows.map((c) => [c.fileNo, c.name, uname(c.assignedTo), lab('signature_status', c.esign), lab('signature_status', c.dsc), c.dscValidOn, c.authorityName, c.followUpOn, c.followUpNote])])}><Download size={16} />Export Excel</button></div>
        <div className="tablewrap">{rows.length ? <table className="t"><thead><tr><th>#</th><th>Assigned to</th><th>Company</th><th>eSign</th><th>DSC</th><th>DSC valid</th><th>Authority</th><th>Follow up</th><th /></tr></thead><tbody>
          {pg.slice.map((c, i) => <tr key={c.id}><td className="num muted">{pg.page * pg.size + i + 1}</td><td>{c.assignedTo ? uname(c.assignedTo) : '—'}</td><td><b>{c.name}</b></td><td>{chip('signature_status', c.esign)}</td><td>{chip('signature_status', c.dsc)}</td>
            <td className="num">{c.dscValidOn ? <>{fmt(c.dscValidOn)} {left(c.dscValidOn)}</> : '—'}</td><td>{c.authorityName || '—'}</td>
            <td>{c.followUpOn ? <><b className="num">{fmt(c.followUpOn)}</b><div className="muted" style={{ fontSize: '.85rem' }}>{c.followUpNote}</div></> : <span className="muted">—</span>}{pend.byId.get(c.id) && <div className="pendnote"><span className="chip chip-amber">Sent for approval</span><small>{changeText(app, 'company', pend.byId.get(c.id).changes)}{isAdmin ? ` · by ${uname(pend.byId.get(c.id).createdBy)}` : ''}</small></div>}</td>
            <td><button className="btn sm" onClick={() => setEdit(c)}><Phone size={14} />Follow up</button></td></tr>)}
        </tbody></table> : <Empty title="Nothing here.">No companies in this list. Good news.</Empty>}</div>
        <Pager p={pg} />
      </div>
      {edit && <FollowUp c={edit} onClose={() => setEdit(null)} onSaved={async (res) => { setEdit(null); saved(res, 'Follow-up saved.'); await Promise.all([load(), reloadCompanies(), pend.reload()]); }} />}
    </>
  );
}
function FollowUp({ c, onClose, onSaved }) {
  const { notify } = useApp(); const [f, setF] = useState({ followUpOn: c.followUpOn || '', followUpNote: c.followUpNote || '', esign: c.esign, dsc: c.dsc, dscValidOn: c.dscValidOn || '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v })); const inp = (k) => (e) => set(k)(e.target.value);
  const save = async () => { try { const res = await api.patch(`/companies/${c.id}`, { ...f, followUpOn: f.followUpOn || null, dscValidOn: f.dscValidOn || null }); onSaved(res); } catch (e) { notify(e.message, true); } };
  return (
    <Modal title={c.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save follow-up</button></>}>
      <div className="form">
        <Field label="Follow up on"><input type="date" className="input" value={f.followUpOn} onChange={inp('followUpOn')} /></Field>
        <Field label="DSC valid until" hint="Change this after the DSC is renewed."><input type="date" className="input" value={f.dscValidOn} onChange={inp('dscValidOn')} /></Field>
        <Field label="eSign status"><LookupSelect lk="signature_status" value={f.esign} onChange={set('esign')} /></Field>
        <Field label="DSC status"><LookupSelect lk="signature_status" value={f.dsc} onChange={set('dsc')} /></Field>
        <Field label="Remarks" full><textarea className="input" rows={3} value={f.followUpNote} onChange={inp('followUpNote')} placeholder="Example: Called, token will come on 28th." /></Field>
      </div>
    </Modal>
  );
}
