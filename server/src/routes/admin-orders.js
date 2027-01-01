import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { ORDER_STATUSES } from '@souqna/shared';
import { q, tx, insert } from '../db/index.js';
import { h, AppError } from '../lib/errors.js';
import { nowIso } from '../lib/util.js';
import { notifyBuyer, notifyOrderStatus, notifyOrderDevices } from '../lib/buyers.js';
import { computeReturn } from '../lib/promotions/returns.js';
import { refreshAfterReturn } from '../lib/commission.js';
import { recordReason, cancelReasonKeys, attemptReasonKeys, CANCEL_REASONS, ATTEMPT_REASONS, toConfirm, confirmByBuyer, reasonsReport } from '../lib/order-guard.js';
import { agreedFees } from '../lib/deliveryRates.js';
import { assertNoOpenSwap, assertLinesNotSwapping, closeSwapsOnCancel, reportMissing, withdrawMissing, swapsReport } from '../lib/order-swap.js';

/**
 * Platform-admin control over EVERY order (any store, any delivery mode). Mounted inside the admin router (admin key already checked; writes land in the audit log).
 * Rules: a cancelled order is final (stock already went back). A delivered order cannot be cancelled: record a return instead. Every change is written to the order's event log with an "@admin" note.
 */
const r = Router();
const notFound = () => new AppError(404, 'not_found', 'Order not found.');

function returnStock(o) {
  for (const i of q.all('SELECT * FROM order_items WHERE order_id=?', [o.id])) {
    if (i.variant_id) q.run('UPDATE variants SET stock=stock+? WHERE id=?', [i.qty - (i.returned_qty || 0), i.variant_id]);
    q.run('UPDATE products SET stock=stock+?, sold_count=MAX(0,sold_count-?) WHERE id=?', [i.qty - (i.returned_qty || 0), i.qty - (i.returned_qty || 0), i.product_id]);
  }
}

/** Marketplace basket bookkeeping when one sub-order is cancelled (same rules the store owner's cancel uses). Returns true when the buyer must be told the delivery fee is being re-quoted. */
function cancelBasketEffects(o, now) {
  const feeNeedsRequote = o.delivery_group && (o.delivery_fee_status === 'offered' || o.delivery_fee_status === 'rejected' || (o.delivery_fee_status === 'confirmed' && o.delivery_fee_quote != null));
  if (o.delivery_group && (o.courier_cost != null || o.delivery_person_id != null)) {
    const nextOwner = q.get("SELECT id FROM orders WHERE delivery_group=? AND id<>? AND status<>'cancelled' ORDER BY id LIMIT 1", [o.delivery_group, o.id]);
    if (nextOwner) q.run('UPDATE orders SET courier_cost=?, delivery_person_id=? WHERE id=?', [o.courier_cost, o.delivery_person_id, nextOwner.id]);
  }
  if (o.delivery_group && feeNeedsRequote) {
    q.run("UPDATE orders SET delivery_fee_status='pending',delivery_fee_quote=NULL,shipping=0,total=subtotal-discount,updated_at=? WHERE delivery_group=? AND status<>'cancelled'", [now, o.delivery_group]);
  } else if (o.delivery_group) {
    const active = q.all("SELECT id, shipping FROM orders WHERE delivery_group=? AND status<>'cancelled' AND shipping_free=0 ORDER BY id", [o.delivery_group]);
    const fee = o.shipping || active.reduce((s, x) => s + x.shipping, 0); const feeOrderId = fee > 0 ? active[0]?.id : undefined;
    for (const it of q.all("SELECT id, subtotal, discount, total FROM orders WHERE delivery_group=? AND status<>'cancelled'", [o.delivery_group])) {
      const shipping = it.id === feeOrderId ? fee : 0; const total = it.subtotal - (it.discount || 0) + shipping;
      if (total !== it.total) q.run('UPDATE orders SET shipping=?, total=? WHERE id=?', [shipping, total, it.id]);
    }
  }
  return !!feeNeedsRequote;
}

