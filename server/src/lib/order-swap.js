/**
 * «القطعة خلصت»: the shop (or the Twist team) says a piece of an open order is not really there. Instead of losing the whole order the shopper
 * gets up to six pieces from the SAME shop in the SAME size at a near price on the private order page, and takes one, or drops that piece only.
 * Nothing changes in the order until the shopper answers. The missing piece never goes back into stock, whatever happens to the order next.
 */
import { q, db, insert, tx } from '../db/index.js';
import { AppError } from './errors.js';
import { nowIso } from './util.js';
import { bi } from './serialize.js';
import { mediaMap } from './media.js';
import { notifyBuyer, notifyOrderDevices } from './buyers.js';
import { notifyOrderFcm, notifyAdminFcm } from './fcm.js';
import { notifyStore } from './push.js';
import { recordReason, confirmByBuyer } from './order-guard.js';

db.exec(`CREATE TABLE IF NOT EXISTS order_swaps (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL,
  product_id INTEGER, variant_id INTEGER,
  name_ar TEXT NOT NULL, size TEXT, qty INTEGER NOT NULL, price INTEGER NOT NULL,
  zeroed INTEGER NOT NULL DEFAULT 0,       -- stock we cleared because the shop says there is none (given back if it was a mistake)
  status TEXT NOT NULL DEFAULT 'open',     -- open | swapped | removed | withdrawn | cancelled
  by_who TEXT NOT NULL DEFAULT 'shop',     -- shop | admin
  new_product_id INTEGER, new_name_ar TEXT, total_before INTEGER, total_after INTEGER,
  created_at TEXT NOT NULL, answered_at TEXT
);`);
db.exec('CREATE INDEX IF NOT EXISTS idx_order_swaps_order ON order_swaps(order_id, status)');
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_order_swaps_open ON order_swaps(item_id) WHERE status='open'");

const OPEN = ['pending', 'confirmed', 'processing'];
const MAX = 6;
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export const openSwaps = (orderId) => q.all("SELECT * FROM order_swaps WHERE order_id=? AND status='open' ORDER BY id", [orderId]);
export const hasOpenSwap = (orderId) => !!q.get("SELECT 1 AS x FROM order_swaps WHERE order_id=? AND status='open'", [orderId]);

/** Why a missing piece cannot be handled here (null = it can). Offers and gifts depend on the exact pieces, so those orders are settled by phone. */
export function swapBlocked(o) {
  if (!OPEN.includes(o.status)) return 'order_locked';
  if (o.delivery_by === 'pickup') return 'pickup_order';
  if (o.has_try) return 'try_order';
  if ((o.promo_discount || 0) > 0 || q.get('SELECT 1 AS x FROM order_items WHERE order_id=? AND is_gift=1', [o.id])) return 'order_has_offer';
  return null;
}
const BLOCK_TEXT = {
  order_locked: 'الطلب خرج أو اتقفل، مينفعش تتعدّل قطعه من هنا.', pickup_order: 'ده حجز للقياس في المحل: لو القطعة مش موجودة الغي الحجز.',
  try_order: 'العميل طالب مقاسين يقيسهم. كلّمه الأول.', order_has_offer: 'الطلب عليه عرض أو هدية مرتبطة بالقطع. كلّم العميل أو الغي الطلب.',
};
/** An order with an unanswered piece must not be packed or sent: the shopper would pay for something that is not in the bag. */
export function assertNoOpenSwap(orderIds) {
  for (const id of [].concat(orderIds)) if (hasOpenSwap(id)) throw new AppError(409, 'swap_open', 'في قطعة خلصت في الطلب ده ومستنيين رد العميل. لو لقيتها، دوس «لقيتها».');
}
export function assertLinesNotSwapping(itemIds) {
  for (const id of itemIds) if (q.get("SELECT 1 AS x FROM order_swaps WHERE item_id=? AND status='open'", [id])) throw new AppError(409, 'swap_open', 'القطعة دي متعلّمة إنها خلصت ومستنيين رد العميل. لو لقيتها، دوس «لقيتها» الأول.');
}

/* --------------------------------------------------------- alternatives */

