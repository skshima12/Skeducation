// Chat photo upload. Env: IMGBB_API_KEY. Only signed-in, registered users.
import { guard } from './_lib/bot.js';
import { verifyIdToken, allowedUid } from './_lib/fb.js';
export const config = { api: { bodyParser: false } };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  if (!guard(req, res, { name: 'upload', limit: 10 })) return;
  const key = process.env.SVSP_IMGBB_API_KEY;
  if (!key) return res.status(503).json({ ok: false, error: 'IMGBB_API_KEY not set' });
  const u = await verifyIdToken(req);
  if (!u) return res.status(401).json({ ok: false, error: 'login_required' });
  try {
    if (!(await allowedUid(u.uid))) return res.status(403).json({ ok: false, error: 'not_allowed' });
    if (!/^image\//i.test(String(req.headers['content-type'] || ''))) return res.status(400).json({ ok: false, error: 'Only image uploads are allowed' });
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > 4 * 1024 * 1024) return res.status(413).json({ ok: false, error: 'Image must be smaller than 4 MB' }); chunks.push(c); }
    const buf = Buffer.concat(chunks);
    if (!buf.length) return res.status(400).json({ ok: false, error: 'Empty image' });
    const r = await fetch('https://api.imgbb.com/1/upload?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ image: buf.toString('base64') }) });
    const j = await r.json().catch(() => null), url = j && j.data && (j.data.display_url || j.data.url);
    if (!r.ok || !url) return res.status(502).json({ ok: false, error: (j && j.error && j.error.message) || 'Upload failed' });
    return res.status(200).json({ ok: true, url });
  } catch (e) { return res.status(500).json({ ok: false, error: 'Upload failed' }); }
}
