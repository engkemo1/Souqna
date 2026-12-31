/**
 * «عايز أبدّل أو أرجّع»: the shopper asks from the private order page, the team answers, everybody is told. Nothing in the order or the stock changes
 * by itself: the money and the stock move only when the team records it.
 *   - The period is the SHOP's own (stores.return_days, 3 by default, 0 = none) and a piece can opt out (no_return).
 *   - A faulty or a wrong piece can always be reported, for at least 3 days, whatever the shop's rule is: delivery is then on the shop.
 *   - A different size or a change of mind: delivery is on the shopper. The team can change who pays before it approves.
 * Also here: the small coupon for a review with a photo (off until the admin turns it on).
 */
import { q, db, insert, tx } from '../db/index.js';
import { AppError } from './errors.js';
import { bi } from './serialize.js';
import { mediaMap } from './media.js';
import { notifyPrivate } from './private-push.js';
import { notifyStore } from './push.js';
import { notifyPlatformAlert, notifyGuestOrderWhatsApp } from './whatsapp.js';
import { toJpeg } from './sourcing.js';
import { mint } from './growth.js';

db.exec(`CREATE TABLE IF NOT EXISTS return_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL,
  kind TEXT NOT NULL,                      -- exchange | return
  reason TEXT NOT NULL,                    -- defect | wrong | size | changed
  note TEXT,
  items_json TEXT NOT NULL,                -- [{ itemId, qty, wantVariantId, want }]
  ship_by TEXT NOT NULL,                   -- shop | customer
  status TEXT NOT NULL DEFAULT 'new',      -- new | approved | rejected | done | cancelled
  answer TEXT,                             -- what the team wrote to the customer
  stock_moved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_return_requests_order ON return_requests(order_id);
CREATE INDEX IF NOT EXISTS idx_return_requests_status ON return_requests(status, id);
CREATE TABLE IF NOT EXISTS return_files (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL REFERENCES return_requests(id) ON DELETE CASCADE, data BLOB NOT NULL);
CREATE INDEX IF NOT EXISTS idx_return_files ON return_files(request_id);`);