/** Pieces the shopper can take instead: other colours of the same product first, then the same kind from the same shop. */
export function alternativesFor(swap) {
  const o = q.get('SELECT id, store_id FROM orders WHERE id=?', [swap.order_id]);
  const old = swap.product_id ? q.get('SELECT * FROM products WHERE id=?', [swap.product_id]) : null;
  if (!o || !old) return [];
  const size = norm(swap.size);
  const rows = q.all(`SELECT * FROM products WHERE store_id=? AND status='active' AND (id=? OR (price BETWEEN ? AND ?
      AND ((category_id IS NOT NULL AND category_id=?) OR (department IS NOT NULL AND department=?))))`,
  [o.store_id, old.id, Math.floor(swap.price * 0.6), Math.ceil(swap.price * 1.4), old.category_id, old.department]);
  if (!rows.length) return [];
  const variants = new Map();
  for (const v of q.all(`SELECT * FROM variants WHERE product_id IN (${rows.map(() => '?').join(',')}) ORDER BY id`, rows.map((p) => p.id))) { if (!variants.has(v.product_id)) variants.set(v.product_id, []); variants.get(v.product_id).push(v); }
  const lineColor = norm(q.val('SELECT color FROM order_items WHERE id=?', [swap.item_id]));
  // what is still unanswered in this same order is missing too
  const missing = new Set(openSwaps(swap.order_id).map((s) => `${s.product_id}:${s.variant_id || 0}`));
  const out = [];
  for (const p of rows) {
    const same = p.id === old.id;
    const rank = same ? 0 : old.moda_key && p.moda_key === old.moda_key ? 1 : p.category_id && p.category_id === old.category_id ? 2 : 3;
    const vs = variants.get(p.id) || [];
    if (!vs.length) {
      if (same || size || missing.has(`${p.id}:0`) || (p.track_stock && p.stock < swap.qty)) continue;
      out.push({ p, v: null, rank });
      continue;
    }
    const fit = vs.filter((v) => norm(v.size) === size && !missing.has(`${p.id}:${v.id}`) && v.id !== swap.variant_id && (!p.track_stock || (v.stock >= swap.qty && p.stock >= swap.qty)));
    if (same) for (const v of fit) out.push({ p, v, rank });
    else if (fit.length) out.push({ p, v: fit.find((v) => norm(v.color) === lineColor) || fit[0], rank });
  }
  out.sort((a, b) => a.rank - b.rank || Math.abs(a.p.price - swap.price) - Math.abs(b.p.price - swap.price) || b.p.sold_count - a.p.sold_count);
  return out.slice(0, MAX);
}

/** The photo of that colour when the shop linked one, else the main photo. */
function photoOf(productId, color) {
  const rows = q.all('SELECT media_id, color_hex FROM product_media WHERE product_id=? ORDER BY is_primary DESC, position', [productId]);
  return (rows.find((m) => color && norm(m.color_hex) === norm(color)) || rows[0])?.media_id || null;
}

/* ----------------------------------------------------------------- money */

/** New money of the order when its goods change from o.subtotal to `subtotal`. A coupon / Twist discount shrinks with the goods and never grows; delivery stays as agreed. */
function repriced(o, subtotal) {
  const k = o.subtotal > 0 ? Math.min(1, subtotal / o.subtotal) : 1;
  const discount = Math.min(subtotal, Math.round((o.discount || 0) * k));
  const campaign = Math.round((o.campaign_discount || 0) * k);
  const coupon = Math.max(0, (o.platform_discount || 0) - (o.campaign_discount || 0));
  const shipsFree = coupon > 0 && o.coupon_code && q.get("SELECT 1 AS x FROM platform_coupons WHERE UPPER(code)=UPPER(?) AND type='free_shipping'", [o.coupon_code]);
  return { subtotal, discount, campaign, platform: campaign + (shipsFree ? coupon : Math.round(coupon * k)), total: Math.max(0, subtotal - discount + (o.shipping || 0)) };
}
function saveMoney(o, m, now) {
  q.run('UPDATE orders SET subtotal=?, discount=?, platform_discount=?, campaign_discount=?, total=?, updated_at=? WHERE id=?', [m.subtotal, m.discount, m.platform, m.campaign, m.total, now, o.id]);
  if (!o.customer_id) return;
  const spent = (x) => (o.delivery_group ? x.subtotal - (x.discount || 0) : x.total); // same rule the cancel paths use
  q.run('UPDATE customers SET total_spent=MAX(0,total_spent+?) WHERE id=?', [spent(m) - spent(o), o.customer_id]);
}

/* ------------------------------------------------------------ for the page */

