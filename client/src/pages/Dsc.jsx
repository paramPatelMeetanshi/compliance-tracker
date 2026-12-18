import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp, fmt, downloadCsv, plural } from '../ctx.js';
import { Tabs, Modal, Field, LookupSelect, Pager, usePaged, Empty } from '../components/ui.jsx';
import usePending from '../hooks/usePending.js';
import { changeText } from '../fieldmeta.js';
import { Download, Phone, Search } from 'lucide-react';

const TABS = [
  ['all', 'All'],
  ['expired', 'Expired'],
  ['this_month', 'Expiring this month'],
  ['next_30', 'Next 30 days'],
  ['next_90', 'Next 90 days'],
  ['both_inactive', 'eSign & DSC not active'],
  ['rejected', 'Rejected'],
];

export default function Dsc({ params = {} }) {
  const app = useApp();
  const { byId, chip, lab, opt, saved, reloadCompanies, today, uname, isAdmin } = app;
  const pend = usePending('company');
  const [ids, setIds] = useState(null);
  const [tab, setTab] = useState(params.tab || 'this_month');
  const [q, setQ] = useState('');
  const [docFilter, setDocFilter] = useState(''); // '' | 'form5' | 'specimenCard' | 'documents'
  const [edit, setEdit] = useState(null);

  const load = () => api.get('/dsc').then(setIds);
  useEffect(() => { load(); }, []);

  const isDocPending = (c, field) => opt('document_status', c[field])?.flag === 'pending' && opt('company_status', c.status)?.flag !== 'closed';

  const allCompanies = useMemo(() => (ids ? ids.all.map((i) => byId.get(i)).filter(Boolean) : []), [ids, byId]);

  const docCounts = useMemo(() => ({
    form5: allCompanies.filter((c) => isDocPending(c, 'form5')).length,
    specimenCard: allCompanies.filter((c) => isDocPending(c, 'specimenCard')).length,
    documents: allCompanies.filter((c) => isDocPending(c, 'documents')).length,
  }), [allCompanies]);

  const rows = useMemo(() => {
    if (!ids) return [];
    const s = q.trim().toLowerCase();
    const sourceIds = docFilter ? ids.all : (ids[tab] || []);
    return sourceIds
      .map((i) => byId.get(i))
      .filter(Boolean)
      .filter((c) => !docFilter || isDocPending(c, docFilter))
      .filter((c) => !s || [c.name, c.fileNo, c.authorityName, c.assignedTo ? uname(c.assignedTo) : ''].some((x) => String(x || '').toLowerCase().includes(s)))
      .sort((a, b) => ((a.dscValidOn || '9') < (b.dscValidOn || '9') ? -1 : 1));
  }, [ids, tab, byId, q, docFilter]);

  const pg = usePaged(rows);
  if (!ids) return <div className="muted">Loading…</div>;

  const left = (d) => {
    if (!d) return null;
    const n = Math.round((new Date(d) - new Date(today)) / 864e5);
    return <span className={`chip num chip-${n <= 0 ? 'red' : n <= 30 ? 'amber' : 'green'}`}>{n <= 0 ? `${plural(-n, 'day')} ago` : plural(n, 'day')}</span>;
  };

  const pickTab = (t) => { setDocFilter(''); setTab(t); };
  const pickDoc = (f) => setDocFilter(docFilter === f ? '' : f);

  return (
    <>
      {/* Summary cards: only the 3 document items not already in the tabs below */}
      <div className="kpi-grid-3" style={{ marginBottom: 14 }} aria-label="DSC and eSign document summary">
        <button className={`mcard ${docFilter === 'form5' ? 'on' : ''}`} onClick={() => pickDoc('form5')}>
          <b className="num">{docCounts.form5}</b><span>Form 5 pending</span>
        </button>
        <button className={`mcard ${docFilter === 'specimenCard' ? 'on' : ''}`} onClick={() => pickDoc('specimenCard')}>
          <b className="num">{docCounts.specimenCard}</b><span>Specimen card pending</span>
        </button>
        <button className={`mcard ${docFilter === 'documents' ? 'on' : ''}`} onClick={() => pickDoc('documents')}>
          <b className="num">{docCounts.documents}</b><span>Documents pending</span>
        </button>
      </div>

      <Tabs value={docFilter ? '' : tab} onChange={pickTab} tabs={TABS.map(([key, label]) => ({ key, label, n: ids[key].length }))} />

      <div className="panel">
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input className="input" placeholder="Search company, file no., authority, or staff" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search DSC and eSign" />
          </div>
          {docFilter && (
            <button className="btn ghost" onClick={() => setDocFilter('')}>Clear card filter</button>
          )}
          <button className="btn" onClick={() => downloadCsv(`dsc-${docFilter || tab}.csv`, [
            ['File no', 'Company', 'Assigned to', 'eSign', 'DSC', 'DSC valid', 'Authority', 'Form 5', 'Specimen Card', 'Documents', 'Follow up', 'Remarks'],
            ...rows.map((c) => [c.fileNo, c.name, uname(c.assignedTo), lab('signature_status', c.esign), lab('signature_status', c.dsc), c.dscValidOn, c.authorityName, lab('document_status', c.form5), lab('document_status', c.specimenCard), lab('document_status', c.documents), c.followUpOn, c.followUpNote]),
          ])}><Download size={16} />Export Excel</button>
        </div>

        <div className="tablewrap">
          {rows.length ? (
            <table className="t">
              <thead>
                <tr><th>#</th><th>Assigned to</th><th>Company</th><th>eSign</th><th>DSC</th><th>DSC valid</th><th>Authority</th><th>Form 5</th><th>Specimen card</th><th>Documents</th><th>Follow up</th><th /></tr>
              </thead>
              <tbody>
                {pg.slice.map((c, i) => (
                  <tr key={c.id}>
                    <td className="num muted">{pg.page * pg.size + i + 1}</td>
                    <td>{c.assignedTo ? uname(c.assignedTo) : '—'}</td>
                    <td><b>{c.name}</b><div className="muted" style={{ fontSize: '.78rem' }}>File #{c.fileNo}</div></td>
                    <td>{chip('signature_status', c.esign)}</td>
                    <td>{chip('signature_status', c.dsc)}</td>
                    <td className="num">{c.dscValidOn ? <>{fmt(c.dscValidOn)} {left(c.dscValidOn)}</> : '—'}</td>
                    <td>{c.authorityName || '—'}</td>
                    <td>{chip('document_status', c.form5)}</td>
                    <td>{chip('document_status', c.specimenCard)}</td>
                    <td>{chip('document_status', c.documents)}</td>
                    <td>
                      {c.followUpOn ? <><b className="num">{fmt(c.followUpOn)}</b><div className="muted" style={{ fontSize: '.85rem' }}>{c.followUpNote}</div></> : <span className="muted">—</span>}
                      {pend.byId.get(c.id) && <div className="pendnote"><span className="chip chip-amber">Sent for approval</span><small>{changeText(app, 'company', pend.byId.get(c.id).changes)}{isAdmin ? ` · by ${uname(pend.byId.get(c.id).createdBy)}` : ''}</small></div>}
                    </td>
                    <td><button className="btn sm" onClick={() => setEdit(c)}><Phone size={14} />Follow up</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty title="Nothing here.">No companies match this filter.</Empty>}
        </div>
        <Pager p={pg} />
      </div>
      {edit && <FollowUp c={edit} onClose={() => setEdit(null)} onSaved={async (res) => { setEdit(null); saved(res, 'Follow-up saved.'); await Promise.all([load(), reloadCompanies(), pend.reload()]); }} />}
    </>
  );
}

function FollowUp({ c, onClose, onSaved }) {
  const { notify } = useApp();
  const [f, setF] = useState({
    followUpOn: c.followUpOn || '',
    followUpNote: c.followUpNote || '',
    esign: c.esign,
    dsc: c.dsc,
    dscValidOn: c.dscValidOn || '',
    form5: c.form5,
    specimenCard: c.specimenCard,
    documents: c.documents,
  });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const inp = (k) => (e) => set(k)(e.target.value);
  const save = async () => {
    try {
      const res = await api.patch(`/companies/${c.id}`, { ...f, followUpOn: f.followUpOn || null, dscValidOn: f.dscValidOn || null });
      onSaved(res);
    } catch (e) { notify(e.message, true); }
  };
  return (
    <Modal title={c.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save follow-up</button></>}>
      <div className="form">
        <Field label="Follow up on"><input type="date" className="input" value={f.followUpOn} onChange={inp('followUpOn')} /></Field>
        <Field label="DSC valid until" hint="Change this after the DSC is renewed."><input type="date" className="input" value={f.dscValidOn} onChange={inp('dscValidOn')} /></Field>
        <Field label="eSign status"><LookupSelect lk="signature_status" value={f.esign} onChange={set('esign')} /></Field>
        <Field label="DSC status"><LookupSelect lk="signature_status" value={f.dsc} onChange={set('dsc')} /></Field>
        <Field label="Form 5 status"><LookupSelect lk="document_status" value={f.form5} onlyCodes={['DONE', 'PENDING', 'ERROR', 'DSC']} onChange={set('form5')} /></Field>
        <Field label="Specimen Signature Card"><LookupSelect lk="document_status" value={f.specimenCard} onlyCodes={['DONE', 'PENDING']} onChange={set('specimenCard')} /></Field>
        <Field label="Documents"><LookupSelect lk="document_status" value={f.documents} onlyCodes={['DONE', 'PENDING']} onChange={set('documents')} /></Field>
        <Field label="Remarks" full><textarea className="input" rows={3} value={f.followUpNote} onChange={inp('followUpNote')} placeholder="Example: Called, token will come on 28th." /></Field>
      </div>
    </Modal>
  );
}
