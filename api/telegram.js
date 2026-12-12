// Chat / rating alerts -> Telegram. Env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
// Only signed-in, registered users can trigger it (nobody can spam your bot from outside).
import { guard } from './_lib/bot.js';
import { verifyIdToken, allowedUid } from './_lib/fb.js';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!guard(req, res, { name: 'tg', limit: 20 })) return;
  const token = process.env.SVSP_TELEGRAM_BOT_TOKEN, chat = process.env.SVSP_TELEGRAM_CHAT_ID;
  if (!token || !chat) return res.status(503).json({ ok: false, error: 'Telegram env missing' });
  const u = await verifyIdToken(req);
  if (!u) return res.status(401).json({ ok: false, error: 'login_required' });
  try { if (!(await allowedUid(u.uid))) return res.status(403).json({ ok: false, error: 'not_allowed' }); } catch (e) { return res.status(502).json({ ok: false }); }
  let b = req.body;
  try { if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = {}; }
  b = b || {};
  if (b.type === 'login' || b.type === 'signup' || b.type === 'error') return res.status(200).json({ ok: true, ignored: true });
  const who = String(b.userName || 'User').slice(0, 100), head = '📚 Swami Vivekananda Study Point • Class 10th\n\n';
  try {
    if (b.type === 'photo' && b.photoUrl) {
      const f = new URLSearchParams({ chat_id: chat, photo: String(b.photoUrl), caption: head + '💬 New Photo\n👤 ' + who });
      await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: f });
      return res.status(200).json({ ok: true });
    }
    const text = b.type === 'rating'
      ? head + '⭐ New rating: ' + (b.stars || '') + '/5\n👤 ' + who + (b.review ? '\n\n' + String(b.review).slice(0, 500) : '')
      : head + '💬 New Message\n👤 ' + who + '\n\n' + String(b.messageText || '').slice(0, 3500);
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }) });
    const j = await r.json();
    return res.status(r.ok && j.ok ? 200 : 502).json({ ok: !!(r.ok && j.ok) });
  } catch (e) { return res.status(502).json({ ok: false }); }
}
