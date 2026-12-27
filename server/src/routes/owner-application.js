/** The shop's own join request: where it stands, complete or fix it, and send it again after a rejection. Mounted inside the owner router. */
import { Router } from 'express';
import { z } from 'zod';
import { h, AppError } from '../lib/errors.js';
import { q, update } from '../db/index.js';
import { isWaiting } from '../lib/store-gate.js';
import { applicationOf } from '../lib/store-applications.js';
import { notifyPlatformAlert } from '../lib/whatsapp.js';
import { checkRateLimit } from '../lib/rate-limit.js';

const r = Router();

const view = (s, owner) => {
  const a = applicationOf(s);
  return {
    status: s.status, reviewNote: s.review_note || null, appliedAt: s.applied_at || s.created_at, times: Number(a.times) || 1,
    owner: owner?.name || '', phone: s.phone, storeName: s.name_ar, kind: a.kind || '', city: s.city || '', address: s.address_ar || '', instagram: s.instagram || '', note: a.note || '',
  };
};
const ownerOf = (s) => q.get('SELECT name FROM users WHERE id=?', [s.owner_id]);

r.get('/application', h((req, res) => res.json(view(req.store, ownerOf(req.store)))));

r.put('/application', h((req, res) => {
  if (req.staffPerm) throw new AppError(403, 'staff_forbidden', 'This account is not allowed to do that. Ask the store owner.');
  const s = req.store;
  if (!isWaiting(s)) throw new AppError(409, 'already_approved', 'محلك متوافق عليه بالفعل. عدّل بياناتك من الإعدادات.');
  const d = z.object({
    store_name: z.string().trim().min(2, 'required').max(60),
    kind: z.string().trim().max(60).optional(),
    city: z.string().trim().max(40).optional(),
    address: z.string().trim().max(200).optional(),
    instagram: z.string().trim().max(120).optional(),
    note: z.string().trim().max(400).optional(),
  }).parse(req.body || {});
  checkRateLimit(`application:${s.id}`, { max: 10, windowMs: 60 * 60e3 });
  if (q.get('SELECT 1 AS x FROM stores WHERE id<>? AND (lower(name_ar)=lower(?) OR lower(name_en)=lower(?))', [s.id, d.store_name, d.store_name])) {
    throw new AppError(422, 'validation_failed', 'فيه محل بنفس الاسم ده.', { store_name: 'name_taken' });
  }
  const again = s.status === 'rejected';
  const old = applicationOf(s);
  const app = { ...old, kind: d.kind ?? old.kind ?? null, note: d.note ?? old.note ?? null };
  if (again) { app.times = (Number(old.times) || 1) + 1; app.lastReason = s.review_note || null; }
  update('stores', s.id, {
    name_ar: d.store_name, name_en: s.name_en === s.name_ar ? d.store_name : s.name_en,
    city: d.city || s.city, address_ar: d.address ?? s.address_ar, instagram: d.instagram ?? s.instagram,
    application_json: JSON.stringify(app),
    ...(again ? { status: 'pending', review_note: null, applied_at: new Date().toISOString() } : {}),
  });
  if (again) notifyPlatformAlert(`محل عدّل طلبه وبعته تاني 🏪\n${d.store_name} · ${s.phone}. افتح «طلبات الانضمام» وراجعه.`, { url: '/admin/applications' });
  const fresh = q.get('SELECT * FROM stores WHERE id=?', [s.id]);
  res.json(view(fresh, ownerOf(fresh)));
}));

export default r;
