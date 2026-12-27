import { Router } from 'express';
import { z } from 'zod';
import { h, AppError } from '../lib/errors.js';
import { requireOwner } from '../lib/auth.js';
import { approvedOnly } from '../lib/store-gate.js';
import { posGate, bootstrap, openReservations, saveSale, saveReturn, readSale, daySummary, listSales, saleIdByNumber, resolveRegister, openShift, addCashMovement, closeShift, readShift, receiveStock } from '../lib/pos.js';
import { refreshCatalogueCache } from '../lib/cashier-sync.js';
import { q } from '../db/index.js';
import { notifyOrderStatus } from '../lib/buyers.js';
import { createPairing, revokePairing } from '../lib/pos-remote.js';

/** Twist cashier API (store owner sign-in). Mounted at /api/pos. */
const r = Router();
r.use(requireOwner);
r.use(approvedOnly); // a shop still waiting for approval sells nothing
// The cashier handles money and sales totals: the owner and managers only.
r.use((req, _res, next) => next(req.staffPerm && req.staffPerm !== 'manager' ? new AppError(403, 'staff_forbidden', 'This account is not allowed to use the cashier.') : undefined));

const int = z.coerce.number().int();
const uuid = z.string().trim().min(8).max(64);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
});

r.get('/bootstrap', h((req, res) => {
  const access = posGate(req.store.id);
  res.json({ ...bootstrap(req.store), access: { state: access.state, endsAt: access.endsAt, graceDays: access.graceDays } });
}));

// "Phone as barcode scanner": a pairing for this cashier screen (shown as a QR), and unpairing
r.post('/remote', h((req, res) => {
  posGate(req.store.id);
  res.status(201).json(createPairing(req.store.id));
}));
r.delete('/remote/:token', h((req, res) => {
  revokePairing(req.store.id, String(req.params.token));
  res.json({ ok: true });
}));

r.post('/registers/resolve', h((req, res) => {
  posGate(req.store.id);
  const body = z.object({ deviceKey: z.string().trim().min(12).max(80).regex(/^[a-zA-Z0-9._-]+$/), name: z.string().trim().min(1).max(60).default('الكاشير الرئيسي') }).parse(req.body);
  res.json(resolveRegister(req.store.id, body.deviceKey, body.name));
}));

r.post('/shifts/open', h((req, res) => {
  posGate(req.store.id);
  const body = z.object({ registerId: int.positive(), openingCash: int.min(0).max(100_000_000) }).parse(req.body);
  res.status(201).json({ shift: openShift(req.store.id, body.registerId, body.openingCash, req.user.name || '') });
}));

r.get('/shifts/:id', h((req, res) => {
  posGate(req.store.id);
  const shift = readShift(req.store.id, int.positive().parse(req.params.id));
  if (!shift) throw new AppError(404, 'not_found', 'Shift not found.');
  res.json({ shift });
}));

r.post('/shifts/:id/movements', h((req, res) => {
  posGate(req.store.id);
  const body = z.object({ kind: z.enum(['in', 'out']), amount: int.min(1).max(100_000_000), reason: z.string().trim().min(2).max(160), uuid: uuid.optional() }).parse(req.body);
  const movement = addCashMovement(req.store.id, int.positive().parse(req.params.id), body, req.user.name || '');
  res.status(201).json({ movement, shift: readShift(req.store.id, int.positive().parse(req.params.id)) });
}));

r.post('/shifts/:id/close', h((req, res) => {
  posGate(req.store.id);
  const body = z.object({ countedCash: int.min(0).max(100_000_000), note: z.string().trim().max(300).default('') }).parse(req.body);
  res.json({ shift: closeShift(req.store.id, int.positive().parse(req.params.id), body.countedCash, req.user.name || '', body.note) });
}));

r.post('/stock/receive', h(async (req, res) => {
  posGate(req.store.id);
  const body = z.object({ uuid, productId: int.positive(), variantId: int.positive().nullable().optional(), quantity: int.min(1).max(100_000), note: z.string().trim().max(160).default('') }).parse(req.body);
  const movement = receiveStock(req.store.id, { ...body, variantId: body.variantId ?? null });
  await refreshCatalogueCache();
  res.status(201).json({ movement, ...bootstrap(req.store) });
}));

