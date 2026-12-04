import { useEffect, useMemo, useRef, useState } from 'react';
import { Info, X, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../ctx.js';

export const Chip = ({ color = 'gray', children }) => <span className={`chip chip-${color}`}>{children}</span>;

export function Help({ text }) { return text ? <Info size={15} className="help" title={text} aria-label={text} /> : null; }

export function Field({ label, help, children, full, hint }) {
  return <div className={full ? 'full' : ''}><label className="label">{label}<Help text={help} /></label>{children}{hint && <div className="hint">{hint}</div>}</div>;
}

export function LookupSelect({ lk, value, onChange, allowEmpty = true, emptyLabel = '— Select —', onlyCodes, ...rest }) {
  const { opts } = useApp();
  const list = onlyCodes ? opts(lk, value).filter((o) => onlyCodes.includes(o.code) || o.code === value) : opts(lk, value);
  return (
    <select className="select" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} {...rest}>
      {allowEmpty && <option value="">{emptyLabel}</option>}
      {list.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
    </select>
  );
}

export function Modal({ title, onClose, children, footer, right }) {
  useEffect(() => { const h = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className={`scrim ${right ? 'right' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={right ? 'drawer' : 'modal'} role="dialog" aria-label={title}>
        <div className="mh"><h2>{title}</h2><button className="btn ghost sm" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="mb">{children}</div>
        {footer && <div className="mf">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return <div className="tabs" role="tablist">{tabs.map((t) => (
    <button key={t.key} role="tab" aria-selected={value === t.key} className={`tab ${value === t.key ? 'on' : ''}`} onClick={() => onChange(t.key)}>
      {t.label}{t.n != null && <span className="n num">{t.n}</span>}
    </button>))}</div>;
}

export function usePaged(rows, size = 50) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  useEffect(() => { if (page >= pages) setPage(0); }, [rows.length, pages, page]);
  return { slice: rows.slice(page * size, page * size + size), page, pages, setPage, total: rows.length, size };
}
export function Pager({ p }) {
  if (p.total <= p.size) return <div className="pager">{p.total} {p.total === 1 ? 'row' : 'rows'}</div>;
  return (
    <div className="pager num">
      <span>{p.page * p.size + 1}–{Math.min(p.total, (p.page + 1) * p.size)} of {p.total}</span>
      <button className="btn sm" disabled={p.page === 0} onClick={() => p.setPage(p.page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
      <button className="btn sm" disabled={p.page >= p.pages - 1} onClick={() => p.setPage(p.page + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
    </div>
  );
}
export const Empty = ({ title, children }) => <div className="empty"><b>{title}</b>{children}</div>;

export function CompanyPicker({ value, onChange, placeholder = 'Type company name or file no.' }) {
  const { companies, cname } = useApp();
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const ref = useRef();
  useEffect(() => { const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return companies.filter((c) => c.name && (!s || c.name.toLowerCase().includes(s) || String(c.fileNo) === s)).slice(0, 8); }, [q, companies]);
  return (
    <div className="combo" ref={ref}>
      <input className="input" placeholder={placeholder} value={open ? q : value ? cname(value) : q} onFocus={() => { setOpen(true); setQ(''); }} onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      {open && <ul>{list.length ? list.map((c) => <li key={c.id} onMouseDown={() => { onChange(c.id); setOpen(false); }}><span>{c.name}</span><span className="muted num">#{c.fileNo}</span></li>) : <li className="muted">No company found</li>}</ul>}
    </div>
  );
}

// "Filters" button used on every list. Filter panels start closed; the count shows how many are in use.
export function FilterToggle({ open, onToggle, count = 0, onClear }) {
  return (
    <>
      <button className="btn" onClick={onToggle} aria-expanded={open}><SlidersHorizontal size={16} />Filters{count ? ` (${count})` : ''}</button>
      {count > 0 && <button className="btn ghost" onClick={onClear}><X size={16} />Clear filters</button>}
    </>
  );
}
