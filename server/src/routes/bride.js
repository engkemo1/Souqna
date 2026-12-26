/** «جهاز العروسة»: the bride's side (public, mounted at /api) and the team's side (inside the admin router). */
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { q } from '../db/index.js';
import { config } from '../config.js';
import { h, AppError } from '../lib/errors.js';
import { normPhone } from '../lib/phone.js';
import { checkRateLimit, recordRateLimitHit } from '../lib/rate-limit.js';
import { buyerFromReq } from '../lib/buyers.js';
import { notifyPlatformAlert } from '../lib/whatsapp.js';
import * as B from '../lib/bride.js';

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 5 } });
const limited = (bucket, max, windowMs, record = true) => checkRateLimit(bucket, { max, windowMs, record, code: 'rate_limited', message: 'Too many requests, try again later.' });
const clean = (v) => (v === undefined || v === '' ? undefined : v);
const alertTeam = (text, id, wa = true) => { try { notifyPlatformAlert(`${text}\n${config.siteUrl}/admin/brides/${id}`, { url: `/admin/brides/${id}`, wa }); } catch { /* best-effort */ } };

const itemShape = { name: z.string().trim().min(2).max(80), qty: z.coerce.number().int().min(1).max(500).default(1), group: z.enum(B.BRIDE_GROUPS).default('other'), note: z.string().trim().max(200).optional() };
const itemSchema = z.object(itemShape);
const itemEdit = z.object({ name: itemShape.name.optional(), qty: z.coerce.number().int().min(1).max(500).optional(), note: z.string().trim().max(200).optional() });
const parsed = (v) => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return 'bad'; } };

function mine(req) {
  const bucket = `public:bride-miss:${req.ip}`;
  checkRateLimit(bucket, { max: 20, windowMs: 10 * 60e3, record: false, code: 'too_many_attempts', message: 'Too many attempts. Please wait a few minutes.' });
  const x = B.byToken(req.params.token);
  if (!x) { recordRateLimitHit(bucket); throw new AppError(404, 'not_found', 'Request not found.'); }
  return x;
}
const send = (res, x, status = 200) => res.status(status).set('Cache-Control', 'private, no-store').json({ request: B.brideView(B.byId(x.id)) });

