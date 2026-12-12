/* Swami Vivekananda Study Point - shared helpers for the new pages (authenticated API calls, bookmarks, small SVG chart, unread badge) */
(function () {
  window.skApi = async function (path, body) {
    try {
      const t = window.skToken ? await window.skToken() : ''; if (!t) return { ok: false, error: 'login_required', status: 401 };
      const h = { Authorization: 'Bearer ' + t }; if (body !== undefined) h['Content-Type'] = 'application/json';
      const r = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: h, cache: 'no-store', body: body === undefined ? undefined : JSON.stringify(body) });
      const j = await r.json().catch(() => ({})); return Object.assign({ status: r.status }, j);
    } catch (e) { return { ok: false, error: 'network', status: 0 }; }
  };
  window.skErr = (e) => ({ network: 'No internet connection.', slow_down: 'Please wait a moment before doing that again.', muted: 'You are muted right now.', duplicate_report: 'You already reported this.', bad_image: 'Only images uploaded here are allowed.', empty: 'Write something first.', login_required: 'Please log in again.' }[e] || 'Something went wrong. Try again.');
  /* ---- test bookmarks: bookmarks/<uid>/<testId> in Firebase, mirrored in localStorage so the list is instant ---- */
  const K = 'sk_bm';
  window.tsBm = { get() { try { return JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) { return {}; } }, has(id) { return !!this.get()[id]; },
    async sync() { try { if (!window.testDb) return; const s = await withTimeout(testDb.ref('bookmarks/' + getUserId()).once('value'), 8000); localStorage.setItem(K, JSON.stringify(s.val() || {})); } catch (e) {} },
    async toggle(id) { const m = this.get(), on = !m[id]; if (on) m[id] = Date.now(); else delete m[id]; try { localStorage.setItem(K, JSON.stringify(m)); } catch (e) {}
      try { const r = testDb.ref('bookmarks/' + getUserId() + '/' + id); if (on) await withTimeout(r.set(Date.now())); else await withTimeout(r.remove()); } catch (e) { toast('Could not sync bookmark', 'error'); } return on; } };
  /* ---- tiny line chart ---- */
  window.skLine = function (labels, vals, color) {
    const W = 600, H = 150, pl = 28, pb = 18, n = Math.max(1, vals.length - 1), X = (i) => pl + (i / n) * (W - pl - 8), Y = (v) => H - pb - (v / 100) * (H - pb - 8);
    let g = [0, 50, 100].map((v) => '<line x1="' + pl + '" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="currentColor" opacity=".12"/><text x="2" y="' + (Y(v) + 3) + '">' + v + '</text>').join('');
    g += '<path d="' + vals.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('') + '" fill="none" stroke="' + (color || '#5B7CFA') + '" stroke-width="2.4" stroke-linejoin="round"/>';
    if (vals.length < 40) g += vals.map((v, i) => '<circle cx="' + X(i) + '" cy="' + Y(v) + '" r="3" fill="' + (color || '#5B7CFA') + '"/>').join('');
    if (labels.length) g += [0, labels.length - 1].map((i) => '<text x="' + X(i) + '" y="' + (H - 3) + '" text-anchor="' + (i ? 'end' : 'start') + '">' + esc(labels[i]) + '</text>').join('');
    return '<svg class="xt-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Performance graph">' + g + '</svg>';
  };
  /* ---- unread announcement badge on a nav element (best effort, silent on failure) ---- */
  window.skUnreadBadge = async function (el) { try { const r = await skApi('/api/announcements'); if (r.ok && r.unread > 0 && el) { const b = document.createElement('i'); b.className = 'xt-badge'; b.textContent = r.unread > 9 ? '9+' : r.unread; el.appendChild(b); } } catch (e) {} };
  /* ---- record "last active" on the server once per session start ---- */
  window.skPing = function (kind) { try { if (!window.skToken) return; const k = 'sk_ping_' + kind, last = +sessionStorage.getItem(k) || 0; if (Date.now() - last < 600000) return; sessionStorage.setItem(k, String(Date.now())); apiPost('/api/session-ping', { kind }).catch(() => {}); } catch (e) {} };
})();
