// One serverless function that serves the new APIs (keeps the project under Vercel's 12-function limit on the free plan).
// vercel.json rewrites /api/<name> -> /api/x?r=<name>; every handler still does its own authentication.
const H = {
  'results': () => import('./_lib/h/results.js'),
  'attempt': () => import('./_lib/h/attempt.js'),
  'session-ping': () => import('./_lib/h/session-ping.js'),
  'my-reports': () => import('./_lib/h/my-reports.js'),
  'announcements': () => import('./_lib/h/announcements.js'),
  'notifications': () => import('./_lib/h/notifications.js'),
};
export default async function handler(req, res) {
  const load = H[String((req.query || {}).r || '')];
  if (!load) return res.status(404).json({ ok: false, error: 'not_found' });
  const m = await load();
  return m.default(req, res);
}
