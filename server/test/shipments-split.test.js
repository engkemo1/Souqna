import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';

test('stores with different delivery times: the shopper picks one shipment or one per delivery time, fees and groups follow the pick', async () => {
  const dbFile = path.join(os.tmpdir(), `souqna-ship-split-${randomUUID()}.db`);
  process.env.DB_FILE = dbFile;
  process.env.JWT_SECRET = `ship-split-${randomUUID()}`;
  const { default: routes, _etaFields } = await import('../src/routes/public.js');
  const { errorHandler } = await import('../src/lib/errors.js');
  const { db, insert, update, q } = await import('../src/db/index.js');
  const app = express(); app.use(express.json({ limit: '1mb' })); app.use('/api', routes); app.use(errorHandler);
  const server = createServer(app);
  try {
    const userId = insert('users', { name: 'Ship Test', email: `${randomUUID()}@example.test`, password_hash: 'test' });
    const mk = (code, fee) => insert('stores', { owner_id: userId, slug: `ship-${code}-${randomUUID().slice(0, 6)}`, code, name_ar: `محل ${code}`, name_en: `Store ${code}`, shipping_fee: fee, free_shipping_over: 100000, lat: 30.4659, lng: 31.1848 });
    const a = mk('SPA', 100); const b = mk('SPB', 100); // A: not set (1 day), B: 3 days
    update('stores', b, { delivery_days: 3 });
    const pa = insert('products', { store_id: a, slug: 'item-a', name_ar: 'منتج أ', name_en: 'Item A', price: 400, stock: 10 });
    const pb = insert('products', { store_id: b, slug: 'item-b', name_ar: 'منتج ب', name_en: 'Item B', price: 500, stock: 10 });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const api = `http://127.0.0.1:${server.address().port}/api`;
    const slug = (id) => q.get('SELECT slug FROM stores WHERE id=?', [id]).slug;
    const stores = [{ slug: slug(a), items: [{ productId: pa, qty: 1 }] }, { slug: slug(b), items: [{ productId: pb, qty: 1 }] }];
    const post = (url, body) => fetch(`${api}${url}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const where = { governorate: 'Qalyubia', city: 'وسط البلد' };
    const customer = { name: 'Test Customer', phone: '01012345678', address: 'Test street, building 1', notes: '', ...where };

    // default = one shipment; the answer also carries both options so the checkout can show them side by side
    const one = await (await post('/marketplace/delivery-fee', { ...where, stores })).json();
    assert.equal(one.shipments, 1);
    assert.ok(one.mixed, 'different delivery times are reported');
    assert.deepEqual(one.mixed.stores, { [slug(a)]: 1, [slug(b)]: 3 });
    assert.equal(one.mixed.together.days, 3, 'one shipment arrives with the slowest store');
    assert.equal(one.fee, one.mixed.together.fee);
    const two = await (await post('/marketplace/delivery-fee', { ...where, stores, shipments: 'split' })).json();
    assert.equal(two.shipments, 2);
    assert.equal(two.fee, one.mixed.split.fee);
    assert.deepEqual(two.mixed.split.groups.map((g) => g.days), [1, 3]);
    assert.ok(two.fee > one.fee, 'two couriers cost more than one');

    // Twist's free-delivery threshold is judged on the WHOLE basket (like the big marketplaces): 400 + 500 = 900 >= 800, so splitting never loses it
    q.run("INSERT INTO app_settings(key,value) VALUES('platform_free_shipping_enabled','1') ON CONFLICT(key) DO UPDATE SET value=excluded.value");
    q.run("INSERT INTO app_settings(key,value) VALUES('platform_free_shipping_over','800') ON CONFLICT(key) DO UPDATE SET value=excluded.value");
    const freeSplit = await (await post('/marketplace/delivery-fee', { ...where, stores, shipments: 'split' })).json();
    assert.equal(freeSplit.shipments, 2);
    assert.equal(freeSplit.fee, 0, 'the basket passes the free-delivery threshold, so no shipment pays');
    q.run("UPDATE app_settings SET value='1000' WHERE key='platform_free_shipping_over'");
    const paidSplit = await (await post('/marketplace/delivery-fee', { ...where, stores, shipments: 'split' })).json();
    assert.ok(paidSplit.fee > 0, 'below the threshold the delivery is paid');
    q.run("UPDATE app_settings SET value='0' WHERE key='platform_free_shipping_enabled'");

    // placing the order follows the pick
    const orderOne = await (await post('/marketplace/orders', { ...customer, stores, expectedShipping: one.fee })).json();
    assert.equal(orderOne.orders.length, 2);
    assert.equal(new Set(orderOne.orders.map((o) => o.deliveryGroup)).size, 1, 'together = one delivery group');
    assert.equal(orderOne.orders.reduce((s, o) => s + o.shipping, 0), one.fee);
    const eta = (o) => _etaFields(q.get('SELECT * FROM orders WHERE number=?', [o.number])).expectedDelivery;
    assert.equal(new Set(orderOne.orders.map(eta)).size, 1, 'one shipment: both orders carry the slowest store\'s date');
    const wrong = await post('/marketplace/orders', { ...customer, stores, shipments: 'split', expectedShipping: one.fee });
    assert.equal(wrong.status, 409, 'a fee shown for one shipment is never charged for two');
    const orderTwo = await (await post('/marketplace/orders', { ...customer, stores, shipments: 'split', expectedShipping: two.fee })).json();
    assert.equal(orderTwo.orders.length, 2);
    assert.equal(new Set(orderTwo.orders.map((o) => o.deliveryGroup)).size, 2, 'split = a delivery group per delivery time');
    assert.equal(orderTwo.orders.reduce((s, o) => s + o.shipping, 0), two.fee);
    assert.equal(new Set(orderTwo.orders.map(eta)).size, 2, 'split: each shipment keeps its own date');
    const groups = q.all('SELECT DISTINCT delivery_group g, delivery_route_id r FROM orders WHERE id IN (SELECT id FROM orders ORDER BY id DESC LIMIT 2)');
    assert.ok(groups.every((x) => x.g === x.r), 'each shipment is its own courier route');

    // same delivery time: nothing to choose, asking for a split changes nothing
    update('stores', b, { delivery_days: 1 });
    const same = await (await post('/marketplace/delivery-fee', { ...where, stores, shipments: 'split' })).json();
    assert.equal(same.mixed, null);
    assert.equal(same.shipments, 1);
    assert.equal(same.fee, one.fee);
  } finally {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    db.close();
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${dbFile}${suffix}`, { force: true });
  }
});
