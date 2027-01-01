/**
 * The shop owner's desk: what needs them now, the monthly goal, private notes, ready messages, restock and slow-moving lists,
 * customer groups and the monthly money statement. Everything here is read from data the shop already has; nothing is sent to anyone.
 */
import './product-questions.js'; // its table
import { q, db } from '../db/index.js';
import { nowIso } from './util.js';
import { payoutState, settleAll } from './commission.js';
import { mediaMap } from './media.js';
import { bi } from './serialize.js';

db.exec(`CREATE TABLE IF NOT EXISTS owner_notes (
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('order','customer')),
  ref_id INTEGER NOT NULL,
  note TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (store_id, kind, ref_id)
);
CREATE TABLE IF NOT EXISTS owner_prefs (
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (store_id, key)
);`);

const SALES = 'CASE WHEN delivery_group IS NULL THEN total ELSE subtotal-discount END';
const LOCAL_DAY = "date(created_at,'+3 hours')";
const cairo = (ms = Date.now()) => new Date(ms + 3 * 3600e3);
const sqlTime = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);

/* ---------------------------------------------------------- private notes (only the shop sees them) */

export function noteOf(storeId, kind, id) {
  return q.val('SELECT note FROM owner_notes WHERE store_id=? AND kind=? AND ref_id=?', [storeId, kind, id]) || '';
}
export function notesFor(storeId, kind, ids) {
  if (!ids.length) return new Map();
  return new Map(q.all(`SELECT ref_id, note FROM owner_notes WHERE store_id=? AND kind=? AND ref_id IN (${ids.map(() => '?').join(',')})`, [storeId, kind, ...ids]).map((x) => [x.ref_id, x.note]));
}
export function saveNote(storeId, kind, id, note) {
  const text = String(note || '').trim();
  if (!text) q.run('DELETE FROM owner_notes WHERE store_id=? AND kind=? AND ref_id=?', [storeId, kind, id]);
  else q.run(`INSERT INTO owner_notes(store_id, kind, ref_id, note, updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(store_id, kind, ref_id) DO UPDATE SET note=excluded.note, updated_at=excluded.updated_at`, [storeId, kind, id, text, nowIso()]);
  return text;
}

/* ---------------------------------------------------------- preferences */

const pref = (storeId, key) => { try { return JSON.parse(q.val('SELECT value FROM owner_prefs WHERE store_id=? AND key=?', [storeId, key]) ?? 'null'); } catch { return null; } };
const setPref = (storeId, key, value) => (value == null
  ? q.run('DELETE FROM owner_prefs WHERE store_id=? AND key=?', [storeId, key])
  : q.run('INSERT INTO owner_prefs(store_id, key, value) VALUES(?,?,?) ON CONFLICT(store_id, key) DO UPDATE SET value=excluded.value', [storeId, key, JSON.stringify(value)]));

/* ---------------------------------------------------------- ready messages: {name} {number} {total} {shop} {link} are filled in by the page */

