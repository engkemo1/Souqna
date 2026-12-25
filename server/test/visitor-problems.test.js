// Problems found in «رحلة الزوار» (Dec 2026): 503s during a deploy, Arabic digits refused as a phone number, old shop links, crawlers counted as visits.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const dbFile = path.join(os.tmpdir(), `souqna-visitor-${randomUUID()}.db`);
process.env.DB_FILE = dbFile;
process.env.JWT_SECRET = `visitor-test-${randomUUID()}`;
const { default: express } = await import('express');
const { default: routes } = await import('../src/routes/public.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q, db } = await import('../src/db/index.js');
const { MIGRATIONS } = await import('../src/db/migrations.js');
const { createWarmupServer } = await import('../src/boot.js');
const { normPhone, latinDigits } = await import('../src/lib/phone.js');

const { default: authRoutes } = await import('../src/routes/auth.js');
const { default: buyerRoutes } = await import('../src/routes/buyer.js');
const app = express(); app.use(express.json()); app.use('/api/auth', authRoutes); app.use('/api/buyer', buyerRoutes); app.use('/api', routes); app.use(errorHandler);
const server = createServer(app);
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const api = `http://127.0.0.1:${server.address().port}/api`;
const userId = insert('users', { name: 'V', email: `${randomUUID()}@example.test`, password_hash: 'x' });
const storeId = insert('stores', { owner_id: userId, slug: 'nerval', code: 'NRV', name_ar: 'نرفال', name_en: 'Nerval', shipping_fee: 50 });
const productId = insert('products', { store_id: storeId, slug: 'hoodie', name_ar: 'هودي', name_en: 'Hoodie', price: 400, stock: 5 });
after(async () => { await new Promise((ok) => server.close(ok)); try { fs.rmSync(dbFile, { force: true }); } catch { /* ignore */ } });
const post = (p, body, headers = {}) => fetch(`${api}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('phone numbers are understood however they are typed', () => {
  for (const v of ['01012345678', '٠١٠١٢٣٤٥٦٧٨', '۰۱۰۱۲۳۴۵۶۷۸', '+20 101 234 5678', '00201012345678', '1012345678', '010-1234-5678', '+20 01012345678']) assert.equal(normPhone(v), '01012345678', v);
  assert.equal(latinDigits('٦٥٤٣٢١'), '654321');
});

test('an order with an Arabic-digit phone is accepted and saved in Latin digits', async () => {
  const r = await post('/marketplace/orders', { name: 'عميل', phone: '٠١٠١٢٣٤٥٦٧٨', governorate: 'Qalyubia', city: 'بنها', address: 'شارع المحطة عمارة 3', notes: '', stores: [{ slug: 'nerval', items: [{ productId, qty: 1 }] }] });
  assert.equal(r.status, 201, await r.clone().text());
  assert.equal(q.val('SELECT phone FROM orders LIMIT 1'), '01012345678');
  const bad = await post('/marketplace/orders', { name: 'عميل', phone: '٠١٠', governorate: 'Qalyubia', city: 'بنها', address: 'شارع المحطة عمارة 3', notes: '', stores: [{ slug: 'nerval', items: [{ productId, qty: 1 }] }] });
  assert.equal(bad.status, 422);
});

test('the old address of a renamed shop opens the shop', async () => {
  assert.equal((await fetch(`${api}/stores/n-rval`)).status, 404);
  MIGRATIONS.find((m) => m.version === '0007_nerval_old_link').up(db);
  const r = await fetch(`${api}/stores/n-rval`);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).store.slug, 'nerval');
});

test('crawlers do not count as shop visits, people do', async () => {
  const seen = () => q.val('SELECT COALESCE(SUM(visits),0) FROM store_visits WHERE store_id=?', [storeId]);
  await post('/stores/nerval/visit', {}, { 'user-agent': 'Mozilla/5.0 (Linux; Android 6.0.1) Chrome/120 Mobile Safari/537.36 (compatible; Googlebot/2.1)' });
  await post('/stores/nerval/page-view', { path: '/s/nerval/p/hoodie' }, { 'user-agent': 'facebookexternalhit/1.1' });
  assert.equal(seen(), 0);
  assert.equal(q.val('SELECT COUNT(*) FROM store_page_views'), 0);
  await post('/stores/nerval/visit', {}, { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' });
  assert.equal(seen(), 1);
});

test('a visitor who arrives while the app is starting waits and gets the real answer', async () => {
  const warm = createWarmupServer();
  await new Promise((ok) => warm.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${warm.address().port}`;
  assert.equal((await fetch(`${url}/api/ready`)).status, 503);
  const waiting = fetch(`${url}/api/orders`, { method: 'POST', body: '{"a":1}', headers: { 'content-type': 'application/json' } });
  await new Promise((ok) => setTimeout(ok, 150));
  const handler = express(); handler.use(express.json()); handler.post('/api/orders', (req, res) => res.status(201).json({ got: req.body }));
  warm.removeAllListeners('request'); warm.on('request', handler);
  assert.equal(warm.releaseHeld(handler), 1);
  const r = await waiting;
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { got: { a: 1 } }); // the body sent while waiting is not lost
  warm.closeAllConnections?.(); await new Promise((ok) => warm.close(ok));
});