const saleBody = z.object({
  uuid,
  localNo: z.string().trim().max(40).optional(),
  createdAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'bad date'),
  items: z.array(z.object({
    productId: int.positive(), variantId: int.positive().nullish(),
    qty: int.min(1).max(1000), price: int.min(0).max(10_000_000), discount: int.min(0).max(10_000_000).default(0),
  })).min(1).max(200),
  discount: int.min(0).max(10_000_000).default(0),
  payments: z.array(z.object({ method: z.enum(['cash', 'card', 'wallet']), amount: int.min(0).max(100_000_000) })).max(5),
  customerName: z.string().trim().max(80).optional(),
  customerPhone: z.string().trim().max(30).optional(),
  note: z.string().trim().max(300).optional(),
  shiftId: int.positive().optional(),
  reservationId: int.positive().optional(), // a "reserve & try in store" request the shopper came for
});

r.post('/sales', h(async (req, res) => {
  const body = saleBody.parse(req.body);
  posGate(req.store.id, { deviceAt: body.createdAt, sync: true });
  const before = body.reservationId ? q.val('SELECT status FROM orders WHERE id=? AND store_id=?', [body.reservationId, req.store.id]) : null;
  const out = saveSale(req.store, body, req.user.name || '');
  if (!out.duplicate) await refreshCatalogueCache();
  if (!out.duplicate && body.reservationId) {
    const st = q.val('SELECT status FROM orders WHERE id=? AND store_id=?', [body.reservationId, req.store.id]);
    if (st === 'delivered' && before !== 'delivered') try { notifyOrderStatus(body.reservationId, 'delivered'); } catch { /* best effort */ }
  }
  res.json(out);
}));

// Light, frequent refresh of the open reservations (the full catalogue is not re-sent), so two registers never both see
// a reservation one of them already sold.
r.get('/reservations', h((req, res) => {
  posGate(req.store.id, { sync: true });
  res.json({ reservations: openReservations(req.store.id) });
}));

r.get('/sales', h((req, res) => {
  posGate(req.store.id, { sync: true });
  const p = z.object({ day: day.optional(), before: int.optional(), limit: int.min(1).max(100).default(50) }).parse(req.query);
  res.json({ sales: listSales(req.store.id, { day: p.day, limit: p.limit, beforeId: p.before }) });
}));

r.get('/sales/number/:n', h((req, res) => {
  posGate(req.store.id, { sync: true });
  const id = saleIdByNumber(req.store.id, Number(req.params.n));
  if (!id) throw new AppError(404, 'not_found', 'Invoice not found.');
  res.json({ sale: readSale(req.store.id, id) });
}));

r.get('/sales/:id', h((req, res) => {
  posGate(req.store.id, { sync: true });
  const s = readSale(req.store.id, Number(req.params.id));
  if (!s) throw new AppError(404, 'not_found', 'Invoice not found.');
  res.json({ sale: s });
}));

r.post('/returns', h(async (req, res) => {
  posGate(req.store.id);
  const body = z.object({
    uuid, saleId: int.positive(),
    items: z.array(z.object({ saleItemId: int.positive(), qty: int.min(1).max(1000), defective: z.boolean().default(false) })).min(1).max(200),
    method: z.enum(['cash', 'card', 'wallet']).default('cash'),
    reason: z.string().trim().max(200).optional(),
    restock: z.boolean().default(true),
    shiftId: int.positive().optional(),
  }).parse(req.body);
  const out = saveReturn(req.store, body, req.user.name || '');
  if (!out.duplicate) await refreshCatalogueCache();
  res.json(out);
}));

r.get('/summary', h((req, res) => {
  posGate(req.store.id, { sync: true });
  const d = z.object({ day: day.optional() }).parse(req.query).day || new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
  res.json(daySummary(req.store.id, d));
}));

export default r;
