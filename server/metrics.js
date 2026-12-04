import { makeLookups, isActiveCompany, isPending, today } from './rules.js';

export const SECTIONS = ['Company', 'KYC pending', 'Compliance pending', 'Claims pending', 'eSign', 'DSC', 'Documents pending'];

// Each metric: key, section, label, days, rows(db) -> [{companyId}] , link
export function buildMetrics(db) {
  const { flag } = makeLookups(db);
  const L = db.lookups;
  const byId = new Map(db.companies.map((c) => [c.id, c]));
  const ms = [];
  const compMetric = (key, section, label, pred, link, days = null) => ms.push({ key, section, label, days, link, ids: () => db.companies.filter(pred).map((c) => c.id) });
  compMetric('company.OPEN', 'Company', 'Active & Hold', (c) => isActiveCompany(db, c), { page: 'companies', params: { hideClosed: '1' } });
  for (const o of L.company_status.options) compMetric('company.' + o.code, 'Company', o.label, (c) => c.status === o.code, { page: 'companies', params: ['ACTIVE', 'CLOSED', 'HOLD'].includes(o.code) ? { tab: o.code.toLowerCase() } : { status: o.code } });
  for (const o of (L.company_method?.options || [])) compMetric('company.method_' + o.code, 'Company', o.label, (c) => c.method === o.code, { page: 'companies', params: ['STATEMENT', 'CALL'].includes(o.code) ? { tab: o.code.toLowerCase() } : { method: o.code } });
  for (const [f, label, lk] of [
    ['pf', 'PF', 'registration_status'], ['esic', 'ESIC', 'registration_status'], ['bonus', 'Bonus', 'yes_no'],
    ['pt', 'PT', 'registration_status'], ['shop', 'Shop', 'yes_no'], ['minimumWages', 'Minimum Wages', 'yes_no'],
    ['glwf', 'GLWF', 'yes_no'], ['factory', 'Factory Act', 'registration_status'],
    ['gratuityAct', 'Gratuity Act', 'yes_no'], ['contractLabourAct', 'Contract Labour Act', 'yes_no'],
  ])
    compMetric('company.' + f.toUpperCase(), 'Company', label, (c) => flag(lk, c[f]) === 'active', { page: 'companies', params: { [f]: '__active' } });
  for (const o of L.compliance_work.options.filter((o) => o.active))
    ms.push({ key: 'compliance.' + o.code, section: 'KYC pending', label: o.label, days: o.days, link: { page: 'tasks', params: { tab: 'pending', work: o.code } },
      ids: () => db.tasks.filter((t) => t.work === o.code && isPending(db, t, 'task')).map((t) => t.companyId) });
  const ym = today().slice(0, 7);
  for (const o of L.challan_item.options.filter((o) => o.active))
    ms.push({ key: 'return.' + o.code, section: 'Compliance pending', label: o.label, days: null, link: { page: 'challans', params: { month: ym, onlyPending: true } },
      ids: () => db.challans.filter((c) => c.month === ym && c.item === o.code && flag('challan_status', c.status) === 'pending').map((c) => c.companyId) });
  for (const o of L.claim_work.options.filter((o) => o.active))
    ms.push({ key: 'claim.' + o.code, section: 'Claims pending', label: o.label, days: o.days, link: { page: 'claims', params: { tab: 'pending', work: o.code } },
      ids: () => db.claims.filter((t) => t.work === o.code && isPending(db, t, 'claim')).map((t) => t.companyId) });
  for (const [f, sec] of [['esign', 'eSign'], ['dsc', 'DSC']])
    for (const o of L.signature_status.options.filter((o) => o.active && !['closed', 'na'].includes(o.flag)))
      compMetric(`${f}.${o.code}`, sec, o.label, (c) => c[f] === o.code && flag('company_status', c.status) !== 'closed', { page: 'companies', params: { [f]: o.code, hideClosed: '1' } }, o.days);
  for (const [f, label] of [['documents', 'Documents'], ['form5', 'Form 5'], ['specimenCard', 'Specimen card']])
    compMetric('docs.' + f, 'Documents pending', label, (c) => flag('document_status', c[f]) === 'pending' && flag('company_status', c.status) !== 'closed', { page: 'companies', params: { [f]: '__pending', hideClosed: '1' } }, 2);
  return { ms, byId };
}

export function dashboardGrid(db, visibleIds) {
  const { ms, byId } = buildMetrics(db);
  const vis = new Set(visibleIds);
  return ms.map((m) => {
    const cells = {}; let total = 0;
    for (const id of m.ids()) {
      if (!vis.has(id)) continue;
      const g = byId.get(id)?.assignedTo || 'none';
      cells[g] = (cells[g] || 0) + 1; total++;
    }
    cells.total = total;
    return { key: m.key, section: m.section, label: m.label, days: m.days, link: m.link, cells };
  });
}
