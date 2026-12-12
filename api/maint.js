// Maintenance flag + share domain. Tiny and public (needed before login) but only for this site's own pages.
import { guard } from './_lib/bot.js';
import { dbGet } from './_lib/fb.js';
let cache = { t: 0, v: null };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false });
  if (!guard(req, res, { name: 'maint', limit: +process.env.SVSP_RATE_MAINT || 600 })) return;
  try {
    if (!cache.v || Date.now() - cache.t > 10000) {
      const [m, d, nt] = await Promise.all([dbGet('settings/maintenance'), dbGet('settings/domain'), dbGet('settings/globalNotice')]);
      cache = { t: Date.now(), v: { enabled: !!(m && (m.enabled === true || m.enabled === 'true')), reason: String((m && m.reason) || '').slice(0, 300), domain: typeof d === 'string' ? d.slice(0, 200) : '', notice: nt && nt.enabled === true && nt.text && (!nt.until || nt.until > Date.now()) ? { text: String(nt.text).slice(0, 300), type: ['info', 'warn', 'danger'].includes(nt.type) ? nt.type : 'info', link: /^https:\/\//.test(nt.link || '') ? String(nt.link).slice(0, 400) : '' } : null } };
    }
    return res.status(200).json(Object.assign({ ok: true }, cache.v));
  } catch (e) { return res.status(200).json(Object.assign({ ok: true }, cache.v || { enabled: false, reason: '', domain: '', notice: null })); } // DB hiccup: keep the last known flag
}
