// «حديثي الولادة» بيشمل كمان لبس ومستلزمات الرضع المناسبة للمولود (سالوبيت، جوانب سرير، بطانية)، من غير العربيات والمشايات والكراسي.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import express from 'express'; import { createServer } from 'node:http'; import { randomUUID } from 'node:crypto';
process.env.DB_FILE = path.join(os.tmpdir(), `nbe-${randomUUID()}.db`); process.env.JWT_SECRET = `nb-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.NODE_ENV = 'test';
const { default: publicRoutes } = await import('../src/routes/public.js'); const { errorHandler } = await import('../src/lib/errors.js'); const { insert, q } = await import('../src/db/index.js');
const app = express(); app.use(express.json()); app.use('/api', publicRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r)); test.after(() => new Promise((r) => server.close(r)));
const get = async (u) => (await fetch(`http://127.0.0.1:${server.address().port}/api${u}`)).json();
const ownerId = insert('users', { name: 'O', email: 'o@nb.test', password_hash: 'x' });
const storeId = insert('stores', { owner_id: ownerId, slug: 'nb', code: 'NB1', name_ar: 'م', name_en: 'S', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222' });
for (const [slug, ar] of [['kids_baby', 'رضع'], ['kids_baby_acc', 'مستلزمات رضع'], ['kids_newborn', 'حديثي الولادة']]) if (!q.get('SELECT 1 FROM departments WHERE slug=?', [slug])) insert('departments', { slug, name_ar: ar, name_en: slug, parent_slug: 'kids', sort: 1, active: 1, visibility: 'visible' });
const ids = {};
const add = (key, ar, dept, age = 'baby') => { const id = insert('products', { store_id: storeId, slug: `nb-${key}`, name_en: key, name_ar: ar, price: 200, status: 'active', track_stock: 1, stock: 9, department: dept, attrs_json: JSON.stringify({ age }) }); ids[key] = id; };
add('sleep', 'سالوبيت بيبي شتوي', 'kids_baby'); add('sides', 'جوانب سرير النجوم', 'kids_baby_acc'); add('blanket', 'بطانيه بيبي', 'kids_baby');
add('stroller', 'عربية G BABY', 'kids_baby'); add('walker', 'مشايه ومرجيحه', 'kids_baby'); add('seat', 'كرسي سيارة الأطفال', 'kids_baby_acc'); add('toddler', 'سالوبيت كبير', 'kids_baby', 'toddler');

test('newborn section: essentials in, gear out, other ages out', async () => {
  const r = await get('/search?department=kids_newborn');
  const got = new Set(r.items.map((i) => i.id));
  for (const k of ['sleep', 'sides', 'blanket']) assert.ok(got.has(ids[k]), `${k} should be in`);
  for (const k of ['stroller', 'walker', 'seat']) assert.ok(!got.has(ids[k]), `${k} must stay out`);
  assert.ok(!got.has(ids.toddler), 'a toddler-age item is not newborn');
});
