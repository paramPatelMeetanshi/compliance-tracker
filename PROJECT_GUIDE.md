# Compliance Tracker — Beginner's Guide

Welcome! This guide explains what **Compliance Tracker** does, how data moves through the app (from forms to the database), what every dashboard chart/table means, and all the industry and technical terms used in the project.

---

## 1. What Is This Project About?

In plain words, **Compliance Tracker** is a web app for a **labour & statutory compliance consultancy** (handling client companies around Bhavnagar, India).

Previously, the team tracked everything in a giant 37-column Excel file (`Tracker.xlsx`). This app replaces that spreadsheet with a clean web dashboard so the **Owner** and **Staff (Employees)** can manage:
- **Client companies** (698+ companies, their registrations, contacts, and licences)
- **Compliance & KYC jobs** (Returns, UAN, TIC, E-Nomination, PF KYC)
- **Employee PF Claims & Complaints** (settlements, advances, bank updates)
- **Monthly Challans** (PF, ESIC, and P.Tax payment checklists)
- **DSC & eSign tracking** (digital signature expiry dates and follow-up calls)
- **Inward / Outward Register** (tracking physical files, letters, DSC tokens, and courier costs)

### How the App Is Built (Tech Stack)
- **Frontend (`client/`)**: Built with **React** and **Vite**. This is everything you see in the browser (`client/src/pages/*.jsx`).
- **Backend (`server/` & `api/`)**: Built with **Node.js** and **Express** (`server/app.js`). It handles security, business rules, approvals, and saving data.
- **Database (`server/store.js`)**:
  - **On your computer (local)**: Saves everything into a single JSON file (`server/db.json`).
  - **On Vercel (cloud)**: Saves everything into **Upstash Redis** (because Vercel servers don't have a permanent hard drive).
  - **Starting data (`server/seed.json`)**: Created from the original Excel workbook using `tools/extract.py`.

---

## 2. How the App Flows (Step-by-Step)

### Step 1: Passcode Gate (Optional)
If `DEMO_PASSCODE` is set on the server, visitors first see a lock screen (`Gate.jsx`) asking for the demo passcode before they can enter.

### Step 2: Sign In as Owner or Employee
On the login screen (`App.jsx`), you pick a user:
- **Owner (`Admin (Owner)`, role: `admin`)**: Sees **all** companies, all settings (`Masters`, `Users & access`), and can edit anything immediately.
- **Employees (`Chirag`, `Hardik`, `Bina`, `Jigar`, `Malav`, role: `employee`)**: Only see the companies assigned to them.

### Step 3: The "Maker–Checker" Approval Flow
This is the most important workflow in the app (implemented in `mutate()` inside `server/app.js`):

1. **If the Owner submits a form**:
   - The change is saved **immediately** to the database.
   - It is recorded in the **Activity log**.
2. **If an Employee submits a form**:
   - It does **not** change the live data right away.
   - Instead, the server creates a **Pending Request** (HTTP `202 Accepted`) showing *Before → After* values.
   - The Owner gets a **Bell notification** (`Bell.jsx`), and the item shows an amber **"Sent for approval"** badge.
3. **Owner Reviews the Request (`Approvals.jsx`)**:
   - **Approve**: The change is applied to the live database, logged in Activity log, and the employee gets a notification.
   - **Reject**: Nothing changes in the database; the employee is notified with the Owner's optional rejection reason.
   - **Cancel**: An employee can cancel their own pending request before the Owner reviews it.

---

## 3. Which Data Comes From Which Form?

Every form in the app sends data to a specific backend API endpoint in `server/app.js`:

| Page & Form | What You Enter in the Form | Where It Goes (API) | What It Updates |
| :--- | :--- | :--- | :--- |
| **Companies → Add / Edit Company** (`Companies.jsx` → `Profile` modal) | **6 tabs of fields:**<br>• **Basic**: File no., Company name, Assigned to, Status, Site, Contact person, Email, Weekly off, C Fee, Instruction<br>• **Registrations**: PF, PF Lock, ESIC, PT, Factory, ER-1, PMVBRY<br>• **Factory licence**: HP, Employees, Stability, Valid up to<br>• **eSign & DSC**: eSign status, DSC status, DSC valid date, Authority name, Designation, Follow-up date & note<br>• **Documents**: Documents, Form 5, Specimen card<br>• **File location**: File, Letter, DSC token, File remark | `POST /api/companies` (Owner only)<br>`PATCH /api/companies/:id` | Creates a new company or updates an existing company's master record (or creates an approval request if edited by an employee). |
| **DSC & eSign → Follow up** (`Dsc.jsx` → `FollowUp` modal) | Follow-up date, DSC valid until date, eSign status, DSC status, Remarks | `PATCH /api/companies/:id` | Updates the company's DSC/eSign status, expiry date, and follow-up notes. |
| **Compliance / KYC → Add job / Mark done** (`Work.jsx`) | Date, Company, Work type (e.g., Return, UAN, TIC), Status, Employee/work details, Due date (optional — auto-calculated if left blank) | `POST /api/tasks`<br>`PATCH /api/tasks/:id` | Adds a compliance job or marks it `DONE` (which auto-fills the `done` date). |
| **Claims & complaints → Add claim / Mark done** (`Work.jsx`) | Date, Company, Work type (e.g., MB, Bank Update, Settle), Status, Employee name, UAN, Mobile, UAN password (Owner only), PF/advance (₹), Pension (₹), Due date (optional) | `POST /api/claims`<br>`PATCH /api/claims/:id` | Adds a PF claim or marks it `SETTLE`. (Note: `uanPassword` is hidden from employees when reading claims.) |
| **Monthly challans → Grid dropdowns** (`Challans.jsx`) | Select `OK`, `Pending`, or `NA` in any cell for a Company + Month + Challan item (PF Challan, PF Receipt, ESIC Challan, ESIC Receipt, P.Tax, PMRPY, PMGKY/ABRY) | `PUT /api/challans` | Updates the monthly compliance checklist for that company and month. |
| **Inward / Outward → New entry** (`Register.jsx`) | Date, Direction (`Inward` or `Outward`), Company (or external Party name), Details (e.g., DSC token, Letter), Sent to / received by, Docket no., Courier price (₹), plus checkbox **"Also update the company's file / DSC token location"** | `POST /api/register` | Adds a physical/courier log entry. If the checkbox is ticked, it also automatically updates the company's `dscToken` (if details mention "DSC") or `fileLocation` to `IN` or `OUT`. |
| **Masters** (`Masters.jsx`, Owner only) | • **Dropdown lists**: Add/rename options, change colour, set "Counts as" flag, set time limit (days), toggle On/Off<br>• **Field labels**: Rename columns & edit `ⓘ` tooltip descriptions<br>• **Weekly schedule**: Tick checkboxes for Staff × Work × Day (Mon–Sun) | `POST/PATCH /api/lookups/...`<br>`PATCH /api/fieldhelp/...`<br>`POST /api/schedule/toggle` | Controls every dropdown, tooltip, SLA deadline, and scheduled day across the entire app. |
| **Users & access / Bulk Assign** (`Users.jsx`, `Companies.jsx`, Owner only) | Add new employee, toggle active status, select companies to assign, or "Move all" companies from one employee to another | `POST/PATCH /api/admin/users`<br>`POST /api/admin/assign`<br>`POST /api/admin/reassign` | Controls who can log in and which employee owns which companies. |

---

## 4. All Charts, Summary Grids & Visuals Explained

Instead of traditional pie or bar charts, this app recreates the Excel workbook's `CHART` sheet as **interactive alert cards, live summary tables, and timelines** where every number is clickable.

### A. Dashboard Alert Cards (`Dashboard.jsx`)
At the top of the Dashboard, 5 summary cards highlight urgent items:
1. **DSC expiring this month** *(Amber)*: Active, named companies whose DSC expires on or before the end of the current month.
2. **eSign and DSC both not active** *(Red)*: Active, named companies where *neither* eSign nor DSC is Active/Closed/NA (meaning the company cannot file online).
3. **Overdue compliance jobs** *(Red)*: Pending compliance tasks past their due date (`delayDays > 0`).
4. **Overdue claims** *(Blue)*: Pending claims past their due date (`delayDays > 0`).
5. **Changes waiting for your approval** *(Amber/Blue)*: Number of pending requests waiting for the Owner.

*Clicking any card takes you directly to that filtered list.*

### B. "Pending work by staff member" Matrix (`Dashboard.jsx` & `server/metrics.js`)
This is the main chart/grid of the app.
- **Columns**: One column per active employee (plus **Unassigned** for the Owner, and **Total**).
- **Days column**: The default SLA (time limit in days) for that type of work.
- **Highlighted cells (yellow/amber tint)**: Means that task is **Scheduled for today** for that employee in `Masters → Weekly schedule`.
- **Rows (grouped into 6 sections)**:
  1. **Company**: Total active companies, breakdown by Company Status (`Statement`, `Call Karva`, `Closed`, `NA`), and count of companies with active registrations (`PF`, `ESIC`, `PTAX`, `Factory`, `ER-1`).
  2. **Compliance / KYC pending**: Count of open tasks grouped by work type (`Return`, `UAN`, `TIC`, `E-Nomination`, etc.).
  3. **Claims pending**: Count of open claims grouped by claim type (`MB`, `Bank Update`, `Settle`, `19 & 10C Online`, etc.).
  4. **eSign**: Non-closed companies grouped by eSign status (`Active`, `Pending`, `Register`, `Letter`, `Upload`, `Reject`, `Expired`).
  5. **DSC**: Non-closed companies grouped by DSC status.
  6. **Documents pending**: Non-closed companies waiting on `Documents`, `Form 5`, or `Specimen card`.

### C. Today Page (`Today.jsx`)
- **Planned for Today Cards**: Reads today's weekday (Mon–Sun) and shows big number cards for each work type scheduled for the selected staff member today. Shows `✓` if 0 items are pending.
- **Overdue Table**: Lists all overdue compliance jobs and claims for that staff member, sorted by most days late (`Late by X days`), with a quick **Mark done** button.

### D. Pending by Company Report (`Reports.jsx`)
- A sortable, printable, Excel-exportable table of active companies that still have open work (sorted by highest total pending items first).
- Shows **Pending jobs** (with breakdown by type), **Pending claims** (with breakdown by type), **Documents pending** chips, and **eSign / DSC** status chips.

### E. Approval Timeline (`Approvals.jsx`)
Each change request displays a visual 2-step timeline:
- Step 1: **Sent by [Employee]** (with timestamp)
- Step 2: **Waiting for the owner** / **Approved by Owner** / **Rejected by Owner** / **Cancelled by the sender**.

---

## 5. Terminology Glossary

### A. Indian Statutory & Labour Compliance Terms
| Term | Full Form / Meaning |
| :--- | :--- |
| **PF / EPF** | **Provident Fund / Employees' Provident Fund** — Mandatory retirement savings scheme managed by EPFO. |
| **PF Lock (`LOCK NO LOCK`)** | Whether a company's PF employer account is locked. Locked accounts cannot file returns until unlocked. |
| **ESIC** | **Employees' State Insurance Corporation** — Health & medical insurance scheme for workers. |
| **PT / P.Tax / PTAX** | **Professional Tax** — State-level tax deducted from salaries and paid monthly. |
| **Factory Licence** | Permit under the Factories Act. Tracks **HP** (sanctioned Horse Power), **Employees** (worker limit), **Stability** (building stability certificate year), and **Valid up to** (expiry year). |
| **ER-1** | **Employer Return 1** — Periodic return filed under the Employment Exchanges Act. |
| **PMVBRY / PMRPY / PMGKY / ABRY** | Government employment subsidy schemes (e.g., *PM Viksit Bharat Rozgar Yojana*, *PM Rojgar Protsahan Yojana*, *PM Garib Kalyan Yojana* / *Atmanirbhar Bharat Rojgar Yojana*). |
| **DSC** | **Digital Signature Certificate** — A physical USB token used to digitally sign government filings. Tracks both status (`Active`, `Expired`, etc.), expiry date (**DSC Valid**), and physical location (**DSC Token**: `IN` office or `OUT` with client). |
| **eSign** | Aadhaar-based electronic signature used on the EPFO portal. |
| **UAN** | **Universal Account Number** — 12-digit permanent PF number assigned to an individual employee. |
| **TIC** | **Temporary Identification Certificate** — Temporary ESIC registration card for a newly joined worker. |
| **E-Nomination** | Online submission of family/nominee details in an employee's PF account. |
| **Form 5 & Specimen Card (`SPE.CARD`)** | **Form 5** (authorisation/registration form for DSC/eSign) and **Specimen Card** (signature specimen of the company's authorised person). |
| **Claim Types (`MB`, `19 & 10C Online`, `PF Advance`, `Pension`, `5IF`)** | Types of EPF withdrawals/claims: **Form 19** (final PF settlement), **Form 10C** (pension withdrawal), **PF Advance** (partial withdrawal), **5IF** (EDLI insurance claim). |
| **Challan & Receipt** | **Challan** is the monthly payment slip generated for PF/ESIC/PT; **Receipt** is the bank payment confirmation after paying it. |
| **Inward / Outward & Docket No.** | **Inward** = documents/tokens received at the office; **Outward** = documents/tokens sent out. **Docket no.** is the courier tracking number. |
| **Company Status (`Statement`, `Call Karva`)** | **Statement** = active regular filing client; **Call Karva** = Gujarati/Hindi for *"need to call"* (follow-up needed). |
| **C Fee / W/O / LET** | **C Fee** = Compliance fee collected (or notes like *Affidavit*/*Letter*); **W/O** = Weekly Off day (e.g., Sunday); **LET** = Authorisation letter `IN`/`OUT`. |

### B. App & Technical Terms
| Term | Meaning in This Project |
| :--- | :--- |
| **Masters / Lookups** | The central dropdown lists (`db.lookups`). Editing a list in **Masters** updates every dropdown and filter across the app. |
| **Flag (`active`, `pending`, `done`, `closed`, `na`)** | Hidden rule tag on each dropdown option. Business logic in `server/rules.js` checks the *flag* instead of the text label, so you can rename labels without breaking Dashboard counts. |
| **Time limit (`days`) / Delay (`delayDays`)** | Default SLA days for a work type. Used to auto-calculate `Due date = Entry date + days`. **Delay** is how many days past the due date an open item is. |
| **Maker–Checker (Approval Request)** | Security workflow where employees (*makers*) propose changes, and the Owner (*checker*) approves or rejects them before they become live. |
| **Audit / Activity Log** | Permanent history of who changed what (with before/after values), requests, approvals, rejections, sign-ins/outs, Excel exports, and blocked attempts. |
| **Seed (`seed.json`) vs Live DB** | `seed.json` is the starting demo dataset extracted from Excel; `db.json` (local) or Upstash Redis (Vercel) stores live changes made in the app. |