/** What the shopper sees on the private order page. `options` only on the page itself, not in lists. */
export function swapsOut(o, { options = false } = {}) {
  if (!OPEN.includes(o.status)) return [];
  const list = openSwaps(o.id);
  if (!list.length) return [];
  const lines = q.all('SELECT id, name_ar, name_en, color, size, media_id FROM order_items WHERE order_id=?', [o.id]);
  return list.map((s) => {
    const line = lines.find((l) => l.id === s.item_id);
    const alts = options ? alternativesFor(s).map((a) => ({ ...a, media: photoOf(a.p.id, a.v?.color) })) : [];
    const media = mediaMap([line?.media_id, ...alts.map((a) => a.media)].filter(Boolean));
    return {
      id: s.id, name: line ? bi(line, 'name') : { ar: s.name_ar, en: s.name_ar }, color: line?.color || null, size: s.size, qty: s.qty, price: s.price, image: media.get(line?.media_id) || null,
      only: lines.length <= 1,
      ...(options ? {
        removeTotal: lines.length > 1 ? repriced(o, o.subtotal - s.price * s.qty).total : null,
        options: alts.map(({ p, v, media: m, rank }) => {
          const total = repriced(o, o.subtotal - s.price * s.qty + p.price * s.qty).total;
          return { productId: p.id, variantId: v?.id ?? null, name: bi(p, 'name'), color: v?.color || null, size: v?.size || null, price: p.price, image: media.get(m) || null, sameProduct: rank === 0, total, diff: total - o.total };
        }),
      } : {}),
    };
  });
}

/* -------------------------------------------------------------- the steps */

function tellShopper(o, m) {
  if (!o.track_token) return;
  const msg = { ...m, url: `/track/${o.track_token}` };
  notifyOrderFcm(o.track_token, { ...msg, tag: `swap-${o.id}` }, o.buyer_id);
  if (o.buyer_id) notifyBuyer(o.buyer_id, { kind: 'order', ...msg }, { fcm: false }); else notifyOrderDevices(o.track_token, { ...msg, tag: `swap-${o.id}` });
}

/** The shop / team: «القطعة خلصت». Clears the piece's stock so nobody else buys it, and asks the shopper. */
export function reportMissing(o, itemId, by = 'shop') {
  const why = swapBlocked(o);
  if (why) throw new AppError(409, why, BLOCK_TEXT[why]);
  const line = q.get('SELECT * FROM order_items WHERE id=? AND order_id=? AND qty>0', [Number(itemId), o.id]);
  if (!line) throw new AppError(404, 'unknown_line', 'القطعة دي مش في الطلب.');
  if (q.get("SELECT 1 AS x FROM order_swaps WHERE item_id=? AND status='open'", [line.id])) return { already: true };
  const now = nowIso();
  tx(() => {
    let zeroed = 0;
    const p = line.product_id ? q.get('SELECT stock, track_stock FROM products WHERE id=?', [line.product_id]) : null;
    if (p?.track_stock) {
      const v = line.variant_id ? q.get('SELECT stock FROM variants WHERE id=?', [line.variant_id]) : null;
      zeroed = Math.max(0, Math.min(p.stock, v ? v.stock : line.variant_id ? 0 : p.stock));
      if (zeroed && v) q.run('UPDATE variants SET stock=stock-? WHERE id=?', [zeroed, line.variant_id]);
      if (zeroed) q.run('UPDATE products SET stock=stock-? WHERE id=?', [zeroed, line.product_id]);
    }
    insert('order_swaps', { order_id: o.id, item_id: line.id, product_id: line.product_id, variant_id: line.variant_id, name_ar: line.name_ar, size: line.size, qty: line.qty, price: line.price, zeroed, by_who: by, total_before: o.total, created_at: now });
    insert('order_events', { order_id: o.id, status: o.status, note: `${by === 'admin' ? '@admin: ' : ''}القطعة خلصت: ${line.name_ar}${line.size ? ` (${line.size})` : ''}. مستنيين العميل يختار بديل`.slice(0, 300), created_at: now });
  });
  tellShopper(o, { title: 'قطعة من طلبك خلصت، اختار بديلها 🔁', body: `«${line.name_ar}» خلصت من المحل. اختار بديل بمقاسك أو كمّل من غيرها.` });
  if (by !== 'admin') notifyAdminFcm({ title: `قطعة خلصت في طلب ${o.number} 🔁`, body: `${line.name_ar} · العميل: ${o.customer_name}. لو ماردّش ابعتله اللينك واتساب.`, url: `/admin/orders/${o.id}`, tag: `a-swap-${o.id}` });
  return { ok: true };
}

