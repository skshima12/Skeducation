// POST {name} + "Authorization: Bearer <Firebase ID token>"
// Called right after the user linked a password to their Google account.
// Saves accounts/<uid> + users/<uid> (so every registered user shows in the admin panel with name + Gmail),
// sends the welcome email and a Telegram notification.
import { guard } from './_lib/bot.js';
import { verifyIdToken, dbGet, dbSet, dbPatch, tg } from './_lib/fb.js';
import { sendWelcome } from './_lib/mail.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!guard(req, res, { name: 'register', limit: 15 })) return;
  const u = await verifyIdToken(req);
  if (!u) return res.status(401).json({ ok: false, error: 'login_required' });
  // must be a real Google sign-in with a password attached
  if (!u.email || !u.emailVerified || !u.providers.includes('google.com') || !u.providers.includes('password')) return res.status(403).json({ ok: false, error: 'google_required' });
  let b = req.body;
  try { if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = {}; }
  const name = String((b && b.name) || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) return res.status(400).json({ ok: false, error: 'name_required' });
  try {
    if (await dbGet('accounts/' + u.uid)) return res.status(200).json({ ok: true, existing: true });
    const now = new Date().toISOString();
    await dbSet('accounts/' + u.uid, { name, email: u.email, createdAt: now, welcomeSent: false });
    await dbPatch('users/' + u.uid, { name, email: u.email, loginId: u.email, userId: u.uid, firstSeen: now, lastSeen: now });
    let mail = false;
    const origin = 'https://' + String(req.headers.host || '');
    try { mail = await sendWelcome({ to: u.email, name, origin }); if (mail) await dbPatch('accounts/' + u.uid, { welcomeSent: true }); } catch (e) { console.error('welcome mail failed', e && e.message); }
    await tg('📚 Swami Vivekananda Study Point\n\n🆕 New signup\n👤 ' + name + '\n📧 ' + u.email);
    return res.status(200).json({ ok: true, mail });
  } catch (e) { return res.status(502).json({ ok: false, error: 'server' }); }
}
