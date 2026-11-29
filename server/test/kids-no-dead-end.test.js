// A child's outfit that fails the quality bar (one piece has no age) must not end in a dead-end «مش لاقية»: the pieces that DO fit her age are shown as pieces.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import express from 'express'; import { createServer } from 'node:http'; import { randomUUID } from 'node:crypto';
process.env.DB_FILE = path.join(os.tmpdir(), `kd-${randomUUID()}.db`); process.env.JWT_SECRET = `kd-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.NODE_ENV = 'test';
const { default: publicRoutes } = await import('../src/routes/public.js'); const { errorHandler } = await import('../src/lib/errors.js'); const { insert } = await import('../src/db/index.js');
const app = express(); app.use(express.json()); app.use('/api', publicRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r)); test.after(() => new Promise((r) => server.close(r)));
const post = async (b) => (await fetch(`http://127.0.0.1:${server.address().port}/api/stylist`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
const ownerId = insert('users', { name: 'O', email: 'o@kd.test', password_hash: 'x' });
const storeId = insert('stores', { owner_id: ownerId, slug: 'kd', code: 'KD1', name_ar: 'م', name_en: 'S', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222' });
const add = (n, size, color = '#cc2244') => { const id = insert('products', { store_id: storeId, slug: `kd-${randomUUID().slice(0, 6)}`, name_en: n, name_ar: n, price: 300, status: 'active', track_stock: 1, stock: 9, department: 'kids_girls', audience: 'girls', colors_json: JSON.stringify([{ name: 'x', hex: color }]) }); insert('variants', { product_id: id, size, color, stock: 5, sku: randomUUID().slice(0, 6) }); return id; };
add('فستان بناتي احمر', '4-6 سنين'); add('جاكت بناتي', '4-6 سنين'); add('بنطلون بناتي', '4-6 سنين'); add('تيشيرت بناتي ابيض', '4-6 سنين', '#ffffff'); add('كوتشي بناتي', ''); // the shoes carry no age

test('a rejected child outfit still shows the pieces that fit her age', async () => {
  const r = await post({ messages: [{ role: 'user', content: 'عاوز حاجة لبنت عندها 5 سنين' }] });
  console.log(r.state, r.say, (r.looks || []).length, JSON.stringify(r.rejected || null));
  assert.ok((r.looks || []).length >= 1, r.say);
  assert.ok(!/مش لاقية دلوقتي طقم كامل/.test(r.say));
});
