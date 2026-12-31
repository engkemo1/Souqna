/** Routes of the owner's desk (lib/owner-desk.js). Mounted inside routes/owner.js AFTER its sign-in and staff-role checks and before its own routes. */
import { Router } from 'express';
import { z } from 'zod';
import { q } from '../db/index.js';
import { h, notFound, badRequest, AppError } from '../lib/errors.js';
import { clampInt } from '../lib/util.js';
import { hm } from '../lib/hours.js';
import { saveSetup, shopSetup } from '../lib/shop-setup.js';
import {
  todayDesk, saveGoal, messagesOf, saveMessages, saveNote, restockList, moneyStatement, csv, segmentSql,
} from '../lib/owner-desk.js';

const r = Router();
/** Lists with every customer's phone, and the shop's ready messages, are the owner's (or a manager's) to take out or change. */
const ownerOnly = (req) => { if (req.staffPerm && !['owner', 'manager'].includes(req.staffPerm)) throw new AppError(403, 'staff_forbidden', 'This account is not allowed to do that. Ask the store owner.'); };

r.get('/setup-list', h((req, res) => { ownerOnly(req); res.json({ setup: shopSetup(req.store.id) }); }));
r.put('/setup-list', h((req, res) => {
  ownerOnly(req);
  const b = z.object({ page: z.string().trim().max(400).optional(), site: z.enum(['facebook', 'instagram', 'tiktok']).optional(), hours: z.object({ open: hm, close: hm, off: z.number().int().min(0).max(6).nullable().optional() }).optional() }).parse(req.body);
  res.json({ setup: saveSetup(req.store.id, b) });
}));
r.get('/desk', h((req, res) => res.json(todayDesk(req.store.id))));
r.put('/desk/goal', h((req, res) => {
  const { target } = z.object({ target: z.coerce.number().int().min(0).max(100_000_000) }).parse(req.body);
  saveGoal(req.store.id, target);
  res.json(todayDesk(req.store.id).goal);
}));

r.get('/quick-messages', h((req, res) => res.json(messagesOf(req.store.id))));
const msgList = z.array(z.object({ title: z.string().trim().min(1).max(40), text: z.string().trim().min(2).max(600) })).max(12).nullable().optional();
r.put('/quick-messages', h((req, res) => {
  ownerOnly(req);
  res.json(saveMessages(req.store.id, z.object({ order: msgList, customer: msgList, review: msgList }).parse(req.body)));
}));

const noteBody = z.object({ note: z.string().trim().max(500) });
r.put('/orders/:id/note', h((req, res) => {
  const { note } = noteBody.parse(req.body);
  if (!q.get('SELECT id FROM orders WHERE id=? AND store_id=?', [req.params.id, req.store.id])) throw notFound('Order');
  res.json({ note: saveNote(req.store.id, 'order', Number(req.params.id), note) });
}));
r.put('/customers/:id/note', h((req, res) => {
  const { note } = noteBody.parse(req.body);
  if (!q.get('SELECT id FROM customers WHERE id=? AND store_id=?', [req.params.id, req.store.id])) throw notFound('Customer');
  res.json({ note: saveNote(req.store.id, 'customer', Number(req.params.id), note) });
}));

r.get('/products/restock', h((req, res) => res.json({ items: restockList(req.store.id) })));

const STATUS = { pending: 'جديد', confirmed: 'اتأكد', processing: 'بيتجهّز', shipped: 'مع المندوب', delivered: 'اتسلّم', cancelled: 'اتلغى' };
const DELIVERY = { store: 'المحل', platform: 'تويست', pickup: 'استلام من المحل' };
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);

