import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

test('women: matching sets («طقم»), shirts spelled شيميز, coats, tunics, basics and «دريس» dresses come first; sneakers (كوتشي) and abayas do not', async () => {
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
    const mk = (name_ar, extra = {}) => insert('products', { store_id: store, slug: `p-${randomUUID().slice(0, 8)}`, name_ar, name_en: '', price: 400, status: 'active', department: 'women', ...extra });
    for (let i = 0; i < 6; i++) mk(`كوتشي حريمي ${i}`, { sold_count: 900, featured: 1 });
    for (let i = 0; i < 6; i++) mk(`عباية سوداء ${i}`, { sold_count: 800 });
    for (let i = 0; i < 4; i++) mk(`ترنج رياضي ${i}`, { sold_count: 700 });
    for (let i = 0; i < 3; i++) mk(`إسدال ${i}`);
    mk('شيميز ميسون'); mk('شيميز صدفة'); mk('كوت جوخ شموخ'); mk('تونيك محجبات'); mk('بيزيك كم'); mk('دريس لانا'); mk('دريس روز'); mk('عباية كاچوال لارا'); mk('طقم كارلا'); for (let i = 0; i < 6; i++) mk(`بنطلون جينز ${i}`, { featured: 1 }); mk('جاكيت جينز'); mk('بالطو صوف'); mk('ترنج حريمي ناعم'); mk('جاكيت كاجوال'); for (let i = 0; i < 3; i++) mk(`فستان سهرة طويل ${i}`, { sold_count: 990 }); mk('دريس سواريه', { sold_count: 990 }); mk('فستان زفاف'); mk('سوت دارين'); mk('سوتات كاچوال'); mk('سوتيان قطن', { sold_count: 950 }); mk('طقم رنيم'); mk('طقم اكسسوار ذهبي', { sold_count: 950 }); mk('طقم حلق وخاتم', { sold_count: 950 }); mk('طقم أواني تقديم', { sold_count: 950 });
    mk('كوتشي حريمي جينز أبيض وأسود'); mk('Soire dress'); // a sneaker named «جينز» is a shoe, not casual clothes; «Soire dress» is an evening dress
    const get = async (page) => (await (await fetch(`${base}/search?department=women&page=${page}`)).json()).items.map((x) => x.name?.ar || x.name);
    const names = [...await get(1), ...await get(2), ...await get(3)]; // 52 products at 24 per page: the last ones (the sneaker, the evening dress) sit on page 3
    const wanted = ['شيميز ميسون', 'شيميز صدفة', 'كوت جوخ شموخ', 'تونيك محجبات', 'بيزيك كم', 'دريس لانا', 'دريس روز', 'طقم كارلا', 'طقم رنيم', 'سوت دارين', 'سوتات كاچوال', 'جاكيت جينز', 'بالطو صوف', 'ترنج حريمي ناعم', 'جاكيت كاجوال'];
    const lastCasualWanted = () => Math.max(...wanted.map((w) => names.indexOf(w)));
    const firstOther = names.findIndex((n) => /كوتشي|عباية|إسدال|اكسسوار|حلق|أواني|سوتيان/.test(n));
    for (const w of [...wanted, 'ترنج رياضي 0', 'ترنج رياضي 3']) assert.ok(names.indexOf(w) >= 0 && names.indexOf(w) < firstOther, `${w} must come before sneakers, abayas and the rest, got index ${names.indexOf(w)} (first other at ${firstOther})`);
    assert.ok(names.indexOf('جاكيت جينز') >= 0 && names.indexOf('جاكيت جينز') < 25, `a denim jacket is a jacket (not a pair of jeans) and shows in the first rotation, got index ${names.indexOf('جاكيت جينز')}`);
    assert.ok(names.indexOf('كوتشي حريمي جينز أبيض وأسود') > lastCasualWanted(), 'a sneaker whose name has «جينز» still comes after the clothes');
    assert.ok(names.indexOf('Soire dress') > lastCasualWanted(), '«Soire dress» is an evening dress: after the casual wear');
    const evening = names.map((n, k) => (/سهرة|سواريه|زفاف/.test(n) ? k : -1)).filter((k) => k >= 0);
    const lastWanted = Math.max(...wanted.map((w) => names.indexOf(w)));
    assert.equal(evening.length, 5, 'all 5 evening / occasion dresses are listed');
    assert.ok(Math.min(...evening) > lastWanted, `evening dresses come AFTER the casual wear and everyday dresses (last casual at ${lastWanted}, first evening at ${Math.min(...evening)})`);
    assert.ok(Math.max(...evening) < firstOther, `evening dresses come BEFORE sneakers, abayas, tracksuits and the rest (last evening at ${Math.max(...evening)}, first other at ${firstOther})`);
  } finally { server.close(); }
});