r.post('/brides', upload.array('photos', 5), h(async (req, res) => {
  const ip = `public:bride:${req.ip}`; limited(ip, 5, 3600e3, false);
  const b = z.object({
    name: z.string().trim().min(2).max(60), phone: z.string().trim().min(8).max(20), wedding_date: z.preprocess(clean, z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).optional()),
    budget: z.preprocess(clean, z.coerce.number().int().min(0).max(1e8).optional()), sizes: z.string().trim().max(300).optional(), notes: z.string().trim().max(1500).optional(), contact_pref: z.enum(['call', 'whatsapp']).default('whatsapp'),
    items: z.preprocess(parsed, z.array(itemSchema).min(1).max(B.MAX_ITEMS)),
  }).parse(req.body);
  const phone = normPhone(b.phone);
  if (!/^01[0125][0-9]{8}$/.test(phone)) throw new AppError(422, 'validation_failed', 'Enter a valid Egyptian mobile number.', { phone: 'phone_invalid' });
  const byPhone = `public:bride-phone:${phone}`; limited(byPhone, 3, 3600e3, false);
  const { items, ...f } = b;
  const x = await B.createBride({ ...f, phone, wedding_date: b.wedding_date || null, budget: b.budget ?? null, sizes: b.sizes || null, notes: b.notes || null, buyer_id: buyerFromReq(req)?.id ?? null }, items, (req.files || []).map((p) => p.buffer));
  recordRateLimitHit(ip); recordRateLimitHit(byPhone);
  alertTeam(`👰 جهاز عروسة جديد ${x.number}\n${x.name} (${phone}) · ${items.length} حاجة${x.budget ? ` · ميزانية ${x.budget} ج.م` : ''}`, x.id);
  res.status(201).json({ number: x.number, token: x.track_token });
}));
r.get('/bride-mine', h((req, res) => { const b = buyerFromReq(req); res.json({ items: b ? B.requestsOfBuyer(b.id) : [] }); }));
r.get('/bride/:token', h((req, res) => {
  const x = mine(req);
  // she asked as a guest and signed in later with the same number: from now on the alerts reach her account too
  if (!x.buyer_id) { const b = buyerFromReq(req); if (b && normPhone(b.phone) === x.phone) q.run('UPDATE bride_requests SET buyer_id=? WHERE id=?', [b.id, x.id]); }
  send(res, x);
}));
r.get('/bride/:token/file/:id', h((req, res) => {
  const data = B.fileOf(mine(req).id, Number(req.params.id));
  if (!data) throw new AppError(404, 'not_found', 'File not found.');
  res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=604800', 'X-Robots-Tag': 'noindex' }).send(Buffer.from(data));
}));
r.post('/bride/:token/items', h((req, res) => { const x = mine(req); limited(`public:bride-item:${x.id}`, 150, 3600e3); B.addItem(x, itemSchema.parse(req.body)); send(res, x, 201); }));
r.patch('/bride/:token/items/:id', h((req, res) => { const x = mine(req); B.editItem(x, Number(req.params.id), itemEdit.parse(req.body)); send(res, x); }));
r.delete('/bride/:token/items/:id', h((req, res) => { const x = mine(req); B.removeItem(x, Number(req.params.id)); send(res, x); }));
r.post('/bride/:token/items/:id/more', h((req, res) => {
  const x = mine(req); limited(`public:bride-more:${x.id}`, 40, 3600e3);
  const { note } = z.object({ note: z.string().trim().max(300).optional() }).parse(req.body || {});
  const it = B.askMore(x, Number(req.params.id), note); alertTeam(`🔁 ${x.name} عاوزة اختيارات تانية في «${it.name}»${note ? `\n${note}` : ''}`, x.id, false); send(res, x);
}));
r.post('/bride/:token/pick', h((req, res) => { const x = mine(req); const b = z.object({ option: z.number().int(), qty: z.number().int().min(0).max(500) }).parse(req.body); B.pick(x, b.option, b.qty); send(res, x); }));
r.post('/bride/:token/confirm', h((req, res) => {
  const x = mine(req); B.confirm(x); const v = B.brideView(B.byId(x.id));
  alertTeam(`✅ ${x.name} أكدت اختيارات جهازها ${x.number}\n${v.chosen} حاجة · ${v.total} ج.م`, x.id); send(res, x);
}));
r.post('/bride/:token/message', upload.single('photo'), h(async (req, res) => {
  const x = mine(req); limited(`public:bride-msg:${x.id}`, 30, 3600e3);
  const { body } = z.object({ body: z.string().trim().max(1000).optional() }).parse(req.body || {});
  if (!body && !req.file) throw new AppError(422, 'validation_failed', 'Write a message or add a photo.', { body: 'required' });
  await B.addMessage(x, 'customer', body, req.file?.buffer); alertTeam(`💬 رسالة من ${x.name} (جهاز ${x.number})\n${(body || 'بعتت صورة').slice(0, 160)}`, x.id, false); send(res, x, 201);
}));
export default r;

