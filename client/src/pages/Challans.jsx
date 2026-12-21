import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Download, Plus } from 'lucide-react';
import { api } from '../api.js';
import { useApp, fmtMonth, downloadCsv, plural } from '../ctx.js';
import { Pager, usePaged, Empty, CompanyPicker, FilterToggle, Modal, Field } from '../components/ui.jsx';

// One status dropdown. `pending` = an employee's change that is waiting for the owner.
function Cell({ value, pending, onChange, label }) {
  const { opt, meta } = useApp();
  const col = opt('challan_status', value)?.color || 'gray';
  return (
    <select className={`select chip-${value ? col : 'gray'} ${pending ? 'pendcell' : ''}`} style={{ minWidth: 112, fontWeight: 500 }} value={value || ''} onChange={(e) => onChange(e.target.value)} aria-label={label} title={pending ? 'Waiting for owner approval' : undefined}>
      <option value="">—</option>{meta.lookups.challan_status.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
    </select>
  );
}

function BenefitsCell({ cellKey, value, pending, onSave, label }) {
  return (
    <input
      key={`${cellKey}|${value || ''}`}
      className={`cell ${pending ? 'pendcell' : ''}`}
      style={{ minWidth: 145 }}
      defaultValue={value || ''}
      placeholder="—"
      aria-label={label}
      title={pending ? 'Waiting for owner approval' : undefined}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v !== (value || '')) onSave(v);
      }}
    />
  );
}

// the financial year (April to March) that a given date falls in
const fyStart = (iso) => (+iso.slice(5, 7) >= 4 ? +iso.slice(0, 4) : +iso.slice(0, 4) - 1);
const isDueInMonth = (item, ym) => {
  if (!item.dueMonths || !item.dueMonths.length) return true;
  return item.dueMonths.includes(+ym.slice(5, 7));
};

const TRACK_ITEMS = [
  { code: 'PF_CHALLAN', label: 'PF Return' },
  { code: 'ESIC_CHALLAN', label: 'ESIC Return' },
  { code: 'PF_RECEIPT', label: 'PF Receipt' },
  { code: 'ESIC_RECEIPT', label: 'ESIC Receipt' },
];

export default function Challans({ params = {} }) {
  const { today, meta, isAdmin, saved, notify } = useApp();
  const [view, setView] = useState('month'); // 'month' | 'company' | 'pending'
  const [pend, setPend] = useState({}); // my requests waiting for approval: `${companyId}|${month}|${item}` -> status
  const items = meta.lookups.challan_item.options.filter((o) => o.active);
  const loadPend = () => { if (!isAdmin) api.get('/requests?status=pending&entity=challan').then((r) => setPend(Object.fromEntries(r.map((x) => [`${x.data.companyId}|${x.data.month}|${x.data.item}`, x.data.item === 'GOVT_BENEFITS' ? (x.data.text || '') : (x.data.status || '')])))); };
  useEffect(loadPend, []);
  const set = async (companyId, month, item, status, apply) => {
    try {
      const res = await api.put('/challans', { companyId, month, item, status: status || null });
      if (res?.pending) setPend((p) => ({ ...p, [`${companyId}|${month}|${item}`]: status || '' })); else apply(status || undefined);
      saved(res, 'Saved.');
    } catch (e) { notify(e.message, true); }
  };
  const setBenefits = async (companyId, month, text, apply) => {
    try {
      const res = await api.put('/challans', { companyId, month, item: 'GOVT_BENEFITS', text });
      if (res?.pending) setPend((p) => ({ ...p, [`${companyId}|${month}|GOVT_BENEFITS`]: text || '' })); else apply(text || undefined);
      saved(res, 'Saved.');
    } catch (e) { notify(e.message, true); }
  };
  return (
    <>
      <div className="seg" style={{ marginBottom: 14 }} role="tablist" aria-label="Compliance view">
        <button className={view === 'month' ? 'on in' : ''} onClick={() => setView('month')}>All companies · month wise</button>
        <button className={view === 'company' ? 'on in' : ''} onClick={() => setView('company')}>One company · 12 months</button>
        <button className={view === 'pending' ? 'on in' : ''} onClick={() => setView('pending')}>Pending months</button>
      </div>
      {!isAdmin && <div className="note" style={{ marginBottom: 12 }}>Changes you make here go to the owner for approval. A cell with an amber outline is waiting for approval.</div>}
      {view === 'month'
        ? <ByMonth items={items} pend={pend} setPend={setPend} set={set} setBenefits={setBenefits} today={today} params={params} />
        : view === 'company'
          ? <ByCompany items={items} pend={pend} set={set} setBenefits={setBenefits} today={today} />
          : <PendingMonths today={today} />}
    </>
  );
}

