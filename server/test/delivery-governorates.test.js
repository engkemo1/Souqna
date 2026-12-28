// A delivery price for all of Egypt: the Banha sheet stays as it is, every other governorate can have one fixed price, and the same place name
// in another governorate never takes Banha's price.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const ADMIN_KEY = 'test-admin-key-0123456789';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-gov-${randomUUID()}.db`);
process.env.JWT_SECRET = `gv-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.ADMIN_KEY = ADMIN_KEY; process.env.NODE_ENV = 'test';
const { default: publicRoutes } = await import('../src/routes/public.js');
const { default: adminRoutes } = await import('../src/routes/admin.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q } = await import('../src/db/index.js');
const { resolveDeliveryRate } = await import('../src/lib/deliveryRates.js');
const app = express(); app.use(express.json()); app.use('/api/admin', adminRoutes); app.use('/api', publicRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r)); test.after(() => new Promise((r) => server.close(r)));
const call = async (method, url, body) => { const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY }, body: body ? JSON.stringify(body) : undefined }); return { status: res.status, json: await res.json() }; };

q.run('DELETE FROM delivery_rates');
for (const [g, c, fee] of [['Qalyubia', 'بنها', 50], ['*', 'وسط البلد', 30], ['*', 'المنشية', 30], ['*', 'قويسنا', 80]]) insert('delivery_rates', { governorate: g, city: c, fee });
const u = insert('users', { name: 'O', email: 'o@gov.test', password_hash: 'x' });
const shop = (slug, extra = {}) => insert('stores', { owner_id: u, slug, code: slug.toUpperCase(), name_ar: slug, name_en: slug, shipping_fee: 50, status: 'active', phone: '01011112222', whatsapp: '01011112222', departments: ',women,', ...extra });
const a = shop('gov-a', { lat: 30.4666, lng: 31.1836 }); const b = shop('gov-b'); // b has no pin on the map
const a_ = () => a;
const prod = (store_id, slug) => insert('products', { store_id, slug, name_ar: slug, name_en: slug, price: 400, status: 'active', track_stock: 0, stock: 0 });
const pa = prod(a, 'pa'), pb = prod(b, 'pb');
const fee = async (governorate, city, both = false) => (await call('POST', '/marketplace/delivery-fee', { governorate, city, stores: [{ slug: 'gov-a', items: [{ productId: pa, qty: 1 }] }, ...(both ? [{ slug: 'gov-b', items: [{ productId: pb, qty: 1 }] }] : [])] })).json;

test('a Banha place name in Cairo or Alexandria never takes the Banha price', async () => {
  assert.equal(resolveDeliveryRate('Qalyubia', 'وسط البلد').fee, 30);
  assert.equal(resolveDeliveryRate('Monufia', 'قويسنا').fee, 80);
  for (const [g, c] of [['Cairo', 'وسط البلد'], ['Cairo', 'وسط البلد شارع طلعت حرب'], ['Alexandria', 'المنشية']]) assert.notEqual(resolveDeliveryRate(g, c).scope, 'city', `${g} ${c}`);
  const r = await fee('Cairo', 'وسط البلد'); assert.equal(r.feeStatus, 'pending'); assert.equal(r.fee, 0);
});
test('no governorate prices saved: everything stays as it was', async () => {
  assert.deepEqual((await call('GET', '/marketplace/delivery-areas')).json.governorates, {});
  assert.equal((await fee('Cairo', 'مدينة نصر')).feeStatus, 'pending');
  assert.equal((await fee('Qalyubia', 'بنها')).fee, 50);
});
test('the admin sets a price for a governorate and the shopper sees it, whatever the area', async () => {
  const r = await call('PUT', '/admin/delivery-rates/governorates', { fees: { Cairo: 90, Giza: 95, Qalyubia: 70, Aswan: 0, Nowhere: 10 } });
  assert.deepEqual(r.json.governorateFees, { Qalyubia: 70, Cairo: 90, Giza: 95 });
  assert.deepEqual((await call('GET', '/admin/delivery-rates')).json.governorateFees, { Qalyubia: 70, Cairo: 90, Giza: 95 });
  for (const c of ['مدينة نصر', 'وسط البلد', 'القاهرة']) { const f = await fee('Cairo', c); assert.equal(f.feeStatus, 'confirmed'); assert.equal(f.fee, 90, c); }
  assert.equal((await fee('Qalyubia', 'شبرا الخيمة')).fee, 70);
  assert.equal((await fee('Qalyubia', 'بنها')).fee, 50); // the sheet always wins
  assert.equal((await fee('Aswan', 'أسوان')).feeStatus, 'pending');
});
test('suggestions and past agreements are shown to the admin only, and change no price by themselves', async () => {
  const a = await call('GET', '/admin/delivery-rates'); assert.equal(Object.keys(a.json.suggestedFees).length, 23); assert.deepEqual(a.json.agreedFees, {});
  assert.equal((await fee('Aswan', 'أسوان')).feeStatus, 'pending');
  const id = insert('orders', { store_id: a_(), number: 'GV-9001', track_token: 'tok-gov-90011', customer_name: 'س', phone: '01012340000', governorate: 'Aswan', city: 'أسوان', address: 'شارع', subtotal: 100, total: 220, shipping: 120, status: 'processing', delivery_fee_status: 'confirmed', delivery_fee_quote: 120, delivery_group: 'g-1' });
  assert.deepEqual((await call('GET', '/admin/delivery-rates')).json.agreedFees, { Aswan: { last: 120, n: 1 } });
  q.run('DELETE FROM orders WHERE id=?', [id]);
});
test('the order is saved with the same price the shopper saw', async () => {
  const body = { name: 'سارة أحمد', phone: '01012345678', governorate: 'Cairo', city: 'مدينة نصر', address: 'شارع عباس العقاد عمارة 5', expectedShipping: 90, expectedTotal: 490, stores: [{ slug: 'gov-a', items: [{ productId: pa, qty: 1 }] }] };
  const r = await call('POST', '/marketplace/orders', body); assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(q.val('SELECT total FROM orders ORDER BY id DESC LIMIT 1'), 490);
  const wrong = await call('POST', '/marketplace/orders', { ...body, phone: '01012345679', expectedShipping: 30, expectedTotal: 430 }); assert.equal(wrong.status, 409);
});
test('a shop without a map pin no longer hides the price of the whole basket', async () => {
  const r = await fee('Qalyubia', 'بنها', true); assert.equal(r.feeStatus, 'confirmed'); assert.equal(r.fee, 60); // 50 + the far extra (10)
});
