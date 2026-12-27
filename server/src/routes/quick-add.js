/** Routes of «الإضافة السريعة» (lib/quick-add.js). The product itself is saved by the normal POST /owner/products, with its normal checks and review. */
import { Router } from 'express';
import { z } from 'zod';
import { q, tx, update } from '../db/index.js';
import { h, notFound, badRequest } from '../lib/errors.js';
import { MODES, quickAddDone, quickAddIds, quickAddInfo, quickAddOn, quickAddOpened, quickAddReport, saveQuickAddSettings, sectionForName, nameTaken } from '../lib/quick-add.js';
import { notifyBackInStock } from '../lib/buyers.js';
import { looksOf } from '../lib/product-colors.js';
import { invalidateModaCatalogue } from '../lib/stylist.js';

/** Mounted inside routes/owner.js, after its sign-in and staff checks. Under /products so staff who may add products reach it too. */
export const ownerQuickAdd = Router();
const own = (req, id) => { const p = q.get('SELECT * FROM products WHERE id=? AND store_id=?', [id, req.store.id]); if (!p) throw notFound('Product'); return p; };

/** The platform's own team has it for every shop it manages; the switch is for the shops themselves. */
const openFor = (req) => !!req.adminStore || quickAddOn(req.store.id);

ownerQuickAdd.get('/products/quick-add', h((req, res) => res.json(openFor(req) ? { ...quickAddInfo(req.store), enabled: true } : { enabled: false })));
/** one light question for the menus: show the button or not */
ownerQuickAdd.get('/products/quick-add/on', h((req, res) => res.json({ enabled: openFor(req) })));
ownerQuickAdd.get('/products/quick-add/recent', h((req, res) => {
  const ids = quickAddIds(req.store.id);
  const rows = ids.map((id) => q.get("SELECT * FROM products WHERE id=? AND store_id=? AND status<>'archived'", [id, req.store.id])).filter(Boolean);
  const looks = looksOf(rows, 1);
  res.json({ items: rows.map((p) => ({ id: p.id, slug: p.slug, name: p.name_ar, price: p.price, status: p.status, image: looks.get(p.id)?.photos[0] || null, soldOut: !!p.track_stock && p.stock <= 0, counted: !!p.track_stock && p.stock > 0 })) });
}));
ownerQuickAdd.get('/products/quick-add/check', h((req, res) => { const name = String(req.query.name || '').slice(0, 120); res.json({ better: sectionForName(req.store.id, name, String(req.query.department || '')), taken: nameTaken(req.store.id, name) }); }));
ownerQuickAdd.post('/products/quick-add/opened', h((req, res) => { if (!req.adminStore && quickAddOn(req.store.id)) quickAddOpened(req.store.id); res.status(204).end(); }));
ownerQuickAdd.post('/products/quick-add/done', h((req, res) => {
  const b = z.object({ productId: z.coerce.number().int().positive(), seconds: z.coerce.number().int().min(0).max(7200), photos: z.coerce.number().int().min(0).max(30) }).parse(req.body);
  own(req, b.productId);
  quickAddDone(req.store.id, { ...b, admin: !!req.adminStore });
  res.status(204).end();
}));
/** «خلص» for a product that is sold without counting pieces, and «رجع» for it. A product with counted pieces is changed where its numbers are. */
ownerQuickAdd.post('/products/quick-add/:id/sold-out', h((req, res) => {
  const { out } = z.object({ out: z.boolean() }).parse(req.body);
  const p = own(req, Number(req.params.id));
  if (p.track_stock && p.stock > 0) throw badRequest('counted_stock', 'المنتج ده ليه عدد محسوب. غيّر العدد من تعديل المنتج.');
  tx(() => {
    if (out) { q.run('UPDATE variants SET stock=0 WHERE product_id=?', [p.id]); update('products', p.id, { track_stock: 1, stock: 0 }); } else update('products', p.id, { track_stock: 0 });
  });
  invalidateModaCatalogue();
  if (!out && p.track_stock) notifyBackInStock(p.id); // the shoppers who asked to be told
  res.json({ id: p.id, soldOut: out });
}));

/** Mounted inside routes/admin.js (behind the admin key); /products/* is the catalogue section in the staff permissions. */
export const adminQuickAdd = Router();
adminQuickAdd.get('/products/quick-add', h((_req, res) => res.json(quickAddReport())));
adminQuickAdd.put('/products/quick-add', h((req, res) => {
  const b = z.object({ mode: z.enum(MODES), stores: z.array(z.coerce.number().int().positive()).max(1000) }).parse(req.body);
  saveQuickAddSettings(b);
  res.json(quickAddReport());
}));
