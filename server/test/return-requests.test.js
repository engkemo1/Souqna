// «عايز أبدّل أو أرجّع» from the private order page, the team's answer, and the coupon for a review with a photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import sharp from 'sharp';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-ret-${randomUUID()}.db`);
process.env.MEDIA_DIR = path.join(os.tmpdir(), `souqna-ret-${randomUUID()}`);
process.env.JWT_SECRET = `ret-jwt-secret-${randomUUID()}-0123456789`; process.env.ADMIN_KEY = `ret-admin-key-${randomUUID()}`; process.env.NODE_ENV = 'test';
const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const { sectionOf } = await import('../src/lib/admin-staff.js');
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }));
async function req(method, url, body, admin = false) {
  const form = body instanceof FormData;
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...(admin ? { 'x-admin-key': process.env.ADMIN_KEY } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined });
  const buf = Buffer.from(await res.arrayBuffer()); let json = null; try { json = JSON.parse(buf.toString()); } catch { /* a picture */ }
  return { status: res.status, body: json, buf };
}
const u = insert('users', { name: 'O', email: 'o@ret.test', password_hash: 'x', role: 'owner' });
const store = insert('stores', { owner_id: u, slug: 'ret', code: 'RET', name_ar: 'محل', name_en: 'shop', return_days: 5 });
let n = 0;
const product = (sizes, extra = {}) => { n += 1; const id = insert('products', { store_id: store, slug: `r-${n}`, name_ar: `قطعة ${n}`, name_en: `p${n}`, price: 200, status: 'active', track_stock: 1, stock: sizes.reduce((a, s) => a + s[1], 0), ...extra }); return { id, v: sizes.map(([size, stock]) => insert('variants', { product_id: id, size, stock })) }; };
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 19).replace('T', ' ');
function order(lines, { days = 1, status = 'delivered', phone = '01000000001' } = {}) {
  n += 1; const id = insert('orders', { store_id: store, number: `R-${n}`, track_token: randomUUID().replace(/-/g, '').slice(0, 20), customer_name: 'منى', phone, city: 'بنها', address: 'شارع', subtotal: 200, shipping: 30, total: 230, status });
  const items = lines.map(([p, vi, qty = 1]) => insert('order_items', { order_id: id, product_id: p.id, variant_id: p.v[vi], name_ar: 'قطعة', name_en: 'x', size: 'M', price: 200, qty }));
  if (status === 'delivered') insert('order_events', { order_id: id, status, created_at: ago(days) });
  return { id, items, url: `/track/${q.val('SELECT track_token FROM orders WHERE id=?', [id])}` };
}
const vs = (id) => q.val('SELECT stock FROM variants WHERE id=?', [id]); const ps = (id) => q.val('SELECT stock FROM products WHERE id=?', [id]);

