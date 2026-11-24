import { makeLookups, isActiveCompany, isPending } from './rules.js';

export const SECTIONS = ['Company', 'Compliance / KYC pending', 'Claims pending', 'eSign', 'DSC', 'Documents pending'];

// Each metric: key, section, label, days, rows(db) -> [{companyId}] , link
export function buildMetrics(db) {
  const { flag } = makeLookups(db);
  const L = db.lookups;
  const byId = new Map(db.companies.map((c) => [c.id, c]));
  const ms = [];
  const compMetric = (key, section, label, pred, link, days = null) => ms.push({ key, section, label, days, link, ids: () => db.companies.filter(pred).map((c) => c.id) });
  compMetric('company.ACTIVE', 'Company', 'Active', (c) => isActiveCompany(db, c), { page: 'companies', params: { tab: 'active' } });
  for (const o of L.company_status.options) compMetric('company.' + o.code, 'Company', o.label, (c) => c.status === o.code, { page: 'companies', params: { status: o.code } });
  for (const [f, label] of [['pf', 'PF'], ['esic', 'ESIC'], ['pt', 'PTAX'], ['factory', 'Factory'], ['er1', 'ER-1']])
    compMetric('company.' + f.toUpperCase(), 'Company', label, (c) => flag('registration_status', c[f]) === 'active', { page: 'companies', params: { [f]: '__active' } });
  for (const o of L.compliance_work.options.filter((o) => o.active))
    ms.push({ key: 'compliance.' + o.code, section: 'Compliance / KYC pending', label: o.label, days: o.days, link: { page: 'tasks', params: { tab: 'pending', work: o.code } },
      ids: () => db.tasks.filter((t) => t.work === o.code && isPending(db, t, 'task')).map((t) => t.companyId) });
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