/** One status change by an admin. Throws AppError on a refused change. */
export function adminSetStatus(id, status, note, source = 'admin', reason = null) {
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(id)]); if (!o) throw notFound();
  if (o.status === 'cancelled') throw new AppError(409, 'order_cancelled', 'A cancelled order is final: its stock already went back.');
  if (status === o.status) throw new AppError(409, 'same_status', 'The order is already in this status.');
  if (status === 'cancelled' && o.status === 'delivered') throw new AppError(409, 'use_returns', 'A delivered order cannot be cancelled. Record a return instead.');
  if (['shipped', 'delivered'].includes(status)) assertNoOpenSwap(o.id);
  const now = nowIso(); let requote = false;
  if (status === 'cancelled' && reason) note = [CANCEL_REASONS[reason], note].filter(Boolean).join(' — ');
  tx(() => {
    q.run('UPDATE orders SET status=?, updated_at=? WHERE id=?', [status, now, o.id]);
    if (o.delivery_by === 'pickup' && status === 'confirmed') q.run('UPDATE orders SET reserve_until=? WHERE id=?', [new Date(Date.now() + (q.val('SELECT reserve_hours FROM stores WHERE id=?', [o.store_id]) || 24) * 3600e3).toISOString(), o.id]);
    insert('order_events', { order_id: o.id, status, note: `@${source}${note ? `: ${note}` : ''}`.slice(0, 300), created_at: now });
    if (status === 'cancelled') {
      returnStock(o);
      closeSwapsOnCancel(o.id);
      if (o.customer_id) q.run('UPDATE customers SET orders_count=MAX(0,orders_count-1),total_spent=MAX(0,total_spent-?) WHERE id=?', [o.delivery_group ? o.subtotal - o.discount : o.total, o.customer_id]);
      requote = cancelBasketEffects(o, now);
    }
  });
  if (status === 'cancelled' && reason) recordReason(o.id, 'cancel', reason, source);
  if (requote && status === 'cancelled') {
    const told = new Set();
    for (const it of q.all("SELECT buyer_id, track_token FROM orders WHERE delivery_group=? AND status<>'cancelled'", [o.delivery_group])) if (it.buyer_id && !told.has(it.buyer_id)) { told.add(it.buyer_id); notifyBuyer(it.buyer_id, { kind: 'order', title: 'تغيّر طلب سلة Twist', body: `الطلب ${o.number} اتلغى. هنراجع رسوم التوصيل ونبعتلك السعر من جديد.`, url: `/track/${it.track_token}` }); }
  }
  notifyOrderStatus(o.id, status);
  return { id: o.id, from: o.status, status };
}

