/**
 * «ابعت عرض» for a visitor who left a full cart: optionally makes a one-visitor coupon (percentage / fixed / free shipping),
 * fills the message ({code}, {discount}, {days}), pushes it to the visitor's phone when they are signed in, and remembers what was sent.
 * Sending on WhatsApp is done by the admin from the returned phone (wa.me link) — nothing is sent to a customer on its own.
 */
import crypto from 'node:crypto';
import { q, insert } from '../db/index.js';
import { hashVid } from './journeys.js';
import { AppError } from './errors.js';
import { notifyBuyer } from './buyers.js';
import { cairoNow } from './sameDay.js';
import { isOptedOut } from './optout.js';
import { leaveMessage } from './site-messages.js';

const dayStr = (d) => new Date(Date.now() + d * 864e5 + 2 * 3600e3).toISOString().slice(0, 10); // Cairo-ish date, valid through that day
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randCode = () => 'BACK' + Array.from(crypto.randomBytes(4), (b) => ALPHA[b % ALPHA.length]).join('');

let pushSender = null; // tests replace it
export const _setVisitorPushSender = (fn) => { pushSender = fn; };
/** A visitor (no account) allowed notifications on their device: remember the subscription against their anonymous id. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com)$/i;
export function subscribeVisitor(vid, sub) {
  let host = ''; try { const u = new URL(sub.endpoint); host = u.protocol === 'https:' ? u.hostname : ''; } catch { /* bad url */ }
  if (!PUSH_HOSTS.test(host)) throw new AppError(422, 'validation_failed', 'bad push endpoint'); // only the browsers' own push services: the server never posts to an arbitrary address
  const id = hashVid(String(vid || ''));
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(String(vid || ''))) throw new AppError(422, 'validation_failed', 'bad vid');
  q.run('INSERT OR REPLACE INTO visitor_push (vid, endpoint, p256dh, auth, created_at) VALUES (?,?,?,?,?)', [id, sub.endpoint, sub.keys.p256dh, sub.keys.auth, new Date().toISOString()]);
  q.run('DELETE FROM visitor_push WHERE id IN (SELECT id FROM visitor_push WHERE vid=? ORDER BY id DESC LIMIT -1 OFFSET 5)', [id]);
  return true;
}
async function realSender() {
  const [{ default: webpush }, push] = await Promise.all([import('web-push'), import('./push.js')]);
  push.vapidPublicKey(); // makes sure VAPID is configured
  return (s, payload) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 86400, urgency: 'normal' });
}
function pushVisitor(vid, payload) {
  const subs = q.all('SELECT * FROM visitor_push WHERE vid=?', [vid]);
  if (!subs.length) return 0;
  (async () => {
    const send = pushSender || (pushSender = await realSender());
    for (const s of subs) {
      Promise.resolve(send(s, payload)).catch((e) => { if (e?.statusCode === 404 || e?.statusCode === 410) q.run('DELETE FROM visitor_push WHERE id=?', [s.id]); else console.error(`[visitor push] ${e?.statusCode || ''} ${e?.message}`); });
    }
  })().catch((e) => console.error(`[visitor push] ${e.message}`));
  return subs.length;
}

export function discountText(kind, value) {
  if (kind === 'percentage') return `خصم ${value}%`;
  if (kind === 'fixed') return `خصم ${value} ج.م`;
  if (kind === 'free_shipping') return 'شحن مجاني';
  return '';
}

const fmtN = (v) => Number(v || 0).toLocaleString('en-US');
/** The phone notification for a left cart: a clear headline, what is in the cart, the total, the code (if any) and one call to action. */
export function recoveryPush({ items = [], count = 0, total = 0, kind = 'none', value = 0, code = null, days = 3, expires = null }) {
  const label = discountText(kind, value);
  const shown = items.slice(0, 3).map((x) => `• ${x}`).join('\n');
  const more = count > items.length && items.length ? `\nو${count - items.length} منتج تاني` : '';
  const lines = [];
  if (shown) lines.push(shown + more);
  if (total > 0) {
    let l = `إجمالي سلتك ${fmtN(total)} ج.م`;
    if (kind === 'percentage') l += ` ← ${fmtN(Math.round(total * (1 - value / 100)))} ج.م بعد الخصم`;
    else if (kind === 'fixed') l += ` ← ${fmtN(Math.max(0, total - value))} ج.م بعد الخصم`;
    else if (kind === 'free_shipping') l += ' + توصيل مجاني';
    lines.push(l);
  }
  if (code) lines.push(`🎁 كودك: ${code} · صالح لحد ${expires || `${days} أيام`}`);
  lines.push(code ? 'افتح السلة والكود هيتطبق في الدفع 👈' : 'كمّل طلبك في أقل من دقيقة وهيوصلك لحد باب البيت 👈');
  const title = code && label ? `${label} مستنيك على سلتك 🎁` : items[0] ? `سلتك لسه محجوزة: ${items[0]}`.slice(0, 60) : 'سلتك لسه مستنياك على Twist 🛍️';
  return { title, body: lines.join('\n').slice(0, 300) };
}

