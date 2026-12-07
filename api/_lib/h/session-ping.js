// POST {kind:'login'|'active'}  (signed-in student). Records the real IP + device server-side.
//   users/<uid>/lastLoginAt, lastLoginIp, loginCount, lastActiveAt   and   student_logins/<uid>/<id> {at, ip, device}
import { guard } from '../bot.js';
import { authUser, dbGet, dbPatch, dbPush, body, ipOf } from '../fb.js';

function device(ua = '') {
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser';
  return br + ' on ' + os;
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!guard(req, res, { name: 'ping', limit: 20 })) return;
  const user = await authUser(req, res); if (!user) return;
  try {
    const kind = body(req).kind === 'login' ? 'login' : 'active', now = new Date().toISOString(), ip = ipOf(req), upd = { lastActiveAt: now };
    if (kind === 'login') {
      const cur = (await dbGet('users/' + user.uid)) || {}, last = Date.parse(cur.lastLoginAt || 0) || 0;
      if (Date.now() - last > 60000) { // ignore double clicks
        upd.lastLoginAt = now; upd.lastLoginIp = ip; upd.loginCount = (cur.loginCount || 0) + 1;
        await dbPush('student_logins/' + user.uid, { at: now, ip, device: device(String(req.headers['user-agent'] || '')) });
      }
    }
    await dbPatch('users/' + user.uid, upd);
    return res.status(200).json({ ok: true });
  } catch (e) { return res.status(502).json({ ok: false }); }
}
