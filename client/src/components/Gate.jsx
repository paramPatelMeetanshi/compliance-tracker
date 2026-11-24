import { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { setPass } from '../api.js';

// Shown first when the server has DEMO_PASSCODE set (used for the public Vercel link).
export default function Gate({ onOk }) {
  const [v, setV] = useState(''); const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault(); setErr('');
    const r = await fetch('/api/gate/check', { method: 'POST', headers: { 'x-passcode': v, 'content-type': 'application/json' }, body: '{}' });
    if (r.ok) { setPass(v); onOk(); } else setErr('That passcode is not correct. Ask the person who shared this link.');
  };
  return (
    <div className="login">
      <div className="hero"><div className="brand"><i><ShieldCheck size={20} /></i>Compliance Tracker</div><h1>Private preview.</h1><p>This demo contains client information, so it needs a passcode.</p></div>
      <form className="pick" onSubmit={go}>
        <h2>Enter passcode</h2>
        <label className="label" htmlFor="pc">Passcode</label>
        <input id="pc" className="input" type="password" autoFocus value={v} onChange={(e) => setV(e.target.value)} />
        {err && <div className="note" role="alert" style={{ background: 'var(--red-bg)', color: 'var(--red)' }}>{err}</div>}
        <button className="btn pri" style={{ justifyContent: 'center' }} disabled={!v}><Lock size={16} />Open the demo</button>
      </form>
    </div>
  );
}
