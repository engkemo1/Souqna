/**
 * Visitor journeys (platform admin → رحلة الزوار).
 *
 * One row per browser session in `visit_sessions` + a short timeline in `visit_events`:
 * pages opened, searches (with how many results they returned), cart / checkout / order steps, errors the visitor hit, and when they left.
 *
 * Privacy / safety:
 *  - the browser's random id is stored only as a salted hash; the IP is stored masked (last part zeroed) and used once for the city lookup;
 *  - order-tracking links and other secret tokens inside URLs are replaced by «…»; query strings are dropped; long digit runs in text are hidden;
 *  - hard caps (events per session / per request, text length) and a per-session + per-IP rate limit; rows older than RETAIN_DAYS are deleted.
 * Nothing in here may throw into the public API: callers get `false` on any problem.
 */
import crypto from 'node:crypto';
import { q, db, tx } from '../db/index.js';
import { config } from '../config.js';
import { cairoNow } from './sameDay.js';
import { checkRateLimit } from './rate-limit.js';
import { afterJourney } from './journey-alerts.js';
import { scoreOf, LEFT_REASONS } from './journey-score.js';
import { CRM_STATUS, crmOf, crmDue } from './visitor-crm.js';

db.exec(`
CREATE TABLE IF NOT EXISTS visit_sessions (
  id TEXT PRIMARY KEY, vid TEXT NOT NULL, started_at TEXT NOT NULL, last_seen TEXT NOT NULL, day TEXT NOT NULL,
  ip_mask TEXT, country TEXT, region TEXT, city TEXT, isp TEXT, geo_state TEXT,
  device TEXT, os TEXT, browser TEXT, screen TEXT, lang TEXT,
  source TEXT, camp TEXT, referrer TEXT, landing TEXT, last_path TEXT,
  pages INTEGER NOT NULL DEFAULT 0, searches INTEGER NOT NULL DEFAULT 0, zero_searches INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0, carts INTEGER NOT NULL DEFAULT 0, checkouts INTEGER NOT NULL DEFAULT 0,
  orders INTEGER NOT NULL DEFAULT 0, events INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_vs_day ON visit_sessions(day, last_seen);
CREATE INDEX IF NOT EXISTS idx_vs_seen ON visit_sessions(last_seen);
CREATE INDEX IF NOT EXISTS idx_vs_vid ON visit_sessions(vid);
CREATE TABLE IF NOT EXISTS visit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, sid TEXT NOT NULL, ts TEXT NOT NULL, type TEXT NOT NULL,
  path TEXT, label TEXT, n INTEGER
);
CREATE INDEX IF NOT EXISTS idx_ve_sid ON visit_events(sid, id);
CREATE INDEX IF NOT EXISTS idx_ve_type ON visit_events(type, ts);
`);
// the place the visitor himself gave (area picked / pinned on the map at checkout) — far more reliable than the IP
for (const [col, def] of [['declared_place', 'TEXT'], ['declared_via', 'TEXT'], ['geo_tries', 'INTEGER NOT NULL DEFAULT 0'],
  ['product_views', 'INTEGER NOT NULL DEFAULT 0'], ['cart_value', 'INTEGER NOT NULL DEFAULT 0'], ['order_numbers', 'TEXT'], ['alerted', 'TEXT'], ['checkout_at', 'TEXT'],
  ['contact_phone', 'TEXT'], ['contact_name', 'TEXT'], ['buyer_id', 'INTEGER'], ['offer_code', 'TEXT'], ['offer_at', 'TEXT'], ['offer_channel', 'TEXT']]) {
  if (!db.prepare('PRAGMA table_info(visit_sessions)').all().some((c) => c.name === col)) db.exec(`ALTER TABLE visit_sessions ADD COLUMN ${col} ${def}`);
}

export const RETAIN_DAYS = 45;
const MAX_EVENTS_PER_SESSION = 400;
const MAX_EVENTS_PER_REQUEST = 40;
const LIVE_MS = 5 * 60e3;
const TYPES = new Set(['page', 'search', 'stylist', 'place', 'contact', 'cart', 'checkout', 'order', 'error', 'api_error', 'leave', 'return', 'field', 'perf', 'reason']);
const CHECKOUT_FIELDS = new Set(['name', 'phone', 'governorate', 'city', 'address', 'map', 'coupon', 'notes']);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp\/|telegram|python|curl|wget|monitor|uptime|gtmetrix|pingdom|ahrefs|semrush|axios|node-fetch|go-http|libwww|httpclient|phantomjs|puppeteer|playwright|selenium|scrapy|pagespeed|chrome-lighthouse/i;
const SKIP_PATH = /^\/(admin|dashboard|pos|scan|setup)(\/|$)/;
export const PRODUCT_PATH = /^\/s\/[^/]+\/p\/[^/]+$/;
const SOURCES = ['app', 'whatsapp', 'instagram', 'facebook', 'tiktok', 'youtube', 'google', 'push', 'direct', 'other'];

const nowIso = () => new Date().toISOString();
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
/** Hide anything that looks like a phone / card number a visitor typed into a search box. */
const noDigits = (s) => s.replace(/\d[\d\s-]{7,}\d/g, '[رقم]');
/** Path only (no query, no hash) with secret tokens in the URL replaced. */
export function safePath(p) {
  let s = String(p ?? '').split('#')[0].split('?')[0].slice(0, 1500);
  try { s = decodeURIComponent(s); } catch { /* keep raw */ } // Arabic links are percent-encoded (9 characters per letter): undecoded, long product names were cut in half and shown as %D8%B7…
  s = s.slice(0, 200);
  if (!s.startsWith('/')) s = `/${s}`;
  return s.replace(/\/(track|request|look|setup|scan)\/[^/]+/gi, '/$1/…').slice(0, 160);
}
const redactTokens = (s) => s.replace(/\/(track|request|look|setup|scan)\/[A-Za-z0-9_-]{6,}/gi, '/$1/…');

