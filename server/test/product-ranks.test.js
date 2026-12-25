// The stored "what kind of product is this?" answers (lib/product-ranks.js) must never be out of date: a renamed product or category moves at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-ranks-${randomUUID()}.db`);
process.env.JWT_SECRET = `rk-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.NODE_ENV = 'test';
const { default: publicRoutes } = await import('../src/routes/public.js');
const { insert, q } = await import('../src/db/index.js');
const { deptAncestors, deptSubtree } = await import('../src/lib/departments.js');
const { fillRanks } = await import('../src/lib/product-ranks.js');
const app = express(); app.use('/api', publicRoutes);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const newest = async () => (await (await fetch(`http://127.0.0.1:${server.address().port}/api/marketplace`)).json()).newest.map((x) => x.slug);

const owner = insert('users', { name: 'O', email: 'o@rk.test', password_hash: 'x' });
const store = insert('stores', { owner_id: owner, slug: 'rk', code: 'RK1', name_ar: 'م', name_en: 'S', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222' });
const cat = insert('categories', { store_id: store, slug: 'c', name_ar: 'تيشيرتات', name_en: 'T' });
const add = (slug, ar, category = null) => insert('products', { store_id: store, slug, name_en: slug, name_ar: ar, price: 300, status: 'active', track_stock: 0, department: 'women', category_id: category });
const a = add('a', 'تيشيرت قطن'); add('b', 'فستان'); add('c', 'هودي', cat);

test('a renamed product or category changes place at once, also when another program renames it', async () => {
  fillRanks(1000);
  assert.equal(q.val('SELECT COUNT(*) FROM product_ranks'), 3, 'every product has its answers stored');
  assert.deepEqual((await newest()).sort(), ['a', 'b', 'c']);
  const other = new DatabaseSync(process.env.DB_FILE); // an import script on the server
  other.prepare('UPDATE products SET name_ar=? WHERE id=?').run('صنية شبكة', a); other.close();
  assert.deepEqual((await newest()).sort(), ['b', 'c'], 'a shabka tray never shows on the home shelves');
  q.run('UPDATE categories SET name_ar=? WHERE id=?', ['صواني شبكة', cat]);
  assert.deepEqual(await newest(), ['b']);
  q.run('UPDATE products SET name_ar=? WHERE id=?', ['تيشيرت', a]);
  assert.deepEqual((await newest()).sort(), ['a', 'b']);
});

test('the section tree follows every change', () => {
  assert.deepEqual(deptSubtree('rk_top'), ['rk_top']);
  insert('departments', { slug: 'rk_top', name_ar: 'أ', name_en: 'a', sort: 1, active: 1 });
  insert('departments', { slug: 'rk_sub', name_ar: 'ب', name_en: 'b', parent_slug: 'rk_top', sort: 1, active: 1 });
  assert.deepEqual(deptSubtree('rk_top'), ['rk_top', 'rk_sub']);
  assert.deepEqual(deptAncestors('rk_sub'), ['rk_top']);
  q.run("UPDATE departments SET parent_slug='women' WHERE slug='rk_sub'");
  assert.deepEqual(deptAncestors('rk_sub'), ['women']);
});
