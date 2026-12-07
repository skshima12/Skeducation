// GET /api/my-reports - the signed-in student's own question reports with status + admin reply (report history)
import { guard } from '../bot.js';
import { authUser, dbGet } from '../fb.js';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false });
  if (!guard(req, res, { name: 'myrep', limit: 30 })) return;
  const user = await authUser(req, res); if (!user) return;
  try {
    const all = (await dbGet('testReports')) || {}, rows = [];
    Object.entries(all).forEach(([tid, g]) => Object.entries(g || {}).forEach(([rid, r]) => { if (r && r.uid === user.uid) rows.push({ id: rid, testId: tid, test: r.test, qi: r.qi, q: r.q, type: r.type, note: r.note || '', at: r.at, status: r.status || 'pending', adminReply: r.adminReply || '', repliedAt: r.repliedAt || 0 }); }));
    rows.sort((a, b) => (b.at || 0) - (a.at || 0));
    return res.status(200).json({ ok: true, reports: rows.slice(0, 100) });
  } catch (e) { return res.status(502).json({ ok: false, error: 'db' }); }
}
