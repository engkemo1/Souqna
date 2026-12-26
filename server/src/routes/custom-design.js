/** «تصميم خاص»: the customer's side (public, mounted at /api) and the team's side (mounted inside the admin router). */
import { Router } from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { q } from '../db/index.js';
import { config } from '../config.js';
import { h, AppError } from '../lib/errors.js';
import { normPhone } from '../lib/phone.js';
import { checkRateLimit, recordRateLimitHit } from '../lib/rate-limit.js';
import { buyerFromReq } from '../lib/buyers.js';
import { notifyPlatformAlert } from '../lib/whatsapp.js';
import {
  CUSTOM_KINDS, CUSTOM_STATUSES, SIZES, toWebp, fileOf, createRequest, byToken, bySizesToken, requestView, sendOffer, answerOffer, addMessage,
  openSizes, sizesOpen, savePerson, removePerson, patchRequest, deleteRequest, markSeen, requestsOfBuyer,
} from '../lib/custom-design.js';

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 9 } });
const shots = upload.fields([{ name: 'photos', maxCount: 5 }, { name: 'logo_front', maxCount: 1 }, { name: 'logo_back', maxCount: 1 }, { name: 'preview_front', maxCount: 1 }, { name: 'preview_back', maxCount: 1 }]);
const clean = (v) => (v === undefined || v === '' ? undefined : v);
const limited = (bucket, max, windowMs, record = true) => checkRateLimit(bucket, { max, windowMs, record, code: 'rate_limited', message: 'Too many requests, try again later.' });
const adminLink = `${config.siteUrl}/admin/custom-requests`;

/** A private link that does not exist: counted, so nobody can guess one. */
function mine(req, find = byToken) {
  const bucket = `public:custom-miss:${req.ip}`;
  checkRateLimit(bucket, { max: 20, windowMs: 10 * 60e3, record: false, code: 'too_many_attempts', message: 'Too many attempts. Please wait a few minutes.' });
  const x = find(req.params.token);
  if (!x) { recordRateLimitHit(bucket); throw new AppError(404, 'not_found', 'Request not found.'); }
  return x;
}

const coord = z.number().min(-100).max(600);
const sideSchema = z.object({
  logo: z.object({ x: coord, y: coord, w: z.number().min(5).max(500) }).nullish(),
  text: z.object({ value: z.string().trim().max(40), x: coord, y: coord, size: z.number().min(6).max(140), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) }).nullish(),
}).nullish();
const designSchema = z.object({ garment: z.enum(['tshirt', 'polo', 'hoodie', 'sweatshirt', 'cap', 'tote', 'apron']), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), front: sideSchema, back: sideSchema });

r.post('/custom-requests', shots, h(async (req, res) => {
  const ipBucket = `public:custom:${req.ip}`;
  limited(ipBucket, 6, 3600e3, false);
  const b = z.object({
    name: z.string().trim().min(2).max(60), phone: z.string().trim().min(8).max(20),
    kind: z.enum(CUSTOM_KINDS).default('other'), item: z.string().trim().max(80).optional(),
    qty: z.preprocess(clean, z.coerce.number().int().min(1).max(100000).optional()),
    details: z.string().trim().min(5).max(1500), budget: z.preprocess(clean, z.coerce.number().int().min(0).max(1e7).optional()),
    needed_by: z.string().trim().max(40).optional(), contact_pref: z.enum(['call', 'whatsapp']).default('call'),
    link: z.preprocess(clean, z.string().trim().url().max(400).optional()),
    design: z.preprocess((v) => { if (!v || typeof v !== 'string') return v || undefined; try { return JSON.parse(v); } catch { return 'bad'; } }, designSchema.optional()),
  }).parse(req.body);
  const phone = normPhone(b.phone);
  if (!/^01[0125][0-9]{8}$/.test(phone)) throw new AppError(422, 'validation_failed', 'Enter a valid Egyptian mobile number.', { phone: 'phone_invalid' });
  const phoneBucket = `public:custom-phone:${phone}`;
  limited(phoneBucket, 3, 3600e3, false);
  const files = [];
  for (const [field, list] of Object.entries(req.files || {})) for (const f of list) files.push({ kind: field === 'photos' ? 'photo' : field, data: await toWebp(f.buffer, field.startsWith('logo') ? 1000 : 1400) });
  recordRateLimitHit(ipBucket); recordRateLimitHit(phoneBucket);
  const x = createRequest({
    number: `CD-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomInt(1000, 9999)}`, name: b.name, phone, kind: b.kind, item: b.item || null, qty: b.qty ?? null, details: b.details,
    budget: b.budget ?? null, needed_by: b.needed_by || null, contact_pref: b.contact_pref, link: b.link || null, design_json: b.design ? JSON.stringify(b.design) : null, buyer_id: buyerFromReq(req)?.id ?? null,
  }, files);
  try { notifyPlatformAlert(`🎨 طلب تصميم جديد ${x.number}\n${b.name} (${phone})${b.qty ? ` · ${b.qty} قطعة` : ''}${files.length ? ' · معاه صور' : ''}\n${b.details.slice(0, 140)}\n${adminLink}`, { url: '/admin/custom-requests' }); } catch { /* alert is best-effort */ }
  res.status(201).json({ number: x.number, token: x.track_token });
}));

