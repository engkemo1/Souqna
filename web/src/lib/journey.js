/**
 * Visitor journey beacons for the admin page «رحلة الزوار». One session = one browser tab session.
 * Collects: pages opened, searches (+ result count), cart / checkout / order steps, errors, and when the visitor left or came back.
 * Everything is queued and sent in small batches (every ~10 s, and with sendBeacon when the tab is hidden/closed).
 * It uses plain fetch (never lib/api.js) so a failing beacon can never trigger another beacon, and it can never throw into the page.
 * Never runs for admin / dashboard / POS / design previews.
 */
const SKIP = /^\/(admin|dashboard|pos|scan|setup)(\/|$)/;
const URL_ = '/api/site/journey';
const FLUSH_MS = 10000;
const HEARTBEAT_MS = 30000;
const ACTIVE_MS = 2 * 60000;
const MAX_QUEUE = 120;
const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, n * 2 - 2);

let sid = null;
let vid = null;
let queue = [];
let timer = null;
let lastSend = 0;
let lastActive = Date.now();
let hidden = false;
let started = false;
let lastPage = '';
let lastPageAt = 0;
let pendingSearch = null;
let lastSearch = '';
const errSeen = new Set();
let errCount = 0;

const off = () => {
  try { return new URLSearchParams(window.location.search).get('preview') || SKIP.test(window.location.pathname); } catch { return true; }
};

function ids() {
  if (sid && vid) return true;
  try {
    sid = sessionStorage.getItem('souqna.jid');
    if (!sid) { sid = rand(9); sessionStorage.setItem('souqna.jid', sid); }
  } catch { sid = sid || rand(9); }
  try {
    vid = localStorage.getItem('souqna.vid');
    if (!vid) { vid = rand(12); localStorage.setItem('souqna.vid', vid); }
  } catch { vid = vid || rand(12); }
  return true;
}

function sourceOf() {
  try {
    const sp = new URLSearchParams(window.location.search);
    const tag = (sp.get('utm_source') || sp.get('src') || sp.get('ref') || '').toLowerCase();
    const ref = (document.referrer || '').toLowerCase();
    const s = `${tag} ${ref}`;
    if (tag === 'push') return 'push';
    if (/whatsapp|wa\.me/.test(s)) return 'whatsapp';
    if (/instagram/.test(s)) return 'instagram';
    if (/facebook|fb\.com|messenger/.test(s) || sp.has('fbclid')) return 'facebook';
    if (/tiktok/.test(s)) return 'tiktok';
    if (/youtube|youtu\.be/.test(s)) return 'youtube';
    if (/google|bing|duckduckgo|yahoo/.test(s)) return 'google';
    // links opened inside another app's own browser usually carry no referrer: the app names itself in the user agent
    const ua = navigator.userAgent || '';
    if (/Instagram/i.test(ua)) return 'instagram';
    if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'facebook';
    if (/TikTok|musical_ly|BytedanceWebview|Bytedance/i.test(ua)) return 'tiktok';
    if (!ref || ref.includes(window.location.host)) return 'direct';
  } catch { /* ignore */ }
  return 'other';
}

let startMeta = null;
/** Captured once when the session starts: later pages no longer carry the ?src=/?camp= of the landing link, and the beacon sent while the tab closes must not guess again. */
function meta() {
  if (startMeta) return { ...startMeta, w: window.innerWidth, h: window.innerHeight };
  let camp = '';
  try { camp = new URLSearchParams(window.location.search).get('camp') || new URLSearchParams(window.location.search).get('utm_campaign') || ''; } catch { /* ignore */ }
  let ref = '';
  try { ref = document.referrer && !document.referrer.includes(window.location.host) ? document.referrer : ''; } catch { /* ignore */ }
  startMeta = { lang: navigator.language, src: sourceOf(), camp: camp.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40), ref, landing: window.location.pathname };
  return { ...startMeta, w: window.innerWidth, h: window.innerHeight };
}

function buyerHeader() {
  try { const t = localStorage.getItem('souqna.buyer'); return t ? { 'x-buyer-token': t } : {}; } catch { return {}; }
}

function body(events, hb) {
  return JSON.stringify({ sid, vid, hb: hb ? 1 : undefined, meta: meta(), events });
}

function send(events, { beacon = false, hb = false } = {}) {
  lastSend = Date.now();
  const json = body(events, hb);
  try {
    // a signed-in shopper is sent with fetch (sendBeacon can't carry the token header) so the visit links to their account; the closing beacon of anonymous visitors still uses sendBeacon
    const hdr = buyerHeader();
    if (beacon && !hdr['x-buyer-token'] && navigator.sendBeacon && navigator.sendBeacon(URL_, new Blob([json], { type: 'application/json' }))) return;
  } catch { /* fall through to fetch */ }
  try {
    fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', ...buyerHeader() }, body: json, keepalive: true })
      .then((r) => { if (!r.ok && r.status !== 204 && !hb) requeue(events); })
      .catch(() => { if (!hb) requeue(events); });
  } catch { /* never break the page */ }
}

function requeue(events) {
  queue = [...events, ...queue].slice(-MAX_QUEUE);
}

function flushPendingSearch() {
  if (!pendingSearch) return;
  clearTimeout(pendingSearch.t);
  const { q, n, ts } = pendingSearch;
  pendingSearch = null;
  if (q === lastSearch) return;
  lastSearch = q;
  queue.push({ t: 'search', ts, l: q, n });
}

function flush({ beacon = false } = {}) {
  try {
    flushPendingSearch();
    if (!queue.length) return;
    const events = queue.splice(0, 40);
    send(events, { beacon });
    if (queue.length) setTimeout(() => flush({ beacon }), 300);
  } catch { /* ignore */ }
}

