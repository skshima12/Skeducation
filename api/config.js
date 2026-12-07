// Firebase web config for the browser. Comes ONLY from environment variables, and is handed out only to
// requests that come from this site's own pages (not to someone who opens /api/config in the address bar).
import { guard } from './_lib/bot.js';

export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!guard(req, res, { name: 'config', limit: +process.env.RATE_DATA || 120, allowNav: false })) return;
  let refHost = '';
  try { refHost = new URL(req.headers.referer || '').host; } catch (e) {}
  if (refHost !== (req.headers.host || '')) return res.status(403).send('// Access Denied');
  const e = process.env;
  const c = {
    apiKey: e.FIREBASE_API_KEY || '', authDomain: e.FIREBASE_AUTH_DOMAIN || '', databaseURL: e.FIREBASE_DATABASE_URL || '',
    projectId: e.FIREBASE_PROJECT_ID || '', storageBucket: e.FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: e.FIREBASE_MESSAGING_SENDER_ID || '', appId: e.FIREBASE_APP_ID || ''
  };
  res.status(200).send('window.__SK_CONFIG=' + JSON.stringify(c) + ';');
}
