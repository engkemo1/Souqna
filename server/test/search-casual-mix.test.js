import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

test('sections: casual first, every casual type takes turns, then the rest in a mix; same for men, women and kids', async () => {
  process.env.DB_FILE = path.join(os.tmpdir(), `souqna-mix-${randomUUID()}.db`);
  process.env.JWT_SECRET = `mix-${randomUUID()}`;
  const { default: routes } = await import('../src/routes/public.js');
  const { errorHandler } = await import('../src/lib/errors.js');
  const { insert } = await import('../src/db/index.js');
  const app = express(); app.use(express.json()); app.use('/api', routes); app.use(errorHandler);
  const server = createServer(app); await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  try {
    const user = insert('users', { name: 'Mix', email: `${randomUUID()}@example.test`, password_hash: 'x' });
    const store = insert('stores', { owner_id: user, slug: `mix-${randomUUID().slice(0, 8)}`, code: 'MIX', name_ar: 'محل', name_en: 'Shop' });
    for (const dept of ['women', 'men', 'kids']) {
      const mk = (name_ar, name_en = '', extra = {}) => insert('products', { store_id: store, slug: `p-${randomUUID().slice(0, 8)}`, name_ar, name_en, price: 400, status: 'active', department: dept, featured: 0, sold_count: 0, ...extra });
      // tracksuits sell best and are many: they must not own the top
      for (let i = 0; i < 6; i++) mk(`ترنج رياضي ${i}`, '', { sold_count: 500 - i, featured: 1 });
      for (let i = 0; i < 3; i++) mk(`تيشيرت قطن ${i}`); for (let i = 0; i < 3; i++) mk(`بنطلون جينز ${i}`); for (let i = 0; i < 3; i++) mk(`هودي شتوي ${i}`); for (let i = 0; i < 3; i++) mk(`جاكيت ${i}`); for (let i = 0; i < 3; i++) mk(`سوت كاجوال ${i}`);
      for (let i = 0; i < 5; i++) mk(`عباية سوداء ${i}`, '', { sold_count: 900 }); for (let i = 0; i < 5; i++) mk(`فستان سهرة ${i}`); for (let i = 0; i < 3; i++) mk(`بجامه قطيفه ${i}`); mk('طرحة قطن');
      mk('ترنج رياضي للجنسين', '', { audience: 'unisex', featured: 1, sold_count: 9999 }); mk('ترنج رياضي حريمي بنات', '', { audience: dept === 'kids' ? 'girls' : dept, featured: 0 });
      const get = async (page) => (await (await fetch(`${base}/search?department=${dept}&page=${page}`)).json()).items.map((x) => x.name?.ar || x.name);
      const names = [...await get(1), ...await get(2)];
      const casual = (n) => /تيشيرت|بنطلون|هودي|جاكيت|سوت/.test(n);
      const firstOther = names.findIndex((n) => !casual(n));
      assert.ok(firstOther >= 15, `${dept}: all 15 casual products come first, got first non-casual at ${firstOther}`);
      assert.ok(names.slice(firstOther).every((n) => !casual(n)), `${dept}: nothing casual after the others start`);
      const top5 = names.slice(0, 5).map((n) => n.split(' ')[0]);
      assert.ok(new Set(top5).size >= 5, `${dept}: the first screen mixes types, got ${top5}`);
      assert.deepEqual([...await get(1), ...await get(2)], names, `${dept}: same order on a second visit (stable all day)`);
      assert.equal(new Set(names).size, names.length, `${dept}: paging never repeats a product`);
      const rest = names.slice(firstOther);
      const lastDress = rest.map((n) => /فستان/.test(n)).lastIndexOf(true); const firstAbaya = rest.findIndex((n) => /عباية/.test(n)); const firstOther3 = rest.findIndex((n) => !/فستان|عباية/.test(n));
      assert.ok(rest.slice(0, 5).every((n) => /فستان/.test(n)), `${dept}: evening dresses come right after the casual wear, got ${rest.slice(0, 5)}`);
      assert.ok(lastDress < firstAbaya, `${dept}: abayas come after the dresses`);
      const lastAbaya = rest.map((n) => /عباية/.test(n)).lastIndexOf(true); const firstTrack = rest.findIndex((n) => /ترنج/.test(n));
      assert.ok(firstTrack > lastAbaya, `${dept}: tracksuits come after the abayas`);
      assert.ok(firstAbaya < firstOther3, `${dept}: abayas come before the remaining kinds`);
      const trk = names.filter((n) => /ترنج/.test(n)); const u = trk.findIndex((n) => /للجنسين/.test(n));
      if (dept !== 'kids') assert.ok(u === -1 || u > trk.findIndex((n) => /حريمي بنات/.test(n)), `${dept}: a unisex tracksuit comes after the ones made for this audience`);
    }
  } finally { server.close(); }
});
