// Two sections of one shop with the same name («شروال» twice) show up once, holding the products of both; empty counts stay honest.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-catmerge-${randomUUID()}.db`);
process.env.JWT_SECRET = `cm-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.NODE_ENV = 'test';
const { default: publicRoutes } = await import('../src/routes/public.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert } = await import('../src/db/index.js');
const app = express(); app.use(express.json()); app.use('/api', publicRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const get = async (u) => (await fetch(`http://127.0.0.1:${server.address().port}/api${u}`)).json();

const ownerId = insert('users', { name: 'O', email: 'o@cm.test', password_hash: 'x' });
const storeId = insert('stores', { owner_id: ownerId, slug: 'cm-store', code: 'CM1', name_ar: 'م', name_en: 'S', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222' });
const cat = (slug, ar, sort) => insert('categories', { store_id: storeId, slug, name_ar: ar, name_en: ar, sort });
const c1 = cat('pants-a', 'شروال', 1); const c2 = cat('pants-b', 'شروال', 2); cat('other', 'جاكت', 3);
const d1 = cat('dress-a', 'فستان', 4); const d2 = cat('dress-b', 'فساتين أطفال', 5); const k1 = cat('kids-a', 'أطفال ورضع', 6); const k2 = cat('baby-a', 'رضع', 7);
const prod = (key, categoryId) => insert('products', { store_id: storeId, slug: `cm-${key}`, name_en: key, name_ar: key, price: 100, status: 'active', track_stock: 0, stock: 0, category_id: categoryId });
const p1 = prod('a', c1); const p2 = prod('b', c2); const q1 = prod('d1', d1); const q2 = prod('d2', d2); prod('k1', k1); prod('k2', k2);

test('the same name under the same parent is listed once with both counts', async () => {
  const r = await get('/stores/cm-store');
  const pants = r.categories.filter((c) => c.name.ar === 'شروال');
  assert.equal(pants.length, 1); assert.equal(pants[0].count, 2);
  assert.deepEqual([...pants[0].aliases, pants[0].slug].sort(), ['pants-a', 'pants-b']); // the merged duplicate's slug stays resolvable
  assert.equal(r.allCategories.filter((c) => c.name.ar === 'شروال').length, 1);
});

test('filtering by either of the two returns the products of both', async () => {
  for (const slug of ['pants-a', 'pants-b']) {
    const ids = (await get(`/stores/cm-store/products?category=${slug}`)).items.map((i) => i.id);
    assert.ok(ids.includes(p1) && ids.includes(p2), slug);
  }
});

test('«فستان» and «فساتين أطفال» are one section; «أطفال ورضع» and «رضع» stay separate (different meaning)', async () => {
  const r = await get('/stores/cm-store');
  const names = r.categories.map((c) => c.name.ar);
  assert.equal(names.filter((n) => n === 'فستان' || n === 'فساتين أطفال').length, 1);
  assert.ok(names.includes('أطفال ورضع') && names.includes('رضع'));
  const dress = r.categories.find((c) => c.name.ar === 'فستان' || c.name.ar === 'فساتين أطفال');
  assert.equal(dress.count, 2);
  for (const slug of ['dress-a', 'dress-b']) { const ids = (await get(`/stores/cm-store/products?category=${slug}`)).items.map((i) => i.id); assert.ok(ids.includes(q1) && ids.includes(q2), slug); }
});
