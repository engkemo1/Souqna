/** Shop sign-up requests (inside the admin router: behind the admin key + session). A new shop signs up by itself, can set up its catalogue, but stays hidden from shoppers (status 'pending') until approved here. */
import { Router } from 'express';
import { z } from 'zod';
import { h, AppError } from '../lib/errors.js';
import { q, update } from '../db/index.js';
import { notifyStore } from '../lib/push.js';

const r = Router();
const json = (s) => { try { return JSON.parse(s || '{}') || {}; } catch { return {}; } };

r.get('/applications', h((req, res) => {
  const want = String(req.query.status || 'pending');
  const list = want === 'all' ? ['pending', 'rejected'] : [want === 'rejected' ? 'rejected' : 'pending'];
  const rows = q.all(`SELECT s.id, s.slug, s.name_ar, s.phone, s.city, s.address_ar, s.instagram, s.status, s.review_note, s.applied_at, s.created_at, s.application_json,
      u.name AS owner_name, u.email AS owner_email,
      (SELECT COUNT(*) FROM products p WHERE p.store_id=s.id) AS products
    FROM stores s JOIN users u ON u.id=s.owner_id
    WHERE s.status IN (${list.map(() => '?').join(',')})
    ORDER BY COALESCE(s.applied_at, s.created_at) DESC LIMIT 300`, list);
  res.json({
    counts: { pending: q.val("SELECT COUNT(*) FROM stores WHERE status='pending'") || 0, rejected: q.val("SELECT COUNT(*) FROM stores WHERE status='rejected'") || 0 },
    items: rows.map((s) => ({
      id: s.id, slug: s.slug, name: s.name_ar, phone: s.phone, city: s.city, address: s.address_ar, instagram: s.instagram,
      owner: s.owner_name, email: s.owner_email, products: s.products, status: s.status, reviewNote: s.review_note,
      kind: json(s.application_json).kind || null, appliedAt: s.applied_at || s.created_at,
    })),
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
  update('stores', s.id, { status: 'active', review_note: null });
  notifyStore(s.id, { title: 'محلك اتفعّل 🎉', body: 'مبروك! محلك دلوقتي ظاهر للزباين على Twist. ضيف منتجاتك واستقبل أول طلب.', url: '/dashboard', tag: 'store-approved' });
  res.json({ ok: true, status: 'active' });
}));

r.post('/applications/:id/reject', h((req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(3, 'required').max(300) }).parse(req.body || {});
  const s = load(Number(req.params.id));
  update('stores', s.id, { status: 'rejected', review_note: reason });
  notifyStore(s.id, { title: 'طلب محلك محتاج تعديل', body: reason, url: '/dashboard', tag: 'store-rejected' });
  res.json({ ok: true, status: 'rejected' });
}));

export default r;
