# Compliance Tracker – clickable prototype (React + Node)

Built from the client's real `Tracker.xlsx`. React (Vite) front-end, Node/Express API.

## Run locally

```bash
cd prototype
npm install                      # API dependencies
npm run build                    # installs + builds the React client into client/dist
npm start                        # http://localhost:4000  (also on your LAN IP)
```
Data is stored in `server/db.json`. Owner → sidebar → **Reset demo data** restores the starting data.

## Deploy to Vercel (Hobby / free)

Vercel has no writable disk, so on Vercel the app stores its data in a free **Upstash Redis** database. Locally it keeps using the JSON file. Nothing in the code changes between the two.

1. Install and sign in (one time): `npm i -g vercel` then `vercel login` (Node 22 is selected automatically from `package.json`)
2. From the `prototype/` folder: `vercel` (accept the defaults; it reads `vercel.json`)
3. In the Vercel dashboard open the project → **Storage** → **Create / Connect** → choose **Upstash Redis** (free plan) → connect it to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
4. Project → **Settings → Environment Variables**: add `DEMO_PASSCODE` = a passcode of your choice (Production). **Do this before sharing the link.**
5. `vercel --prod` and share the URL plus the passcode.

On the first request the empty database is filled from `server/seed.json`. Use **Reset demo data** to restore it later.

Good to know
- **Passcode:** the data contains real contact names and e-mail addresses from the client's workbook. The passcode screen stops casual visitors; there is still no per-user password in the prototype. Do not share the link or the passcode widely.
- **Hobby plan terms:** Vercel Hobby is for personal, non-commercial use. A client pitch demo is a grey area; for anything beyond a short demo use a Pro plan or another host.
- **Limits:** the free Upstash plan caps the number of commands and the size of one value (about 1 MB). The largest collection (companies) is about 500 KB; the history collections are trimmed automatically to stay under the limit. Every API call costs a command, and an open tab checks for notifications once a minute (only while visible). Check Upstash's current free-plan quota before a long demo with many people. Vercel functions on Hobby time out after 10 s.
- **If you forget to connect Redis:** the app shows a "One setup step left" screen instead of failing silently.
- Concurrent edits from two people at the exact same moment: the last write wins (acceptable for a demo, not for production).

## What changed in this version

- **Task groups T1–T8 are now users.** Each company is assigned to one person; an employee sees only their own companies. Dashboard columns, Today, schedule and filters use people.
- **Approvals.** Every change an employee makes (company edit, DSC follow-up, add/mark-done jobs and claims, register entries, challan cells) is saved as a *request*. It only takes effect when the owner approves it. Rejected or cancelled requests change nothing. Owner changes apply at once.
- **Notifications.** The bell tells the owner about every request, and tells the employee when a request is approved or rejected.
- **Tracking.** *Approvals* shows each request and its status (employee: "My requests"). *Activity log* lists every change, request and decision with before/after values and can be exported. Each company has a **History** tab.
- Dates show as `11 Nov 2026`. File no. is an editable unique field (the real key is an internal ID) and sits after Company. The Companies table has a **Columns** picker. DSC & eSign has an **All** tab. Monthly challans has *all companies · one month* and *one company · 12 months*. Company-wise pending has filters for every column.

## Real data vs demo data

| Real, from the workbook | Demo only |
|---|---|
| 698 companies (statuses, PF/ESIC/PT, eSign/DSC, dates, contacts), 1,094 register entries, weekday schedule, time limits | Company names (618 are masked "GGG" in the workbook, so distinct names were generated); the register's company column (masked "ABCD", spread across companies); 60 sample jobs and 20 sample claims; users Chirag, Hardik, Bina, Jigar, Malav (T1–T5 mapped to one person each) |

Rebuild the seed: `python3 tools/extract.py ../requirment/Tracker.xlsx server/seed.json ../docs/superpowers/specs/data/weekly_schedule.json` (needs `openpyxl`).

## Suggested 10-minute demo

1. **Owner → Dashboard**: the CHART sheet, live; columns are people; click a number.
2. **Companies**: Columns picker, Filters, open a company (all tabs, ⓘ hints, History).
3. **Switch to Chirag**: only his companies. Edit a contact → *Send for approval*. Mark a job done → also goes to approval.
4. **Switch to Owner**: bell shows the request → **Approvals** → Approve / Reject (with a reason).
5. **Switch back to Chirag**: bell shows the decision; **Approvals** lists his requests.
6. **Activity log**: the whole trail. **Monthly challans**: switch to *One company · 12 months*. **Company-wise pending**: filter by job type or documents.
7. **Masters**: change a time limit or add a status; it appears in every dropdown.

## Deployment readiness (checked)

Verified here, in a clean copy containing only the files Vercel would receive (no data, workbook or docs):
- `npm install` and `npm run build` succeed with `NODE_ENV=production`; the client builds to `client/dist`.
- `api/index.js` exports the Express app as a function handler; with `VERCEL=1` and a Redis connection it seeds an empty store, applies passcode, approval and notification flows, and persists across process restarts (tested against a mock of the Upstash REST API).
- Without Redis on Vercel it answers with a clear 503 "connect storage" message.

Not verifiable without your Vercel account (check on the first deploy): that Vercel keeps the original `/api/...` path on the rewrite in `vercel.json`, and that the real Upstash database accepts the first seeding request. If a path problem appears, rename `api/index.js` to `api/[...slug].js` and delete the first rewrite.

## Assigning companies to people

Owner only. Three ways, all logged and the people involved get a notification:
- **Users & access → Assign companies** next to a person: opens Companies filtered to *Unassigned* with that person pre-selected. Tick companies (or "Select all N in this list"), press **Assign**.
- **Companies → Assign to staff**: same bar for any filter (for example everything of one person, to hand it over).
- **Inside one company** → *Assigned to*. And **Users → Move all** hands a person's whole list to someone else (when someone leaves).

## What the Activity log records

Every change the owner makes; every request an employee sends, and its approval, rejection or cancellation; assignments (with before and after for every company); changes to Masters, field names, the weekly schedule and users; **sign-ins and sign-outs** (with IP and browser); **Excel exports**; **blocked attempts** (an employee trying something only the owner may do); and a demo reset. Employees see only their own entries and those about their own companies. The owner sees everything and can export the log.

Not recorded: plain viewing of screens, and wrong-passcode attempts (logging those would let anyone fill the log). The log keeps the latest 1,500 entries so it stays within the free database limit; export it before it rolls over if you need a longer record.

## Putting the code in a Git repository (for Vercel)

- Upload **only the `prototype/` folder**, as the repository root (run `git init` inside `prototype/`). Then Vercel needs no extra settings.
- **Never upload `requirment/`** (the client's real workbook). A `.gitignore` in the parent folder blocks it.
- Make the repository **private**. `server/seed.json` is needed at runtime but contains real names and e-mail addresses from the workbook. Git keeps history forever, so decide this before the first push.
- No repository at all is also fine: run `vercel` inside `prototype/` and it uploads the folder directly, honouring `.vercelignore`.
# compliance-tracker
