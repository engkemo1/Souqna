import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ORDER_FLOW, buildTheme, THEME_FIELDS, encodeDepartments, decodeDepartments, suggestThemes } from '@souqna/shared';
import { extractSwatches } from '../lib/logo-palette.js';
import { q, tx, insert, update, json } from '../db/index.js';
import { config } from '../config.js';
import { assertDepartments, inferDepartment, ensureDeptCategories, deptSubtree, deptAncestors, listDepartments, deptAttrDefs } from '../lib/departments.js';
import { sanitizeAttrValues } from '@souqna/shared';
import { productTypeTree, deriveDepartment, audienceOrNull, AUDIENCE_KEYS } from '../lib/product-types.js';
import { inferGender, inferKey } from '../lib/moda/products.js';
import { notifyPlatformDelivery, notifyPlatformService } from '../lib/whatsapp.js';
import { notifyPlatformAlert } from '../lib/whatsapp.js';
import { ownerView as waProductsView } from '../lib/wa-quota.js';
import { h, notFound, badRequest, AppError } from '../lib/errors.js';
import { cashierAccess } from '../lib/cashier-access.js';
import { requireOwner } from '../lib/auth.js';
import { approvedOnly } from '../lib/store-gate.js';
import applicationRouter from './owner-application.js';
import { shopGuard, recordReason, cancelReasonKeys, CANCEL_REASONS } from '../lib/order-guard.js';
import { assertNoOpenSwap, assertLinesNotSwapping, closeSwapsOnCancel, openSwaps, swapBlocked, reportMissing, withdrawMissing } from '../lib/order-swap.js';
import { staffAllowed, listStaff, addStaff, updateStaff, removeStaff, PERMS } from '../lib/store-staff.js';
import { checkRateLimit } from '../lib/rate-limit.js';
import { addStory, ownStories, removeStory, activeCount, storiesAllowed, STORY_MAX_ACTIVE, STORY_TTL_HOURS } from '../lib/stories.js';
import { saveStoryVideo, deleteStoryVideo, looksLikeVideo, VIDEO_MAX_SECONDS, VIDEO_MAX_BYTES } from '../lib/story-video.js';
import promotionsRouter from './owner-promotions.js';
import deskRouter from './owner-desk.js';
import { mountOwnerQuestions } from './social.js';
import { ownerQuickAdd } from './quick-add.js';
import { pickableSections, sectionTakesProducts } from '../lib/quick-add.js';
import { looksOf } from '../lib/product-colors.js';
import { isLate, lateSql, noteOf, notesFor, segmentCounts, segmentSql, slowSql } from '../lib/owner-desk.js';
import { orderPromotions } from '../lib/promotions/orders.js';
import { computeReturn } from '../lib/promotions/returns.js';
import { refreshAfterReturn } from '../lib/commission.js';
import { ageSizeFromText } from '../lib/age-size.js';
import { vapidPublicKey, sendTest } from '../lib/push.js';
import { notifyAdminFcm } from '../lib/fcm.js';
import { clampInt, nowIso, slugify } from '../lib/util.js';
import { normPhone } from '../lib/phone.js';
import { notifyBuyer, notifyOrderStatus, notifyPriceDrop, notifyBackInStock, notifyFollowers } from '../lib/buyers.js';
import { reserveRecord } from '../lib/reserve.js';
import { hoursSchema, legacyFromSchedule } from '../lib/hours.js';
import { recomputeRatings } from '../lib/reviews.js';
import { weeklyReport } from '../lib/report.js';
import { unmetDemand, demandTotals, demandForOwnersEnabled } from '../lib/visual-demand.js';
import { cairoNow } from '../lib/sameDay.js';
import { triggerReindex } from '../lib/visual.js';
import { describeProduct, invalidateModaCatalogue, providerReady, stylistSettings } from '../lib/stylist.js';
import { loadKnowledge } from '../lib/moda/knowledge.js';
import { normalizeDesignPatch, BADGE_TONES } from '@souqna/shared/layout';
import { designSuggestion } from '../lib/store-designer.js';
import { analyzeFitSoon } from '../lib/fit-ai.js';
import { processImage, serializeMedia, getMedia, mediaMap, deleteMedia, readMediaFile, previewStyles, matchProductPhotos } from '../lib/media.js';
import {
  serializeStore, serializeProductDetail, serializeCategory, serializeBanner, serializeOffer, bi, stockStatus,
} from '../lib/serialize.js';
import { ISSUE_TYPES } from '../lib/product-moderation.js';

const ISSUE_LABEL_MAP = new Map(ISSUE_TYPES.map((i) => [i.code, i.label]));
function serializeOwnerModeration(p) {
  const rawFlags = json(p.admin_flags_json, []);
  return {
    adminReviewStatus: p.admin_review_status || null,
    adminReviewNote: p.admin_review_note || '',
    adminFlags: Array.isArray(rawFlags) ? rawFlags.map((c) => ISSUE_LABEL_MAP.get(c) || c) : [],
  };
}

const r = Router();
// Store-owner JWT, or — when mounted under /api/admin/stores/:slug/as — the platform admin acting on that store (key-checked upstream).
r.use((req, res, next) => (req.adminStore ? next() : requireOwner(req, res, next)));
// A shop the team has not approved yet can look around and fix its request, but cannot add or change anything.
r.use(approvedOnly);
r.use(applicationRouter);

// A staff member (orders / catalog / manager) only reaches what their role allows.
r.use((req, res, next) => (req.staffPerm && !staffAllowed(req.staffPerm, req.method, req.path) ? next(new AppError(403, 'staff_forbidden', 'This account is not allowed to do that. Ask the store owner.')) : next()));
r.use('/promotions', promotionsRouter);
r.use(deskRouter);
mountOwnerQuestions(r); // «اسأل عن القطعة»
r.use(ownerQuickAdd); // «الإضافة السريعة»: off unless the admin opens it for the shop
r.get('/product-types', h((_req, res) => res.json(productTypeTree())));
r.get('/moda-types', h((_req, res) => {
  const K = loadKnowledge();
  res.json({ items: [...K.items.entries()].filter(([, item]) => !item.virtual).map(([key, item]) => ({ key, label: item.ar, family: item.family })) });
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 12 } });
const LOCAL_DAY = "date(created_at, '+3 hours')"; // Cairo
const NOT_CANCELLED = "status <> 'cancelled'";

const dayStr = (d) => d.toISOString().slice(0, 10);
const cairoToday = () => new Date(Date.now() + 3 * 3600e3);
function rangeDays(n) {
  const end = cairoToday();
  const days = [];
  for (let i = n - 1; i >= 0; i--) days.push(dayStr(new Date(end.getTime() - i * 864e5)));
  return days;
}
const pct = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : cur ? 100 : 0);

/* ---------------------------------------------------------- store */

r.get('/notifications', h((req, res) => {
  const since = typeof req.query.since === 'string' ? req.query.since : '1970-01-01T00:00:00.000Z';
  const hideOrders = req.staffPerm === 'catalog'; // no customer data for catalog staff
  const newOrders = hideOrders ? [] : q.all(
    "SELECT number, customer_name, phone, city, total, created_at FROM orders WHERE store_id=? AND created_at > ? ORDER BY created_at DESC LIMIT 5",
    [req.store.id, since],
  );
  const pending = hideOrders ? 0 : q.val("SELECT COUNT(*) FROM orders WHERE store_id=? AND status='pending'", [req.store.id]);
  const adminFlagged = q.val("SELECT COUNT(*) FROM products WHERE store_id=? AND status<>'archived' AND (admin_review_status='flagged' OR (admin_review_note IS NOT NULL AND admin_review_note<>''))", [req.store.id]) || 0;
  res.json({ pending, adminFlagged, newOrders, now: nowIso() });
}));

/* ---- store staff: the owner adds people with a limited role ---- */
const staffBody = z.object({ name: z.string().trim().min(2).max(60), email: z.string().trim().toLowerCase().email(), password: z.string().min(8).max(100), perm: z.enum(PERMS) });
r.get('/staff', h((req, res) => {
  if (req.staffPerm) throw new AppError(403, 'staff_forbidden', 'Only the store owner manages staff.');
  res.json({ items: listStaff(req.store.id), perms: PERMS });
}));
r.post('/staff', h(async (req, res) => {
  if (req.staffPerm) throw new AppError(403, 'staff_forbidden', 'Only the store owner manages staff.');
  const d = staffBody.parse(req.body);
  if (q.get('SELECT 1 AS x FROM users WHERE lower(email)=?', [d.email])) throw new AppError(409, 'email_taken', 'This email is already used.');
  if (q.val('SELECT COUNT(*) FROM store_staff WHERE store_id=? AND active=1', [req.store.id]) >= 10) throw new AppError(422, 'staff_limit', 'Up to 10 staff accounts.');
  const id = await addStaff(req.store.id, d);
  res.status(201).json({ id });
}));
r.put('/staff/:id', h(async (req, res) => {
  if (req.staffPerm) throw new AppError(403, 'staff_forbidden', 'Only the store owner manages staff.');
  const d = z.object({ perm: z.enum(PERMS).optional(), active: z.boolean().optional(), password: z.string().min(8).max(100).optional() }).parse(req.body);
  if (d.active && q.val('SELECT COUNT(*) FROM store_staff WHERE store_id=? AND active=1 AND id<>?', [req.store.id, Number(req.params.id)]) >= 10) throw new AppError(422, 'staff_limit', 'Up to 10 staff accounts.');
  if (!(await updateStaff(req.store.id, Number(req.params.id), d))) throw new AppError(404, 'not_found', 'Staff member not found.');
  res.json({ ok: true });
}));
r.delete('/staff/:id', h(async (req, res) => {
  if (req.staffPerm) throw new AppError(403, 'staff_forbidden', 'Only the store owner manages staff.');
  if (!(await removeStaff(req.store.id, Number(req.params.id)))) throw new AppError(404, 'not_found', 'Staff member not found.');
  res.json({ ok: true });
}));
r.get('/wa-products', h((req, res) => res.json(waProductsView(req.store))));
r.get('/store', h((req, res) => {
  const t = buildTheme(json(req.store.theme_json, {}));
  res.json({ store: serializeStore(req.store), user: req.user, themeReport: t.report, themeChecks: t.checks, features: (() => { const a = cashierAccess(req.store.id); const own = q.val('SELECT cashier_id FROM store_cashier_links WHERE store_id=?', [req.store.id]) === 'twist'; return { cashier: a.allowed, cashierState: a.state, cashierEndsAt: a.endsAt, pos: a.allowed && own, stories: storiesAllowed(req.store.id) }; })() });
}));

