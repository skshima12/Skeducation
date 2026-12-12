// Firebase web config for the browser. Comes ONLY from environment variables, and is handed out only to
// requests that come from this site's own pages (not to someone who opens /api/config in the address bar).
import { guard } from './_lib/bot.js';
import { firebaseWebConfig } from './_lib/svsp-firebase.js';

export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!guard(req, res, { name: 'config', limit: +process.env.SVSP_RATE_DATA || 120, allowNav: false })) return;
  let refHost = '';
  try { refHost = new URL(req.headers.referer || '').host; } catch (e) {}
  if (refHost !== (req.headers.host || '')) return res.status(403).send('// Access Denied');
  let c;
  try { c = firebaseWebConfig(); } catch { return res.status(503).send('window.__SK_UNCONFIGURED = true;'); }
  res.status(200).send('window.__SK_CONFIG=' + JSON.stringify(c) + ';');
}
