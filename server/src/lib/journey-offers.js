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
  const url = '/market-cart?src=push&camp=cart_recovery';
  if (push) {
    if (s.buyer_id && q.val('SELECT COUNT(*) FROM buyer_push WHERE buyer_id=?', [s.buyer_id]) > 0) {
      try { notifyBuyer(s.buyer_id, { kind: 'offer', title: 'سلتك لسه مستنياك على Twist', body: text.slice(0, 180), url }); pushed = true; } catch { /* push is best effort */ }
    }
    try { if (pushVisitor(s.vid, { title: 'سلتك لسه مستنياك على Twist', body: text.replace(/https?:\/\/\S+/g, '').trim().slice(0, 180), url, tag: `offer-${s.vid}` })) pushed = true; } catch { /* best effort */ }
  }
  const chan = [pushed ? 'push' : null, channel].filter(Boolean).join('+');
  q.run('UPDATE visit_sessions SET offer_code=?, offer_at=?, offer_channel=? WHERE id=?', [code, new Date().toISOString(), chan, s.id]);
  return { ok: true, code, text, pushed, phone: s.contact_phone || null, expires: code ? dayStr(days) : null };
}
