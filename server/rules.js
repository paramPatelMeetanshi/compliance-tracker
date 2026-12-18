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

const REG_ACTS = [
  ['pf', 'PF', 'registration_status'],
  ['esic', 'ESIC', 'registration_status'],
  ['bonus', 'Bonus', 'yes_no'],
  ['pt', 'PT', 'registration_status'],
  ['shop', 'Shop', 'yes_no'],
  ['minimumWages', 'Minimum Wages', 'yes_no'],
  ['glwf', 'GLWF', 'yes_no'],
  ['factory', 'Factory Act', 'registration_status'],
  ['gratuityAct', 'Gratuity Act', 'yes_no'],
  ['contractLabourAct', 'Contract Labour Act', 'yes_no'],
];

// Detects registrations/licenses marked Pending or In Process, OR marked Yes while their number/certificate is blank.
export function pendingRegistrations(db, c) {
  const { flag } = makeLookups(db);
  if (!c.name || flag('company_status', c.status) === 'closed') return [];
  const out = [];
  for (const [f, label, lk] of REG_ACTS) {
    if (flag(lk, c[f]) === 'pending') {
      out.push(`${label}: ${c[f] === 'IN_PROCESS' ? 'In Process' : 'Pending'}`);
    }
  }
  if (flag('registration_status', c.pf) === 'active' && !c.pfNumber) out.push('PF Number missing');
  if (flag('registration_status', c.esic) === 'active' && !c.esicNumber) out.push('ESIC Number missing');
  if (flag('yes_no', c.glwf) === 'active' && !c.glwfNumber) out.push('GLWF No. missing');
  if (flag('registration_status', c.pt) === 'active' && !c.ptRcNumber && !c.ptEcNumber) out.push('PT RC/EC No. missing');
  if (flag('yes_no', c.shop) === 'active' && !c.shopLicenseNumber) out.push('Shop License No. missing');
  if (flag('registration_status', c.factory) === 'active') {
    if (!c.factoryLicenseNumber) out.push('Factory License No. missing');
    if (!c.planApproval) out.push('Plan Approval missing');
    if (!c.stabilityDate && !c.stability) out.push('Stability Certificate missing');
  }
  return out;
}
