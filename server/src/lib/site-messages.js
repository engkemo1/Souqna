/**
 * Reaching visitors who never allowed notifications: a small personal card that waits for them on the site and shows the next time they open it.
 * It needs no permission, no phone number and costs nothing. Three ways in:
 *  1. an offer the admin sends from a visit (sendOffer) also leaves its card here;
 *  2. a message to the whole «من غير إشعارات» group, with an optional shared code;
 *  3. the automatic «سلتك لسه مستنياك» card for someone who comes back to a left cart (no discount, journey_settings.silent_on, on by default).
 * People can also leave their WhatsApp number on the cart page («ابعتلي سلتي»): kept with their consent, and the admin sends by hand.
 */
import crypto from 'node:crypto';
import { q, db, insert, tx } from '../db/index.js';
import { AppError } from './errors.js';
import { hashVid } from './journeys.js';
import { isOptedOut } from './optout.js';
import { normPhone } from './phone.js';

db.exec(`CREATE TABLE IF NOT EXISTS visitor_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, vid TEXT NOT NULL, buyer_id INTEGER, sid TEXT, kind TEXT NOT NULL DEFAULT 'offer', batch TEXT,
  title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', code TEXT, url TEXT NOT NULL DEFAULT '/market-cart',
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL, seen_at TEXT, clicked_at TEXT, closed_at TEXT);
CREATE INDEX IF NOT EXISTS idx_vmsg_vid ON visitor_messages(vid, id);
CREATE INDEX IF NOT EXISTS idx_vmsg_buyer ON visitor_messages(buyer_id, id);
CREATE INDEX IF NOT EXISTS idx_vmsg_created ON visitor_messages(created_at);
CREATE TABLE IF NOT EXISTS visitor_wa_optin (vid TEXT PRIMARY KEY, phone TEXT NOT NULL, name TEXT, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journey_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);

const DAY = 864e5;
const VID = /^[A-Za-z0-9_-]{12,40}$/;
const iso = (ms) => new Date(ms).toISOString();
const cut = (v, n) => String(v ?? '').replace(/<[^>]*>/g, '').trim().slice(0, n);
const fmt = (v) => Number(v || 0).toLocaleString('en-US');
const cleanVid = (vid) => { if (!VID.test(String(vid || ''))) throw new AppError(422, 'validation_failed', 'bad vid'); return hashVid(String(vid)); };
const cartOf = (sid) => q.all("SELECT DISTINCT label FROM visit_events WHERE sid=? AND type='cart' AND label IS NOT NULL ORDER BY id LIMIT 8", [sid]).map((x) => String(x.label).slice(0, 50));

/** Leaves one card for this visitor. A newer card replaces the waiting one, so nobody meets a pile of messages. */
export function leaveMessage({ vid, buyerId = null, sid = null, kind = 'offer', batch = null, title, body = '', code = null, url = '/market-cart', days = 7 }, nowMs = Date.now()) {
  if (!vid) return null;
  const now = iso(nowMs);
  q.run('UPDATE visitor_messages SET closed_at=? WHERE vid=? AND closed_at IS NULL', [now, vid]);
  return insert('visitor_messages', { vid, buyer_id: buyerId, sid, kind, batch, title: cut(title, 90), body: cut(body, 400), code, url, created_at: now, expires_at: iso(nowMs + Math.max(1, days) * DAY) });
}

export const silentOn = () => q.val("SELECT v FROM journey_settings WHERE k='silent_on'") !== '0';
export function setSilentOn(on) { q.run("INSERT INTO journey_settings (k, v) VALUES ('silent_on', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", [on ? '1' : '0']); return silentOn(); }

const boughtSince = (vid, at) => !!q.get('SELECT 1 AS x FROM visit_sessions WHERE vid=? AND orders>0 AND last_seen >= ? LIMIT 1', [vid, at]);
const codeUsed = (code) => !!code && q.val("SELECT COUNT(*) FROM orders WHERE UPPER(coupon_code)=UPPER(?) AND status<>'cancelled'", [code]) > 0;
const publicView = (m) => ({ id: m.id, kind: m.kind, title: m.title, body: m.body, code: m.code || null, url: m.url, expires: m.expires_at.slice(0, 10) });

/** The card this browser should show now, or null. Showing it marks it as seen. */
export function messageFor(rawVid, { buyer = null, hasCart = true } = {}, nowMs = Date.now()) {
  const vid = cleanVid(rawVid);
  const now = iso(nowMs);
  if (buyer && isOptedOut({ phone: buyer.phone, buyerId: buyer.id })) return null;
  let m = q.get(`SELECT * FROM visitor_messages WHERE (vid=? OR (buyer_id IS NOT NULL AND buyer_id=?)) AND closed_at IS NULL AND clicked_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1`, [vid, buyer?.id ?? -1, now]);
  // They bought in the meantime (this visit or another): the message has done its job.
  if (m && (boughtSince(m.vid, m.created_at) || (m.kind !== 'group' && codeUsed(m.code)))) { q.run('UPDATE visitor_messages SET closed_at=? WHERE id=?', [now, m.id]); m = null; }
  if (m?.kind === 'cart' && !hasCart) return null; // emptied the cart, or already looking at it: not shown, not counted as seen
  if (!m && hasCart && silentOn()) m = autoCard(vid, buyer, nowMs);
  if (!m) return null;
  q.run('UPDATE visitor_messages SET seen_at=COALESCE(seen_at, ?) WHERE id=?', [now, m.id]);
  return publicView(m);
}

/** Came back 30 minutes to 14 days after leaving a cart: one plain reminder (no discount), at most one every three days. */
function autoCard(vid, buyer, nowMs) {
  const s = q.get(`SELECT id, buyer_id, cart_value, contact_phone, last_seen FROM visit_sessions WHERE vid=? AND orders=0 AND cart_value>0 AND last_seen BETWEEN ? AND ? ORDER BY last_seen DESC LIMIT 1`, [vid, iso(nowMs - 14 * DAY), iso(nowMs - 30 * 60e3)]);
  if (!s || boughtSince(vid, s.last_seen)) return null;
  if (isOptedOut({ phone: s.contact_phone, buyerId: s.buyer_id })) return null;
  if (q.get('SELECT 1 AS x FROM visitor_messages WHERE vid=? AND created_at > ? LIMIT 1', [vid, iso(nowMs - 3 * DAY)])) return null;
  const items = cartOf(s.id);
  const more = items.length > 2 ? ` و${items.length - 2} كمان` : '';
  const id = leaveMessage({ vid, buyerId: buyer?.id ?? s.buyer_id ?? null, sid: s.id, kind: 'cart', title: 'سلتك لسه مستنياك', body: `${items.length ? `${items.slice(0, 2).join('، ')}${more}\n` : ''}الإجمالي ${fmt(s.cart_value)} ج.م. كمّل طلبك من مكان ما وقفت.`, url: '/market-cart?src=site&camp=cart_card', days: 3 }, nowMs);
  return q.get('SELECT * FROM visitor_messages WHERE id=?', [id]);
}

/** The visitor opened or closed the card. Only the browser (or account) it was left for can change it. */
export function answerMessage(rawVid, id, action, { buyer = null } = {}) {
  const vid = cleanVid(rawVid);
  const col = action === 'click' ? 'clicked_at' : 'closed_at';
  return q.run(`UPDATE visitor_messages SET ${col}=COALESCE(${col}, ?) WHERE id=? AND (vid=? OR (buyer_id IS NOT NULL AND buyer_id=?))`, [iso(Date.now()), Number(id) || 0, vid, buyer?.id ?? -1]).changes > 0;
}

/** «ابعتلي سلتي على واتساب»: the number the visitor typed and agreed to be contacted on. Nothing is sent by itself. */
export function saveWaOptin(rawVid, { phone, name = '' }) {
  const vid = cleanVid(rawVid);
  const ph = normPhone(phone);
  if (!/^01[0125]\d{8}$/.test(ph)) throw new AppError(422, 'validation_failed', 'رقم الموبايل مش صحيح.', { phone: 'phone_invalid' });
  const nm = cut(name, 40);
  q.run('INSERT INTO visitor_wa_optin (vid, phone, name, at) VALUES (?,?,?,?) ON CONFLICT(vid) DO UPDATE SET phone=excluded.phone, name=COALESCE(NULLIF(excluded.name,\'\'), name), at=excluded.at', [vid, ph, nm, iso(Date.now())]);
  // the open visit gets the number too, so every abandoned-cart screen can use it at once
  q.run("UPDATE visit_sessions SET contact_phone=?, contact_name=COALESCE(NULLIF(?,''), contact_name) WHERE id=(SELECT id FROM visit_sessions WHERE vid=? ORDER BY last_seen DESC LIMIT 1)", [ph, nm, vid]);
  return { ok: true };
}

/* ───────── admin: people without notifications ───────── */
const NO_PUSH = `NOT EXISTS (SELECT 1 FROM visitor_push vp WHERE vp.vid = s.vid) AND (s.buyer_id IS NULL OR (NOT EXISTS (SELECT 1 FROM buyer_push bp WHERE bp.buyer_id = s.buyer_id) AND NOT EXISTS (SELECT 1 FROM fcm_devices f WHERE f.audience='shopper' AND f.buyer_id = s.buyer_id)))`;
const RANGE_DAYS = { today: 1, '7d': 7, '30d': 30, all: 60 };
export const SEGMENTS = { cart: 'سابوا سلة', viewed: 'اتفرجوا على منتجات', all: 'كل اللي دخلوا' };

/** One line per person (their latest visit in the range), without anyone who bought afterwards. */
function people(range, nowMs) {
  const since = iso(nowMs - (RANGE_DAYS[range] || 7) * DAY);
  const rows = q.all(`SELECT s.vid, s.id AS sid, s.buyer_id, s.last_seen, s.source, s.device, s.city, s.declared_place, MAX(s.last_seen) AS last,
      MAX(s.cart_value) AS cart_value, SUM(s.product_views) AS views, SUM(s.pages) AS pages, SUM(s.orders) AS orders, COUNT(*) AS visits,
      MAX(CASE WHEN ${NO_PUSH} THEN 0 ELSE 1 END) AS has_push,
      (SELECT x.id FROM visit_sessions x WHERE x.vid=s.vid AND x.cart_value>0 AND x.last_seen >= ? ORDER BY x.last_seen DESC LIMIT 1) AS cart_sid,
      COALESCE((SELECT phone FROM visitor_wa_optin w WHERE w.vid=s.vid), (SELECT x.contact_phone FROM visit_sessions x WHERE x.vid=s.vid AND x.contact_phone IS NOT NULL ORDER BY x.last_seen DESC LIMIT 1), (SELECT phone FROM buyers b WHERE b.id=s.buyer_id)) AS phone,
      COALESCE((SELECT NULLIF(name,'') FROM visitor_wa_optin w WHERE w.vid=s.vid), (SELECT NULLIF(x.contact_name,'') FROM visit_sessions x WHERE x.vid=s.vid AND x.contact_name IS NOT NULL ORDER BY x.last_seen DESC LIMIT 1), (SELECT name FROM buyers b WHERE b.id=s.buyer_id)) AS name,
      EXISTS (SELECT 1 FROM visitor_wa_optin w WHERE w.vid=s.vid) AS wa_asked
    FROM visit_sessions s WHERE s.last_seen >= ? GROUP BY s.vid ORDER BY last DESC LIMIT 20000`, [since, since]);
  return rows;
}
const inSegment = (p, segment) => (segment === 'cart' ? p.cart_value > 0 : segment === 'viewed' ? p.views > 0 : true);

export function silentVisitors({ range = '7d', segment = 'cart', page = 1, limit = 20 } = {}, nowMs = Date.now()) {
  const all = people(range, nowMs);
  const silent = all.filter((p) => !p.has_push && !p.orders);
  const segs = Object.fromEntries(Object.keys(SEGMENTS).map((k) => [k, silent.filter((p) => inSegment(p, k)).length]));
  const rows = silent.filter((p) => inSegment(p, segment));
  const at = Math.max(0, (Math.max(1, page) - 1) * limit);
  const items = rows.slice(at, at + limit).map((p) => {
    const optedOut = isOptedOut({ phone: p.phone, buyerId: p.buyer_id });
    const m = q.get('SELECT kind, code, created_at, seen_at, clicked_at, closed_at, expires_at FROM visitor_messages WHERE vid=? ORDER BY id DESC LIMIT 1', [p.vid]);
    return {
      id: p.cart_sid || p.sid, vid: p.vid, name: p.name || '', phone: p.phone || '', wa_asked: !!p.wa_asked, opted_out: optedOut,
      last_seen: p.last, visits: p.visits, pages: p.pages, views: p.views, source: p.source, device: p.device, place: p.declared_place || p.city || '',
      cart_value: p.cart_value || 0, items: p.cart_sid ? cartOf(p.cart_sid).slice(0, 3).join('، ') : '',
      channel: optedOut ? 'none' : p.phone ? 'whatsapp' : 'site',
      message: m ? { kind: m.kind, code: m.code, at: m.created_at, state: m.clicked_at ? 'clicked' : m.seen_at ? 'seen' : m.closed_at ? 'closed' : m.expires_at < iso(nowMs) ? 'expired' : 'waiting' } : null,
    };
  });
  const since30 = iso(nowMs - 30 * DAY);
  const sent = q.get('SELECT COUNT(*) AS sent, COUNT(seen_at) AS seen, COUNT(clicked_at) AS clicked FROM visitor_messages WHERE created_at >= ?', [since30]);
  const money = q.get(`SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue FROM orders WHERE status<>'cancelled' AND coupon_code IS NOT NULL AND UPPER(coupon_code) IN (SELECT DISTINCT UPPER(code) FROM visitor_messages WHERE code IS NOT NULL AND created_at >= ?)`, [since30]);
  return {
    range, segment, page: Math.max(1, page), pages: Math.max(1, Math.ceil(rows.length / limit)), total: rows.length, segments: segs, items,
    people: { all: all.length, push: all.filter((p) => p.has_push).length, silent: silent.length, whatsapp: silent.filter((p) => p.phone).length, asked: silent.filter((p) => p.wa_asked).length },
    results: { ...sent, orders: money.orders, revenue: Math.round(money.revenue) }, auto: silentOn(),
  };
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => { let c; do { c = 'WELC' + Array.from(crypto.randomBytes(4), (b) => ALPHA[b % ALPHA.length]).join(''); } while (q.val('SELECT id FROM platform_coupons WHERE UPPER(code)=?', [c])); return c; };
const discountText = (kind, value) => (kind === 'percentage' ? `خصم ${value}%` : kind === 'fixed' ? `خصم ${value} ج.م` : kind === 'free_shipping' ? 'شحن مجاني' : '');

/** Leaves the same card for everyone in the group. With a discount: one shared code, once per phone number, no more uses than people. */
export function messageSilent({ sids = null, range = '7d', segment = 'cart', kind = 'none', value = 0, days = 3, min_subtotal = 0, title, body, dry_run = false }, nowMs = Date.now()) {
  if (!SEGMENTS[segment]) throw new AppError(422, 'validation_failed', 'bad segment');
  value = Math.round(Number(value) || 0);
  if (kind === 'percentage' && (value < 1 || value > 90)) throw new AppError(422, 'validation_failed', 'نسبة الخصم من 1 لـ 90.');
  if (kind === 'fixed' && (value < 1 || value > 5000)) throw new AppError(422, 'validation_failed', 'اكتب قيمة الخصم.');
  // hand-picked visits reach exactly those people (with or without notifications); otherwise the whole group without them
  const picked = sids && new Set(q.all(`SELECT DISTINCT vid FROM visit_sessions WHERE id IN (${sids.map(() => '?').join(',')})`, sids).map((x) => x.vid));
  const targets = people(picked ? 'all' : range, nowMs).filter((p) => (picked ? picked.has(p.vid) : !p.has_push && !p.orders && inSegment(p, segment)) && !isOptedOut({ phone: p.phone, buyerId: p.buyer_id })).slice(0, 5000);
  if (dry_run) return { count: targets.length };
  if (!targets.length) throw new AppError(409, 'nobody', 'مفيش حد في المجموعة دي دلوقتي.');
  let code = null;
  const label = discountText(kind, value);
  const batch = crypto.randomBytes(6).toString('hex');
  tx(() => {
    if (kind !== 'none') {
      code = newCode();
      insert('platform_coupons', { code, type: kind, value: kind === 'free_shipping' ? 0 : value, max_discount: null, min_subtotal: Math.max(0, Math.round(Number(min_subtotal) || 0)), first_order_only: 0, per_phone_limit: 1,
        title_ar: `عرض العودة: ${label}`, title_en: `Welcome back: ${label}`, starts_at: null, ends_at: iso(nowMs + days * DAY + 2 * 3600e3).slice(0, 10), usage_limit: targets.length, promoted: 0, active: 1 });
    }
    for (const p of targets) {
      const items = p.cart_sid ? cartOf(p.cart_sid).slice(0, 2).join('، ') : '';
      const fill = (t) => String(t || '').replaceAll('{code}', code || '').replaceAll('{discount}', label).replaceAll('{days}', String(days)).replaceAll('{items}', items || 'اللي عجبك').replaceAll('{total}', fmt(p.cart_value));
      const to = p.cart_value > 0 ? '/market-cart' : '/';
      leaveMessage({ vid: p.vid, buyerId: p.buyer_id, sid: p.sid, kind: 'group', batch, title: fill(title), body: fill(body), code, url: `${to}?src=site&camp=silent_group${code ? `&coupon=${code}` : ''}`, days }, nowMs);
    }
  });
  return { count: targets.length, code };
}

export function pruneMessages(nowMs = Date.now()) { q.run('DELETE FROM visitor_messages WHERE created_at < ?', [iso(nowMs - 90 * DAY)]); q.run('DELETE FROM visitor_wa_optin WHERE at < ?', [iso(nowMs - 180 * DAY)]); }
