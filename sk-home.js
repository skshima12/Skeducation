/* Swami Vivekananda Study Point – home navigation badges. */
(function () {
  const D = window.skHome = {};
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
})();