/** Who still has to confirm (the call list), and why orders are lost. */
r.get('/orders/to-confirm', h((_req, res) => { const items = toConfirm(); res.json({ total: items.length, red: items.filter((x) => x.trust.level === 'red').length, value: items.reduce((s, x) => s + x.total, 0), items: items.slice(0, 40) }); }));
/** «مستنيين سعر الشحن»: the place has no fixed price, so the shopper was promised a call before anything moves. The longest wait first; one row per basket. */
const waitingShipping = () => {
  const agreed = agreedFees(); const seen = new Map();
  for (const o of q.all(`SELECT o.id, o.number, o.status, o.customer_name, o.phone, o.governorate, o.city, o.address, o.subtotal-COALESCE(o.discount,0) AS items_total, o.created_at, o.delivery_group, o.track_token, s.name_ar AS store_name,
      (SELECT GROUP_CONCAT(name_ar, '، ') FROM order_items WHERE order_id=o.id) AS pieces
    FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.delivery_by='platform' AND o.delivery_fee_status='pending' AND o.status NOT IN ('delivered','cancelled') ORDER BY o.created_at, o.id LIMIT 300`)) {
    const { store_name: store, delivery_group: g, pieces, ...rest } = o; const key = g || `o${o.id}`; const e = seen.get(key);
    if (e) { e.items_total += o.items_total; if (!e.stores.includes(store)) e.stores.push(store); e.pieces = [e.pieces, pieces].filter(Boolean).join('، '); } else seen.set(key, { ...rest, stores: [store], pieces: pieces || '', lastFee: agreed[o.governorate]?.last ?? null });
  }
  return [...seen.values()];
};
r.get('/orders/waiting-shipping', h((_req, res) => { const items = waitingShipping(); res.json({ total: items.length, value: items.reduce((s, x) => s + x.items_total, 0), items: items.slice(0, 40) }); }));
/** The price did not suit him: the whole basket is cancelled at no cost, as he was promised, and the reason is counted. */
r.post('/orders/:id/shipping-refused', h((req, res) => {
  const o = q.get('SELECT id, status, delivery_group, delivery_fee_status FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  if (o.delivery_fee_status !== 'pending' || ['delivered', 'cancelled'].includes(o.status)) throw new AppError(409, 'not_waiting', 'الطلب ده مش مستني سعر شحن.');
  const ids = o.delivery_group ? q.all("SELECT id FROM orders WHERE delivery_group=? AND status NOT IN ('delivered','cancelled') ORDER BY id", [o.delivery_group]).map((x) => x.id) : [o.id];
  for (const id of ids) adminSetStatus(id, 'cancelled', null, 'admin', 'shipping_cost');
  res.json({ ok: true, cancelled: ids.length });
}));
/** «قطع خلصت»: who has to choose a replacement, and marking a piece of an order as not there / found after all. */
r.get('/orders/swaps', h((req, res) => res.json(swapsReport({ days: Math.min(365, Math.max(1, Number(req.query.days) || 30)) }))));
const orderOf = (req) => { const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound(); return o; };
r.post('/orders/:id/items/:itemId/missing', h((req, res) => res.json(reportMissing(orderOf(req), req.params.itemId, 'admin'))));
r.delete('/orders/:id/items/:itemId/missing', h((req, res) => res.json(withdrawMissing(orderOf(req), req.params.itemId, 'admin'))));
r.get('/orders/reasons-report', h((req, res) => res.json(reasonsReport({ days: req.query.days }))));

/** The team called and the customer said yes. */
r.post('/orders/:id/buyer-confirm', h((req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  if (!confirmByBuyer(o, 'admin')) throw new AppError(409, 'order_closed', 'This order can no longer be confirmed.');
  res.json({ ok: true });
}));

r.patch('/orders/:id/admin-status', h((req, res) => {
  const b = z.object({ status: z.enum(ORDER_STATUSES), note: z.string().trim().max(250).optional(), reason: z.enum(cancelReasonKeys).optional() }).parse(req.body);
  res.json(adminSetStatus(req.params.id, b.status, b.note, 'admin', b.reason));
}));

/** Same change on many orders. Each order succeeds or fails on its own; the answer lists both. */
r.post('/orders/bulk', h((req, res) => {
  const b = z.object({ ids: z.array(z.coerce.number().int()).min(1).max(100), status: z.enum(ORDER_STATUSES), note: z.string().trim().max(250).optional(), reason: z.enum(cancelReasonKeys).optional() }).parse(req.body);
  const done = []; const failed = [];
  for (const id of [...new Set(b.ids)]) { try { done.push(adminSetStatus(id, b.status, b.note, 'admin', b.reason)); } catch (e) { failed.push({ id, code: e.code || 'error', message: e.message }); } }
  res.json({ done: done.length, failed, ids: done.map((x) => x.id) });
}));

/** Merge several of one customer's Twist-delivery orders into ONE delivery (one courier trip, one shipping fee, one collection). Whole baskets move together; the fee goes back to "Twist confirms it" so it is set once for the merged trip. */
r.post('/orders/merge', h((req, res) => {
  const { ids } = z.object({ ids: z.array(z.coerce.number().int().positive()).min(2).max(30) }).parse(req.body);
  const picked = q.all(`SELECT * FROM orders WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
  if (picked.length !== new Set(ids).size) throw notFound();
  if (picked.some((o) => o.delivery_by !== 'platform')) throw new AppError(422, 'not_platform_delivery', 'Only orders delivered by Twist can be merged.');
  if (picked.some((o) => !['pending', 'confirmed', 'processing'].includes(o.status))) throw new AppError(409, 'order_not_mergeable', 'Only orders that the courier has not picked up yet can be merged.');
  const phones = new Set(picked.map((o) => String(o.phone || '').replace(/\D/g, '').slice(-10)));
  if (phones.size !== 1) throw new AppError(422, 'different_customers', 'These orders belong to different customers.');
  const groups = [...new Set(picked.map((o) => o.delivery_group).filter(Boolean))];
  const target = groups[0] || randomUUID();
  const now = nowIso();
  tx(() => {
    // pull in every live order of the groups being merged (a basket is never split)
    const all = [...picked];
    for (const g of groups) for (const o of q.all("SELECT * FROM orders WHERE delivery_group=? AND status<>'cancelled'", [g])) if (!all.some((x) => x.id === o.id)) all.push(o);
    if (all.some((o) => ['shipped', 'delivered'].includes(o.status))) throw new AppError(409, 'order_not_mergeable', 'One of the baskets is already on its way.');
    const personId = all.map((o) => o.delivery_person_id).find((x) => x) || null;
    const cost = all.map((o) => o.courier_cost).find((x) => x != null) ?? null;
    for (const o of all) {
      const was = JSON.stringify({ g: o.delivery_group || null, r: o.delivery_route_id || null, m: o.delivery_mode || 'pooled', s: o.shipping || 0, fs: o.delivery_fee_status || 'confirmed', fq: o.delivery_fee_quote ?? null });
      q.run("UPDATE orders SET delivery_group=?, delivery_route_id=?, delivery_mode='pooled', delivery_fee_status='pending', delivery_fee_quote=NULL, shipping=0, total=subtotal-discount, delivery_person_id=NULL, courier_cost=NULL, updated_at=? WHERE id=?", [target, target, now, o.id]);
      insert('order_events', { order_id: o.id, status: o.status, note: `@admin: merged ${was}`, created_at: now });
    }
    const lead = all.slice().sort((x, y) => x.id - y.id)[0];
    q.run('UPDATE orders SET delivery_person_id=?, courier_cost=? WHERE id=?', [personId, cost, lead.id]);
  });
  res.json({ merged: true, group: target });
}));

/** Tell the customer the delivery slips past the normal next-day promise (or put it back). Applies to the whole basket; the customer gets a phone notification. */
// Admin sets (or changes) the customer's shipping fee by hand: one fee for the whole basket, carried by its first open order. No customer approval and no automatic notification.
r.patch('/orders/:id/shipping', h((req, res) => {
  const b = z.object({ fee: z.coerce.number().int().min(0).max(5000) }).parse(req.body);
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  if (['delivered', 'cancelled'].includes(o.status)) throw new AppError(409, 'order_closed', 'This order is already closed.');
  const open = o.delivery_group
    ? q.all("SELECT id, buyer_id, track_token, number, status FROM orders WHERE delivery_group=? AND status NOT IN ('delivered','cancelled') ORDER BY id", [o.delivery_group])
    : [{ id: o.id, buyer_id: o.buyer_id, track_token: o.track_token, number: o.number, status: o.status }];
  const now = nowIso();
  tx(() => {
    open.forEach((x, i) => {
      const ship = i === 0 ? b.fee : 0;
      q.run("UPDATE orders SET shipping=?, total=subtotal-discount+?, delivery_fee_status='confirmed', delivery_fee_quote=NULL, shipping_free=?, updated_at=? WHERE id=?", [ship, ship, b.fee === 0 ? 1 : 0, now, x.id]);
      insert('order_events', { order_id: x.id, status: x.status, note: `@admin: shipping set to ${b.fee}`, created_at: now });
    });
  });
  const total = q.val("SELECT COALESCE(SUM(total),0) FROM orders WHERE id IN (" + open.map(() => '?').join(',') + ')', open.map((x) => x.id));
  // No automatic message: the Twist team calls the customer, or sends the price message from the admin page (WhatsApp button).
  res.json({ ok: true, fee: b.fee, total });
}));

// Optional, on demand: push the shipping + total to the customer's phone (the admin presses «ابعت إشعار»). Never sent by itself.
r.post('/orders/:id/notify-price', h((req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  if (['delivered', 'cancelled'].includes(o.status)) throw new AppError(409, 'order_closed', 'This order is already closed.');
  const open = o.delivery_group
    ? q.all("SELECT id, buyer_id, track_token, number, total, shipping FROM orders WHERE delivery_group=? AND status NOT IN ('delivered','cancelled') ORDER BY id", [o.delivery_group])
    : [{ id: o.id, buyer_id: o.buyer_id, track_token: o.track_token, number: o.number, total: o.total, shipping: o.shipping }];
  const total = open.reduce((s, x) => s + x.total, 0); const ship = open.reduce((s, x) => s + x.shipping, 0);
  const body = ship > 0 ? `مصاريف الشحن ${ship} ج.م، والمطلوب عند الاستلام ${total} ج.م.` : `التوصيل مجاني، والمطلوب عند الاستلام ${total} ج.م.`;
  const told = new Set(); let sent = 0;
  for (const x of open) {
    if (x.buyer_id) { if (!told.has(x.buyer_id)) { told.add(x.buyer_id); notifyBuyer(x.buyer_id, { kind: 'order', title: 'تفاصيل طلبك من Twist', body, url: `/track/${x.track_token}` }); sent += 1; } }
    else { notifyOrderDevices(x.track_token, { title: 'تفاصيل طلبك من Twist', body, url: `/track/${x.track_token}`, tag: `price-${x.number}` }); sent += 1; }
  }
  res.json({ ok: true, sent, total, shipping: ship });
}));

// Internal team note on an order (never shown to the customer or the shop).
r.post('/orders/:id/note', h((req, res) => {
  const { text } = z.object({ text: z.string().trim().min(1).max(280) }).parse(req.body);
  const o = q.get('SELECT id, status FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  insert('order_events', { order_id: o.id, status: o.status, note: `@note: ${text}`, created_at: nowIso() });
  res.json({ ok: true });
}));

// The courier could not deliver (customer did not answer / not there): back to the ready queue for another round, attempt counted. The customer is not messaged.
r.post('/orders/:id/attempt-failed', h((req, res) => {
  const { reason: said, code } = z.object({ reason: z.string().trim().max(120).optional(), code: z.enum(attemptReasonKeys).optional() }).parse(req.body);
  const known = code || Object.keys(ATTEMPT_REASONS).find((k) => ATTEMPT_REASONS[k] === said); // older apps send the text
  const reason = known ? ATTEMPT_REASONS[known] : said;
  const o = q.get('SELECT id, status, delivery_attempts FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  if (o.status !== 'shipped') throw new AppError(409, 'not_on_the_way', 'Only an order that is on its way can be marked as a failed attempt.');
  const n = (o.delivery_attempts || 0) + 1; const now = nowIso();
  tx(() => {
    q.run("UPDATE orders SET status='processing', delivery_attempts=?, updated_at=? WHERE id=?", [n, now, o.id]);
    insert('order_events', { order_id: o.id, status: 'processing', note: `@admin: delivery attempt ${n} failed${reason ? ` — ${reason}` : ''}`.slice(0, 300), created_at: now });
  });
  if (known) recordReason(o.id, 'attempt', known);
  res.json({ ok: true, attempts: n });
}));

r.patch('/orders/:id/eta', h((req, res) => {
  const b = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), note: z.string().trim().max(160).optional() }).parse(req.body);
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  if (['delivered', 'cancelled'].includes(o.status)) throw new AppError(409, 'order_closed', 'This order is already closed.');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  if (b.date && b.date < today) throw new AppError(422, 'validation_failed', 'The date is in the past.', { date: 'past' });
  const ids = (o.delivery_group ? q.all("SELECT id, buyer_id, phone, track_token, number FROM orders WHERE delivery_group=? AND status NOT IN ('delivered','cancelled')", [o.delivery_group]) : [q.get('SELECT id, buyer_id, phone, track_token, number FROM orders WHERE id=?', [o.id])]);
  const now = nowIso();
  tx(() => {
    for (const x of ids) {
      q.run('UPDATE orders SET expected_delivery=?, delay_note=?, updated_at=? WHERE id=?', [b.date, b.date ? (b.note || null) : null, now, x.id]);
      insert('order_events', { order_id: x.id, status: o.status, note: b.date ? `@admin: delivery delayed to ${b.date}${b.note ? ` — ${b.note}` : ''}`.slice(0, 300) : '@admin: delivery date back to normal', created_at: now });
    }
  });
  if (b.date) {
    const nice = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${b.date}T12:00:00Z`));
    const body = `موعد التوصيل اتغيّر لـ ${nice}${b.note ? ` — ${b.note}` : ''}. آسفين على التأخير.`;
    const told = new Set();
    for (const x of ids) {
      if (x.buyer_id) { if (!told.has(x.buyer_id)) { told.add(x.buyer_id); notifyBuyer(x.buyer_id, { kind: 'order', title: 'تعديل موعد التوصيل', body, url: `/track/${x.track_token}` }); } }
      else notifyOrderDevices(x.track_token, { title: 'تعديل موعد التوصيل', body, url: `/track/${x.track_token}`, tag: `eta-${x.number}` });
    }
  }
  res.json({ ok: true, date: b.date, orders: ids.length });
}));