export const DEFAULT_MESSAGES = {
  order: [
    { title: 'اتأكد الطلب', text: 'أهلاً {name}، طلبك رقم {number} من {shop} اتأكد وبنجهّزه دلوقتي. شكرًا لثقتك.' },
    { title: 'محتاجين تأكيد', text: 'أهلاً {name}، محتاجين نتأكد من بيانات طلبك رقم {number} (العنوان والمقاس). ممكن ترد علينا؟' },
    { title: 'خرج للتوصيل', text: 'أهلاً {name}، طلبك رقم {number} خرج للتوصيل، والمبلغ {total}. خلّي موبايلك جنبك.' },
    { title: 'اتأخر شوية', text: 'أهلاً {name}، بنعتذر، طلبك رقم {number} هيتأخر شوية وهيوصلك في أقرب وقت.' },
    { title: 'اطلب تقييم', text: 'أهلاً {name}، يسعدنا إن طلبك رقم {number} وصلك. لو عجبك المنتج، تقييمك على تويست يفرق معانا كتير.' },
  ],
  customer: [
    { title: 'وحشتنا', text: 'أهلاً {name}، بقالك فترة مانورتناش في {shop}. نزل عندنا حاجات جديدة، شوفها هنا: {link}' },
    { title: 'شكر لعميل دايم', text: 'أهلاً {name}، شكرًا إنك دايمًا بتختار {shop}. لو محتاج أي مساعدة في مقاس أو لون إحنا معاك.' },
    { title: 'وصل جديد', text: 'أهلاً {name}، وصل جديد في {shop} وقلنا تشوفه قبل ما يخلص: {link}' },
  ],
  review: [
    { title: 'شكر', text: 'شكرًا ليك على تقييمك، نورتنا وبنتمنى نشوفك تاني قريب.' },
    { title: 'اعتذار', text: 'نعتذر عن التجربة دي. ابعتلنا رقم الطلب على واتساب المحل ونحلّها معاك.' },
    { title: 'المقاس', text: 'شكرًا لملاحظتك على المقاس، هنوضّحه أكتر في صفحة المنتج، ولو محتاج تبديل كلمنا.' },
  ],
};
export const MESSAGE_KINDS = Object.keys(DEFAULT_MESSAGES);
export function messagesOf(storeId) {
  const own = pref(storeId, 'messages') || {};
  return Object.fromEntries(MESSAGE_KINDS.map((k) => [k, Array.isArray(own[k]) ? own[k] : DEFAULT_MESSAGES[k]]));
}
/** null for a kind = back to the ready ones. */
export function saveMessages(storeId, patch) {
  const own = { ...(pref(storeId, 'messages') || {}) };
  for (const k of MESSAGE_KINDS) { if (patch[k] === null) delete own[k]; else if (patch[k]) own[k] = patch[k]; }
  setPref(storeId, 'messages', Object.keys(own).length ? own : null);
  return messagesOf(storeId);
}

/* ---------------------------------------------------------- late orders */

/** A new order nobody answered for 2 hours, or an accepted one the shop has not finished within a day. Twist's own part (pickup and delivery) and pieces held in the shop are never "late" for the shop. */
export const LATE_NEW_HOURS = 2;
export const LATE_WORK_HOURS = 24;
export const lateSql = () => ({
  sql: `((status='pending' AND created_at < ?) OR (delivery_by<>'pickup' AND created_at < ? AND (status='confirmed' OR (status='processing' AND delivery_by<>'platform'))))`,
  params: [sqlTime(Date.now() - LATE_NEW_HOURS * 3600e3), sqlTime(Date.now() - LATE_WORK_HOURS * 3600e3)],
});
export function isLate(o, now = Date.now()) {
  const age = now - Date.parse(`${String(o.created_at).replace(' ', 'T').replace(/Z?$/, 'Z')}`);
  if (o.status === 'pending') return age > LATE_NEW_HOURS * 3600e3;
  if (o.delivery_by === 'pickup') return false;
  return age > LATE_WORK_HOURS * 3600e3 && (o.status === 'confirmed' || (o.status === 'processing' && o.delivery_by !== 'platform'));
}

/* ---------------------------------------------------------- customer groups */

export const QUIET_DAYS = 45;
const SEGMENTS = {
  vip: () => ['(total_spent>=6000 OR orders_count>=4)', []],
  repeat: () => ['orders_count>1', []],
  new: () => ['created_at>=?', [sqlTime(Date.now() - 30 * 864e5)]],
  quiet: () => ['orders_count>0 AND last_order_at IS NOT NULL AND datetime(last_order_at)<?', [sqlTime(Date.now() - QUIET_DAYS * 864e5)]],
  noted: () => ["EXISTS (SELECT 1 FROM owner_notes n WHERE n.store_id=customers.store_id AND n.kind='customer' AND n.ref_id=customers.id)", []],
};
export const segmentSql = (key) => (Object.hasOwn(SEGMENTS, key) ? SEGMENTS[key]() : null);
export function segmentCounts(storeId) {
  return Object.fromEntries(Object.keys(SEGMENTS).map((k) => { const [sql, params] = segmentSql(k); return [k, q.val(`SELECT COUNT(*) FROM customers WHERE store_id=? AND ${sql}`, [storeId, ...params]) || 0]; }));
}

