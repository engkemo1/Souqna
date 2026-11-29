// The age filter must find kids' products whose age is written only in the NAME / DESCRIPTION (no size on the variants), in the marketplace and in a shop page.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-agetext-${randomUUID()}.db`);
process.env.JWT_SECRET = `at-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.NODE_ENV = 'test';
const { default: publicRoutes } = await import('../src/routes/public.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q } = await import('../src/db/index.js');
const app = express(); app.use(express.json()); app.use('/api', publicRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const get = async (u) => (await fetch(`http://127.0.0.1:${server.address().port}/api${u}`)).json();

const ownerId = insert('users', { name: 'O', email: 'o@at.test', password_hash: 'x' });
const storeId = insert('stores', { owner_id: ownerId, slug: 'at-store', code: 'AT1', name_ar: 'م', name_en: 'S', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222' });
for (const [slug, ar] of [['kids_baby', 'رضع'], ['kids_newborn', 'حديثي الولادة'], ['kids_girls', 'بناتي']]) if (!q.get('SELECT 1 FROM departments WHERE slug=?', [slug])) insert('departments', { slug, name_ar: ar, name_en: slug, sort: 1, active: 1, visibility: 'visible' });
const ids = {};
const add = (key, ar, desc, dept, size) => { const id = insert('products', { store_id: storeId, slug: `at-${key}`, name_en: key, name_ar: ar, description_ar: desc, price: 300, status: 'active', track_stock: 1, stock: 9, department: dept }); insert('variants', { product_id: id, size, color: '#112233', stock: 5, sku: `A-${randomUUID().slice(0, 6)}` }); ids[key] = id; };
add('desc36', 'سلوبيت قطيفه', 'مقاس 3/6 شهور خامة ناعمة', 'kids_baby', '');
add('nbName', 'سلوبيت نيو بورن', 'بناتي بينك', 'kids_newborn', '');
add('noAge', 'سلوبيت بيبى', 'خامة قطن', 'kids_baby', ''); // no number, but «بيبى» implies 0-23 months
add('plain', 'تيشيرت بناتي', 'خامة قطن', 'kids_baby', ''); // nothing at all: never guessed
add('sized69', 'سلوبيت مقاس', 'قطن', 'kids_baby', '6-9 شهور');
const idsOf = (r) => new Set(r.items.map((i) => i.id));

test('marketplace: the 3-6 chip finds a product whose age is only in the description; the newborn chip finds «نيو بورن» by name', async () => {
  const c36 = idsOf(await get('/search?sizes=' + encodeURIComponent('3-6 شهور')));
  assert.ok(c36.has(ids.desc36)); assert.ok(c36.has(ids.noAge), 'a word-implied age (بيبى) is a guess that the chip honours'); assert.ok(!c36.has(ids.plain)); assert.ok(!c36.has(ids.sized69));
  const nb = idsOf(await get('/search?sizes=' + encodeURIComponent('0-3 شهور (حديث الولادة)')));
  assert.ok(nb.has(ids.nbName)); assert.ok(!nb.has(ids.desc36));
});

test('the chips themselves appear even when only the text names the age', async () => {
  const r = await get('/search?department=kids_baby');
  const labels = r.facets.sizes.map((x) => x.size);
  assert.ok(labels.includes('3-6 شهور'), labels.join('|'));
});

test('shop page: same behaviour', async () => {
  const c36 = idsOf(await get('/stores/at-store/products?sizes=' + encodeURIComponent('3-6 شهور')));
  assert.ok(c36.has(ids.desc36)); assert.ok(!c36.has(ids.plain));
  const nb = idsOf(await get('/stores/at-store/products?sizes=' + encodeURIComponent('0-3 شهور (حديث الولادة)')));
  assert.ok(nb.has(ids.nbName));
  const r = await get('/stores/at-store/products');
  assert.ok(r.facets.sizes.includes('3-6 شهور'));
});