/** «لقيتها»: it was there after all. The order was never touched, only the cleared stock comes back. */
export function withdrawMissing(o, itemId, by = 'shop') {
  const s = q.get("SELECT * FROM order_swaps WHERE order_id=? AND item_id=? AND status='open'", [o.id, Number(itemId)]);
  if (!s) throw new AppError(409, 'swap_closed', 'العميل رد خلاص أو القطعة مش متعلّمة.');
  const now = nowIso();
  tx(() => {
    if (s.zeroed) { if (s.variant_id) q.run('UPDATE variants SET stock=stock+? WHERE id=?', [s.zeroed, s.variant_id]); q.run('UPDATE products SET stock=stock+? WHERE id=?', [s.zeroed, s.product_id]); }
    q.run("UPDATE order_swaps SET status='withdrawn', answered_at=? WHERE id=?", [now, s.id]);
    insert('order_events', { order_id: o.id, status: o.status, note: `${by === 'admin' ? '@admin: ' : ''}القطعة اتلقت: ${s.name_ar}`.slice(0, 300), created_at: now });
  });
  tellShopper(o, { title: 'القطعة اتلقت ✅', body: `«${s.name_ar}» موجودة، وطلبك ${o.number} مكمّل زي ما هو.` });
  return { ok: true };
}

/** Called INSIDE every cancel, right after the lines went back to stock: a piece that does not exist must not come back for sale. */
export function closeSwapsOnCancel(orderId) {
  for (const s of openSwaps(orderId)) {
    if (s.variant_id) q.run('UPDATE variants SET stock=MAX(0,stock-?) WHERE id=?', [s.qty, s.variant_id]);
    if (s.product_id) q.run('UPDATE products SET stock=MAX(0,stock-?) WHERE id=?', [s.qty, s.product_id]);
    q.run("UPDATE order_swaps SET status='cancelled', answered_at=? WHERE id=?", [nowIso(), s.id]);
  }
}

/**
 * The shopper's answer. action: swap (productId + variantId, and the total they were shown) | remove.
 * `cancelOrder(orderId)` is used when the dropped piece was the only one left.
 */
