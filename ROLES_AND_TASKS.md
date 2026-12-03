# Admin (Owner) vs Employee — Roles & Tasks Guide

This document lists **every task** that the **Admin (Owner)** and **Employees** can do in the Compliance Tracker app, based on the actual permissions in the code.

---

## 1. Quick Comparison

| Feature | Admin (Owner) | Employee |
| :--- | :--- | :--- |
| **Companies visible** | **All** companies (including unassigned ones) | **Only** companies assigned to them |
| **Saving forms & changes** | Saved **immediately** to the live database | Saved as a **Pending Request** (waits for Owner approval) |
| **Add new company** | Yes | No |
| **Assign / reassign companies** | Yes | No |
| **Approve / reject requests** | Yes | No (can only **cancel** their own pending requests) |
| **See UAN passwords on claims** | Yes | No (hidden by the server) |
| **See unlinked Register entries** | Yes (entries without a company) | No (only sees entries for their own companies) |
| **Masters (dropdowns, labels, weekly schedule)** | Yes (full access) | No (hidden from sidebar) |
| **Users & access (add/disable staff)** | Yes (full access) | No (hidden from sidebar) |
| **Reset demo data** | Yes | No |

---

## 2. All Tasks the Admin (Owner) Can Do

The Owner has full control over all data, staff, approvals, and settings.

### A. Dashboard & Daily Monitoring
- **Dashboard (`Dashboard.jsx`)**:
  - View alert cards across **all** companies (DSC expiring this month, eSign & DSC both inactive, overdue compliance jobs, overdue claims, and changes waiting for approval).
  - View the full **"Pending work by staff member"** grid across every employee + **Unassigned** companies + **Total**.
  - Click any number to jump straight to that filtered list.
- **Today (`Today.jsx`)**:
  - Switch between any employee's name to see what is scheduled for them today and what is overdue.
  - Click **Mark done** on any overdue job or claim (applies immediately).

### B. Companies & Staff Assignment
- **Companies (`Companies.jsx`)**:
  - **Add a new company** (`+ Add company` button) with all 6 tabs of details (Basic, Registrations, Factory licence, eSign & DSC, Documents, File location).
  - **Edit any company** — changes save immediately.
  - **Assign companies to staff** in 3 ways:
    1. Inside a company's **Basic** tab (`Assigned to` dropdown).
    2. Using **Assign to staff** bulk bar on the Companies page (tick multiple companies or "Select all in this list" and assign or unassign).
    3. From **Users & access → Assign companies** (pre-filters to unassigned companies).
  - Export filtered company lists to Excel/CSV.

### C. Compliance / KYC, Claims, Challans, DSC & Register
- **Compliance / KYC & Claims (`Work.jsx`)**:
  - Add new compliance jobs or PF claims for **any** company (saves immediately).
  - View and enter **UAN passwords** on claims.
  - Click **Mark done** on any pending job or claim (saves immediately).
  - Export jobs/claims to Excel/CSV.
- **Monthly challans (`Challans.jsx`)**:
  - Update any company's monthly PF, ESIC, P.Tax, PMRPY, or PMGKY/ABRY status (`OK`, `Pending`, `NA`) — applies immediately.
  - View both *All companies · one month* and *One company · 12 months* (Financial Year).
- **DSC & eSign (`Dsc.jsx`)**:
  - View expiring, expired, rejected, or inactive DSC/eSign companies across the whole firm.
  - Log **Follow up** dates, remarks, and updated DSC expiry dates (saves immediately).
- **Inward / Outward Register (`Register.jsx`)**:
  - Log incoming/outgoing files, letters, DSC tokens, and courier costs for any company or external party (saves immediately).
  - View older/unlinked register entries that don't belong to a specific company.

### D. Approvals & Audit (Maker–Checker)
- **Approvals (`Approvals.jsx`)**:
  - Review every pending change request sent by employees, with a **Before → After** table and context facts.
  - **Approve** individual requests or **Approve selected** in bulk (applies the change to live data and notifies the employee).
  - **Reject** requests with an optional reason (nothing changes in live data; employee sees the reason).
- **Activity log (`Activity.jsx`)**:
  - View the complete audit trail of **everyone's** changes, requests, approvals, rejections, logins/logouts (with IP & device), Excel exports, and blocked attempts (`403`).
  - Export the activity log to Excel/CSV.
- **Pending by company report (`Reports.jsx`)**:
  - View, filter, print, and export open work across all active companies.

