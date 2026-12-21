"""Build server/seed.json from requirment/Tracker.xlsx (real data) + a little sample work data."""
import openpyxl, re, json, sys, random, datetime as dt
SRC, OUT, SCHED = sys.argv[1], sys.argv[2], sys.argv[3]
random.seed(7)
# Excel task groups T1..T5 -> one staff user each (T6-T8 were never used in the workbook)
USER_NAMES = ['Chirag', 'Hardik', 'Bina', 'Jigar', 'Malav']
G2U = {f'T{i + 1}': i + 2 for i in range(len(USER_NAMES))}
def code(raw):
    s = str(raw).strip().upper().replace('&', '_')
    return re.sub(r'[^A-Z0-9]+', '_', s).strip('_')
def text(v):
    if v is None: return None
    s = re.sub(r'\s+', ' ', str(v)).strip()
    return s or None
def free(v):
    s = text(v)
    return 'PENDG' if s and s.upper() == 'PEND' else s
def date(v):
    if isinstance(v, (dt.datetime, dt.date)): return v.strftime('%Y-%m-%d')
    s = text(v)
    if not s: return None
    for f in ('%d.%m.%Y', '%d.%m.%y', '%d/%m/%Y', '%d-%m-%Y', '%Y-%m-%d'):
        try: return dt.datetime.strptime(s, f).strftime('%Y-%m-%d')
        except ValueError: pass
    return None