test('an exchange: asked once, approved, and the two sizes swap in the stock when it is done', async () => {
  const p = product([['M', 2], ['L', 1], ['XL', 0]]); const o = order([[p, 0]]);
  const v = (await req('GET', `${o.url}/returns`)).body;
  assert.equal(v.days, 5); assert.deepEqual(v.items[0].options.map((x) => x.size), ['L']); assert.equal(v.items[0].reasons.length, 4);
  const ask = { kind: 'exchange', reason: 'size', items: [{ itemId: o.items[0], qty: 1, wantVariantId: p.v[1] }] };
  assert.equal((await req('POST', `${o.url}/returns`, { ...ask, items: [{ ...ask.items[0], wantVariantId: p.v[2] }] })).body.error.code, 'want_sold_out');
  const made = await req('POST', `${o.url}/returns`, ask); assert.equal(made.status, 201); assert.equal(made.body.requests[0].shipBy, 'customer'); assert.equal(made.body.items.length, 0);
  assert.equal((await req('POST', `${o.url}/returns`, ask)).body.error.code, 'return_closed');
  const id = made.body.requests[0].id;
  assert.equal((await req('GET', '/admin/returns')).status, 401);
  assert.equal((await req('PATCH', `/admin/returns/${id}`, { status: 'done' }, true)).status, 409, 'approve first');
  assert.equal((await req('PATCH', `/admin/returns/${id}`, { status: 'approved', shipBy: 'shop', answer: 'المندوب بكرة' }, true)).body.item.shipBy, 'shop');
  assert.equal((await req('GET', `${o.url}/returns`)).body.requests[0].answer, 'المندوب بكرة'); assert.equal(vs(p.v[1]), 1);
  assert.equal((await req('POST', `${o.url}/returns/${id}/cancel`)).status, 409);
  assert.equal((await req('PATCH', `/admin/returns/${id}`, { status: 'done' }, true)).status, 200);
  assert.deepEqual([vs(p.v[0]), vs(p.v[1]), ps(p.id)], [3, 0, 3]);
  assert.equal((await req('PATCH', `/admin/returns/${id}`, { status: 'done' }, true)).status, 200); assert.equal(vs(p.v[0]), 3, 'pressing twice changes nothing');
});
test('the period is the shop\'s; a faulty piece can always be reported for a few days', async () => {
  const p = product([['M', 2]]); const locked = product([['M', 2]], { no_return: 1 });
  assert.equal((await req('GET', `${order([[p, 0]], { days: 6 }).url}/returns`)).body.items.length, 0);
  assert.equal((await req('GET', `${order([[p, 0]], { status: 'shipped' }).url}/returns`)).body.items.length, 0);
  const o = order([[locked, 0]]); assert.deepEqual((await req('GET', `${o.url}/returns`)).body.items[0].reasons, ['defect', 'wrong']);
  assert.equal((await req('POST', `${o.url}/returns`, { kind: 'return', reason: 'changed', items: [{ itemId: o.items[0], qty: 1 }] })).status, 409);
  const jpg = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#a00' } }).jpeg().toBuffer();
  const f = new FormData(); f.set('kind', 'return'); f.set('reason', 'defect'); f.set('note', 'مقطوع'); f.set('items', JSON.stringify([{ itemId: o.items[0], qty: 1 }])); f.append('photos', new Blob([jpg], { type: 'image/jpeg' }), 'a.jpg');
  const made = await req('POST', `${o.url}/returns`, f); assert.equal(made.status, 201, JSON.stringify(made.body)); const r = made.body.requests[0]; assert.equal(r.shipBy, 'shop'); assert.equal(r.photos.length, 1);
  const pic = await req('GET', `/admin/returns/${r.id}/file/${r.photos[0]}`, null, true); assert.equal(pic.buf[0], 0xff); assert.equal((await req('GET', `/admin/returns/${r.id}/file/${r.photos[0]}`)).status, 401);
  assert.equal((await req('POST', `${o.url}/returns/${r.id}/cancel`)).body.requests[0].status, 'cancelled');
  const other = order([[p, 0]]); assert.equal((await req('POST', `${other.url}/returns/${r.id}/cancel`)).status, 404, 'another order cannot touch it');
  assert.equal((await req('GET', '/track/nothinghere123/returns')).status, 404); assert.equal(sectionOf('/returns/5'), 'orders');
  assert.equal((await req('GET', '/admin/notifications', null, true)).body.returnsNew, 0);
});
test('a review with a photo earns one small coupon, only when the admin turned it on', async () => {
  const p = product([['M', 2]]); const jpg = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#0a0' } }).jpeg().toBuffer();
  const review = async (o, photo) => { const f = new FormData(); f.set('productId', p.id); f.set('rating', '2'); if (photo) f.append('photos', new Blob([jpg], { type: 'image/jpeg' }), 'a.jpg'); return (await req('POST', `${o.url}/review`, f)).body; };
  assert.equal((await review(order([[p, 0]], { phone: '01000000002' }), true)).reward, null);
  assert.equal((await req('PUT', '/admin/returns/review-reward', { on: true, value: 200, min: 100 }, true)).status, 422);
  assert.equal((await req('PUT', '/admin/returns/review-reward', { on: true }, true)).body.reviewReward.value, 20);
  assert.equal((await review(order([[p, 0]], { phone: '01000000002' }), false)).reward, null);
  const got = (await review(order([[p, 0]], { phone: '01000000002' }), true)).reward; assert.equal(got.value, 20);
  assert.deepEqual({ ...q.get('SELECT type, value, min_subtotal, usage_limit FROM platform_coupons WHERE code=?', [got.code]) }, { type: 'fixed', value: 20, min_subtotal: 300, usage_limit: 1 });
  assert.equal((await review(order([[p, 0]], { phone: '01000000002' }), true)).reward, null, 'once a month');
});
test('the app is told about an update only after the admin writes its number, and its visits are counted as the app', async () => {
  assert.equal((await req('GET', '/app/release')).body.latest, 0);
  assert.equal((await req('PUT', '/admin/status/app-release', { latest: 4, min: 5, url: 'https://play.google.com/x' }, true)).status, 422);
  assert.equal((await req('PUT', '/admin/status/app-release', { latest: 5, min: 4, url: 'https://evil.test/x' }, true)).status, 422);
  assert.equal((await req('PUT', '/admin/status/app-release', { latest: 5, min: 4, url: 'https://play.google.com/x' }, true)).status, 200);
  assert.equal((await req('GET', '/app/release')).body.min, 4); assert.equal(sectionOf('/status/app-release'), 'system');
  const { recordJourney } = await import('../src/lib/journeys.js');
  assert.equal(recordJourney({ sid: 'a'.repeat(18), vid: 'b'.repeat(24), meta: { src: 'app', w: 360, h: 780 }, events: [{ t: 'page', p: '/market-cart', ts: Date.now() }] }, { ua: 'TwistApp/4 (Android; Mobile)' }), true);
  assert.deepEqual({ ...q.get('SELECT source, browser, os, device FROM visit_sessions') }, { source: 'app', browser: 'أبلكيشن تويست', os: 'Android', device: 'mobile' });
});
test('two pieces cannot be swapped for a size that has one left', async () => {
  const p = product([['M', 3], ['L', 1]]); const o = order([[p, 0, 2]]); const ask = (qty) => req('POST', `${o.url}/returns`, { kind: 'exchange', reason: 'size', items: [{ itemId: o.items[0], qty, wantVariantId: p.v[1] }] });
  assert.equal((await ask(2)).body.error.code, 'want_sold_out'); assert.equal((await ask(1)).status, 201);
});
