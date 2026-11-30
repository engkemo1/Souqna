// The home page gets its own «أحذية» shelf (after accessories) that gathers every shoe section, and shoes no longer repeat in the men / women / kids shelves.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-shoerail-${randomUUID()}.db`);
process.env.JWT_SECRET = `sr-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.NODE_ENV = 'test';
const { default: publicRoutes } = await import('../src/routes/public.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q } = await import('../src/db/index.js');
const app = express(); app.use(express.json()); app.use('/api', publicRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const get = async (u) => (await fetch(`http://127.0.0.1:${server.address().port}/api${u}`)).json();

const ownerId = insert('users', { name: 'O', email: 'o@sr.test', password_hash: 'x' });
const storeId = insert('stores', { owner_id: ownerId, slug: 'sr-store', code: 'SR1', name_ar: 'م', name_en: 'S', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222' });
const ids = {};
const add = (key, ar, dept) => { const id = insert('products', { store_id: storeId, slug: `sr-${key}`, name_en: key, name_ar: ar, price: 300, status: 'active', track_stock: 1, stock: 9, department: dept }); ids[key] = id; };
insert('departments', { slug: 'sr_wshoes', name_ar: 'أحذية حريمي', name_en: 'W shoes', parent_slug: 'women', sort: 1, active: 1, visibility: 'visible' });
const dep = (parent) => q.get("SELECT slug FROM departments WHERE parent_slug=? AND slug NOT LIKE 'shoes%' LIMIT 1", [parent])?.slug || parent;
add('menShoe', 'كوتشي رجالي', 'shoes');
add('womenShoe', 'صندل حريمي', 'sr_wshoes');
add('shirt', 'قميص رجالي', dep('men'));
add('acc', 'نظارة', 'accessories');

test('women and men get their own shoe shelves after accessories, without repeating in the men / women shelves', async () => {
  const r = await get('/marketplace');
  const rails = r.deptRails.map((x) => ({ name: x.name?.ar, ids: x.items.map((i) => i.id) }));
  const w = rails.find((x) => x.name === 'أحذية حريمي'); const m = rails.find((x) => x.name === 'أحذية رجالي');
  assert.ok(w && m, JSON.stringify(rails.map((x) => x.name)));
  assert.deepEqual(w.ids, [ids.womenShoe]); assert.deepEqual(m.ids, [ids.menShoe]);
  for (const x of rails) if (x !== w && x !== m) assert.ok(!x.ids.includes(ids.menShoe) && !x.ids.includes(ids.womenShoe), `${x.name} repeats a shoe`);
  const names = rails.map((x) => x.name);
  assert.ok(names.indexOf('أحذية حريمي') > names.findIndex((_, i) => rails[i].ids.includes(ids.acc)));
  assert.ok(names.indexOf('أحذية رجالي') > names.indexOf('أحذية حريمي'));
});
