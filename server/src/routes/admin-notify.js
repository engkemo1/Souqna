/** Admin notification centre routes (inside the admin router: behind the admin key + session). */
import { Router } from 'express';
import { z } from 'zod';
import { h } from '../lib/errors.js';
import { q } from '../db/index.js';
import { TEMPLATES, estimate, broadcast, history, notifyOrder } from '../lib/broadcast.js';

const r = Router();
const audience = z.object({ type: z.string().max(30), storeId: z.coerce.number().int().positive().optional(), phone: z.string().max(30).optional() });

r.get('/notify/templates', h((_req, res) => res.json(TEMPLATES)));
r.get('/notify/stores', h((_req, res) => res.json({ stores: q.all("SELECT id, name_ar AS name FROM stores WHERE status='active' ORDER BY name_ar LIMIT 500") })));
r.get('/notify/history', h((_req, res) => res.json({ items: history() })));
r.post('/notify/estimate', h((req, res) => res.json(estimate(audience.parse(req.body?.audience || {})))));
r.post('/notify/send', h((req, res) => {
  const b = z.object({ audience, title: z.string().max(100), body: z.string().max(400), url: z.string().max(200).optional(), confirm: z.boolean().optional() }).parse(req.body || {});
  res.json(broadcast(b.audience, b, { confirm: b.confirm === true }));
}));
r.post('/orders/:id/notify', h((req, res) => {
  const b = z.object({ to: z.enum(['customer', 'store', 'both']).default('customer'), title: z.string().max(120), body: z.string().max(400) }).parse(req.body || {});
  res.json(notifyOrder(Number(req.params.id), b));
}));

export default r;