/* ---------------------------------------------------------- same-day delivery: switched on for today, expires by itself */
r.put('/store/same-day', h((req, res) => {
  const b = z.object({ on: z.boolean(), until: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time_invalid').optional() }).parse(req.body);
  const now = cairoNow();
  const until = b.until || req.store.same_day_until || '18:00';
  if (b.on && until <= now.hm) throw new AppError(422, 'validation_failed', 'The cut-off time has already passed today.', { until: 'time_passed' });
  update('stores', req.store.id, { same_day_date: b.on ? now.date : null, same_day_until: until });
  if (b.on && req.store.same_day_date !== now.date) notifyFollowers(req.store.id, { kind: 'sameday', title: `${req.store.name_ar} بيجهّز طلبات النهاردة ⚡`, body: `اطلب قبل ${until} وطلبك هيتجهّز النهاردة` });
  res.json({ store: serializeStore(q.get('SELECT * FROM stores WHERE id=?', [req.store.id])) });
}));

/* ---------------------------------------------------------- reviews */
r.get('/reviews', h((req, res) => {
  const rows = q.all(`SELECT rv.*, p.name_ar AS pname_ar, p.name_en AS pname_en, p.slug AS pslug FROM reviews rv JOIN products p ON p.id=rv.product_id WHERE rv.store_id=? ORDER BY rv.id DESC LIMIT 100`, [req.store.id]);
  const media = mediaMap(rows.flatMap((x) => JSON.parse(x.media_ids || '[]')));
  res.json({ items: rows.map((x) => ({ id: x.id, name: x.name, rating: x.rating, comment: x.comment || '', status: x.status, createdAt: x.created_at, helpful: x.helpful || 0, fit: x.fit || null, reply: x.reply || null, replyAt: x.reply_at || null, product: { slug: x.pslug, name: bi(x, 'pname') }, photos: JSON.parse(x.media_ids || '[]').map((id) => media.get(id)).filter(Boolean) })) });
}));

r.patch('/reviews/:id', h((req, res) => {
  const b = z.object({ status: z.enum(['published', 'hidden']).optional(), reply: z.string().trim().max(500).optional() }).refine((v) => v.status || v.reply !== undefined).parse(req.body);
  const rv = q.get('SELECT * FROM reviews WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!rv) throw notFound('Review');
  if (b.reply !== undefined) { // the shop's public answer under the review (empty text removes it)
    q.run('UPDATE reviews SET reply=?, reply_at=? WHERE id=?', [b.reply || null, b.reply ? new Date().toISOString() : null, rv.id]);
    if (!b.status) return res.json({ ok: true });
  }
  tx(() => { q.run('UPDATE reviews SET status=? WHERE id=?', [b.status, rv.id]); recomputeRatings(rv.product_id, rv.store_id); });
  res.json({ ok: true });
}));

/** Social account: accepts @name, name, or a pasted profile link (any length) and stores just the handle. */
const socialHandle = z.string().trim().max(400).transform((v) => {
  let x = v;
  try {
    if (/^https?:\/\//i.test(x) || /^(www\.)?(instagram|tiktok|facebook|fb)\.com/i.test(x)) {
      const u = new URL(/^https?:/i.test(x) ? x : `https://${x}`);
      const seg = u.pathname.split('/').filter(Boolean)[0] || '';
      x = seg === 'profile.php' ? (u.searchParams.get('id') || '') : seg;
    }
  } catch { /* keep as typed */ }
  return x.replace(/^@/, '').replace(/[?#].*$/, '').trim();
}).pipe(z.string().max(60));

const storeSchema = z.object({
  name_ar: z.string().trim().min(2).max(60), name_en: z.string().trim().min(2).max(60),
  tagline_ar: z.string().trim().max(120).optional(), tagline_en: z.string().trim().max(120).optional(),
  description_ar: z.string().trim().max(600).optional(), description_en: z.string().trim().max(600).optional(),
  address_ar: z.string().trim().max(160).optional(), address_en: z.string().trim().max(160).optional(),
  departments: z.array(z.string().max(31)).min(1, 'departments_required').max(40).optional(),
  phone: z.string().trim().max(20).optional(), whatsapp: z.string().trim().max(20).optional(),
  // extra numbers of the SAME store (call + WhatsApp buttons) and extra branches (name + address + map link, no numbers)
  contacts: z.array(z.object({ label: z.string().trim().max(40).optional(), phone: z.string().trim().max(20) })).max(6).optional(),
  branches: z.array(z.object({ name: z.string().trim().max(60), address: z.string().trim().max(160).optional(), phone: z.string().trim().max(20).optional(), map_url: z.string().trim().max(500).refine((u) => !u || /^https:\/\//i.test(u), 'map_url_invalid').optional() })).max(12).optional(),
  hero_mode: z.enum(['auto', 'cover', 'slider']).optional(),
  photo_style: z.enum(['white', 'cream', 'original']).optional(),
  logo_initials: z.string().trim().max(2).optional(),
  logo_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  lat: z.coerce.number().min(-90).max(90).nullable().optional(), lng: z.coerce.number().min(-180).max(180).nullable().optional(),
  return_days: z.coerce.number().int().min(0).max(60).optional(),
  reserve_hours: z.coerce.number().int().min(0).max(72).optional(),
  delivery_days: z.coerce.number().int().min(1).max(14).optional(),
  opens_at: z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time_invalid')]).optional().nullable(),
  closes_at: z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time_invalid')]).optional().nullable(),
  day_off: z.union([z.literal(''), z.coerce.number().int().min(0).max(6)]).optional().nullable(),
  hours: hoursSchema.nullable().optional(), // weekly schedule + holidays (null clears it)
  map_url: z.union([z.literal(''), z.string().trim().url().max(400).refine((u) => /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(u), 'map_url_invalid')]).optional().nullable(),
  instagram: socialHandle.optional(), facebook: socialHandle.optional(), tiktok: socialHandle.optional(),
  shipping_fee: z.coerce.number().int().min(0).max(1000).optional(),
  free_shipping_over: z.coerce.number().int().min(0).max(100000).optional(),
  offer_badge_ar: z.string().trim().max(30).optional().nullable(), offer_badge_en: z.string().trim().max(30).optional().nullable(),
});

r.put('/store', h((req, res) => {
  const body = storeSchema.parse(req.body);
  for (const k of ['opens_at', 'closes_at', 'day_off', 'map_url']) if (body[k] === '') body[k] = null;
  if (body.contacts !== undefined) {
    const rows = body.contacts.filter((c) => c.phone.replace(/\D/g, '').length >= 6).map((c) => ({ label: c.label || '', phone: c.phone }));
    body.contacts_json = rows.length ? JSON.stringify(rows) : null;
    delete body.contacts;
  }
  if (body.branches !== undefined) {
    const rows = body.branches.filter((b) => b.name && (b.address || b.map_url || (b.phone || '').replace(/\D/g, '').length >= 6)).map((b) => ({ name: b.name, address: b.address || '', phone: (b.phone || '').replace(/\D/g, '').length >= 6 ? b.phone : '', map_url: /^https?:\/\//i.test(b.map_url || '') ? b.map_url : '' }));
    body.branches_json = rows.length ? JSON.stringify(rows) : null;
    delete body.branches;
  }
  if (body.hours !== undefined) { // the schedule is the source of truth; keep the legacy columns in step
    const hv = body.hours; delete body.hours;
    body.hours_json = hv ? JSON.stringify(hv) : null;
    Object.assign(body, hv ? legacyFromSchedule(hv) : { opens_at: null, closes_at: null, day_off: null });
  }
  if (body.delivery_days > 7 && !req.adminStore) throw new AppError(422, 'validation_failed', 'A store can promise up to 7 days. Longer needs the admin.', { delivery_days: 'too_long' });
  if (!req.adminStore) delete body.departments; // أقسام المتجر الرئيسية بيحددها الأدمن بس، مش صاحب المحل
  if (body.departments) { assertDepartments(body.departments); const d = body.departments; body.departments = encodeDepartments(d); body.category = d.length === 1 ? d[0] : 'mixed'; }
  if (!req.adminStore) { // the owner's «نسيت الباسورد» code goes to this number: staff cannot change it, and a new one waits a few days (lib/owner-reset.js)
    const moved = ['phone', 'whatsapp'].some((k) => body[k] !== undefined && normPhone(body[k]) !== normPhone(req.store[k]));
    if (moved && req.staffPerm) throw new AppError(403, 'staff_phone', 'رقم المحل بيغيّره صاحب المحل بس.');
    if (moved && !req.adminVisit) body.phone_changed_at = new Date().toISOString();
  }
  update('stores', req.store.id, body);
  if (body.departments) ensureDeptCategories(req.store.id, decodeDepartments(body.departments));
  const s = q.get('SELECT * FROM stores WHERE id=?', [req.store.id]);
  res.json({ store: serializeStore(s) });
}));

/** Product-photo look (white | cream | original), changeable right from the photo uploader. Applies to photos uploaded from now on. */
r.get('/photo-style', h((req, res) => {
  const v = q.val('SELECT photo_style FROM stores WHERE id=?', [req.store.id]);
  res.json({ style: ['white', 'cream', 'original'].includes(v) ? v : 'white' });
}));
r.put('/photo-style', h((req, res) => {
  const { style } = z.object({ style: z.enum(['white', 'cream', 'original']) }).parse(req.body);
  q.run('UPDATE stores SET photo_style=? WHERE id=?', [style, req.store.id]);
  res.json({ style });
}));

r.put('/store/theme', h((req, res) => {
  const body = z.object(Object.fromEntries(THEME_FIELDS.map((f) => [f, z.string().regex(/^#?[0-9a-fA-F]{3,6}$/, 'invalid_hex')]))).partial().parse(req.body);
  const t = buildTheme(body);
  if (!t.valid) throw badRequest('invalid_theme', 'Some colours are not valid.', t.report);
  q.run('UPDATE stores SET theme_json=? WHERE id=?', [JSON.stringify(t.input), req.store.id]);
  res.json({ theme: { input: t.input, cssVars: t.cssVars, dark: t.dark }, report: t.report, checks: t.checks });
}));

r.post('/store/theme/preview', h((req, res) => {
  const t = buildTheme(req.body || {});
  res.json({ theme: { input: t.input, cssVars: t.cssVars, dark: t.dark }, report: t.report, checks: t.checks });
}));

r.put('/store/customization', h((req, res) => {
  const schema = z.object({
    announcement: z.object({
      enabled: z.boolean().default(false),
      text_ar: z.string().trim().max(160).default(''),
      text_en: z.string().trim().max(160).default(''),
      link: z.string().trim().max(200).default(''),
    }).optional(),
    freeShippingBar: z.object({
      enabled: z.boolean().default(true),
    }).optional(),
    trustBadges: z.object({
      enabled: z.boolean().default(true),
      items: z.array(z.object({
        icon: z.string().trim().max(30).default('truck'),
        title_ar: z.string().trim().max(60).default(''),
        title_en: z.string().trim().max(60).default(''),
        desc_ar: z.string().trim().max(100).default(''),
        desc_en: z.string().trim().max(100).default(''),
      })).max(4).optional(),
    }).optional(),
    story: z.object({
      enabled: z.boolean().default(false),
      title_ar: z.string().trim().max(80).default(''),
      title_en: z.string().trim().max(80).default(''),
      text_ar: z.string().trim().max(800).default(''),
      text_en: z.string().trim().max(800).default(''),
      image: z.string().trim().max(400).default(''),
      instagram: z.string().trim().max(80).default(''),
      tiktok: z.string().trim().max(80).default(''),
      facebook: z.string().trim().max(80).default(''),
    }).optional(),
    sectionsOrder: z.array(z.string().max(40)).max(16).optional(),
    hiddenSections: z.array(z.string().max(40)).max(16).optional(),
  }).passthrough();

  const body = schema.parse(req.body);
  const current = json(req.store.customization_json, {});
  const merged = { ...current, ...body };
  q.run('UPDATE stores SET customization_json=? WHERE id=?', [JSON.stringify(merged), req.store.id]);
  const s = q.get('SELECT * FROM stores WHERE id=?', [req.store.id]);
  res.json({ store: serializeStore(s), customization: merged });
}));

/* ---- مصمّم المتجر: قالب + موسم + عدّاد عروض + واتساب ذكي (كله اختياري وبيتخزّن جنب إعدادات التخصيص) ---- */
r.put('/store/design', h((req, res) => {
  const patch = normalizeDesignPatch(req.body || {});
  const current = json(req.store.customization_json, {});
  const merged = { ...current };
  if (patch.design) merged.design = { ...(current.design || {}), ...patch.design };
  if (patch.flash) merged.flash = patch.flash;
  if (patch.whatsapp) merged.whatsapp = patch.whatsapp;
  q.run('UPDATE stores SET customization_json=? WHERE id=?', [JSON.stringify(merged), req.store.id]);
  const s = q.get('SELECT * FROM stores WHERE id=?', [req.store.id]);
  res.json({ store: serializeStore(s), customization: merged });
}));

// اقتراح تصميم بالذكاء الاصطناعي (Gemini/Claude لو متظبط، وإلا قواعد بسيطة). بيقترح بس — صاحب المحل هو اللي بيطبّق.
r.post('/store/design/ai', h(async (req, res) => {
  const b = z.object({ kind: z.string().trim().max(40).optional().default(''), vibe: z.string().trim().max(40).optional().default(''), note: z.string().trim().max(300).optional().default('') }).parse(req.body || {});
  res.json(await designSuggestion({ store: serializeStore(req.store, { withTheme: false }), ...b }));
}));

r.post('/store/story/image', upload.single('file'), h(async (req, res) => {
  if (!req.file) throw badRequest('no_file', 'Please choose an image.');
  const m = await processImage(req.file.buffer, { storeId: req.store.id, kind: 'banner' });
  q.run('UPDATE media SET attached=1 WHERE id=?', [m.id]);
  const sm = serializeMedia(m);
  const url = sm.urls.lg || sm.urls.md || sm.urls.original;
  res.json({ image: url, media: sm });
}));

// Auto-designed luxury cover: dark gradient in the store's colour + its best product photos in gold-framed cards.
r.post('/store/cover/auto', h(async (req, res) => {
  const sharp = (await import('sharp')).default;
  const fs = await import('node:fs');
  const path = await import('node:path');
  const theme = json(req.store.theme_json, {});
  const base = /^#?[0-9a-fA-F]{6}$/.test(theme.primary || '') ? `#${String(theme.primary).replace('#', '')}` : '#1B1B1B';
  const W = 1600, H = 1000;
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${base}"/><stop offset=".55" stop-color="#121214"/><stop offset="1" stop-color="#0B0B0C"/></linearGradient>
      <radialGradient id="glow" cx=".78" cy=".2" r=".6"><stop offset="0" stop-color="#C9A24D" stop-opacity=".35"/><stop offset="1" stop-color="#C9A24D" stop-opacity="0"/></radialGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3DFA2"/><stop offset=".5" stop-color="#C9A24D"/><stop offset="1" stop-color="#8E6A24"/></linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
    <rect x="28" y="28" width="${W - 56}" height="${H - 56}" rx="28" fill="none" stroke="url(#gold)" stroke-width="2" opacity=".55"/>
  </svg>`);
  const ids = q.all(`SELECT pm.media_id AS id FROM product_media pm JOIN products p ON p.id=pm.product_id
    WHERE p.store_id=? AND p.status='active' AND pm.is_primary=1 ORDER BY p.featured DESC, p.sold_count DESC LIMIT 3`, [req.store.id]).map((r) => r.id);
  const cardW = 380, cardH = 560, gap = 36, top = Math.round((H - cardH) / 2);
  const mask = Buffer.from(`<svg width="${cardW}" height="${cardH}"><rect width="${cardW}" height="${cardH}" rx="26" fill="#fff"/></svg>`);
  const frame = Buffer.from(`<svg width="${cardW}" height="${cardH}"><defs><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3DFA2"/><stop offset="1" stop-color="#8E6A24"/></linearGradient></defs><rect x="1.5" y="1.5" width="${cardW - 3}" height="${cardH - 3}" rx="25" fill="none" stroke="url(#gold)" stroke-width="3"/></svg>`);
  const layers = [];
  let i = 0;
  for (const id of ids) {
    const m = getMedia(id);
    if (!m) continue;
    let src = null;
    for (const f of ['lg.jpg', 'lg.webp', 'md.jpg', 'md.webp', 'original.jpg']) { try { src = await readMediaFile(m, f); break; } catch { /* try next size */ } }
    if (!src) continue;
    const card = await sharp(src).resize(cardW, cardH, { fit: 'cover', position: 'attention' }).composite([{ input: mask, blend: 'dest-in' }, { input: frame }]).png().toBuffer();
    const left = W - 96 - (i + 1) * cardW - i * gap;
    layers.push({ input: card, left, top: top + (i === 1 ? -28 : 28) });
    i++;
  }
  const buffer = await sharp(bg).composite(layers).jpeg({ quality: 92 }).toBuffer();
  const m = await processImage(buffer, { storeId: req.store.id, kind: 'cover' });
  const old = getMedia(req.store.cover_media_id);
  q.run('UPDATE stores SET cover_media_id=? WHERE id=?', [m.id, req.store.id]);
  q.run('UPDATE media SET attached=1 WHERE id=?', [m.id]);
  if (old) await deleteMedia(old);
  res.json({ media: serializeMedia(m) });
}));


/* ---------------------------------------------------------- store colours from the logo
 * The logo's colours are turned into two ready themes (light / dark) that already pass WCAG AA (shared/palette.js).
 * A NEW logo never recolours the store behind the owner's back: it raises a suggestion ("pending") that the owner applies or dismisses.
 * Exceptions: a brand-new store with no theme yet gets its first palette automatically, and an owner who switched on "follow my logo" gets updates automatically.
 */
const brandOf = (store) => json(store.customization_json, {}).brand || {};
const saveBrand = (store, brand) => {
  const cz = json(store.customization_json, {});
  q.run('UPDATE stores SET customization_json=? WHERE id=?', [JSON.stringify({ ...cz, brand }), store.id]);
};
function applyVariant(store, sug, variantId) {
  const v = sug.variants.find((x) => x.id === variantId) || sug.variants.find((x) => x.id === sug.recommended) || sug.variants[0];
  const t = buildTheme(v.input);
  q.run('UPDATE stores SET theme_json=? WHERE id=?', [JSON.stringify(t.input), store.id]);
  return { id: v.id, t };
}
const publicBrand = (store, brand, sug) => ({
  hasLogo: Boolean(store.logo_media_id),
  status: sug ? (brand.status || 'idle') : 'none', // none | idle | pending | applied | dismissed
  autoSync: Boolean(brand.autoSync),
  variant: brand.variant || null,
  recommended: sug?.recommended || null,
  monochrome: Boolean(sug?.monochrome),
  swatches: sug?.swatches || [],
  variants: (sug?.variants || []).map((v) => ({ id: v.id, input: v.input, cssVars: v.cssVars, dark: v.dark, checks: v.checks, ok: v.ok, fixed: v.report.length })),
});

async function onLogoUploaded(store, media, buffer) {
  let swatches = [];
  try { swatches = await extractSwatches(buffer); } catch { return null; }
  if (!swatches.length) return null;
  const sug = suggestThemes(swatches);
  const prev = brandOf(store);
  const themeEmpty = Object.keys(json(store.theme_json, {})).length === 0;
  const brand = { logoId: media.id, swatches: sug.swatches, autoSync: Boolean(prev.autoSync), variant: prev.variant || null, status: 'pending', updatedAt: nowIso() };
  if (themeEmpty || brand.autoSync) {
    const done = applyVariant(store, sug, brand.variant || sug.recommended);
    brand.variant = done.id; brand.status = 'applied'; brand.appliedAt = nowIso();
  }
  saveBrand(store, brand);
  return publicBrand(store, brand, sug);
}

r.get('/store/brand-palette', h(async (req, res) => {
  const store = req.store;
  const brand = brandOf(store);
  if (!store.logo_media_id) return res.json({ brand: publicBrand(store, {}, null) });
  let { swatches, status } = brand;
  if (!swatches?.length || brand.logoId !== store.logo_media_id) {
    // a logo that was uploaded before this feature existed: compute once, quietly ("idle" = suggestion available, no prompt)
    const m = getMedia(store.logo_media_id);
    swatches = [];
    try { swatches = await extractSwatches(await readMediaFile(m, 'original.jpg')); } catch { /* unreadable logo */ }
    if (!swatches.length) return res.json({ brand: publicBrand(store, {}, null) });
    status = 'idle';
    saveBrand(store, { ...brand, logoId: m.id, swatches, status });
  }
  res.json({ brand: publicBrand(store, { ...brand, status }, suggestThemes(swatches)) });
}));

r.post('/store/brand-palette/apply', h((req, res) => {
  const { variant } = z.object({ variant: z.enum(['light', 'dark']) }).parse(req.body || {});
  const brand = brandOf(req.store);
  if (!brand.swatches?.length) throw badRequest('no_palette', 'Upload a logo first.');
  const sug = suggestThemes(brand.swatches);
  const done = applyVariant(req.store, sug, variant);
  const next = { ...brand, status: 'applied', variant: done.id, appliedAt: nowIso() };
  saveBrand(req.store, next);
  res.json({ theme: { input: done.t.input, cssVars: done.t.cssVars, dark: done.t.dark }, report: done.t.report, checks: done.t.checks, brand: publicBrand(req.store, next, sug) });
}));

r.post('/store/brand-palette/dismiss', h((req, res) => {
  const brand = brandOf(req.store);
  if (!brand.swatches?.length) throw badRequest('no_palette', 'Upload a logo first.');
  const next = { ...brand, status: 'dismissed' };
  saveBrand(req.store, next);
  res.json({ brand: publicBrand(req.store, next, suggestThemes(brand.swatches)) });
}));

r.put('/store/brand-palette/auto', h((req, res) => {
  const { enabled, variant } = z.object({ enabled: z.boolean(), variant: z.enum(['light', 'dark']).optional() }).parse(req.body || {});
  const brand = brandOf(req.store);
  if (!brand.swatches?.length) throw badRequest('no_palette', 'Upload a logo first.');
  const sug = suggestThemes(brand.swatches);
  let next = { ...brand, autoSync: enabled };
  let theme = null;
  if (enabled) { // turning it on means "follow my logo": bring the store in line right now
    const done = applyVariant(req.store, sug, variant || brand.variant || sug.recommended);
    next = { ...next, status: 'applied', variant: done.id, appliedAt: nowIso() };
    theme = { input: done.t.input, cssVars: done.t.cssVars, dark: done.t.dark };
  }
  saveBrand(req.store, next);
  res.json({ theme, brand: publicBrand(req.store, next, sug) });
}));

r.post('/store/:slot(logo|cover)', upload.single('file'), h(async (req, res) => {
  if (!req.file) throw badRequest('no_file', 'Please choose an image.');
  const kind = req.params.slot;
  const m = await processImage(req.file.buffer, { storeId: req.store.id, kind });
  const col = kind === 'logo' ? 'logo_media_id' : 'cover_media_id';
  const old = getMedia(req.store[col]);
  q.run(`UPDATE stores SET ${col}=? WHERE id=?`, [m.id, req.store.id]);
  q.run('UPDATE media SET attached=1 WHERE id=?', [m.id]);
  if (old) await deleteMedia(old);
  const brand = kind === 'logo' ? await onLogoUploaded(req.store, m, req.file.buffer) : null;
  res.json({ media: serializeMedia(m), brand });
}));

r.delete('/store/:slot(logo|cover)', h(async (req, res) => {
  const col = req.params.slot === 'logo' ? 'logo_media_id' : 'cover_media_id';
  const old = getMedia(req.store[col]);
  q.run(`UPDATE stores SET ${col}=NULL WHERE id=?`, [req.store.id]);
  if (old) await deleteMedia(old);
  res.status(204).end();
}));

/* ---------------------------------------------------------- overview & analytics */

function periodStats(storeId, days) {
  const from = days[0], to = days[days.length - 1];
  const o = q.get(`SELECT COUNT(*) AS orders, COALESCE(SUM(CASE WHEN delivery_group IS NULL THEN total ELSE subtotal-discount END),0) AS sales FROM orders WHERE store_id=? AND ${NOT_CANCELLED} AND ${LOCAL_DAY} BETWEEN ? AND ?`, [storeId, from, to]);
  const customers = q.val(`SELECT COUNT(*) FROM customers WHERE store_id=? AND ${LOCAL_DAY} BETWEEN ? AND ?`, [storeId, from, to]);
  const visits = q.val('SELECT COALESCE(SUM(visits),0) FROM store_visits WHERE store_id=? AND day BETWEEN ? AND ?', [storeId, from, to]);
  return { ...o, aov: o.orders ? Math.round(o.sales / o.orders) : 0, customers, visits, conversion: visits ? Math.round((o.orders / visits) * 1000) / 10 : 0 };
}

function series(storeId, days) {
  const rows = q.all(`SELECT ${LOCAL_DAY} AS day, COUNT(*) AS orders, SUM(CASE WHEN delivery_group IS NULL THEN total ELSE subtotal-discount END) AS sales FROM orders WHERE store_id=? AND ${NOT_CANCELLED} AND ${LOCAL_DAY} BETWEEN ? AND ? GROUP BY day`, [storeId, days[0], days.at(-1)]);
  const visits = q.all('SELECT day, visits FROM store_visits WHERE store_id=? AND day BETWEEN ? AND ?', [storeId, days[0], days.at(-1)]);
  const map = new Map(rows.map((x) => [x.day, x]));
  const vmap = new Map(visits.map((x) => [x.day, x.visits]));
  return days.map((d) => ({ day: d, sales: map.get(d)?.sales || 0, orders: map.get(d)?.orders || 0, visits: vmap.get(d) || 0 }));
}

function orderCards(rows) {
  if (!rows.length) return [];
  const ids = rows.map((o) => o.id);
  const items = q.all(`SELECT order_id, media_id, qty FROM order_items WHERE order_id IN (${ids.map(() => '?').join(',')})`, ids);
  const media = mediaMap(items.map((i) => i.media_id));
  const notes = notesFor(rows[0].store_id, 'order', ids);
  const waiting = new Set(q.all(`SELECT DISTINCT order_id FROM order_swaps WHERE status='open' AND order_id IN (${ids.map(() => '?').join(',')})`, ids).map((x) => x.order_id));
  return rows.map((o) => {
    const its = items.filter((i) => i.order_id === o.id);
    return {
      id: o.id, number: o.number, status: o.status, deliveryBy: o.delivery_by, reserveUntil: o.reserve_until || null, customer: o.customer_name, phone: o.phone, city: o.city, governorate: o.governorate,
      total: o.delivery_group ? o.subtotal - o.discount : o.total, deliveryGroup: o.delivery_group, shippingFree: !!o.shipping_free, createdAt: o.created_at, itemsCount: its.reduce((s, i) => s + i.qty, 0),
      next: ownerNext(o).find((x) => x !== 'cancelled') || null, late: isLate(o), note: notes.get(o.id) || '', waitingSwap: waiting.has(o.id),
      images: its.slice(0, 3).map((i) => media.get(i.media_id)).filter(Boolean),
    };
  });
}

/* what is missing from the store: active products a shopper would hesitate on (one-word names, one photo, no description) */
r.get('/store-health', h((req, res) => {
  const rows = q.all(
    `SELECT p.id, p.name_ar, p.description_ar, p.description_en,
       (SELECT COUNT(*) FROM product_media pm WHERE pm.product_id=p.id) AS photos,
       COALESCE((SELECT m.quality FROM product_media pm JOIN media m ON m.id=pm.media_id WHERE pm.product_id=p.id AND pm.is_primary=1 LIMIT 1), 100) AS quality
     FROM products p WHERE p.store_id=? AND p.status='active' ORDER BY p.created_at DESC`, [req.store.id],
  );
  const checks = {
    name: (p) => String(p.name_ar || '').trim().split(/\s+/).filter(Boolean).length < 2,
    photos: (p) => p.photos < 2,
    weak: (p) => p.photos > 0 && p.quality < 50,
    desc: (p) => String(p.description_ar || p.description_en || '').trim().length < 15,
  };
  const issues = Object.entries(checks).map(([key, fn]) => {
    const hit = rows.filter(fn);
    return { key, count: hit.length, items: hit.slice(0, 3).map((p) => ({ id: p.id, name: p.name_ar })) };
  }).filter((i) => i.count > 0);
  const adminFlaggedRows = q.all(
    `SELECT id, name_ar, status, admin_review_status, admin_review_note, admin_flags_json
     FROM products
     WHERE store_id=? AND status<>'archived' AND (admin_review_status='flagged' OR (admin_review_note IS NOT NULL AND admin_review_note<>'') OR (admin_flags_json IS NOT NULL AND admin_flags_json<>'[]'))
     ORDER BY updated_at DESC LIMIT 10`,
    [req.store.id],
  ).map((p) => ({
    id: p.id,
    name: p.name_ar,
    status: p.status,
    ...serializeOwnerModeration(p),
  }));
  res.json({ total: rows.length, issues, adminNotes: adminFlaggedRows });
}));

r.get('/overview', h((req, res) => {
  const n = [7, 30, 90].includes(Number(req.query.range)) ? Number(req.query.range) : 7;
  const sid = req.store.id;
  const days = rangeDays(n * 2);
  const prev = days.slice(0, n), cur = days.slice(n);
  const a = periodStats(sid, cur), b = periodStats(sid, prev);
  const today = cur.at(-1);
  const todayStats = q.get(`SELECT COUNT(*) AS orders, COALESCE(SUM(CASE WHEN delivery_group IS NULL THEN total ELSE subtotal-discount END),0) AS sales FROM orders WHERE store_id=? AND ${NOT_CANCELLED} AND ${LOCAL_DAY}=?`, [sid, today]);
  const statusCounts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM orders WHERE store_id=? GROUP BY status', [sid]).map((x) => [x.status, x.c]));
  const recent = orderCards(q.all('SELECT * FROM orders WHERE store_id=? ORDER BY created_at DESC LIMIT 6', [sid]));
  const top = q.all(
    `SELECT oi.product_id AS id, oi.name_ar, oi.name_en, SUM(oi.qty) AS qty, SUM(oi.qty*oi.price) AS revenue, MAX(oi.media_id) AS media_id
     FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.store_id=? AND o.${NOT_CANCELLED} AND date(o.created_at,'+3 hours') BETWEEN ? AND ?
     GROUP BY oi.product_id ORDER BY revenue DESC LIMIT 5`, [sid, cur[0], today],
  );
  const tm = mediaMap(top.map((t) => t.media_id));
  const lowStock = q.all("SELECT * FROM products WHERE store_id=? AND status='active' AND track_stock=1 AND stock <= low_stock_at ORDER BY stock ASC LIMIT 5", [sid]);
  const lm = mediaMap(lowStock.map((p) => q.val('SELECT media_id FROM product_media WHERE product_id=? ORDER BY is_primary DESC, position LIMIT 1', [p.id])));
  // بيانات ناقصة تأثر على البيع وعلى إجابات تويلا (وصف / خامة / مقاسات)
  const gapRows = q.all("SELECT id, name_ar, name_en, description_ar, material_ar, sizes_json FROM products WHERE store_id=? AND status='active'", [sid]);
  const noSizesRow = (x) => { try { const v = JSON.parse(x.sizes_json || '[]'); return !Array.isArray(v) || !v.length; } catch { return true; } };
  const gapMissing = (x) => [!(x.description_ar || '').trim() && 'desc', !(x.material_ar || '').trim() && 'material', noSizesRow(x) && 'sizes'].filter(Boolean);
  const gapList = gapRows.map((x) => ({ x, miss: gapMissing(x) })).filter((g) => g.miss.length);
  const dataGaps = {
    total: gapRows.length,
    incomplete: gapList.length,
    noDesc: gapList.filter((g) => g.miss.includes('desc')).length,
    noMaterial: gapList.filter((g) => g.miss.includes('material')).length,
    noSizes: gapList.filter((g) => g.miss.includes('sizes')).length,
    items: gapList.sort((a, b) => b.miss.length - a.miss.length).slice(0, 5).map((g) => ({ id: g.x.id, name: bi(g.x, 'name'), missing: g.miss })),
  };
  res.json({
    range: n,
    today: { ...todayStats, pending: statusCounts.pending || 0 },
    kpis: {
      sales: { value: a.sales, delta: pct(a.sales, b.sales) },
      orders: { value: a.orders, delta: pct(a.orders, b.orders) },
      aov: { value: a.aov, delta: pct(a.aov, b.aov) },
      customers: { value: a.customers, delta: pct(a.customers, b.customers) },
      visits: { value: a.visits, delta: pct(a.visits, b.visits) },
      conversion: { value: a.conversion, delta: Math.round((a.conversion - b.conversion) * 10) / 10 },
    },
    dataGaps,
    totals: {
      products: q.val("SELECT COUNT(*) FROM products WHERE store_id=? AND status<>'archived'", [sid]),
      customers: q.val('SELECT COUNT(*) FROM customers WHERE store_id=?', [sid]),
    },
    series: series(sid, cur),
    previousSeries: series(sid, prev).map((x) => x.sales),
    statusCounts,
    recentOrders: recent,
    topProducts: top.map((t) => ({ id: t.id, name: bi(t, 'name'), qty: t.qty, revenue: t.revenue, image: tm.get(t.media_id) || null })),
    lowStock: lowStock.map((p) => {
      const mid = q.val('SELECT media_id FROM product_media WHERE product_id=? ORDER BY is_primary DESC, position LIMIT 1', [p.id]);
      return { id: p.id, name: bi(p, 'name'), stock: p.stock, image: lm.get(mid) || null };
    }),
  });
}));

/** "What are people looking for?" — pieces customers photographed and visual search could not match (market-wide), with how many the store already has. */
r.get('/visual-demand', h((req, res) => { if (!demandForOwnersEnabled()) return res.json({ enabled: false, items: [], totals: null }); res.json({ enabled: true, items: unmetDemand({ days: 30, limit: 8, storeId: req.store.id }), totals: demandTotals({ days: 30 }) }); }));

/** "How am I doing vs the market?" Anonymous: only this store's own numbers next to market averages and its rank, never another shop's data. */
r.get('/benchmark', h((req, res) => {
  const sid = req.store.id;
  const rows = q.all(`SELECT o.store_id AS id, COUNT(*) AS orders, SUM(CASE WHEN o.status='cancelled' THEN 1 ELSE 0 END) AS cancelled,
      COALESCE(SUM(CASE WHEN o.status<>'cancelled' THEN o.total END),0) AS sales,
      AVG(CASE WHEN o.confirmed_at IS NOT NULL THEN (julianday(o.confirmed_at)-julianday(o.created_at))*1440 END) AS confirm
    FROM orders o JOIN stores s ON s.id=o.store_id WHERE s.status='active' AND o.created_at >= datetime('now','-30 days') GROUP BY o.store_id`);
  const mine = rows.find((x) => x.id === sid);
  if (rows.length < 5) return res.json({ enough: false });
  const live = (x) => x.orders - x.cancelled;
  const totalLive = rows.reduce((a, x) => a + live(x), 0);
  const market = {
    avgSales: Math.round(rows.reduce((a, x) => a + x.sales, 0) / rows.length),
    avgOrder: totalLive ? Math.round(rows.reduce((a, x) => a + x.sales, 0) / totalLive) : 0,
    cancelRate: Math.round((rows.reduce((a, x) => a + x.cancelled, 0) / Math.max(1, rows.reduce((a, x) => a + x.orders, 0))) * 100),
    confirmMinutes: (() => { const c = rows.map((x) => x.confirm).filter((v) => v != null); return c.length ? Math.round(c.reduce((a, b) => a + b, 0) / c.length) : null; })(),
  };
  if (!mine) return res.json({ enough: true, mine: null, market, stores: rows.length });
  const lower = (key) => Math.round((rows.filter((x) => x.id !== sid && key(x) < key(mine)).length / Math.max(1, rows.length - 1)) * 100);
  res.json({
    enough: true, stores: rows.length, market,
    mine: {
      sales: Math.round(mine.sales), orders: mine.orders,
      avgOrder: live(mine) ? Math.round(mine.sales / live(mine)) : 0,
      cancelRate: Math.round((mine.cancelled / Math.max(1, mine.orders)) * 100),
      confirmMinutes: mine.confirm == null ? null : Math.round(mine.confirm),
      salesPercentile: lower((x) => x.sales),
    },
  });
}));

r.get('/report/weekly', h(async (req, res) => { res.json(await weeklyReport(req.store.id, { refresh: req.query.refresh === '1' })); }));

r.get('/analytics', h((req, res) => {
  const n = [7, 30, 90].includes(Number(req.query.range)) ? Number(req.query.range) : 30;
  const sid = req.store.id;
  const days = rangeDays(n * 2);
  const prev = days.slice(0, n), cur = days.slice(n);
  const a = periodStats(sid, cur), b = periodStats(sid, prev);
  const between = [sid, cur[0], cur.at(-1)];
  const byCategory = q.all(
    `SELECT COALESCE(c.name_en,'Other') AS name_en, COALESCE(c.name_ar,'أخرى') AS name_ar, SUM(oi.qty*oi.price) AS revenue, SUM(oi.qty) AS qty
     FROM order_items oi JOIN orders o ON o.id=oi.order_id LEFT JOIN products p ON p.id=oi.product_id LEFT JOIN categories c ON c.id=p.category_id
     WHERE o.store_id=? AND o.status<>'cancelled' AND date(o.created_at,'+3 hours') BETWEEN ? AND ? GROUP BY c.id ORDER BY revenue DESC`, between,
  );
  const byCity = q.all(`SELECT city, COUNT(*) AS orders, SUM(CASE WHEN delivery_group IS NULL THEN total ELSE subtotal-discount END) AS sales FROM orders WHERE store_id=? AND ${NOT_CANCELLED} AND ${LOCAL_DAY} BETWEEN ? AND ? GROUP BY city ORDER BY orders DESC LIMIT 6`, between);
  const byHour = q.all(`SELECT CAST(strftime('%H', created_at, '+3 hours') AS INTEGER) AS hour, COUNT(*) AS orders FROM orders WHERE store_id=? AND ${LOCAL_DAY} BETWEEN ? AND ? GROUP BY hour`, between);
  const hours = Array.from({ length: 24 }, (_, hh) => ({ hour: hh, orders: byHour.find((x) => x.hour === hh)?.orders || 0 }));
  const byWeekday = q.all(`SELECT CAST(strftime('%w', created_at, '+3 hours') AS INTEGER) AS wd, COUNT(*) AS orders, SUM(CASE WHEN delivery_group IS NULL THEN total ELSE subtotal-discount END) AS sales FROM orders WHERE store_id=? AND ${NOT_CANCELLED} AND ${LOCAL_DAY} BETWEEN ? AND ? GROUP BY wd`, between);
  const top = q.all(
    `SELECT oi.product_id AS id, oi.name_ar, oi.name_en, SUM(oi.qty) AS qty, SUM(oi.qty*oi.price) AS revenue, MAX(oi.media_id) AS media_id
     FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.store_id=? AND o.status<>'cancelled' AND date(o.created_at,'+3 hours') BETWEEN ? AND ?
     GROUP BY oi.product_id ORDER BY revenue DESC LIMIT 8`, between,
  );
  const tm = mediaMap(top.map((t) => t.media_id));
  const repeat = q.get('SELECT SUM(orders_count>1) AS repeat, COUNT(*) AS total FROM customers WHERE store_id=?', [sid]);
  const pageViews = q.val('SELECT COALESCE(SUM(views),0) FROM store_page_views WHERE store_id=? AND day BETWEEN ? AND ?', [sid, cur[0], cur.at(-1)]);
  const previousPageViews = q.val('SELECT COALESCE(SUM(views),0) FROM store_page_views WHERE store_id=? AND day BETWEEN ? AND ?', [sid, prev[0], prev.at(-1)]);
  const topPages = q.all(`SELECT path, page_type AS type, SUM(views) AS views FROM store_page_views
    WHERE store_id=? AND day BETWEEN ? AND ? GROUP BY path ORDER BY views DESC LIMIT 8`, between);
  const pageViewSeries = q.all('SELECT day, SUM(views) AS views FROM store_page_views WHERE store_id=? AND day BETWEEN ? AND ? GROUP BY day', between);
  const pageViewByDay = new Map(pageViewSeries.map((x) => [x.day, x.views]));
  const productViews = q.val("SELECT COALESCE(SUM(views),0) FROM store_page_views WHERE store_id=? AND page_type='product' AND day BETWEEN ? AND ?", [sid, cur[0], cur.at(-1)]);
  const statusCounts = Object.fromEntries(q.all(`SELECT status, COUNT(*) AS c FROM orders WHERE store_id=? AND ${LOCAL_DAY} BETWEEN ? AND ? GROUP BY status`, between).map((x) => [x.status, x.c]));
  res.json({
    range: n,
    kpis: {
      sales: { value: a.sales, delta: pct(a.sales, b.sales) },
      orders: { value: a.orders, delta: pct(a.orders, b.orders) },
      aov: { value: a.aov, delta: pct(a.aov, b.aov) },
      visits: { value: a.visits, delta: pct(a.visits, b.visits) },
      conversion: { value: a.conversion, delta: Math.round((a.conversion - b.conversion) * 10) / 10 },
      repeatRate: { value: repeat.total ? Math.round((repeat.repeat / repeat.total) * 1000) / 10 : 0 },
    },
    series: series(sid, cur),
    traffic: { pageViews, previousPageViews, pageViewsDelta: pct(pageViews, previousPageViews), pageViewSeries: cur.map((day) => ({ day, views: pageViewByDay.get(day) || 0 })), topPages },
    previousSeries: series(sid, prev).map((x) => x.sales),
    byCategory: byCategory.map((c) => ({ name: bi(c, 'name'), revenue: c.revenue, qty: c.qty })),
    byCity,
    byHour: hours,
    byWeekday: Array.from({ length: 7 }, (_, d) => byWeekday.find((x) => x.wd === d) || { wd: d, orders: 0, sales: 0 }),
    topProducts: top.map((t) => ({ id: t.id, name: bi(t, 'name'), qty: t.qty, revenue: t.revenue, image: tm.get(t.media_id) || null })),
    funnel: { visits: a.visits, productViews, orders: a.orders },
    statusCounts,
  });
}));

/* ---------------------------------------------------------- media */

r.post('/media', upload.array('files', 12), h(async (req, res) => {
  checkRateLimit(`owner:upload:${req.store.id}`, { max: 60, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many uploads. Please wait a minute.' });
  const files = req.files || [];
  if (!files.length) throw badRequest('no_file', 'Please choose at least one image.');
  const kind = ['product', 'banner', 'category', 'logo', 'cover', 'offer'].includes(req.query.kind) ? req.query.kind : 'product';
  const out = [];
  // the owner is uploading from the dashboard and sees every photo: they are the last check of a cut-out
  for (const f of files) out.push(serializeMedia(await processImage(f.buffer, { storeId: req.store.id, kind, ownerSees: true })));
  res.status(201).json({ media: out });
}));

/** Re-do ONE photo in another look, from its stored original. Creates a fresh photo (new file, so no stale cache); the owner's editor swaps it in. */
/** Upload sheet preview: the first photo on white / cream, exactly as the server will make it. Nothing is saved. */
r.post('/media/preview', upload.single('file'), h(async (req, res) => {
  checkRateLimit(`owner:preview:${req.store.id}`, { max: 40, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many previews. Please wait a minute.' });
  if (!req.file) throw badRequest('no_file', 'Please choose an image.');
  try { res.json(await previewStyles(req.file.buffer)); } catch { throw badRequest('invalid_image', 'This file is not a supported image.'); }
}));

r.post('/media/:id/restyle', h(async (req, res) => {
  const { style } = z.object({ style: z.enum(['white', 'cream', 'original', 'asis']) }).parse(req.body);
  const m = getMedia(Number(req.params.id));
  if (!m || m.store_id !== req.store.id || m.kind !== 'product') throw new AppError(404, 'not_found', 'Photo not found.');
  let src;
  try { src = await readMediaFile(m, 'source.jpg'); } catch { throw badRequest('no_source', 'This photo was uploaded before the new look, so its original is not stored. Please upload it again.'); }
  const fresh = await processImage(src, { storeId: req.store.id, kind: 'product', style, ownerSees: true }); // the owner picked this look and sees it
  if (!m.attached) await deleteMedia(m); // never saved on a product: nothing refers to it, tidy up
  res.json({ media: serializeMedia(fresh) });
}));

const aiHits = new Map();
/** AI listing helper: fill the name, description and colours from the product photo. */
r.get('/ai/product/status', h((_req, res) => {
  const departments = decodeDepartments(_req.store.departments);
  const { provider } = stylistSettings();
  res.json({ configured: !!providerReady[provider]?.(), provider, departments: listDepartments().filter((d) => departments.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name })) });
}));

r.post('/ai/product/learn', h((req, res) => {
  const learnFields = ['name_ar', 'name_en', 'description_ar', 'description_en', 'department'];
  const fields = Object.fromEntries(learnFields.map((key) => [key, z.string().max(key.startsWith('description') ? 600 : key === 'department' ? 31 : 60).optional()]));
  const body = z.object({ suggested: z.object(fields).strict(), corrected: z.object(fields).strict() }).strict().parse(req.body);
  const compared = learnFields.filter((key) => Object.hasOwn(body.suggested, key));
  const safe = (obj) => Object.fromEntries(compared.map((key) => [key, String(obj[key] || '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, key.startsWith('description') ? 600 : key === 'department' ? 31 : 60)]));
  const suggested = safe(body.suggested); const corrected = safe(body.corrected);
  const allowedDepartments = decodeDepartments(req.store.departments);
  if (suggested.department && !allowedDepartments.includes(suggested.department)) suggested.department = '';
  if (corrected.department && !allowedDepartments.includes(corrected.department)) corrected.department = '';
  const changed = compared.some((key) => suggested[key] !== corrected[key]);
  if (!changed) return res.json({ learned: false });
  q.run('INSERT INTO pos_ai_product_lessons(store_id,suggested_json,corrected_json) VALUES(?,?,?)', [req.store.id, JSON.stringify(suggested), JSON.stringify(corrected)]);
  q.run('DELETE FROM pos_ai_product_lessons WHERE store_id=? AND id NOT IN (SELECT id FROM pos_ai_product_lessons WHERE store_id=? ORDER BY id DESC LIMIT 24)', [req.store.id, req.store.id]);
  res.json({ learned: true });
}));

r.post('/ai/product', h(async (req, res) => {
  const b = z.object({ mediaId: z.coerce.number().int().positive(), hint: z.string().max(120).optional() }).parse(req.body);
  const m = q.get('SELECT * FROM media WHERE id=? AND store_id=?', [b.mediaId, req.store.id]);
  if (!m) throw notFound('Image');
  const day = new Date().toISOString().slice(0, 10); const key = `owner:ai:${req.store.id}:${day}`;
  checkRateLimit(key, { max: 40, windowMs: 24 * 3600e3, record: false, code: 'rate_limited', message: 'Daily AI limit reached for this store.' });
  const examples = q.all('SELECT suggested_json AS suggested, corrected_json AS corrected FROM pos_ai_product_lessons WHERE store_id=? ORDER BY id DESC LIMIT 3', [req.store.id])
    .map((x) => ({ suggested: json(x.suggested, {}), corrected: json(x.corrected, {}) }));
  let src; for (const f of ['md.jpg', 'md.webp', 'sm.jpg', 'sm.webp', 'original.jpg']) { try { src = await readMediaFile(m, f); break; } catch { /* next */ } }
  if (!src) throw notFound('Image');
  try {
    const suggestion = await describeProduct(src, { hint: b.hint, departments: decodeDepartments(req.store.departments), examples });
    checkRateLimit(key, { max: 40, windowMs: 24 * 3600e3, record: true, code: 'rate_limited', message: 'Daily AI limit reached for this store.' });
    res.json({ suggestion });
  } catch (e) {
    if (e.code === 'ai_unavailable') throw new AppError(503, 'ai_unavailable', 'The AI assistant is not set up yet.');
    if (e.code === 'stylist_unavailable') throw new AppError(503, 'stylist_unavailable', 'The AI assistant is unavailable right now.');
    throw e;
  }
}));

r.delete('/media/:id', h(async (req, res) => {
  const m = q.get('SELECT * FROM media WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!m) throw notFound('Image');
  const inUse = q.val('SELECT COUNT(*) FROM product_media WHERE media_id=?', [m.id]);
  if (!inUse) await deleteMedia(m);
  res.status(204).end();
}));

/* ---------------------------------------------------------- products */

r.get('/products', h((req, res) => {
  const sid = req.store.id;
  const { q: term, status, category, stock, sort = 'newest' } = req.query;
  const where = ['p.store_id=?'];
  const params = [sid];
  if (status && status !== 'all') { where.push('p.status=?'); params.push(String(status)); } else where.push("p.status<>'archived'");
  if (category) { where.push('p.category_id=?'); params.push(Number(category)); }
  if (stock === 'low') where.push('p.track_stock=1 AND p.stock>0 AND p.stock<=p.low_stock_at');
  if (stock === 'out') where.push('p.track_stock=1 AND p.stock<=0');
  const slow = slowSql();
  if (stock === 'slow') { where.push(slow.sql); params.push(...slow.params); }
  if (req.query.photo === 'weak') where.push('(COALESCE((SELECT m.quality FROM product_media pm JOIN media m ON m.id=pm.media_id WHERE pm.product_id=p.id AND pm.is_primary=1 LIMIT 1), 100) < 50)');
  if (req.query.admin === 'flagged') where.push("(p.admin_review_status='flagged' OR (p.admin_review_note IS NOT NULL AND p.admin_review_note<>'') OR (p.admin_flags_json IS NOT NULL AND p.admin_flags_json<>'[]'))");
  if (term) { const like = `%${String(term).slice(0, 60)}%`; where.push('(p.name_ar LIKE ? OR p.name_en LIKE ? OR p.sku LIKE ?)'); params.push(like, like, like); }
  const order = { newest: 'p.created_at DESC', oldest: 'p.created_at ASC', price_asc: 'p.price ASC', price_desc: 'p.price DESC', stock: 'p.stock ASC', best: 'p.sold_count DESC', name: 'p.name_en ASC' }[sort] || 'p.created_at DESC';
  const limit = clampInt(req.query.limit, 1, 100, 24);
  const page = clampInt(req.query.page, 1, 1000, 1);
  const total = q.val(`SELECT COUNT(*) FROM products p WHERE ${where.join(' AND ')}`, params);
  const rows = q.all(
    `SELECT p.*, c.name_ar AS cat_ar, c.name_en AS cat_en, (SELECT COUNT(*) FROM variants v WHERE v.product_id=p.id) AS variant_count
     FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit],
  );
  const looks = looksOf(rows);
  const counts = q.get(
    `SELECT COUNT(*) AS all_, SUM(status='active') AS active, SUM(status='draft') AS draft,
      SUM(track_stock=1 AND stock>0 AND stock<=low_stock_at) AS low, SUM(track_stock=1 AND stock<=0) AS out_,
      SUM(admin_review_status='flagged' OR (admin_review_note IS NOT NULL AND admin_review_note<>'') OR (admin_flags_json IS NOT NULL AND admin_flags_json<>'[]')) AS admin_flagged
     FROM products WHERE store_id=? AND status<>'archived'`, [sid],
  );
  const weak = q.val(`SELECT COUNT(*) FROM products p WHERE p.store_id=? AND p.status<>'archived' AND (COALESCE((SELECT m.quality FROM product_media pm JOIN media m ON m.id=pm.media_id WHERE pm.product_id=p.id AND pm.is_primary=1 LIMIT 1), 100) < 50)`, [sid]);
  res.json({
    items: rows.map((p) => ({
      id: p.id, slug: p.slug, name: bi(p, 'name'), price: p.price, compareAt: p.compare_at_price, saleEndsAt: p.sale_ends_at || null, sku: p.sku, status: p.status,
      stock: p.stock, stockStatus: stockStatus(p), trackStock: !!p.track_stock, sold: p.sold_count, featured: !!p.featured,
      category: p.cat_en ? { ar: p.cat_ar, en: p.cat_en } : null, variantCount: p.variant_count, ...looks.get(p.id), image: looks.get(p.id).photos[0] || null, updatedAt: p.updated_at,
      ...serializeOwnerModeration(p),
    })),
    total, page, pages: Math.max(1, Math.ceil(total / limit)),
    counts: { all: counts.all_ || 0, active: counts.active || 0, draft: counts.draft || 0, low: counts.low || 0, out: counts.out_ || 0, weak: weak || 0, adminFlagged: counts.admin_flagged || 0, slow: q.val(`SELECT COUNT(*) FROM products p WHERE p.store_id=? AND ${slow.sql}`, [sid, ...slow.params]) || 0 },
  });
}));

/* Returns & exchanges: the store-wide period lives in store settings (return_days, default 3). A piece can opt out; one tap applies it to every product. */
r.get('/returns', h((req, res) => {
  const sid = req.store.id;
  res.json({
    days: q.val('SELECT return_days FROM stores WHERE id=?', [sid]) ?? 3,
    total: q.val("SELECT COUNT(*) FROM products WHERE store_id=? AND status<>'archived'", [sid]) || 0,
    noReturn: q.val("SELECT COUNT(*) FROM products WHERE store_id=? AND status<>'archived' AND no_return=1", [sid]) || 0,
  });
}));
r.post('/returns/bulk', h((req, res) => {
  const { no_return } = z.object({ no_return: z.boolean() }).parse(req.body);
  const info = q.run("UPDATE products SET no_return=? WHERE store_id=? AND status<>'archived'", [no_return ? 1 : 0, req.store.id]);
  invalidateModaCatalogue();
  res.json({ ok: true, changed: info?.changes ?? 0, noReturn: no_return });
}));

r.get('/products/:id', h((req, res) => {
  const p = q.get('SELECT * FROM products WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!p) throw notFound('Product');
  res.json({
    product: {
      ...serializeProductDetail(p),
      status: p.status, cost: p.cost, featured: !!p.featured, isNewFlag: !!p.is_new, noReturn: !!p.no_return, categoryId: p.category_id, department: p.department || '', styleLevel: p.style_level ?? null, modaKey: p.moda_key || '', sizeFit: p.size_fit || '', sizeFitAiOn: !!p.size_fit_ai_on, sizeFitAiNote: p.size_fit_ai ? (p.size_fit_ai_note || '') : '', audience: p.audience || '', badgeText: p.badge_text || '', badgeTone: p.badge_tone || '', ...suggestTypeFor(p),
      compareAt: p.compare_at_price, saleEndsAt: p.sale_ends_at || null, sold: p.sold_count, views: p.views,
      ...serializeOwnerModeration(p),
    },
  });
}));

const colorSchema = z.object({ name_ar: z.string().trim().min(1).max(30), name_en: z.string().trim().min(1).max(30), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/) });
/** A product's department must be one the store sells in; single-department stores default to it. */
function productDepartment(storeId, wanted, text = '', modaKey = null, audience = null) {
  const real = new Set(q.all('SELECT slug FROM departments').map((d) => d.slug));
  const mine = decodeDepartments(q.val('SELECT departments FROM stores WHERE id=?', [storeId])).filter((x) => real.has(x)); // never file a product in a section that was deleted
  const babyHint = inferDepartment(text, mine);
  if (['kids_baby', 'kids_newborn'].includes(babyHint) && (!wanted || ['kids', 'kids_boys', 'kids_girls'].includes(wanted))) wanted = babyHint;
  if (!wanted && modaKey) wanted = deriveDepartment(modaKey, audienceOrNull(audience), mine) || null; // من النوع والفئة: صاحب المحل مش محتاج يختار القسم
  if (wanted) {
    if (!mine.includes(wanted)) {
      // any active LEAF section of the platform tree may be used; the store then sells in it (unknown / inactive / parent sections stay invalid)
      const d = q.get('SELECT slug FROM departments WHERE slug=? AND active=1 AND visibility<>\'hidden\'', [wanted]);
      if (!d || (q.get('SELECT 1 FROM departments WHERE parent_slug=? AND active=1', [wanted]) && !sectionTakesProducts(wanted))) throw badRequest('invalid_department', 'Pick one of your store departments.');
      q.run('UPDATE stores SET departments=? WHERE id=?', [encodeDepartments([...mine, wanted]), storeId]);
    }
    return wanted;
  }
  if (mine.length === 1) return mine[0];
  return inferDepartment(text, mine); // multi-department store: best guess from the name; the editor asks for it explicitly, this is the safety net
}

/** للمنتجات القديمة اللي معندهاش نوع/فئة: اقتراح من الاسم عشان المحرر يبدأ بقيمة معقولة بدل خانة فاضية. */
function suggestTypeFor(p) {
  try {
    const K = loadKnowledge();
    const text = `${p.name_ar || ''} ${p.name_en || ''}`;
    const key = p.moda_key || inferKey(text, K);
    const item = key && K.items.get(key);
    const g = inferGender({ name_ar: p.name_ar, name_en: p.name_en, cat_text: '', department: p.department }, key, K);
    return { suggestedModaKey: item && !item.virtual && !p.moda_key ? key : '', suggestedAudience: p.audience ? '' : g };
  } catch { return {}; }
}

export const productSchema = z.object({
  name_ar: z.string().trim().min(2, 'required').max(120),
  name_en: z.string().trim().max(120).optional().default(''), // اختياري: لو فاضي بنستخدم الاسم العربي
  audience: z.string().max(12).nullable().optional(),
  description_ar: z.string().trim().max(4000).optional().default(''),
  description_en: z.string().trim().max(4000).optional().default(''),
  price: z.coerce.number().int().min(1, 'price_required').max(1_000_000),
  compare_at_price: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  sale_ends_at: z.number().int().positive().nullable().optional(), // ms — optional end of a timed discount
  cost: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  sku: z.string().trim().max(60).optional().nullable(),
  barcode: z.string().trim().max(60).optional().nullable(),
  category_id: z.coerce.number().int().nullable().optional(),
  department: z.string().max(31).nullable().optional(),
  style_level: z.number().int().min(1).max(5).nullable().optional(),
  moda_key: z.string().max(80).nullable().optional(),
  size_fit_ai_on: z.boolean().optional(), // صاحب المحل بيسيب الذكاء الاصطناعي يقرأ التفصيل من الصور
  size_fit: z.enum(['small', 'true', 'large']).nullable().optional(), // تفصيل المقاس: ضيق / مظبوط / واسع
  attrs: z.record(z.string().max(25), z.union([z.string().max(60), z.array(z.string().max(60)).max(8)])).optional(), // product-type filters (material, fit, ...), validated against the department's definitions
  material: z.string().trim().max(80).nullable().optional(), // الخامه (من صاحب المحل)
  care: z.string().trim().max(300).nullable().optional(), // تعليمات الغسيل والعناية (من صاحب المحل)
  badge_text: z.string().trim().max(24).nullable().optional(),
  badge_tone: z.string().max(12).nullable().optional(),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
  featured: z.boolean().optional().default(false),
  is_new: z.boolean().optional().default(false),
  colors: z.array(colorSchema).max(12).default([]),
  sizes: z.array(z.string().trim().min(1).max(12)).max(30).default([]),
  variants: z.array(z.object({ id: z.number().int().optional().nullable(), color: z.string().nullable().optional(), size: z.string().nullable().optional(), stock: z.coerce.number().int().min(0).max(100000), sku: z.string().trim().max(60).optional().nullable(), barcode: z.string().trim().max(60).optional().nullable() })).max(200).default([]),
  track_stock: z.boolean().optional().default(true),
  stock: z.coerce.number().int().min(0).max(100000).optional().default(0),
  low_stock_at: z.coerce.number().int().min(0).max(1000).optional().default(5),
  no_return: z.boolean().optional(),
  try_sizes: z.boolean().optional(), // the shop lets shoppers have a second size sent along to try at the door
  media: z.array(z.number().int()).max(30).default([]),
  primary_media_id: z.number().int().nullable().optional(),
  media_colors: z.record(z.string(), z.string().nullable()).optional(), // photo id -> colour hex (null = general photo); older editors don't send it and keep what is stored
  seo_title: z.string().trim().max(70).optional().nullable(),
  seo_description: z.string().trim().max(170).optional().nullable(),
}).refine((d) => !d.compare_at_price || d.compare_at_price > d.price, { message: 'compare_gt_price', path: ['compare_at_price'] })
  .refine((d) => !d.sale_ends_at || (d.compare_at_price && d.compare_at_price > d.price), { message: 'sale_needs_old_price', path: ['sale_ends_at'] })
  .refine((d) => !d.sale_ends_at || (d.sale_ends_at > Date.now() && d.sale_ends_at < Date.now() + 400 * 86400e3), { message: 'sale_end_invalid', path: ['sale_ends_at'] });

function uniqueSlug(storeId, base, exceptId = 0) {
  let slug = slugify(base);
  let i = 1;
  while (q.val('SELECT id FROM products WHERE store_id=? AND slug=? AND id<>?', [storeId, slug, exceptId])) slug = `${slugify(base)}-${++i}`;
  return slug;
}

/** A barcode must identify one product/variant inside a store, otherwise cashier files can't be matched safely. */
function assertBarcodesFree(storeId, data, existingId) {
  const norm = (v) => String(v || '').trim().toLowerCase()
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\.0+$/, '');
  const claims = [];
  const claim = (code, target) => { const value = norm(code); if (value) claims.push({ value, target }); };
  claim(data.sku, 'product');
  const oldProduct = existingId ? q.get('SELECT barcode FROM products WHERE id=? AND store_id=?', [existingId, storeId]) : null;
  claim(data.barcode === undefined ? oldProduct?.barcode : data.barcode, 'product');
  data.variants.forEach((v, i) => {
    const old = v.id && existingId ? q.get('SELECT sku,barcode FROM variants WHERE id=? AND product_id=?', [v.id, existingId]) : null;
    const target = v.id ? `variant:${v.id}` : `new-variant:${i}`;
    claim(v.sku === undefined ? old?.sku : v.sku, target);
    claim(v.barcode === undefined ? old?.barcode : v.barcode, target);
  });
  const localTargets = new Map();
  for (const c of claims) {
    const previous = localTargets.get(c.value);
    if (previous && previous !== c.target) throw new AppError(409, 'barcode_in_use', 'The same code is assigned to more than one product or size in this store.', { barcode: 'barcode_in_use' });
    localTargets.set(c.value, c.target);
  }
  if (!localTargets.size) return;
  const taken = new Set([
    ...q.all('SELECT sku AS code FROM products WHERE store_id=? AND sku IS NOT NULL AND id<>?', [storeId, existingId || 0]),
    ...q.all('SELECT barcode AS code FROM products WHERE store_id=? AND barcode IS NOT NULL AND id<>?', [storeId, existingId || 0]),
    ...q.all('SELECT v.sku AS code FROM variants v JOIN products p ON p.id=v.product_id WHERE p.store_id=? AND v.sku IS NOT NULL AND p.id<>?', [storeId, existingId || 0]),
    ...q.all('SELECT v.barcode AS code FROM variants v JOIN products p ON p.id=v.product_id WHERE p.store_id=? AND v.barcode IS NOT NULL AND p.id<>?', [storeId, existingId || 0]),
  ].map((r) => norm(r.code)));
  if ([...localTargets.keys()].some((code) => taken.has(code))) throw new AppError(409, 'barcode_in_use', 'This code already belongs to another product or size in your store.', { barcode: 'barcode_in_use' });
}

export function saveProduct(storeId, data, existing) {
  return tx(() => {
    assertBarcodesFree(storeId, data, existing?.id);
    if (data.category_id && !q.val('SELECT id FROM categories WHERE id=? AND store_id=?', [data.category_id, storeId])) throw badRequest('invalid_category', 'Category not found.');
    if (data.moda_key) {
      const item = loadKnowledge().items.get(data.moda_key);
      if (!item || item.virtual) throw badRequest('invalid_moda_type', 'Pick a real garment type from Twila taxonomy.');
    }
    // A product filed in a section the owner created lives in that section's marketplace department too (when the store sells it).
    let wantedDept = data.department;
    if (data.category_id) {
      const cc = q.get('SELECT slug FROM categories WHERE id=? AND store_id=?', [data.category_id, storeId]);
      const ds = cc && /^c\d+-/.test(cc.slug) ? cc.slug.replace(/-/g, '_') : null;
      if (ds && decodeDepartments(q.val('SELECT departments FROM stores WHERE id=?', [storeId])).includes(ds) && q.get('SELECT 1 AS x FROM departments WHERE slug=? AND active=1', [ds])) wantedDept = ds;
    }
    const mediaIds = data.media.filter((id) => q.val('SELECT id FROM media WHERE id=? AND store_id=?', [id, storeId]));
    const variants = data.variants.filter((v) => v.color || v.size);
    const stock = variants.length ? variants.reduce((s, v) => s + v.stock, 0) : data.stock;
    const row = {
      name_ar: data.name_ar, name_en: data.name_en || data.name_ar, description_ar: data.description_ar, description_en: data.description_en,
      price: data.price, compare_at_price: data.compare_at_price || null, sale_ends_at: data.compare_at_price ? (data.sale_ends_at ?? null) : null, cost: data.cost ?? null, sku: data.sku || null, ...(data.barcode !== undefined ? { barcode: data.barcode || null } : {}),
      category_id: data.category_id || null, audience: AUDIENCE_KEYS.has(data.audience) ? data.audience : null, department: productDepartment(storeId, wantedDept, `${data.name_ar} ${data.name_en} ${data.description_ar} ${data.description_en} ${JSON.stringify(data.sizes || [])}`, data.moda_key, data.audience) ?? existing?.department ?? null, style_level: data.style_level ?? null, moda_key: data.moda_key || null, badge_text: data.badge_text ? data.badge_text.replace(/<[^>]*>/g, '').trim() || null : null, badge_tone: BADGE_TONES.includes(data.badge_tone) ? data.badge_tone : null, status: data.status, featured: data.featured ? 1 : 0, is_new: data.is_new ? 1 : 0,
      colors_json: JSON.stringify(data.colors), sizes_json: JSON.stringify(data.sizes), track_stock: data.track_stock ? 1 : 0,
      stock, low_stock_at: data.low_stock_at, ...(data.try_sizes !== undefined ? { try_sizes: data.try_sizes ? 1 : 0 } : {}), ...(data.size_fit !== undefined ? { size_fit: data.size_fit || null } : {}), ...(data.size_fit_ai_on !== undefined ? { size_fit_ai_on: data.size_fit_ai_on ? 1 : 0 } : {}), ...(data.material !== undefined ? { material_ar: (data.material || '').replace(/<[^>]*>/g, '').trim() || null } : {}), ...(data.care !== undefined ? { care_ar: (data.care || '').replace(/<[^>]*>/g, '').trim() || null } : {}), ...(data.no_return !== undefined ? { no_return: data.no_return ? 1 : 0 } : {}), seo_title: data.seo_title || null, seo_description: data.seo_description || null, updated_at: nowIso(),
    };
    if (data.attrs !== undefined) { // only when the editor sent them (partial saves from WhatsApp / POS keep the stored values)
      const clean = sanitizeAttrValues(data.attrs, row.department ? deptAttrDefs(row.department) : []);
      row.attrs_json = Object.keys(clean).length ? JSON.stringify(clean) : null;
    }
    let id;
    if (existing) {
      id = existing.id;
      update('products', id, row);
    } else {
      id = insert('products', { ...row, store_id: storeId, slug: uniqueSlug(storeId, data.name_en || data.name_ar) });
    }
    // media: order as sent, primary flagged
    const oldHex = new Map(q.all('SELECT media_id, color_hex FROM product_media WHERE product_id=?', [id]).map((x) => [x.media_id, x.color_hex]));
    const okHex = new Set((data.colors || []).map((c) => String(c?.hex || '').toUpperCase()));
    const hexFor = (mid) => {
      const raw = data.media_colors && Object.prototype.hasOwnProperty.call(data.media_colors, String(mid)) ? data.media_colors[String(mid)] : (oldHex.get(mid) ?? null);
      const hx = raw ? String(raw).toUpperCase() : null;
      return hx && okHex.has(hx) ? hx : null; // only one of the product's own colours
    };
    q.run('DELETE FROM product_media WHERE product_id=?', [id]);
    const primary = mediaIds.includes(data.primary_media_id) ? data.primary_media_id : mediaIds[0];
    mediaIds.forEach((mid, i) => {
      insert('product_media', { product_id: id, media_id: mid, position: i, is_primary: mid === primary ? 1 : 0, color_hex: hexFor(mid) });
      q.run('UPDATE media SET attached=1 WHERE id=?', [mid]);
    });
    // variants: upsert & prune
    const keep = [];
    // kids' size written only in the text («مقاس 0/3 شهور») and no size chosen anywhere: use it, so the size filter can find the product
    const textSize = variants.length && variants.every((v) => !v.size) ? ageSizeFromText(`${data.name_ar || ''} ${data.name_en || ''} ${data.description_ar || ''} ${data.description_en || ''}`) : null;
    for (const v of variants) {
      if (v.id && q.val('SELECT id FROM variants WHERE id=? AND product_id=?', [v.id, id])) {
        // sku/barcode are only changed when the client sent them: older editors never send variant codes and must not wipe them.
        update('variants', v.id, { color: v.color || null, size: v.size || textSize || null, stock: v.stock, sku: v.sku === undefined ? undefined : (v.sku || null), barcode: v.barcode === undefined ? undefined : (v.barcode || null) });
        keep.push(v.id);
      } else keep.push(insert('variants', { product_id: id, color: v.color || null, size: v.size || textSize || null, stock: v.stock, sku: v.sku || null, barcode: v.barcode || null }));
    }
    const validKeep = keep.map(Number).filter((k) => Number.isInteger(k) && k > 0);
    q.run(
      `DELETE FROM variants WHERE product_id=? ${validKeep.length ? `AND id NOT IN (${validKeep.map(() => '?').join(',')})` : ''}`,
      [id, ...validKeep],
    );
    return id;
  });
}

/** The answer got lost on a weak connection and «انشر» was pressed again: the very same uploaded photos within the hour are the same product, so it is saved again instead of twice. */
function justAdded(storeId, media) {
  if (!media.length) return null;
  const same = q.all(`SELECT p.* FROM products p JOIN product_media pm ON pm.product_id=p.id AND pm.media_id=?
    WHERE p.store_id=? AND p.status<>'archived' AND datetime(p.created_at) > datetime('now','-1 hour') ORDER BY p.id DESC`, [media[0], storeId]);
  const want = [...media].sort((a, b) => a - b).join();
  return same.find((p) => q.all('SELECT media_id FROM product_media WHERE product_id=? ORDER BY media_id', [p.id]).map((x) => x.media_id).join() === want) || null;
}

r.post('/products', h((req, res) => {
  const data = productSchema.parse(req.body);
  const gone = data.media.filter((m) => !q.val('SELECT id FROM media WHERE id=? AND store_id=?', [m, req.store.id]));
  if (gone.length) throw new AppError(422, 'photos_gone', 'فيه صور قديمة اتمسحت. شيل الصور اللي مش ظاهرة وضيفها تاني.', { media: 'required' }); // never publish a product that lost its photos
  const id = saveProduct(req.store.id, data, justAdded(req.store.id, data.media));
  if (req.adminStore) update('products', id, { admin_review_status: 'approved', admin_reviewed_at: nowIso() });
  invalidateModaCatalogue();
  triggerReindex();
  analyzeFitSoon(id);
  matchProductPhotos(id); // in the background: all photos of the product end up with the same kind of background
  const saved = q.get('SELECT * FROM products WHERE id=?', [id]);
  res.status(201).json({ product: { ...serializeProductDetail(saved), modaKey: saved.moda_key || '' } });
}));

r.put('/products/:id', h((req, res) => {
  const p = q.get('SELECT * FROM products WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!p) throw notFound('Product');
  const data = productSchema.parse(req.body);
  saveProduct(req.store.id, data, p);
  if (req.adminStore) update('products', p.id, { admin_review_status: 'approved', admin_reviewed_at: nowIso(), admin_flags_json: null, admin_review_note: null });
  else if (p.admin_review_status || p.admin_review_note || p.admin_flags_json) update('products', p.id, { admin_review_status: null, admin_review_note: null, admin_flags_json: null });
  invalidateModaCatalogue();
  matchProductPhotos(p.id);
  analyzeFitSoon(p.id);
  notifyPriceDrop(p.id, p.price, data.price);
  if (p.track_stock && p.stock <= 0 && q.val('SELECT stock FROM products WHERE id=?', [p.id]) > 0) notifyBackInStock(p.id);
  triggerReindex();
  const saved = q.get('SELECT * FROM products WHERE id=?', [p.id]);
  res.json({ product: { ...serializeProductDetail(saved), modaKey: saved.moda_key || '' } });
}));

/** Quick edits from the list / mobile: price, stock, status. */
r.patch('/products/:id', h((req, res) => {
  const p = q.get('SELECT * FROM products WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!p) throw notFound('Product');
  const body = z.object({
    price: z.coerce.number().int().min(1).max(1_000_000).optional(),
    compare_at_price: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
    stock: z.coerce.number().int().min(0).max(100000).optional(),
    status: z.enum(['active', 'draft', 'archived']).optional(),
    featured: z.boolean().optional(),
    sale_ends_at: z.number().int().positive().nullable().optional(),
  }).parse(req.body);
  const price = body.price ?? p.price;
  const cmp = body.compare_at_price === undefined ? p.compare_at_price : body.compare_at_price;
  if (cmp && cmp <= price) throw new AppError(422, 'validation_failed', 'Compare-at price must be higher than price.', { compare_at_price: 'compare_gt_price' });
  if (body.sale_ends_at && !(body.sale_ends_at > Date.now() && body.sale_ends_at < Date.now() + 400 * 86400e3)) throw new AppError(422, 'validation_failed', 'Discount end must be in the future.', { sale_ends_at: 'sale_end_invalid' });
  if (!req.adminStore && p.admin_review_status === 'flagged' && body.status === 'active') {
    throw new AppError(403, 'admin_flagged', 'المنتج موقوف من العرض بواسطة إدارة المنصة — افتح تعديل المنتج وعدّل البيانات أو الصور المطلوبة أولاً.');
  }
  const hasVariants = q.val('SELECT COUNT(*) FROM variants WHERE product_id=?', [p.id]) > 0;
  if (body.stock !== undefined && hasVariants) throw badRequest('has_variants', 'Update stock per variant for this product.');
  update('products', p.id, { price: body.price, compare_at_price: body.compare_at_price === undefined ? undefined : body.compare_at_price || null, sale_ends_at: !cmp ? null : body.sale_ends_at === undefined ? undefined : body.sale_ends_at, stock: body.stock, status: body.status, featured: body.featured === undefined ? undefined : Number(body.featured), updated_at: nowIso() });
  if (body.price !== undefined) notifyPriceDrop(p.id, p.price, body.price);
  const np = q.get('SELECT * FROM products WHERE id=?', [p.id]);
  if (p.track_stock && p.stock <= 0 && np.stock > 0) notifyBackInStock(p.id);
  invalidateModaCatalogue();
  res.json({ product: { id: np.id, price: np.price, compareAt: np.compare_at_price, saleEndsAt: np.sale_ends_at || null, stock: np.stock, status: np.status, stockStatus: stockStatus(np), featured: !!np.featured } });
}));

/** Several products at once (select them in the products page): a % discount (with an optional end), remove the discount, raise or lower the price itself, or show/hide. Same rules as the single-product PATCH. */
r.post('/products/bulk', h((req, res) => {
  const body = z.object({
    ids: z.array(z.coerce.number().int()).min(1).max(200),
    action: z.enum(['discount', 'clear_discount', 'status', 'price']),
    percent: z.coerce.number().int().min(-50).max(100).optional(),
    endsAt: z.number().int().positive().nullable().optional(),
    status: z.enum(['active', 'draft']).optional(),
  }).parse(req.body);
  if (['discount', 'price'].includes(body.action) && !body.percent) throw badRequest('percent_required', 'Choose the percentage.');
  if (body.action === 'discount' && (body.percent < 1 || body.percent > 90)) throw new AppError(422, 'validation_failed', 'Choose a discount between 1 and 90.', { percent: 'range' });
  if (body.action === 'status' && !body.status) throw badRequest('status_required', 'Choose a status.');
  if (body.endsAt && !(body.endsAt > Date.now() && body.endsAt < Date.now() + 400 * 86400e3)) throw new AppError(422, 'validation_failed', 'Discount end must be in the future.', { sale_ends_at: 'sale_end_invalid' });
  const rows = q.all(`SELECT * FROM products WHERE store_id=? AND id IN (${body.ids.map(() => '?').join(',')})`, [req.store.id, ...body.ids]);
  const done = []; const skipped = [];
  tx(() => {
    for (const p of rows) {
      if (body.action === 'status') {
        if (!req.adminStore && p.admin_review_status === 'flagged' && body.status === 'active') { skipped.push({ id: p.id, reason: 'flagged' }); continue; }
        update('products', p.id, { status: body.status }); done.push(p.id); continue;
      }
      if (body.action === 'clear_discount') {
        if (!p.compare_at_price) { skipped.push({ id: p.id, reason: 'no_discount' }); continue; }
        update('products', p.id, { price: p.compare_at_price, compare_at_price: null, sale_ends_at: null }); done.push(p.id); continue;
      }
      if (body.action === 'price') { // the whole price list moves (a running discount keeps its gap), rounded to the nearest 5
        const move = (n) => Math.max(1, Math.round((n * (100 + body.percent)) / 500) * 5);
        const price = move(p.price);
        const cmp = p.compare_at_price ? move(p.compare_at_price) : null;
        if (price === p.price || price > 1_000_000) { skipped.push({ id: p.id, reason: 'too_small' }); continue; }
        update('products', p.id, { price, compare_at_price: cmp && cmp > price ? cmp : null, ...(cmp && cmp > price ? {} : { sale_ends_at: null }) }); done.push(p.id); continue;
      }
      // a product already on sale is discounted from its ORIGINAL price (compare-at), never stacked on the sale price
      const original = p.compare_at_price && p.compare_at_price > p.price ? p.compare_at_price : p.price;
      const price = Math.max(1, Math.round((original * (100 - body.percent)) / 100));
      if (price >= original) { skipped.push({ id: p.id, reason: 'too_small' }); continue; }
      update('products', p.id, { price, compare_at_price: original, sale_ends_at: body.endsAt ?? null }); done.push(p.id);
    }
  });
  for (const p of rows) { if (['discount', 'price'].includes(body.action) && done.includes(p.id)) { const np = q.get('SELECT price FROM products WHERE id=?', [p.id]); if (np && np.price < p.price) notifyPriceDrop(p.id, p.price, np.price); } }
  invalidateModaCatalogue();
  res.json({ ok: true, done: done.length, skipped, products: q.all(`SELECT id, price, compare_at_price AS compareAt, sale_ends_at AS saleEndsAt, status FROM products WHERE store_id=? AND id IN (${done.map(() => '?').join(',') || 'NULL'})`, [req.store.id, ...done]) });
}));

r.patch('/variants/:id', h((req, res) => {
  const v = q.get('SELECT v.*, p.store_id FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?', [req.params.id]);
  if (!v || v.store_id !== req.store.id) throw notFound('Variant');
  const { stock } = z.object({ stock: z.coerce.number().int().min(0).max(100000) }).parse(req.body);
  const stockBefore = q.val('SELECT stock FROM products WHERE id=?', [v.product_id]);
  tx(() => {
    q.run('UPDATE variants SET stock=? WHERE id=?', [stock, v.id]);
    q.run('UPDATE products SET stock=(SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id=?), updated_at=? WHERE id=?', [v.product_id, nowIso(), v.product_id]);
  });
  const p = q.get('SELECT * FROM products WHERE id=?', [v.product_id]);
  if (p.track_stock && stockBefore <= 0 && p.stock > 0) notifyBackInStock(p.id);
  invalidateModaCatalogue();
  res.json({ variant: { id: v.id, stock }, product: { id: p.id, stock: p.stock, stockStatus: stockStatus(p) } });
}));

/** In-store sale ("تم البيع"): the owner sold a piece offline, so take it out of stock and count it as sold. */
r.post('/products/:id/sell', h((req, res) => {
  const p = q.get('SELECT * FROM products WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!p) throw notFound('Product');
  const body = z.object({
    variantId: z.coerce.number().int().positive().optional(),
    qty: z.coerce.number().int().min(1).max(1000).default(1),
  }).parse(req.body || {});
  const hasVariants = q.val('SELECT COUNT(*) FROM variants WHERE product_id=?', [p.id]) > 0;
  let variant = null;
  if (hasVariants) {
    if (!body.variantId) throw badRequest('variant_required', 'Choose the size/colour that was sold.');
    variant = q.get('SELECT * FROM variants WHERE id=? AND product_id=?', [body.variantId, p.id]);
    if (!variant) throw notFound('Variant');
  }
  if (p.track_stock) {
    const available = variant ? variant.stock : p.stock;
    if (available < body.qty) throw new AppError(409, 'out_of_stock', 'Not enough stock to record this sale.');
  }
  tx(() => {
    if (variant && p.track_stock) q.run('UPDATE variants SET stock=stock-? WHERE id=?', [body.qty, variant.id]);
    if (p.track_stock) {
      if (variant) q.run('UPDATE products SET stock=(SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id=?) WHERE id=?', [p.id, p.id]);
      else q.run('UPDATE products SET stock=stock-? WHERE id=?', [body.qty, p.id]);
    }
    q.run('UPDATE products SET sold_count=sold_count+?, updated_at=? WHERE id=?', [body.qty, nowIso(), p.id]);
  });
  invalidateModaCatalogue();
  const np = q.get('SELECT * FROM products WHERE id=?', [p.id]);
  const nv = variant ? q.get('SELECT id, stock FROM variants WHERE id=?', [variant.id]) : null;
  res.json({ product: { id: np.id, stock: np.stock, sold: np.sold_count, stockStatus: stockStatus(np) }, variant: nv });
}));

r.delete('/products/:id', h((req, res) => {
  const p = q.get('SELECT * FROM products WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!p) throw notFound('Product');
  q.run("UPDATE products SET status='archived', updated_at=? WHERE id=?", [nowIso(), p.id]);
  invalidateModaCatalogue();
  res.json({ archived: true });
}));

/* ---------------------------------------------------------- orders */

r.get('/orders', h((req, res) => {
  const sid = req.store.id;
  const { status, q: term, sort = 'newest' } = req.query;
  const where = ['store_id=?'];
  const params = [sid];
  if (status && status !== 'all') { where.push('status=?'); params.push(String(status)); }
  if (term) { const like = `%${String(term).slice(0, 60)}%`; where.push('(number LIKE ? OR customer_name LIKE ? OR phone LIKE ?)'); params.push(like, like, like); }
  const late = lateSql();
  if (req.query.late === '1') { where.push(late.sql); params.push(...late.params); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '')) { where.push(`${LOCAL_DAY}>=?`); params.push(req.query.from); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '')) { where.push(`${LOCAL_DAY}<=?`); params.push(req.query.to); }
  if (['store', 'platform', 'pickup'].includes(req.query.delivery)) { where.push('delivery_by=?'); params.push(req.query.delivery); }
  const limit = clampInt(req.query.limit, 1, 100, 20);
  const page = clampInt(req.query.page, 1, 1000, 1);
  const total = q.val(`SELECT COUNT(*) FROM orders WHERE ${where.join(' AND ')}`, params);
  const order = { newest: 'created_at DESC', oldest: 'created_at ASC', total_desc: 'total DESC', total_asc: 'total ASC' }[sort] || 'created_at DESC';
  const rows = q.all(`SELECT * FROM orders WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]);
  const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM orders WHERE store_id=? GROUP BY status', [sid]).map((x) => [x.status, x.c]));
  counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
  counts.late = q.val(`SELECT COUNT(*) FROM orders WHERE store_id=? AND ${late.sql}`, [sid, ...late.params]) || 0;
  res.json({ items: orderCards(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)), counts });
}));

/** Orders Twist delivers: the store prepares them (up to "processing" = ready for pickup); pickup and delivery are ours. */
const PLATFORM_STATUSES = ['shipped', 'delivered'];
/** "Reserve & try in store": held → ready in the shop → bought (delivered) | not collected (cancelled, stock comes back). */
export const PICKUP_FLOW = { pending: ['confirmed', 'cancelled'], confirmed: ['delivered', 'cancelled'], delivered: [], cancelled: [] };
const flowFor = (o) => (o.delivery_by === 'pickup' ? PICKUP_FLOW : ORDER_FLOW);
const ownerNext = (o) => (flowFor(o)[o.status] || []).filter((s) => !(o.delivery_by === 'platform' && PLATFORM_STATUSES.includes(s)));

r.get('/orders/:id', h((req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!o) throw notFound('Order');
  const items = q.all('SELECT * FROM order_items WHERE order_id=?', [o.id]);
  const media = mediaMap(items.map((i) => i.media_id));
  const waiting = new Set(openSwaps(o.id).map((s) => s.item_id));
  const customer = o.customer_id ? q.get('SELECT * FROM customers WHERE id=?', [o.customer_id]) : null;
  const runOrders = o.delivery_group
    ? q.all("SELECT id,shipping_free FROM orders WHERE delivery_group=? AND status<>'cancelled' ORDER BY id", [o.delivery_group])
    : [{ id: o.id, shipping_free: o.shipping_free }];
  const runOwner = o.delivery_group ? q.get("SELECT courier_cost FROM orders WHERE delivery_group=? AND status<>'cancelled' ORDER BY id LIMIT 1", [o.delivery_group]) : o;
  const runCost = runOwner?.courier_cost == null ? null : Number(runOwner.courier_cost);
  const runPosition = runOrders.findIndex((item) => item.id === o.id);
  const runShare = runCost == null || runPosition < 0 ? null : Math.floor(runCost / runOrders.length) + (runPosition < runCost % runOrders.length ? 1 : 0);
  res.json({
    order: {
      canReportMissing: !swapBlocked(o), hasTry: !!o.has_try, tryOutcome: o.try_outcome || null, guard: o.delivery_by === 'pickup' ? null : shopGuard(o),
      id: o.id, number: o.number, status: o.status, deliveryBy: o.delivery_by, pickupBranch: o.pickup_branch || '', reserveUntil: o.reserve_until || null, reserveRecord: o.delivery_by === 'pickup' ? reserveRecord(o.phone) : null, deliveryGroup: o.delivery_group, handoffAt: o.handoff_at, next: ownerNext(o), createdAt: o.created_at, updatedAt: o.updated_at,
      customer: { id: customer?.id, name: o.customer_name, phone: o.phone, governorate: o.governorate, city: o.city, address: o.address, ordersCount: customer?.orders_count || 1, totalSpent: customer?.total_spent ?? o.total },
      notes: o.notes, privateNote: noteOf(req.store.id, 'order', o.id), storeNote: o.store_note || null, payment: o.payment_method, coupon: o.coupon_code, platformDiscount: o.platform_discount || 0,
      subtotal: o.subtotal, discount: o.discount, promoDiscount: o.promo_discount || 0, promotions: orderPromotions(o.id), refunded: q.val('SELECT COALESCE(SUM(refund),0) FROM order_returns WHERE order_id=?', [o.id]) || 0, shipping: o.delivery_group ? 0 : o.shipping, total: o.delivery_group ? o.subtotal - o.discount : o.total,
      shippingFree: !!o.shipping_free,
      shippingSponsorDue: o.delivery_by === 'platform' && o.shipping_free ? runShare : 0,
      items: items.filter((i) => i.qty > 0 || !i.try_role).map((i) => ({ tryRole: i.try_role || null, tryResult: i.try_result || null, id: i.id, missing: waiting.has(i.id), productId: i.product_id, name: bi(i, 'name'), price: i.price, qty: i.qty, isGift: !!i.is_gift, promoDiscount: i.promo_discount || 0, returnedQty: i.returned_qty || 0, color: i.color, size: i.size, image: media.get(i.media_id) || null })),
      events: q.all('SELECT status, note, created_at FROM order_events WHERE order_id=? ORDER BY id', [o.id]),
    },
  });
}));

/**
 * Return (part of) an online order. Policy:
 *  - see lib/promotions/returns.js: the offers are re-evaluated on what the customer KEEPS; a benefit no longer earned is deducted from the refund,
 *    the coupon follows the kept goods, and the refund can never exceed what was paid. The calculation is saved with every return (order_returns.calc_json);
 *  - a free gift refunds 0 and can be handed back and restocked like anything else;
 *  - an order that received an offer still counts as one use of it;
 *  - cancelling the whole order (status change) returns every unit, gifts included, to stock and frees the offer's usage.
 */
r.post('/orders/:id/returns', h((req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!o) throw notFound('Order');
  if (o.status === 'cancelled') throw new AppError(409, 'order_cancelled', 'A cancelled order has already been returned to stock.');
  if (!['shipped', 'delivered'].includes(o.status)) throw new AppError(409, 'order_not_returnable', 'Returns can be recorded once the order is shipped or delivered. Cancel it instead before that.');
  const body = z.object({ items: z.array(z.object({ itemId: z.coerce.number().int(), qty: z.coerce.number().int().min(1).max(1000) })).min(1).max(100), reason: z.string().trim().max(300).optional().nullable(), restock: z.boolean().default(true), dryRun: z.boolean().default(false) }).parse(req.body);
  const now = nowIso();
  const result = tx(() => {
    const all = q.all('SELECT * FROM order_items WHERE order_id=? ORDER BY id', [o.id]);
    const request = new Map();
    for (const it of body.items) {
      const line = all.find((l) => l.id === it.itemId);
      if (!line) throw notFound('Order item');
      const want = (request.get(line.id) || 0) + it.qty;
      const left = line.qty - (line.returned_qty || 0);
      if (want > left) throw new AppError(422, 'too_many', `Only ${left} of "${line.name_ar}" can still be returned.`);
      request.set(line.id, want);
    }
    const { refund, lines, calc } = computeReturn(o, all, request, { store: req.store });
    if (body.dryRun) return { dryRun: true, refund, items: lines, calculation: calc };
    for (const ln of lines) {
      const line = all.find((l) => l.id === ln.itemId);
      q.run('UPDATE order_items SET returned_qty=? WHERE id=?', [(line.returned_qty || 0) + ln.qty, line.id]);
      if (body.restock && line.product_id) {
        if (line.variant_id) q.run('UPDATE variants SET stock=stock+? WHERE id=?', [ln.qty, line.variant_id]);
        q.run('UPDATE products SET stock=stock+?, sold_count=MAX(0,sold_count-?) WHERE id=?', [ln.qty, ln.qty, line.product_id]);
      }
      insert('order_returns', { order_id: o.id, store_id: req.store.id, order_item_id: line.id, qty: ln.qty, refund: ln.refund, restocked: body.restock ? 1 : 0, reason: body.reason || null, calc_json: JSON.stringify(calc), created_at: now });
    }
    if (o.customer_id && refund) q.run('UPDATE customers SET total_spent=MAX(0,total_spent-?) WHERE id=?', [refund, o.customer_id]);
    insert('order_events', { order_id: o.id, status: o.status, note: `return:${refund}`, created_at: now });
    refreshAfterReturn(o.id);
    return { refund, items: lines, calculation: calc };
  });
  res.status(result.dryRun ? 200 : 201).json(result);
}));

function changeStatus(req) {
  const o = q.get('SELECT * FROM orders WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!o) throw notFound('Order');
  const { status, note: said, reason: given } = z.object({ status: z.enum(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']), note: z.string().trim().max(300).optional(), reason: z.enum(cancelReasonKeys).optional() }).parse(req.body);
  // a reservation's note is a fixed code that other screens read: it is kept as it is
  const reason = status !== 'cancelled' ? null : o.delivery_by === 'pickup' ? ({ unavailable: 'out_of_stock', no_show: 'no_show' }[said] || given) : given;
  const note = reason && o.delivery_by !== 'pickup' ? [CANCEL_REASONS[reason], said].filter(Boolean).join(' — ') : said;
  if (o.delivery_by === 'platform' && PLATFORM_STATUSES.includes(status)) throw badRequest('platform_delivers', 'Twist handles pickup and delivery of this order.');
  if (!(flowFor(o)[o.status] || []).includes(status)) throw badRequest('invalid_transition', 'This status change is not allowed.');
  if (['processing', 'shipped', 'delivered'].includes(status)) assertNoOpenSwap(o.id);
  const feeNeedsRequote = o.delivery_group && (o.delivery_fee_status === 'offered' || o.delivery_fee_status === 'rejected' || (o.delivery_fee_status === 'confirmed' && o.delivery_fee_quote != null));
  tx(() => {
    const now = nowIso();
    q.run('UPDATE orders SET status=?, updated_at=? WHERE id=?', [status, now, o.id]);
    // reservation confirmed by the shop: the shopper's hold time starts now
    if (o.delivery_by === 'pickup' && status === 'confirmed') {
      const hrs = q.val('SELECT reserve_hours FROM stores WHERE id=?', [o.store_id]) || 24;
      q.run('UPDATE orders SET reserve_until=? WHERE id=?', [new Date(Date.now() + hrs * 3600e3).toISOString(), o.id]);
    }
    insert('order_events', { order_id: o.id, status, note: note || null, created_at: now });
    if (status === 'cancelled') {
      // Keep the one-trip courier record attached to a live sub-order if the
      // original group owner is cancelled after dispatch details were entered.
      if (o.delivery_group && (o.courier_cost != null || o.delivery_person_id != null)) {
        const nextOwner = q.get("SELECT id FROM orders WHERE delivery_group=? AND id<>? AND status<>'cancelled' ORDER BY id LIMIT 1", [o.delivery_group, o.id]);
        if (nextOwner) q.run('UPDATE orders SET courier_cost=?, delivery_person_id=? WHERE id=?', [o.courier_cost, o.delivery_person_id, nextOwner.id]);
      }
      // return stock
      for (const i of q.all('SELECT * FROM order_items WHERE order_id=?', [o.id])) {
        if (i.variant_id) q.run('UPDATE variants SET stock=stock+? WHERE id=?', [i.qty, i.variant_id]);
        q.run('UPDATE products SET stock=stock+?, sold_count=MAX(0,sold_count-?) WHERE id=?', [i.qty, i.qty, i.product_id]);
      }
      closeSwapsOnCancel(o.id);
      if (o.customer_id) q.run('UPDATE customers SET orders_count=MAX(0,orders_count-1),total_spent=MAX(0,total_spent-?) WHERE id=?', [o.delivery_group ? o.subtotal - o.discount : o.total, o.customer_id]);
      // If this marketplace sub-order carried the basket's single customer
      // delivery fee, move that fee to a remaining non-free store order.
      if (o.delivery_group && feeNeedsRequote) {
        q.run("UPDATE orders SET delivery_fee_status='pending',delivery_fee_quote=NULL,shipping=0,total=subtotal-discount,updated_at=? WHERE delivery_group=? AND status<>'cancelled'", [now, o.delivery_group]);
      } else if (o.delivery_group) {
        const active = q.all(`SELECT o.id, o.customer_id, o.subtotal, o.shipping, o.total
          FROM orders o
          WHERE o.delivery_group=? AND o.status<>'cancelled' AND o.shipping_free=0 ORDER BY o.id`, [o.delivery_group]);
        const fee = o.shipping || active.reduce((sum, item) => sum + item.shipping, 0);
        const feeOrderId = fee > 0 ? active[0]?.id : undefined;
        for (const item of q.all("SELECT id, customer_id, subtotal, discount, total FROM orders WHERE delivery_group=? AND status<>'cancelled'", [o.delivery_group])) {
          const shipping = item.id === feeOrderId ? fee : 0;
          const total = item.subtotal - (item.discount || 0) + shipping; // keep the offer/coupon discount when the shared fee moves
          if (total !== item.total) {
            q.run('UPDATE orders SET shipping=?, total=? WHERE id=?', [shipping, total, item.id]);
          }
        }
      }
    }
  });
  if (reason) recordReason(o.id, 'cancel', reason, 'shop');
  if (feeNeedsRequote && status === 'cancelled') {
    const notified = new Set();
    for (const item of q.all("SELECT buyer_id,track_token FROM orders WHERE delivery_group=? AND status<>'cancelled'", [o.delivery_group])) if (item.buyer_id && !notified.has(item.buyer_id)) {
      notified.add(item.buyer_id);
      notifyBuyer(item.buyer_id, { kind: 'order', title: 'تغيّر طلب سلة Twist', body: `المحل ألغى الطلب ${o.number}. Twist هتراجع رسوم التوصيل وتبعتلك السعر من جديد قبل إرسال المندوب.`, url: `/track/${item.track_token}` });
    }
    notifyOrderStatus(o.id, status);
  } else notifyOrderStatus(o.id, status);
  if (['confirmed', 'processing', 'shipped', 'cancelled'].includes(status)) { // the Twist team sees what shops do with orders
    const what = { confirmed: 'وافق على الطلب ✅', processing: 'جهّز الطلب 📦', shipped: 'سلّم الطلب للتوصيل 🚚', cancelled: 'لغى الطلب ❌' }[status];
    const who = o.customer_name ? `العميل: ${o.customer_name}` : '';
    const how = o.delivery_by === 'platform' ? 'توصيل Twist' : 'توصيل المحل';
    notifyAdminFcm({ title: `${req.store.name_ar} ${what}`, body: [`طلب رقم ${o.number}`, who, o.total ? `${o.total} ج.م` : '', how].filter(Boolean).join(' · '), url: `/admin/orders/${o.id}`, tag: `a-status-${o.id}-${status}` });
  }
  if (o.delivery_by === 'platform' && status === 'processing') {
    if (o.delivery_group) {
      const batch = q.all("SELECT id, number, status FROM orders WHERE delivery_group=? AND status<>'cancelled'", [o.delivery_group]);
      if (batch.length && batch.every((item) => item.status === 'processing')) {
        for (const item of batch) notifyPlatformDelivery(item.id, item.number);
      }
    } else notifyPlatformDelivery(o.id, o.number);
  }
  return { status, next: ownerNext({ status, delivery_by: o.delivery_by }), reserveUntil: o.delivery_by === 'pickup' ? q.val('SELECT reserve_until FROM orders WHERE id=?', [o.id]) : undefined };
}
r.patch('/orders/:id/status', h((req, res) => res.json(changeStatus(req))));

/** Several orders one step forward (never a cancel): each one follows the same rules as on its own page, and the ones that cannot move are named with the reason. */
r.post('/orders/bulk-status', h((req, res) => {
  const { ids, status } = z.object({ ids: z.array(z.coerce.number().int().positive()).min(1).max(50), status: z.enum(['confirmed', 'processing', 'shipped', 'delivered']) }).parse(req.body);
  const done = []; const skipped = [];
  for (const id of [...new Set(ids)]) {
    try { changeStatus({ params: { id }, store: req.store, body: { status } }); done.push(id); } catch (e) {
      if (!(e instanceof AppError)) throw e;
      skipped.push({ id, number: q.val('SELECT number FROM orders WHERE id=? AND store_id=?', [id, req.store.id]) || null, reason: e.code });
    }
  }
  res.json({ ok: true, done: done.length, ids: done, skipped });
}));

/** «القطعة خلصت»: the shopper picks a replacement from this shop on their order page. DELETE = «لقيتها», the order stays as it was. */
const ownOrder = (req) => { const o = q.get('SELECT * FROM orders WHERE id=? AND store_id=?', [req.params.id, req.store.id]); if (!o) throw notFound('Order'); return o; };
r.post('/orders/:id/items/:itemId/missing', h((req, res) => res.json(reportMissing(ownOrder(req), req.params.itemId, 'shop'))));
r.delete('/orders/:id/items/:itemId/missing', h((req, res) => res.json(withdrawMissing(ownOrder(req), req.params.itemId, 'shop'))));

/** "No delivery person free right now" → hand this one order over to Twist. */
/**
 * The shop trims an order before it ships: lower a line's quantity or remove a line (never add or raise — that needs the buyer's OK).
 * Only a plain order: still pending/confirmed (before anything is handed to a courier), no coupon / offer discount, not part of a multi-shop basket.
 * Stock goes back, the totals are recomputed, the customer's lifetime numbers follow, and the change is written to the order history.
 */
r.patch('/orders/:id/items', h((req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!o) throw notFound('Order');
  const body = z.object({ items: z.array(z.object({ id: z.number().int().positive(), qty: z.number().int().min(0).max(999) })).min(1).max(50) }).parse(req.body);
  if (!['pending', 'confirmed'].includes(o.status)) throw badRequest('order_locked', 'The order can only be edited before it is processed.');
  if (o.delivery_group) throw badRequest('order_not_editable', 'This order is part of a multi-shop basket with a shared delivery fee. Cancel it and let the customer reorder.');
  if (o.coupon_code || (o.discount || 0) > 0 || (o.platform_discount || 0) > 0) throw badRequest('order_has_discount', 'This order has a discount, so its lines cannot be changed. Cancel it and let the customer reorder.');
  const lines = q.all('SELECT * FROM order_items WHERE order_id=? ORDER BY id', [o.id]);
  const byId = new Map(lines.map((l) => [l.id, l]));
  const want = new Map();
  for (const it of body.items) {
    const line = byId.get(it.id);
    if (!line) throw badRequest('unknown_line', 'One of the lines is not in this order.');
    if (it.qty > line.qty) throw badRequest('qty_increase', 'A line quantity can only go down.');
    want.set(it.id, it.qty);
  }
  const next = lines.map((l) => ({ ...l, newQty: want.has(l.id) ? want.get(l.id) : l.qty }));
  if (next.every((l) => l.newQty === l.qty)) return res.json({ ok: true, changed: false });
  assertLinesNotSwapping(next.filter((l) => l.newQty !== l.qty).map((l) => l.id));
  if (next.every((l) => l.newQty === 0)) throw badRequest('empty_order', 'Removing every line is a cancellation — use cancel instead.');
  const subtotal = next.reduce((sum, l) => sum + l.price * l.newQty, 0);
  const total = subtotal - (o.discount || 0) + (o.shipping || 0);
  const notes = [];
  tx(() => {
    const now = nowIso();
    for (const l of next) {
      const diff = l.qty - l.newQty;
      if (!diff) continue;
      if (l.variant_id) q.run('UPDATE variants SET stock=stock+? WHERE id=?', [diff, l.variant_id]);
      if (l.product_id) q.run('UPDATE products SET stock=stock+?, sold_count=MAX(0,sold_count-?) WHERE id=?', [diff, diff, l.product_id]);
      if (l.newQty === 0) q.run('DELETE FROM order_items WHERE id=?', [l.id]); else q.run('UPDATE order_items SET qty=? WHERE id=?', [l.newQty, l.id]);
      notes.push(l.newQty === 0 ? `شال ${l.name_ar}` : `${l.name_ar}: ${l.qty} ← ${l.newQty}`);
    }
    q.run('UPDATE orders SET subtotal=?, total=?, updated_at=? WHERE id=?', [subtotal, total, now, o.id]);
    if (o.customer_id) q.run('UPDATE customers SET total_spent=MAX(0,total_spent-?) WHERE id=?', [Math.max(0, o.total - total), o.customer_id]);
    insert('order_events', { order_id: o.id, status: o.status, note: `تعديل من المحل — ${notes.join('، ')}. الإجمالي ${o.total} ← ${total}`.slice(0, 300), created_at: now });
  });
  if (o.buyer_id) { try { notifyBuyer(o.buyer_id, { kind: 'order', title: `اتعدّل طلبك ${o.number}`, body: `المحل عدّل الطلب (${notes.join('، ')}). الإجمالي الجديد ${total} جنيه.` }); } catch { /* the edit is saved either way */ } }
  res.json({ ok: true, changed: true, subtotal, total });
}));
r.post('/orders/:id/handoff', h((req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!o) throw notFound('Order');
  if (o.delivery_by === 'platform') throw badRequest('already_handed_off', 'This order is already delivered by Twist.');
  if (o.delivery_by === 'pickup') throw badRequest('pickup_order', 'This is an in-store reservation: nothing to deliver.');
  if (!['pending', 'confirmed', 'processing'].includes(o.status)) throw badRequest('invalid_transition', 'This order can no longer be handed over.');
  const now = nowIso();
  tx(() => {
    q.run("UPDATE orders SET delivery_by='platform', handoff_at=?, updated_at=? WHERE id=?", [now, now, o.id]);
    insert('order_events', { order_id: o.id, status: o.status, note: '@handoff', created_at: now });
  });
  notifyPlatformDelivery(o.id, o.number);
  res.json({ deliveryBy: 'platform', handoffAt: now, next: ownerNext({ status: o.status, delivery_by: 'platform' }) });
}));

/** Which branch prepares this order (stores with several branches): the courier collects from that branch. '' = the main address. */
r.patch('/orders/:id/branch', h((req, res) => {
  const { branch } = z.object({ branch: z.string().trim().max(60).default('') }).parse(req.body);
  const o = q.get('SELECT * FROM orders WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!o) throw notFound('Order');
  if (o.delivery_by === 'pickup') throw badRequest('pickup_order', 'This is an in-store reservation.');
  if (['delivered', 'cancelled'].includes(o.status)) throw badRequest('invalid_transition', 'This order is closed.');
  let name = '';
  if (branch) {
    let list = [];
    try { list = JSON.parse(req.store.branches_json || '[]'); } catch { /* none */ }
    if (!Array.isArray(list) || !list.some((b) => b.name === branch)) throw badRequest('unknown_branch', 'This branch does not exist.');
    name = branch;
  }
  q.run('UPDATE orders SET pickup_branch=?, updated_at=? WHERE id=?', [name || null, nowIso(), o.id]);
  res.json({ pickupBranch: name });
}));

/* ---------------------------------------------------------- services (professional photography) */

r.get('/services', h((req, res) => {
  res.json({ items: q.all('SELECT id, type, plan, items_count, preferred_date, phone, notes, status, admin_note, created_at FROM service_requests WHERE store_id=? ORDER BY id DESC LIMIT 30', [req.store.id]) });
}));

r.post('/services', h((req, res) => {
  const body = z.object({
    plan: z.enum(['once', 'monthly']),
    items_count: z.coerce.number().int().min(1).max(5000).optional(),
    preferred_date: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date_invalid')]).optional().nullable(),
    phone: z.union([z.literal(''), z.string().trim().regex(/^01[0125][0-9]{8}$/, 'phone_invalid')]).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
  }).parse(req.body);
  if (q.val("SELECT COUNT(*) FROM service_requests WHERE store_id=? AND status IN ('new','contacted','scheduled')", [req.store.id]) >= 3) {
    throw badRequest('too_many_requests', 'You already have open requests. We will contact you soon.');
  }
  const now = nowIso();
  const id = insert('service_requests', {
    store_id: req.store.id, type: 'photoshoot', plan: body.plan, items_count: body.items_count ?? null, preferred_date: body.preferred_date || null,
    phone: body.phone || req.store.phone || null, notes: body.notes || null, created_at: now, updated_at: now,
  });
  notifyPlatformService(id);
  res.status(201).json({ id });
}));

r.post('/services/design', h((req, res) => {
  const body = z.object({ what: z.enum(['banner', 'cover']), notes: z.string().trim().max(500).optional().nullable() }).parse(req.body);
  const type = `design_${body.what}`;
  if (q.val("SELECT COUNT(*) FROM service_requests WHERE store_id=? AND type=? AND status IN ('new','contacted','scheduled')", [req.store.id, type]) >= 1) {
    throw badRequest('too_many_requests', 'You already have an open request for this. We will contact you soon.');
  }
  const now = nowIso();
  const id = insert('service_requests', {
    store_id: req.store.id, type, plan: 'once', phone: req.store.phone || null, notes: body.notes || null, created_at: now, updated_at: now,
  });
  notifyPlatformService(id);
  res.status(201).json({ id });
}));

/* ---------------------------------------------------------- push notifications */

r.get('/push/key', h((_req, res) => res.json({ key: vapidPublicKey() })));
r.get('/push/status', h((req, res) => res.json({ devices: q.val('SELECT COUNT(*) FROM push_subscriptions WHERE store_id=?', [req.store.id]) })));
r.post('/push/subscribe', h((req, res) => {
  const body = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(300), auth: z.string().max(100) }) }).parse(req.body);
  q.run('DELETE FROM push_subscriptions WHERE endpoint=?', [body.endpoint]);
  insert('push_subscriptions', { user_id: req.user.id, store_id: req.store.id, endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth, user_agent: String(req.headers['user-agent'] || '').slice(0, 200) });
  res.status(201).json({ ok: true });
}));
r.post('/push/unsubscribe', h((req, res) => {
  const { endpoint } = z.object({ endpoint: z.string().max(1000) }).parse(req.body);
  q.run('DELETE FROM push_subscriptions WHERE endpoint=? AND store_id=?', [endpoint, req.store.id]);
  res.json({ ok: true });
}));
r.post('/push/test', h(async (req, res) => res.json(await sendTest(req.store.id))));

/* ---------------------------------------------------------- customers */

r.get('/customers', h((req, res) => {
  const sid = req.store.id;
  const { q: term, sort = 'recent' } = req.query;
  const where = ['store_id=?'];
  const params = [sid];
  if (term) { const like = `%${String(term).slice(0, 60)}%`; where.push('(name LIKE ? OR phone LIKE ? OR city LIKE ?)'); params.push(like, like, like); }
  const seg = segmentSql(String(req.query.segment || ''));
  if (seg) { where.push(seg[0]); params.push(...seg[1]); }
  const order = { recent: 'last_order_at DESC', spent: 'total_spent DESC', orders: 'orders_count DESC', name: 'name ASC' }[sort] || 'last_order_at DESC';
  const limit = clampInt(req.query.limit, 1, 100, 24);
  const page = clampInt(req.query.page, 1, 1000, 1);
  const total = q.val(`SELECT COUNT(*) FROM customers WHERE ${where.join(' AND ')}`, params);
  const rows = q.all(`SELECT * FROM customers WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]);
  const summary = q.get('SELECT COUNT(*) AS total, SUM(orders_count>1) AS repeat, COALESCE(AVG(total_spent),0) AS avg FROM customers WHERE store_id=?', [sid]);
  const notes = notesFor(sid, 'customer', rows.map((c) => c.id));
  res.json({ segments: segmentCounts(sid), items: rows.map((c) => ({ note: notes.get(c.id) || '', id: c.id, name: c.name, phone: c.phone, city: c.city, governorate: c.governorate, orders: c.orders_count, spent: c.total_spent, lastOrderAt: c.last_order_at, since: c.created_at })), total, page, pages: Math.max(1, Math.ceil(total / limit)), summary: { total: summary.total, repeat: summary.repeat || 0, avg: Math.round(summary.avg) } });
}));

r.get('/customers/:id', h((req, res) => {
  const c = q.get('SELECT * FROM customers WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!c) throw notFound('Customer');
  const orders = orderCards(q.all('SELECT * FROM orders WHERE customer_id=? ORDER BY created_at DESC LIMIT 20', [c.id]));
  // what they usually take, so the owner can suggest the right piece
  const lines = q.all("SELECT oi.size, oi.color, oi.qty FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.customer_id=? AND o.status<>'cancelled' AND oi.qty>0", [c.id]);
  const top = (key) => { const m = new Map(); for (const l of lines) if (l[key]) m.set(l[key], (m.get(l[key]) || 0) + l.qty); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k); };
  const cancelled = q.val("SELECT COUNT(*) FROM orders WHERE customer_id=? AND status='cancelled'", [c.id]) || 0;
  res.json({ customer: { note: noteOf(req.store.id, 'customer', c.id), sizes: top('size'), colors: top('color'), cancelled, avg: c.orders_count ? Math.round(c.total_spent / c.orders_count) : 0, id: c.id, name: c.name, phone: c.phone, city: c.city, governorate: c.governorate, address: c.address, orders: c.orders_count, spent: c.total_spent, since: c.created_at, lastOrderAt: c.last_order_at }, orders });
}));

/* ---------------------------------------------------------- categories */

r.get('/categories', h((req, res) => {
  const rows = q.all('SELECT c.* FROM categories c WHERE store_id=? ORDER BY sort, id', [req.store.id]);
  for (const c of rows) { // a platform section also counts every product filed under its department tree
    const depts = c.system ? deptSubtree(c.slug.replace(/-/g, '_')) : [];
    c.count = q.val(`SELECT COUNT(*) FROM products p WHERE p.store_id=? AND p.status<>'archived' AND (p.category_id=?${depts.length ? ` OR p.department IN (${depts.map(() => '?').join(',')})` : ''})`, [req.store.id, c.id, ...depts]);
  }
  res.json({ items: rows.map(serializeCategory), canManageTop: true }); // the store owner controls every section of his own store
}));

function checkCatParent(storeId, parentId, selfId) {
  if (!parentId) return null;
  const p = q.get('SELECT id, parent_id FROM categories WHERE id=? AND store_id=?', [parentId, storeId]);
  if (!p || p.parent_id || p.id === selfId) throw badRequest('invalid_parent', 'Main category not valid.');
  if (selfId && q.val('SELECT 1 FROM categories WHERE parent_id=?', [selfId])) throw badRequest('invalid_parent', 'A category that has sub-categories cannot become a sub-category.');
  return p.id;
}
const catSchema = z.object({ name_ar: z.string().trim().min(1).max(40), name_en: z.string().trim().min(1).max(40), media_id: z.number().int().nullable().optional(), parent_id: z.number().int().nullable().optional() });
/* ---- smart section picker (searchable tree, recent / frequent, suggestions needing confirmation) ---- */
const crNorm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْ]/g, '').replace(/\s+/g, ' ').trim();
const SYN = { عباية: 'abayas', عبايه: 'abayas', كريب: '', طرحه: 'hijab', حجاب: 'hijab', اسدال: 'prayer', فستان: 'dresses', جينز: 'jeans', سنيكرز: 'sneakers', كوتشي: 'sneakers', حذاء: 'shoes', جزمه: 'shoes', شنطه: 'bags', عطر: 'perfume', برفان: 'perfume', مكياج: 'makeup', تيشيرت: 'tshirt', بنطلون: 'pants', بلوزه: 'tops' };
r.get('/category-picker', h((req, res) => {
  const all = listDepartments().filter((d) => d.visibility !== 'hidden');
  const by = new Map(all.map((d) => [d.slug, d]));
  const hasKids = new Set(all.map((d) => d.parent).filter(Boolean));
  const crumb = (d) => { const out = []; for (let c = d, i = 0; c && i < 6; c = by.get(c.parent), i++) out.unshift(c.name); return out; };
  const open = new Set(pickableSections().map((s) => s.slug));
  // self: it has sub-sections and still takes products itself («لانجيري» with «بدلة رقص» under it): the pickers offer it too
  const item = (d) => ({ slug: d.slug, name: d.name, parent: d.parent, leaf: !hasKids.has(d.slug), self: hasKids.has(d.slug) && open.has(d.slug), breadcrumb: crumb(d), profile: d.profile_effective });
  const usage = q.all('SELECT department_slug, uses, last_used_at FROM merchant_category_usage WHERE store_id=?', [req.store.id]).filter((u) => by.has(u.department_slug));
  const recent = [...usage].sort((a, b) => String(b.last_used_at).localeCompare(String(a.last_used_at))).slice(0, 6).map((u) => item(by.get(u.department_slug)));
  const frequent = [...usage].sort((a, b) => b.uses - a.uses).slice(0, 6).map((u) => item(by.get(u.department_slug)));
  const text = crNorm(String(req.query.name || ''));
  let suggestions = [];
  if (text) {
    const toks = text.split(' ').filter((t) => t.length > 1); const hints = toks.map((t) => SYN[t]).filter(Boolean);
    suggestions = all.filter((d) => !hasKids.has(d.slug) || open.has(d.slug)).map((d) => {
      const hay = crNorm(`${d.name.ar} ${d.name.en} ${d.slug.replace(/_/g, ' ')}`);
      let score = 0; for (const t of toks) if (hay.includes(t)) score += 2; for (const x of hints) if (d.slug.includes(x)) score += 3;
      return { d, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map((x) => ({ ...item(x.d), confirm: true }));
  }
  res.json({ departments: all.map(item), recent, frequent, suggestions });
}));
r.post('/category-usage', h((req, res) => {
  const { department } = z.object({ department: z.string().max(31) }).parse(req.body);
  if (!q.get('SELECT 1 FROM departments WHERE slug=? AND active=1', [department])) throw badRequest('invalid_department', 'Unknown section.');
  q.run("INSERT INTO merchant_category_usage (store_id, department_slug, uses, last_used_at) VALUES (?,?,1,datetime('now')) ON CONFLICT(store_id, department_slug) DO UPDATE SET uses=uses+1, last_used_at=datetime('now')", [req.store.id, department]);
  res.status(204).end();
}));
const reqSchema = z.object({ name_ar: z.string().trim().min(2).max(40), name_en: z.string().trim().max(40).optional(), parent: z.string().trim().toLowerCase().nullable().optional(), note: z.string().trim().max(300).optional() });
r.get('/category-requests', h((req, res) => res.json({ requests: q.all('SELECT id, name_ar, name_en, parent_slug, note, status, reason, department_slug, created_at, decided_at FROM category_requests WHERE store_id=? ORDER BY id DESC LIMIT 50', [req.store.id]) })));
r.post('/category-requests', h((req, res) => {
  const d = reqSchema.parse(req.body);
  if (q.val("SELECT COUNT(*) FROM category_requests WHERE store_id=? AND status='pending'", [req.store.id]) >= 10) throw badRequest('too_many_requests', 'You have too many pending requests.');
  if (d.parent && !q.get('SELECT 1 FROM departments WHERE slug=? AND active=1', [d.parent])) throw badRequest('invalid_parent', 'Unknown parent section.');
  // duplicate check: an existing section (same parent or anywhere) with the same name means "use it" instead of a new request
  const dup = q.all('SELECT slug, name_ar, name_en, parent_slug FROM departments WHERE active=1').find((x) => crNorm(x.name_ar) === crNorm(d.name_ar) || (d.name_en && crNorm(x.name_en) === crNorm(d.name_en)));
  if (dup) throw new AppError(409, 'section_exists', 'This section already exists.', { existing: dup.slug });
  if (q.get("SELECT 1 FROM category_requests WHERE store_id=? AND status='pending' AND COALESCE(parent_slug,'')=? AND name_ar=?", [req.store.id, d.parent || '', d.name_ar])) throw badRequest('request_exists', 'You already asked for this section.');
  const id = insert('category_requests', { store_id: req.store.id, requested_by: req.user?.id ?? null, name_ar: d.name_ar, name_en: d.name_en || null, parent_slug: d.parent || null, note: d.note || null });
  notifyPlatformAlert(`طلب قسم جديد «${d.name_ar}» من محل ${req.store.name_ar || req.store.slug}`, { url: '/admin/departments' });
  res.status(201).json({ request: q.get('SELECT * FROM category_requests WHERE id=?', [id]) });
}));
r.post('/categories', h((req, res) => {
  const d = catSchema.parse(req.body);
  // Owners can add their own sections (top-level or under a main one); platform (system) sections stay admin-managed.
  const norm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْ]/g, '').replace(/\s+/g, ' ').trim();
  const mine = q.all('SELECT name_ar, name_en, system FROM categories WHERE store_id=?', [req.store.id]);
  if (!req.adminStore && mine.filter((c) => !c.system).length >= 60) throw badRequest('too_many_sections', 'You reached the maximum number of sections.');
  if (mine.some((c) => norm(c.name_ar) === norm(d.name_ar) || norm(c.name_en) === norm(d.name_en))) throw badRequest('section_exists', 'A section with this name already exists.');
  // Same name (or plural/singular of it: فستان ~ فساتين) as an official section ANYWHERE in the tree = use that one, do not create a duplicate.
  const skelN = (x) => { const n = norm(x).replace(/(^| )ال/g, '$1').replace(/\s+/g, ''); return (n[0] || '') + n.slice(1).replace(/[اويىه]/g, ''); };
  const mineKey = [skelN(d.name_ar), skelN(d.name_en)].filter((k) => k.length >= 2);
  if (mineKey.length) {
    const hit = q.all('SELECT slug, name_ar, name_en, parent_slug FROM departments WHERE active=1').find((x) => mineKey.includes(skelN(x.name_ar)) || mineKey.includes(skelN(x.name_en)));
    if (hit && !req.adminStore) {
      // an official section this owner removed earlier: adding it again just brings it back
      const catSlug = hit.slug.replace(/_/g, '-');
      if (q.get('SELECT 1 AS x FROM store_hidden_sections WHERE store_id=? AND slug=?', [req.store.id, catSlug])) {
        q.run('DELETE FROM store_hidden_sections WHERE store_id=? AND slug=?', [req.store.id, catSlug]);
        ensureDeptCategories(req.store.id, [hit.slug]);
        const back = q.get('SELECT * FROM categories WHERE store_id=? AND slug=?', [req.store.id, catSlug]);
        if (back) { invalidateModaCatalogue(); return res.status(201).json({ category: serializeCategory({ ...back, count: 0 }), pending: false, restored: true }); }
      }
    }
    if (hit && !req.adminStore) throw new AppError(409, 'section_exists', 'This section already exists.', { existing: hit.slug, existing_name: hit.name_ar });
  }
  const parentId = checkCatParent(req.store.id, d.parent_id, null);
  // The section shows in this store right away. It is also filed as a REQUEST for a platform department: it only reaches the marketplace
  // (strip, search filters, store listing) once the platform admin accepts it. Same name under the same parent = one shared request/department.
  let official = false;
  const created = tx(() => {
    const parentCat = parentId ? q.get('SELECT slug FROM categories WHERE id=?', [parentId]) : null;
    let parentDept = parentCat ? parentCat.slug.replace(/-/g, '_') : null;
    if (parentDept && (!q.get('SELECT 1 AS x FROM departments WHERE slug=?', [parentDept]) || deptAncestors(parentDept).length >= 2)) parentDept = null;
    const cands = q.all('SELECT slug, name_ar, active FROM departments WHERE COALESCE(parent_slug, \'\')=?', [parentDept || '']).filter((x) => norm(x.name_ar) === norm(d.name_ar));
    const same = cands.find((x) => x.active) || cands.find((x) => /^c\d+_/.test(x.slug));
    let deptSlug = same?.slug;
    official = !!same?.active;
    if (!deptSlug) {
      // readable URL (/c/c5_summer_dresses) instead of an opaque timestamp: the English name becomes the slug; fall back to the timestamp only if it has no latin letters
      const en = String(d.name_en || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
      deptSlug = en ? `c${req.store.id}_${en}` : `c${req.store.id}_${Date.now().toString(36)}`;
      if (q.get('SELECT 1 AS x FROM departments WHERE slug=?', [deptSlug])) deptSlug = `${deptSlug}_${Date.now().toString(36).slice(-4)}`;
      insert('departments', { slug: deptSlug, name_ar: d.name_ar, name_en: d.name_en, sizes_json: '[]', sort: (q.val('SELECT COALESCE(MAX(sort),0)+1 FROM departments') || 1), active: 0, parent_slug: parentDept });
    }
    const slug = deptSlug.replace(/_/g, '-');
    if (q.get('SELECT id FROM categories WHERE store_id=? AND slug=?', [req.store.id, slug])) throw badRequest('section_exists', 'A section with this name already exists.');
    if (official) { // that department already exists on the platform: the store simply starts selling in it
      const have = decodeDepartments(q.val('SELECT departments FROM stores WHERE id=?', [req.store.id]));
      if (!have.includes(deptSlug)) q.run('UPDATE stores SET departments=? WHERE id=?', [encodeDepartments([...have, deptSlug]), req.store.id]);
    }
    const sort = (q.val('SELECT MAX(sort) FROM categories WHERE store_id=?', [req.store.id]) || 0) + 1;
    return insert('categories', { store_id: req.store.id, slug, name_ar: d.name_ar, name_en: d.name_en, media_id: d.media_id ?? null, parent_id: parentId, sort });
  });
  if (!official) notifyPlatformAlert(`طلب قسم جديد «${d.name_ar}» من محل ${req.store.name_ar || req.store.slug}`, { url: '/admin/departments' });
  invalidateModaCatalogue();
  res.status(201).json({ category: serializeCategory({ ...q.get('SELECT * FROM categories WHERE id=?', [created]), count: 0 }), pending: !official });
}));
r.put('/categories/:id', h((req, res) => {
  const c = q.get('SELECT * FROM categories WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!c) throw notFound('Category');
  const d = catSchema.parse(req.body);
  let parentId;
  if (d.parent_id !== undefined) parentId = checkCatParent(req.store.id, d.parent_id, c.id);
  update('categories', c.id, { name_ar: d.name_ar, name_en: d.name_en, media_id: d.media_id === undefined ? undefined : d.media_id, parent_id: parentId });
  res.json({ category: serializeCategory(q.get('SELECT * FROM categories WHERE id=?', [c.id])) });
}));
r.put('/categories-order', h((req, res) => {
  const ids = z.array(z.number().int()).parse(req.body.ids);
  tx(() => ids.forEach((id, i) => q.run('UPDATE categories SET sort=? WHERE id=? AND store_id=?', [i, id, req.store.id])));
  res.status(204).end();
}));
r.delete('/categories/:id', h((req, res) => {
  const cur = q.get('SELECT parent_id, system, slug FROM categories WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (cur?.system) q.run('INSERT OR IGNORE INTO store_hidden_sections (store_id, slug) VALUES (?,?)', [req.store.id, cur.slug]); // removed from THIS store only; the platform department is untouched
  q.run('UPDATE categories SET parent_id=NULL WHERE parent_id=? AND store_id=?', [req.params.id, req.store.id]);
  q.run('DELETE FROM categories WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  res.status(204).end();
}));

/* ---------------------------------------------------------- offers */

const offerSchema = z.object({
  type: z.enum(['percentage', 'fixed', 'free_shipping']),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,20}$/, 'code_invalid'),
  title_ar: z.string().trim().min(2).max(60), title_en: z.string().trim().min(2).max(60),
  value: z.coerce.number().int().min(0).max(100000).default(0),
  min_subtotal: z.coerce.number().int().min(0).max(1000000).default(0),
  starts_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  ends_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  usage_limit: z.coerce.number().int().min(1).nullable().optional(),
  active: z.boolean().default(true),
}).refine((d) => d.type !== 'percentage' || (d.value >= 1 && d.value <= 90), { message: 'percent_range', path: ['value'] })
  .refine((d) => d.type !== 'fixed' || d.value >= 1, { message: 'value_required', path: ['value'] })
  .refine((d) => !d.starts_at || !d.ends_at || d.ends_at >= d.starts_at, { message: 'end_before_start', path: ['ends_at'] });

r.get('/offers', h((req, res) => {
  // what each coupon brought (cancelled orders do not count)
  const couponSales = new Map(q.all("SELECT UPPER(coupon_code) AS code, COUNT(*) AS orders, COALESCE(SUM(subtotal-discount),0) AS sales, COALESCE(SUM(discount),0) AS discount FROM orders WHERE store_id=? AND coupon_code IS NOT NULL AND coupon_code<>'' AND status<>'cancelled' GROUP BY UPPER(coupon_code)", [req.store.id]).map(({ code, ...x }) => [code, x]));
  res.json({ items: q.all('SELECT * FROM offers WHERE store_id=? ORDER BY active DESC, created_at DESC', [req.store.id]).map((o) => ({ ...serializeOffer(o), sales: couponSales.get(String(o.code || '').toUpperCase()) || { orders: 0, sales: 0, discount: 0 } })) });
}));
r.post('/offers', h((req, res) => {
  const d = offerSchema.parse(req.body);
  if (q.val('SELECT id FROM offers WHERE store_id=? AND UPPER(code)=?', [req.store.id, d.code])) throw new AppError(422, 'validation_failed', 'Code already used', { code: 'code_taken' });
  const id = insert('offers', { ...d, active: d.active ? 1 : 0, store_id: req.store.id });
  if (d.active) notifyFollowers(req.store.id, { kind: 'offer', title: `عرض جديد من ${req.store.name_ar}`, body: d.title_ar });
  res.status(201).json({ offer: serializeOffer(q.get('SELECT * FROM offers WHERE id=?', [id])) });
}));
r.put('/offers/:id', h((req, res) => {
  const o = q.get('SELECT * FROM offers WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!o) throw notFound('Offer');
  const d = offerSchema.parse(req.body);
  if (q.val('SELECT id FROM offers WHERE store_id=? AND UPPER(code)=? AND id<>?', [req.store.id, d.code, o.id])) throw new AppError(422, 'validation_failed', 'Code already used', { code: 'code_taken' });
  update('offers', o.id, { ...d, active: d.active ? 1 : 0, starts_at: d.starts_at ?? null, ends_at: d.ends_at ?? null, usage_limit: d.usage_limit ?? null });
  res.json({ offer: serializeOffer(q.get('SELECT * FROM offers WHERE id=?', [o.id])) });
}));
r.patch('/offers/:id', h((req, res) => {
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  q.run('UPDATE offers SET active=? WHERE id=? AND store_id=?', [active ? 1 : 0, req.params.id, req.store.id]);
  res.json({ active });
}));
r.delete('/offers/:id', h((req, res) => {
  q.run('DELETE FROM offers WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  res.status(204).end();
}));

/* ---------------------------------------------------------- banners */

const bannerSchema = z.object({
  media_id: z.number().int(), mobile_media_id: z.number().int().nullable().optional(),
  eyebrow_ar: z.string().trim().max(40).optional().default(''), eyebrow_en: z.string().trim().max(40).optional().default(''),
  title_ar: z.string().trim().max(80).optional().default(''), title_en: z.string().trim().max(80).optional().default(''),
  subtitle_ar: z.string().trim().max(160).optional().default(''), subtitle_en: z.string().trim().max(160).optional().default(''),
  cta_ar: z.string().trim().max(30).optional().default(''), cta_en: z.string().trim().max(30).optional().default(''),
  link: z.string().trim().max(200).optional().default('/shop').refine((v) => !v || (v.startsWith('/') && !v.startsWith('//') && !v.includes('\\')) || /^https:\/\//i.test(v), 'bad_url'),
  align: z.enum(['start', 'center', 'end']).default('start'),
  tone: z.enum(['dark', 'light']).default('dark'),
  mirror_rtl: z.boolean().default(false).transform(Number),
  fit: z.enum(['contain', 'cover']).default('contain'), focus: z.enum(['top', 'center', 'bottom']).default('center'), height: z.enum(['auto', 'short', 'normal', 'tall']).default('normal'),
  text_color: z.string().trim().regex(/^(#[0-9a-fA-F]{6})?$/).default(''), font: z.enum(['', 'cairo', 'tajawal', 'almarai', 'el_messiri', 'reem_kufi', 'lalezar']).default(''),
  active: z.boolean().default(true),
});

const bannersOut = (sid) => {
  const rows = q.all('SELECT * FROM banners WHERE store_id=? ORDER BY position, id', [sid]);
  const m = mediaMap(rows.flatMap((b) => [b.media_id, b.mobile_media_id]));
  return rows.map((b) => serializeBanner(b, m));
};
r.get('/banners', h((req, res) => res.json({ items: bannersOut(req.store.id) })));
r.post('/banners', h((req, res) => {
  const d = bannerSchema.parse(req.body);
  const position = (q.val('SELECT MAX(position) FROM banners WHERE store_id=?', [req.store.id]) ?? -1) + 1;
  insert('banners', { ...d, active: d.active ? 1 : 0, store_id: req.store.id, position });
  q.run('UPDATE media SET attached=1 WHERE id IN (?,?)', [d.media_id, d.mobile_media_id || 0]);
  res.status(201).json({ items: bannersOut(req.store.id) });
}));
r.put('/banners/:id', h((req, res) => {
  const b = q.get('SELECT * FROM banners WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  if (!b) throw notFound('Banner');
  const d = bannerSchema.parse(req.body);
  update('banners', b.id, { ...d, active: d.active ? 1 : 0, mobile_media_id: d.mobile_media_id ?? null });
  res.json({ items: bannersOut(req.store.id) });
}));
r.put('/banners-order', h((req, res) => {
  const ids = z.array(z.number().int()).parse(req.body.ids);
  tx(() => ids.forEach((id, i) => q.run('UPDATE banners SET position=? WHERE id=? AND store_id=?', [i, id, req.store.id])));
  res.json({ items: bannersOut(req.store.id) });
}));
r.delete('/banners/:id', h((req, res) => {
  q.run('DELETE FROM banners WHERE id=? AND store_id=?', [req.params.id, req.store.id]);
  res.json({ items: bannersOut(req.store.id) });
}));

// ---- ستوري المحل (بتظهر في الصفحة الرئيسية وبتختفي بعد 24 ساعة)
const storyUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 1 } });
const storyPayload = (storeId) => ({ items: ownStories(storeId), max: STORY_MAX_ACTIVE, ttlHours: STORY_TTL_HOURS, allowed: storiesAllowed(storeId), video: { maxSeconds: VIDEO_MAX_SECONDS, maxMb: Math.round(VIDEO_MAX_BYTES / 1048576) } });
const needStories = (req) => { if (!storiesAllowed(req.store.id)) throw new AppError(403, 'stories_disabled', 'Stories are not enabled for your store. Contact Twist support.'); };

r.get('/stories', h((req, res) => { res.json(storyPayload(req.store.id)); }));

r.post('/stories', storyUpload.single('file'), h(async (req, res) => {
  needStories(req);
  checkRateLimit(`owner:story:${req.store.id}`, { max: 20, windowMs: 60 * 60e3, code: 'rate_limited', message: 'Too many stories. Please wait a while.' });
  if (activeCount(req.store.id) >= STORY_MAX_ACTIVE) throw badRequest('story_limit', `You can have ${STORY_MAX_ACTIVE} active stories at a time.`);
  const limitMsg = `You can have ${STORY_MAX_ACTIVE} active stories at a time.`;
  let productIds = [];
  try { productIds = JSON.parse(req.body?.productIds || '[]'); } catch { throw badRequest('invalid_product', 'Choose your products from the list.'); }
  const cta = req.body?.ctaKind ? { kind: String(req.body.ctaKind), slug: req.body.ctaCategory, label: req.body.ctaLabel } : null;
  const common = { storeId: req.store.id, caption: req.body?.caption, bg: req.body?.bg, productIds, cta };
  const fail = async (out, cleanup) => {
    if (cleanup) await cleanup();
    const map = { product: ['invalid_product', 'Choose your own active products.'], category: ['invalid_category', 'Choose one of your sections.'], empty: ['story_empty', 'Write some text or add a photo or video.'] };
    const [code, msg] = map[out.error] || ['story_limit', limitMsg];
    throw badRequest(code, msg);
  };
  if (!req.file) { // نص بس (زي ستوري الفيسبوك النصي)
    const out = addStory(common);
    if (out.error) await fail(out);
    return res.status(201).json(storyPayload(req.store.id));
  }
  if (looksLikeVideo(req.file.buffer)) {
    let video;
    try { video = await saveStoryVideo(req.file.buffer, req.store.id); } catch (e) { throw badRequest(e.code || 'video_failed', e.message); }
    const out = addStory({ ...common, video });
    if (out.error) await fail(out, () => deleteStoryVideo({ video_key: video.key, poster_key: video.posterKey, video_remote: video.remote ? 1 : 0 }));
    return res.status(201).json(storyPayload(req.store.id));
  }
  const m = await processImage(req.file.buffer, { storeId: req.store.id, kind: 'banner' });
  q.run('UPDATE media SET attached=1 WHERE id=?', [m.id]);
  const out = addStory({ ...common, mediaId: m.id });
  if (out.error) await fail(out, () => deleteMedia(m));
  res.status(201).json(storyPayload(req.store.id));
}));

r.delete('/stories/:id', h(async (req, res) => {
  if (!(await removeStory(req.store.id, Number(req.params.id)))) throw notFound('Story');
  res.json(storyPayload(req.store.id));
}));

export default r;
