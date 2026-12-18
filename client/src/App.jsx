import { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutDashboard, CalendarCheck, Building2, ClipboardCheck, ReceiptText, HandCoins, Mailbox, FileBarChart, UserCheck, SlidersHorizontal, Users as UsersIcon, LogOut, ShieldCheck, RotateCcw, ListChecks, History, StickyNote } from 'lucide-react';
import { api, setUser, getPass } from './api.js';
import { Ctx } from './ctx.js';
import { Chip } from './components/ui.jsx';
import Bell from './components/Bell.jsx';
import Gate from './components/Gate.jsx';
import Approvals from './pages/Approvals.jsx';
import Activity from './pages/Activity.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Today from './pages/Today.jsx';
import Companies from './pages/Companies.jsx';
import Work from './pages/Work.jsx';
import Notes from './pages/Notes.jsx';
import Challans from './pages/Challans.jsx';
import Register from './pages/Register.jsx';
import Reports from './pages/Reports.jsx';
import StaffReports from './pages/StaffReports.jsx';
import Masters from './pages/Masters.jsx';
import Users from './pages/Users.jsx';

const NAV = [
  ['Home', [['dashboard', 'Dashboard', LayoutDashboard], ['today', 'Today', CalendarCheck]]],
  ['Clients', [['companies', 'Companies', Building2]]],
  ['Work', [['tasks', 'KYC', ClipboardCheck], ['challans', 'Compliance', ReceiptText], ['claims', 'Claims & complaints', HandCoins], ['notes', 'Notes & reminders', StickyNote]]],
  ['Register', [['register', 'Inward / Outward', Mailbox]]],
  ['Reports', [['report', 'Company Working Report', FileBarChart], ['staffReport', 'Staff Working Report', UserCheck]]],
  ['Review', [['approvals', 'Approvals', ListChecks], ['activity', 'Activity log', History]]],
  ['Settings', [['masters', 'Masters', SlidersHorizontal], ['users', 'Users & access', UsersIcon]]],
];
const PAGES = { approvals: Approvals, activity: Activity, dashboard: Dashboard, today: Today, companies: Companies, tasks: (p) => <Work kind="tasks" {...p} />, claims: (p) => <Work kind="claims" {...p} />, notes: Notes, challans: Challans, register: Register, report: Reports, staffReport: StaffReports, masters: Masters, users: Users };
const TITLES = { approvals: ['Approvals', 'Changes waiting for the owner, and what happened to each one.'], activity: ['Activity log', 'Who changed what, and when.'], dashboard: ['Dashboard', 'Pending work for each staff member. Click any number to see the list.'], today: ['Today', 'What to do today.'], companies: ['Companies', 'Every client company in one place.'], tasks: ['KYC', 'UAN & TIC, PF KYC, TIC update and E-Nomination jobs.'], claims: ['Claims & complaints', 'Employee PF claims with due dates.'], notes: ['Notes & reminders', 'Calls, notices, inspections, misc work and new company inquiries.'], challans: ['Compliance', 'Monthly returns & receipts checklist (PF, ESIC, PT, ER-1).'], register: ['Inward / Outward', 'Documents, DSC tokens and letters coming in and going out.'], report: ['Company Working Report', 'Done and pending work across KYC, Compliance, Claims, DSC/eSign, and Fees.'], staffReport: ['Staff Working Report', 'Daily, monthly, quarterly, half-yearly and yearly work by staff across all modules.'], masters: ['Masters', 'Every dropdown, status and time limit in the app.'], users: ['Users & access', 'Who can see which companies.'] };