r.get('/custom-mine', h((req, res) => { const b = buyerFromReq(req); res.json({ items: b ? requestsOfBuyer(b.id) : [] }); }));
r.get('/custom/:token', h((req, res) => { res.set('Cache-Control', 'private, no-store').json({ request: requestView(mine(req)) }); }));
r.get('/custom/:token/file/:id', h((req, res) => {
  const data = fileOf(mine(req).id, Number(req.params.id));
  if (!data) throw new AppError(404, 'not_found', 'File not found.');
  res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=604800', 'X-Robots-Tag': 'noindex' }).send(Buffer.from(data));
}));
r.post('/custom/:token/offer/:id', h((req, res) => {
  const x = mine(req);
  const { answer, note } = z.object({ answer: z.enum(['accept', 'changes']), note: z.string().trim().max(1000).optional() }).parse(req.body);
  if (answer === 'changes' && (note || '').length < 3) throw new AppError(422, 'validation_failed', 'Tell us what to change.', { note: 'required' });
  const o = answerOffer(x, Number(req.params.id), answer, note);
  try { notifyPlatformAlert(answer === 'accept' ? `✅ ${x.name} وافق على عرض التصميم ${x.number}\n${o.price} ج.م${o.deposit ? ` · عربون ${o.deposit}` : ''}\n${adminLink}` : `✏️ ${x.name} طلب تعديل على عرض ${x.number}\n${note.slice(0, 160)}\n${adminLink}`, { url: '/admin/custom-requests' }); } catch { /* best-effort */ }
  res.json({ request: requestView(byToken(x.track_token)) });
}));
r.post('/custom/:token/message', upload.single('photo'), h(async (req, res) => {
  const x = mine(req);
  limited(`public:custom-msg:${x.id}`, 20, 3600e3);
  const { body } = z.object({ body: z.string().trim().max(1000).optional() }).parse(req.body || {});
  if (!body && !req.file) throw new AppError(422, 'validation_failed', 'Write a message or add a photo.', { body: 'required' });
  await addMessage(x, 'customer', body, req.file?.buffer);
  try { notifyPlatformAlert(`💬 رسالة من ${x.name} على التصميم ${x.number}\n${(body || 'بعت صورة').slice(0, 160)}\n${adminLink}`, { url: '/admin/custom-requests', wa: false }); } catch { /* best-effort */ }
  res.status(201).json({ request: requestView(byToken(x.track_token)) });
}));
r.post('/custom/:token/sizes', h((req, res) => { const x = mine(req); openSizes(x); res.json({ request: requestView(byToken(x.track_token)) }); }));
r.delete('/custom/:token/sizes/:id', h((req, res) => { const x = mine(req); removePerson(x, Number(req.params.id)); res.json({ request: requestView(byToken(x.track_token)) }); }));

