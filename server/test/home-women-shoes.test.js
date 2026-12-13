// Women's shoe sub-sections (women_shoes_sneakers, women_shoes_boots… named only «كوتشيات», «بوت») belong to the women's shoe shelf, never to the women's clothes shelf.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-wshoes-${randomUUID()}.db`);
process.env.JWT_SECRET = `ws-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.NODE_ENV = 'test';
const { default: publicRoutes } = await import('../src/routes/public.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q } = await import('../src/db/index.js');
const app = express(); app.use(express.json()); app.use('/api', publicRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const get = async (u) => (await fetch(`http://127.0.0.1:${server.address().port}/api${u}`)).json();

const owner = insert('users', { name: 'O', email: 'o@ws.test', password_hash: 'x' });
const store = insert('stores', { owner_id: owner, slug: 'ws-store', code: 'WS1', name_ar: 'م', name_en: 'S', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222' });
const ids = {};
const add = (key, ar, dept) => { ids[key] = insert('products', { store_id: store, slug: `ws-${key}`, name_en: key, name_ar: ar, price: 300, status: 'active', track_stock: 1, stock: 9, department: dept }); };
for (const [slug, ar, parent] of [['women_shoes', 'أحذية', 'women'], ['women_shoes_sneakers', 'كوتشيات', 'women_shoes'], ['women_shoes_boots', 'بوت', 'women_shoes']]) {
  if (!q.get('SELECT 1 FROM departments WHERE slug=?', [slug])) insert('departments', { slug, name_ar: ar, name_en: ar, parent_slug: parent, sort: 1, active: 1, visibility: 'visible' });
}
for (let i = 0; i < 6; i += 1) add(`sneaker${i}`, `كوتشي حريمي ${i}`, 'women_shoes_sneakers');
for (let i = 0; i < 6; i += 1) add(`boot${i}`, `بوت ${i}`, 'women_shoes_boots');
for (let i = 0; i < 6; i += 1) add(`dress${i}`, `فستان ${i}`, 'women_dresses');

test('women shoes sub-sections get the women shoes shelf and stay out of the women clothes shelf', async () => {
  const r = await get('/marketplace');
  const women = r.deptRails.find((x) => x.slug === 'women');
  const shoes = r.deptRails.find((x) => x.name?.ar === 'أحذية حريمي');
  assert.ok(shoes, JSON.stringify(r.deptRails.map((x) => x.name?.ar)));
  const shoeIds = Object.entries(ids).filter(([k]) => /^(sneaker|boot)/.test(k)).map(([, v]) => v);
  assert.ok(shoes.items.every((i) => shoeIds.includes(i.id)) && shoes.items.length >= 2);
  assert.ok(women, 'women shelf exists');
  assert.ok(women.items.every((i) => !shoeIds.includes(i.id)), 'no shoes in the women shelf');
  assert.ok(women.items.length >= 2);
});
