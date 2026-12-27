// «الإضافة السريعة»: off for everyone until the admin opens it, offers only what the shop itself used, and never touches other products.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const ADMIN_KEY = 'test-admin-key-0123456789';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-qa-${randomUUID()}.db`);
process.env.JWT_SECRET = `qa-${randomUUID()}-min32charslong-xxxxxxxx`;
process.env.ADMIN_KEY = ADMIN_KEY; process.env.NODE_ENV = 'test';
const { default: adminRoutes } = await import('../src/routes/admin.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q } = await import('../src/db/index.js');
const { nounOf } = await import('../src/lib/quick-add.js');
const { stockStatus } = await import('../src/lib/serialize.js');

const app = express(); app.use(express.json()); app.use('/api/admin', adminRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
const root = `http://127.0.0.1:${server.address().port}/api/admin`;
test.after(() => new Promise((r) => server.close(r)));
const call = async (method, url, body) => { const res = await fetch(root + url, { method, headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY }, body: body ? JSON.stringify(body) : undefined }); const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch { /* */ } return { status: res.status, json, text }; };

const ownerId = insert('users', { name: 'O', email: 'o@qa.test', password_hash: 'x' });
const leaf = q.all("SELECT slug, name_ar FROM departments d WHERE active=1 AND visibility<>'hidden' AND parent_slug IS NOT NULL AND NOT EXISTS (SELECT 1 FROM departments k WHERE k.parent_slug=d.slug AND k.active=1) LIMIT 3");
const mkStore = (slug) => insert('stores', { owner_id: ownerId, slug, code: slug.toUpperCase(), name_ar: slug, name_en: slug, shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222', departments: `,${leaf[2].slug},` });
const A = mkStore('qa-a'); const B = mkStore('qa-b');
let n = 0;
const mk = (store, extra) => { n += 1; return insert('products', { store_id: store, slug: `qa${n}`, name_ar: `م${n}`, name_en: `P${n}`, price: 100, status: 'active', track_stock: 0, stock: 0, ...extra }); };
for (let i = 0; i < 4; i++) mk(A, { department: leaf[0].slug, name_ar: `سوت شتوي ${i}`, sizes_json: '["M","L"]', colors_json: '[{"hex":"#1c1c1e","name_ar":"أسود","name_en":"Black"}]' });
mk(A, { department: leaf[1].slug, sizes_json: '["Free size"]', colors_json: '[{"hex":"#1C1C1E","name_ar":"أسود","name_en":"Black"},{"hex":"#FFFFFF","name_ar":"أبيض","name_en":"White"}]' });
const other = mk(B, { department: leaf[1].slug, sizes_json: '["44"]', track_stock: 1, stock: 7 });
const as = (s, m, u, b) => call(m, `/stores/${s}/as/products${u}`, b);

test('off for every shop until the admin opens it', async () => {
  assert.deepEqual((await as('qa-a', 'GET', '/quick-add')).json, { enabled: false });
  const r = (await call('GET', '/products/quick-add')).json;
  assert.equal(r.mode, 'off'); assert.ok(r.items.every((x) => !x.on));
});

test('open for one shop: that shop gets its own habits, the other still sees nothing', async () => {
  assert.equal((await call('PUT', '/products/quick-add', { mode: 'some', stores: [A] })).status, 200);
  assert.deepEqual((await as('qa-b', 'GET', '/quick-add')).json, { enabled: false });
  assert.deepEqual([(await as('qa-a', 'GET', '/quick-add/on')).json.enabled, (await as('qa-b', 'GET', '/quick-add/on')).json.enabled], [true, false]);
  const i = (await as('qa-a', 'GET', '/quick-add')).json;
  assert.equal(i.enabled, true);
  assert.deepEqual(i.sections.map((s) => s.slug), [leaf[0].slug, leaf[1].slug, leaf[2].slug]); // used most first, then the ones the shop declared
  assert.equal(i.sections[0].noun, 'سوت');
  assert.deepEqual(i.sections[0].sizeSets, [['M', 'L']]);
  assert.deepEqual(i.sizeSets, [['M', 'L'], ['Free size']]);
  assert.deepEqual(i.colors.map((c) => c.name_ar), ['أسود', 'أبيض']);
  assert.deepEqual(i.last, { trackStock: false, noReturn: false });
});

test('a quick product is saved by the normal route, without a count, and is in stock', async () => {
  const r = await as('qa-a', 'POST', '', { name_ar: 'سوت أسود', price: 350, compare_at_price: 450, department: leaf[0].slug, track_stock: false, colors: [{ hex: '#1C1C1E', name_ar: 'أسود', name_en: 'Black' }], sizes: ['M', 'L'], variants: [{ color: '#1C1C1E', size: 'M', stock: 0 }, { color: '#1C1C1E', size: 'L', stock: 0 }] });
  assert.equal(r.status, 201, r.text);
  const id = r.json.product.id; const row = () => q.get('SELECT * FROM products WHERE id=?', [id]);
  assert.equal(row().department, leaf[0].slug); assert.equal(stockStatus(row()), 'in');
  assert.equal((await as('qa-a', 'POST', '/quick-add/opened')).status, 204);
  assert.equal((await as('qa-a', 'POST', '/quick-add/done', { productId: id, seconds: 41, photos: 2 })).status, 204);
  await as('qa-a', 'POST', '/quick-add/done', { productId: id, seconds: 41, photos: 2 }); // sent twice: counted once
  const rep = (await call('GET', '/products/quick-add')).json;
  assert.deepEqual([rep.added, rep.seconds, rep.opens], [1, 41, 1]);
  // «خلص» and back
  assert.equal((await as('qa-a', 'POST', `/quick-add/${id}/sold-out`, { out: true })).status, 200);
  assert.equal(stockStatus(row()), 'out');
  assert.equal((await as('qa-a', 'GET', '/quick-add/recent')).json.items[0].soldOut, true);
  await as('qa-a', 'POST', `/quick-add/${id}/sold-out`, { out: false });
  assert.equal(stockStatus(row()), 'in');
});

test('counted pieces are never wiped, and one shop cannot touch another', async () => {
  assert.equal((await as('qa-b', 'POST', `/quick-add/${other}/sold-out`, { out: true })).status, 400);
  assert.equal((await as('qa-a', 'POST', `/quick-add/${other}/sold-out`, { out: true })).status, 404);
  assert.equal((await as('qa-a', 'POST', '/quick-add/done', { productId: other, seconds: 5, photos: 1 })).status, 404);
  assert.equal(q.get('SELECT stock FROM products WHERE id=?', [other]).stock, 7);
});

test('the word for one piece', () => {
  assert.equal(nounOf('فساتين'), 'فستان');
  assert.equal(nounOf('جاكيتات أولادي'), 'جاكيت أولادي');
  assert.equal(nounOf('عبايات وإسدالات'), 'عباية');
  assert.equal(nounOf('كيمونو'), 'كيمونو');
  assert.equal(nounOf('فساتين', ['دريس صيفي', 'دريس مشجر', 'دريس سادة', 'فستان']), 'دريس');
});

const dep = (slug, name, parent) => insert('departments', { slug, name_ar: name, name_en: slug, sizes_json: '[]', sort: 900, active: 1, parent_slug: parent });
test('one new sub-section does not lock its parent, and an empty copy of a section is not offered', async () => {
  dep('qa_ling', 'لانجيري تجربة', 'women'); dep('qa_belly', 'بدلة رقص تجربة', 'qa_ling');
  dep('qa_jk', 'جاكيتات تجربة', 'women'); dep('qa_jk2', 'جاكيت تجربة', 'women');
  for (let i = 0; i < 7; i++) mk(B, { department: 'qa_ling' });
  mk(B, { department: 'qa_belly' });
  for (let i = 0; i < 6; i++) mk(B, { department: 'qa_jk' });
  const all = (await as('qa-a', 'GET', '/quick-add')).json.all; const has = (s) => all.some((x) => x.slug === s);
  assert.ok(has('qa_ling') && has('qa_belly') && has('qa_jk')); assert.ok(!has('qa_jk2')); assert.ok(!has('women'));
  const r = await as('qa-a', 'POST', '', { name_ar: 'لانجيري', price: 100, department: 'qa_ling', track_stock: false });
  assert.equal(r.status, 201, r.text);
  assert.equal(q.get('SELECT department FROM products WHERE id=?', [r.json.product.id]).department, 'qa_ling');
  assert.equal((await as('qa-a', 'POST', '', { name_ar: 'حاجة', price: 100, department: 'women', track_stock: false })).status, 400); // a main section is still not a section to file in
  // the name says another section → a question; a name that fits → nothing
  const ask = async (name, d) => (await as('qa-a', 'GET', `/quick-add/check?name=${encodeURIComponent(name)}&department=${d}`)).json.better;
  assert.equal((await ask('جاكيت جلد', 'qa_ling'))?.slug, 'qa_jk');
  assert.equal(await ask('جاكيت جلد', 'qa_jk'), null);
  assert.equal((await as('qa-a', 'GET', `/quick-add/check?name=${encodeURIComponent('لانجيرى')}&department=qa_ling`)).json.taken, true);
  // what is asked follows what is sold
  for (const r of ['beauty', 'accessories', 'kids']) if (!q.get('SELECT 1 FROM departments WHERE slug=?', [r])) dep(r, r, null);
  dep('qa_perf', 'عطور تجربة', 'beauty'); dep('qa_face', 'مكياج تجربة', 'beauty'); dep('qa_neck', 'سلاسل تجربة', 'accessories'); dep('qa_boot', 'بوت تجربة', 'women'); dep('qa_kshoe', 'كوتشيات تجربة', 'kids'); dep('qa_abaya', 'عبايات تجربة', 'women');
  const kinds = Object.fromEntries((await as('qa-a', 'GET', '/quick-add')).json.all.map((x) => [x.slug, x.kind]));
  assert.deepEqual(['qa_perf', 'qa_face', 'qa_neck', 'qa_boot', 'qa_kshoe', 'qa_abaya', 'qa_jk'].map((s) => kinds[s]), ['perfume', 'beauty', 'one', 'shoes', 'kids_shoes', 'abaya', 'clothes']);
  // the full editor offers the same section too
  const pick = (await call('GET', '/stores/qa-a/as/category-picker')).json.departments;
  assert.deepEqual(['qa_ling', 'qa_belly', 'women'].map((s) => { const x = pick.find((d) => d.slug === s); return [x.leaf, x.self]; }), [[false, true], [true, false], [false, false]]);
  const h = (await call('GET', '/products/quick-add')).json.sections;
  assert.ok(h.blocked.some((x) => x.slug === 'qa_ling')); assert.ok(h.twins.some((g) => g.some((x) => x.slug === 'qa_jk2')));
});