// ---------------------------------------------------------------- device
export function parseUa(ua = '') {
  const u = String(ua);
  const device = /iPad|Tablet|PlayBook|Silk/i.test(u) || (/Android/i.test(u) && !/Mobile/i.test(u)) ? 'tablet' : /Mobi|iPhone|iPod|Android/i.test(u) ? 'mobile' : 'desktop';
  const os = /Android/i.test(u) ? 'Android' : /iPhone|iPad|iPod/i.test(u) ? 'iOS' : /Windows/i.test(u) ? 'Windows' : /Mac OS X|Macintosh/i.test(u) ? 'macOS' : /Linux|X11/i.test(u) ? 'Linux' : '';
  let browser = '';
  if (/^TwistApp\//.test(u)) browser = 'أبلكيشن تويست';
  else if (/FBAN|FBAV|FB_IAB/i.test(u)) browser = 'تطبيق فيسبوك';
  else if (/Instagram/i.test(u)) browser = 'تطبيق إنستجرام';
  else if (/musical_ly|Bytedance|TikTok/i.test(u)) browser = 'تطبيق تيك توك';
  else if (/Line\/|WhatsApp/i.test(u)) browser = 'تطبيق واتساب';
  else if (/SamsungBrowser/i.test(u)) browser = 'Samsung Internet';
  else if (/Edg\//i.test(u)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(u)) browser = 'Opera';
  else if (/Firefox|FxiOS/i.test(u)) browser = 'Firefox';
  else if (/Chrome|CriOS/i.test(u)) browser = 'Chrome';
  else if (/Safari/i.test(u)) browser = 'Safari';
  return { device, os, browser };
}

// ---------------------------------------------------------------- location
const GOV = {
  cairo: 'القاهرة', giza: 'الجيزة', alexandria: 'الإسكندرية', qalyubia: 'القليوبية', 'al qalyubia': 'القليوبية', sharqia: 'الشرقية', 'ash sharqia': 'الشرقية',
  dakahlia: 'الدقهلية', 'ad dakahliyah': 'الدقهلية', gharbia: 'الغربية', 'al gharbia': 'الغربية', menoufia: 'المنوفية', 'al minufiyah': 'المنوفية', monufia: 'المنوفية',
  beheira: 'البحيرة', 'al buhayrah': 'البحيرة', 'kafr el-sheikh': 'كفر الشيخ', 'kafr el sheikh': 'كفر الشيخ', damietta: 'دمياط', 'port said': 'بورسعيد', ismailia: 'الإسماعيلية',
  suez: 'السويس', fayoum: 'الفيوم', 'al fayyum': 'الفيوم', 'beni suef': 'بني سويف', 'bani suwayf': 'بني سويف', minya: 'المنيا', 'al minya': 'المنيا', asyut: 'أسيوط',
  sohag: 'سوهاج', qena: 'قنا', luxor: 'الأقصر', aswan: 'أسوان', 'red sea': 'البحر الأحمر', 'matrouh': 'مطروح', 'north sinai': 'شمال سيناء', 'south sinai': 'جنوب سيناء', 'new valley': 'الوادي الجديد',
};
const CITY = {
  banha: 'بنها', benha: 'بنها', tanta: 'طنطا', mansoura: 'المنصورة', 'al mansurah': 'المنصورة', zagazig: 'الزقازيق', shibin: 'شبين الكوم', 'shibin el kom': 'شبين الكوم', 'shebin el-kom': 'شبين الكوم',
  'shubra': 'شبرا', 'shubra el-kheima': 'شبرا الخيمة', 'shubra al khaymah': 'شبرا الخيمة', 'nasr city': 'مدينة نصر', 'new cairo': 'القاهرة الجديدة', 'heliopolis': 'مصر الجديدة', maadi: 'المعادي', 'sixth of october city': '٦ أكتوبر', '6th of october city': '٦ أكتوبر',
  'obour': 'العبور', 'al obour': 'العبور', 'qalyub': 'قليوب', 'khanka': 'الخانكة', 'el khanka': 'الخانكة', 'kafr shukr': 'كفر شكر', 'toukh': 'طوخ', 'qaha': 'قها', 'shibin al qanatir': 'شبين القناطر',
  'damanhur': 'دمنهور', 'kafr el-dawwar': 'كفر الدوار', 'port said': 'بورسعيد', 'ismailia': 'الإسماعيلية', 'suez': 'السويس', 'damietta': 'دمياط', 'hurghada': 'الغردقة', 'sharm el-sheikh': 'شرم الشيخ',
  'asyut': 'أسيوط', 'sohag': 'سوهاج', 'luxor': 'الأقصر', 'aswan': 'أسوان', 'minya': 'المنيا', 'fayoum': 'الفيوم', 'beni suef': 'بني سويف', cairo: 'القاهرة', giza: 'الجيزة', alexandria: 'الإسكندرية',
};
const key = (s) => String(s || '').toLowerCase().replace(/\bgovernorate\b/g, '').replace(/[^a-z\s'-]/g, '').replace(/\s+/g, ' ').trim();
export const arGov = (s) => GOV[key(s)] || GOV[key(s).replace(/^(al|el|ad|ash) /, '')] || '';
export const arCity = (s) => CITY[key(s)] || CITY[key(s).replace(/^(al|el|ad|ash) /, '')] || '';

export function maskIp(ip) {
  const s = String(ip || '').replace(/^::ffff:/i, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) return s.replace(/\.\d+$/, '.0');
  if (s.includes(':')) return `${s.split(':').slice(0, 3).join(':')}::`;
  return '';
}
const isPrivate = (ip) => {
  const s = String(ip || '').replace(/^::ffff:/i, '').toLowerCase();
  return !s || s === '::1' || /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s) || /^(fc|fd|fe80)/.test(s);
};

const geoCache = new Map(); // ip -> { at, geo|null }
const GEO_TTL = 12 * 3600e3;
const NEG_TTL = 10 * 60e3;
let geoFetch = (url) => fetch(url, { signal: AbortSignal.timeout(4000), headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null));
/** tests can swap the network call */
export const _setGeoFetch = (fn) => { geoFetch = fn; geoCache.clear(); };

export async function lookupGeo(ip) {
  const clean_ = String(ip || '').replace(/^::ffff:/i, '');
  if (isPrivate(clean_)) return { state: 'private' };
  const hit = geoCache.get(clean_);
  if (hit && Date.now() - hit.at < (hit.geo ? GEO_TTL : NEG_TTL)) return hit.geo ? { state: 'ok', ...hit.geo } : { state: 'fail' };
  let geo = null;
  const token = process.env.IPINFO_TOKEN; // optional: an ipinfo.io token gives the best city-level accuracy
  if (token) {
    try {
      const c = await geoFetch(`https://ipinfo.io/${encodeURIComponent(clean_)}?token=${encodeURIComponent(token)}`);
      if (c && !c.bogon && (c.city || c.region || c.country)) geo = { cc: c.country, country: c.country, region: c.region, city: c.city, isp: String(c.org || '').replace(/^AS\d+\s*/, '') };
    } catch { /* fall back to the free providers */ }
  }
  if (!geo) try {
    const a = await geoFetch(`https://ipwho.is/${encodeURIComponent(clean_)}?fields=success,country,country_code,region,city,connection`);
    if (a?.success) geo = { cc: a.country_code, country: a.country, region: a.region, city: a.city, isp: a.connection?.isp || '' };
  } catch { /* try the next provider */ }
  if (!geo) {
    try {
      const b = await geoFetch(`https://ipapi.co/${encodeURIComponent(clean_)}/json/`);
      if (b && !b.error && (b.city || b.region || b.country_name)) geo = { cc: b.country_code, country: b.country_name, region: b.region, city: b.city, isp: b.org || '' };
    } catch { /* give up quietly */ }
  }
  if (geoCache.size > 5000) geoCache.clear();
  geoCache.set(clean_, { at: Date.now(), geo });
  return geo ? { state: 'ok', ...geo } : { state: 'fail' };
}

async function fillGeo(sid, ip) {
  try {
    q.run('UPDATE visit_sessions SET geo_tries = geo_tries + 1 WHERE id = ?', [sid]);
    const g = await lookupGeo(ip);
    if (g.state !== 'ok') { q.run('UPDATE visit_sessions SET geo_state=? WHERE id=?', [g.state, sid]); return; }
    const eg = g.cc === 'EG';
    const region = eg ? (arGov(g.region) || g.region || '') : (g.region || '');
    const city = eg ? (arCity(g.city) || g.city || '') : (g.city || '');
    const country = eg ? 'مصر' : (g.country || '');
    q.run('UPDATE visit_sessions SET country=?, region=?, city=?, isp=?, geo_state=? WHERE id=?', [clean(country, 60), clean(region, 60), clean(city, 60), clean(g.isp, 80), 'ok', sid]);
  } catch { /* location is a nice-to-have */ }
}

// ---------------------------------------------------------------- recording
db.exec(`CREATE TABLE IF NOT EXISTS visitor_push (id INTEGER PRIMARY KEY AUTOINCREMENT, vid TEXT NOT NULL, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_vpush_vid ON visitor_push(vid);`);
export const hashVid = (vid) => crypto.createHash('sha256').update(`${vid}|${config.jwtSecret}|j`).digest('hex').slice(0, 12);
const tsOf = (t) => { const n = Number(t); const now = Date.now(); return new Date(Number.isFinite(n) && n > now - 3600e3 && n < now + 60e3 ? n : now).toISOString(); };

const retryAt = new Map();
function retryOk(sid) {
  const now = Date.now();
  if (now - (retryAt.get(sid) || 0) < 180e3) return false;
  if (retryAt.size > 2000) retryAt.clear();
  retryAt.set(sid, now);
  return true;
}

/** tests only */
export const _resetRetry = () => retryAt.clear();

let lastPrune = 0;
export function pruneJourneys(force = false) {
  const t = Date.now();
  if (!force && t - lastPrune < 6 * 3600e3) return 0;
  lastPrune = t;
  const cutoff = new Date(t - RETAIN_DAYS * 864e5).toISOString();
  tx(() => {
    db.prepare('DELETE FROM visit_events WHERE sid IN (SELECT id FROM visit_sessions WHERE last_seen < ?)').run(cutoff);
    db.prepare('DELETE FROM visit_sessions WHERE last_seen < ?').run(cutoff);
    db.prepare('DELETE FROM visit_alerts WHERE ts < ?').run(cutoff);
    db.prepare('DELETE FROM visitor_crm WHERE at < ? AND NOT EXISTS (SELECT 1 FROM visit_sessions s WHERE s.vid = visitor_crm.vid)').run(new Date(t - 180 * 864e5).toISOString());
  });
  return 1;
}

/**
 * body: { sid, vid, hb?, meta?: { w,h,lang,ref,src,camp,landing }, events: [{ t, ts, p, l, n }] }
 * returns true when stored.
 */
export function recordJourney(body, { ip = '', ua = '', buyerId = null } = {}) {
  try {
    if (!body || typeof body !== 'object') return false;
    if (BOT.test(String(ua))) return false;
    const sid = String(body.sid || '');
    const vid = String(body.vid || '');
    if (!/^[A-Za-z0-9]{10,32}$/.test(sid) || !/^[A-Za-z0-9_-]{12,40}$/.test(vid)) return false;
    try {
      checkRateLimit(`public:journey:${sid}`, { max: 150, windowMs: 600e3, code: 'rate_limited', message: 'slow down' });
      checkRateLimit(`public:journey-ip:${ip || 'x'}`, { max: 1500, windowMs: 600e3, code: 'rate_limited', message: 'slow down' });
    } catch { return false; }

    const raw = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS_PER_REQUEST) : [];
    const events = [];
    for (const e of raw) {
      if (!e || !TYPES.has(e.t)) continue;
      const path = e.p == null ? null : safePath(e.p);
      if (path && SKIP_PATH.test(path)) return false; // owner / admin / POS sessions are never tracked
      if (e.t === 'contact') { // a shopper typed a valid mobile number at checkout: kept for the admin's follow-up on abandoned carts (never in the event text)
        const [nm, ph] = String(e.l || '').split('|');
        const phone = String(ph || '').replace(/\D/g, '');
        if (!/^01[0-25]\d{8}$/.test(phone)) continue;
        events.push({ type: 'contact', ts: tsOf(e.ts), path: path, label: 'سجّل رقمه', n: null, phone, name: clean(String(nm || '').replace(/\d+/g, ''), 30) });
        continue;
      }
      if (e.t === 'field') { // which checkout field the shopper touched and whether it ended up filled — the field name only, never what was typed
        if (!CHECKOUT_FIELDS.has(e.l)) continue;
        events.push({ type: 'field', ts: tsOf(e.ts), path, label: e.l, n: e.n ? 1 : 0 });
        continue;
      }
      if (e.t === 'reason') { if (LEFT_REASONS[e.l]) events.push({ type: 'reason', ts: tsOf(e.ts), path, label: e.l, n: null }); continue; }
      if (e.t === 'perf') { // how long the first page took to load, in ms
        const ms = Math.round(Number(e.n));
        if (!Number.isFinite(ms) || ms < 50 || ms > 120000) continue;
        events.push({ type: 'perf', ts: tsOf(e.ts), path, label: null, n: ms });
        continue;
      }
      let label = e.l == null ? null : redactTokens(noDigits(clean(e.l, e.t === 'page' ? 90 : 160)));
      if (e.t === 'search' || e.t === 'stylist' || e.t === 'place') { if (!label) continue; }
      const n = e.n == null || !Number.isFinite(Number(e.n)) ? null : Math.max(0, Math.min(10000000, Math.round(Number(e.n))));
      events.push({ type: e.t, ts: tsOf(e.ts), path, label: label || null, n });
    }

    const meta = body.meta && typeof body.meta === 'object' ? body.meta : {};
    const existing = q.get('SELECT id, events, geo_state, geo_tries FROM visit_sessions WHERE id=?', [sid]);
    if (!existing && !events.length) return false; // a heartbeat can't start a session
    const now = nowIso();
    const isNew = !existing;
    if (isNew) {
      const u = parseUa(ua);
      const src = SOURCES.includes(meta.src) ? meta.src : 'direct';
      const firstPage = events.find((x) => x.type === 'page');
      q.run(`INSERT OR IGNORE INTO visit_sessions (id, vid, started_at, last_seen, day, ip_mask, device, os, browser, screen, lang, source, camp, referrer, landing, last_path)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
        sid, hashVid(vid), events[0]?.ts || now, now, cairoNow().date, maskIp(ip), u.device, u.os, u.browser,
        meta.w && meta.h ? `${Math.round(Number(meta.w)) || 0}×${Math.round(Number(meta.h)) || 0}` : null, clean(meta.lang, 12) || null,
        src, /^[a-z0-9_-]{1,40}$/.test(String(meta.camp || '')) ? meta.camp : null,
        meta.ref ? clean(String(meta.ref).replace(/^https?:\/\//, '').split(/[/?#]/)[0], 80) : null,
        firstPage?.path || (meta.landing ? safePath(meta.landing) : null), firstPage?.path || null,
      ]);
      retryAt.set(sid, Date.now());
      fillGeo(sid, ip); // async, never awaited
    } else if ((!existing.geo_state || existing.geo_state === 'fail') && existing.geo_tries < 4 && retryOk(sid)) {
      fillGeo(sid, ip); // the lookup service was unreachable the first time: try again on a later beacon (max 4 tries, 3 min apart)
    }
    const room = Math.max(0, MAX_EVENTS_PER_SESSION - (existing?.events || 0));
    const keep = events.slice(0, room);
    tx(() => {
      const ins = db.prepare('INSERT INTO visit_events (sid, ts, type, path, label, n) VALUES (?,?,?,?,?,?)');
      let pages = 0, searches = 0, zero = 0, errors = 0, carts = 0, checkouts = 0, orders = 0, lastPath = null, place = null, via = null;
      let prodViews = 0, cartValue = 0, checkoutAt = null, orderNos = [], cPhone = null, cName = null;
      for (const e of keep) {
        ins.run(sid, e.ts, e.type, e.path, e.label, e.n);
        if (e.type === 'page') { pages++; lastPath = e.path; if (PRODUCT_PATH.test(e.path || '')) prodViews++; }
        else if (e.type === 'contact') { cPhone = e.phone; cName = e.name || null; }
        else if (e.type === 'place') { place = clean(e.label, 80); via = e.n === 1 ? 'gps' : 'area'; }
        else if (e.type === 'search') { searches++; if (e.n === 0) zero++; }
        else if (e.type === 'error' || e.type === 'api_error') errors++;
        else if (e.type === 'cart') { carts++; cartValue += e.n || 0; }
        else if (e.type === 'checkout') { checkouts++; checkoutAt = e.ts; }
        else if (e.type === 'order') { orders++; orderNos.push(...String(e.label || '').match(/\b[A-Z]{2,4}-\d{3,8}\b/g) || []); }
      }
      db.prepare(`UPDATE visit_sessions SET last_seen=?, pages=pages+?, searches=searches+?, zero_searches=zero_searches+?, errors=errors+?, carts=carts+?, checkouts=checkouts+?, orders=orders+?, events=events+?,
                  last_path=COALESCE(?, last_path), declared_place=COALESCE(?, declared_place), declared_via=COALESCE(?, declared_via),
                  product_views=product_views+?, cart_value=cart_value+?, checkout_at=COALESCE(?, checkout_at), contact_phone=COALESCE(?, contact_phone), contact_name=COALESCE(?, contact_name), buyer_id=COALESCE(?, buyer_id) WHERE id=?`)
        .run(now, pages, searches, zero, errors, carts, checkouts, orders, keep.length, lastPath, place, via, prodViews, cartValue, checkoutAt, cPhone, cName, Number.isInteger(buyerId) ? buyerId : null, sid);
      if (orderNos.length) {
        const have = String(db.prepare('SELECT order_numbers AS o FROM visit_sessions WHERE id=?').get(sid)?.o || '').split(',').filter(Boolean);
        db.prepare('UPDATE visit_sessions SET order_numbers=? WHERE id=?').run([...new Set([...have, ...orderNos])].slice(0, 12).join(','), sid);
      }
    });
    pruneJourneys();
    afterJourney(sid, keep);
    return true;
  } catch (e) {
    console.error('[journey]', e?.message || e);
    return false;
  }
}

// ---------------------------------------------------------------- admin reads
const RANGES = { today: 0, yesterday: 1, '7d': 6, '30d': 29 };
const shift = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function rangeOf(range) {
  const today = cairoNow().date;
  if (range === 'yesterday') { const y = shift(today, -1); return { from: y, to: y }; }
  return { from: shift(today, -(RANGES[range] ?? 0)), to: today };
}
const like = (s) => `%${String(s).replace(/[%_\\]/g, (m) => `\\${m}`)}%`;

const PRIOR = '(SELECT COUNT(*) FROM visit_sessions x WHERE x.vid = s.vid AND x.started_at < s.started_at)';
/** scoreOf() (journey-score.js) written in SQL, so the list can be sorted and filtered by interest before it is cut into pages. Keep the two in step. */
const scoreSql = () => `(CASE WHEN s.orders > 0 THEN 0 ELSE MIN(100, MIN(s.product_views,5)*3 + (s.carts>0)*20 + (s.checkouts>0)*25 + (COALESCE(s.contact_phone,'')<>'' OR COALESCE(s.buyer_id,0)<>0)*15
  + (s.searches>0)*5 + MIN(${PRIOR},3)*5 + (s.pages>=8)*5 + (s.cart_value>=1000)*5 + (s.last_seen > '${new Date(Date.now() - 30 * 60e3).toISOString()}')*10) END)`;
const HAS_PUSH_SQL = '(EXISTS (SELECT 1 FROM visitor_push vp WHERE vp.vid = s.vid) OR (s.buyer_id IS NOT NULL AND EXISTS (SELECT 1 FROM buyer_push bp WHERE bp.buyer_id = s.buyer_id)))';
const PHONE_SQL = "COALESCE(NULLIF(s.contact_phone,''), (SELECT phone FROM buyers b WHERE b.id = s.buyer_id))";
export const VISIT_SORTS = {
  recent: 's.last_seen DESC', score: 'score DESC, s.last_seen DESC', cart: 's.cart_value DESC, s.last_seen DESC', pages: 's.pages DESC, s.last_seen DESC',
  long: '(julianday(s.last_seen) - julianday(s.started_at)) DESC, s.last_seen DESC', follow: "CASE WHEN crm.follow_at IS NULL THEN 1 ELSE 0 END, crm.follow_at, s.last_seen DESC",
};

/**
 * filter = the stage of the visit; the rest narrows it further: source, device, kind (new / back), contact (phone / none), push (yes / no), heat,
 * crm (a follow-up status, starred, note, due or none), min_cart, people=1 (each device once: its latest visit in the range).
 */
export function visitorsList({ range = 'today', filter = 'all', term = '', limit = 30, offset = 0, sort = 'recent', source = '', device = '', kind = '', contact = '', push = '', heat = '', crm = '', minCart = 0, people = false } = {}) {
  const { from, to } = rangeOf(range);
  const where = ['s.day BETWEEN ? AND ?'];
  const p = [from, to];
  const liveCut = new Date(Date.now() - LIVE_MS).toISOString();
  if (filter === 'live') { where.push('s.last_seen >= ?'); p.push(liveCut); }
  else if (filter === 'search') where.push('s.searches > 0');
  else if (filter === 'zero') where.push('s.zero_searches > 0');
  else if (filter === 'error') where.push('s.errors > 0');
  else if (filter === 'abandoned') where.push('(s.carts > 0 OR s.checkouts > 0) AND s.orders = 0');
  else if (filter === 'checkout') where.push('s.checkouts > 0 AND s.orders = 0');
  else if (filter === 'ordered') where.push('s.orders > 0');
  else if (filter === 'bounced') where.push('s.pages <= 1 AND s.searches = 0 AND s.carts = 0 AND s.checkouts = 0 AND s.orders = 0');
  if (SOURCES.includes(source)) { where.push('s.source = ?'); p.push(source); }
  if (['mobile', 'tablet', 'desktop'].includes(device)) { where.push('s.device = ?'); p.push(device); }
  if (kind === 'new') where.push(`${PRIOR} = 0`); else if (kind === 'back') where.push(`${PRIOR} > 0`);
  if (contact === 'phone') where.push(`${PHONE_SQL} IS NOT NULL`); else if (contact === 'none') where.push(`${PHONE_SQL} IS NULL`);
  if (push === 'yes') where.push(HAS_PUSH_SQL); else if (push === 'no') where.push(`NOT ${HAS_PUSH_SQL}`);
  const score = scoreSql();
  if (heat === 'hot') where.push(`${score} >= 60`); else if (heat === 'warm') where.push(`${score} BETWEEN 30 AND 59`);
  if (crm === 'none') where.push('crm.vid IS NULL');
  else if (crm === 'starred') where.push('crm.starred = 1');
  else if (crm === 'note') where.push("crm.note <> ''");
  else if (crm === 'due') { where.push("crm.follow_at <= ? AND crm.status NOT IN ('won','lost')"); p.push(cairoNow().date); }
  else if (CRM_STATUS[crm]) { where.push('crm.status = ?'); p.push(crm); }
  if (Number(minCart) > 0) { where.push('s.cart_value >= ?'); p.push(Math.round(Number(minCart))); }
  const t = clean(term, 60);
  if (t) {
    const l = like(t);
    where.push(`(s.declared_place LIKE ? ESCAPE '\\' OR s.city LIKE ? ESCAPE '\\' OR s.region LIKE ? ESCAPE '\\' OR s.country LIKE ? ESCAPE '\\' OR s.landing LIKE ? ESCAPE '\\' OR s.last_path LIKE ? ESCAPE '\\' OR s.id LIKE ? ESCAPE '\\' OR s.vid LIKE ? ESCAPE '\\' OR s.source LIKE ? ESCAPE '\\' OR s.browser LIKE ? ESCAPE '\\'
      OR s.contact_phone LIKE ? ESCAPE '\\' OR s.contact_name LIKE ? ESCAPE '\\' OR s.order_numbers LIKE ? ESCAPE '\\' OR s.camp LIKE ? ESCAPE '\\' OR crm.note LIKE ? ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM visit_events e WHERE e.sid = s.id AND (e.label LIKE ? ESCAPE '\\' OR e.path LIKE ? ESCAPE '\\')))`);
    p.push(...Array(17).fill(l));
  }
  let W = where.join(' AND ');
  // one line per person: drop a visit when the same device has a later one that also matches the filters
  if (people) { const later = W.replace(/\bs\./g, 'z.'); W += ` AND NOT EXISTS (SELECT 1 FROM visit_sessions z WHERE z.vid = s.vid AND z.started_at > s.started_at AND ${later})`; p.push(...p); }
  const FROM = 'FROM visit_sessions s LEFT JOIN visitor_crm crm ON crm.vid = s.vid';
  const total = q.val(`SELECT COUNT(*) ${FROM} WHERE ${W}`, p) || 0;
  const rows = q.all(`SELECT s.*, ${PRIOR} AS prior, ${score} AS score, ${PHONE_SQL} AS phone, COALESCE(NULLIF(s.contact_name,''), (SELECT name FROM buyers b WHERE b.id = s.buyer_id)) AS name, ${HAS_PUSH_SQL} AS has_push,
      crm.status AS crm_status, crm.starred AS starred, crm.follow_at AS follow_at, COALESCE(crm.note,'') AS crm_note,
      (SELECT group_concat(label, ' ، ') FROM (SELECT label FROM visit_events WHERE sid = s.id AND type = 'search' ORDER BY id LIMIT 3)) AS queries,
      (SELECT group_concat(label, ' ، ') FROM (SELECT DISTINCT label FROM visit_events WHERE sid = s.id AND type = 'cart' AND label IS NOT NULL ORDER BY id LIMIT 2)) AS cart_items,
      (SELECT label FROM visit_events WHERE sid = s.id AND type IN ('error','api_error') ORDER BY id LIMIT 1) AS first_error
    ${FROM} WHERE ${W} ORDER BY ${VISIT_SORTS[sort] || VISIT_SORTS.recent} LIMIT ? OFFSET ?`, [...p, Math.min(5000, Math.max(1, limit)), Math.max(0, offset)])
    .map((r) => ({ ...r, live: r.last_seen >= liveCut, ...scoreOf(r) }));
  return { range, from, to, total, sessions: rows };
}

/** The same numbers one period earlier. Today is compared with yesterday up to this same minute, so a morning never looks like a drop. */
function previousCards(range, from, to) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  const cut = to === cairoNow().date ? new Date(Date.now() - days * 864e5).toISOString() : '9999';
  const r = q.get(`SELECT COUNT(*) AS sessions, COUNT(DISTINCT vid) AS visitors, COALESCE(SUM((carts > 0 OR checkouts > 0) AND orders = 0),0) AS abandoned, COALESCE(SUM(orders > 0),0) AS ordered, COALESCE(SUM(errors > 0),0) AS errors,
      COALESCE(SUM(CASE WHEN orders = 0 THEN cart_value ELSE 0 END),0) AS lostValue FROM visit_sessions WHERE day BETWEEN ? AND ? AND started_at <= ?`, [shift(from, -days), shift(to, -days), cut]);
  return { ...r, convRate: r.sessions ? Math.round((r.ordered / r.sessions) * 1000) / 10 : null };
}

/** Visits, left carts and orders over the period: by hour (Cairo) for one day, by day for longer. Empty slots are kept. */
function seriesOf(from, to) {
  const rows = q.all('SELECT day, started_at, (carts > 0 OR checkouts > 0) AND orders = 0 AS left_cart, orders > 0 AS ordered FROM visit_sessions WHERE day BETWEEN ? AND ?', [from, to]);
  const hourly = from === to;
  const m = new Map();
  if (hourly) for (let h = 0; h < 24; h++) m.set(String(h), { key: String(h), sessions: 0, abandoned: 0, ordered: 0 });
  else for (let d = from; d <= to; d = shift(d, 1)) m.set(d, { key: d, sessions: 0, abandoned: 0, ordered: 0 });
  const hf = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', hour: 'numeric', hourCycle: 'h23' });
  for (const r of rows) {
    const o = m.get(hourly ? String(Number(hf.format(new Date(r.started_at))) % 24) : r.day);
    if (o) { o.sessions++; if (r.left_cart) o.abandoned++; if (r.ordered) o.ordered++; }
  }
  return { unit: hourly ? 'hour' : 'day', points: [...m.values()] };
}

export function visitorsStats({ range = 'today' } = {}) {
  const { from, to } = rangeOf(range);
  const liveCut = new Date(Date.now() - LIVE_MS).toISOString();
  const one = (sql, p = [from, to]) => q.val(sql, p) || 0;
  const W = 'day BETWEEN ? AND ?';
  const cards = {
    live: one('SELECT COUNT(*) FROM visit_sessions WHERE last_seen >= ?', [liveCut]),
    sessions: one(`SELECT COUNT(*) FROM visit_sessions WHERE ${W}`),
    visitors: one(`SELECT COUNT(DISTINCT vid) FROM visit_sessions WHERE ${W}`),
    searched: one(`SELECT COUNT(*) FROM visit_sessions WHERE ${W} AND searches > 0`),
    zero: one(`SELECT COUNT(*) FROM visit_sessions WHERE ${W} AND zero_searches > 0`),
    errors: one(`SELECT COUNT(*) FROM visit_sessions WHERE ${W} AND errors > 0`),
    abandoned: one(`SELECT COUNT(*) FROM visit_sessions WHERE ${W} AND (carts > 0 OR checkouts > 0) AND orders = 0`),
    ordered: one(`SELECT COUNT(*) FROM visit_sessions WHERE ${W} AND orders > 0`),
  };
  // typing is logged as it happens ("برفيوم" → "برفيوم حري" → "برفيوم حريمي"): inside one visit, a search that is only the start of a longer one is the same search, so keep the longest
  const searchRows = q.all(`SELECT e.sid AS sid, lower(trim(e.label)) AS term, e.n AS n
      FROM visit_events e JOIN visit_sessions s ON s.id = e.sid WHERE e.type = 'search' AND e.label IS NOT NULL AND s.day BETWEEN ? AND ?`, [from, to]);
  const bySid = new Map();
  for (const r of searchRows) { if (!r.term) continue; (bySid.get(r.sid) || bySid.set(r.sid, []).get(r.sid)).push(r); }
  const agg = new Map();
  for (const rows of bySid.values()) {
    const terms = [...new Set(rows.map((r) => r.term))];
    for (const t of terms) {
      if (terms.some((o) => o !== t && o.length > t.length && o.startsWith(t))) continue;
      const mine = rows.filter((r) => r.term === t);
      const a = agg.get(t) || { term: t, visitors: 0, times: 0, results: 0 };
      a.visitors += 1; a.times += mine.length; a.results = Math.max(a.results, ...mine.map((r) => Number(r.n) || 0));
      agg.set(t, a);
    }
  }
  // quality numbers: how many left at once, new vs coming back, how long they stayed, and the real orders table next to what the tracker saw
  cards.bounced = one(`SELECT COUNT(*) FROM visit_sessions WHERE ${W} AND pages <= 1 AND searches = 0 AND carts = 0 AND checkouts = 0 AND orders = 0`);
  cards.returning = one(`SELECT COUNT(*) FROM visit_sessions s WHERE ${W} AND EXISTS (SELECT 1 FROM visit_sessions x WHERE x.vid = s.vid AND x.started_at < s.started_at)`);
  cards.newVisitors = Math.max(0, cards.sessions - cards.returning);
  cards.avgSeconds = Math.round(one(`SELECT AVG(MIN((julianday(last_seen) - julianday(started_at)) * 86400, 1800)) FROM visit_sessions WHERE ${W} AND (julianday(last_seen) - julianday(started_at)) * 86400 >= 5`));
  cards.avgPages = Math.round(one(`SELECT AVG(pages) FROM visit_sessions WHERE ${W} AND pages > 0`) * 10) / 10;
  cards.convRate = cards.sessions ? Math.round((cards.ordered / cards.sessions) * 1000) / 10 : null;
  try { // real orders (Cairo days) — the tracker can miss an order if the shopper closed the tab before the beacon left
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' });
    cards.realOrders = q.all("SELECT created_at FROM orders WHERE status <> 'cancelled' AND substr(created_at,1,10) >= ?", [shift(from, -1)])
      .filter((o) => { const t = new Date(String(o.created_at).includes('T') ? o.created_at : `${o.created_at.replace(' ', 'T')}Z`); if (Number.isNaN(+t)) return false; const d = fmt.format(t); return d >= from && d <= to; }).length;
  } catch { cards.realOrders = null; }
  cards.lostValue = one(`SELECT COALESCE(SUM(cart_value),0) FROM visit_sessions WHERE ${W} AND orders = 0`);
  cards.checkout = one(`SELECT COUNT(*) FROM visit_sessions WHERE ${W} AND checkouts > 0 AND orders = 0`);
  cards.due = crmDue();
  const topSearches = [...agg.values()].sort((a, b) => b.visitors - a.visitors || b.times - a.times).slice(0, 12);
  const topExits = q.all(`SELECT last_path AS path, COUNT(*) AS n FROM visit_sessions WHERE ${W} AND orders = 0 AND last_path IS NOT NULL GROUP BY last_path ORDER BY n DESC LIMIT 8`, [from, to]);
  const topErrors = q.all(`SELECT e.label AS label, e.type AS type, COUNT(*) AS times, COUNT(DISTINCT e.sid) AS visitors, MAX(e.ts) AS last_at
      FROM visit_events e JOIN visit_sessions s ON s.id = e.sid WHERE e.type IN ('error','api_error') AND s.day BETWEEN ? AND ?
      GROUP BY e.label ORDER BY visitors DESC, times DESC LIMIT 8`, [from, to]);
  // declared place (from the order form) wins over the IP guess; `sure` = how many of them are confirmed that way
  const places = q.all(`SELECT COALESCE(NULLIF(declared_place,''), NULLIF(city,''), NULLIF(region,''), 'غير معروف') AS place,
      CASE WHEN declared_place IS NOT NULL AND declared_place != '' THEN '' ELSE COALESCE(NULLIF(region,''),'') END AS region,
      SUM(CASE WHEN declared_place IS NOT NULL AND declared_place != '' THEN 1 ELSE 0 END) AS sure, COUNT(*) AS n
      FROM visit_sessions WHERE ${W} GROUP BY place, region ORDER BY n DESC LIMIT 10`, [from, to]);
  const devices = q.all(`SELECT device, COUNT(*) AS n FROM visit_sessions WHERE ${W} GROUP BY device ORDER BY n DESC`, [from, to]);
  const sources = q.all(`SELECT source, COUNT(*) AS n FROM visit_sessions WHERE ${W} GROUP BY source ORDER BY n DESC`, [from, to]);
  return { range, from, to, cards, prev: previousCards(range, from, to), series: seriesOf(from, to), topSearches, topExits, topErrors, places, devices, sources };
}

export function visitorDetail(sid) {
  const s = q.get(`SELECT s.*, b.phone AS buyer_phone, b.name AS buyer_name,
      ((SELECT COUNT(*) FROM buyer_push p WHERE p.buyer_id = s.buyer_id) + (SELECT COUNT(*) FROM visitor_push vp WHERE vp.vid = s.vid)) AS push_devices,
      (SELECT COUNT(*) FROM orders o WHERE s.offer_code IS NOT NULL AND UPPER(o.coupon_code) = UPPER(s.offer_code) AND o.status <> 'cancelled') AS offer_used
    FROM visit_sessions s LEFT JOIN buyers b ON b.id = s.buyer_id WHERE s.id = ?`, [String(sid || '')]);
  if (!s) return null;
  const events = q.all('SELECT id, ts, type, path, label, n FROM visit_events WHERE sid = ? ORDER BY id LIMIT 500', [s.id]);
  const earlier = q.all('SELECT id, started_at, day, pages, searches, orders, errors, last_path FROM visit_sessions WHERE vid = ? AND id != ? ORDER BY started_at DESC LIMIT 8', [s.vid, s.id]);
  // the person behind the device: everything they did here so far (orders by phone or account)
  const phone10 = String(s.contact_phone || s.buyer_phone || '').replace(/\D/g, '').slice(-10);
  const bought = q.get("SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS spent FROM orders WHERE status <> 'cancelled' AND ((? <> '' AND substr(phone,-10) = ?) OR (? > 0 AND buyer_id = ?))", [phone10, phone10, s.buyer_id || 0, s.buyer_id || 0]);
  const person = { visits: earlier.length ? q.val('SELECT COUNT(*) FROM visit_sessions WHERE vid = ?', [s.vid]) : 1, first_at: q.val('SELECT MIN(started_at) FROM visit_sessions WHERE vid = ?', [s.vid]), orders: bought.orders, spent: Math.round(bought.spent) };
  const { score, heat } = scoreOf({ ...s, prior: person.visits - 1 });
  return { crm: crmOf(s.vid), person, session: { ...s, score, heat, live: s.last_seen >= new Date(Date.now() - LIVE_MS).toISOString() }, events, earlier };
}
