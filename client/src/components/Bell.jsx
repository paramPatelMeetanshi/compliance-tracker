import { useEffect, useRef, useState } from 'react';
import { Bell as BellIcon, CheckCheck, Inbox } from 'lucide-react';
import { api } from '../api.js';
import { useApp, timeAgo } from '../ctx.js';

export default function Bell() {
  const { badges, refreshBadges, go } = useApp();
  const [open, setOpen] = useState(false); const [list, setList] = useState([]); const ref = useRef();
  useEffect(() => { const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  const toggle = async () => { const next = !open; setOpen(next); if (next) setList(await api.get('/notifications')); };
  const readAll = async () => { await api.post('/notifications/read', { all: true }); setList((l) => l.map((n) => ({ ...n, read: true }))); refreshBadges(); };
  const openOne = async (n) => { if (!n.read) { await api.post('/notifications/read', { ids: [n.id] }); refreshBadges(); } setOpen(false); if (n.link) go(n.link.page, n.link.params || {}); };
  return (
    <div className="bell" ref={ref}>
      <button className="iconbtn" onClick={toggle} aria-label={`Notifications${badges.unread ? `, ${badges.unread} unread` : ''}`} aria-expanded={open}>
        <BellIcon size={20} />{badges.unread > 0 && <span className="dot num">{badges.unread > 9 ? '9+' : badges.unread}</span>}
      </button>
      {open && (
        <div className="bellpanel" role="dialog" aria-label="Notifications">
          <div className="row" style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)' }}><b className="grow">Notifications</b>
            <button className="btn sm ghost" onClick={readAll} disabled={!badges.unread}><CheckCheck size={15} />Mark all read</button></div>
          <div className="bellist">{list.length ? list.map((n) => (
            <button key={n.id} className={`notif ${n.read ? '' : 'unread'}`} onClick={() => openOne(n)}>
              <b>{n.title}</b><span>{n.body}</span><small className="muted">{timeAgo(n.at)}</small></button>))
            : <div className="empty" style={{ padding: 28 }}><Inbox size={26} /><b>No notifications yet.</b>You'll see approvals and decisions here.</div>}</div>
        </div>)}
    </div>
  );
}
