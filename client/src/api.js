let uid = localStorage.getItem('uid');
export const setUser = (id) => { uid = id; if (id) localStorage.setItem('uid', id); else localStorage.removeItem('uid'); };
export const getPass = () => { try { return sessionStorage.getItem('trk.pass') || ''; } catch { return ''; } };
export const setPass = (p) => { try { if (p) sessionStorage.setItem('trk.pass', p); else sessionStorage.removeItem('trk.pass'); } catch { /* ignore */ } };

async function req(method, url, body) {
  const r = await fetch('/api' + url, { method, headers: { 'content-type': 'application/json', 'x-user-id': uid || '', 'x-passcode': getPass() }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && j.error === 'passcode') { setPass(''); window.location.reload(); throw new Error('Passcode needed.'); }
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
  return j;
}
export const api = { get: (u) => req('GET', u), post: (u, b) => req('POST', u, b || {}), patch: (u, b) => req('PATCH', u, b), put: (u, b) => req('PUT', u, b) };
