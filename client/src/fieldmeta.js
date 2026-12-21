// Labels and lookup lists for every field that can appear in a change request or the activity log.
import { fmt } from './ctx.js';
// field -> lookup list it reads from
export const LK = {
  status: 'company_status', method: 'company_method', site: 'site', cFee: 'c_fee', weeklyOff: 'weekly_off', pmvbry: 'pmvbry_status',
  pf: 'registration_status', esic: 'registration_status', pt: 'registration_status', factory: 'registration_status',
  pfLock: 'registration_status', er1: 'registration_status',
  bonus: 'yes_no', shop: 'yes_no', minimumWages: 'yes_no', glwf: 'yes_no', gratuityAct: 'yes_no', contractLabourAct: 'yes_no',
  esign: 'signature_status', dsc: 'signature_status',
  designation: 'designation', designation2: 'designation', designation3: 'designation',
  documents: 'document_status', form5: 'document_status', specimenCard: 'document_status',
  fileLocation: 'in_out', letterStatus: 'in_out', dscToken: 'in_out', fileRemark: 'file_remark',
};
export const DEF = {
  // Basic
  fileNo: 'Company No / File No', name: 'Name of Company', assignedTo: 'Assigned Staff',
  fileLocation: 'File', dscToken: 'DSC', letterStatus: 'Letter', fileRemark: 'Remarks',
  status: 'Status', method: 'Method', closingDate: 'Date of Closing', natureOfBusiness: 'Nature of Business',
  contactPerson: 'Contact Person Name', contactNumber: 'Contact Person Number', email: 'Email ID',
  companyAddress: 'Company Address', factoryAddress: 'Factory Address', instruction: 'Remarks / Instruction',
  // Registration
  pf: 'PF', esic: 'ESIC', bonus: 'Bonus', pt: 'PT', shop: 'Shop', minimumWages: 'Minimum Wages',
  glwf: 'GLWF', glwfNumber: 'GLWF No.', factory: 'Factory Act', gratuityAct: 'Gratuity Act', contractLabourAct: 'Contract Labour Act',
  // Signing Authority
  authorityName: 'Name 1', designation: 'Designation 1',
  authorityName2: 'Name 2', designation2: 'Designation 2',
  authorityName3: 'Name 3', designation3: 'Designation 3',
  // PF Department
  pfNumber: 'PF Number', pfRegion: 'PF Region', pfCoverageDate: 'PF Date of Coverage',
  pfEmail: 'PF Register Email ID', pfMobile: 'PF Register Mobile No',
  dsc: 'DSC Status', dscValidOn: 'DSC Expire', dscInDate: 'DSC In Date', dscOutDate: 'DSC Out Date', esign: 'eSign Status',
  form5: 'Form 5 Status', specimenCard: 'Specimen Signature Card', documents: 'Documents', pfRemarks: 'PF Remarks',
  // ESIC Department
  esicNumber: 'ESIC Number', esicRegion: 'ESIC Region', esicCoverageDate: 'ESIC Date of Coverage',
  esicEmail: 'ESIC Register Email ID', esicMobile: 'ESIC Register Mobile No',
  // Factory Department
  factoryLicenseNumber: 'License Number', finNumber: 'FIN Number', planApproval: 'Plan Approval Number & Date',
  factoryValidFrom: 'License Valid From', factoryExpireDate: 'License Expire Date',
  hp: 'Current HP', employees: 'Current Worker', hpHistory: 'Past HP changes', workerHistory: 'Past Worker changes', stabilityDate: 'Stability Certificate Date',
  factoryEmail: 'Factory Register Email ID', factoryMobile: 'Factory Register Mobile No',
  // Documents
  panNumber: 'PAN Card', gstNumber: 'GST Certificate', msmeNumber: 'MSME Certificate',
  shopLicenseNumber: 'Shop License', ptRcNumber: 'PT RC Certificate', ptEcNumber: 'PT EC Certificate',
  // Legacy / extra
  pfLock: 'LOCK NO LOCK', er1: 'ER-1', pmvbry: 'PMVBRY', cFee: 'C FEE', weeklyOff: 'W/O', site: 'Area / Site', fees: 'Fees',
  stability: 'Stability Year (legacy)', validUpTo: 'Valid Up To (legacy)', followUpOn: 'FOLLOW UP', followUpNote: 'REMARKS',
};

