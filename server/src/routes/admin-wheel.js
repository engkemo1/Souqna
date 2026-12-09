import { Router } from 'express';
import { z } from 'zod';
import { h, AppError } from '../lib/errors.js';
import { wheelOn, setWheelOn, wheelNeedsLogin, setWheelNeedsLogin, listPrizes, prizeText, oddsAndCost, addPrize, savePrize, deletePrize, wheelStats, recentSpins, wheelEconomics, voidSpin, resetSpin, blockPhone, unblockPhone, MAX_ACTIVE_PRIZES } from '../lib/wheel.js';

/** Admin → عجلة الحظ. Mounted inside the admin router, so the admin key / 2-step check and the audit log have already run. */
const r = Router();

const fail = (out) => {
  if (out.notFound) throw new AppError(404, 'not_found', 'Not found.');
  if (out.errors) throw new AppError(422, 'validation_failed', 'Invalid data', out.errors);
  return out;
};

const prizeBody = z.object({
  type: z.string().optional(),
  value: z.union([z.number(), z.string()]).optional(),
  max_discount: z.union([z.number(), z.string(), z.null()]).optional(),
  min_subtotal: z.union([z.number(), z.string(), z.null()]).optional(),
  weight: z.union([z.number(), z.string()]).optional(),
  daily: z.union([z.number(), z.string(), z.null()]).optional(),
  days: z.union([z.number(), z.string(), z.null()]).optional(),
  active: z.boolean().optional(),
}).passthrough();

function view() {
  const prizes = listPrizes();
  const stats = wheelStats();
  const odds = oddsAndCost();
  return {
    enabled: wheelOn(),
    requireLogin: wheelNeedsLogin(),
    envOn: process.env.WHEEL === '1',
    maxActive: MAX_ACTIVE_PRIZES,
    prizes: prizes.map((p) => ({ ...p, ...prizeText(p), chance: p.active ? (odds.chances[p.key] ?? 0) : 0, stats: stats.byPrize[p.key] || { total: 0, today: 0, used: 0, cost: 0 } })),
    odds: { discountMax: odds.discountMax, shippingCoupons: odds.shippingCoupons, unbounded: odds.unbounded },
    stats: { total: stats.total, today: stats.today, coupons: stats.coupons, used: stats.used, cost: stats.cost },
    blocked: stats.blocked,
    economics: wheelEconomics(),
  };
}

r.get('/economics', h((_req, res) => { res.json(wheelEconomics()); })); // shared by the coupons, campaigns, offers and wheel pages
r.get('/wheel', h((_req, res) => { res.json(view()); }));
r.put('/wheel/enabled', h((req, res) => {
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  setWheelOn(enabled);
  res.json(view());
}));

r.put('/wheel/login', h((req, res) => {
  const { required } = z.object({ required: z.boolean() }).parse(req.body);
  setWheelNeedsLogin(required);
  res.json(view());
}));

r.post('/wheel/prizes', h((req, res) => { const out = fail(addPrize(prizeBody.parse(req.body))); res.status(201).json({ id: out.id }); }));
r.put('/wheel/prizes/:id', h((req, res) => { fail(savePrize(Number(req.params.id), prizeBody.parse(req.body))); res.json({ ok: true }); }));
r.delete('/wheel/prizes/:id', h((req, res) => { fail(deletePrize(Number(req.params.id))); res.json({ ok: true }); }));

r.get('/wheel/spins', h((req, res) => { res.json({ items: recentSpins({ limit: Number(req.query.limit) || 60, phone: String(req.query.phone || '') }) }); }));
r.post('/wheel/spins/:id/void', h((req, res) => { fail(voidSpin(Number(req.params.id))); res.json({ ok: true }); }));
r.post('/wheel/spins/:id/reset', h((req, res) => { fail(resetSpin(Number(req.params.id))); res.json({ ok: true }); }));

r.post('/wheel/blocked', h((req, res) => {
  const d = z.object({ phone: z.string().trim().max(20), note: z.string().trim().max(120).optional() }).parse(req.body);
  fail(blockPhone(d.phone, d.note));
  res.status(201).json({ ok: true });
}));
r.delete('/wheel/blocked/:phone', h((req, res) => { unblockPhone(req.params.phone); res.json({ ok: true }); }));

export default r;