### E. Owner-Only Settings & System Actions
- **Masters (`Masters.jsx`)**:
  - **Dropdown lists**: Add new options, rename labels, change chip colours, set business-rule flags (`active`, `pending`, `done`, `closed`, `na`), set SLA time limits (`days`), or turn options On/Off.
  - **Field labels & descriptions**: Rename column/form labels and edit `ⓘ` tooltip descriptions.
  - **Weekly schedule**: Tick which staff member handles which work metric on each day (Mon–Sun).
- **Users & access (`Users.jsx`)**:
  - Add new employees.
  - Activate or deactivate employee accounts.
  - **Move all** companies from one employee (or Unassigned) to another employee.
- **Reset demo data (`App.jsx` sidebar)**:
  - Reset the database back to the starting seed data (`POST /api/reset`).

---

## 3. All Tasks Employees Can Do

Employees do the **day-to-day compliance work** for the companies assigned to them. Every edit or new entry they submit goes to the Owner for approval first.

### A. Dashboard & Daily Work
- **Dashboard (`Dashboard.jsx`)**:
  - View alert cards and the **"Pending work by staff member"** table for **their own assigned companies only**.
  - See their own pending approval request count.
- **Today (`Today.jsx`)**:
  - See the work scheduled for **them** on today's weekday.
  - See their own overdue compliance jobs and claims, and click **Mark done** (sends a request for approval).

### B. Assigned Companies
- **Companies (`Companies.jsx`)**:
  - View, search, filter, and export **only** the companies assigned to them.
  - Open any assigned company and edit its details (Basic, Registrations, Factory licence, eSign & DSC, Documents, File location) → clicks **Send for approval**.
  - View a company's **Work** and **History** tabs.
  - *(Cannot add new companies or change `Assigned to`.)*

### C. Compliance / KYC, Claims, Challans, DSC & Register
- **Compliance / KYC (`Work.jsx`)**:
  - Add a new compliance job for an assigned company → **Send for approval**.
  - Click **Mark done** on a pending job → **Send for approval**.
  - Filter and export their own jobs to Excel/CSV.
- **Claims & complaints (`Work.jsx`)**:
  - Add a new PF claim for an assigned company → **Send for approval**.
  - Click **Mark done** on a pending claim → **Send for approval**.
  - *(Cannot view or enter `UAN password`.)*
- **Monthly challans (`Challans.jsx`)**:
  - Update monthly PF/ESIC/P.Tax cells for their assigned companies → **Sent for approval** (cells show an amber outline until approved).
- **DSC & eSign (`Dsc.jsx`)**:
  - Track expiring/inactive DSC & eSign for their assigned companies.
  - Click **Follow up** to log call notes, follow-up dates, or renewed DSC dates → **Send for approval**.
- **Inward / Outward Register (`Register.jsx`)**:
  - Add a new inward/outward entry for an assigned company (or a non-client party) and optionally tick **"Also update the company's file / DSC token location"** → **Send for approval**.
  - View register entries linked to their assigned companies.

### D. Tracking Their Requests & Activity
- **Approvals / My Requests (`Approvals.jsx`)**:
  - View all requests **they** sent, separated into *Waiting*, *Approved*, *Rejected*, *Cancelled*, and *All*.
  - See whether the Owner approved or rejected each request (including any rejection reason).
  - **Cancel** their own request while it is still *Waiting* (`pending`).
- **Notifications (`Bell.jsx`)**:
  - Receive notifications when companies are assigned/unassigned to them, or when their requests are approved or rejected.
- **Activity log (`Activity.jsx`)**:
  - View their own activity and changes related to their assigned companies.
- **Pending by company report (`Reports.jsx`)**:
  - View, filter, print, and export open work for their assigned companies.

---

## 4. How Both Roles Work Together (Typical Workflow)

1. **Owner** opens **Users & access** or **Companies** and assigns 50 companies to **Chirag** (an employee).
2. **Chirag** gets a bell notification, opens **Today** or **DSC & eSign**, calls a client, and submits a **Follow up** (or marks a compliance job **Done**).
3. The app saves Chirag's update as a **Pending Request** (live data does not change yet) and notifies the **Owner**.
4. **Owner** opens **Approvals**, checks the **Before → After** table, and clicks **Approve** (or **Reject** with a reason).
5. The change goes **live**, gets logged in **Activity log**, and **Chirag** gets a bell notification with the decision.