export function sendOffer(sid, { kind = 'none', value = 0, days = 3, message = '', min_subtotal = 0, push = true, channel = 'manual' } = {}) {
  const s = q.get('SELECT id, vid, buyer_id, contact_phone, orders FROM visit_sessions WHERE id=?', [String(sid || '')]);
  if (!s) throw new AppError(404, 'not_found', 'visit not found');
  if (!['none', 'percentage', 'fixed', 'free_shipping'].includes(kind)) throw new AppError(422, 'validation_failed', 'bad kind');
  value = Math.round(Number(value) || 0); days = Math.min(30, Math.max(1, Math.round(Number(days) || 3)));
  if (kind === 'percentage' && (value < 1 || value > 90)) throw new AppError(422, 'validation_failed', 'percent_range');
  if (kind === 'fixed' && (value < 1 || value > 5000)) throw new AppError(422, 'validation_failed', 'value_required');
  const text0 = String(message || '').trim().slice(0, 600);
  if (text0.length < 3) throw new AppError(422, 'validation_failed', 'message_required');
  let code = null;
  if (kind !== 'none') {
    do { code = randCode(); } while (q.val('SELECT id FROM platform_coupons WHERE UPPER(code)=?', [code]));
    const label = discountText(kind, value);
    insert('platform_coupons', {
      code, type: kind, value: kind === 'free_shipping' ? 0 : value, max_discount: null, min_subtotal: Math.max(0, Math.round(Number(min_subtotal) || 0)),
      first_order_only: 0, per_phone_limit: 1, title_ar: `عرض العودة: ${label}`, title_en: `Welcome back: ${label}`,
      starts_at: null, ends_at: dayStr(days), usage_limit: 1, promoted: 0, active: 1,
    });
  }
  const text = text0.replaceAll('{code}', code || '').replaceAll('{discount}', discountText(kind, value)).replaceAll('{days}', String(days));
  let pushed = false;
  const url = `/market-cart?src=push&camp=cart_recovery${code ? `&coupon=${code}` : ''}`;
  const cartItems = q.all("SELECT DISTINCT label FROM visit_events WHERE sid=? AND type='cart' AND label IS NOT NULL ORDER BY id LIMIT 8", [s.id]).map((x) => String(x.label).slice(0, 50));
  const cartMeta = q.get('SELECT cart_value FROM visit_sessions WHERE id=?', [s.id]);
  const copy = recoveryPush({ items: cartItems.slice(0, 3), count: cartItems.length, total: cartMeta?.cart_value || 0, kind, value, code, days, expires: code ? dayStr(days) : null });
  if (push) {
    if (s.buyer_id && q.val('SELECT COUNT(*) FROM buyer_push WHERE buyer_id=?', [s.buyer_id]) > 0) {
      try { notifyBuyer(s.buyer_id, { kind: 'offer', title: copy.title, body: copy.body, url }); pushed = true; } catch { /* push is best effort */ }
    }
    try { if (pushVisitor(s.vid, { title: copy.title, body: copy.body, url, tag: `offer-${s.vid}` })) pushed = true; } catch { /* best effort */ }
  }
  // Whoever has no notifications still meets the offer: a card on the site the next time they open it (and in the account's bell when signed in)
  const optedOut = isOptedOut({ phone: s.contact_phone, buyerId: s.buyer_id });
  let onSite = false;
  if (!optedOut) {
    try { leaveMessage({ vid: s.vid, buyerId: s.buyer_id, sid: s.id, kind: 'offer', title: copy.title, body: copy.body.split('\n').filter((l) => !/👈|🎁 كودك/u.test(l)).join('\n'), code, url: `/market-cart?src=site&camp=cart_recovery${code ? `&coupon=${code}` : ''}`, days }); onSite = true; } catch (e) { console.error(`[site message] ${e.message}`); }
    if (s.buyer_id && !pushed) { try { notifyBuyer(s.buyer_id, { kind: 'offer', title: copy.title, body: copy.body, url }); } catch { /* best effort */ } }
  }
  const chan = [pushed ? 'push' : null, onSite ? 'site' : null, channel].filter(Boolean).join('+');
  q.run('UPDATE visit_sessions SET offer_code=?, offer_at=?, offer_channel=? WHERE id=?', [code, new Date().toISOString(), chan, s.id]);
  const phone = s.contact_phone || (s.buyer_id ? q.val('SELECT phone FROM buyers WHERE id=?', [s.buyer_id]) : null) || null;
  const who = q.get("SELECT COALESCE(NULLIF(s.contact_name,''), b.name) AS name FROM visit_sessions s LEFT JOIN buyers b ON b.id = s.buyer_id WHERE s.id=?", [s.id])?.name || '';
  return { ok: true, code, text, pushed, on_site: onSite, phone, expires: code ? dayStr(days) : null, wa: { name: who, items: cartItems.slice(0, 3).join('، '), total: cartMeta?.cart_value || 0, discount: discountText(kind, value), days } };
}

