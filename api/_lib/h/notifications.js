// Student notification centre (one list for every kind of notice). GET /api/notifications  |  POST /api/notifications
//   items: automatic announcements (type "auto"), manual announcements ("announcement"), special messages ("special")
//   GET  -> { ok, items:[...], unread, counts:{auto,announcement,special} }
//   POST {id:"a:<id>"|"s:<id>"}  mark one read   |  {all:true} mark everything read
// Data: announcements/<id>, announcementReads/<uid>/<id>, specialMessages/<id>, specialReads/<uid>/<id>
import { guard } from '../bot.js';
import { authUser, dbGet, dbSet, dbPatch, body } from '../fb.js';
import { effStatus } from '../announce.js';
import { inAudience, userCls, safeLink } from '../special.js';

const ID = /^[-\w]{1,60}$/;
export async function collect(uid, now) {
  const [anns, aRead, sms, sRead, cls] = await Promise.all([
    dbGet('announcements'), dbGet('announcementReads/' + uid), dbGet('specialMessages'), dbGet('specialReads/' + uid),
    dbGet('users/' + uid + '/cls')
  ]);
  const c = userCls({ cls }), ar = aRead || {}, sr = sRead || {}, items = [];
  Object.entries(anns || {}).forEach(([id, v]) => {
    if (!v || typeof v !== 'object' || effStatus(v, now) !== 'published') return;
    const auto = v.kind === 'auto';
    if (auto && v.meta && v.meta.cls && String(v.meta.cls) !== c) return; // an automatic notice about another class is not for this student
    items.push({ id: 'a:' + id, src: 'announcement', type: auto ? 'auto' : 'announcement', label: auto ? (v.autoType === 'update' ? 'TEST UPDATE' : 'NEW TEST SERIES') : 'ANNOUNCEMENT', title: v.title, body: v.body, category: v.category || 'general', pinned: !!v.pinned, important: v.category === 'important', image: v.image || '', attachments: v.attachments || [], link: safeLink(v.link), button: v.button || '', meta: v.meta || null, at: v.publishAt || v.createdAt || 0, expiresAt: v.expiresAt || 0, read: !!ar[id] });
  });
  Object.entries(sms || {}).forEach(([id, v]) => {
    if (!v || typeof v !== 'object' || effStatus(v, now) !== 'published' || !inAudience(v, uid, c)) return;
    items.push({ id: 's:' + id, src: 'special', type: 'special', label: 'SPECIAL MESSAGE', title: v.title, body: v.body, category: 'special', pinned: !!v.pinned, important: !!v.important, image: v.image || '', attachments: v.attachments || [], link: safeLink(v.link), button: v.button || '', meta: null, at: v.publishAt || v.createdAt || 0, expiresAt: v.expiresAt || 0, read: !!sr[id] });
  });
  items.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.at - a.at);
  return items.slice(0, 120);
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!guard(req, res, { name: 'notif', limit: 120 })) return;
  const user = await authUser(req, res); if (!user) return;
  try {
    const uid = user.uid, now = Date.now();
    if (req.method === 'GET') {
      const items = await collect(uid, now), counts = { auto: 0, announcement: 0, special: 0 };
      items.forEach((i) => { if (!i.read) counts[i.type]++; });
      return res.status(200).json({ ok: true, items, unread: items.filter((i) => !i.read).length, counts });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    const b = body(req);
    if (b.all === true) {
      const items = await collect(uid, now), up = {};
      items.forEach((i) => { if (i.read) return; const k = i.id.slice(2); if (i.src === 'announcement') up['announcementReads/' + uid + '/' + k] = now; else if (i.src === 'special') up['specialReads/' + uid + '/' + k] = now; });
      if (Object.keys(up).length) await dbPatch('', up);
      return res.status(200).json({ ok: true, marked: Object.keys(up).length });
    }
    const id = String(b.id || ''), kind = id.slice(0, 2), key = id.slice(2);
    if (!/^[as]:$/.test(kind) || !ID.test(key)) return res.status(400).json({ ok: false, error: 'bad_id' });
    const items = await collect(uid, now), it = items.find((i) => i.id === id);
    if (!it) return res.status(404).json({ ok: false, error: 'not_found' }); // expired, hidden or not addressed to this student
    if (kind === 'a:') await dbSet('announcementReads/' + uid + '/' + key, now);
    else if (kind === 's:') await dbSet('specialReads/' + uid + '/' + key, now);
    return res.status(200).json({ ok: true });
  } catch (e) { return res.status(502).json({ ok: false, error: 'db' }); }
}
