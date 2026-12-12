// POST /api/attempt  - saves a finished test. The SCORE IS CALCULATED ON THE SERVER from the stored answer key,
// so a modified browser cannot send a fake score. Writes (service account):
//   testAttempts/<uid>/<attemptId>   full attempt (answers + order) -> history, wrong-question review, weak topics, admin reports
//   testBoard/<testId>/<uid>         best result (same rule the site always used)   tsUsers/<uid>   points / tests
//   userStats/<uid>                  small summary for fast lists
// Body: { testId, attemptId (random 8-40 chars, makes a retry safe), order:[original question index per position], ans:[chosen option or -1], time }
import { guard } from '../bot.js';
import { authUser, dbGet, dbSet, dbPatch, body, clean, logApiError } from '../fb.js';

import { normQs, reviewQuizQuestions } from '../quiz.js';
export { normQs };
const presentation = old => ({ ok: true, result: { c: old.score, w: old.wrong, s: old.skipped, n: old.total, pct: Math.round(old.score / old.total * 100), time: old.time }, review: Array.isArray(old.review) ? old.review : [], answers: Array.isArray(old.ans) ? old.ans : [] });
export const subjectOf = (m) => (String(m.cls) === '10' && /^(physics|chemistry|biology)$/.test(m.subject) ? 'science' : (m.subject || ''));
// pure scoring (unit-tested)
export function scoreAttempt(Q, order, ans) {
  const n = Q.length;
  if (!Array.isArray(order) || !Array.isArray(ans) || order.length !== n || ans.length !== n) return { error: 'bad_shape' };
  const seen = new Set();
  for (let k = 0; k < n; k++) {
    const i = order[k]; if (!Number.isInteger(i) || i < 0 || i >= n || seen.has(i)) return { error: 'bad_order' }; seen.add(i);
    const a = ans[k]; if (!Number.isInteger(a) || a < -1 || a >= Q[i].o.length) return { error: 'bad_answer' };
  }
  let c = 0, w = 0; for (let k = 0; k < n; k++) { if (ans[k] === -1) continue; if (ans[k] === Number(Q[order[k]].a)) c++; else w++; }
  return { c, w, s: n - c - w, n, pct: Math.round((c / n) * 100) };
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!guard(req, res, { name: 'attempt', limit: 20 })) return;
  const user = await authUser(req, res); if (!user) return;
  try {
    const b = body(req), testId = clean(b.testId, 80), attemptId = clean(b.attemptId, 40);
    if (!/^[-\w]{1,80}$/.test(testId)) return res.status(400).json({ ok: false, error: 'bad_test_id' });
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(attemptId)) return res.status(400).json({ ok: false, error: 'bad_attempt_id' });
    const uid = user.uid, key = 'testAttempts/' + uid + '/' + attemptId;
    const old = await dbGet(key);
    if (old) {
      if (old.testId !== testId) return res.status(409).json({ ok: false, error: 'wrong_test' });
      return res.status(200).json({ ...presentation(old), duplicate: true });
    }
    if (b.action === 'review') return res.status(404).json({ ok: false, error: 'review_unavailable' });
    const meta = await dbGet('testMeta/' + testId); if (!meta || meta.active === false) return res.status(404).json({ ok: false, error: 'test_not_found' });
    const Q = normQs(await dbGet('testQs/' + testId)); if (!Q.length) return res.status(404).json({ ok: false, error: 'no_questions' });
    const sc = scoreAttempt(Q, b.order, b.ans); if (sc.error) return res.status(400).json({ ok: false, error: sc.error });
    const dur = Math.round(+meta.duration) > 0 ? Math.min(600, Math.round(+meta.duration)) : Math.max(5, Q.length);
    const time = Math.max(0, Math.min((dur + 5) * 60, Math.round(Number(b.time) || 0)));
    const name = clean((await dbGet('users/' + uid + '/name')) || b.name || uid, 40), now = Date.now();
    const rec = { testId, test: clean(meta.chapter, 90), cls: String(meta.cls || ''), subject: subjectOf(meta), sub: clean(meta.sub || '', 50), score: sc.c, total: sc.n, wrong: sc.w, skipped: sc.s, pct: Math.round((sc.c / sc.n) * 1000) / 10, time, at: now, order: b.order, ans: b.ans, review: reviewQuizQuestions(Q, b.order) };
    await dbSet(key, rec);
    // leaderboard: same rules as before (best score, then fastest time)
    const bref = 'testBoard/' + testId + '/' + uid, prev = await dbGet(bref);
    if (!prev || sc.c > prev.score || (sc.c === prev.score && time < (prev.time || 0))) await dbSet(bref, { name, score: sc.c, total: sc.n, pct: sc.pct, time, at: now });
    if (!prev || sc.c > prev.score) { const u = (await dbGet('tsUsers/' + uid)) || { points: 0, tests: 0 }; await dbSet('tsUsers/' + uid, { name, points: (u.points || 0) + sc.c - (prev ? prev.score : 0), tests: (u.tests || 0) + (prev ? 0 : 1), at: now }); }
    // summary
    const all = Object.values((await dbGet('testAttempts/' + uid)) || {}).filter((x) => x && x.total > 0);
    const sumC = all.reduce((a, x) => a + x.score, 0), sumT = all.reduce((a, x) => a + x.total, 0);
    await dbSet('userStats/' + uid, { attempts: all.length, tests: new Set(all.map((x) => x.testId)).size, avgPct: Math.round((all.reduce((a, x) => a + (x.score / x.total) * 100, 0) / all.length) * 10) / 10, bestPct: Math.round(Math.max(...all.map((x) => (x.score / x.total) * 100)) * 10) / 10, accuracy: sumT ? Math.round((sumC / sumT) * 1000) / 10 : null, lastAt: now });
    await dbPatch('users/' + uid, { lastActiveAt: new Date(now).toISOString() }).catch(() => {});
    return res.status(200).json({ ...presentation(rec), best: !prev || sc.c > prev.score });
  } catch (e) { await logApiError('attempt', e); return res.status(502).json({ ok: false, error: 'save_failed' }); }
}
