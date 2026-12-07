// Bot / scraper shield for the user site API (no database needed, best-effort per server instance).
function clientIp(req) {
  const h = req.headers || {};
  const ip = h['x-vercel-forwarded-for'] || h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || '';
  return String(ip).trim().replace(/^::ffff:/, '') || 'unknown';
}

const BAD_UA = /(curl|wget|python|aiohttp|httpx|requests|scrapy|go-http|java\/|okhttp|libwww|axios|node-fetch|undici|postman|insomnia|httpclient|apache-http|headless|phantom|selenium|puppeteer|playwright|\bbot\b|spider|crawl|scraper|http-client|fetch\/)/i;
const hits = new Map(), strikes = new Map(), bans = new Map();

function deny(res, code, why) { res.setHeader('Cache-Control', 'no-store'); res.status(code).json({ ok: false, error: why }); return false; }

// Returns true if the request may continue. Otherwise the response is already sent.
//  - allowNav: also allow opening the URL directly in the address bar (used by /api/config so you can test it)
export function guard(req, res, { name, limit = 60, allowNav = false }) {
  const h = req.headers || {}, ip = clientIp(req), now = Date.now();
  const ban = bans.get(ip);
  if (ban && ban > now) return deny(res, 429, 'slow_down');

  const ua = String(h['user-agent'] || '');
  if (ua.length < 20 || BAD_UA.test(ua)) return deny(res, 403, 'bot');

  // A real browser tells us the request comes from OUR OWN page. curl / scripts / 3rd-party panels usually do not.
  const sfs = h['sec-fetch-site'];
  let ok = false;
  if (sfs) ok = sfs === 'same-origin' || sfs === 'same-site' || (allowNav && sfs === 'none');
  else { try { ok = new URL(h.origin || h.referer || '').host === h.host; } catch (e) { ok = false; } }
  if (!ok) return deny(res, 403, 'bot');

  // rate limit per IP + endpoint (1 minute window)
  const k = ip + '|' + name, arr = (hits.get(k) || []).filter((t) => now - t < 60000);
  if (arr.length >= limit) {
    const s = (strikes.get(ip) || 0) + 1; strikes.set(ip, s);
    if (s >= 3) { bans.set(ip, now + 10 * 60e3); strikes.delete(ip); } // 3 bursts -> 10 minute ban
    return deny(res, 429, 'slow_down');
  }
  arr.push(now); hits.set(k, arr);
  if (hits.size > 5000) { hits.clear(); }
  return true;
}
