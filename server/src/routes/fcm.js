/** Device registration for the mobile apps. Mounted at /api/push (see index.js). */
import { Router } from 'express';
import { z } from 'zod';
import { h } from '../lib/errors.js';
import { requireOwner } from '../lib/auth.js';
import { checkRateLimit } from '../lib/rate-limit.js';
import { registerOwnerDevice, registerShopperDevice } from '../lib/fcm.js';

const r = Router();
const tokenField = z.string().trim().min(20).max(400);

/** Store owner's app: this phone gets new-order alerts for the signed-in store. */
r.post('/fcm/owner', requireOwner, h((req, res) => {
  const { token } = z.object({ token: tokenField }).parse(req.body);
  registerOwnerDevice(token, req.store.id);
  res.status(201).json({ ok: true });
}));

/** Shopper's app: this phone gets updates for the orders listed (their private tokens). No login needed. */
r.post('/fcm/shopper', h((req, res) => {
  checkRateLimit(`public:fcm:${req.ip}`, { max: 60, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many requests. Please wait a few minutes.' });
  const b = z.object({
    token: tokenField,
    trackTokens: z.array(z.string().regex(/^[A-Za-z0-9_-]{10,40}$/)).max(40).default([]),
  }).parse(req.body);
  res.status(201).json({ ok: true, orders: registerShopperDevice(b.token, b.trackTokens) });
}));

export default r;
