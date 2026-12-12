/* Swami Vivekananda Study Point - notification bell, panel, detail view (automatic test announcements, announcements, special messages).
   Data comes from /api/notifications (server decides who may see what). Needs config.js + sk-extra.js (skApi). */
(function () {
  const E = (s) => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s));
  /* small safe formatter: **bold**, *italic*, line breaks, https links. Everything is escaped first. */
  window.skFmt = function (t) {
    let h = E(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<i>$2</i>');
    h = h.replace(/(https:\/\/[^\s<]+)/g, (u) => '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>');
    return h.replace(/\n/g, '<br>');
  };
  const when = (ms) => ms ? new Date(ms).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '';
  const short = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const ICON = { auto: 'test', announcement: 'bell', special: 'message' };
  const N = window.skNotify = { items: [], unread: 0, counts: {}, loaded: false, timer: 0, filter: 'all', listeners: [] };
  N.on = (fn) => N.listeners.push(fn);
  function fire() { N.listeners.forEach((f) => { try { f(N); } catch (e) {} }); }
  N.load = async function () {
    const r = await skApi('/api/notifications'); if (!r.ok) { N.error = r.error; fire(); return r; }
    N.items = r.items; N.unread = r.unread; N.counts = r.counts || {}; N.loaded = true; N.error = ''; paintBadge(); fire(); return r;
  };
  function paintBadge() { const b = document.getElementById('bellBadge'); if (!b) return; b.textContent = N.unread > 99 ? '99+' : N.unread; b.hidden = !N.unread; const bt = document.getElementById('bellBtn'); if (bt) bt.setAttribute('aria-label', 'Notifications' + (N.unread ? ', ' + N.unread + ' unread' : '')); }
  N.markRead = async function (id) { const it = N.items.find((x) => x.id === id); if (!it || it.read) return; it.read = true; N.unread = Math.max(0, N.unread - 1); N.counts[it.type] = Math.max(0, (N.counts[it.type] || 1) - 1); paintBadge(); fire(); skApi('/api/notifications', { id }); };
  N.markAll = async function () { N.items.forEach((i) => { i.read = true; }); N.unread = 0; N.counts = {}; paintBadge(); fire(); await skApi('/api/notifications', { all: true }); };
  N.mount = function () {
    const bar = document.querySelector('.topbar'); if (!bar || document.getElementById('bellBtn')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'icon-btn sk-bell'; b.id = 'bellBtn'; b.setAttribute('aria-label', 'Notifications');
    b.innerHTML = icon('bell', 20) + '<i class="sk-bellbadge" id="bellBadge" hidden>0</i>'; b.onclick = () => N.open();
    const menu = bar.querySelector('.menu-btn'); if (menu) bar.insertBefore(b, menu); else bar.appendChild(b);
    N.load(); clearInterval(N.timer); N.timer = setInterval(() => { if (!document.hidden) N.load(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) N.load(); });
  };
  function card(a) {
    return '<button type="button" class="sk-nt ' + E(a.type) + (a.read ? ' read' : '') + (a.important ? ' imp' : '') + '" data-id="' + E(a.id) + '"><span class="sk-nti">' + icon(ICON[a.type] || 'bell', 18) + '</span><span class="sk-ntb"><span class="sk-ntl">' + E(a.label) + (a.pinned ? ' · 📌 PINNED' : '') + (a.important ? ' · ⚠ IMPORTANT' : '') + '</span><b>' + E(a.title) + '</b><small>' + E(short(a.body, 90)) + '</small><em>' + E(when(a.at)) + '</em></span>' + (a.read ? '' : '<i class="sk-dot" aria-label="Unread"></i>') + '</button>';
  }
  function detail(a) {
    const meta = a.meta && a.meta.subjectLabel ? '<div class="sk-chips"><span>📚 ' + E(a.meta.subjectLabel) + '</span><span>🎓 Class ' + E(a.meta.clsLabel || a.meta.cls) + '</span><span>📝 ' + E(a.meta.total) + ' tests</span></div>' : '';
    return '<div class="sk-nd ' + E(a.type) + '"><div class="sk-ntl">' + E(a.label) + (a.important ? ' · ⚠ IMPORTANT' : '') + '</div><h3>' + E(a.title) + '</h3><small>' + E(when(a.at)) + '</small>' + meta + '<div class="sk-ndb">' + skFmt(a.body) + '</div>' +
      (a.image ? '<img class="sk-ndimg" loading="lazy" src="' + E(safeUrl(a.image)) + '" alt="">' : '') + (a.attachments || []).map((x) => '<a class="sk-att" target="_blank" rel="noopener" href="' + E(safeUrl(x.url)) + '">📎 ' + E(x.name) + '</a>').join('') +
      (a.link ? '<button type="button" class="sk-go" data-go="' + E(a.link) + '">' + E(a.button || 'Open') + ' →</button>' : '') + '</div>';
  }
  N.card = card;
  N.open = function (openId) {
    let m = document.getElementById('skNotifSheet'); if (m) m.remove();
    m = document.createElement('div'); m.className = 'modal-back open sk-sheetback'; m.id = 'skNotifSheet';
    m.innerHTML = '<div class="sk-sheet" role="dialog" aria-modal="true" aria-label="Notifications"><div class="sk-sh-h"><b id="shT">Notifications</b><button type="button" class="icon-btn" id="shX" aria-label="Close">✕</button></div><div class="sk-sh-b" id="shB"></div></div>';
    document.body.appendChild(m); const B = m.querySelector('#shB'), T = m.querySelector('#shT');
    const close = () => m.remove(); m.onclick = (e) => { if (e.target === m) close(); }; m.querySelector('#shX').onclick = close;
    function list() {
      T.textContent = 'Notifications'; const f = N.filter, items = N.items.filter((i) => f === 'all' || (f === 'unread' && !i.read) || i.type === f);
      const tab = (k, l) => '<button type="button" class="' + (f === k ? 'on' : '') + '" data-f="' + k + '">' + l + '</button>';
      B.innerHTML = '<div class="sk-tabs">' + tab('all', 'All') + tab('unread', 'Unread' + (N.unread ? ' (' + N.unread + ')' : '')) + tab('auto', 'Test Series') + tab('special', 'Special') + '</div>' +
        '<div class="sk-sh-tools"><small>' + N.unread + ' unread · ' + N.items.length + ' total</small><button type="button" class="xt-btn" id="shAll"' + (N.unread ? '' : ' disabled') + '>Mark all as read</button></div>' +
        (!N.loaded ? (N.error ? stateHtml('Could not load', 'Check your internet connection.') : '<div class="skel" style="height:70px"></div><div class="skel" style="height:70px;margin-top:8px"></div>') : items.length ? items.map(card).join('') : stateHtml(f === 'unread' ? 'You are all caught up' : 'No notifications', f === 'unread' ? 'No unread notifications.' : 'New announcements and messages will appear here.'));
    }
    function show(id) { const a = N.items.find((x) => x.id === id); if (!a) return list(); T.textContent = 'Message'; B.innerHTML = '<button type="button" class="sk-back" id="shBack">← All notifications</button>' + detail(a); N.markRead(id); }
    B.onclick = (e) => {
      const g = e.target.closest('[data-go]'); if (g) { close(); const l = g.dataset.go; if (/^https:/.test(l)) openExternal(l); else nav(l); return; }
      if (e.target.closest('#shBack')) return list(); if (e.target.closest('#shAll')) { N.markAll().then(list); return; }
      const f = e.target.closest('[data-f]'); if (f) { N.filter = f.dataset.f; return list(); }
      const c = e.target.closest('[data-id]'); if (c) show(c.dataset.id);
    };
    list(); N.load().then(() => { if (document.getElementById('skNotifSheet')) { if (openId) show(openId); else if (T.textContent === 'Notifications') list(); } }); if (openId && N.loaded) show(openId);
  };
  /* "latest announcement" strip for the home page */
  N.strip = function (el) {
    const paint = () => { const a = N.items.find((i) => !i.read) || N.items[0]; if (!a) { el.hidden = true; return; } el.hidden = false; el.className = 'sk-strip ' + a.type + (a.read ? ' read' : ''); el.innerHTML = '<span class="sk-nti">' + icon(ICON[a.type] || 'bell', 18) + '</span><span class="sk-ntb"><span class="sk-ntl">' + (a.read ? 'LATEST · ' : 'NEW · ') + E(a.label) + '</span><b>' + E(a.title) + '</b><small>' + E(short(a.body, 70)) + '</small></span><span class="sk-more">View ›</span>'; el.onclick = () => N.open(a.id); };
    N.on(paint); if (N.loaded) paint();
  };
})();