/**
 * One gentle second push, 24–72 h after an offer went out, to a visitor who still has not ordered (never WhatsApp: it is free).
 * Only after ENGAGE «OFFER_FOLLOWUP=1»; 10:00–21:00 Cairo; once per offer; skipped if they asked to stop marketing or already used the code.
 */
export function followUpOffers(now = cairoNow(), nowMs = Date.now(), cap = 30) {
  if (now.hm < '10:00' || now.hm >= '21:00') return 0;
  const rows = q.all(`SELECT s.id, s.vid, s.buyer_id, s.contact_phone, s.offer_code, s.cart_value FROM visit_sessions s
    WHERE s.offer_at BETWEEN ? AND ? AND s.orders = 0 AND s.cart_value > 0 AND COALESCE(s.offer_channel,'') NOT LIKE '%followup%'
    ORDER BY s.offer_at LIMIT ?`, [new Date(nowMs - 72 * 36e5).toISOString(), new Date(nowMs - 24 * 36e5).toISOString(), cap]);
  let sent = 0;
  for (const s of rows) {
    q.run("UPDATE visit_sessions SET offer_channel = COALESCE(offer_channel,'') || '+followup' WHERE id=?", [s.id]);
    const phone = s.contact_phone || (s.buyer_id ? q.val('SELECT phone FROM buyers WHERE id=?', [s.buyer_id]) : null);
    if (isOptedOut({ phone, buyerId: s.buyer_id })) continue;
    let coupon = null;
    if (s.offer_code) {
      const c = q.get('SELECT type, value, ends_at FROM platform_coupons WHERE UPPER(code)=? AND active=1', [String(s.offer_code).toUpperCase()]);
      const used = q.val("SELECT COUNT(*) FROM orders WHERE UPPER(coupon_code)=? AND status <> 'cancelled'", [String(s.offer_code).toUpperCase()]) > 0;
      if (used) continue; // they already came back
      if (c && (!c.ends_at || c.ends_at >= now.date)) coupon = c;
    }
    const cartItems = q.all("SELECT DISTINCT label FROM visit_events WHERE sid=? AND type='cart' AND label IS NOT NULL ORDER BY id LIMIT 8", [s.id]).map((x) => String(x.label).slice(0, 50));
    const copy = recoveryPush({ items: cartItems.slice(0, 3), count: cartItems.length, total: s.cart_value || 0, kind: coupon ? coupon.type : 'none', value: coupon ? coupon.value : 0, code: coupon ? s.offer_code : null, days: 1, expires: coupon ? coupon.ends_at : null });
    const title = coupon ? `كودك ${s.offer_code} لسه شغال ⏳` : copy.title;
    const url = `/market-cart?src=push&camp=cart_followup${coupon ? `&coupon=${s.offer_code}` : ''}`;
    let pushed = false;
    if (s.buyer_id && q.val('SELECT COUNT(*) FROM buyer_push WHERE buyer_id=?', [s.buyer_id]) > 0) { try { notifyBuyer(s.buyer_id, { kind: 'offer', title, body: copy.body, url }); pushed = true; } catch { /* best effort */ } }
    try { if (pushVisitor(s.vid, { title, body: copy.body, url, tag: `offer-${s.vid}` })) pushed = true; } catch { /* best effort */ }
    if (pushed) sent++;
  }
  return sent;
}
