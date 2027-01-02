import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-bride-${randomUUID()}.db`);
process.env.JWT_SECRET = `bride-secret-${randomUUID()}-long-enough`;
process.env.ADMIN_KEY = `bride-admin-${randomUUID()}`;
const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body, admin) => {
  const form = body instanceof FormData;
  const res = await fetch(`${base}/api${url}`, { method, headers: { ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...(admin ? { 'x-admin-key': process.env.ADMIN_KEY } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const png = new Blob([await sharp({ create: { width: 60, height: 40, channels: 3, background: 'red' } }).png().toBuffer()], { type: 'image/png' });
const fd = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) (Array.isArray(v) ? v : [v]).forEach((x) => (x instanceof Blob ? f.append(k, x, 'a.png') : f.append(k, String(x)))); return f; };
const form = { name: 'ندى علي', phone: '٠١٠١٢٣٤٥٦٧٨', budget: '20000', wedding_date: '2027-06', notes: 'بحب الأوف وايت' };
let token; let id; let items; let opt;
const view = async () => (await call('GET', `/bride/${token}`)).body.request;
const team = async () => (await call('GET', `/admin/brides/${id}`, null, true)).body.request;

test('she sends her whole list with a budget and photos', async () => {
  const list = [{ name: 'بيجامة قطن', qty: 6, group: 'home' }, { name: 'روب', qty: 2, group: 'home', note: 'أبيض' }, { name: 'طقم ملايات', qty: 4, group: 'linen' }];
  assert.equal((await call('POST', '/brides', fd({ ...form, items: '[]' }))).status, 422);
  assert.equal((await call('POST', '/brides', fd({ ...form, phone: '0123', items: JSON.stringify(list) }))).status, 422);
  const r = await call('POST', '/brides', fd({ ...form, items: JSON.stringify(list), photos: [png] }));
  assert.equal(r.status, 201); token = r.body.token;
  const v = await view(); items = v.items;
  assert.deepEqual([v.items.length, v.budget, v.photos.length, v.status, v.open], [3, 20000, 1, 'new', true]);
  const l = (await call('GET', '/admin/brides', null, true)).body; id = l.items[0].id; assert.equal(l.items[0].phone, '01012345678'); assert.equal(l.items[0].unread, true);
  assert.equal((await call('GET', '/admin/notifications', null, true)).body.bridesNew, 1);
});

test('choices stay hidden until the team publishes, and cost and supplier never reach her', async () => {
  await call('POST', `/admin/brides/${id}/items/${items[0].id}/options`, fd({ title: 'بيجامة ساتان', price: 300, cost: 210, supplier: 'مصنع المحلة', supplier_phone: '01099999999', photos: [png, png] }), true);
  const r = await call('POST', `/admin/brides/${id}/items/${items[0].id}/options`, fd({ title: 'بيجامة قطن سادة', price: 250, cost: 180, supplier: 'مصنع المحلة' }), true);
  assert.equal(r.status, 201); assert.equal(r.body.request.status, 'preparing'); assert.equal(r.body.request.drafts, 2);
  assert.equal((await call('POST', `/admin/brides/${id}/items/${items[0].id}/options`, fd({ title: 'من غير سعر' }), true)).status, 422);
  assert.equal((await view()).items[0].options.length, 0);
  assert.equal((await call('POST', `/admin/brides/${id}/publish`, {}, true)).body.request.status, 'ready');
  assert.equal((await call('POST', `/admin/brides/${id}/publish`, {}, true)).status, 422);
  const v = await view(); opt = v.items[0].options;
  assert.equal(opt.length, 2); assert.equal(opt[0].images.length, 2); assert.equal((await fetch(base + opt[0].images[0])).status, 200);
  assert.ok(!/المحلة|210|01099999999|cost|supplier/.test(JSON.stringify(v)));
});

test('she can split a thing between two choices; the total and the profit follow', async () => {
  await call('POST', `/bride/${token}/pick`, { option: opt[0].id, qty: 4 });
  const v = (await call('POST', `/bride/${token}/pick`, { option: opt[1].id, qty: 2 })).body.request;
  assert.deepEqual([v.total, v.chosen], [4 * 300 + 2 * 250, 1]);
  const t = await team(); assert.deepEqual([t.cost, t.profit], [4 * 210 + 2 * 180, 4 * 90 + 2 * 70]);
  assert.equal((await call('POST', `/bride/${token}/pick`, { option: 99999, qty: 1 })).status, 404);
});

test('«عاوزة غيرهم», a product from the site, and a choice reused from before', async () => {
  await call('POST', `/bride/${token}/items/${items[1].id}/more`, { note: 'أطول شوية' });
  let t = await team(); assert.equal(t.items[1].moreNote, 'أطول شوية'); assert.equal(t.unread, true);
  const store = insert('stores', { slug: 'mahal', code: 'MHL', name_ar: 'محل', name_en: 'shop', whatsapp: '01011111111', status: 'active', owner_id: q.val('SELECT id FROM users LIMIT 1') ?? insert('users', { email: 'o@x.co', password_hash: 'x', name: 'o' }) });
  const p = insert('products', { store_id: store, slug: 'robe', name_ar: 'روب استان', name_en: 'robe', sku: 'RB1', price: 400, status: 'active' });
  t = (await call('POST', `/admin/brides/${id}/items/${items[1].id}/options`, { product_id: p }, true)).body.request;
  assert.deepEqual([t.items[1].options[0].title, t.items[1].options[0].price, t.items[1].options[0].link, t.items[1].options[0].supplier], ['روب استان', 400, '/s/mahal/p/robe', 'محل']);
  const lib = (await call('GET', `/admin/brides/library?q=${encodeURIComponent('ساتان')}`, null, true)).body.items; assert.equal(lib.length, 1);
  t = (await call('POST', `/admin/brides/${id}/items/${items[1].id}/options`, { copy_from: lib[0].id, price: 320 }, true)).body.request;
  const copy = t.items[1].options[1]; assert.deepEqual([copy.title, copy.price, copy.cost, copy.images.length], ['بيجامة ساتان', 320, 210, 2]);
  t = (await call('POST', `/admin/brides/${id}/publish`, {}, true)).body.request; assert.equal(t.items[1].moreNote, null);
  const hers = await view(); assert.equal(hers.items[1].options.length, 2); assert.ok(!/mahal|محل|\/s\//.test(JSON.stringify(hers)), 'she is never told which shop it comes from');
});

test('she edits her list, then confirms: from there it is locked until the team reopens it', async () => {
  let v = (await call('POST', `/bride/${token}/items`, { name: 'شبشب بيت', qty: 3, group: 'home' })).body.request; const added = v.items.at(-1);
  v = (await call('PATCH', `/bride/${token}/items/${added.id}`, { qty: 5 })).body.request; assert.equal(v.items.at(-1).qty, 5);
  assert.equal((await call('DELETE', `/bride/${token}/items/${added.id}`)).body.request.items.length, 3);
  v = (await call('POST', `/bride/${token}/confirm`, {})).body.request; assert.deepEqual([v.status, v.open], ['confirmed', false]);
  for (const [m, u, b] of [['POST', 'pick', { option: opt[0].id, qty: 1 }], ['POST', 'items', { name: 'حاجة', qty: 1 }], ['DELETE', `items/${items[2].id}`, null], ['POST', 'confirm', {}]]) assert.equal((await call(m, `/bride/${token}/${u}`, b)).status, 409, u);
  assert.equal((await call('PATCH', `/admin/brides/${id}/options/${opt[0].id}`, { price: 999 }, true)).status, 409, 'the price she agreed to does not change behind her back');
  assert.equal((await call('DELETE', `/admin/brides/${id}/options/${opt[0].id}`, null, true)).status, 409);
  assert.equal((await call('PATCH', `/admin/brides/${id}/options/${opt[0].id}`, { cost: 200 }, true)).body.request.items[0].options[0].cost, 200);
  await call('PATCH', `/admin/brides/${id}`, { status: 'ready' }, true); assert.equal((await call('POST', `/bride/${token}/pick`, { option: opt[1].id, qty: 0 })).status, 200);
  await call('POST', `/bride/${token}/confirm`, {});
});

test('buying: each thing that arrives shows on her page; messages go both ways', async () => {
  await call('PATCH', `/admin/brides/${id}`, { status: 'buying', deposit: 500 }, true);
  await call('PATCH', `/admin/brides/${id}/items/${items[0].id}`, { bought: true }, true);
  const v = await view(); assert.deepEqual([v.bought, v.items[0].bought, v.deposit], [1, true, 500]);
  await call('POST', `/bride/${token}/message`, fd({ body: 'عايزة أغير لون', photo: png })); await call('POST', `/admin/brides/${id}/message`, { body: 'تمام' }, true);
  assert.deepEqual((await view()).messages.map((m) => m.who), ['customer', 'team']);
});

test('a phone can turn on alerts with the private link alone', async () => {
  const sub = { endpoint: 'https://push.example.com/abc', keys: { p256dh: 'k', auth: 'a' } };
  assert.equal((await call('POST', '/track/push/subscribe', { tokens: [token, 'notarealtoken123'], subscription: sub })).body.orders, 1);
  assert.equal((await call('POST', '/push/fcm/shopper', { token: 'device-token-1234567890', trackTokens: [token] })).body.orders, 1);
});

test('deleting leaves nothing behind', async () => {
  assert.equal((await call('DELETE', `/admin/brides/${id}`, null, true)).status, 200);
  for (const t of ['bride_items', 'bride_options', 'bride_files', 'bride_messages']) assert.equal(q.val(`SELECT COUNT(*) FROM ${t}`), 0, t);
  assert.equal((await call('GET', `/bride/${token}`)).status, 404);
});
test('her own writing is read as a list', async () => {
  const { readList, writeList, STARTER } = await import('../../web/src/lib/bride.js');
  const list = readList('6 بيجامات\n- ١٢ فوط\nلحاف، 3 شنط\n1. لبس مقاس 40\n\nبيجامات');
  assert.deepEqual(list.map((i) => [i.name, i.qty, i.group]), [['بيجامات', 7, 'home'], ['فوط', 12, 'linen'], ['لحاف', 1, 'linen'], ['شنط', 3, 'out'], ['لبس مقاس 40', 1, 'other']]);
  assert.deepEqual(readList(writeList(list)), list, 'writing it back changes nothing');
  assert.deepEqual(readList(writeList(STARTER.map(([, name, qty]) => ({ name, qty })))).map((i) => [i.group, i.name, i.qty]), STARTER);
  assert.ok(readList('س'.repeat(200))[0].name.length <= 80);
});