export const ENTITY = {
  company: { name: 'Company', lk: LK, staff: ['assignedTo'], dates: ['closingDate', 'pfCoverageDate', 'esicCoverageDate', 'dscValidOn', 'dscInDate', 'dscOutDate', 'factoryValidFrom', 'factoryExpireDate', 'stabilityDate', 'followUpOn'], labels: DEF },
  task: { name: 'KYC job', lk: { work: 'compliance_work', status: 'task_status' }, dates: ['date', 'due', 'done'], company: ['companyId'],
    labels: { date: 'Date', companyId: 'Company', details: 'Details', work: 'Work', due: 'Due date', status: 'Status', done: 'Done on', month: 'Month', remarks: 'Remarks' } },
  claim: { name: 'Claim', lk: { work: 'claim_work', status: 'claim_status' }, dates: ['date', 'due', 'done'], company: ['companyId'], secret: ['uanPassword'],
    labels: { date: 'Date', companyId: 'Company', employee: 'Employee', work: 'Work', claimType: 'Claim type', status: 'Status', due: 'Due date', done: 'Done on', uan: 'UAN', uanPassword: 'UAN password', mobile: 'Mobile', pf: 'PF no.', ppoNumber: 'PPO / Scheme Cert. No.', pfAdvance: 'PF / advance (₹)', pension: 'Pension (₹)', fiveIf: '5IF (₹)', query: 'Query / complaint', remarks: 'Remarks' } },
  register: { name: 'Register entry', lk: { direction: 'register_direction' }, dates: ['date'], company: ['companyId'],
    labels: { date: 'Date', direction: 'In / Out', companyId: 'Company', party: 'Party', details: 'Details', counterparty: 'Sent to / received by', docket: 'Docket no.', price: 'Courier price (₹)', updateCompany: 'Update company location' } },
  note: { name: 'Note / reminder', lk: { type: 'note_type', status: 'note_status' }, dates: ['date', 'due', 'done'], company: ['companyId'],
    labels: { date: 'Date', companyId: 'Company', companyName: 'New company / inquiry', contactNumber: 'Phone', type: 'Category', details: 'Details', due: 'Reminder date', status: 'Status', done: 'Done on' } },
  challan: { name: 'Compliance (monthly)', lk: { status: 'challan_status' }, dates: [], labels: { status: 'Status', text: 'GOVT Benefits' } },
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
  if (Array.isArray(v)) {
    if (field === 'fees') return v.map((x) => `${x.dept || '—'}: ₹${x.fees ?? 0} (${x.period || '—'}${x.status ? `, ${x.status}` : ''})`).join(' | ') || '—';
    return v.map((x) => `${fmt(x.date)}: ${x.from ?? '—'} → ${x.to ?? '—'}`).join(' | ') || '—';
  }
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
export const CONTEXT_FIELDS = { company: ['fileNo', 'name', 'assignedTo'], task: ['companyId', 'work', 'details', 'date', 'due'], claim: ['companyId', 'work', 'employee', 'uan', 'due'], note: ['companyId', 'companyName', 'type', 'details', 'date', 'due'], challan: ['companyId', 'month', 'item'] };
export const CONTEXT_LABELS = { fileNo: 'File no.', name: 'Company', assignedTo: 'Assigned to', status: 'Status', companyId: 'Company', companyName: 'New company / inquiry', type: 'Category', work: 'Work', details: 'Details', employee: 'Employee', uan: 'UAN', date: 'Entered on', due: 'Due', month: 'Month', item: 'Item' };