# ---- lookups: key -> [(code,label,flag,days)] -------------------------------------------
L = {}
def add(key, items): L[key] = [dict(code=c, label=l, flag=f, days=d) for c, l, f, d in items]
add('company_status', [('ACTIVE','Active','active',None),('CLOSED','Closed','closed',None),('HOLD','Hold','pending',None)])
add('company_method', [('STATEMENT','Statement',None,None),('CALL','Call',None,None)])
add('in_out', [('IN','IN',None,None),('OUT','OUT',None,None)])
add('file_remark', [(c, c.replace('_',' ').title(), None, None) for c in ['FILE_AT_OFFICE','FILE_AT_COMPANY','FILE_AT_FACTORY','FILE_AT_COMPANY_TEM_CLOSED','FILE_AT_OFFICE_CLOSED_AS_PER_INSTRUCTION']])
add('site', [('BHAVNAGAR','Bhavnagar',None,None)])
reg = [('YES','Yes','active',None),('NO','No',None,None),('NA','NA','na',None),('CLOSED','Closed','closed',None),('PENDING','Pending','pending',None),('IN_PROCESS','In Process','pending',None)]
add('registration_status', reg)
add('yes_no', [('YES','Yes','active',None),('NO','No',None,None),('NA','NA','na',None),('CLOSED','Closed','closed',None),('PENDING','Pending','pending',None),('IN_PROCESS','In Process','pending',None)])
add('pmvbry_status', [('DONE','Done','done',None),('NO_ERROR','No Error',None,None),('ESIGN','eSign',None,None),('SELF','Self',None,None),('CLOSED','Closed','closed',None),('NA','NA','na',None)])
add('c_fee', [('YES','Yes',None,None),('NO','No',None,None),('YES_AFFIDAVIT','Yes & Affidavit',None,None),('LETTER','Letter',None,None),('YES_LETTER','Yes & Letter',None,None),('CALL_KARVO','Call Karvo',None,None),('NA','NA','na',None)])
add('weekly_off', [('SUN','Sun',None,None),('MON','Mon',None,None),('TU','Tue',None,None),('WED','Wed',None,None),('THU','Thu',None,None),('FRI','Fri',None,None),('SAT','Sat',None,None),('RANDOME','Random',None,None),('NA','NA','na',None)])
add('signature_status', [('ACTIVE','Active','active',7),('PENDING','Pending','pending',7),('REGISTER','Register',None,7),('LETTER','Letter',None,7),('UPLOAD','Upload',None,3),('REJECT','Reject',None,3),('EXPIRED','Expired',None,None),('CLOSED','Closed','closed',None),('NA','NA','na',None)])
add('document_status', [('DONE','Done','done',None),('YES','Yes','done',None),('PENDING','Pending','pending',2),('DSC','DSC',None,None),('ERROR','Error',None,None),('CLOSED','Closed','closed',None),('NA','NA','na',None)])
add('designation', [])
add('compliance_work', [('UAN_TIC','UAN & TIC',None,3),('PF_KYC','PF KYC',None,3),('TIC_UPDATE','TIC Update',None,3),('NOMINATION','E-Nomination',None,10)])
add('task_status', [('PENDING','Pending','pending',None),('IN_PROGRESS','In progress',None,None),('DONE','Done','done',None)])
add('claim_work', [('MB','MB',None,3),('BANK_UPDATE','Bank Update',None,5),('BANK_REJECT','Bank Reject',None,5),('ESIGN_DSC_APP','eSign/DSC App',None,3),('EPF','EPF',None,3),('COMPLAIN','Complain',None,7),('CLAIM_KARVA','Claim Karva',None,3),('SUBMIT','Submit',None,5),('RESUBMIT','Resubmit',None,5),('FOLLOWUP','Follow-up',None,7),('JIGAR','Jigar',None,3),('OTHER_CLAIMS','Other Claims',None,3),('SETTLE','Settle',None,7),('SETTLE_BY_MEMBER','Settle by Member',None,7)])
add('claim_status', [('PENDING','Pending','pending',None),('SETTLE','Settled','done',None),('SETTLED_BY_MEMBER','Settled by member','done',None),('DONE','Done','done',None)])
add('challan_item', [('PF_CHALLAN','PF',None,None),('ESIC_CHALLAN','ESIC',None,None),('PT','PT',None,None),('PF_RECEIPT','PF Receipt',None,None),('ESIC_RECEIPT','ESIC Receipt',None,None),('ECR_RECON_FOLDER','ECR Check / Reconciliation / Folder Check',None,None),('ER_1','ER-1',None,None),('FORM_85','Form 85',None,None),('GLWF','GLWF',None,None),('BONUS_FORM_D','Bonus Reg & Form D',None,None),('ANNUAL_RETURN','Annual Return',None,None),('ANNUAL_LEAVE','Annual Leave',None,None),('POSH_ACT','POSH Act',None,None)])
add('challan_status', [('OK','OK','done',None),('PENDING','Pending','pending',None),('NA','NA','na',None)])
add('register_direction', [('INWARD','Inward',None,None),('OUTWARD','Outward',None,None)])
add('register_detail', [(c, c.replace('_',' ').title(), None, None) for c in ['DSC_TOKEN','DSC_EX_TOKEN','FACTORY_DOCUMENT','LETTER','AFFIDAVIT','SALARY_REGISTER']])
add('note_type', [('MISC_CALL','Misc Work / Call',None,None),('NOTICE','Notice',None,None),('INSPECTION','Inspection',None,None),('NEW_INQUIRY','New Company Inquiry',None,None),('REGISTRATION_LICENSE','Registration / License',None,None),('FOLLOW_UP','Follow-up',None,None)])
add('note_status', [('PENDING','Pending','pending',None),('IN_PROGRESS','In progress',None,None),('DONE','Done','done',None)])
NAMES = {'company_status':'Company status','company_method':'Method','in_out':'File / Letter / DSC in-out','file_remark':'File remarks','site':'Sites','registration_status':'PF / ESIC / PT / Factory status','yes_no':'Yes / No','pmvbry_status':'PMVBRY status','c_fee':'C Fee','weekly_off':'Weekly off (W/O)','signature_status':'eSign & DSC status','document_status':'Documents / Form 5 / Specimen card status','designation':'Designations','compliance_work':'KYC work types','task_status':'KYC status','claim_work':'Claim work types','claim_status':'Claim status','challan_item':'Compliance (monthly returns & receipts)','challan_status':'Compliance status','register_direction':'Register direction','register_detail':'Register detail suggestions','note_type':'Note categories','note_status':'Note status'}
def flagcolor(o):
    return {'active':'green','done':'green','pending':'amber','closed':'gray','na':'gray'}.get(o['flag'] or '', 'blue')
created = {}
def res(key, raw, free_label=True):
    t = text(raw)
    if t is None: return None
    c = code(t)
    if not c: return None
    if not any(o['code'] == c for o in L[key]):
        L[key].append(dict(code=c, label=t.title() if t.isupper() else t, flag=None, days=None))
        created.setdefault(key, []).append(c)
    return c
for k in ('signature_status',):
    for o in L[k]:
        if o['code'] in ('REJECT','EXPIRED'): o['color'] = 'red'