/* ---------------------------------------------------------- stock: what to buy again, what does not move */

/** Units sold per product (online + cashier) since `from`. */
function soldSince(storeId, from) {
  const m = new Map();
  const add = (rows) => { for (const x of rows) m.set(x.id, (m.get(x.id) || 0) + (x.n || 0)); };
  add(q.all("SELECT oi.product_id AS id, SUM(oi.qty) AS n FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.store_id=? AND o.status<>'cancelled' AND o.created_at>=? AND oi.product_id IS NOT NULL GROUP BY oi.product_id", [storeId, from]));
  add(q.all('SELECT si.product_id AS id, SUM(si.qty-si.returned_qty) AS n FROM pos_sale_items si JOIN pos_sales s ON s.id=si.sale_id WHERE s.store_id=? AND s.created_at>=? AND si.product_id IS NOT NULL GROUP BY si.product_id', [storeId, from]));
  return m;
}
/** Shown for a month, in stock, and not one piece sold in 30 days. Use with alias p. */
export function slowSql() {
  const from = sqlTime(Date.now() - 30 * 864e5);
  return {
    sql: `p.status='active' AND p.stock>0 AND p.created_at<?
      AND NOT EXISTS (SELECT 1 FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE oi.product_id=p.id AND o.status<>'cancelled' AND o.created_at>=?)
      AND NOT EXISTS (SELECT 1 FROM pos_sale_items si JOIN pos_sales s ON s.id=si.sale_id WHERE si.product_id=p.id AND s.created_at>=?)`,
    params: [from, from, from],
  };
}
const photosOf = (ids) => {
  if (!ids.length) return () => null;
  const rows = q.all(`SELECT product_id, media_id FROM product_media WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY is_primary, position DESC`, ids);
  const by = new Map(rows.map((x) => [x.product_id, x.media_id])); // the last one written wins: the main photo
  const media = mediaMap([...by.values()]);
  return (id) => media.get(by.get(id)) || null;
};
const colorNames = (p) => { try { return new Map((JSON.parse(p.colors_json || '[]') || []).map((c) => [c.hex, c.name_ar || c.name || ''])); } catch { return new Map(); } };

/** Products that ran out, are about to, or lost a size/colour — with what sold in 30 days and how many to bring. */
export function restockList(storeId) {
  const sold = soldSince(storeId, sqlTime(Date.now() - 30 * 864e5));
  const rows = q.all(`SELECT p.* FROM products p WHERE p.store_id=? AND p.status='active' AND p.track_stock=1
    AND (p.stock<=p.low_stock_at OR EXISTS (SELECT 1 FROM variants v WHERE v.product_id=p.id AND v.stock<=0))`, [storeId]);
  const items = rows.map((p) => ({ p, sold30: sold.get(p.id) || 0 }))
    .sort((a, b) => b.sold30 - a.sold30 || a.p.stock - b.p.stock || b.p.sold_count - a.p.sold_count).slice(0, 200);
  const photo = photosOf(items.map((x) => x.p.id));
  return items.map(({ p, sold30 }) => {
    const names = colorNames(p);
    const variants = q.all('SELECT id, color, size, stock FROM variants WHERE product_id=? ORDER BY id', [p.id]).map((v) => ({ id: v.id, color: v.color || null, colorName: names.get(v.color) || '', size: v.size || '', stock: v.stock }));
    return {
      id: p.id, name: bi(p, 'name'), sku: p.sku || '', image: photo(p.id), stock: p.stock, sold30, price: p.price, variants,
      state: p.stock <= 0 ? 'out' : p.stock <= p.low_stock_at ? 'low' : 'sizes',
      suggest: Math.max(1, Math.max(p.low_stock_at + 1, sold30) - Math.max(0, p.stock)),
    };
  });
}