/** Take one order back out of a merged delivery: it returns to the basket / shipping it had before the merge. */
r.post('/orders/:id/unmerge', h((req, res) => {
  const id = Number(req.params.id);
  const o = q.get('SELECT * FROM orders WHERE id=?', [id]); if (!o) throw notFound();
  if (!['pending', 'confirmed', 'processing'].includes(o.status)) throw new AppError(409, 'order_not_mergeable', 'The courier already picked this order up.');
  const ev = q.get("SELECT id, note FROM order_events WHERE order_id=? AND note LIKE '@admin: merged {%' ORDER BY id DESC LIMIT 1", [id]);
  const undone = q.get("SELECT 1 AS x FROM order_events WHERE order_id=? AND note LIKE '@admin: unmerged%' AND id>?", [id, ev?.id || 0]);
  if (!ev || undone) throw new AppError(409, 'not_merged', 'This order was not merged.');
  let was; try { was = JSON.parse(ev.note.slice('@admin: merged '.length)); } catch { throw new AppError(409, 'not_merged', 'Cannot read the previous delivery state.'); }
  const now = nowIso();
  tx(() => {
    q.run("UPDATE orders SET delivery_group=?, delivery_route_id=?, delivery_mode=?, shipping=?, total=subtotal-discount+?, delivery_fee_status=?, delivery_fee_quote=?, delivery_person_id=NULL, courier_cost=NULL, updated_at=? WHERE id=?",
      [was.g, was.r || was.g || `order:${id}`, was.m || 'pooled', was.s || 0, was.s || 0, was.fs || 'confirmed', was.fq ?? null, now, id]);
    insert('order_events', { order_id: id, status: o.status, note: '@admin: unmerged', created_at: now });
    // the merged trip's fee is no longer valid for the remaining orders: back to "Twist confirms it"
    if (o.delivery_group) q.run("UPDATE orders SET delivery_fee_status='pending', delivery_fee_quote=NULL, shipping=0, total=subtotal-discount, updated_at=? WHERE delivery_group=? AND id<>? AND status<>'cancelled'", [now, o.delivery_group, id]);
  });
  res.json({ unmerged: true, id });
}));

