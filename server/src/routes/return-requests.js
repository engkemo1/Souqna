/** «عايز أبدّل أو أرجّع»: the customer's private order page, and the team's side (mounted inside the admin router). See lib/return-requests.js. */
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { q } from '../db/index.js';
import { h, AppError } from '../lib/errors.js';
import { checkRateLimit, recordRateLimitHit } from '../lib/rate-limit.js';
import { RETURN_REASONS, RETURN_STATUSES, adminReturns, answerReturn, cancelReturn, createReturn, fileOfReturn, returnsView, reviewReward, saveReviewReward } from '../lib/return-requests.js';

const r = Router();
const photos = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 3 } });
/** The private link is the proof of ownership, and a wrong one is counted, the same as /track/:token. */
function orderOf(req) {
  const bucket = `public:track-fail:${req.ip}`;
  checkRateLimit(bucket, { max: 20, windowMs: 10 * 60e3, record: false, code: 'too_many_attempts', message: 'Too many attempts. Please wait a few minutes.' });
  const o = /^[A-Za-z0-9_-]{10,40}$/.test(req.params.token) ? q.get('SELECT * FROM orders WHERE track_token=?', [req.params.token]) : null;
  if (!o) { recordRateLimitHit(bucket); throw new AppError(404, 'not_found', 'Order not found.'); }
  return o;
}
const send = (res, o, status = 200) => { const v = returnsView(o); const c = reviewReward(); res.status(status).set('Cache-Control', 'private, no-store').json({ ...v, reviewReward: c.on ? { value: c.value, min: c.min } : null }); };
const picture = (res, f) => { if (!f) throw new AppError(404, 'not_found', 'File not found.'); res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=604800', 'X-Robots-Tag': 'noindex' }).send(Buffer.from(f.data)); };

r.get('/track/:token/returns', h((req, res) => send(res, orderOf(req))));
r.post('/track/:token/returns', photos.array('photos', 3), h(async (req, res) => {
  const o = orderOf(req);
  checkRateLimit(`public:return:${o.id}`, { max: 10, windowMs: 3600e3, code: 'rate_limited', message: 'Too many requests, try again later.' });
  let raw = req.body || {}; if (typeof raw.items === 'string') { try { raw = { ...raw, items: JSON.parse(raw.items) }; } catch { raw = { ...raw, items: null }; } } // a form with photos carries the list as text
  const b = z.object({
    kind: z.enum(['exchange', 'return']), reason: z.enum(RETURN_REASONS), note: z.string().trim().max(600).optional(),
    items: z.array(z.object({ itemId: z.number().int().positive(), qty: z.number().int().min(1).max(100), wantVariantId: z.number().int().positive().nullish() })).min(1).max(30),
  }).parse(raw);
  await createReturn(o, b, (req.files || []).map((f) => f.buffer));
  send(res, o, 201);
}));
r.post('/track/:token/returns/:id/cancel', h((req, res) => { const o = orderOf(req); cancelReturn(o, Number(req.params.id)); send(res, o); }));
export default r;

/** Inside the admin router: its guard and the «orders» permission already apply. */
export function mountReturnsAdmin(admin) {
  admin.get('/returns', h((req, res) => { const s = String(req.query.status || ''); res.json({ ...adminReturns(RETURN_STATUSES.includes(s) ? s : null), reviewReward: reviewReward() }); }));
  admin.put('/returns/review-reward', h((req, res) => { res.json({ ok: true, reviewReward: saveReviewReward(z.object({ on: z.boolean().optional(), value: z.coerce.number().optional(), min: z.coerce.number().optional(), days: z.coerce.number().optional() }).parse(req.body)) }); }));
  admin.get('/returns/:id/file/:fid', h((req, res) => picture(res, fileOfReturn(req.params.id, req.params.fid))));
  admin.patch('/returns/:id', h((req, res) => {
    const b = z.object({ status: z.enum(['approved', 'rejected', 'done']).optional(), shipBy: z.enum(['shop', 'customer']).optional(), answer: z.string().trim().max(500).optional(), restock: z.boolean().optional() }).parse(req.body);
    res.json({ ok: true, item: answerReturn(req.params.id, b) });
  }));
}