/* ---------------------------------------------------------- today: numbers, goal, what needs the owner */

export function todayDesk(storeId) {
  const now = Date.now();
  const dayStart = Date.parse(`${cairo(now).toISOString().slice(0, 10)}T00:00:00Z`) - 3 * 3600e3;
  const sum = (from, to) => q.get(`SELECT COUNT(*) AS orders, COALESCE(SUM(${SALES}),0) AS sales FROM orders WHERE store_id=? AND status<>'cancelled' AND created_at>=? AND created_at<=?`, [storeId, sqlTime(from), sqlTime(to)]);
  const today = sum(dayStart, now);
  const yesterday = sum(dayStart - 864e5, now - 864e5);

  const month = cairo(now).toISOString().slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const passed = Math.max(0.5, (now - (Date.UTC(y, m - 1, 1) - 3 * 3600e3)) / 864e5);
  const monthSales = q.val(`SELECT COALESCE(SUM(${SALES}),0) FROM orders WHERE store_id=? AND status<>'cancelled' AND substr(${LOCAL_DAY},1,7)=?`, [storeId, month]) || 0;
  const target = Number(pref(storeId, 'goal')) || 0;
  const left = Math.max(0, target - monthSales);
  const daysLeft = Math.max(1, Math.ceil(daysInMonth - passed));
  const goal = { month, target, sales: monthSales, percent: target ? Math.round((monthSales / target) * 100) : 0, expected: Math.round((monthSales / passed) * daysInMonth), perDay: target ? Math.ceil(left / daysLeft) : 0, daysLeft };

  const late = lateSql();
  const count = (sql, params = []) => q.val(sql, [storeId, ...params]) || 0;
  const todo = [];
  const add = (key, n, extra = {}) => { if (n > 0) todo.push({ key, count: n, ...extra }); };
  add('late', count(`SELECT COUNT(*) FROM orders WHERE store_id=? AND ${late.sql}`, late.params));
  add('pending', count("SELECT COUNT(*) FROM orders WHERE store_id=? AND status='pending'"));
  add('questions', count("SELECT COUNT(*) FROM product_questions WHERE store_id=? AND status='new'"));
  add('lowReviews', count("SELECT COUNT(*) FROM reviews WHERE store_id=? AND status='published' AND rating<=3 AND (reply IS NULL OR reply='')"));
  add('flagged', count("SELECT COUNT(*) FROM products WHERE store_id=? AND status<>'archived' AND admin_review_status='flagged'"));
  add('outSelling', count("SELECT COUNT(*) FROM products p WHERE p.store_id=? AND p.status='active' AND p.track_stock=1 AND p.stock<=0"));
  add('low', count("SELECT COUNT(*) FROM products p WHERE p.store_id=? AND p.status='active' AND p.track_stock=1 AND p.stock>0 AND p.stock<=p.low_stock_at"));
  add('reviews', count("SELECT COUNT(*) FROM reviews WHERE store_id=? AND status='published' AND rating>3 AND (reply IS NULL OR reply='')"));
  add('noPhoto', count("SELECT COUNT(*) FROM products p WHERE p.store_id=? AND p.status='active' AND NOT EXISTS (SELECT 1 FROM product_media pm WHERE pm.product_id=p.id)"));
  add('saleEnding', count("SELECT COUNT(*) FROM products WHERE store_id=? AND status='active' AND compare_at_price IS NOT NULL AND sale_ends_at>? AND sale_ends_at<?", [now, now + 48 * 3600e3]));
  const slow = slowSql();
  add('slow', count(`SELECT COUNT(*) FROM products p WHERE p.store_id=? AND ${slow.sql}`, slow.params), { value: count(`SELECT COALESCE(SUM(p.stock*p.price),0) FROM products p WHERE p.store_id=? AND ${slow.sql}`, slow.params) });
  const [qs, qp] = segmentSql('quiet');
  add('quiet', count(`SELECT COUNT(*) FROM customers WHERE store_id=? AND ${qs}`, qp));
  return { today, yesterday, goal, todo };
}
export function saveGoal(storeId, target) { setPref(storeId, 'goal', target > 0 ? target : null); }

