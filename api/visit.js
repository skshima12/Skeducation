// Honeypot: the old admin URL (/admin.html) reports every visitor here -> saved + Telegram alert.
import { guard } from './_lib/bot.js';
import { dbPush, tg } from './_lib/fb.js';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!guard(req, res, { name: 'visit', limit: 10 })) return;
  try {
    const h = req.headers || {};
    const ip = String(h['x-vercel-forwarded-for'] || h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || 'unavailable').trim().slice(0, 80);
    const ev = { type: 'restricted_page_view', time: new Date().toISOString(), ip, userAgent: String(h['user-agent'] || 'unknown').slice(0, 300) };
    try { await dbPush('legacy_admin_visits', ev); } catch (e) {}
    await tg('⚠️ Swami Vivekananda Study Point: Restricted URL visited\nTime: ' + ev.time + '\nIP: ' + ev.ip + '\nBrowser: ' + ev.userAgent);
    return res.status(200).json({ ok: true });
  } catch (e) { return res.status(500).json({ ok: false }); }
}