wb = openpyxl.load_workbook(SRC, data_only=False)
ws = wb['COMASTER']
H = [c.value for c in ws[1]]
ix = {h: i for i, h in enumerate(H)}
def g(r, h): return r[ix[h]]
companies = []
for row in ws.iter_rows(min_row=2, values_only=True):
    if g(row, 'FILE NO') in (None, ''): continue
    t = g(row, 'TASK')
    companies.append(dict(
        id=int(g(row,'FILE NO')), fileNo=int(g(row,'FILE NO')),
        assignedTo=(G2U.get(f'T{int(t)}') if isinstance(t,(int,float)) and int(t) > 0 else None),
        fileLocation=res('in_out', g(row,'FILE')), letterStatus=res('in_out', g(row,'LET')), dscToken=res('in_out', g(row,'DSC')),
        status=res('company_status', g(row,'STATUS')), name=text(g(row,'Name of Company')), fileRemark=res('file_remark', g(row,'REMKS')),
        pmvbry=res('pmvbry_status', g(row,'PMVBRY')), contactPerson=text(g(row,'CONTACT PERSON')), site=res('site', g(row,'SITE')),
        pf=res('registration_status', g(row,'PF')), pfLock=res('registration_status', g(row,'LOCK NO LOCK')), esic=res('registration_status', g(row,'ESIC')),
        pt=res('registration_status', g(row,'PT')), factory=res('registration_status', g(row,'FACTORY')), er1=res('registration_status', g(row,'ER-1')),
        cFee=res('c_fee', g(row,'C FEE')), weeklyOff=res('weekly_off', g(row,'W/O')),
        hp=free(g(row,'HP')), employees=free(g(row,'EMPLOYEES')), stability=free(g(row,'STABILITY')), validUpTo=free(g(row,'VALID UP TO')),
        esign=res('signature_status', g(row,'ESIGN STATUS')), dsc=res('signature_status', g(row,'DSC STATUS')), dscValidOn=date(g(row,'DSC VALID')),
        instruction=text(g(row,'INSTRUCTION')), email=text(g(row,'MAIL ID')),
        documents=res('document_status', g(row,'DOC')), form5=res('document_status', g(row,'FORM 5')), specimenCard=res('document_status', g(row,'SPE.CARD')),
        authorityName=text(g(row,'NAME OF AUTHORITY')), designation=res('designation', g(row,'DESIG.')),
        authorityName2=None, designation2=None, authorityName3=None, designation3=None,
        closingDate=None, natureOfBusiness=None, contactNumber=None, companyAddress=None, factoryAddress=None,
        bonus=None, shop=None, minimumWages=None, glwf=None, glwfNumber=None, gratuityAct=None, contractLabourAct=None,
        pfNumber=None, pfRegion=None, pfCoverageDate=None, pfEmail=None, pfMobile=None, pfRemarks=None,
        esicNumber=None, esicRegion=None, esicCoverageDate=None, esicEmail=None, esicMobile=None,
        factoryLicenseNumber=None, finNumber=None, planApproval=None, factoryValidFrom=None, factoryExpireDate=None, stabilityDate=None, factoryEmail=None, factoryMobile=None,
        hpHistory=[], workerHistory=[], fees=[],
        panNumber=None, gstNumber=None, msmeNumber=None, shopLicenseNumber=None, ptRcNumber=None, ptEcNumber=None,
        followUpOn=None, followUpNote=None))
