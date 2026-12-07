/* Swami Vivekanand Study Point - dashboard widgets. Now rendered on the PROFILE page (Subject-wise Test Series, My Performance, My Statistics, Recent Activity);
   the HOME page only uses quickBadges() for the live status of its Test Series / Announcement quick boxes.
   Numbers come ONLY from skStats (sk-dash.js) - one load, rendered everywhere it is needed. */
(function () {
  const E = (s) => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s));
  const D = window.skHome = { stats: null };
  const v = (x, suf) => (x == null ? '-' : x + (suf || ''));
  const fmtD = (ms) => (ms ? new Date(ms).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
  const fmtT = (ms) => (ms ? new Date(ms).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '-');
  const pc = (a) => Math.round((a.score / a.total) * 1000) / 10;
  const pill = (p) => '<span class="xt-pill ' + (p >= 60 ? 'g' : p >= 40 ? 'y' : 'r') + '">' + Math.round(p) + '%</span>';

  D.renderSeries = function (el, metas) {
    let cls = '10', c; try { cls = getCategory(); c = TS_CLASSES[cls]; } catch (e) {}
    if (!c) { el.innerHTML = ''; return; }
    const act = (metas || []).filter((t) => t.active !== false && String(t.cls) === cls), cnt = (k) => act.filter((t) => (String(cls) === '10' && /^(physics|chemistry|biology)$/.test(t.subject) ? 'science' : t.subject) === k).length;
    el.innerHTML = c.subjects.map((s) => '<a class="sk-chip" href="test-series.html?c=' + encodeURIComponent(cls) + '&s=' + encodeURIComponent(s[0]) + '" style="--c:' + E(s[3]) + '"><span>' + E(s[2]) + '</span><b>' + E(s[1]) + '</b><small>' + (metas ? cnt(s[0]) + ' tests' : 'Open') + '</small></a>').join('');
  };
  /* ---- HOME quick boxes: Test Series (test count), Announcement (unread = same number as the bell) ---- */
  const qb = (id, text, n) => {
    const a = document.getElementById(id); if (!a) return;
    if (text != null) { const sm = a.querySelector('small'); if (sm) sm.textContent = text; }
    const b = a.querySelector('.sk-qb'); if (!b) return;
    b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
    a.setAttribute('aria-label', a.querySelector('b').textContent + (n ? ', ' + n + ' unread' : ''));
  };
  D.quickBadges = function () {
    // Announcement: skNotify already loads /api/notifications for the bell, so this adds no request; it re-paints whenever the bell changes (read / mark all read)
    if (window.skNotify) {
      const paint = () => { if (skNotify.error && !skNotify.loaded) return; qb('qbAnn', skNotify.unread ? skNotify.unread + ' unread' : 'All caught up', skNotify.unread); };
      skNotify.on(paint); if (skNotify.loaded) paint();
    }
    // Test Series: count of tests open to this student's class (testMeta is cached by SKData, so this is normally free)
    SKData.testMeta().then((m) => {
      const n = (m || []).filter((t) => t.active !== false && String(t.cls) === String(getCategory())).length;
      if (n) qb('qbTest', n + ' tests', 0);
    }).catch(() => {});
  };
  const BOX = (k, ic, label, val, sub, tone) => '<button type="button" class="sk-box ' + (tone || '') + '" data-box="' + k + '"><span class="sk-bi">' + icon(ic, 18) + '</span><b>' + val + '</b><small>' + label + '</small>' + (sub ? '<em>' + sub + '</em>' : '') + '</button>';
  D.renderStats = function (perf, prof, act, st) {
    D.stats = st; D.bind();
    if (!st.ok) { const e = stateHtml('Could not load your statistics', 'Check your internet connection and try again.', retryBtn()); perf.innerHTML = e; prof.innerHTML = ''; act.innerHTML = ''; return; }
    const hasT = st.attemptsCount > 0, rc = st.recent;
    perf.innerHTML = BOX('completed', 'check', 'Completed tests', st.completed + (st.totalTests != null ? '<u>/' + st.totalTests + '</u>' : ''), st.totalTests ? Math.round(Math.min(100, st.completed / st.totalTests * 100)) + '% done' : '', 'blue') +
      BOX('best', 'trophy', 'Best score', v(st.best, '%'), hasT ? '' : 'No test yet', 'dark') + BOX('avg', 'chart', 'Average score', v(st.avg, '%'), hasT ? st.attemptsCount + ' attempts' : 'No test yet', '') + BOX('accuracy', 'shield', 'Overall accuracy', v(st.accuracy, '%'), hasT ? '' : 'No test yet', '');
    prof.innerHTML = BOX('total', 'test', 'Total tests', v(st.totalTests), 'available to you', '') + BOX('points', 'star', 'Total points', v(st.points), st.points == null ? 'No points yet' : '', '') +
      BOX('recent', 'clock', 'Recent result', rc ? Math.round(pc(rc)) + '%' : '-', rc ? E((rc.test || '').slice(0, 22)) : 'No test yet', '') + BOX('subjects', 'list', 'Subjects', st.subjects.length || '-', st.subjects.length ? 'subject progress' : 'No test yet', '') +
      BOX('last', 'calendar', 'Last active', st.lastActive ? fmtD(st.lastActive) : '-', rc ? 'Last test ' + fmtD(rc.at) : '', '') + BOX('bm', 'enrolled', 'Bookmarked', v(st.bookmarks), 'tests saved', '');
    const A = st.attempts.slice(-5).reverse();
    act.innerHTML = A.length ? A.map((a) => '<a class="xt-row sk-act" href="progress.html"><div class="m"><b>' + E(a.test) + '</b><small>' + fmtT(a.at) + ' · ' + a.score + '/' + a.total + '</small></div>' + pill(pc(a)) + '</a>').join('') + '<a class="sk-viewall" href="progress.html">View full progress & history →</a>' : stateHtml('No activity yet', 'Finish a test and your recent activity will appear here.') + '<a class="primary" href="test-series.html" style="display:flex;justify-content:center;margin-top:10px">Start a test</a>';
  };
  D.detail = function (k) {
    const st = D.stats; if (!st || !st.ok) return; let t = '', h = '';
    const A = st.attempts, link = '<a class="sk-go2" href="progress.html">Open full progress →</a>', none = stateHtml('No data yet', 'Finish a test to see this.');
    if (k === 'total') { t = 'Total tests'; const by = {}; (st.metas || []).filter((x) => x.active !== false && String(x.cls) === String(getCategory())).forEach((x) => { const n = (() => { try { return tsSubject(x.cls, x.subject)[1]; } catch (e) { return x.subject; } })(); by[n] = (by[n] || 0) + 1; }); h = Object.keys(by).length ? Object.entries(by).map(([n, c]) => '<div class="xt-row"><div class="m"><b>' + E(n) + '</b></div><span>' + c + ' tests</span></div>').join('') + '<a class="sk-go2" href="test-series.html">Open Test Series →</a>' : none; }
    else if (k === 'completed') { t = 'Completed tests'; const best = {}; A.forEach((a) => { if (!best[a.testId] || pc(a) > pc(best[a.testId])) best[a.testId] = a; }); const L = Object.values(best).sort((a, b) => b.at - a.at); h = L.length ? '<small class="sk-note">Each test counted once (best attempt shown).</small>' + L.slice(0, 40).map((a) => '<div class="xt-row"><div class="m"><b>' + E(a.test) + '</b><small>' + fmtD(a.at) + ' · ' + a.score + '/' + a.total + '</small></div>' + pill(pc(a)) + '</div>').join('') + link : none; }
    else if (k === 'best') { t = 'Best score'; const b = A.slice().sort((x, y) => pc(y) - pc(x))[0]; h = b ? '<div class="sk-big">' + pc(b) + '%</div><div class="xt-row"><div class="m"><b>' + E(b.test) + '</b><small>' + fmtD(b.at) + ' · ' + b.score + ' of ' + b.total + ' correct</small></div></div>' + link : none; }
    else if (k === 'avg') { t = 'Average score'; h = A.length ? '<div class="sk-big">' + st.avg + '%</div><small class="sk-note">Average of all ' + A.length + ' attempts.</small>' + skLine(A.map((a) => fmtD(a.at)), A.map(pc)) + link : none; }
    else if (k === 'accuracy') { t = 'Overall accuracy'; const C = A.reduce((s, a) => s + a.score, 0), W = A.reduce((s, a) => s + (a.wrong || 0), 0), S = A.reduce((s, a) => s + (a.skipped || 0), 0), T = A.reduce((s, a) => s + a.total, 0); h = A.length ? '<div class="sk-big">' + st.accuracy + '%</div><div class="xt-row"><div class="m"><b>Correct</b></div><span>' + C + '</span></div><div class="xt-row"><div class="m"><b>Wrong</b></div><span>' + W + '</span></div><div class="xt-row"><div class="m"><b>Skipped</b></div><span>' + S + '</span></div><div class="xt-row"><div class="m"><b>Total questions</b></div><span>' + T + '</span></div>' + link : none; }
    else if (k === 'points') { t = 'Total points'; h = st.points == null ? none : '<div class="sk-big">' + st.points + '</div><small class="sk-note">Points = correct answers from your best attempt of every test (the same points used on the leaderboard).</small><a class="sk-go2" href="test-series.html">Improve with more tests →</a>'; }
    else if (k === 'recent') { t = 'Recent test result'; const r = st.recent; h = r ? '<div class="sk-big">' + Math.round(pc(r)) + '%</div><div class="xt-row"><div class="m"><b>' + E(r.test) + '</b><small>' + fmtT(r.at) + '</small></div></div><div class="xt-row"><div class="m"><b>Correct / Wrong / Skipped</b></div><span>' + r.score + ' / ' + (r.wrong || 0) + ' / ' + (r.skipped || 0) + '</span></div>' + (r.time ? '<div class="xt-row"><div class="m"><b>Time taken</b></div><span>' + fmtDur(r.time) + '</span></div>' : '') + '<a class="sk-go2" href="progress.html">Review your mistakes →</a>' : none; }
    else if (k === 'subjects') { t = 'Subject-wise progress'; h = st.subjects.length ? st.subjects.map((o) => '<div class="xt-row" style="display:block"><div style="display:flex;justify-content:space-between"><b style="font-size:13px">' + E(o.name) + '</b><span style="font-size:12px;color:var(--muted)">' + o.done + '/' + o.available + ' tests</span></div><div class="xt-bar" style="margin:6px 0"><i style="width:' + Math.max(3, Math.round(o.done / o.available * 100)) + '%"></i></div><small style="color:var(--muted)">Average ' + o.avg + '% · Best ' + o.best + '% · Accuracy ' + o.accuracy + '%</small></div>').join('') + link : none; }
    else if (k === 'last') { t = 'Activity'; h = '<div class="xt-row"><div class="m"><b>Last active</b></div><span>' + (st.lastActive ? fmtT(st.lastActive) : '-') + '</span></div><div class="xt-row"><div class="m"><b>Last test taken</b></div><span>' + (st.recent ? fmtT(st.recent.at) : '-') + '</span></div><div class="xt-row"><div class="m"><b>Total attempts</b></div><span>' + st.attemptsCount + '</span></div>'; }
    else if (k === 'bm') { t = 'Bookmarked tests'; const ids = st.bmIds || [], nm = (id) => { const m = (st.metas || []).find((x) => x.id === id); return m ? m.chapter : null; }; const L = ids.map((id) => ({ id, n: nm(id) })).filter((x) => x.n); h = L.length ? L.map((x) => '<a class="xt-row" href="test-series.html"><div class="m"><b>' + E(x.n) + '</b></div><span>›</span></a>').join('') : stateHtml('No bookmarks', 'Bookmark a test in Test Series to find it here.'); }
    else return;
    const m = document.createElement('div'); m.className = 'modal-back open sk-sheetback'; m.innerHTML = '<div class="sk-sheet" role="dialog" aria-modal="true" aria-label="' + E(t) + '"><div class="sk-sh-h"><b>' + E(t) + '</b><button type="button" class="icon-btn" aria-label="Close">✕</button></div><div class="sk-sh-b">' + h + '</div></div>';
    m.onclick = (e) => { if (e.target === m || e.target.closest('.icon-btn')) m.remove(); }; document.body.appendChild(m);
  };
  D.bind = function () { if (D._bound) return; D._bound = true; document.addEventListener('click', (e) => { const b = e.target.closest('[data-box]'); if (b) D.detail(b.dataset.box); }); };
})();
