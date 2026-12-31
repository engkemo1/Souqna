/** Shop join requests (inside the admin router: behind the admin key + session). A new shop signs up by itself and waits: it is hidden from shoppers and cannot add anything (lib/store-gate.js) until it is approved here. */
import { Router } from 'express';
import { z } from 'zod';
import { h, AppError } from '../lib/errors.js';
import { q } from '../db/index.js';
import { mediaMap } from '../lib/media.js';
import { storeHours } from '../lib/hours.js';
import { applicationOf, approveStore, missingOf, rejectStore } from '../lib/store-applications.js';

const r = Router();

r.get('/applications', h((req, res) => {
  const want = String(req.query.status || 'pending');
  const list = want === 'all' ? ['pending', 'rejected'] : [want === 'rejected' ? 'rejected' : 'pending'];
  const rows = q.all(`SELECT s.id, s.slug, s.name_ar, s.phone, s.city, s.address_ar, s.instagram, s.facebook, s.tiktok, s.map_url, s.logo_media_id, s.hours_json, s.opens_at, s.closes_at, s.day_off, s.status, s.review_note, s.applied_at, s.created_at, s.application_json,
      u.name AS owner_name, u.email AS owner_email,
      (SELECT COUNT(*) FROM products p WHERE p.store_id=s.id) AS products
    FROM stores s JOIN users u ON u.id=s.owner_id
    WHERE s.status IN (${list.map(() => '?').join(',')})
    ORDER BY COALESCE(s.applied_at, s.created_at) DESC LIMIT 300`, list);
  const logos = mediaMap(rows.map((s) => s.logo_media_id));
  res.json({
    counts: { pending: q.val("SELECT COUNT(*) FROM stores WHERE status='pending'") || 0, rejected: q.val("SELECT COUNT(*) FROM stores WHERE status='rejected'") || 0 },
    items: rows.map((s) => {
      const a = applicationOf(s);
      return {
        id: s.id, slug: s.slug, name: s.name_ar, phone: s.phone, city: s.city, address: s.address_ar, instagram: a.page || s.instagram,
        owner: s.owner_name, email: s.owner_email, products: s.products, status: s.status, reviewNote: s.review_note,
        kind: a.kind || null, note: a.note || null, times: Number(a.times) || 1, lastReason: a.lastReason || null,
        sellsFrom: a.sellsFrom || null, pieces: a.pieces || null, phone2: a.phone2 || null, mapUrl: s.map_url || null, hours: storeHours(s), logo: logos.get(s.logo_media_id) || null, missing: missingOf(s, a), appliedAt: s.applied_at || s.created_at,
      };
    }),
  });
}));

function load(id) {
  const s = q.get('SELECT id, name_ar, status FROM stores WHERE id=?', [id]);
  if (!s) throw new AppError(404, 'not_found', 'المحل مش موجود');
  if (!['pending', 'rejected'].includes(s.status)) throw new AppError(409, 'bad_state', 'الطلب ده اتراجع قبل كده');
  return s;
}

r.post('/applications/:id/approve', h((req, res) => {
  const s = load(Number(req.params.id));
  res.json({ ok: true, status: 'active', message: approveStore(s.id) });
}));

r.post('/applications/:id/reject', h((req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(3, 'required').max(300) }).parse(req.body || {});
  const s = load(Number(req.params.id));
  res.json({ ok: true, status: 'rejected', message: rejectStore(s.id, reason) });
}));

export default r;