const buildMonthsWindow = (today, extraMonths = []) => {
  const s = new Set(extraMonths.filter((m) => /^\d{4}-\d{2}$/.test(m)));
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  for (let off = -11; off <= 1; off++) {
    const d = new Date(Date.UTC(y, m - 1 + off, 1));
    s.add(d.toISOString().slice(0, 7));
  }
  return [...s].sort((a, b) => b.localeCompare(a));
};

function ByMonth({ items, pend, setPend, set, setBenefits, today, params = {} }) {
  const { companies, meta, opt, isAdmin, cname, notify, saved, reloadMeta } = useApp();
  const [month, setMonth] = useState(params.month || ''); // '' = All months
  const [cells, setCells] = useState(null);
  const [q, setQ] = useState('');
  const [who, setWho] = useState(params.assignee || '');
  const [onlyPending, setOnly] = useState(!!params.onlyPending);
  const [itemFilter, setItemFilter] = useState('');
  const [fopen, setFopen] = useState(false);
  const [marking, setMarking] = useState(false);
  const [addingType, setAddingType] = useState(false);
  const tableRef = useRef(null);

  useEffect(() => {
    api.get('/challans?all=1').then((r) => {
      const map = {};
      for (const x of r) {
        if (x.item === 'GOVT_BENEFITS') { if (x.text) map[`${x.companyId}|${x.month}|${x.item}`] = x.text; }
        else if (x.status) map[`${x.companyId}|${x.month}|${x.item}`] = x.status;
      }
      setCells(map);
    });
  }, []);

  const val = (cid, m, code) => (`${cid}|${m}|${code}` in pend ? pend[`${cid}|${m}|${code}`] : cells?.[`${cid}|${m}|${code}`]);
  const isMarkedPending = (c, m, i) => opt('challan_status', val(c.id, m, i.code))?.flag === 'pending';
  const open = (c, m, i) => { const f = opt('challan_status', val(c.id, m, i.code))?.flag; return f !== 'done' && f !== 'na'; };

  const activeCompanies = useMemo(() => companies.filter((c) => c.name && !['closed', 'na'].includes(opt('company_status', c.status)?.flag) && (!who || (who === '__none' ? !c.assignedTo : String(c.assignedTo) === who)) && (!q || c.name.toLowerCase().includes(q.toLowerCase()))), [companies, q, who]);

  const dataMonths = useMemo(() => {
    const s = new Set();
    if (cells) for (const k of Object.keys(cells)) s.add(k.split('|')[1]);
    for (const k of Object.keys(pend)) s.add(k.split('|')[1]);
    return [...s].sort((a, b) => b.localeCompare(a));
  }, [cells, pend]);

  const monthOptions = useMemo(() => buildMonthsWindow(today, dataMonths), [today, dataMonths]);

  // Month-wise rows: when "All months" is selected, show every (company, month) that has any saved/pending status.
  const baseRows = useMemo(() => {
    if (!cells) return [];
    if (month) return activeCompanies.map((c) => ({ c, month }));
    const out = [];
    for (const m of dataMonths) {
      for (const c of activeCompanies) {
        if (items.some((i) => val(c.id, m, i.code)) || val(c.id, m, 'GOVT_BENEFITS')) out.push({ c, month: m });
      }
    }
    return out;
  }, [cells, month, dataMonths, activeCompanies, pend, items]);

  const itemPendingCounts = useMemo(() => {
    const out = {};
    for (const i of items) out[i.code] = baseRows.filter((r) => isMarkedPending(r.c, r.month, i)).length;
    return out;
  }, [baseRows, items, cells, pend]);

  const totalPendingAny = useMemo(() => baseRows.filter((r) => items.some((i) => isMarkedPending(r.c, r.month, i))).length, [baseRows, items, cells, pend]);

  const rows = useMemo(() => baseRows.filter((r) => {
    if (itemFilter) return isMarkedPending(r.c, r.month, { code: itemFilter });
    if (onlyPending) return items.some((i) => open(r.c, r.month, i));
    return true;
  }), [baseRows, itemFilter, onlyPending, cells, pend, items]);

  const pg = usePaged(rows, 30);
  if (!cells) return <div className="muted">Loading…</div>;

  return (
    <>
      {/* Work-type-wise pending cards: core items + any periodic return that has pending > 0 */}
      <div className="mini-cards" aria-label="Compliance pending summary">
        <button className={`mcard ${!itemFilter ? 'on' : ''}`} onClick={() => setItemFilter('')}>
          <b className="num">{totalPendingAny}</b>
          <span>{month ? 'Companies pending' : 'Pending (month wise)'}</span>
        </button>
        {items.filter((i) => ['PF_CHALLAN', 'ESIC_CHALLAN', 'PT', 'PF_RECEIPT', 'ESIC_RECEIPT', 'ER_1'].includes(i.code) || (itemPendingCounts[i.code] || 0) > 0 || itemFilter === i.code).map((i) => (
          <button key={i.code} className={`mcard ${itemFilter === i.code ? 'on' : ''}`} onClick={() => setItemFilter(itemFilter === i.code ? '' : i.code)}>
            <b className="num">{itemPendingCounts[i.code] || 0}</b>
            <span>{i.label}</span>
          </button>
        ))}
      </div>

      <div className="panel">
        <div className="toolbar">
          <select className="select" style={{ width: 175 }} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Filter by month">
            <option value="">All months</option>
            {monthOptions.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
          </select>
          <div className="search"><Search size={17} /><input className="input" placeholder="Search company" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {isAdmin && (
            <select className="select" style={{ width: 170 }} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Filter by staff">
              <option value="">All staff</option>
              <option value="__none">Unassigned</option>
              {meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            </select>
          )}
          <FilterToggle open={fopen} onToggle={() => setFopen(!fopen)} count={(onlyPending ? 1 : 0) + (itemFilter ? 1 : 0)} onClear={() => { setOnly(false); setItemFilter(''); }} />
          {isAdmin && <button className="btn" onClick={() => setAddingType(true)}>+ New type</button>}
          <button className="btn pri" onClick={() => setMarking(true)}><Plus size={16} />Add compliance</button>
        </div>
        {fopen && (
          <div className="filters">
            <div><label className="label">Pending only</label><label className="row" style={{ gap: 8, minHeight: 40 }}><input type="checkbox" checked={onlyPending} onChange={(e) => setOnly(e.target.checked)} />Only rows with something open</label></div>
          </div>
        )}
        <div className="tablewrap" ref={tableRef} style={{ maxHeight: '66vh' }}>
          {rows.length ? (
            <table className="t">
              <thead>
                <tr>
                  <th className="sticky1" style={{ zIndex: 2 }}>Company</th>
                  <th>Month</th>
                  <th>GOVT Benefits</th>
                  {items.map((i) => {
                    const dueNow = month ? isDueInMonth(i, month) : false;
                    return (
                      <th key={i.code} style={dueNow && i.dueMonths?.length ? { background: 'var(--saffron-bg)', color: 'var(--saffron-ink)' } : undefined}>
                        <div style={{ whiteSpace: 'normal', minWidth: 112, maxWidth: 150 }}>{i.label}</div>
                        {i.dueNote && <div style={{ fontSize: '.7rem', fontWeight: 400, opacity: 0.85, whiteSpace: 'normal', maxWidth: 112 }}>{i.dueNote}</div>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {pg.slice.map((r) => (
                  <tr key={`${r.c.id}|${r.month}`}>
                    <td className="sticky1"><b>{r.c.name}</b></td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}><span className="chip chip-blue">{fmtMonth(r.month)}</span></td>
                    <td>
                      <BenefitsCell
                        cellKey={`${r.c.id}|${r.month}`}
                        value={val(r.c.id, r.month, 'GOVT_BENEFITS')}
                        pending={`${r.c.id}|${r.month}|GOVT_BENEFITS` in pend}
                        label={`${r.c.name} ${fmtMonth(r.month)} GOVT Benefits`}
                        onSave={(txt) => setBenefits(r.c.id, r.month, txt, (v) => setCells((x) => {
                          const next = { ...x };
                          if (v) next[`${r.c.id}|${r.month}|GOVT_BENEFITS`] = v;
                          else delete next[`${r.c.id}|${r.month}|GOVT_BENEFITS`];
                          return next;
                        }))}
                      />
                    </td>
                    {items.map((i) => {
                      const dueCell = !month && i.dueMonths?.length && isDueInMonth(i, r.month);
                      return (
                        <td key={i.code} style={dueCell ? { background: 'var(--saffron-bg)' } : undefined}>
                          <Cell value={val(r.c.id, r.month, i.code)} pending={`${r.c.id}|${r.month}|${i.code}` in pend} label={`${r.c.name} ${fmtMonth(r.month)} ${i.label}`}
                            onChange={(s) => set(r.c.id, r.month, i.code, s, (v) => setCells((x) => {
                              const next = { ...x };
                              if (v) next[`${r.c.id}|${r.month}|${i.code}`] = v;
                              else delete next[`${r.c.id}|${r.month}|${i.code}`];
                              return next;
                            }))} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty title="No compliance entries to show.">{month ? 'Change the filters or pick another month.' : 'Pick a specific month from the dropdown above or click + Add compliance to add entries.'}</Empty>}
        </div>
        <Pager p={pg} />
      </div>
      {marking && (
        <AddComplianceModal
          items={items}
          defaultMonth={month || today.slice(0, 7)}
          getBenefits={(cid, m) => val(cid, m, 'GOVT_BENEFITS') || ''}
          onClose={() => setMarking(false)}
          onSave={async ({ companyId, month: m, selectedItems, status, govtBenefits, benefitsChanged }) => {
            let pendingCount = 0;
            try {
              const updates = {};
              const pendUpdates = {};
              for (const item of selectedItems) {
                const res = await api.put('/challans', { companyId, month: m, item, status: status || null });
                if (res?.pending) {
                  pendingCount++;
                  pendUpdates[`${companyId}|${m}|${item}`] = status || '';
                } else {
                  updates[`${companyId}|${m}|${item}`] = status || undefined;
                }
              }
              if (benefitsChanged) {
                const res = await api.put('/challans', { companyId, month: m, item: 'GOVT_BENEFITS', text: govtBenefits });
                if (res?.pending) {
                  pendingCount++;
                  pendUpdates[`${companyId}|${m}|GOVT_BENEFITS`] = govtBenefits || '';
                } else {
                  updates[`${companyId}|${m}|GOVT_BENEFITS`] = govtBenefits || undefined;
                }
              }
              if (Object.keys(pendUpdates).length) setPend((p) => ({ ...p, ...pendUpdates }));
              if (Object.keys(updates).length) setCells((x) => {
                const next = { ...x };
                for (const [k, v] of Object.entries(updates)) {
                  if (v) next[k] = v; else delete next[k];
                }
                return next;
              });
              setMarking(false);
              const count = selectedItems.length + (benefitsChanged ? 1 : 0);
              const label = `${plural(count, 'update')} for ${cname(companyId)} (${fmtMonth(m)})`;
              if (pendingCount) saved({ pending: true }, `Sent ${label} for owner approval.`);
              else notify(`Saved ${label}.`);
            } catch (e) {
              notify(e.message, true);
            }
          }}
        />
      )}
      {addingType && (
        <AddComplianceTypeModal
          onClose={() => setAddingType(false)}
          onSave={async ({ label, dueNote, dueMonths }) => {
            try {
              await api.post('/lookups/challan_item', {
                label,
                ...(dueNote ? { dueNote } : {}),
                ...(dueMonths.length ? { dueMonths } : {}),
              });
              await reloadMeta();
              setAddingType(false);
              notify(`Added “${label}” compliance column.`);
              setTimeout(() => {
                if (tableRef.current) tableRef.current.scrollTo({ left: tableRef.current.scrollWidth, behavior: 'smooth' });
              }, 80);
            } catch (e) {
              notify(e.message, true);
            }
          }}
        />
      )}
    </>
  );
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function AddComplianceTypeModal({ onClose, onSave }) {
  const [label, setLabel] = useState('');
  const [dueNote, setDueNote] = useState('');
  const [dueMonths, setDueMonths] = useState([]);
  const [busy, setBusy] = useState(false);

  const toggleM = (m) => setDueMonths((p) => (p.includes(m) ? p.filter((x) => x !== m) : [...p, m].sort((a, b) => a - b)));
  const submit = async () => {
    const name = label.trim();
    if (!name) return;
    setBusy(true);
    try { await onSave({ label: name, dueNote: dueNote.trim(), dueMonths }); }
    finally { setBusy(false); }
  };

  return (
    <Modal
      title="Add compliance type"
      onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn pri" disabled={!label.trim() || busy} onClick={submit}>{busy ? 'Adding…' : 'Add type'}</button>
      </>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label="Compliance name" hint="This will appear as a new column in Compliance, Dashboard, and Reports.">
          <input className="input" autoFocus placeholder="For example: BOCW, LWF, Shop Renewal" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        </Field>
        <Field label="Frequency / due note (optional)" hint="Shown neatly under the column name.">
          <input className="input" placeholder="For example: Monthly, or Half-yearly · Jun & Dec" value={dueNote} onChange={(e) => setDueNote(e.target.value)} />
        </Field>
        <Field label="Due months (optional)" hint="Leave all unselected if due every month. Selected months highlight yellow in the table.">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
            {MONTHS_SHORT.map((nm, idx) => {
              const m = idx + 1;
              const on = dueMonths.includes(m);
              return (
                <button key={nm} type="button" className={`cpill ${on ? 'on' : ''}`} style={{ padding: '6px 0', textAlign: 'center' }} onClick={() => toggleM(m)}>
                  {nm}
                </button>
              );
            })}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

function AddComplianceModal({ items, defaultMonth, getBenefits, onClose, onSave }) {
  const { meta } = useApp();
  const statusOpts = meta.lookups.challan_status.options.filter((o) => o.active !== false);
  const defaultStatus = statusOpts.find((o) => o.flag === 'pending')?.code || statusOpts[0]?.code || '';
  const [m, setM] = useState(defaultMonth);
  const [companyId, setCompanyId] = useState(null);
  const [picked, setPicked] = useState([]);
  const [status, setStatus] = useState(defaultStatus);
  const initialBenefits = companyId && m ? getBenefits(companyId, m) : '';
  const [govtBenefits, setGovtBenefits] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setGovtBenefits(initialBenefits); }, [companyId, m, initialBenefits]);

  const benefitsChanged = govtBenefits.trim() !== initialBenefits;
  const canSave = !!companyId && !!m && (picked.length > 0 || benefitsChanged);
  const toggle = (code) => setPicked((p) => (p.includes(code) ? p.filter((x) => x !== code) : [...p, code]));
  const submit = async () => {
    if (!canSave) return;
    setBusy(true);
    try { await onSave({ companyId, month: m, selectedItems: picked, status, govtBenefits: govtBenefits.trim(), benefitsChanged }); }
    finally { setBusy(false); }
  };

  return (
    <Modal
      title="Add compliance"
      onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn pri" disabled={!canSave || busy} onClick={submit}>
          {busy ? 'Saving…' : picked.length > 1 ? `Save (${picked.length} items)` : 'Save'}
        </button>
      </>}
    >
      <div className="form" style={{ gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <Field label="Month">
          <input type="month" className="input" value={m} onChange={(e) => setM(e.target.value)} />
        </Field>
        <Field label="Status">
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            {statusOpts.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
          </select>
        </Field>
        <Field label="Company">
          <CompanyPicker value={companyId} onChange={setCompanyId} placeholder="Search company name or file no." />
        </Field>
        <Field label="GOVT Benefits">
          <input className="input" value={govtBenefits} onChange={(e) => setGovtBenefits(e.target.value)} placeholder="e.g. PMRPY, PMVBRY, ABRY…" />
        </Field>
      </div>
      <div style={{ marginTop: 14 }}>
        <div className="row" style={{ marginBottom: 8 }}>
          <label className="label" style={{ margin: 0 }}>Compliance items</label>
          <div className="grow" />
          <button type="button" className="btn sm ghost" onClick={() => setPicked(items.map((i) => i.code))}>Select all</button>
          <button type="button" className="btn sm ghost" onClick={() => setPicked([])}>Clear</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8 }}>
          {items.map((i) => {
            const on = picked.includes(i.code);
            return (
              <label key={i.code} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 10px', borderRadius: 10, border: `1px solid ${on ? 'var(--ink)' : 'var(--line)'}`, background: on ? 'var(--saffron-bg)' : '#fff', cursor: 'pointer' }}>
                <input type="checkbox" checked={on} onChange={() => toggle(i.code)} style={{ marginTop: 3 }} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '.9rem' }}>{i.label}</div>
                  {i.dueNote && <div className="muted" style={{ fontSize: '.74rem' }}>{i.dueNote}</div>}
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

function ByCompany({ items, pend, set, setBenefits, today }) {
  const { cname, byId } = useApp();
  const [cid, setCid] = useState(null); const [fy, setFy] = useState(fyStart(today)); const [cells, setCells] = useState({});
  useEffect(() => { if (cid) api.get(`/challans?companyId=${cid}`).then((r) => setCells(Object.fromEntries(r.map((x) => [`${x.month}|${x.item}`, x.item === 'GOVT_BENEFITS' ? x.text : x.status])))); else setCells({}); }, [cid]);
  const months = Array.from({ length: 12 }, (_, i) => { const m = ((i + 3) % 12) + 1; const y = m >= 4 ? fy : fy + 1; return `${y}-${String(m).padStart(2, '0')}`; });
  const val = (m, i) => (`${cid}|${m}|${i.code}` in pend ? pend[`${cid}|${m}|${i.code}`] : cells[`${m}|${i.code}`]);
  const benefitsVal = (m) => (`${cid}|${m}|GOVT_BENEFITS` in pend ? pend[`${cid}|${m}|GOVT_BENEFITS`] : cells[`${m}|GOVT_BENEFITS`]);
  const years = []; for (let y = fyStart(today) + 1; y >= fyStart(today) - 3; y--) years.push(y);
  return (
    <div className="panel">
      <div className="toolbar">
        <div style={{ minWidth: 300, flex: 1 }}><CompanyPicker value={cid} onChange={setCid} placeholder="Choose a company…" /></div>
        <select className="select" style={{ width: 240 }} value={fy} onChange={(e) => setFy(Number(e.target.value))} aria-label="Financial year">{years.map((y) => <option key={y} value={y}>Apr {y} – Mar {y + 1}</option>)}</select>
        {cid && <b>{cname(cid)}</b>}
      </div>
      {cid ? (
        <div className="tablewrap">
          <table className="t">
            <thead>
              <tr>
                <th>Month</th>
                <th>GOVT Benefits</th>
                {items.map((i) => (
                  <th key={i.code}>
                    <div style={{ whiteSpace: 'normal', minWidth: 112, maxWidth: 150 }}>{i.label}</div>
                    {i.dueNote && <div style={{ fontSize: '.7rem', fontWeight: 400, color: 'var(--muted)', whiteSpace: 'normal', maxWidth: 112 }}>{i.dueNote}</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m} style={m === today.slice(0, 7) ? { background: 'var(--saffron-bg)' } : undefined}>
                  <td><b>{fmtMonth(m)}</b></td>
                  <td>
                    <BenefitsCell
                      cellKey={`${cid}|${m}`}
                      value={benefitsVal(m)}
                      pending={`${cid}|${m}|GOVT_BENEFITS` in pend}
                      label={`${byId.get(cid)?.name} ${fmtMonth(m)} GOVT Benefits`}
                      onSave={(txt) => setBenefits(cid, m, txt, (v) => setCells((x) => {
                        const next = { ...x };
                        if (v) next[`${m}|GOVT_BENEFITS`] = v;
                        else delete next[`${m}|GOVT_BENEFITS`];
                        return next;
                      }))}
                    />
                  </td>
                  {items.map((i) => {
                    const dueNow = isDueInMonth(i, m);
                    return (
                      <td key={i.code} style={!dueNow && i.dueMonths?.length ? { opacity: 0.45 } : undefined}>
                        <Cell value={val(m, i)} pending={`${cid}|${m}|${i.code}` in pend} label={`${byId.get(cid)?.name} ${fmtMonth(m)} ${i.label}`}
                          onChange={(s) => set(cid, m, i.code, s, (v) => setCells((x) => ({ ...x, [`${m}|${i.code}`]: v })))} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty title="Pick a company.">You will see its monthly returns &amp; receipts for all 12 months of the financial year.</Empty>}
    </div>
  );
}

function PendingMonths() {
  const { byId, meta, isAdmin } = useApp();
  const [all, setAll] = useState(null);
  const [q, setQ] = useState('');
  const [who, setWho] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [item, setItem] = useState(''); // '' | PF_CHALLAN | ESIC_CHALLAN | PF_RECEIPT | ESIC_RECEIPT
  const [minMonths, setMinMonths] = useState(1);

  useEffect(() => { api.get('/challans?all=1').then(setAll); }, []);

  const availMonths = useMemo(() => {
    if (!all) return [];
    const s = new Set();
    for (const r of all) if (r.status === 'PENDING' && TRACK_ITEMS.some((t) => t.code === r.item)) s.add(r.month);
    return [...s].sort((a, b) => b.localeCompare(a));
  }, [all]);

  const summary = useMemo(() => {
    if (!all) return [];
    const byComp = new Map();
    for (const r of all) {
      if (r.status !== 'PENDING') continue;
      if (monthFilter && r.month !== monthFilter) continue;
      if (!TRACK_ITEMS.some((t) => t.code === r.item)) continue;
      if (!byComp.has(r.companyId)) byComp.set(r.companyId, { companyId: r.companyId, byItem: { PF_CHALLAN: [], ESIC_CHALLAN: [], PF_RECEIPT: [], ESIC_RECEIPT: [] } });
      byComp.get(r.companyId).byItem[r.item].push(r.month);
    }
    return [...byComp.values()].map((row) => {
      for (const k of Object.keys(row.byItem)) row.byItem[k].sort();
      const total = Object.values(row.byItem).reduce((s, arr) => s + arr.length, 0);
      return { ...row, total };
    }).sort((a, b) => b.total - a.total);
  }, [all, monthFilter]);

  const cardCounts = useMemo(() => {
    const out = {};
    for (const t of TRACK_ITEMS) out[t.code] = summary.filter((r) => r.byItem[t.code].length > 0).length;
    return out;
  }, [summary]);

  const shown = useMemo(() => summary.filter((r) => {
    const c = byId.get(r.companyId); if (!c) return false;
    if (who && (who === '__none' ? c.assignedTo : String(c.assignedTo) !== who)) return false;
    if (q && !(c.name || '').toLowerCase().includes(q.toLowerCase()) && String(c.fileNo) !== q.trim()) return false;
    if (item) return r.byItem[item].length >= minMonths;
    return TRACK_ITEMS.some((t) => r.byItem[t.code].length >= minMonths);
  }), [summary, byId, who, q, item, minMonths]);

  const pg = usePaged(shown, 30);
  if (!all) return <div className="muted">Loading…</div>;

  const renderCell = (months) => months.length ? (
    <div>
      <span className={`chip num ${months.length >= 3 ? 'chip-red' : 'chip-amber'}`}>{plural(months.length, 'month')}</span>
      <div className="muted" style={{ fontSize: '.78rem', marginTop: 2 }}>{months.map(fmtMonth).join(', ')}</div>
    </div>
  ) : <span className="muted">—</span>;

  return (
    <>
      <div className="mini-cards" aria-label="Pending months summary">
        <button className={`mcard ${!item ? 'on' : ''}`} onClick={() => setItem('')}>
          <b className="num">{summary.length}</b>
          <span>Total companies</span>
        </button>
        {TRACK_ITEMS.map((t) => (
          <button key={t.code} className={`mcard ${item === t.code ? 'on' : ''}`} onClick={() => setItem(item === t.code ? '' : t.code)}>
            <b className="num">{cardCounts[t.code] || 0}</b>
            <span>{t.label} pending</span>
          </button>
        ))}
      </div>

      <div className="panel">
        <div className="toolbar">
          <div className="search"><Search size={17} /><input className="input" placeholder="Search company or file no." value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="select" style={{ width: 155 }} value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} aria-label="Filter by month">
            <option value="">All months</option>
            {availMonths.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
          </select>
          <select className="select" style={{ width: 170 }} value={item} onChange={(e) => setItem(e.target.value)} aria-label="Pending item">
            <option value="">Any PF / ESIC item</option>
            {TRACK_ITEMS.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
          </select>
          <select className="select" style={{ width: 140 }} value={minMonths} onChange={(e) => setMinMonths(Number(e.target.value))} aria-label="Minimum months">
            <option value={1}>1+ months</option>
            <option value={2}>2+ months</option>
            <option value={3}>3+ months</option>
            <option value={6}>6+ months</option>
          </select>
          {isAdmin && (
            <select className="select" style={{ width: 160 }} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Filter by staff">
              <option value="">All staff</option>
              <option value="__none">Unassigned</option>
              {meta.staff.filter((u) => u.role === 'employee').map((u) => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            </select>
          )}
          <button className="btn" onClick={() => downloadCsv('pending-months.csv', [
            ['Company', 'PF Return (months)', 'ESIC Return (months)', 'PF Receipt (months)', 'ESIC Receipt (months)'],
            ...shown.map((r) => { const c = byId.get(r.companyId); return [c?.name, `${r.byItem.PF_CHALLAN.length} (${r.byItem.PF_CHALLAN.join(', ')})`, `${r.byItem.ESIC_CHALLAN.length} (${r.byItem.ESIC_CHALLAN.join(', ')})`, `${r.byItem.PF_RECEIPT.length} (${r.byItem.PF_RECEIPT.join(', ')})`, `${r.byItem.ESIC_RECEIPT.length} (${r.byItem.ESIC_RECEIPT.join(', ')})`]; }),
          ])}><Download size={16} />Export Excel</button>
        </div>

        <div className="tablewrap">
          {shown.length ? (
            <table className="t">
              <thead><tr><th>Company</th><th>PF Return</th><th>ESIC Return</th><th>PF Receipt</th><th>ESIC Receipt</th></tr></thead>
              <tbody>
                {pg.slice.map((r) => {
                  const c = byId.get(r.companyId);
                  return (
                    <tr key={r.companyId}>
                      <td><b>{c?.name}</b><div className="muted" style={{ fontSize: '.78rem' }}>File #{c?.fileNo}</div></td>
                      <td>{renderCell(r.byItem.PF_CHALLAN)}</td>
                      <td>{renderCell(r.byItem.ESIC_CHALLAN)}</td>
                      <td>{renderCell(r.byItem.PF_RECEIPT)}</td>
                      <td>{renderCell(r.byItem.ESIC_RECEIPT)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <Empty title="No pending months found.">Try lowering the minimum months filter.</Empty>}
        </div>
        <Pager p={pg} />
      </div>
    </>
  );
}
