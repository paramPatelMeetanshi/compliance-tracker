import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../api.js';
import { useApp, DAYS } from '../ctx.js';
import { Tabs } from '../components/ui.jsx';

const COLORS = [['green', 'Green'], ['amber', 'Amber'], ['red', 'Red'], ['blue', 'Blue'], ['gray', 'Grey']];
const FLAGS = [['', 'None'], ['active', 'Counts as active'], ['pending', 'Counts as pending'], ['done', 'Counts as done'], ['closed', 'Counts as closed'], ['na', 'Not applicable']];

export default function Masters() {
  const [tab, setTab] = useState('lists');
  return (<>
    <Tabs value={tab} onChange={setTab} tabs={[{ key: 'lists', label: 'Dropdown lists' }, { key: 'labels', label: 'Field labels & descriptions' }, { key: 'schedule', label: 'Weekly schedule' }]} />
    {tab === 'lists' ? <Lists /> : tab === 'labels' ? <Labels /> : <Schedule />}
  </>);
}

function Lists() {
  const { meta, reloadMeta, notify } = useApp(); const keys = Object.keys(meta.lookups); const [k, setK] = useState('compliance_work'); const [nv, setNv] = useState('');
  const l = meta.lookups[k];
  const patch = async (o, body) => { try { await api.patch(`/lookups/${k}/${o.code}`, body); await reloadMeta(); } catch (e) { notify(e.message, true); } };
  const add = async () => { if (!nv.trim()) return; try { await api.post(`/lookups/${k}`, { label: nv }); setNv(''); await reloadMeta(); notify('Added.'); } catch (e) { notify(e.message, true); } };
  const timed = ['compliance_work', 'claim_work', 'signature_status', 'document_status'].includes(k);
  return (
    <div className="masters">
      <div className="panel mlist">{keys.map((x) => <button key={x} className={x === k ? 'on' : ''} onClick={() => setK(x)}>{meta.lookups[x].name}</button>)}</div>
      <div>
        <div className="note" style={{ marginBottom: 12 }}>Every dropdown and filter in the app reads from these lists. Add a value here and it appears everywhere. Turn a value off to hide it from new entries; old records keep it.</div>
        <div className="panel"><div className="tablewrap"><table className="t"><thead><tr><th>Name shown</th><th>Colour</th><th>Counts as</th>{timed && <th>Time limit (days)</th>}<th>In use</th></tr></thead><tbody>
          {l.options.map((o) => <tr key={k + o.code} style={{ opacity: o.active ? 1 : .5 }}>
            <td><input className="cell" defaultValue={o.label} onBlur={(e) => e.target.value !== o.label && patch(o, { label: e.target.value })} aria-label="Name" /></td>
            <td><select className="cell" value={o.color} onChange={(e) => patch(o, { color: e.target.value })}>{COLORS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select> <span className={`chip chip-${o.color}`}>{o.label}</span></td>
            <td><select className="cell" value={o.flag || ''} onChange={(e) => patch(o, { flag: e.target.value || null })}>{FLAGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></td>
            {timed && <td><input type="number" className="cell num" style={{ width: 80 }} defaultValue={o.days ?? ''} onBlur={(e) => patch(o, { days: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Days" /></td>}
            <td><label className="row" style={{ gap: 6 }}><input type="checkbox" checked={o.active} onChange={(e) => patch(o, { active: e.target.checked })} />{o.active ? 'On' : 'Off'}</label></td></tr>)}
        </tbody></table></div>
          <div className="toolbar"><input className="input" style={{ maxWidth: 320 }} placeholder="New value, for example Hold" value={nv} onChange={(e) => setNv(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><button className="btn pri" onClick={add}><Plus size={16} />Add value</button></div></div>
      </div>
    </div>
  );
}

function Labels() {
  const { meta, reloadMeta, notify } = useApp();
  const save = async (f, body) => { try { await api.patch(`/fieldhelp/${f.entity}/${f.field}`, body); await reloadMeta(); notify('Saved.'); } catch (e) { notify(e.message, true); } };
  return (<>
    <div className="note" style={{ marginBottom: 12 }}>Some Excel column names are short or unclear (LOCK NO LOCK, C FEE, LET, HP…). We keep the original name and add a plain description. It shows as an ⓘ hint next to the field.</div>
    <div className="panel tablewrap"><table className="t"><thead><tr><th>Field</th><th>Name shown</th><th>Description shown on the ⓘ hint</th></tr></thead><tbody>
      {meta.fieldHelp.map((f) => <tr key={f.field}><td className="muted">{f.field}</td><td><input className="cell" defaultValue={f.label} onBlur={(e) => e.target.value !== f.label && save(f, { label: e.target.value })} /></td>
        <td><input className="cell" style={{ minWidth: 380 }} defaultValue={f.description} placeholder="Add a description…" onBlur={(e) => e.target.value !== f.description && save(f, { description: e.target.value })} /></td></tr>)}
    </tbody></table></div></>);
}

function Schedule() {
  const { meta, reloadMeta, notify, uname } = useApp(); const staff = meta.staff.filter((u) => u.role === 'employee'); const [g, setG] = useState(staff[0]?.id); const [rows, setRows] = useState([]);
  useEffect(() => { api.get('/dashboard').then((d) => setRows(d.rows)); }, []);
  const on = (m, wd) => meta.schedule.some((s) => s.user === g && s.metric === m && s.weekday === wd);
  const toggle = async (m, wd) => { try { await api.post('/schedule/toggle', { user: g, metric: m, weekday: wd }); await reloadMeta(); } catch (e) { notify(e.message, true); } };
  const sections = [...new Set(rows.map((r) => r.section))];
  return (<>
    <div className="row" style={{ marginBottom: 12 }}><select className="select" style={{ width: 180 }} value={g} onChange={(e) => setG(Number(e.target.value))} aria-label="Staff member">{staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <span className="muted">Tick the days {uname(g)} should do each kind of work. This drives the highlighted cells on the Dashboard and the Today page.</span></div>
    <div className="panel tablewrap" style={{ maxHeight: '66vh' }}><table className="t weekgrid"><thead><tr><th>Work</th>{DAYS.map((d) => <th key={d} style={{ textAlign: 'center' }}>{d}</th>)}</tr></thead><tbody>
      {sections.map((s) => [<tr key={s}><td colSpan={8} style={{ background: '#f1f3f5', color: 'var(--ink)', fontWeight: 600 }}>{s}</td></tr>,
        ...rows.filter((r) => r.section === s).map((r) => <tr key={r.key}><td>{r.label}</td>{DAYS.map((_, i) => <td key={i} className="c"><input type="checkbox" checked={on(r.key, i + 1)} onChange={() => toggle(r.key, i + 1)} aria-label={`${r.label} ${DAYS[i]}`} /></td>)}</tr>)])}
    </tbody></table></div></>);
}
