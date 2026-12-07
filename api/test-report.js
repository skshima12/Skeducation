// Authenticated question reports (fixed: the old file had double-escaped regexes, so every real test id was rejected).
// Stored at testReports/<testId>/<reportId> with status 'pending'. Duplicate detection:
//   - the same student reporting the same question for the same reason again -> rejected as duplicate
//   - another student's open report on the same question -> saved, and counted on the first one (dupCount)
import { guard } from './_lib/bot.js';
import { authUser, dbGet, dbPush, dbPatch, body, clean, tg, logApiError } from './_lib/fb.js';

const TYPES = new Set(['wrong_question', 'wrong_option', 'formatting', 'other']);
const LABEL = { wrong_question: 'Wrong question', wrong_option: 'Wrong option', formatting: 'Formatting issue', other: 'Other' };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  if (!guard(req, res, { name: 'test-report', limit: 12 })) return;
  const user = await authUser(req, res); if (!user) return;
  try {
    const b = body(req), testId = clean(b.testId, 80);
    if (!/^[-\w]{1,80}$/.test(testId)) return res.status(400).json({ ok: false, error: 'bad_test_id' });
    const type = clean(b.type, 30); if (!TYPES.has(type)) return res.status(400).json({ ok: false, error: 'bad_report_type' });
    const meta = await dbGet('testMeta/' + testId); if (!meta || meta.active === false) return res.status(404).json({ ok: false, error: 'test_not_found' });
    const qi = Number(b.qi); if (!Number.isInteger(qi) || qi < 0 || qi >= Math.min(Number(meta.count) || 500, 500)) return res.status(400).json({ ok: false, error: 'bad_question' });
    const rawQs = await dbGet('testQs/' + testId);
    const questions = (Array.isArray(rawQs) ? rawQs : Object.values(rawQs || {})).filter((x) => x && x.q && Array.isArray(x.o));
    const actual = questions[qi]; if (!actual) return res.status(400).json({ ok: false, error: 'question_not_found' });
    const note = type === 'other' ? clean(b.note, 300) : ''; if (type === 'other' && !note) return res.status(400).json({ ok: false, error: 'note_required' });
    const existing = (await dbGet('testReports/' + testId)) || {};
    const same = Object.entries(existing).filter(([, r]) => r && Number(r.qi) === qi && r.status !== 'resolved');
    if (same.some(([, r]) => r.uid === user.uid && r.type === type)) return res.status(409).json({ ok: false, error: 'duplicate_report' });
    const answer = Number(actual.a);
    const report = { qi, q: clean(actual.q, 300), opts: actual.o.slice(0, 6).map((x) => clean(x, 200)), a: Number.isInteger(answer) && answer >= 0 && answer < actual.o.length ? answer : -1, type, note, uid: user.uid, name: clean(b.name || 'Student', 40), at: Date.now(), status: 'pending',
      test: clean(meta.chapter || b.test, 90), cls: clean(meta.cls || b.cls, 8), clsLabel: clean(b.clsLabel, 40), subject: clean(meta.subject || b.subject, 40), subjectLabel: clean(b.subjectLabel, 50), sub: clean(meta.sub || b.sub, 50), subLabel: clean(b.subLabel, 60) };
    if (same.length) report.duplicateOf = same[0][0];
    const saved = await dbPush('testReports/' + testId, report), rid = saved && saved.name;
    if (same.length) await dbPatch('testReports/' + testId + '/' + same[0][0], { dupCount: (same[0][1].dupCount || 0) + 1 }).catch(() => {});
    await dbPush('testReports/' + testId + '/' + rid + '/history', { at: Date.now(), status: 'pending', by: 'student', note: 'Report submitted' }).catch(() => {});
    tg('⚠️ Swami Vivekanand Study Point • Question report\n\n📝 ' + report.test + ' · Q' + (qi + 1) + '\n🏷 ' + LABEL[type] + (note ? '\n💭 ' + note : '') + '\n👤 ' + report.name + (same.length ? '\n🔁 Same question already reported ' + (same.length) + '×' : '') + '\n🆔 ' + testId + '#' + (qi + 1)).catch(() => {});
    return res.status(200).json({ ok: true, id: rid, duplicateOfOther: same.length > 0 });
  } catch (e) { await logApiError('test-report', e); return res.status(502).json({ ok: false, error: 'report_save_failed' }); }
}
