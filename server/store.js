// Storage layer.
//  - Locally: one JSON file (server/db.json).
//  - On Vercel: Upstash Redis over its REST API (Vercel has no writable disk). Enabled automatically when
//    KV_REST_API_URL / KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL / _TOKEN) are set.
// Each collection is stored under its own key (`db:<name>`), and a `rev` counter lets a warm serverless
// instance skip re-downloading data that has not changed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const SEED = new URL('./seed.json', import.meta.url);
const FILE = path.join(dir, 'db.json');
const REST_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const REST_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
export const driver = REST_URL ? 'redis' : 'file';

const VERSION = 3;
const LIMIT = 900 * 1024; // stay well under the 1 MB request limit of the free Upstash plan
const KEYS = ['lookups', 'users', 'companies', 'register', 'tasks', 'claims', 'challans', 'notes', 'schedule', 'fieldHelp', 'requests', 'notifications', 'audit'];
const EMPTY = (k) => (k === 'lookups' ? {} : []);

const seed = () => ({ ...JSON.parse(fs.readFileSync(SEED, 'utf8')), version: VERSION, requests: [], notifications: [], audit: [] });

async function rest(cmds) {
  const r = await fetch(`${REST_URL}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${REST_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error(`Storage error ${r.status}`);
  return (await r.json()).map((x) => { if (x.error) throw new Error(`Storage error: ${x.error}`); return x.result; });
}

let cache = null; let rev = null; let last = {};

function loadFile() {
  if (fs.existsSync(FILE)) {
    const cur = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (cur.version === VERSION) { cur.notes = cur.notes || []; return cur; }
    if (cur.version === 2) { // v2 -> v3 only adds the approval collections
      for (const k of ['requests', 'notifications', 'audit']) cur[k] = cur[k] || [];
      cur.version = VERSION; return cur;
    }
    fs.renameSync(FILE, path.join(dir, 'db.v1.bak.json')); // older data model (task groups): keep a copy, start from the new seed
  }
  return seed();
}

async function writeAll(db) {
  for (const k of KEYS) { const j = JSON.stringify(db[k] ?? EMPTY(k)); await rest([['SET', `db:${k}`, j]]); last[k] = j; }
  const [n] = await rest([['INCR', 'rev']]); rev = String(n);
}

export async function load() {
  if (driver === 'file') { if (!cache) cache = loadFile(); return cache; }
  const [r] = await rest([['GET', 'rev']]);
  if (cache && r !== null && String(r) === String(rev)) return cache;
  if (r === null) { const s = seed(); await writeAll(s); cache = s; return cache; } // first run on an empty store
  const vals = await rest(KEYS.map((k) => ['GET', `db:${k}`]));
  cache = { version: VERSION, ...Object.fromEntries(KEYS.map((k, i) => [k, vals[i] ? JSON.parse(vals[i]) : EMPTY(k)])) };
  last = Object.fromEntries(KEYS.map((k, i) => [k, vals[i]]));
  rev = String(r);
  return cache;
}

export async function save(db) {
  // Keep the history collections small: a single Upstash value must stay under ~1 MB (free plan request limit).
  db.audit = db.audit.slice(0, 1500); db.notifications = db.notifications.slice(0, 300);
  const open = db.requests.filter((r) => r.status === 'pending'); const done = db.requests.filter((r) => r.status !== 'pending').slice(0, 600);
  db.requests = [...open, ...done].sort((x, y) => y.id - x.id);
  if (driver === 'file') { fs.writeFileSync(FILE, JSON.stringify(db)); return; }
  const cmds = []; const next = {};
  for (const k of KEYS) {
    let j = JSON.stringify(db[k] ?? EMPTY(k));
    for (let n = 0; j.length > LIMIT && ['audit', 'requests', 'notifications'].includes(k) && db[k].length > 20 && n < 6; n++) { db[k] = db[k].slice(0, Math.floor(db[k].length / 2)); j = JSON.stringify(db[k]); }
    if (j.length > LIMIT) throw new Error(`The "${k}" data is too large for the free Redis plan (${Math.round(j.length / 1024)} KB).`);
    if (j !== last[k]) { cmds.push(['SET', `db:${k}`, j]); next[k] = j; }
  }
  if (!cmds.length) return;
  cmds.push(['INCR', 'rev']);
  const res = await rest(cmds);
  rev = String(res[res.length - 1]); Object.assign(last, next); cache = db;
}

export async function reset() {
  const s = seed();
  if (driver === 'file') { if (fs.existsSync(FILE)) fs.unlinkSync(FILE); cache = s; fs.writeFileSync(FILE, JSON.stringify(s)); return s; }
  await writeAll(s); cache = s; return s;
}