/* ---------------------------------------------------------- monthly money statement */

/**
 * One month, by the day the order was delivered. Orders Twist delivers: the products' price after the shop's discount and returns, Twist's commission, and the net for the shop,
 * next to what Twist RECORDED as paid (cash handed over at pickup that nobody recorded shows as "not recorded", never as "not paid").
 * Orders the shop delivers itself are cash already in its hand: only their total is shown.
 */
export function moneyStatement(storeId, month) {
  settleAll();
  const rows = q.all(`SELECT * FROM (SELECT o.*, COALESCE((SELECT MAX(e.created_at) FROM order_events e WHERE e.order_id=o.id AND e.status='delivered'), o.updated_at) AS done_at
    FROM orders o WHERE o.store_id=? AND o.status='delivered') WHERE substr(date(done_at,'+3 hours'),1,7)=? ORDER BY done_at DESC`, [storeId, month]);
  const items = [];
  const own = { orders: 0, sales: 0 };
  const pickup = { orders: 0, sales: 0 };
  const t = { orders: 0, sales: 0, commission: 0, net: 0, paid: 0, unrecorded: 0, owedBack: 0 };
  for (const o of rows) {
    const refunds = q.val('SELECT COALESCE(SUM(refund),0) FROM order_returns WHERE order_id=?', [o.id]) || 0;
    if (o.delivery_by !== 'platform') {
      const b = o.delivery_by === 'pickup' ? pickup : own;
      b.orders += 1; b.sales += Math.max(0, (o.delivery_group ? o.subtotal - o.discount : o.total) - refunds);
      continue;
    }
    const p = payoutState(o);
    const x = { id: o.id, number: o.number, customer: o.customer_name, doneAt: o.done_at, sales: p.due + p.commission, rate: p.rate, commission: p.commission, net: p.due, paid: p.paid, paidAt: p.paidAt, owedBack: p.owedBack, returned: refunds };
    items.push(x);
    t.orders += 1; t.sales += x.sales; t.commission += x.commission; t.net += x.net; t.paid += x.paid; t.owedBack += x.owedBack;
    if (!x.paidAt) t.unrecorded += x.net;
  }
  const pos = q.get("SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS sales FROM pos_sales WHERE store_id=? AND substr(date(created_at,'+3 hours'),1,7)=?", [storeId, month]);
  const posBack = q.val("SELECT COALESCE(SUM(r.refund),0) FROM pos_returns r JOIN pos_sales s ON s.id=r.sale_id WHERE s.store_id=? AND substr(date(r.created_at,'+3 hours'),1,7)=?", [storeId, month]) || 0;
  const open = q.get("SELECT COUNT(*) AS orders, COALESCE(SUM(subtotal-discount),0) AS sales FROM orders WHERE store_id=? AND delivery_by='platform' AND status IN ('confirmed','processing','shipped')", [storeId]);
  return { month, twist: t, own, pickup, cashier: { orders: pos.orders, sales: pos.sales - posBack }, open, items };
}

/* ---------------------------------------------------------- spreadsheets */

/** A customer's text must never run as a formula when the file is opened. */
const cell = (v) => { let s = String(v ?? '').replace(/[\r\n]+/g, ' '); if (typeof v !== 'number' && /^[=+\-@\t]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };
export const csv = (cols, rows) => `\uFEFF${[cols.map((c) => cell(c[0])).join(','), ...rows.map((r) => cols.map((c) => cell(c[1](r))).join(','))].join('\r\n')}`;