export function answerSwap(o, { swapId, action, productId, variantId = null, expectedTotal }, cancelOrder) {
  const s = q.get("SELECT * FROM order_swaps WHERE id=? AND order_id=? AND status='open'", [swapId, o.id]);
  if (!s || !OPEN.includes(o.status)) throw new AppError(409, 'swap_closed', 'القطعة دي اتحدّد أمرها خلاص.');
  const line = q.get('SELECT * FROM order_items WHERE id=? AND order_id=?', [s.item_id, o.id]);
  if (!line) throw new AppError(409, 'swap_closed', 'القطعة دي اتشالت من الطلب.');
  const now = nowIso();

  if (action === 'remove') {
    if (q.val('SELECT COUNT(*) FROM order_items WHERE order_id=?', [o.id]) <= 1) {
      cancelOrder(o.id);
      q.run("UPDATE order_swaps SET status='removed', answered_at=?, total_after=0 WHERE id=?", [now, s.id]);
      recordReason(o.id, 'cancel', 'out_of_stock', 'shop');
      return { cancelled: true };
    }
    const m = repriced(o, Math.max(0, o.subtotal - line.price * line.qty));
    tx(() => {
      if (line.product_id) q.run('UPDATE products SET sold_count=MAX(0,sold_count-?) WHERE id=?', [line.qty, line.product_id]);
      q.run('DELETE FROM order_items WHERE id=?', [line.id]);
      saveMoney(o, m, now);
      q.run("UPDATE order_swaps SET status='removed', answered_at=?, total_after=? WHERE id=?", [now, m.total, s.id]);
      insert('order_events', { order_id: o.id, status: o.status, note: `@customer: كمّل من غير «${s.name_ar}». الإجمالي ${o.total} ← ${m.total}`.slice(0, 300), created_at: now });
    });
    confirmByBuyer(o);
    tellTeam(o, `شال «${s.name_ar}» وكمّل بالباقي`, m.total);
    return { total: m.total };
  }

  const pick = alternativesFor(s).find((a) => a.p.id === productId && (a.v?.id ?? null) === (variantId ?? null));
  if (!pick) throw new AppError(409, 'option_gone', 'البديل ده لسه خالص حالًا. اختار واحد تاني.');
  const { p, v } = pick;
  const m = repriced(o, o.subtotal - line.price * line.qty + p.price * line.qty);
  if (expectedTotal != null && expectedTotal !== m.total) throw new AppError(409, 'total_changed', 'السعر اتغيّر. راجع الإجمالي الجديد واختار تاني.');
  tx(() => {
    if (p.track_stock) {
      if (v && !q.run('UPDATE variants SET stock=stock-? WHERE id=? AND stock>=?', [line.qty, v.id, line.qty]).changes) throw new AppError(409, 'option_gone', 'البديل ده لسه خالص حالًا. اختار واحد تاني.');
      if (!q.run('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?', [line.qty, p.id, line.qty]).changes) throw new AppError(409, 'option_gone', 'البديل ده لسه خالص حالًا. اختار واحد تاني.');
    }
    if (line.product_id) q.run('UPDATE products SET sold_count=MAX(0,sold_count-?) WHERE id=?', [line.qty, line.product_id]);
    q.run('UPDATE products SET sold_count=sold_count+? WHERE id=?', [line.qty, p.id]);
    q.run('UPDATE order_items SET product_id=?, variant_id=?, name_ar=?, name_en=?, media_id=?, color=?, size=?, price=? WHERE id=?', [p.id, v?.id ?? null, p.name_ar, p.name_en, photoOf(p.id, v?.color), v?.color ?? null, v?.size ?? null, p.price, line.id]);
    saveMoney(o, m, now);
    q.run("UPDATE order_swaps SET status='swapped', answered_at=?, new_product_id=?, new_name_ar=?, total_after=? WHERE id=?", [now, p.id, p.name_ar, m.total, s.id]);
    insert('order_events', { order_id: o.id, status: o.status, note: `@customer: بدّل «${s.name_ar}» بـ «${p.name_ar}». الإجمالي ${o.total} ← ${m.total}`.slice(0, 300), created_at: now });
  });
  confirmByBuyer(o); // choosing a replacement is as good as «أكّد طلبي»
  tellTeam(o, p.id === s.product_id ? `اختار لون تاني من «${s.name_ar}»` : `اختار «${p.name_ar}» بدل «${s.name_ar}»`, m.total);
  return { total: m.total };
}

function tellTeam(o, what, total) {
  notifyStore(o.store_id, { title: `العميل رد على طلب ${o.number} ✅`, body: `${o.customer_name} ${what}. جهّز الطلب بالشكل الجديد.`, url: `/dashboard/orders/${o.id}`, tag: `swap-${o.id}` });
  notifyAdminFcm({ title: `طلب ${o.number} اتحلّ ✅`, body: `${o.customer_name} ${what} · الإجمالي ${total} ج.م`, url: `/admin/orders/${o.id}`, tag: `a-swap-${o.id}` });
}

/** For the admin home: who still has to choose, and how many orders this saved. */
export function swapsReport({ days = 30 } = {}) {
  const items = q.all(`SELECT s.id, s.order_id, s.name_ar, s.size, s.created_at, o.number, o.customer_name, o.phone, o.total, o.track_token, st.name_ar AS store_name
    FROM order_swaps s JOIN orders o ON o.id=s.order_id JOIN stores st ON st.id=o.store_id WHERE s.status='open' ORDER BY s.id DESC LIMIT 40`);
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const n = Object.fromEntries(q.all("SELECT status, COUNT(*) AS n FROM order_swaps WHERE status<>'open' AND created_at>=? GROUP BY status", [since]).map((r) => [r.status, r.n]));
  const saved = q.get("SELECT COUNT(DISTINCT s.order_id) AS n, COALESCE(SUM(s.total_after),0) AS v FROM order_swaps s JOIN orders o ON o.id=s.order_id WHERE s.status IN ('swapped','removed') AND s.total_after>0 AND o.status<>'cancelled' AND s.created_at>=? AND s.id=(SELECT MAX(x.id) FROM order_swaps x WHERE x.order_id=s.order_id AND x.total_after>0)", [since]);
  return { total: items.length, items, stats: { days, swapped: n.swapped || 0, removed: n.removed || 0, savedOrders: saved.n, savedValue: saved.v } };
}
