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
const { resolveDeliveryRate, saveGovernorateFees } = await import('../src/lib/deliveryRates.js');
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
test('orders waiting for a delivery price: one list for the team, longest wait first, then agreed or cancelled as a whole basket', async () => {
  const add = (n, g, at, extra = {}) => { const id = insert('orders', { store_id: a, number: `GW-${n}`, track_token: `tok-wait-${n}00`, customer_name: 'منى علي', phone: '01012340000', governorate: 'Sohag', city: 'سوهاج', address: 'شارع', subtotal: 200, discount: 20, total: 180, shipping: 0, status: 'pending', delivery_by: 'platform', delivery_fee_status: 'pending', delivery_group: g, created_at: at, ...extra }); insert('order_items', { order_id: id, product_id: pa, name_ar: `قطعة ${n}`, name_en: 'x', price: 200, qty: 1 }); return id; };
  const late = add(3, 'w-2', '2026-12-02 10:00:00'); const one = add(1, 'w-1', '2026-12-01 10:00:00'); const two = add(2, 'w-1', '2026-12-01 10:00:00', { store_id: b });
  let list = (await call('GET', '/admin/orders/waiting-shipping')).json;
  assert.equal(list.total, 2); assert.deepEqual(list.items.map((x) => x.id), [one, late]); assert.equal(list.items[0].items_total, 360); assert.equal(list.items[0].stores.length, 2); assert.match(list.items[0].pieces, /قطعة 1، قطعة 2/); assert.equal(list.items[0].lastFee, null);
  assert.equal((await call('PATCH', `/admin/orders/${late}/shipping`, { fee: 125 })).status, 200);
  list = (await call('GET', '/admin/orders/waiting-shipping')).json;
  assert.equal(list.total, 1); assert.equal(list.items[0].lastFee, 125, 'what the last customer there agreed to is offered as a start');
  assert.deepEqual((await call('GET', '/admin/delivery-rates')).json.agreedFees.Sohag, { last: 125, n: 1 });
  assert.equal((await call('POST', `/admin/orders/${late}/shipping-refused`)).status, 409, 'an agreed one is not cancelled from here');
  assert.equal((await call('POST', `/admin/orders/${one}/shipping-refused`)).json.cancelled, 2);
  assert.deepEqual(q.all('SELECT status FROM orders WHERE id IN (?,?)', [one, two]).map((x) => x.status), ['cancelled', 'cancelled']);
  assert.equal((await call('GET', '/admin/orders/waiting-shipping')).json.total, 0);
  for (const id of [one, two, late]) q.run('DELETE FROM orders WHERE id=?', [id]);
});
test('editing a Banha place in the admin keeps its name and never turns it into the default price', async () => {
  const id = q.val("SELECT id FROM delivery_rates WHERE city='قويسنا'");
  const save = (body) => call('PATCH', `/admin/delivery-rates/${id}`, body);
  assert.equal((await save({ governorate: '*', city: 'قويسنا', fee: 70 })).status, 200);
  assert.deepEqual({ ...q.get('SELECT governorate, city, fee FROM delivery_rates WHERE id=?', [id]) }, { governorate: '*', city: 'قويسنا', fee: 70 });
  assert.equal(resolveDeliveryRate('Monufia', 'قويسنا').fee, 70);
  assert.equal((await save({ governorate: '*', city: '', fee: 70 })).status, 422);
  assert.equal(q.val('SELECT city FROM delivery_rates WHERE id=?', [id]), 'قويسنا');
  assert.equal((await save({ governorate: '*', city: 'قويسنا', fee: 80 })).status, 200);
  const def = await call('POST', '/admin/delivery-rates', { governorate: '*', fee: 90 }); assert.equal(def.status, 201); assert.equal(def.json.city, '*');
  assert.equal((await call('DELETE', `/admin/delivery-rates/${def.json.id}`)).status, 200);
});
test('a neighbourhood inside Banha never lends its price to another town', async () => {
  const keep = q.val("SELECT value FROM app_settings WHERE key='delivery_governorate_fees'");
  const ids = [['*', 'المحطة', 30], ['*', 'أجهور', 60], ['Qalyubia', 'الزهور', 25], ['Qalyubia', 'طوخ', 80]].map(([governorate, city, f]) => insert('delivery_rates', { governorate, city, fee: f }));
  saveGovernorateFees({ Qalyubia: 80, Monufia: 80, Cairo: 80 });
  try {
    for (const [g, c, want] of [['Qalyubia', 'المنشية', 30], ['Qalyubia', 'الزهور', 25], ['Qalyubia', 'وسط البلد بنها', 30], ['Qalyubia', 'المحطة طريق طوخ', 30], ['Qalyubia', 'أجهور طوخ', 60],
      ['Qalyubia', 'شبرا الخيمة المنشية', 80], ['Qalyubia', 'قليوب المحطة', 80], ['Qalyubia', 'الخانكة وسط البلد', 80], ['Qalyubia', 'القناطر الخيرية المنشية', 80], ['Qalyubia', 'العبور الزهور', 80], ['Qalyubia', 'طوخ وسط البلد', 80],
      ['Monufia', 'وسط البلد', 80], ['Monufia', 'شبين الكوم المحطة', 80], ['Monufia', 'الزهور', 80], ['Monufia', 'قويسنا', 80], ['Cairo', 'المنشية', 80]]) assert.equal(resolveDeliveryRate(g, c).fee, want, `${g} / ${c}`);
    const list = (await call('GET', '/marketplace/delivery-areas')).json.areas; // the same answer the shopper's list is built from
    assert.equal(list.find((x) => x.city === 'المنشية').banha, true); assert.equal(list.find((x) => x.city === 'قويسنا').banha, false);
  } finally { for (const id of ids) q.run('DELETE FROM delivery_rates WHERE id=?', [id]); q.run("UPDATE app_settings SET value=? WHERE key='delivery_governorate_fees'", [keep ?? '{}']); }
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
