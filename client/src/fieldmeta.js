// Labels and lookup lists for every field that can appear in a change request or the activity log.
import { fmt } from './ctx.js';
// field -> lookup list it reads from
export const LK = { status: 'company_status', site: 'site', cFee: 'c_fee', weeklyOff: 'weekly_off', pmvbry: 'pmvbry_status', pf: 'registration_status', pfLock: 'registration_status', esic: 'registration_status', pt: 'registration_status', factory: 'registration_status', er1: 'registration_status', esign: 'signature_status', dsc: 'signature_status', designation: 'designation', documents: 'document_status', form5: 'document_status', specimenCard: 'document_status', fileLocation: 'in_out', letterStatus: 'in_out', dscToken: 'in_out', fileRemark: 'file_remark' };
export const DEF = { fileNo: 'FILE NO', assignedTo: 'ASSIGNED TO', status: 'STATUS', pf: 'PF', pfLock: 'LOCK NO LOCK', esic: 'ESIC', pt: 'PT', factory: 'FACTORY', er1: 'ER-1', esign: 'ESIGN STATUS', dsc: 'DSC STATUS', documents: 'DOC', form5: 'FORM 5', specimenCard: 'SPE.CARD', pmvbry: 'PMVBRY', cFee: 'C FEE', weeklyOff: 'W/O', designation: 'DESIG.', fileLocation: 'FILE', dscToken: 'DSC', letterStatus: 'LET', name: 'Name of Company', contactPerson: 'CONTACT PERSON', site: 'SITE', email: 'MAIL ID', instruction: 'INSTRUCTION', hp: 'HP', employees: 'EMPLOYEES', stability: 'STABILITY', validUpTo: 'VALID UP TO', dscValidOn: 'DSC VALID', authorityName: 'NAME OF AUTHORITY', followUpOn: 'FOLLOW UP', followUpNote: 'REMARKS', fileRemark: 'REMKS' };

export const ENTITY = {
  company: { name: 'Company', lk: LK, staff: ['assignedTo'], dates: ['dscValidOn', 'followUpOn'], labels: DEF },
  task: { name: 'Compliance job', lk: { work: 'compliance_work', status: 'task_status' }, dates: ['date', 'due', 'done'], company: ['companyId'],
    labels: { date: 'Date', companyId: 'Company', details: 'Details', work: 'Work', due: 'Due date', status: 'Status', done: 'Done on', month: 'Month', remarks: 'Remarks' } },
  claim: { name: 'Claim', lk: { work: 'claim_work', status: 'claim_status' }, dates: ['date', 'due', 'done'], company: ['companyId'], secret: ['uanPassword'],
    labels: { date: 'Date', companyId: 'Company', employee: 'Employee', work: 'Work', status: 'Status', due: 'Due date', done: 'Done on', uan: 'UAN', uanPassword: 'UAN password', mobile: 'Mobile', pf: 'PF no.', pfAdvance: 'PF / advance (₹)', pension: 'Pension (₹)', fiveIf: '5IF (₹)', query: 'Query / complaint' } },
  register: { name: 'Register entry', lk: { direction: 'register_direction' }, dates: ['date'], company: ['companyId'],
    labels: { date: 'Date', direction: 'In / Out', companyId: 'Company', party: 'Party', details: 'Details', counterparty: 'Sent to / received by', docket: 'Docket no.', price: 'Courier price (₹)', updateCompany: 'Update company location' } },
  challan: { name: 'Monthly challan', lk: { status: 'challan_status' }, dates: [], labels: { status: 'Status' } },
  setting: { name: 'Setting', lk: {}, dates: [], labels: {} },
};

// Turns a raw field/value pair into readable text. `app` is the object from useApp().
export function describeValue(app, entity, field, v) {
  const E = ENTITY[entity] || ENTITY.setting;
  if (v === null || v === undefined || v === '') return '—';
  if (E.secret?.includes(field)) return '••••••';
  if (E.lk?.[field]) return app.lab(E.lk[field], v);
  if (E.staff?.includes(field)) return app.uname(v);
  if (E.company?.includes(field)) return app.cname(v);
  if (E.dates?.includes(field)) return fmt(v);
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v);
}
export const fieldLabel = (app, entity, field) => (entity === 'company' ? app.help(field, DEF[field]).label : ENTITY[entity]?.labels?.[field] || field);

// "Status: Pending → Done" style summary of a request's changes, for lists.
export function changeText(app, entity, changes) {
  return (changes || []).filter((c) => !(entity === 'register' && c.field === 'updateCompany' && !c.to))
    .map((c) => `${fieldLabel(app, entity, c.field)}: ${c.from === null || c.from === undefined ? '' : `${describeValue(app, entity, c.field, c.from)} → `}${describeValue(app, entity, c.field, c.to)}`).join(' · ');
}
// Fields of the record a request is about (stored with the request), in reading order.
export const CONTEXT_FIELDS = { company: ['fileNo', 'name', 'assignedTo'], task: ['companyId', 'work', 'details', 'date', 'due'], claim: ['companyId', 'work', 'employee', 'uan', 'due'], challan: ['companyId', 'month', 'item'] };
export const CONTEXT_LABELS = { fileNo: 'File no.', name: 'Company', assignedTo: 'Assigned to', status: 'Status', companyId: 'Company', work: 'Work', details: 'Details', employee: 'Employee', uan: 'UAN', date: 'Entered on', due: 'Due', month: 'Month', item: 'Item' };