function Login({ onPick }) {
  const [users, setUsers] = useState([]);
  useEffect(() => { api.get('/users').then(setUsers); }, []);
  return (
    <div className="login">
      <div className="hero">
        <div className="brand"><i><ShieldCheck size={20} /></i>Compliance Tracker</div>
        <h1>All your companies, one clear screen.</h1>
        <p>PF, ESIC, PT, DSC and claims for every client. No more scrolling through a 37-column Excel sheet.</p>
      </div>
      <div className="pick">
        <h2>Sign in as</h2>
        <p className="muted" style={{ margin: 0 }}>Demo: pick a person to see what they can see.</p>
        {users.map((u) => (
          <button key={u.id} className="ucard" onClick={() => onPick(u.id)}>
            <div className="avatar">{u.name[0]}</div>
            <div><b>{u.name}</b><span className="muted">{u.role === 'admin' ? 'Owner. Sees every company and all settings.' : 'Employee. Sees only the companies assigned to them.'}</span></div>
          </button>))}
      </div>
    </div>
  );
}

export default function App() {
  const [uid, setUid] = useState(localStorage.getItem('uid'));
  const [meta, setMeta] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [nav, setNav] = useState({ page: 'dashboard', params: {} });
  const [toast, setToast] = useState(null);
  const [badge, setBadge] = useState(0);
  const [badges, setBadges] = useState({ unread: 0, pending: 0 });
  const [gate, setGate] = useState(null); // null = checking, otherwise { required, ok }

  useEffect(() => { fetch('/api/gate').then((r) => r.json()).then((g) => setGate({ required: g.required, ok: !g.required || !!getPass(), storageMissing: g.storageMissing })).catch(() => setGate({ required: false, ok: true })); }, []);
  const refreshBadges = useCallback(() => api.get('/badges').then(setBadges).catch(() => {}), []);
  useEffect(() => { if (!uid) return undefined; refreshBadges(); const t = setInterval(() => { if (document.visibilityState === 'visible') refreshBadges(); }, 60000); const v = () => document.visibilityState === 'visible' && refreshBadges(); document.addEventListener('visibilitychange', v); return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); }; }, [uid, refreshBadges]);
  const reloadMeta = useCallback(() => api.get('/meta').then(setMeta), []);
  const reloadCompanies = useCallback(() => api.get('/companies').then(setCompanies), []);
  useEffect(() => { if (!uid) return; Promise.all([reloadMeta(), reloadCompanies()]).catch(() => { setUser(null); setUid(null); }); }, [uid, reloadMeta, reloadCompanies]);
  useEffect(() => { if (meta) api.get('/dashboard').then((d) => setBadge(d.alerts.overdueTasks + d.alerts.overdueClaims + (d.alerts.overdueNotes || 0))); }, [meta, nav.page]);

  const notify = useCallback((msg, err) => { setToast({ msg, err }); setTimeout(() => setToast(null), 2600); }, []);
  const go = useCallback((page, params = {}) => { setNav({ page, params }); window.scrollTo(0, 0); }, []);
  const ctx = useMemo(() => {
    if (!meta) return null;
    const L = meta.lookups, byId = new Map(companies.map((c) => [c.id, c]));
    const opt = (k, code) => L[k]?.options.find((o) => o.code === code);
    return {
      meta, me: meta.me, companies, byId, go, notify, badges, refreshBadges,
      // after any save: employees' changes go to the owner first, so say so instead of "Saved"
      saved: (res, msg) => { notify(res?.pending ? 'Sent to the owner for approval. It changes once approved.' : res?.unchanged ? 'Nothing was changed.' : msg); refreshBadges(); return !!res?.pending; }, reloadMeta, reloadCompanies, isAdmin: meta.me.role === 'admin', today: meta.today,
      opt, lab: (k, code) => (code ? opt(k, code)?.label || code : '—'),
      opts: (k, keep) => (L[k]?.options || []).filter((o) => o.active || o.code === keep),
      chip: (k, code) => (code ? <Chip color={opt(k, code)?.color || 'gray'}>{opt(k, code)?.label || code}</Chip> : <span className="muted">—</span>),
      cname: (id) => byId.get(id)?.name || (byId.get(id) ? `File #${byId.get(id).fileNo}` : '—'),
      uname: (id) => meta.staff.find((u) => u.id === id)?.name || 'Unassigned',
      help: (field, def) => { const f = meta.fieldHelp.find((x) => x.entity === 'company' && x.field === field); return { label: f?.label || def || field, description: f?.description || '' }; },
    };
  }, [meta, companies, go, notify, badges, refreshBadges, reloadMeta, reloadCompanies]);

  if (!gate) return <div className="content muted">Loading…</div>;
  if (gate.storageMissing) return <div className="login"><div className="hero"><div className="brand"><i><ShieldCheck size={20} /></i>Compliance Tracker</div><h1>One setup step left.</h1><p>No database is connected to this deployment yet.</p></div><div className="pick"><h2>Connect storage</h2><ol style={{ lineHeight: 1.7, paddingLeft: 20 }}><li>Open this project in the Vercel dashboard.</li><li>Go to <b>Storage</b>, add <b>Upstash Redis</b> (free plan) and connect it to the project.</li><li>Redeploy, then reload this page.</li></ol></div></div>;
  if (!gate.ok) return <Gate onOk={() => setGate({ required: true, ok: true })} />;
  if (!uid) return <Login onPick={(id) => { setUser(String(id)); api.post('/session', { event: 'login' }).catch(() => {}); setUid(String(id)); setNav({ page: 'dashboard', params: {} }); }} />;
  if (!ctx) return <div className="content muted">Loading…</div>;
  const Page = PAGES[nav.page]; const [title, sub] = TITLES[nav.page];
  const groups = NAV.map(([g, items]) => [g, items.filter(([k]) => !['masters', 'users'].includes(k) || ctx.isAdmin)]).filter(([, items]) => items.length);
  const hr = new Date().getHours(), greeting = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <Ctx.Provider value={ctx}>
      <div className="shell">
        <aside className="side">
          <div className="brand"><i><ShieldCheck size={20} /></i><span>Compliance Tracker</span></div>
          {groups.map(([g, items]) => (
            <div key={g}><div className="navgroup">{g}</div>{items.map(([k, l, Icon]) => (
              <button key={k} className={`navbtn ${nav.page === k ? 'on' : ''}`} onClick={() => go(k)}><Icon size={19} />{l}{k === 'today' && badge > 0 && <span className="badge num">{badge}</span>}{k === 'approvals' && badges.pending > 0 && <span className="badge num">{badges.pending}</span>}</button>))}</div>
          ))}
          <div className="side-foot">
            {ctx.isAdmin && <button className="btn sm" onClick={async () => { await api.post('/reset'); await Promise.all([reloadMeta(), reloadCompanies()]); notify('Demo data reset.'); }}><RotateCcw size={15} />Reset demo data</button>}
            <button className="btn sm" onClick={async () => { await api.post('/session', { event: 'logout' }).catch(() => {}); setUser(null); setUid(null); setMeta(null); }}><LogOut size={15} />Switch user</button>
          </div>
        </aside>
        <main className="main">
          <header className="topbar">
            <div className="grow" />
            <Bell />
            <div className="me"><div style={{ textAlign: 'right' }}><b>{ctx.me.name}</b><div className="muted" style={{ fontSize: '.8rem' }}>{ctx.isAdmin ? 'Owner' : 'Employee'} · {companies.length} companies</div></div><div className="avatar">{ctx.me.name[0]}</div></div>
          </header>
          <div className="greet">
            <h1>{nav.page === 'dashboard' ? `${greeting}, ${ctx.me.name.split(' ')[0]}` : title}</h1>
            <div className="sub">{sub}</div>
          </div>
          <div className="content"><Page key={nav.page + JSON.stringify(nav.params)} params={nav.params} /></div>
        </main>
      </div>
      {toast && <div className={`toast ${toast.err ? 'err' : ''}`} role="status">{toast.msg}</div>}
    </Ctx.Provider>
  );
}