test('a half-typed word is not left as «no result», and the admin can remove a word', async () => {
  const { logSearch, undoMiss, forgetTerm } = await import('../src/lib/insights.js');
  logSearch('شن', false); logSearch('كلمة تجربة', false);
  undoMiss('شن');
  assert.equal(q.val('SELECT misses FROM search_terms WHERE term=?', ['شن']), 0);
  assert.equal(forgetTerm('كلمة تجربة'), 1);
  assert.equal(q.get('SELECT 1 AS x FROM search_terms WHERE term=?', ['كلمة تجربة']), undefined);
  assert.equal((await fetch(`${api}/search?q=${encodeURIComponent('هود')}`)).status, 200);
  await fetch(`${api}/search?q=${encodeURIComponent('هود')}&prefix=1`);
  assert.equal(q.val('SELECT misses FROM search_terms WHERE term=?', ['هود']) || 0, 0);
});

test('the same person is recognised whichever digits are typed', async () => {
  // the order was saved from «٠١٠١٢٣٤٥٦٧٨» in the test above
  const saved = q.get('SELECT number, phone FROM orders WHERE phone=?', ['01012345678']);
  assert.ok(saved);
  for (const phone of ['01012345678', '٠١٠١٢٣٤٥٦٧٨', '۰۱۰۱۲۳۴۵۶۷۸', '+٢٠ ١٠١٢٣٤٥٦٧٨']) {
    assert.equal((await (await post('/marketplace/returning', { phone })).json()).found, true, `returning ${phone}`);
    assert.equal((await post('/track/lookup', { number: saved.number, phone })).status, 200, `track ${phone}`);
  }
  assert.equal((await post('/track/lookup', { number: saved.number, phone: '٠١٠٩٩٩٩٩٩٩٩' })).status, 404); // another number still finds nothing
});

test('a shop joins and signs in with its mobile, in either digits', async () => {
  const joined = await post('/auth/register', { name: 'محمد', store_name: 'محل الاختبار', phone: '٠١١١٢٣٤٥٦٧٨', password: 'secret-pass-1' });
  assert.equal(joined.status, 201);
  assert.equal(q.get("SELECT phone FROM stores WHERE name_ar='محل الاختبار'").phone, '01112345678');
  for (const email of ['01112345678@twist.com', '٠١١١٢٣٤٥٦٧٨@twist.com', '٠١١١٢٣٤٥٦٧٨', '01112345678']) assert.equal((await post('/auth/login', { email, password: 'secret-pass-1' })).status, 200, email);
  assert.equal((await post('/auth/login', { email: '٠١١١٢٣٤٥٦٧٨', password: 'wrong' })).status, 401);
});

test('a shopper account opened with one kind of digits opens with the other', async () => {
  const r = await post('/buyer/register', { name: 'سارة', phone: '٠١٥١٢٣٤٥٦٧٨', password: 'secret-pass-2' });
  assert.ok(r.status < 300, `register ${r.status} ${await r.text()}`);
  for (const phone of ['01512345678', '٠١٥١٢٣٤٥٦٧٨']) assert.equal((await post('/buyer/login', { phone, password: 'secret-pass-2' })).status, 200, phone);
});
