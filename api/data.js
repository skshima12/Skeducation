// Serves the site's data (courses, PDFs, banners, tests ...) ONLY to signed-in, registered, non-blocked users
// (Firebase ID token required). The databases themselves stay closed to the public.
//   GET /api/data?s=courses&p=batches|pdfs
//   GET /api/data?s=site&p=banners|modApks|modSites|testMeta|testSeries|settings/courseThumbs|settings/joinPopup
//   GET /api/data?s=site&p=testQs&id=<testId>
import { guard } from './_lib/bot.js';
import { publicQuizQuestions } from './_lib/quiz.js';
import { verifyIdToken, allowedUid, dbGet } from './_lib/fb.js';

const OK = {
  courses: { batches: 1, pdfs: 1 },
  site: { banners: 1, modApks: 1, modSites: 1, testMeta: 1, testSeries: 1, 'settings/courseThumbs': 1, 'settings/joinPopup': 1, testQs: 1 }
};
const PDF_KEEP = ['batch_id', 'category_id', 'access', 'type', 'title', 'description', 'file_path', 'thumbnail', 'subcategory_id'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false });
  if (!guard(req, res, { name: 'data', limit: +process.env.SVSP_RATE_DATA || 300 })) return;
  const s = String((req.query && req.query.s) || 'site'), p = String((req.query && req.query.p) || '');
  if (!OK[s] || !OK[s][p]) return res.status(400).json({ ok: false, error: 'bad_path' });
  let path = p;
  if (p === 'testQs') {
    const id = String((req.query && req.query.id) || '');
    if (!/^[-\w]{1,80}$/.test(id)) return res.status(400).json({ ok: false, error: 'bad_id' });
    path = 'testQs/' + id;
  }
  const u = await verifyIdToken(req);
  if (!u) return res.status(401).json({ ok: false, error: 'login_required' });
  try {
    if (!(await allowedUid(u.uid))) return res.status(403).json({ ok: false, error: 'not_allowed' });
    if (p === 'testQs') {
      const meta = await dbGet('testMeta/' + path.slice(7));
      if (!meta || meta.active === false) return res.status(404).json({ ok: false, error: 'test_not_found' });
      return res.status(200).json(publicQuizQuestions(await dbGet(path, s)));
    }
    let out = await dbGet(path, s);
    if (s === 'courses' && p === 'pdfs' && out && typeof out === 'object') { // keep the answer small (Vercel limit ~4.5 MB)
      const slim = {};
      Object.keys(out).forEach((k) => { const x = out[k]; if (x && typeof x === 'object') { const o = {}; PDF_KEEP.forEach((f) => { if (x[f] !== undefined) o[f] = x[f]; }); slim[k] = o; } });
      out = slim;
    }
    res.setHeader('Cache-Control', 'private, max-age=20');
    return res.status(200).json(out);
  } catch (e) { return res.status(502).json({ ok: false, error: 'db' }); }
}
