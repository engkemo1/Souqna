/** The shop's own join request: where it stands, complete or fix it (all at once, or one small step at a time), and send it again after a rejection. Mounted inside the owner router. */
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { h, AppError } from '../lib/errors.js';
import { q, update } from '../db/index.js';
import { config } from '../config.js';
import { isWaiting } from '../lib/store-gate.js';
import { applicationOf, missingOf, pageColumns, PIECES, SELLS_FROM } from '../lib/store-applications.js';
import { storeHours } from '../lib/hours.js';
import { normPhone } from '../lib/phone.js';
import { deleteMedia, getMedia, mediaMap, processImage } from '../lib/media.js';
import { notifyPlatformAlert } from '../lib/whatsapp.js';
import { checkRateLimit } from '../lib/rate-limit.js';

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 } });

const view = (s) => {
  const a = applicationOf(s); const owner = q.get('SELECT name, email FROM users WHERE id=?', [s.owner_id]); const hours = storeHours(s);
  return {
    status: s.status, reviewNote: s.review_note || null, appliedAt: s.applied_at || s.created_at, times: Number(a.times) || 1,
    owner: owner?.name || '', phone: s.phone, storeName: s.name_ar, kind: a.kind || '', city: s.city || '', address: s.address_ar || '', instagram: a.page || s.instagram || s.facebook || s.tiktok || '', note: a.note || '',
    login: String(owner?.email || '').replace(/@twist\.com$/, ''), // what to type at the sign-in
    sellsFrom: a.sellsFrom || '', pieces: a.pieces || '', phone2: a.phone2 || '', mapUrl: s.map_url || '',
    hours: hours ? { open: hours.open, close: hours.close, off: hours.dayOff ?? null } : null,
    logo: mediaMap([s.logo_media_id]).get(s.logo_media_id) || null, missing: missingOf(s, a),
  };
};
const fresh = (id) => view(q.get('SELECT * FROM stores WHERE id=?', [id]));

/** Only the owner, and only while the request is open. */
function openRequest(req) {
  if (req.staffPerm) throw new AppError(403, 'staff_forbidden', 'This account is not allowed to do that. Ask the store owner.');
  if (!isWaiting(req.store)) throw new AppError(409, 'already_approved', 'محلك متوافق عليه بالفعل. عدّل بياناتك من الإعدادات.');
  return req.store;
}

r.get('/application', h((req, res) => res.json(view(req.store))));

const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time_invalid');
const body = z.object({
  store_name: z.string().trim().min(2, 'required').max(60).optional(),
  kind: z.string().trim().max(200).optional(), // one or more, joined with «، »
  pieces: z.enum(PIECES).or(z.literal('')).optional(),
  sells_from: z.enum(SELLS_FROM).or(z.literal('')).optional(),
  city: z.string().trim().max(40).optional(),
  address: z.string().trim().max(200).optional(),
  map_url: z.string().trim().max(400).refine((u) => !u || /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(u), 'map_url_invalid').optional(),
  hours: z.object({ open: hm, close: hm, off: z.number().int().min(0).max(6).nullable().optional() }).nullable().optional(),
  instagram: z.string().trim().max(400).optional(),
  phone2: z.string().trim().max(30).transform((v) => (v ? normPhone(v) : '')).refine((p) => !p || /^0\d{8,10}$/.test(p), 'phone_invalid').optional(),
  note: z.string().trim().max(400).optional(),
});

/** Only what was sent is changed, so each step saves by itself. After a rejection a save sends the request again. */
r.put('/application', h((req, res) => {
  const s = openRequest(req); const d = body.parse(req.body || {});
  checkRateLimit(`application:${s.id}`, { max: 40, windowMs: 60 * 60e3 });
  if (d.store_name && q.get('SELECT 1 AS x FROM stores WHERE id<>? AND (lower(name_ar)=lower(?) OR lower(name_en)=lower(?))', [s.id, d.store_name, d.store_name])) {
    throw new AppError(422, 'validation_failed', 'فيه محل بنفس الاسم ده.', { store_name: 'name_taken' });
  }
  const again = s.status === 'rejected'; const old = applicationOf(s);
  const app = { ...old, kind: d.kind ?? old.kind ?? null, note: d.note ?? old.note ?? null, pieces: d.pieces ?? old.pieces ?? null, sellsFrom: d.sells_from ?? old.sellsFrom ?? null, phone2: d.phone2 ?? old.phone2 ?? null, page: d.instagram ?? old.page ?? null };
  if (again) { app.times = (Number(old.times) || 1) + 1; app.lastReason = s.review_note || null; }
  const set = { application_json: JSON.stringify(app) };
  if (d.store_name) { set.name_ar = d.store_name; if (s.name_en === s.name_ar) set.name_en = d.store_name; }
  if (d.city) set.city = d.city;
  if (d.address !== undefined) set.address_ar = d.address || null;
  if (d.instagram !== undefined) Object.assign(set, pageColumns(d.instagram));
  if (d.map_url !== undefined) set.map_url = d.map_url || null;
  if (d.hours !== undefined) {
    const v = d.hours; const off = v?.off ?? null;
    Object.assign(set, v ? {
      hours_json: JSON.stringify({ days: Array.from({ length: 7 }, (_, i) => (i === off ? { closed: true, shifts: [] } : { closed: false, shifts: [{ open: v.open, close: v.close }] })), holidays: [] }),
      opens_at: v.open, closes_at: v.close, day_off: off,
    } : { hours_json: null, opens_at: null, closes_at: null, day_off: null });
  }
  if (d.sells_from && d.sells_from !== 'street') Object.assign(set, { map_url: null, hours_json: null, opens_at: null, closes_at: null, day_off: null }); // nobody visits a home or a page: its place is never put on a public map
  if (again) Object.assign(set, { status: 'pending', review_note: null, applied_at: new Date().toISOString() });
  update('stores', s.id, set);
  if (again) notifyPlatformAlert(`محل عدّل طلبه وبعته تاني 🏪\n${set.name_ar || s.name_ar} · ${s.phone}. افتح «طلبات الانضمام» وراجعه.`, { url: '/admin/applications' });
  res.json(fresh(s.id));
}));

/** The logo, or a photo of the shop's front: ready on its page from the first day. */
r.post('/application/logo', upload.single('file'), h(async (req, res) => {
  const s = openRequest(req);
  if (!req.file) throw new AppError(400, 'no_file', 'اختار صورة الأول.');
  checkRateLimit(`application-logo:${s.id}`, { max: 10, windowMs: 60 * 60e3 });
  const m = await processImage(req.file.buffer, { storeId: s.id, kind: 'logo' }); const old = getMedia(s.logo_media_id);
  q.run('UPDATE stores SET logo_media_id=? WHERE id=?', [m.id, s.id]);
  q.run('UPDATE media SET attached=1 WHERE id=?', [m.id]);
  if (old) await deleteMedia(old);
  res.json(fresh(s.id));
}));

export default r;
