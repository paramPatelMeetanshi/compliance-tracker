// Business rules ported from the Excel formulas (spec section 6). Everything reads lookup FLAGS, never labels.
export const iso = (d) => d.toISOString().slice(0, 10);
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 864e5);
export const endOfMonth = (s) => { const d = new Date(s + 'T00:00:00Z'); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); };
export const addYears = (s, n) => { if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const d = new Date(s + 'T00:00:00Z'); d.setUTCFullYear(d.getUTCFullYear() + n); return iso(d); };
export const stabilityDueBy = (db, c, date) => {
  if (!c.stabilityDate || makeLookups(db).flag('company_status', c.status) === 'closed') return false;
  const due = addYears(c.stabilityDate, 5);
  return !!due && due <= date;
};

export function makeLookups(db) {
  const opt = (key, code) => db.lookups[key]?.options.find((o) => o.code === code);
  const flag = (key, code) => opt(key, code)?.flag || null;
  return { opt, flag };
}

export function isActiveCompany(db, c) { const f = makeLookups(db).flag('company_status', c.status); return f !== 'closed' && f !== 'na'; }
export const isNamed = (c) => !!c.name;
export function dscExpiringBy(db, c, date) {
  const f = makeLookups(db).flag('company_status', c.status);
  return !!c.dscValidOn && c.dscValidOn <= date && f !== 'closed' && isNamed(c);
}
export function bothInactive(db, c) {
  const { flag } = makeLookups(db);
  if (!isNamed(c) || flag('company_status', c.status) === 'closed') return false;
  const bad = (key, code) => !code || !['active', 'closed', 'na'].includes(flag(key, code));
  return bad('signature_status', c.esign) && bad('signature_status', c.dsc);
}
// task / claim: auto due date, done date, delay days
export function applyWorkRules(db, item, kind) {
  const { opt, flag } = makeLookups(db);
  const typeKey = kind === 'claim' ? 'claim_work' : 'compliance_work';
  const stKey = kind === 'claim' ? 'claim_status' : 'task_status';
  const days = opt(typeKey, item.work)?.days;
  if (!item.due && item.date && days) item.due = addDays(item.date, days);
  const done = flag(stKey, item.status) === 'done';
  if (done && !item.done) item.done = today();
  if (!done) item.done = null;
  return item;
}
export function delayDays(item) {
  if (!item.due) return 0;
  const end = item.done || today();
  return Math.max(0, daysBetween(end, item.due));
}
export const isPending = (db, item, kind) => makeLookups(db).flag(kind === 'claim' ? 'claim_status' : 'task_status', item.status) !== 'done';
