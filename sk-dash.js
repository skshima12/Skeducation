/* Swami Vivekanand Study Point - ONE source of student statistics, used by the Home dashboard AND the Profile page (so the numbers always match).
   Sources (all real database data, nothing estimated):  testAttempts/<uid> (every finished test, written by the server),
   tsUsers/<uid> (points), bookmarks/<uid>, testMeta (tests that exist), users/<uid>.lastActiveAt.  A value that cannot be read stays null and the UI shows "-". */
(function () {
  const r1 = (x) => Math.round(x * 10) / 10, pct = (a) => (a.score / a.total) * 100;
  const subName = (c, s) => { try { return tsSubject(c, s)[1]; } catch (e) { return s || 'Other'; } };
  window.skStats = {
    async load() {
      const uid = getUserId(), out = { ok: false, attempts: [], metas: [] };
      try {
        const [snap, metas, pts, usr, bm] = await Promise.all([
          withTimeout(testDb.ref('testAttempts/' + uid).once('value'), 12000),
          SKData.testMeta().catch(() => null),
          withTimeout(testDb.ref('tsUsers/' + uid).once('value'), 8000).catch(() => null),
          withTimeout(testDb.ref('users/' + uid + '/lastActiveAt').once('value'), 8000).catch(() => null),
          withTimeout(testDb.ref('bookmarks/' + uid).once('value'), 8000).catch(() => null)]);
        const v = snap.val() || {};
        out.attempts = Object.keys(v).map((k) => Object.assign({ id: k }, v[k])).filter((a) => a && a.total > 0).sort((a, b) => a.at - b.at);
        out.metas = metas || []; out.metaKnown = !!metas;
        out.points = pts && pts.val() && typeof pts.val().points === 'number' ? pts.val().points : null;
        out.lastActive = usr && usr.val() ? Date.parse(usr.val()) || null : null;
        out.bmIds = bm ? Object.keys(bm.val() || {}) : null; out.bookmarks = out.bmIds ? out.bmIds.length : null;
        out.ok = true;
      } catch (e) { out.error = String(e && e.message || e); }
      return Object.assign(out, skStats.compute(out));
    },
    compute(d) {
      const A = d.attempts || [], n = A.length;
      const active = (d.metas || []).filter((t) => t.active !== false && String(t.cls) === String(getCategory()));
      const r = { totalTests: d.metaKnown ? active.length : null, attemptsCount: n, completed: n ? new Set(A.map((a) => a.testId)).size : 0 };
      if (n) { const C = A.reduce((s, a) => s + a.score, 0), T = A.reduce((s, a) => s + a.total, 0); r.avg = r1(A.reduce((s, a) => s + pct(a), 0) / n); r.best = r1(Math.max.apply(null, A.map(pct))); r.accuracy = T ? r1(C / T * 100) : null; r.recent = A[n - 1]; } else { r.avg = r.best = r.accuracy = null; r.recent = null; }
      const subs = {}; A.forEach((a) => { const k = a.cls + '|' + a.subject, o = subs[k] || (subs[k] = { cls: a.cls, subject: a.subject, tests: new Set(), sum: 0, n: 0, best: 0, C: 0, T: 0 }); o.tests.add(a.testId); o.sum += pct(a); o.n++; o.best = Math.max(o.best, pct(a)); o.C += a.score; o.T += a.total; });
      r.subjects = Object.values(subs).map((o) => { const av = Math.max((d.metas || []).filter((t) => t.cls === o.cls && t.subject === o.subject && t.active !== false).length, o.tests.size); return { name: subName(o.cls, o.subject), cls: o.cls, done: o.tests.size, available: av, avg: r1(o.sum / o.n), best: r1(o.best), accuracy: r1(o.C / o.T * 100) }; }).sort((a, b) => b.done - a.done);
      return r;
    }
  };
})();
