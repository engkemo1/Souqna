/** «مش لاقيها؟ نوفرهالك»: the customer's side (public, mounted at /api) and the team's side (mounted inside the admin router). */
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
import { notifyPlatformAlert, sendSourcingAsk, sourcingAskReady } from '../lib/whatsapp.js';
import { describeProduct } from '../lib/stylist.js';
import {
  ASKS, SRC_AUDIENCES, SRC_KINDS, SRC_STATUSES, addMessage, adminView, answerQuote, askCustomer, byId, byKey, byToken, completeDetails, createRequest, deleteRequest, fileOf, mainPhoto, markAsked, markSeen,
  patchRequest, requestView, sendQuote, storeAnswer, toJpeg,
} from '../lib/sourcing.js';

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 5 } });
const shots = upload.fields([{ name: 'photo', maxCount: 1 }, { name: 'photos', maxCount: 4 }]);
const filesOf = (req) => [...(req.files?.photo || []), ...(req.files?.photos || [])];
const clean = (v) => (v === undefined || v === '' ? undefined : v);
const text = (max) => z.string().trim().max(max).optional();
const num = (min, max) => z.preprocess(clean, z.coerce.number().int().min(min).max(max).optional());
const link = z.preprocess(clean, z.string().trim().url().max(400).refine((v) => /^https?:\/\//i.test(v), 'invalid').optional()); // shown as a link to the team and the shops
const limited = (bucket, max, windowMs, record = true) => checkRateLimit(bucket, { max, windowMs, record, code: 'rate_limited', message: 'Too many requests, try again later.' });
const adminLink = `${config.siteUrl}/admin/sourcing`;
const alertTeam = (t, opt = {}) => { try { notifyPlatformAlert(`${t}\n${adminLink}`, { url: '/admin/sourcing', ...opt }); } catch { /* alert is best-effort */ } };
const product = { details: text(800), link, brand: text(60), size: text(30), color: text(40), budget: num(0, 1e6), qty: num(1, 1000), kind: z.preprocess(clean, z.enum(SRC_KINDS).optional()), audience: z.preprocess(clean, z.enum(SRC_AUDIENCES).optional()) };

/** A private link that does not exist: counted, so nobody can guess one. */
function mine(req, find = byToken, key = req.params.token) {
  const bucket = `public:sourcing-miss:${req.ip}`;
  checkRateLimit(bucket, { max: 20, windowMs: 10 * 60e3, record: false, code: 'too_many_attempts', message: 'Too many attempts. Please wait a few minutes.' });
  const x = find(key);
  if (!x) { recordRateLimitHit(bucket); throw new AppError(404, 'not_found', 'Request not found.'); }
  return x;
}
const picture = (res, f) => { if (!f) throw new AppError(404, 'not_found', 'File not found.'); res.set({ 'Content-Type': f.type, 'Cache-Control': 'private, max-age=604800', 'X-Robots-Tag': 'noindex' }).send(f.data); };

r.post('/sourcing', shots, h(async (req, res) => {
  const bucket = `public:sourcing:${req.ip}`;
  limited(bucket, 6, 3600e3, false);
  const b = z.object({ title: z.string().trim().min(3).max(120), ...product, name: z.string().trim().min(2).max(60), phone: z.string().trim().min(8).max(20), governorate: text(40), city: text(60), address: text(200), source: text(20) }).parse(req.body);
  const phone = normPhone(b.phone);
  if (!/^01[0-9]{9}$/.test(phone)) throw new AppError(422, 'validation_failed', 'Enter a valid Egyptian mobile number.', { phone: 'phone_invalid' });
  const files = [];
  for (const f of filesOf(req)) files.push(await toJpeg(f.buffer));
  recordRateLimitHit(bucket);
  const orNull = (v) => v || null;
  const x = createRequest({
    number: `RQ-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomInt(1000, 9999)}`, title: b.title, details: orNull(b.details), link: orNull(b.link), brand: orNull(b.brand), size: orNull(b.size), color: orNull(b.color), kind: orNull(b.kind), audience: orNull(b.audience),
    qty: b.qty ?? null, budget: b.budget ?? null, name: b.name, phone, governorate: orNull(b.governorate), city: orNull(b.city), address: b.address || '', source: orNull(b.source), buyer_id: buyerFromReq(req)?.id ?? null,
  }, files);
  alertTeam(`📦 طلب «نوفرهالك» جديد ${x.number}\n${b.title}${files.length ? ' · معاه صور' : ''}${b.budget != null ? `\nالميزانية: ${b.budget} ج.م` : ''}\nالعميل: ${b.name} (${phone})\n${[b.city, b.governorate].filter(Boolean).join('، ')}`);
  res.status(201).json({ number: x.number, token: x.track_token });
}));

/** The product's photo for shops and image search: a key of its own, never the customer's token. */
r.get('/sourcing/photo/:key/:id', h((req, res) => picture(res, fileOf(mine(req, byKey, req.params.key), req.params.id, true))));
r.get('/sourcing/:token', h((req, res) => { res.set('Cache-Control', 'private, no-store').json({ request: requestView(mine(req)) }); }));
r.get('/sourcing/:token/photo', h((req, res) => picture(res, mainPhoto(mine(req))))); // links that were sent before
r.get('/sourcing/:token/file/:id', h((req, res) => picture(res, fileOf(mine(req), req.params.id))));

r.post('/sourcing/:token/details', shots, h(async (req, res) => {
  const x = mine(req);
  limited(`public:sourcing-edit:${x.id}`, 20, 3600e3);
  const b = z.object(product).parse(req.body || {});
  const files = []; for (const f of filesOf(req)) files.push(await toJpeg(f.buffer));
  if (completeDetails(x, b, files)) alertTeam(`✏️ ${x.name} كمّل تفاصيل الطلب ${x.number}\n${x.title}`);
  res.json({ request: requestView(byId(x.id)) });
}));
r.post('/sourcing/:token/message', upload.single('photo'), h(async (req, res) => {
  const x = mine(req);
  limited(`public:sourcing-msg:${x.id}`, 20, 3600e3);
  const { body } = z.object({ body: text(1000) }).parse(req.body || {});
  if (!body && !req.file) throw new AppError(422, 'validation_failed', 'Write a message or add a photo.', { body: 'required' });
  await addMessage(x, 'customer', body, req.file?.buffer);
  alertTeam(`💬 رسالة من ${x.name} على الطلب ${x.number}\n${(body || 'بعت صورة').slice(0, 160)}`, { wa: false });
  res.status(201).json({ request: requestView(byId(x.id)) });
}));
/** The customer answers the price we sent. `accept` (yes / no) is what the pages from before send. */
r.post('/sourcing/:token/respond', h((req, res) => {
  const x = mine(req);
  const b = z.object({ accept: z.boolean().optional(), answer: z.enum(['accept', 'changes', 'decline']).optional(), note: text(600), address: text(200), governorate: text(40) }).refine((v) => v.answer || v.accept !== undefined, 'required').parse(req.body);
  const answer = b.answer || (b.accept ? 'accept' : 'decline');
  // where to bring it is asked for when he says yes, not before he knows the price
  if (answer === 'accept' && !x.address && (b.address || '').length < 6) throw new AppError(422, 'validation_failed', 'Write the delivery address.', { address: 'required' });
  answerQuote(x, answer, b.note);
  if (answer === 'accept' && b.address) q.run('UPDATE sourcing_requests SET address=?, governorate=COALESCE(?, governorate) WHERE id=?', [b.address, b.governorate || null, x.id]);
  alertTeam(`${answer === 'accept' ? '✅' : answer === 'changes' ? '✏️' : '❌'} ${x.name} ${answer === 'accept' ? `وافق على ${x.quote_price ?? ''} ج.م` : answer === 'changes' ? 'طلب تعديل على العرض' : 'مش عاوز يكمّل'} · ${x.number}\n${x.title}${b.note ? `\n${b.note.slice(0, 160)}` : ''}`);
  res.json({ ok: true, request: requestView(byId(x.id)) });
}));
export default r;

/** The team's side, inside the admin router (its guard and the «requests» permission already apply). */
export function mountSourcingAdmin(admin) {
  const row = (req) => { const x = byId(req.params.id); if (!x) throw new AppError(404, 'not_found', 'Request not found.'); return x; };
  const item = (res, id) => res.json({ ok: true, item: adminView(byId(id)) });
  admin.get('/sourcing', h((req, res) => {
    const status = SRC_STATUSES.includes(String(req.query.status)) ? String(req.query.status) : null;
    const items = q.all(`SELECT * FROM sourcing_requests ${status ? 'WHERE status=?' : ''} ORDER BY unread DESC, (status IN ('new','approved')) DESC, created_at DESC LIMIT 200`, status ? [status] : []);
    const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM sourcing_requests GROUP BY status').map((x) => [x.status, x.c]));
    counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
    res.json({ items: items.map(adminView), counts, askReady: sourcingAskReady() });
  }));
  admin.post('/sourcing/:id/seen', h((req, res) => { markSeen(row(req).id); res.json({ ok: true }); }));
  admin.patch('/sourcing/:id', h((req, res) => {
    const n = (max) => z.coerce.number().int().min(0).max(max).nullable().optional();
    const s = (max) => z.string().trim().max(max).nullable().optional();
    const b = z.object({
      status: z.enum(SRC_STATUSES).optional(), quote_price: n(1e6), quote_days: n(365), cost_price: n(1e6), supplier: s(80), admin_note: z.string().max(600).optional(), team_note: s(1000),
      title: z.string().trim().min(2).max(120).optional(), details: s(800), brand: s(60), size: s(30), color: s(40), budget: n(1e6), qty: n(1000), kind: z.enum(SRC_KINDS).nullable().optional(), audience: z.enum(SRC_AUDIENCES).nullable().optional(),
      link: z.union([z.literal('').transform(() => null), z.null(), z.string().trim().url().max(400).refine((v) => /^https?:\/\//i.test(v), 'invalid')]).optional(),
    }).parse(req.body);
    const x = row(req); patchRequest(x, b); item(res, x.id);
  }));
  admin.post('/sourcing/:id/ask', h(async (req, res) => {
    const b = z.object({ fields: z.array(z.enum(Object.keys(ASKS))).max(9).default([]), note: text(600) }).parse(req.body || {});
    if (!b.fields.length && !b.note) throw new AppError(422, 'validation_failed', 'اختار اللي عاوز تعرفه أو اكتبه.');
    const x = row(req); await askCustomer(x, b.fields, b.note); item(res, x.id);
  }));
  admin.post('/sourcing/:id/message', upload.single('photo'), h(async (req, res) => {
    const { body } = z.object({ body: text(1000) }).parse(req.body || {});
    if (!body && !req.file) throw new AppError(422, 'validation_failed', 'اكتب رسالة أو حط صورة.');
    const x = row(req); await addMessage(x, 'team', body, req.file?.buffer); item(res, x.id);
  }));
  admin.post('/sourcing/:id/quote', h((req, res) => {
    const b = z.object({ price: z.coerce.number().int().min(1).max(1e6), days: num(0, 365), note: text(600), cost: num(0, 1e6), supplier: text(80) }).parse(req.body);
    const x = row(req); sendQuote(x, b); item(res, x.id);
  }));
  /** Reads the photo with the same assistant that describes the shops' products. Only a suggestion: nothing is saved. */
  admin.post('/sourcing/:id/identify', h(async (req, res) => {
    const x = row(req); const p = mainPhoto(x);
    if (!p) throw new AppError(422, 'no_photo', 'مفيش صورة في الطلب. اطلب من العميل صورة الأول.');
    limited('admin:sourcing-identify', 60, 3600e3);
    try { const d = await describeProduct(p.data, { hint: x.title }); res.json({ suggestion: { title: d.name_ar || '', details: d.description_ar || '', colors: d.colors || [] } }); }
    catch (e) { throw new AppError(e.code === 'ai_unavailable' ? 409 : 503, 'ai_unavailable', 'المساعد مش متاح دلوقتي. جرّب «دوّر بالصورة على جوجل».'); }
  }));
  /** يبعت الطلب (بالصورة، من غير الميزانية ولا بيانات العميل) للمحلات المختارة من واتساب المنصة، ويسجّل مين اتبعتله. */
  admin.post('/sourcing/:id/ask-stores', h(async (req, res) => {
    if (!sourcingAskReady()) throw new AppError(409, 'wa_not_configured', 'قالب واتساب لطلبات من برّه مش مضبوط. اضبط WA_SOURCING_TEMPLATE.');
    const { storeIds } = z.object({ storeIds: z.array(z.coerce.number().int().positive()).min(1).max(40) }).parse(req.body || {});
    const x = row(req); const share = adminView(x).sharePhotos[0];
    const imageUrl = share ? `${config.siteUrl}${share}` : `${config.siteUrl}/brand/twist-512.png`;
    const details = [x.details, x.brand && `الماركة: ${x.brand}`, x.size && `المقاس: ${x.size}`, x.color && `اللون: ${x.color}`, x.qty > 1 && `الكمية: ${x.qty}`, x.link && `لينك: ${x.link}`].filter(Boolean).join(' | ');
    const results = []; const reached = [];
    for (const id of [...new Set(storeIds)]) {
      const s = q.get("SELECT id, name_ar, name_en, phone, whatsapp FROM stores WHERE id=? AND status='active'", [id]);
      if (!s) { results.push({ id, ok: false, error: 'المحل مش موجود أو موقوف' }); continue; }
      const name = s.name_ar || s.name_en;
      try { await sendSourcingAsk({ phone: s.whatsapp || s.phone, storeName: name, title: x.title, details, imageUrl }); reached.push({ id, name }); results.push({ id, name, ok: true }); }
      catch (e) { results.push({ id, name, ok: false, error: String(e.message || e).slice(0, 200) }); }
    }
    res.json({ results, asked: markAsked(x, reached, 'auto') });
  }));
  /** The team opened WhatsApp by hand: remember who was asked, so nobody is asked twice and answers have a place. */
  admin.post('/sourcing/:id/stores', h((req, res) => {
    const { storeIds } = z.object({ storeIds: z.array(z.coerce.number().int().positive()).min(1).max(40) }).parse(req.body || {});
    const x = row(req);
    markAsked(x, storeIds.map((id) => q.get('SELECT id, name_ar, name_en FROM stores WHERE id=?', [id])).filter(Boolean).map((s) => ({ id: s.id, name: s.name_ar || s.name_en })), 'manual'); item(res, x.id);
  }));
  admin.put('/sourcing/:id/stores/:store', h((req, res) => {
    const b = z.object({ answer: z.enum(['yes', 'no']).nullable(), price: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().int().min(0).max(1e6).nullable().optional()), note: text(300) }).parse(req.body);
    const x = row(req); storeAnswer(x, Number(req.params.store), b); item(res, x.id);
  }));
  admin.delete('/sourcing/:id', h((req, res) => { deleteRequest(row(req).id); res.json({ deleted: true }); }));
}