# ---- DEMO ONLY: the workbook masks most company names (GGG x618, AAA, BBB...). Give them distinct,
# realistic names so lists are usable in a pitch. Real file numbers, statuses, dates and task groups are untouched.
PRE = ['Shree','Jay','Krishna','Om','Ganesh','Sagar','Navkar','Gopal','Khodiyar','Maruti','Rajlaxmi','Umiya','Harsh','Siddhi','Vraj','Bhavani','Mahadev','Sanskar','Tirupati','Dhruv','Anand','Nilkanth','Ambika','Kalpvriksh','Pushpak']
SUF = ['Spinning Mills','Constructions','Industries','Traders','Enterprise','Engineering Works','Plastics','Rolling Mills','Hospital','Education Trust','Kanya Vidhyalay','Textiles','Hotel','Cold Storage','Logistics','Ship Breakers','Foods','Agro Products','Packaging','Chemicals']
PLACE = ['Sihor','Palitana','Talaja','Mahuva','Ghogha','Vallabhipur','Gariyadhar','Savarkundla']
used = set(c['name'] for c in companies if c['name'] and not re.fullmatch(r'[A-Z]{3}', c['name']))
for c in companies:
    if c['name'] and re.fullmatch(r'[A-Z]{3}', c['name']):
        n = c['fileNo']; k = 0
        while True:
            nm = f"{PRE[(n * 7 + k) % len(PRE)]} {SUF[(n * 3 + k // len(PRE)) % len(SUF)]}"
            if k >= len(PRE) * len(SUF): nm += ' - ' + PLACE[(k // (len(PRE) * len(SUF))) % len(PLACE)]
            if nm not in used: break
            if k > 50000: raise SystemExit('name pool exhausted')
            k += 1
        used.add(nm); c['name'] = nm; c['demoName'] = True
# flag/colour defaults
for k in L:
    for o in L[k]:
        o.setdefault('color', flagcolor(o)); o['active'] = True
# designation labels
# register
reg_rows = []
wr = wb['INWARD OUTWARD REGISTER']
for row in wr.iter_rows(min_row=2, values_only=True):
    sr, d, io, comp, det, who, dock, price = (list(row) + [None]*8)[:8]
    if not any(v not in (None, '') for v in (d, io, comp, det, who, dock, price)): continue
    pr = price if isinstance(price,(int,float)) else None
    reg_rows.append(dict(id=int(sr), date=date(d), direction=res('register_direction', io), party=text(comp), details=text(det),
                         counterparty=text(who), docket=text(dock), price=pr, companyId=None))
claims = []
wc = wb['CLAIM']
for row in wc.iter_rows(min_row=2, values_only=True):
    if not row[2]: continue
    claims.append(dict(id=1, date=date(row[0]), companyName=text(row[2]), employee=text(row[3]), work=res('claim_work', row[4]), status=res('claim_status', row[5]),
                       due=None, done=date(row[8]), query=None, pf=str(row[11]) if row[11] else None, uan=str(row[12]), uanPassword=row[13], mobile=str(row[14]),
                       pfAdvance=row[15], pension=row[16], fiveIf=row[17], sample=False))
# ---------- sample work rows so the pitch has live tasks (flagged sample:true) --------------
today = dt.date.today()
active = [c for c in companies if c['name'] and c['status'] in ('STATEMENT','CALL') and c['assignedTo']]
works = [o['code'] for o in L['compliance_work']]
days = {o['code']: o['days'] for o in L['compliance_work']}
tasks = []
emp = ['SURESHBHAI P SHAH','VIKRAM PUROHIT','MUKESH K DAVE','HARDIK J BAROT','RAJESH N MEHTA','JIGNESH R PANDYA','HITESH S GOHIL','KIRAN B VYAS','DEV PANDYA','ROMIL THAKKAR']
for n in range(1, 61):
    c = random.choice(active); w = random.choice(works)
    entry = today - dt.timedelta(days=random.randint(0, 14))
    st = 'DONE' if random.random() < 0.35 else ('IN_PROGRESS' if random.random() < 0.2 else 'PENDING')
    tasks.append(dict(id=n, date=entry.isoformat(), companyId=c['id'], details=random.choice(emp), work=w, month=today.strftime('%Y-%m'),
                      due=(entry + dt.timedelta(days=days[w] or 0)).isoformat() if days[w] else None, status=st,
                      done=(entry + dt.timedelta(days=random.randint(0, 4))).isoformat() if st == 'DONE' else None, remarks=None, sample=True))
cw = [o['code'] for o in L['claim_work']]
cdays = {o['code']: o['days'] for o in L['claim_work']}
for n in range(2, 22):
    c = random.choice(active); w = random.choice(cw)
    entry = today - dt.timedelta(days=random.randint(0, 20))
    st = random.choice(['PENDING','PENDING','PENDING','SETTLE','DONE'])
    claims.append(dict(id=n, date=entry.isoformat(), companyName=c['name'], companyId=c['id'], employee=random.choice(emp), work=w, status=st,
                       due=(entry + dt.timedelta(days=cdays[w])).isoformat() if cdays[w] else None,
                       done=(entry + dt.timedelta(days=random.randint(1, 6))).isoformat() if st != 'PENDING' else None, query=None,
                       pf=str(random.randint(10000, 99999)), uan=str(random.randint(10**11, 10**12 - 1)), uanPassword='Welcome@123', mobile=str(9000000000 + random.randint(0, 99999999)),
                       pfAdvance=random.choice([0, 5000, 12000, 25000]), pension=random.choice([0, 3000, 7500]), fiveIf=0, sample=True))
by_name = {c['name']: c['id'] for c in companies if c['name']}
for c in claims:
    if 'companyId' not in c: c['companyId'] = by_name.get(c.get('companyName'))
# real claim row's company may be absent in master: create it so the link works
if claims[0].get('companyId') is None:
    nid = max(c['id'] for c in companies) + 1
    companies.append({**{k: None for k in companies[0]}, 'id': nid, 'fileNo': nid, 'name': claims[0]['companyName'], 'assignedTo': 2, 'status': 'STATEMENT', 'site': 'BHAVNAGAR'})
    claims[0]['companyId'] = nid
# challans: a few demo cells for current month
challans = []
ym = today.strftime('%Y-%m')
for c in random.sample(active, 25):
    for it in ['PF_CHALLAN','ESIC_CHALLAN','PT','ER_1','PF_RECEIPT','ESIC_RECEIPT']:
        challans.append(dict(companyId=c['id'], month=ym, item=it, status=random.choice(['OK','OK','PENDING'])))
# DEMO ONLY: register company column is masked (ABCD on every row) -> spread across active companies
for i, r in enumerate(reg_rows):
    r['companyId'] = active[(i * 11) % len(active)]['id']; r['party'] = None
# demo employees
sched = [dict(user=G2U[r['task_group']], metric=r['metric'], weekday=r['weekday']) for r in json.load(open(SCHED)) if r['task_group'] in G2U]
users = [dict(id=1, name='Admin (Owner)', role='admin', active=True)] + [dict(id=i + 2, name=n, role='employee', active=True) for i, n in enumerate(USER_NAMES)]
FH = {
 'company': {'fileNo':'FILE NO','assignedTo':'ASSIGNED TO','fileLocation':'FILE','letterStatus':'LET','dscToken':'DSC','status':'STATUS','name':'Name of Company','fileRemark':'REMKS','pmvbry':'PMVBRY','contactPerson':'CONTACT PERSON','site':'SITE','pf':'PF','pfLock':'LOCK NO LOCK','esic':'ESIC','pt':'PT','factory':'FACTORY','er1':'ER-1','cFee':'C FEE','weeklyOff':'W/O','hp':'HP','employees':'EMPLOYEES','stability':'STABILITY','validUpTo':'VALID UP TO','esign':'ESIGN STATUS','dsc':'DSC STATUS','dscValidOn':'DSC VALID','instruction':'INSTRUCTION','email':'MAIL ID','documents':'DOC','form5':'FORM 5','specimenCard':'SPE.CARD','authorityName':'NAME OF AUTHORITY','designation':'DESIG.'},
}
DESC = {'assignedTo':'The staff member who looks after this company. Replaces the T1 to T8 task groups of the Excel sheet. Only this person (and the owner) can see the company.','fileNo':'Your own file number for the company. It can be changed; it must be unique.','fileLocation':'Where the physical company file is: IN (our office) or OUT.','letterStatus':'Whether the authorisation letter has come IN to the office.','dscToken':'Where the DSC token is: IN (our office) or OUT with the company.','pfLock':'Whether the PF account is locked. Locked accounts cannot file until unlocked.','cFee':'Whether the compliance fee is collected. Notes such as letter or affidavit are kept here.','weeklyOff':'The company weekly off day (W/O). Tasks are not planned on this day.','hp':'Horse power sanctioned on the factory licence.','employees':'Number of workers allowed on the factory licence.','stability':'Stability certificate year of the factory.','validUpTo':'Year until which the factory licence is valid.','pmvbry':'PM Viksit Bharat Rozgar Yojana status.','er1':'ER-1 (employer return) status.','form5':'Form 5 for the DSC / eSign registration.','specimenCard':'Specimen signature card of the authorised signatory.','dscValidOn':'Date the DSC token expires.','followUpOn':'Next date to follow up on DSC or eSign.'}
fh = [dict(entity='company', field=f, label=l, description=DESC.get(f, '')) for f, l in FH['company'].items()]
out = dict(version=2, lookups={k: dict(name=NAMES[k], options=v) for k, v in L.items()}, users=users, companies=companies, register=reg_rows, tasks=tasks, claims=claims,
           challans=challans, notes=[], schedule=sched, fieldHelp=fh)
json.dump(out, open(OUT, 'w'), indent=0, ensure_ascii=False)
print('companies', len(companies), 'register', len(reg_rows), 'tasks', len(tasks), 'claims', len(claims), 'schedule', len(sched))
print('auto-created options:', {k: v[:8] for k, v in created.items()})
