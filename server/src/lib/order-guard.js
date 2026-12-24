/**
 * Protection against orders nobody receives (cash on delivery):
 *  1. a trust level per phone number (green / yellow / red) from what really happened with its past orders,
 *  2. «أكّد طلبك»: the shopper confirms with one tap; whoever does not answer goes to the team's call list,
 *  3. a fixed reason for every cancellation and failed delivery attempt, and a report of them.
 * It only informs people: nothing here ever cancels, blocks or holds an order.
 */
import { q, db } from '../db/index.js';
import { nowIso } from './util.js';
import { notifyBuyer, notifyOrderDevices } from './buyers.js';
import { notifyOrderFcm } from './fcm.js';

for (const [name, type] of [['buyer_confirmed_at', 'TEXT'], ['buyer_confirmed_by', 'TEXT'], ['confirm_asked_at', 'TEXT']]) {
  try { db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${type}`); } catch { /* already there */ }
}
db.exec(`CREATE TABLE IF NOT EXISTS order_reasons (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,            -- cancel | attempt
  reason TEXT NOT NULL,
  by_who TEXT NOT NULL DEFAULT 'admin', -- customer | shop | admin
  created_at TEXT NOT NULL
);`);
db.exec('CREATE INDEX IF NOT EXISTS idx_order_reasons_order ON order_reasons(order_id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone)');

export const CANCEL_REASONS = {
  customer_changed: 'العميل غيّر رأيه', no_answer: 'العميل مش بيرد', refused: 'رفض الاستلام', out_of_stock: 'القطعة مش متوفرة',
  shipping_cost: 'مصاريف الشحن', late: 'التأخير', wrong_size: 'المقاس مش مناسب', found_cheaper: 'لقى أرخص', wrong_price: 'السعر كان غلط',
  duplicate: 'طلب مكرر', fake: 'طلب وهمي', no_show: 'العميل معدّاش', other: 'سبب تاني',
};
export const ATTEMPT_REASONS = {
  no_answer: 'العميل مردّش', not_home: 'العميل مش موجود', refused: 'رفض الاستلام', postponed: 'العميل طلب يأجّل',
  wrong_address: 'العنوان مش واضح', courier_issue: 'مشكلة عند المندوب', other: 'سبب تاني',
};
export const cancelReasonKeys = Object.keys(CANCEL_REASONS);
export const attemptReasonKeys = Object.keys(ATTEMPT_REASONS);

/** Remember why an order was cancelled / not delivered. Never throws into the caller (the order change itself already happened). */
export function recordReason(orderId, kind, reason, by = 'admin') {
  try {
    const list = kind === 'attempt' ? ATTEMPT_REASONS : CANCEL_REASONS;
    if (!list[reason]) return;
    if (kind === 'cancel') q.run("DELETE FROM order_reasons WHERE order_id=? AND kind='cancel'", [orderId]); // one per order (it may have been re-opened)
    q.run('INSERT INTO order_reasons (order_id, kind, reason, by_who, created_at) VALUES (?,?,?,?,?)', [orderId, kind, reason, by, nowIso()]);
  } catch (e) { console.error(`[order reason] ${e.message}`); }
}

/* ------------------------------------------------------------------ trust */

/** What counts against a customer. Anything that is the shop's or courier's fault (sold out, late, wrong price...) counts zero. */
const CANCEL_WEIGHT = { refused: 2, fake: 2, no_answer: 1, no_show: 1, customer_changed: 0.5, found_cheaper: 0.5 };
const ATTEMPT_WEIGHT = { refused: 2, no_answer: 1, not_home: 1 };
const LABEL = { green: 'عميل موثوق', yellow: 'محتاج تأكيد', red: 'خطر عدم استلام' };
const local = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
const spellings = (p) => { const l = local(p); return [`0${l}`, `20${l}`, `+20${l}`, l]; };

/** The record of one phone number, not counting the basket being looked at. */
export function trustFor(phone, { exceptId = 0, exceptGroup = null } = {}) {
  if (!local(phone)) return { level: 'yellow', label: LABEL.yellow, isNew: true, delivered: 0, refused: 0, failed: 0, cancelled: 0 };
  const rows = q.all(`SELECT id, status, delivery_group AS g, delivery_attempts AS attempts FROM orders WHERE phone IN (?,?,?,?) AND id<>?`, [...spellings(phone), exceptId])
    .filter((o) => !(exceptGroup && o.g === exceptGroup));
  const reasons = rows.length ? q.all(`SELECT order_id, kind, reason FROM order_reasons WHERE order_id IN (${rows.map(() => '?').join(',')})`, rows.map((o) => o.id)) : [];
  const byCustomer = new Set(rows.length ? q.all(`SELECT DISTINCT order_id AS id FROM order_events WHERE status='cancelled' AND note LIKE '@customer%' AND order_id IN (${rows.map(() => '?').join(',')})`, rows.map((o) => o.id)).map((x) => x.id) : []);
  // a basket from several shops is one visit of the courier: count it once, by its worst piece
  const visits = new Map();
  for (const o of rows) {
    const v = visits.get(o.g || `o${o.id}`) || { delivered: false, cancelled: false, refused: false, failed: 0, bad: 0 };
    visits.set(o.g || `o${o.id}`, v);
    if (o.status === 'delivered') v.delivered = true;
    const mine = reasons.filter((r) => r.order_id === o.id);
    let bad = 0; let known = 0; let failed = 0;
    for (const r of mine.filter((x) => x.kind === 'attempt')) { known += 1; const w = ATTEMPT_WEIGHT[r.reason] || 0; bad += w; if (w) failed += 1; if (r.reason === 'refused') v.refused = true; }
    const old = Math.max(0, (o.attempts || 0) - known); bad += old; failed += old; // attempts recorded before reasons existed
    if (o.status === 'cancelled') {
      v.cancelled = true;
      const c = mine.find((x) => x.kind === 'cancel');
      if (c) { bad += CANCEL_WEIGHT[c.reason] || 0; if (c.reason === 'refused') v.refused = true; } else if (byCustomer.has(o.id)) bad += 0.5;
    }
    v.bad = Math.max(v.bad, bad); v.failed = Math.max(v.failed, failed);
  }
  const all = [...visits.values()];
  const delivered = all.filter((v) => v.delivered).length;
  const bad = all.reduce((s, v) => s + v.bad, 0);
  const level = bad >= 2 && bad > delivered ? 'red' : delivered >= 1 && bad * 2 <= delivered ? 'green' : 'yellow';
  const isNew = level === 'yellow' && !delivered && !bad;
  return { level, label: isNew ? 'عميل جديد' : LABEL[level], isNew, delivered, refused: all.filter((v) => v.refused).length, failed: all.reduce((s, v) => s + v.failed, 0), cancelled: all.filter((v) => v.cancelled && !v.delivered).length };
}

/** Trust + confirmation state for a list of order rows (id, phone, delivery_group needed). Returns a Map by order id. */
export function guardMap(rows) {
  const out = new Map(); const cache = new Map();
  if (!rows.length) return out;
  const conf = new Map(q.all(`SELECT id, buyer_confirmed_at AS at, buyer_confirmed_by AS who FROM orders WHERE id IN (${rows.map(() => '?').join(',')})`, rows.map((o) => o.id)).map((x) => [x.id, x]));
  for (const o of rows) {
    const key = `${local(o.phone)}|${o.delivery_group || o.id}`;
    if (!cache.has(key)) cache.set(key, trustFor(o.phone, { exceptId: o.id, exceptGroup: o.delivery_group }));
    const c = conf.get(o.id);
    out.set(o.id, { trust: cache.get(key), buyer_confirmed: !!c?.at, buyer_confirmed_by: c?.who || null });
  }
  return out;
}

/** What a shop may see: the level only. A customer's history with OTHER shops stays with the Twist team. */
export const shopGuard = (o) => { const g = guardMap([o]).get(o.id); return { level: g.trust.level, label: g.trust.label, buyerConfirmed: g.buyer_confirmed }; };

/* ----------------------------------------------------------- confirmation */

const OPEN = "('pending','confirmed','processing')";

/** Marks the order (and the rest of its basket) as confirmed. who: customer | admin. Returns false when it is no longer open. */
export function confirmByBuyer(o, who = 'customer') {
  if (o.delivery_by === 'pickup' || !['pending', 'confirmed', 'processing'].includes(o.status)) return false;
  const now = nowIso();
  const ids = o.delivery_group ? q.all(`SELECT id, status FROM orders WHERE delivery_group=? AND status IN ${OPEN} AND buyer_confirmed_at IS NULL`, [o.delivery_group]) : (q.val('SELECT buyer_confirmed_at FROM orders WHERE id=?', [o.id]) ? [] : [o]);
  for (const x of ids) {
    q.run('UPDATE orders SET buyer_confirmed_at=?, buyer_confirmed_by=? WHERE id=?', [now, who, x.id]);
    q.run('INSERT INTO order_events (order_id, status, note, created_at) VALUES (?,?,?,?)', [x.id, x.status, who === 'customer' ? '@customer: أكّد الطلب بنفسه' : '@admin: العميل أكّد الطلب بالتليفون', now]);
  }
  return true;
}

const parseAt = (s) => new Date(/T/.test(String(s)) ? s : `${String(s).replace(' ', 'T')}Z`).getTime();

/** Open orders the customer has not confirmed: red ones at once, new customers after an hour. Trusted customers are left alone. One line per basket. */
export function toConfirm({ days = 5, nowMs = Date.now() } = {}) {
  const rows = q.all(`SELECT o.id, o.number, o.status, o.total, o.phone, o.customer_name, o.city, o.address, o.created_at, o.delivery_group, o.delivery_attempts, o.track_token, o.confirm_asked_at, s.name_ar AS store_name
    FROM orders o JOIN stores s ON s.id=o.store_id
    WHERE o.status IN ${OPEN} AND o.delivery_by<>'pickup' AND o.buyer_confirmed_at IS NULL AND julianday(o.created_at) >= julianday('now', ?) ORDER BY o.created_at DESC LIMIT 400`, [`-${days} days`]);
  const seen = new Map();
  for (const o of rows) {
    const key = o.delivery_group || `o${o.id}`;
    const e = seen.get(key);
    if (e) { e.total += o.total; e.stores.push(o.store_name); continue; }
    const { store_name: store, delivery_group: g, ...rest } = o;
    seen.set(key, { ...rest, stores: [store], trust: trustFor(o.phone, { exceptId: o.id, exceptGroup: g }) });
  }
  const rank = { red: 0, yellow: 1 };
  return [...seen.values()]
    .filter((o) => o.trust.level === 'red' || (o.trust.level === 'yellow' && nowMs - parseAt(o.created_at) >= 3600e3))
    .sort((a, b) => rank[a.trust.level] - rank[b.trust.level] || parseAt(b.created_at) - parseAt(a.created_at));
}

/** One free push «أكّد طلبك» (10:00-22:00 Cairo, 20 minutes to 24 hours after ordering), never to trusted customers and never twice. ORDER_CONFIRM=0 turns it off. */
export function sweepConfirm({ hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false }).format(new Date())), cap = 40 } = {}) {
  if (process.env.ORDER_CONFIRM === '0' || hour < 10 || hour >= 22) return 0;
  const rows = q.all(`SELECT id, number, phone, buyer_id, track_token, delivery_group FROM orders
    WHERE status IN ('pending','confirmed') AND delivery_by<>'pickup' AND buyer_confirmed_at IS NULL AND confirm_asked_at IS NULL AND track_token IS NOT NULL
      AND julianday(created_at) BETWEEN julianday('now','-1 day') AND julianday('now','-20 minutes') ORDER BY id LIMIT 200`);
  const told = new Set(); let sent = 0;
  for (const o of rows) {
    const key = o.delivery_group || `o${o.id}`;
    if (told.has(key)) continue;
    if (sent >= cap) break;
    told.add(key);
    if (o.delivery_group) q.run('UPDATE orders SET confirm_asked_at=? WHERE delivery_group=?', [nowIso(), o.delivery_group]); else q.run('UPDATE orders SET confirm_asked_at=? WHERE id=?', [nowIso(), o.id]);
    if (trustFor(o.phone, { exceptId: o.id, exceptGroup: o.delivery_group }).level === 'green') continue;
    const m = { title: 'أكّد طلبك بضغطة 👍', body: `طلب ${o.number}: أكّده عشان نجهّزه ونبعته لك، أو عدّل بياناتك.`, url: `/track/${o.track_token}` };
    notifyOrderFcm(o.track_token, { ...m, tag: `confirm-${o.number}` }, o.buyer_id);
    if (o.buyer_id) notifyBuyer(o.buyer_id, { kind: 'order', ...m }, { fcm: false }); else notifyOrderDevices(o.track_token, { ...m, tag: `confirm-${o.number}` });
    sent += 1;
  }
  return sent;
}

/* ----------------------------------------------------------------- report */

export function reasonsReport({ days = 30 } = {}) {
  const d = Math.min(365, Math.max(1, Number(days) || 30));
  const since = new Date(Date.now() - d * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const orders = q.val("SELECT COUNT(*) FROM orders WHERE datetime(created_at) >= ? AND delivery_by<>'pickup'", [since]) || 0;
  const cancelled = q.all(`SELECT o.id, o.total, s.name_ar AS store, (SELECT r.reason FROM order_reasons r WHERE r.order_id=o.id AND r.kind='cancel' ORDER BY r.id DESC LIMIT 1) AS reason
    FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.status='cancelled' AND o.delivery_by<>'pickup' AND datetime(o.created_at) >= ?`, [since]);
  const group = (rows, key, label) => {
    const m = new Map();
    for (const r of rows) { const k = key(r); const e = m.get(k) || { key: k, label: label(k), count: 0, value: 0 }; e.count += 1; e.value += Number(r.total) || 0; m.set(k, e); }
    return [...m.values()].sort((a, b) => b.count - a.count);
  };
  const known = cancelled.filter((r) => r.reason);
  const attempts = q.all("SELECT r.reason, 0 AS total FROM order_reasons r WHERE r.kind='attempt' AND datetime(r.created_at) >= ?", [since]);
  return {
    days: d, orders, cancelled: cancelled.length, rate: orders ? Math.round((cancelled.length / orders) * 1000) / 10 : 0,
    value: cancelled.reduce((s, r) => s + (Number(r.total) || 0), 0), unspecified: cancelled.length - known.length,
    reasons: group(known, (r) => r.reason, (k) => CANCEL_REASONS[k] || k),
    stores: group(cancelled, (r) => r.store, (k) => k).slice(0, 5),
    attempts: group(attempts, (r) => r.reason, (k) => ATTEMPT_REASONS[k] || k),
  };
}