/** Bring a cancelled order back (cancelled by mistake): takes the stock again, restores the customer's counters and the basket's shipping, and sets the status the admin picks. */
r.post('/orders/:id/reopen', h((req, res) => {
  const b = z.object({ status: z.enum(['pending', 'confirmed', 'processing']).default('processing'), force: z.boolean().optional() }).parse(req.body || {});
  const id = Number(req.params.id);
  const o = q.get('SELECT * FROM orders WHERE id=?', [id]); if (!o) throw notFound();
  if (o.status !== 'cancelled') throw new AppError(409, 'not_cancelled', 'Only a cancelled order can be brought back.');
  if (q.get('SELECT 1 AS x FROM order_returns WHERE order_id=?', [id])) throw new AppError(409, 'has_returns', 'This order has returns recorded and cannot be reopened.');
  const items = q.all('SELECT * FROM order_items WHERE order_id=? AND qty>0', [id]);
  const short = [];
  for (const i of items) {
    const stock = i.variant_id ? q.val('SELECT stock FROM variants WHERE id=?', [i.variant_id]) : q.val('SELECT stock FROM products WHERE id=?', [i.product_id]);
    if (stock != null && stock < i.qty) short.push(i.name_ar || i.name || `#${i.product_id}`);
  }
  if (short.length && !b.force) throw new AppError(409, 'insufficient_stock', `Not enough stock for: ${short.join('، ')}`, { items: short });
  const now = nowIso();
  tx(() => {
    for (const i of items) {
      if (i.variant_id) q.run('UPDATE variants SET stock=MAX(0,stock-?) WHERE id=?', [i.qty, i.variant_id]);
      q.run('UPDATE products SET stock=MAX(0,stock-?), sold_count=sold_count+? WHERE id=?', [i.qty, i.qty, i.product_id]);
    }
    q.run('UPDATE orders SET status=?, updated_at=? WHERE id=?', [b.status, now, id]);
    if (o.customer_id) q.run('UPDATE customers SET orders_count=orders_count+1,total_spent=total_spent+? WHERE id=?', [o.delivery_group ? o.subtotal - o.discount : o.total, o.customer_id]);
    // a basket with a settled delivery fee: the fee goes back to the first active paying order, the others carry none
    if (o.delivery_group && !['pending', 'offered', 'rejected'].includes(o.delivery_fee_status || 'confirmed')) {
      const group = q.all('SELECT id, shipping, shipping_free, subtotal, discount, total, status FROM orders WHERE delivery_group=? ORDER BY id', [o.delivery_group]);
      const fee = Math.max(0, ...group.map((x) => x.shipping || 0));
      const payers = group.filter((x) => x.status !== 'cancelled' && !x.shipping_free);
      const feeOrderId = fee > 0 ? payers[0]?.id : undefined;
      for (const it of group.filter((x) => x.status !== 'cancelled')) {
        const shipping = it.id === feeOrderId ? fee : 0; const total = it.subtotal - (it.discount || 0) + shipping;
        if (shipping !== it.shipping || total !== it.total) q.run('UPDATE orders SET shipping=?, total=? WHERE id=?', [shipping, total, it.id]);
      }
    }
    insert('order_events', { order_id: id, status: b.status, note: '@admin: reopened', created_at: now });
  });
  notifyOrderStatus(id, b.status);
  res.json({ id, status: b.status, stockShort: short });
}));

