// «لبس رمضان» and «لبس العيد»
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto'; import { createServer } from 'node:http';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-occ-${randomUUID()}.db`); process.env.JWT_SECRET = `occ-${randomUUID()}-${randomUUID()}`; process.env.ADMIN_KEY = `occ-${randomUUID()}`; process.env.NODE_ENV = 'test';
const { app } = await import('../src/index.js'); const { q, insert } = await import('../src/db/index.js'); const { OCCASIONS, occasionTitle, occasionAt } = await import('@souqna/shared');
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r)); test.after(() => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }));
const get = async (u) => { const r = await fetch(`http://127.0.0.1:${server.address().port}${u}`); return { status: r.status, body: await r.json().catch(() => null) }; };

test('titles carry the coming year, and the texts fit a search result', () => {
  for (const [k, o] of Object.entries(OCCASIONS)) { assert.ok(occasionTitle(k).length <= 70, occasionTitle(k)); assert.ok(o.description.length >= 90 && o.description.length <= 160, `${k} ${o.description.length}`); assert.ok(o.faq.length >= 3 && o.rows.length >= 5); assert.equal(occasionAt(`${o.path}/`), k); }
  assert.match(occasionTitle('ramadan', Date.parse('2027-01-02')), /رمضان 2027/); assert.match(occasionTitle('eid', Date.parse('2027-05-01')), /العيد 2028/); assert.doesNotMatch(occasionTitle('eid', Date.parse('2031-01-01')), /\d|\{/);
});
q.run('PRAGMA foreign_keys=OFF');
test('rows: in stock, with a photo, no more than three of a shop first, nothing unsuitable, within the budget', async () => {
  const u = insert('users', { name: 'O', email: 'o@occ.test', password_hash: 'x', role: 'owner' }); const media = insert('media', mediaRow());
  const shop = (slug) => insert('stores', { owner_id: u, slug, code: slug.toUpperCase(), name_ar: slug, name_en: slug, status: 'active' }); const a = shop('aa'); const b = shop('bb'); let n = 0;
  const add = (store, department, name, extra = {}) => { n += 1; const id = insert('products', { store_id: store, slug: `o-${n}`, name_ar: name, name_en: name, price: 400, status: 'active', track_stock: 0, department, ...extra }); if (extra.photo !== false) insert('product_media', { product_id: id, media_id: media, position: 0, is_primary: 1 }); return id; };
  for (let i = 0; i < 5; i += 1) add(a, 'women_abaya', `عباية ${i}`); add(b, 'women_abaya', 'عباية بب', { price: 900 }); add(b, 'women_abaya', 'لانجيري غلط'); add(b, 'women_abaya', 'خلصت', { track_stock: 1, stock: 0 });
  const r = (await get('/api/occasions/ramadan')).body; const row = r.rows.find((x) => x.key === 'abaya');
  assert.equal(row.items.length, 6); assert.equal(row.items.slice(0, 4).filter((p) => p.store.slug === 'bb').length, 1, 'the second shop is not buried'); assert.ok(!row.items.some((p) => /لانجيري|خلصت/.test(p.name.ar))); assert.equal(r.rows.length, 1, 'rows with little are not shown');
  assert.equal((await get('/api/occasions/ramadan?max=500')).body.rows[0].items.length, 5); assert.equal((await get('/api/occasions/ramadan?max=7')).body.max, 0); assert.equal((await get('/api/occasions/xmas')).status, 404);
});
test('the feast is in spring: light clothes come instead of winter ones, and gifts are taken in turns', async () => {
  const u = q.get('SELECT id FROM users').id; const m = q.get('SELECT id FROM media').id; const s = insert('stores', { owner_id: u, slug: 'cc', code: 'CC', name_ar: 'cc', name_en: 'cc', status: 'active' }); let n = 0;
  const add = (department, name) => { n += 1; const id = insert('products', { store_id: s, slug: `w-${n}`, name_ar: name, name_en: name, price: 100, status: 'active', track_stock: 0, department }); insert('product_media', { product_id: id, media_id: m, position: 0, is_primary: 1 }); };
  for (let i = 0; i < 6; i += 1) { add('kids_boys', `طقم أولادي ${i}`); add('kids_boys', `جاكيت مبطن ${i}`); } add('shoes', 'حذاء كلاسيك'); add('shoes', 'هاف بوت'); add('shoes', 'شبشب');
  for (let i = 0; i < 4; i += 1) { add('perfumes', `برفان ${i}`); add('perfumes', `اسبراي ${i}`); add('women_bags', `شنطة ${i}`); }
  const eid = (await get('/api/occasions/eid')).body; const boys = eid.rows.find((r) => r.key === 'boys').items.map((p) => p.name.ar); assert.equal(boys.length, 6); assert.ok(!boys.some((x) => /جاكيت/.test(x)));
  assert.deepEqual(eid.rows.find((r) => r.key === 'shoes_men').items.at(-1).name.ar, 'هاف بوت', 'kept, last, when there is little else');
  const gifts = (await get('/api/occasions/ramadan')).body.rows.find((r) => r.key === 'gifts').items.map((p) => p.name.ar); assert.match(gifts[0], /برفان/); assert.match(gifts[1], /شنطة/); assert.ok(!gifts.some((x) => /اسبراي/.test(x)));
});
function mediaRow() { const cols = q.all("SELECT name, type, \"notnull\" AS nn, dflt_value AS d, pk FROM pragma_table_info('media')"); return Object.fromEntries(cols.filter((c) => c.nn && c.d == null && !c.pk).map((c) => [c.name, /INT|REAL/i.test(c.type) ? 100 : '[]'])); }