export const RETURN_REASONS = ['defect', 'wrong', 'size', 'changed'];
export const RETURN_STATUSES = ['new', 'approved', 'rejected', 'done', 'cancelled'];
const FAULT = ['defect', 'wrong']; // the shop's fault
const FAULT_DAYS = 3;
const OPEN = "('new','approved')";
const WORD = { defect: 'فيها عيب', wrong: 'غير اللي طلبته', size: 'المقاس مش مظبوط', changed: 'غيّر رأيه' };

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const ms = (s) => { const t = String(s || ''); return Date.parse(t.includes('T') ? (/Z|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`) : `${t.replace(' ', 'T')}Z`); };
const json = (v, or) => { try { return JSON.parse(v || '') ?? or; } catch { return or; } };
const deliveredAt = (o) => ms(q.val("SELECT MIN(created_at) FROM order_events WHERE order_id=? AND status='delivered'", [o.id]) || o.updated_at);
/** Until when (ms) a piece can be asked about, for each family of reasons. 0 = not at all. */
function limits(o, line, days, at) {
  const own = line.no_return || days <= 0 ? 0 : at + days * 864e5;
  return { own, fault: at + Math.max(FAULT_DAYS, days) * 864e5 };
}
const linesOf = (orderId) => q.all(`SELECT oi.*, COALESCE(p.no_return,0) AS no_return, p.status AS product_status, p.track_stock FROM order_items oi LEFT JOIN products p ON p.id=oi.product_id WHERE oi.order_id=? ORDER BY oi.id`, [orderId]);
/** Pieces already inside a request that is still open are not offered twice. */
function busyQty(orderId) {
  const m = new Map();
  for (const r of q.all(`SELECT items_json FROM return_requests WHERE order_id=? AND status IN ${OPEN}`, [orderId])) for (const i of json(r.items_json, [])) m.set(i.itemId, (m.get(i.itemId) || 0) + i.qty);
  return m;
}
const optionsOf = (line) => (line.product_id && line.product_status === 'active'
  ? q.all('SELECT id, color, size, stock FROM variants WHERE product_id=? AND id<>? ORDER BY id LIMIT 60', [line.product_id, line.variant_id || 0]).filter((v) => !line.track_stock || v.stock > 0).map(({ id, color, size }) => ({ variantId: id, color, size })) : []);

const requestOut = (r, lines) => ({
  id: r.id, kind: r.kind, reason: r.reason, note: r.note, shipBy: r.ship_by, status: r.status, answer: r.answer, createdAt: r.created_at, updatedAt: r.updated_at,
  items: json(r.items_json, []).map((i) => { const l = lines.find((x) => x.id === i.itemId); return { itemId: i.itemId, qty: i.qty, want: i.want || null, wantVariantId: i.wantVariantId || null, name: l ? bi(l, 'name') : { ar: 'منتج', en: 'Item' }, size: l?.size || null, color: l?.color || null, price: l?.price ?? null, mediaId: l?.media_id || null }; }),
  photos: q.all('SELECT id FROM return_files WHERE request_id=? ORDER BY id', [r.id]).map((f) => f.id),
});

/** What the order page shows: the pieces that can still be asked about, and the requests so far. */
export function returnsView(o, at = Date.now()) {
  const lines = linesOf(o.id); const requests = q.all('SELECT * FROM return_requests WHERE order_id=? ORDER BY id DESC', [o.id]).map((r) => requestOut(r, lines));
  if (o.status !== 'delivered' || o.delivery_by === 'pickup') return { items: [], requests, days: null };
  const days = q.val('SELECT return_days FROM stores WHERE id=?', [o.store_id]) ?? 3; const from = deliveredAt(o); const busy = busyQty(o.id);
  const media = mediaMap(lines.map((l) => l.media_id));
  const items = lines.map((l) => {
    const left = l.qty - (l.returned_qty || 0) - (busy.get(l.id) || 0); const lim = limits(o, l, days, from);
    if (left <= 0 || l.is_gift || at > lim.fault) return null;
    const own = at <= lim.own;
    return { itemId: l.id, name: bi(l, 'name'), color: l.color, size: l.size, qty: left, price: l.price, image: media.get(l.media_id) || null, reasons: own ? RETURN_REASONS : FAULT, until: new Date(own ? lim.own : lim.fault).toISOString(), options: optionsOf(l) };
  }).filter(Boolean);
  return { items, requests, days };
}

export async function createReturn(o, b, buffers = []) {
  if (o.status !== 'delivered') throw new AppError(409, 'return_not_delivered', 'You can ask once the order is delivered.');
  const can = new Map(returnsView(o).items.map((i) => [i.itemId, i])); const picked = [];
  for (const it of b.items) {
    const c = can.get(it.itemId);
    if (!c || picked.some((p) => p.itemId === it.itemId)) throw new AppError(409, 'return_closed', 'This piece can no longer be exchanged or returned here.');
    if (it.qty > c.qty) throw new AppError(422, 'too_many', 'More pieces than the order has.');
    if (!c.reasons.includes(b.reason)) throw new AppError(409, 'return_closed', 'This piece can only be reported when it is faulty or wrong.');
    const v = b.kind === 'exchange' && it.wantVariantId ? c.options.find((x) => x.variantId === it.wantVariantId) : null;
    const short = v && q.get('SELECT 1 AS x FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=? AND p.track_stock=1 AND v.stock<?', [v.variantId, it.qty]); // two asked for, one on the shelf
    if (b.kind === 'exchange' && it.wantVariantId && (!v || short)) throw new AppError(409, 'want_sold_out', 'The chosen size is sold out. Choose another one.');
    picked.push({ itemId: it.itemId, qty: it.qty, ...(v ? { wantVariantId: v.variantId, want: [v.size, v.color].filter(Boolean).join(' · ') } : {}) });
  }
  const files = []; for (const f of buffers) files.push(await toJpeg(f));
  const at = now();
  const id = tx(() => {
    const rid = insert('return_requests', { order_id: o.id, store_id: o.store_id, kind: b.kind, reason: b.reason, note: b.note || null, items_json: JSON.stringify(picked), ship_by: FAULT.includes(b.reason) ? 'shop' : 'customer', created_at: at, updated_at: at });
    for (const data of files) insert('return_files', { request_id: rid, data });
    return rid;
  });
  const what = b.kind === 'exchange' ? 'استبدال' : 'استرجاع'; const names = picked.map((p) => can.get(p.itemId).name.ar).join('، ').slice(0, 120);
  try { notifyPlatformAlert(`↩️ طلب ${what} على ${o.number}\n${names}\nالسبب: ${WORD[b.reason]}${b.note ? `\n«${b.note.slice(0, 160)}»` : ''}\nالعميل: ${o.customer_name} (${o.phone})`, { url: '/admin/returns' }); } catch { /* the request is saved either way */ }
  try { notifyStore(o.store_id, { title: `عميل طلب ${what} في ${o.number}`, body: `${names}. السبب: ${WORD[b.reason]}. فريق تويست هيتابع معاك.`, url: `/dashboard/orders/${o.id}`, tag: `return-${id}` }); } catch { /* best effort */ }
  return id;
}

export function cancelReturn(o, id) {
  const r = q.get('SELECT * FROM return_requests WHERE id=? AND order_id=?', [id, o.id]);
  if (!r) throw new AppError(404, 'not_found', 'Request not found.');
  if (r.status !== 'new') throw new AppError(409, 'return_answered', 'The team already answered this request. Please message us.');
  q.run("UPDATE return_requests SET status='cancelled', updated_at=? WHERE id=?", [now(), id]);
}

export const fileOfReturn = (requestId, fileId) => q.get('SELECT data FROM return_files WHERE request_id=? AND id=?', [Number(requestId) || 0, Number(fileId) || 0]);

/* ---------- the team's side ---------- */
export function adminReturns(status = null) {
  const rows = q.all(`SELECT r.*, o.number, o.customer_name, o.phone, o.city, o.governorate, o.address, o.track_token, o.total, s.name_ar AS store_name, s.phone AS store_phone
    FROM return_requests r JOIN orders o ON o.id=r.order_id JOIN stores s ON s.id=r.store_id ${status ? 'WHERE r.status=?' : ''} ORDER BY (r.status='new') DESC, (r.status='approved') DESC, r.id DESC LIMIT 200`, status ? [status] : []);
  const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM return_requests GROUP BY status').map((x) => [x.status, x.c])); counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
  return { counts, items: rows.map((r) => ({ ...requestOut(r, linesOf(r.order_id)), orderId: r.order_id, number: r.number, customer: r.customer_name, phone: r.phone, place: [r.address, r.city].filter(Boolean).join('، '), store: r.store_name, storePhone: r.store_phone, stockMoved: !!r.stock_moved })) };
}
const NEXT = { new: ['approved', 'rejected'], approved: ['done', 'rejected'] };
/** The answer, then the end of it. An exchange that is done swaps the two sizes in the stock (a faulty piece does not go back on sale). A return's money is recorded with the order's own «مرتجع». */
export function answerReturn(id, { status, shipBy, answer, restock }) {
  const r = q.get('SELECT * FROM return_requests WHERE id=?', [Number(id) || 0]);
  if (!r) throw new AppError(404, 'not_found', 'Request not found.');
  if (status && status !== r.status && !(NEXT[r.status] || []).includes(status)) throw new AppError(409, 'bad_state', 'الطلب ده خلص أو حالته اتغيرت. حدّث الصفحة.');
  const next = status || r.status; const lines = linesOf(r.order_id);
  tx(() => {
    let moved = r.stock_moved;
    if (next === 'done' && r.status !== 'done' && r.kind === 'exchange' && !moved) {
      const back = restock ?? r.reason !== 'defect';
      for (const i of json(r.items_json, [])) {
        const l = lines.find((x) => x.id === i.itemId); if (!l?.product_id) continue;
        const out = i.wantVariantId ? q.run('UPDATE variants SET stock=MAX(0,stock-?) WHERE id=? AND product_id=?', [i.qty, i.wantVariantId, l.product_id]).changes : 0;
        const inn = back && l.variant_id ? q.run('UPDATE variants SET stock=stock+? WHERE id=?', [i.qty, l.variant_id]).changes : 0;
        if (out !== inn) q.run('UPDATE products SET stock=MAX(0,stock+?) WHERE id=?', [(inn - out) * i.qty, l.product_id]);
      }
      moved = 1;
    }
    q.run('UPDATE return_requests SET status=?, ship_by=?, answer=?, stock_moved=?, updated_at=? WHERE id=?', [next, shipBy || r.ship_by, answer === undefined ? r.answer : (answer || null), moved, now(), r.id]);
  });
  if (next !== r.status) {
    const o = q.get('SELECT * FROM orders WHERE id=?', [r.order_id]); const what = r.kind === 'exchange' ? 'الاستبدال' : 'الاسترجاع'; const by = shipBy || r.ship_by; const said = (answer === undefined ? r.answer : answer) || '';
    const [title, body] = next === 'approved' ? [`وافقنا على ${what} ✅`, `طلب ${o.number}: ${by === 'shop' ? 'الشحن علينا' : 'مصاريف الشحن عليك'}. ${said || 'هنكلمك نحدد ميعاد المندوب.'}`]
      : next === 'rejected' ? [`بخصوص طلب ${what}`, `طلب ${o.number}: ${said || 'مقدرناش نوافق على الطلب. كلمنا لو محتاج تفاصيل.'}`]
        : [`خلص طلب ${what} ✅`, `طلب ${o.number}. ${said || 'شكرًا لصبرك.'}`];
    try {
      notifyPrivate({ token: o.track_token, buyerId: o.buyer_id, kind: 'order', title, body, url: `/track/${o.track_token}` });
      if (!o.buyer_id) notifyGuestOrderWhatsApp({ phone: o.phone, name: o.customer_name, number: o.number, text: `${title}. ${body}`, token: o.track_token, kind: 'return' });
    } catch { /* saved either way */ }
  }
  return adminReturns().items.find((x) => x.id === r.id);
}

/* ---------- the coupon for a review with a photo ---------- */
const KEY = 'review_reward';
const REWARD = { on: false, value: 20, min: 300, days: 30 };
const LIMITS = { value: [5, 500], min: [0, 10000], days: [3, 180] };
export function reviewReward() { return { ...REWARD, ...json(q.val('SELECT value FROM app_settings WHERE key=?', [KEY]), {}) }; }
export function saveReviewReward(body) {
  const next = reviewReward();
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (body[k] !== undefined) { const n = Math.round(Number(body[k])); if (!Number.isFinite(n) || n < lo || n > hi) throw new AppError(422, 'validation_failed', `اكتب رقم من ${lo} لـ ${hi}.`, { [k]: 'range' }); next[k] = n; }
  if (body.on !== undefined) next.on = Boolean(body.on);
  if (next.on && next.min < next.value * 2) throw new AppError(422, 'validation_failed', 'أقل طلب لازم يكون ضعف الخصم على الأقل.', { min: 'too_low' });
  q.run('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [KEY, JSON.stringify(next)]);
  return next;
}
/** One coupon per order, and one per number a month, whatever the stars are: the thanks is for the photo, never for a good rating. */
export function rewardReview(o, photos) {
  try {
    const c = reviewReward(); if (!c.on || !photos) return null;
    if (q.get("SELECT 1 AS x FROM growth_rewards WHERE kind='review' AND (order_id=? OR (phone=? AND created_at >= datetime('now','-30 days')))", [o.id, o.phone])) return null;
    const code = mint({ prefix: 'SHOKR', kind: 'review', phone: o.phone, orderId: o.id, value: c.value, min: c.min, days: c.days, titleAr: `شكرًا على تقييمك: خصم ${c.value} ج.م`, titleEn: `Thanks for your review: ${c.value} EGP off` });
    notifyPrivate({ token: o.track_token, buyerId: o.buyer_id, kind: 'review', title: `ليك خصم ${c.value} ج.م 🎁`, body: `شكرًا على صورتك. الكود ${code} على طلب من ${c.min} ج.م، صالح ${c.days} يوم.`, url: `/track/${o.track_token}` }); // so the code is not lost with the page
    return { code, value: c.value, min: c.min, days: c.days };
  } catch (e) { console.error(`[review reward] ${e.message}`); return null; }
}