/** Delete an order for good (test / duplicate / mistaken orders). Live orders are cancelled first so stock goes back and the basket's shipping is recalculated; delivered orders stay (they are money history). */
r.delete('/orders/:id', h((req, res) => {
  const id = Number(req.params.id);
  const o = q.get('SELECT * FROM orders WHERE id=?', [id]); if (!o) throw notFound();
  if (o.status === 'delivered') throw new AppError(409, 'order_delivered', 'A delivered order cannot be deleted. Use a return instead.');
  if (o.status !== 'cancelled') adminSetStatus(id, 'cancelled', 'deleted by admin');
  tx(() => { q.run('DELETE FROM orders WHERE id=?', [id]); });
  res.json({ deleted: true, id });
}));

const PHONE = /^[0-9+\s-]{6,20}$/;
r.patch('/orders/:id/details', h((req, res) => {
  const b = z.object({ customer_name: z.string().trim().min(1).max(80), phone: z.string().trim().regex(PHONE), governorate: z.string().trim().max(60).optional().nullable(), city: z.string().trim().max(80).optional().nullable(), address: z.string().trim().max(300).optional().nullable(), notes: z.string().trim().max(1500).optional().nullable() }).partial().parse(req.body);
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  if (o.status === 'cancelled') throw new AppError(409, 'order_cancelled', 'A cancelled order cannot be edited.');
  const changed = Object.keys(b).filter((k) => b[k] !== undefined && String(b[k] ?? '') !== String(o[k] ?? ''));
  if (!changed.length) return res.json({ id: o.id, changed: [] });
  const now = nowIso();
  tx(() => {
    q.run(`UPDATE orders SET ${changed.map((k) => `${k}=?`).join(', ')}, updated_at=? WHERE id=?`, [...changed.map((k) => b[k] ?? null), now, o.id]);
    insert('order_events', { order_id: o.id, status: o.status, note: `@edit: ${changed.join(',')}`, created_at: now });
  });
  res.json({ id: o.id, changed });
}));

