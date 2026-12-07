// Student announcements. GET /api/announcements -> visible items (published, within publish/expiry window), pinned first, with read flag + unread count.
// POST {id} or {all:true} -> marks as read (announcementReads/<uid>/<id> = time)
import { guard } from '../bot.js';
import { authUser, dbGet, dbSet, dbPatch, body } from '../fb.js';
import { effStatus } from '../announce.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!guard(req, res, { name: 'ann', limit: 60 })) return;
  const user = await authUser(req, res); if (!user) return;
  try {
    const now = Date.now();
    if (req.method === 'GET') {
      const [list, reads] = await Promise.all([dbGet('announcements'), dbGet('announcementReads/' + user.uid)]), rd = reads || {};
      const items = Object.entries(list || {}).filter(([, v]) => v && typeof v === 'object' && effStatus(v, now) === 'published')
        .map(([id, v]) => ({ id, title: v.title, body: v.body, category: v.category, pinned: !!v.pinned, image: v.image || '', attachments: v.attachments || [], at: v.publishAt || v.createdAt || 0, expiresAt: v.expiresAt || 0, read: !!rd[id], isNew: !rd[id] && now - (v.publishAt || v.createdAt || 0) < 7 * 864e5 }))
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.at - a.at);
      return res.status(200).json({ ok: true, items, unread: items.filter((i) => !i.read).length });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    const b = body(req);
    if (b.all === true) { const list = (await dbGet('announcements')) || {}, upd = {}; Object.entries(list).forEach(([id, v]) => { if (v && effStatus(v, now) === 'published') upd[id] = now; }); if (Object.keys(upd).length) await dbPatch('announcementReads/' + user.uid, upd); return res.status(200).json({ ok: true }); }
    const id = String(b.id || ''); if (!/^[-\w]{1,40}$/.test(id)) return res.status(400).json({ ok: false, error: 'bad_id' });
    const a = await dbGet('announcements/' + id); if (!a || effStatus(a, now) !== 'published') return res.status(404).json({ ok: false, error: 'not_found' });
    await dbSet('announcementReads/' + user.uid + '/' + id, now); return res.status(200).json({ ok: true });
  } catch (e) { return res.status(502).json({ ok: false, error: 'db' }); }
}