function tick() {
  try {
    if (off()) return;
    if (queue.length || pendingSearch) { flush(); return; }
    if (!hidden && Date.now() - lastActive < ACTIVE_MS && Date.now() - lastSend >= HEARTBEAT_MS) send([], { hb: true });
  } catch { /* ignore */ }
}

function push(ev) {
  if (!ids()) return null;
  ev.ts = ev.ts || Date.now();
  queue.push(ev);
  if (queue.length > MAX_QUEUE) queue.shift();
  return ev;
}

function start() {
  if (started) return;
  started = true;
  ids();
  meta(); // freeze source / campaign / landing of this session
  timer = setInterval(tick, FLUSH_MS);
  const act = () => { lastActive = Date.now(); };
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((e) => window.addEventListener(e, act, { passive: true, capture: true }));
  const leave = () => {
    if (off() || hidden) return;
    hidden = true;
    push({ t: 'leave', p: window.location.pathname });
    flush({ beacon: true });
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') leave();
    else if (hidden) { hidden = false; lastActive = Date.now(); if (!off()) push({ t: 'return', p: window.location.pathname }); }
  });
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', (e) => { if (e.persisted && hidden) { hidden = false; if (!off()) push({ t: 'return', p: window.location.pathname }); } });
  window.addEventListener('error', (e) => { journeyError('js', e?.message || 'error'); });
  window.addEventListener('unhandledrejection', (e) => { journeyError('js', e?.reason?.message || String(e?.reason || 'rejection')); });
}

/** Call on every route change. */
export function journeyPage(pathname) {
  try {
    if (SKIP.test(pathname) || off()) return;
    start();
    const now = Date.now();
    if (pathname === lastPage && now - lastPageAt < 2000) return;
    lastPage = pathname; lastPageAt = now;
    const ev = push({ t: 'page', p: pathname, ts: now });
    // the page title is only right after the screen has rendered: patch it in if the event is still waiting in the queue
    setTimeout(() => { try { if (ev && window.location.pathname === pathname && queue.includes(ev)) ev.l = document.title; } catch { /* ignore */ } }, 700);
  } catch { /* ignore */ }
}

/** A search the shopper ran (call with the result count once results are in). Typing is debounced: one search = one event. */
export function journeySearch(text, n) {
  try {
    const qq = String(text || '').trim();
    if (off() || qq.length < 2) return;
    start();
    if (pendingSearch) clearTimeout(pendingSearch.t);
    const ts = Date.now();
    pendingSearch = { q: qq.slice(0, 100), n: Number.isFinite(Number(n)) ? Number(n) : null, ts, t: setTimeout(flushPendingSearch, 1500) };
  } catch { /* ignore */ }
}

/** The place the shopper gave at checkout (area typed/picked, or pinned on the map with `via='gps'`). Shown in the admin as the confirmed location. */
export function journeyPlace(label, via = 'area') {
  try {
    const l = String(label || '').trim().slice(0, 80);
    if (off() || l.length < 2) return;
    start();
    if (queue.some((e) => e.t === 'place' && e.l === l)) return;
    push({ t: 'place', p: window.location.pathname, l, n: via === 'gps' ? 1 : 0 });
  } catch { /* ignore */ }
}

/** The anonymous id of this browser (for linking a notification subscription to its visits). */
export function journeyVid() { ids(); return vid; }

/** Name + phone the shopper typed at checkout (valid phone only). Lets the team follow up on an abandoned cart. Sent once per distinct number. */
let lastContact = '';
export function journeyContact(name, phone) {
  try {
    const ph = String(phone || '').replace(/[\s-]/g, '');
    if (off() || !/^01[0125]\d{8}$/.test(ph)) return;
    const nm = String(name || '').replace(/\|/g, ' ').trim().slice(0, 40);
    const key = `${nm}|${ph}`;
    if (key === lastContact) return;
    lastContact = key;
    start();
    push({ t: 'contact', p: window.location.pathname, l: key });
  } catch { /* ignore */ }
}

/** cart / checkout / order / stylist ... */
export function journeyLog(type, label, extra = {}) {
  try {
    if (off()) return;
    start();
    push({ t: type, p: window.location.pathname, l: label ? String(label).slice(0, 160) : undefined, ...extra });
    if (type === 'order') flush();
  } catch { /* ignore */ }
}

/** Something broke for this visitor (script error or failed request). Same message is logged once; max 12 per session. */
export function journeyError(kind, message, extra = {}) {
  try {
    if (off()) return;
    const msg = String(message || '').slice(0, 150);
    if (!msg || /ResizeObserver|Script error\.?$|Non-Error promise rejection|AbortError|Load failed$/i.test(msg) && kind === 'js') return;
    const k = `${kind}|${msg}`;
    if (errSeen.has(k) || errCount >= 12) return;
    errSeen.add(k); errCount++;
    start();
    push({ t: kind === 'js' ? 'error' : 'api_error', p: window.location.pathname, l: msg, ...extra });
    if (kind !== 'js') flush(); // a failed request is what the admin most needs to see: send it now
  } catch { /* ignore */ }
}

/** Failed fetch from lib/api.js: «POST /market/orders → 409 already_exists». Not for admin / owner / the beacons themselves. */
export function journeyApiError(method, path, status, code, message) {
  try {
    const p = String(path || '').split('?')[0];
    if (/^\/(owner|admin|site)(\/|$)/.test(p)) return;
    journeyError('api', `${method} ${p} → ${status || 'no connection'}${code ? ` ${code}` : ''}${message && status ? ` — ${String(message).slice(0, 80)}` : ''}`);
  } catch { /* ignore */ }
}