/** Admin edits the lines of a live order: change a quantity (up needs stock) or set it to 0 to remove the line. Stock, totals and the customer's lifetime spend follow; the customer is notified. */
r.patch('/orders/:id/items', h((req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  const body = z.object({ items: z.array(z.object({ id: z.number().int().positive(), qty: z.number().int().min(0).max(999) })).min(1).max(50) }).parse(req.body);
  if (['cancelled', 'delivered', 'returned'].includes(o.status)) throw new AppError(409, 'order_locked', 'This order is closed. Use a return or reopen it first.');
  if (o.delivery_group) throw new AppError(409, 'order_not_editable', 'This order is part of a multi-shop basket with a shared delivery fee. Cancel it and let the customer reorder.');
  const lines = q.all('SELECT * FROM order_items WHERE order_id=? ORDER BY id', [o.id]);
  const byId = new Map(lines.map((l) => [l.id, l]));
  const want = new Map();
  for (const it of body.items) {
    const line = byId.get(it.id); if (!line) throw new AppError(404, 'unknown_line', 'One of the lines is not in this order.');
    if (it.qty < (line.returned_qty || 0)) throw new AppError(422, 'below_returned', 'Quantity is lower than what was already returned.');
    want.set(it.id, it.qty);
  }
  const next = lines.map((l) => ({ ...l, newQty: want.has(l.id) ? want.get(l.id) : l.qty }));
  if (next.every((l) => l.newQty === l.qty)) return res.json({ ok: true, changed: false });
  assertLinesNotSwapping(next.filter((l) => l.newQty !== l.qty).map((l) => l.id));
  if (next.every((l) => l.newQty === 0)) throw new AppError(422, 'empty_order', 'Removing every line is a cancellation: cancel the order instead.');
  for (const l of next) {
    const up = l.newQty - l.qty; if (up <= 0) continue;
    const have = l.variant_id ? q.get('SELECT stock FROM variants WHERE id=?', [l.variant_id])?.stock : l.product_id ? q.get('SELECT stock FROM products WHERE id=?', [l.product_id])?.stock : null;
    if (have != null && have < up) throw new AppError(422, 'out_of_stock', `Only ${have} more of "${l.name_ar}" in stock.`);
  }
  const subtotal = next.reduce((sum, l) => sum + l.price * l.newQty, 0);
  const total = Math.max(0, subtotal - (o.discount || 0) + (o.shipping || 0));
  const notes = [];
  tx(() => {
    const now = nowIso();
    for (const l of next) {
      const diff = l.qty - l.newQty; if (!diff) continue;
      if (l.variant_id) q.run('UPDATE variants SET stock=stock+? WHERE id=?', [diff, l.variant_id]);
      if (l.product_id) q.run('UPDATE products SET stock=stock+?, sold_count=MAX(0,sold_count-?) WHERE id=?', [diff, diff, l.product_id]);
      if (l.newQty === 0) q.run('DELETE FROM order_items WHERE id=?', [l.id]); else q.run('UPDATE order_items SET qty=? WHERE id=?', [l.newQty, l.id]);
      notes.push(l.newQty === 0 ? `شال ${l.name_ar}` : `${l.name_ar}: ${l.qty} ← ${l.newQty}`);
    }
    q.run('UPDATE orders SET subtotal=?, total=?, updated_at=? WHERE id=?', [subtotal, total, now, o.id]);
    if (o.customer_id) q.run('UPDATE customers SET total_spent=MAX(0,total_spent+?) WHERE id=?', [total - o.total, o.customer_id]);
    insert('order_events', { order_id: o.id, status: o.status, note: `@admin تعديل — ${notes.join('، ')}. الإجمالي ${o.total} ← ${total}`.slice(0, 300), created_at: now });
  });
  if (o.buyer_id) { try { notifyBuyer(o.buyer_id, { kind: 'order', title: `اتعدّل طلبك ${o.number}`, body: `الطلب اتعدّل (${notes.join('، ')}). الإجمالي الجديد ${total} جنيه.` }); } catch { /* saved either way */ } }
  res.json({ ok: true, changed: true, subtotal, total });
}));