/** The team's side. The admin guard and the «requests» permission already apply. */
export function mountBrideAdmin(admin) {
  const full = (res, id, status = 200) => res.status(status).json({ request: B.brideView(B.byId(id), { admin: true }), suppliers: B.suppliers() });
  const num = (max) => z.preprocess(clean, z.coerce.number().int().min(0).max(max).optional());
  const optionShape = z.object({ title: z.string().trim().max(100).optional(), price: z.preprocess(clean, z.coerce.number().int().min(1).max(1e7).optional()), cost: num(1e7), note: z.string().trim().max(500).optional(), supplier: z.string().trim().max(80).optional(), supplier_phone: z.string().trim().max(20).optional() });
  const photos = upload.array('photos', 5);
  const files = (req) => (req.files || []).map((f) => f.buffer);

  admin.get('/brides', h((req, res) => {
    const status = B.BRIDE_STATUSES.includes(String(req.query.status)) ? String(req.query.status) : null;
    const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM bride_requests GROUP BY status').map((c) => [c.status, c.c])); counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
    res.json({ items: B.listBrides(status), counts });
  }));
  admin.get('/brides/library', h((req, res) => res.json({ items: B.library(req.query.q) })));
  admin.get('/brides/:id', h((req, res) => { const x = B.byId(Number(req.params.id)); if (req.query.seen === '1') B.markSeen(x.id); full(res, x.id); }));
  admin.patch('/brides/:id', h((req, res) => {
    const b = z.object({ status: z.enum(B.BRIDE_STATUSES).optional(), deposit: z.coerce.number().int().min(0).max(1e8).nullable().optional(), admin_note: z.string().max(2000).optional(), budget: z.coerce.number().int().min(0).max(1e8).nullable().optional(), wedding_date: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).nullable().optional() }).parse(req.body);
    const x = B.byId(Number(req.params.id)); B.patchBride(x, b); full(res, x.id);
  }));
  admin.delete('/brides/:id', h((req, res) => { B.deleteBride(B.byId(Number(req.params.id)).id); res.json({ deleted: true }); }));
  admin.post('/brides/:id/publish', h((req, res) => { const x = B.byId(Number(req.params.id)); B.publish(x); full(res, x.id); }));
  admin.post('/brides/:id/message', upload.single('photo'), h(async (req, res) => {
    const { body } = z.object({ body: z.string().trim().max(1000).optional() }).parse(req.body || {});
    if (!body && !req.file) throw new AppError(422, 'validation_failed', 'اكتب رسالة أو حط صورة.');
    const x = B.byId(Number(req.params.id)); await B.addMessage(x, 'team', body, req.file?.buffer); full(res, x.id, 201);
  }));
  admin.post('/brides/:id/items', h((req, res) => { const x = B.byId(Number(req.params.id)); B.addItem(x, itemSchema.parse(req.body), { byBride: false }); full(res, x.id, 201); }));
  admin.patch('/brides/:id/items/:item', h((req, res) => { const x = B.byId(Number(req.params.id)); const b = itemEdit.extend({ bought: z.boolean().transform(Number).optional() }).parse(req.body); B.editItem(x, Number(req.params.item), b, { byBride: false }); full(res, x.id); }));
  admin.delete('/brides/:id/items/:item', h((req, res) => { const x = B.byId(Number(req.params.id)); B.removeItem(x, Number(req.params.item), { byBride: false }); full(res, x.id); }));
  admin.post('/brides/:id/items/:item/options', photos, h(async (req, res) => {
    const x = B.byId(Number(req.params.id)); const b = optionShape.extend({ product_id: z.preprocess(clean, z.coerce.number().int().positive().optional()), copy_from: z.preprocess(clean, z.coerce.number().int().positive().optional()) }).parse(req.body || {});
    await B.addOption(x, Number(req.params.item), b, files(req)); full(res, x.id, 201);
  }));
  admin.patch('/brides/:id/options/:option', photos, h(async (req, res) => {
    const x = B.byId(Number(req.params.id)); const b = optionShape.parse(req.body || {});
    await B.editOption(x, Number(req.params.option), Object.fromEntries(Object.entries(b).filter(([k, v]) => v !== undefined && !(k === 'title' && !v))), files(req)); full(res, x.id);
  }));
  admin.delete('/brides/:id/options/:option', h((req, res) => { const x = B.byId(Number(req.params.id)); B.removeOption(x, Number(req.params.option)); full(res, x.id); }));
}