/** The link the organiser shares in the group: members see the design and how many answered, never the others' names or the price. */
const joinView = (x) => { const v = requestView(x); return { firstName: v.firstName, item: v.item, kind: v.kind, open: v.sizes.open, count: v.sizes.people.length, qty: v.qty, previews: v.previews, sizes: SIZES }; };
r.get('/custom-sizes/:token', h((req, res) => { res.json(joinView(mine(req, bySizesToken))); }));
r.post('/custom-sizes/:token', h((req, res) => {
  const x = mine(req, bySizesToken);
  limited(`public:custom-size:${req.ip}`, 120, 3600e3); // a whole class can be behind one Wi-Fi
  const b = z.object({ name: z.string().trim().min(2, 'required').max(40), size: z.string().trim().min(1, 'required').max(16), note: z.string().trim().max(80).optional(), id: z.number().int().optional(), key: z.string().max(40).optional() }).parse(req.body);
  res.status(201).json({ ...savePerson(x, b), ...joinView(x), count: q.val('SELECT COUNT(*) FROM custom_people WHERE request_id=?', [x.id]) });
}));
export default r;

/** The team's side, inside the admin router (its guard and the «requests» permission already apply). */
export function mountCustomAdmin(admin) {
  const row = (req) => { const x = q.get('SELECT * FROM custom_requests WHERE id=?', [Number(req.params.id)]); if (!x) throw new AppError(404, 'not_found', 'Request not found.'); return x; };
  const full = (x) => { const v = requestView(x); return { ...x, design_json: undefined, design: v.design, photos: v.photos, previews: v.previews, logos: v.logos, offers: v.offers, messages: v.messages, sizes: v.sizes, unread: !x.seen_at && v.messages.some((m) => m.who === 'customer') }; };
  admin.get('/custom-requests', h((req, res) => {
    const status = CUSTOM_STATUSES.includes(String(req.query.status)) ? String(req.query.status) : null;
    const items = q.all(`SELECT c.*, s.name_ar AS store_name, s.whatsapp AS store_whatsapp FROM custom_requests c LEFT JOIN stores s ON s.id=c.store_id ${status ? 'WHERE c.status=?' : ''} ORDER BY (c.status='new') DESC, c.updated_at DESC LIMIT 200`, status ? [status] : []);
    const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM custom_requests GROUP BY status').map((c) => [c.status, c.c]));
    counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
    res.json({ items: items.map(full), counts, stores: q.all("SELECT id, name_ar FROM stores WHERE status='active' ORDER BY name_ar LIMIT 500") });
  }));
  admin.patch('/custom-requests/:id', h((req, res) => {
    const b = z.object({
      status: z.enum(CUSTOM_STATUSES).optional(), store_id: z.coerce.number().int().positive().nullable().optional(),
      agreed_price: z.coerce.number().int().min(0).max(1e8).nullable().optional(), deposit: z.coerce.number().int().min(0).max(1e8).nullable().optional(),
      admin_note: z.string().max(1000).optional(),
    }).parse(req.body);
    const x = row(req);
    if (b.store_id && !q.get('SELECT id FROM stores WHERE id=?', [b.store_id])) throw new AppError(422, 'validation_failed', 'Store not found.');
    patchRequest(x, Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)));
    res.json({ ok: true });
  }));
  admin.post('/custom-requests/:id/seen', h((req, res) => { markSeen(row(req).id); res.json({ ok: true }); }));
  admin.post('/custom-requests/:id/offer', upload.single('photo'), h(async (req, res) => {
    const num = (max) => z.preprocess(clean, z.coerce.number().int().min(0).max(max).optional());
    const b = z.object({ price: z.coerce.number().int().min(1).max(1e8), deposit: num(1e8), days: num(365), note: z.string().trim().max(1000).optional() }).parse(req.body);
    if (b.deposit != null && b.deposit > b.price) throw new AppError(422, 'validation_failed', 'العربون أكبر من السعر.', { deposit: 'invalid' });
    await sendOffer(row(req), b, req.file?.buffer);
    res.status(201).json({ item: full(row(req)) });
  }));
  admin.post('/custom-requests/:id/message', upload.single('photo'), h(async (req, res) => {
    const { body } = z.object({ body: z.string().trim().max(1000).optional() }).parse(req.body || {});
    if (!body && !req.file) throw new AppError(422, 'validation_failed', 'اكتب رسالة أو حط صورة.');
    await addMessage(row(req), 'team', body, req.file?.buffer);
    res.status(201).json({ item: full(row(req)) });
  }));
  admin.delete('/custom-requests/:id', h((req, res) => { deleteRequest(row(req).id); res.json({ deleted: true }); }));
}