/** Admin return on any order (shipped/delivered): same maths as the store owner's return, restocks by default. */
r.post('/orders/:id/returns', h((req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]); if (!o) throw notFound();
  if (o.status === 'cancelled') throw new AppError(409, 'order_cancelled', 'A cancelled order has already been returned to stock.');
  if (!['shipped', 'delivered'].includes(o.status)) throw new AppError(409, 'order_not_returnable', 'Returns can be recorded once the order is shipped or delivered. Cancel it instead before that.');
  const b = z.object({ items: z.array(z.object({ itemId: z.coerce.number().int(), qty: z.coerce.number().int().min(1).max(1000) })).min(1).max(100), reason: z.string().trim().max(300).optional().nullable(), restock: z.boolean().default(true), dryRun: z.boolean().default(false) }).parse(req.body);
  const store = q.get('SELECT * FROM stores WHERE id=?', [o.store_id]); const now = nowIso();
  const out = tx(() => {
    const all = q.all('SELECT * FROM order_items WHERE order_id=? ORDER BY id', [o.id]); const request = new Map();
    for (const it of b.items) {
      const line = all.find((l) => l.id === it.itemId); if (!line) throw new AppError(404, 'not_found', 'Order item not found.');
      const want = (request.get(line.id) || 0) + it.qty; const left = line.qty - (line.returned_qty || 0);
      if (want > left) throw new AppError(422, 'too_many', `Only ${left} of "${line.name_ar}" can still be returned.`);
      request.set(line.id, want);
    }
    const { refund, lines, calc } = computeReturn(o, all, request, { store });
    if (b.dryRun) return { dryRun: true, refund, items: lines, calculation: calc };
    for (const ln of lines) {
      const line = all.find((l) => l.id === ln.itemId);
      q.run('UPDATE order_items SET returned_qty=? WHERE id=?', [(line.returned_qty || 0) + ln.qty, line.id]);
      if (b.restock && line.product_id) { if (line.variant_id) q.run('UPDATE variants SET stock=stock+? WHERE id=?', [ln.qty, line.variant_id]); q.run('UPDATE products SET stock=stock+?, sold_count=MAX(0,sold_count-?) WHERE id=?', [ln.qty, ln.qty, line.product_id]); }
      insert('order_returns', { order_id: o.id, store_id: o.store_id, order_item_id: line.id, qty: ln.qty, refund: ln.refund, restocked: b.restock ? 1 : 0, reason: b.reason || null, calc_json: JSON.stringify(calc), created_at: now });
    }
    if (o.customer_id && refund) q.run('UPDATE customers SET total_spent=MAX(0,total_spent-?) WHERE id=?', [refund, o.customer_id]);
    insert('order_events', { order_id: o.id, status: o.status, note: `@admin return:${refund}`, created_at: now });
    refreshAfterReturn(o.id);
    return { refund, items: lines, calculation: calc };
  });
  res.status(out.dryRun ? 200 : 201).json(out);
}));

export default r;
