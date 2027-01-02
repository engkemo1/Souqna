// A size typed in the search box is the size filter, not a word to look for in product names.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-typedsize-${randomUUID()}.db`);
process.env.JWT_SECRET = `ts-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.NODE_ENV = 'test';
const { typedPrice, typedSize } = await import('../src/lib/typed-size.js');
const { default: publicRoutes } = await import('../src/routes/public.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q } = await import('../src/db/index.js');
const app = express(); app.use(express.json()); app.use('/api', publicRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const get = async (u) => (await fetch(`http://127.0.0.1:${server.address().port}/api${u}`)).json();
const o = insert('users', { name: 'O', email: 'o@ts.test', password_hash: 'x' });
const store = insert('stores', { owner_id: o, slug: 'ts-store', code: 'TS1', name_ar: 'نور ستور', name_en: 'Noor Stor', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222' });
for (const [slug, parent] of [['men_pants', 'men'], ['men_shoes', 'men'], ['kids_sets', 'kids'], ['women_tops', 'women']]) if (!q.get('SELECT 1 FROM departments WHERE slug=?', [slug])) insert('departments', { slug, name_ar: slug, name_en: slug, parent_slug: parent, active: 1 });
const add = (slug, ar, department, sizes) => { const id = insert('products', { store_id: store, slug, name_en: slug, name_ar: ar, price: 300, status: 'active', track_stock: 1, stock: 9, department }); for (const [size, stock] of sizes) insert('variants', { product_id: id, size, stock, color: '#000000' }); return id; };
add('k1', 'كوتشي رياضي أبيض', 'men_shoes', [['41', 3], ['42', 2]]); add('k2', 'كوتشي كاجوال', 'men_shoes', [['43', 3], ['42', 0]]); add('k3', 'كوتشي سامبا', 'men_shoes', [['42', 1]]);
add('h1', 'هودي ميلتون', 'women_tops', [['XL', 4]]); add('h2', 'هودي قطن', 'women_tops', [['M', 4], ['2XL', 1]]); add('t1', 'طقم أطفال قطن', 'kids_sets', [['6Y', 2]]); add('t2', 'طقم أطفال شتوي', 'kids_sets', [['10Y', 2]]);
add('b1', 'بلوفر مستورد', 'women_tops', [['M', 2]]);
// sold without counting stock: every size stays 0 in the table and is still on sale
const freeShoe = insert('products', { store_id: store, slug: 'free1', name_en: 'f', name_ar: 'كوتشي فاشون', price: 900, status: 'active', track_stock: 0, stock: 0, department: 'men_shoes' });
insert('variants', { product_id: freeShoe, size: '42', stock: 0, color: '#FF0000' });
const freeSet = insert('products', { store_id: store, slug: 'free2', name_en: 'f', name_ar: 'طقم أطفال قطيفة', price: 700, status: 'active', track_stock: 0, stock: 0, department: 'kids_sets' });
insert('variants', { product_id: freeSet, size: '8Y', stock: 0, color: '#000000' });
add('pf', 'برفان رجالي خشب', 'women_tops', []); add('sb', 'شبشب طبي مريح', 'women_tops', [['42', 1]]); add('bag', 'شنطة كروس', 'women_tops', []); add('hr', 'هودي رجالي أسود', 'women_tops', [['L', 1]]);
const slugs = async (term, base = '/search?') => (await get(`${base}q=${encodeURIComponent(term)}`)).items.map((p) => p.slug).sort();

test('the size is taken out of the words; prices, counts and codes are left alone', () => {
  for (const [t, sizes, rest] of [['كوتشي مقاس ٤٢', ['42'], 'كوتشي'], ['مقاس 42 كوتشي', ['42'], 'كوتشي'], ['كوتشي 42', ['42'], 'كوتشي'], ['هودي XL', ['XL'], 'هودي'], ['هودي اكس لارج', ['XL'], 'هودي'], ['تيشيرت 2XL', ['2XL', 'XXL'], 'تيشيرت'], ['طقم اطفال 6 سنين', ['6 سنين'], 'طقم اطفال']]) assert.deepEqual(typedSize(t), { sizes, rest }, t);
  for (const t of ['', '42', 'XL', 'مقاس 42', 'فستان 50 جنيه', 'تحت 50', 'جاكيت خصم 50', 'طقم 3 قطع', 'كود 45', 'ليفايز 501', 'فستان 2026', 'شنطة لابتوب']) assert.equal(typedSize(t), null, t);
});
test('only the pieces that have the typed size in stock come back', async () => {
  for (const t of ['كوتشي مقاس 42', 'مقاس 42 كوتشي', 'كوتشي 42']) assert.deepEqual(await slugs(t), ['free1', 'k1', 'k3'], t);
  assert.deepEqual(await slugs('هودي XL'), ['h1']); assert.deepEqual(await slugs('هودي XXL'), ['h2']); assert.deepEqual(await slugs('طقم اطفال 6 سنين'), ['t1']);
  assert.deepEqual(await slugs('كوتشي مقاس 42', '/stores/ts-store/products?'), ['free1', 'k1', 'k3'], 'inside a shop too');
});
test('a size nobody has does not empty the page, and plain searches are as before', async () => {
  const r = await get(`/search?q=${encodeURIComponent('كوتشي مقاس 46')}`); assert.equal(r.total, 4); assert.deepEqual(r.typedSize, { size: '46', applied: false });
  assert.deepEqual(await slugs('كوتشي'), ['free1', 'k1', 'k2', 'k3']); assert.equal((await get(`/search?q=${encodeURIComponent('كوتشي')}&sizes=43`)).total, 1);
});
test('«ستور» next to a name is not searched as a word («مستورد»)', async () => {
  const r = await get(`/search?q=${encodeURIComponent('انا ستور')}`); assert.ok(!r.items.some((p) => p.slug === 'b1'));
  assert.equal((await get(`/search?q=${encodeURIComponent('نور ستور')}`)).matchedStore?.slug, 'ts-store');
});

test('a product sold without counting stock has all its sizes, in the typed size, the side filter and the facet', async () => {
  assert.deepEqual(await slugs('كوتشي مقاس 42'), ['free1', 'k1', 'k3']); assert.deepEqual(await slugs('كوتشي 42', '/stores/ts-store/products?'), ['free1', 'k1', 'k3']);
  const side = await get(`/search?q=${encodeURIComponent('كوتشي')}&sizes=42`); assert.equal(side.total, 3);
  assert.equal(side.facets.sizes.find((x) => x.size === '42').n, 3); assert.equal((await get(`/search?q=${encodeURIComponent('كوتشي')}&colors=${encodeURIComponent('#FF0000')}`)).total, 1);
  assert.deepEqual(await slugs('طقم اطفال 8 سنين'), ['free2']); assert.deepEqual(await slugs('طقم من 7 ل 9 سنين'), ['free2']);
  assert.ok(!(await slugs('كوتشي مقاس 42')).includes('k2'), 'a counted size that ran out stays hidden');
});
test('a typed price is a price filter', async () => {
  for (const [t, min, max, rest] of [['فستان تحت 500', 0, 500, 'فستان'], ['كوتشي اقل من ٤٠٠ جنيه', 0, 400, 'كوتشي'], ['شنطة من 200 ل 400', 200, 400, 'شنطة'], ['جاكيت فوق 1000', 1000, 1e7, 'جاكيت'], ['شنطة ب 300', 210, 330, 'شنطة']]) assert.deepEqual(typedPrice(t), { min, max, rest }, t);
  for (const t of ['تحت 500', 'مقاس من 38 ل 42 كوتشي', 'طقم من 4 ل 6 سنين', 'جاكيت خصم 50%', 'لحد 50% خصم', 'ليفايز 501', 'برفان 100 مل', 'كوتشي 42']) assert.equal(typedPrice(t), null, t);
  assert.deepEqual(await slugs('كوتشي تحت 500'), ['k1', 'k2', 'k3']); assert.deepEqual(await slugs('كوتشي فوق 800'), ['free1']);
  const r = await get(`/search?q=${encodeURIComponent('كوتشي مقاس 42 تحت 500')}`); assert.deepEqual(r.items.map((p) => p.slug).sort(), ['k1', 'k3']); assert.equal(r.searchNote.ar, 'بنعرض: مقاس 42 · لحد 500 ج.م');
  const none = await get(`/search?q=${encodeURIComponent('كوتشي تحت 50')}`); assert.equal(none.total, 4); assert.equal(none.typedPrice.applied, false); assert.match(none.searchNote.ar, /مفيش حاجة بالسعر ده/);
  assert.equal((await get(`/search?q=${encodeURIComponent('انا ستور')}`)).matchedStore, null);
});

test('a word nobody uses does not mix the page; half a word is completed', async () => {
  assert.deepEqual(await slugs('هودي عاكس للضوء'), ['h1', 'h2', 'hr']);
  assert.deepEqual(await slugs('برف رجالي'), ['pf']);
  assert.deepEqual(await slugs('ابحث عن شنطه خامه كويسه'), ['bag']);
  assert.equal((await get(`/search?q=${encodeURIComponent('هودي عاكس للضوء')}`)).match, 'partial', 'the page still says that not every word was found');
});
