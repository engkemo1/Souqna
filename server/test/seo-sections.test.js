// Section pages for search engines: kinds of a merged section keep an address of their own, old addresses lead there, names never repeat themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-seo-${randomUUID()}.db`);
process.env.JWT_SECRET = `seo-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.ADMIN_KEY = 'test-admin-key-0123456789'; process.env.NODE_ENV = 'test';
const { db, insert, q } = await import('../src/db/index.js');
const { runCleanup } = await import('../src/lib/catalog-cleanup.js');
const { indexableKinds, kindIndexable, kindPages, movedPath, sectionProducts } = await import('../src/lib/seo-sections.js');
const { sectionPageTitle, sectionTitle } = await import('@souqna/shared/catalog');

const dep = (slug, name, parent) => insert('departments', { slug, name_ar: name, name_en: slug, sizes_json: '[]', sort: 900, active: 1, parent_slug: parent });
dep('se_home', 'بيجامات وملابس بيت', 'women'); dep('se_paj', 'بيجامة', 'se_home'); dep('se_robe', 'روب', 'se_home');
const u = insert('users', { name: 'O', email: 'o@seo.test', password_hash: 'x' });
const s = insert('stores', { owner_id: u, slug: 'seo', code: 'SEO', name_ar: 'seo', name_en: 'seo', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222', departments: ',se_paj,se_robe,' });
q.run('UPDATE stores SET search_indexable=1 WHERE id=?', [s]);
let n = 0; const add = (department, times) => { for (let i = 0; i < times; i++) { n += 1; insert('products', { store_id: s, slug: `se${n}`, name_ar: `موديل ${n}`, name_en: `m${n}`, price: 10, status: 'active', track_stock: 0, department }); } };
add('se_paj', 7); add('se_robe', 3); add('se_home', 2);
const r = runCleanup(db, { run_key: 'seo-1', operations: [
  { op: 'attr', slug: 'se_home', key: 'kind', ar: 'النوع', en: 'Type', options: [{ v: 'pajama', ar: 'بيجامة', page: 'بيجامات حريمي' }, { v: 'robe', ar: 'روب', page: 'أرواب حريمي' }, { v: 'other', ar: 'غير كده' }] },
  { op: 'merge', from: 'se_paj', to: 'se_home', set: { kind: 'pajama' } }, { op: 'merge', from: 'se_robe', to: 'se_home', set: { kind: 'robe' } }] }, { apply: true, backupVerified: true });

test('a big kind has a page of its own, a small one or nearly the whole section does not', () => {
  assert.deepEqual(r.errors, []);
  assert.deepEqual(kindPages('se_home').map((k) => [k.v, k.n]), [['pajama', 7], ['robe', 3]]);
  assert.deepEqual(indexableKinds().filter((k) => k.slug === 'se_home').map((k) => k.v), ['pajama']);
  assert.equal(kindIndexable({ n: 11 }, 12), false);
});
test('the address of a closed section leads to the page of what it became', () => { assert.equal(movedPath(db, 'se_paj'), '/c/se_home/pajama'); assert.equal(movedPath(db, 'women'), null); });
test('its products are linked, only its own', () => { assert.equal(sectionProducts('se_home').length, 12); assert.equal(sectionProducts('se_home', { key: 'kind', v: 'robe' }).length, 3); });
test('titles', () => {
  assert.equal(sectionTitle('جاكيتات', 'men'), 'جاكيتات رجالي'); assert.equal(sectionTitle('جاكيتات بناتي', 'kids'), 'جاكيتات بناتي'); assert.equal(sectionTitle('سلاسل', 'accessories'), 'سلاسل');
  assert.ok(sectionPageTitle('مستلزمات وإكسسوارات أطفال وحاجات كتير').length <= 65);
});
