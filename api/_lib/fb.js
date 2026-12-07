// Server-side Firebase helpers (user site). Two databases:
//   "site"    = testing project  (users, chats, tests, settings ...)  env: FIREBASE_DATABASE_URL + FIREBASE_SERVICE_ACCOUNT
//   "courses" = courses project   (batches, pdfs)                      env: COURSES_DATABASE_URL  + COURSES_SERVICE_ACCOUNT
// Service accounts bypass the database rules, so the rules can stay CLOSED for the public.
import crypto from 'node:crypto';

const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ENV = { site: ['FIREBASE_SERVICE_ACCOUNT', 'FIREBASE_DATABASE_URL'], courses: ['COURSES_SERVICE_ACCOUNT', 'COURSES_DATABASE_URL'] };
const envOf = (src, i) => process.env[ENV[src][i]] || process.env[ENV.site[i]]; // Skeducation: ONE database -> COURSES_* is optional
const tok = {};

async function accessToken(src) {
  const t = tok[src];
  if (t && Date.now() < t.exp - 60000) return t.v;
  let raw = String(envOf(src, 0) || '').trim();
  if (!raw) throw new Error(ENV[src][0] + ' not set');
  if (raw[0] !== '{') raw = Buffer.from(raw, 'base64').toString('utf8');
  const sa = JSON.parse(raw), now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const sig = b64u(crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(String(sa.private_key).replace(/\\n/g, '\n')));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + body + '.' + sig }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('google auth failed (' + src + ')');
  tok[src] = { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return tok[src].v;
}
async function call(src, method, path, body, qs) {
  const base = String(envOf(src, 1) || '').replace(/\/$/, '');
  if (!base) throw new Error(ENV[src][1] + ' not set');
  const r = await fetch(base + '/' + path + '.json' + (qs ? '?' + qs : ''), { method, headers: { Authorization: 'Bearer ' + await accessToken(src), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error('db ' + src + ' ' + r.status);
  return r.json();
}
export const dbGet = (p, src = 'site') => call(src, 'GET', p);
export const dbSet = (p, v, src = 'site') => call(src, 'PUT', p, v);
export const dbPatch = (p, v, src = 'site') => call(src, 'PATCH', p, v);
export const dbPush = (p, v, src = 'site') => call(src, 'POST', p, v);
export const dbDel = (p, src = 'site') => call(src, 'DELETE', p);
export const dbGetQ = (p, qs, src = 'site') => call(src, 'GET', p, undefined, qs); // e.g. 'orderBy=%22%24key%22&limitToLast=100'

// Verifies "Authorization: Bearer <Firebase ID token>" with Google. Returns {uid,email,emailVerified,providers} or null.
const seen = new Map();
export async function verifyIdToken(req) {
  const h = String((req.headers && req.headers.authorization) || '');
  const t = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!t || t.length > 4000) return null;
  const k = crypto.createHash('sha256').update(t).digest('hex'), now = Date.now();
  const c = seen.get(k);
  if (c && c.exp > now) return c.u;
  try {
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(process.env.FIREBASE_API_KEY || ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: t }) });
    if (!r.ok) return null;
    const j = await r.json(), u = j.users && j.users[0];
    if (!u || u.disabled) return null;
    const out = { uid: u.localId, email: String(u.email || '').toLowerCase(), emailVerified: !!u.emailVerified, providers: (u.providerUserInfo || []).map((p) => p.providerId) };
    if (seen.size > 2000) seen.clear();
    seen.set(k, { u: out, exp: now + 120000 });
    return out;
  } catch (e) { return null; }
}

// Registered (accounts/<uid> exists) and not blocked? cached 60 s
const okc = new Map();
export async function allowedUid(uid) {
  const c = okc.get(uid), now = Date.now();
  if (c && c.exp > now) return c.v;
  const [acc, b1, b2] = await Promise.all([dbGet('accounts/' + uid + '/email'), dbGet('blocked_users/' + uid), dbGet('users/' + uid + '/blocked')]);
  const v = !!acc && b1 !== true && b2 !== true;
  if (okc.size > 2000) okc.clear();
  okc.set(uid, { v, exp: now + 60000 });
  return v;
}

// Telegram alert (env TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID)
export async function tg(text) {
  const t = process.env.TELEGRAM_BOT_TOKEN, c = process.env.TELEGRAM_CHAT_ID;
  if (!t || !c) return false;
  try {
    const r = await fetch('https://api.telegram.org/bot' + t + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: c, text: String(text).slice(0, 3500) }) });
    return r.ok;
  } catch (e) { return false; }
}

/* ---- shared helpers for the new APIs ---- */
export const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, n);
export const ipOf = (req) => { const h = req.headers || {}; return String(h['x-vercel-forwarded-for'] || h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim().replace(/^::ffff:/, '').slice(0, 64); };
export function body(req) { let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b || '{}'); } catch (e) { b = {}; } } return b && typeof b === 'object' ? b : {}; }
// Signed-in, registered, not blocked. Sends the error response itself and returns null on failure.
export async function authUser(req, res) {
  const u = await verifyIdToken(req); if (!u) { res.status(401).json({ ok: false, error: 'login_required' }); return null; }
  try { if (!(await allowedUid(u.uid))) { res.status(403).json({ ok: false, error: 'not_allowed' }); return null; } } catch (e) { res.status(502).json({ ok: false, error: 'db' }); return null; }
  return u;
}
// API / site error log shown in Admin > Control Center > Errors
export async function logApiError(where, err) { try { await dbPush('error_logs', { at: Date.now(), kind: 'api', page: String(where).slice(0, 60), msg: String((err && err.message) || err || 'error').slice(0, 200), count: 1 }); } catch (e) {} }
