import { useEffect, useState } from 'react';
import { Plus, ShieldCheck, User, MoveRight, UserCheck } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../ctx.js';
import { Modal } from '../components/ui.jsx';

export default function Users() {
  const { meta, notify, companies, reloadCompanies, reloadMeta, go } = useApp(); const [users, setUsers] = useState([]); const [name, setName] = useState(''); const [move, setMove] = useState(null);
  const load = () => api.get('/admin/users').then(setUsers); useEffect(() => { load(); }, []);
  const patch = async (u, b) => { try { await api.patch(`/admin/users/${u.id}`, b); notify('Saved.'); load(); reloadMeta(); } catch (e) { notify(e.message, true); } };
  const count = (u) => (u === 'none' ? companies.filter((c) => !c.assignedTo).length : u.role === 'admin' ? companies.length : companies.filter((c) => c.assignedTo === u.id).length);
  const staff = users.filter((u) => u.role === 'employee' && u.active);
  return (<>
    <div className="note" style={{ marginBottom: 14 }}>Each company is assigned to one person. An employee sees only the companies assigned to them, and every change they make goes to you for approval. To give companies to someone, press <b>Assign companies</b> next to their name, or open Companies and use <b>Assign to staff</b>. You can also set “Assigned to” inside one company.</div>
    <div className="panel tablewrap"><table className="t"><thead><tr><th>Person</th><th>Role</th><th>Companies assigned</th><th>Active</th><th /></tr></thead><tbody>
      {users.map((u) => <tr key={u.id}><td><b>{u.name}</b></td>
        <td>{u.role === 'admin' ? <span className="chip chip-blue"><ShieldCheck size={12} /> Owner</span> : <span className="chip chip-gray"><User size={12} /> Employee</span>}</td>
        <td className="num">{u.role === 'admin' ? <span className="muted">All {count(u)}</span> : <a style={{ cursor: 'pointer' }} className="chip chip-green" onClick={() => go('companies', { assignee: String(u.id) })}>{count(u)}</a>}</td>
        <td><input type="checkbox" checked={u.active} disabled={u.role === 'admin'} onChange={(e) => patch(u, { active: e.target.checked })} aria-label={`${u.name} active`} /></td>
        <td>{u.role === 'employee' && <div className="row" style={{ gap: 6 }}><button className="btn sm pri" onClick={() => go('companies', { assignee: '__none', assignTo: String(u.id) })}><UserCheck size={14} />Assign companies</button>{count(u) > 0 && <button className="btn sm" onClick={() => setMove({ from: u.id, to: '' })}><MoveRight size={14} />Move all</button>}</div>}</td></tr>)}
      <tr><td><i className="muted">Unassigned</i></td><td /><td className="num">{count('none') ? <a style={{ cursor: 'pointer' }} className="chip chip-amber" onClick={() => go('companies', { assignee: '__none' })}>{count('none')}</a> : '0'}</td><td /><td>{count('none') > 0 && <button className="btn sm" onClick={() => setMove({ from: 'none', to: '' })}><MoveRight size={14} />Assign all…</button>}</td></tr>
    </tbody></table>
      <div className="toolbar"><input className="input" style={{ maxWidth: 300 }} placeholder="New employee name" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn pri" onClick={async () => { if (!name.trim()) return; try { await api.post('/admin/users', { name }); setName(''); load(); reloadMeta(); notify('Employee added.'); } catch (e) { notify(e.message, true); } }}><Plus size={16} />Add employee</button></div></div>
    {move && <Modal title="Move companies" onClose={() => setMove(null)} footer={<><button className="btn" onClick={() => setMove(null)}>Cancel</button><button className="btn pri" disabled={!move.to} onClick={async () => { try { const r = await api.post('/admin/reassign', move); await reloadCompanies(); notify(`${r.moved} companies moved.`); setMove(null); load(); } catch (e) { notify(e.message, true); } }}>Move all</button></>}>
      <p style={{ marginTop: 0 }}>Move every company of <b>{move.from === 'none' ? 'Unassigned' : users.find((u) => u.id === move.from)?.name}</b> to:</p>
      <select className="select" value={move.to} onChange={(e) => setMove({ ...move, to: e.target.value })} aria-label="New owner of these companies"><option value="">— Choose a person —</option>{staff.filter((u) => u.id !== move.from).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <p className="muted">Use this when someone leaves or the work is split differently.</p>
    </Modal>}
  </>);
}