/** { name, csv }: the page turns it into a file (works the same for the owner and for the Twist team managing the shop). */
r.get('/orders/export', h((req, res) => {
  ownerOnly(req);
  const where = ['store_id=?']; const params = [req.store.id];
  if (req.query.status && req.query.status !== 'all') { where.push('status=?'); params.push(String(req.query.status)); }
  if (day(req.query.from)) { where.push("date(created_at,'+3 hours')>=?"); params.push(day(req.query.from)); }
  if (day(req.query.to)) { where.push("date(created_at,'+3 hours')<=?"); params.push(day(req.query.to)); }
  const rows = q.all(`SELECT *, datetime(created_at,'+3 hours') AS local_at FROM orders WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 5000`, params);
  const lines = q.all(`SELECT order_id, name_ar, size, qty FROM order_items WHERE qty>0 AND order_id IN (SELECT id FROM orders WHERE ${where.join(' AND ')})`, params);
  const by = new Map();
  for (const l of lines) by.set(l.order_id, [...(by.get(l.order_id) || []), `${l.qty}× ${l.name_ar}${l.size ? ` (${l.size})` : ''}`]);
  res.json({ name: 'twist-orders.csv', rows: rows.length, csv: csv([
    ['رقم الطلب', (o) => o.number], ['التاريخ', (o) => o.local_at], ['الحالة', (o) => STATUS[o.status] || o.status], ['العميل', (o) => o.customer_name], ['الموبايل', (o) => o.phone],
    ['المحافظة', (o) => o.governorate], ['المدينة', (o) => o.city], ['العنوان', (o) => o.address], ['المنتجات', (o) => (by.get(o.id) || []).join(' + ')],
    ['المنتجات بعد الخصم', (o) => o.subtotal - o.discount], ['الإجمالي', (o) => (o.delivery_group ? o.subtotal - o.discount : o.total)], ['التوصيل', (o) => DELIVERY[o.delivery_by] || o.delivery_by], ['كوبون', (o) => o.coupon_code],
  ], rows) });
}));

r.get('/customers/export', h((req, res) => {
  ownerOnly(req);
  const seg = segmentSql(String(req.query.segment || ''));
  const rows = q.all(`SELECT * FROM customers WHERE store_id=? ${seg ? `AND ${seg[0]}` : ''} ORDER BY total_spent DESC LIMIT 5000`, [req.store.id, ...(seg ? seg[1] : [])]);
  res.json({ name: 'twist-customers.csv', rows: rows.length, csv: csv([
    ['الاسم', (c) => c.name], ['الموبايل', (c) => c.phone], ['المحافظة', (c) => c.governorate], ['المدينة', (c) => c.city], ['عدد الطلبات', (c) => c.orders_count], ['إجمالي الشراء', (c) => c.total_spent], ['آخر طلب', (c) => String(c.last_order_at || '').slice(0, 10)],
  ], rows) });
}));

const monthOf = (req) => {
  const now = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 7);
  const m = String(req.query.month || now);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m) || m > now) throw badRequest('bad_month', 'Choose a month.');
  return m;
};
r.get('/money', h((req, res) => {
  const s = moneyStatement(req.store.id, monthOf(req));
  res.json({ ...s, count: s.items.length, items: s.items.slice(0, clampInt(req.query.limit, 1, 500, 200)) });
}));
r.get('/money/export', h((req, res) => {
  const s = moneyStatement(req.store.id, monthOf(req));
  res.json({ name: `twist-money-${s.month}.csv`, rows: s.items.length, csv: csv([
    ['رقم الطلب', (x) => x.number], ['اتسلّم يوم', (x) => String(x.doneAt || '').slice(0, 10)], ['العميل', (x) => x.customer], ['قيمة المنتجات', (x) => x.sales], ['نسبة تويست %', (x) => x.rate], ['عمولة تويست', (x) => x.commission], ['صافي المحل', (x) => x.net],
    ['اتسجّل دفعه', (x) => x.paid], ['تاريخ الدفع', (x) => String(x.paidAt || '').slice(0, 10)], ['مرتجع', (x) => x.returned],
  ], s.items) });
}));

export default r;
