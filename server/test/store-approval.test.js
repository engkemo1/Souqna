import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-store-approval-${randomUUID()}.db`);
process.env.JWT_SECRET = `store-approval-secret-${randomUUID()}-long-enough`;
process.env.ADMIN_KEY = `store-approval-admin-${randomUUID()}`;
process.env.MEDIA_DIR = path.join(os.tmpdir(), `souqna-store-approval-${randomUUID()}`);
process.env.BCRYPT_ROUNDS = '10';

const { app } = await import('../src/index.js');
const { q } = await import('../src/db/index.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const call = async (method, url, body, token, extra = {}) => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const admin = (method, url, body) => call(method, `/admin${url}`, body, null, { 'x-admin-key': process.env.ADMIN_KEY });
const join = (n, extra = {}) => call('POST', '/auth/register', { name: 'منى', store_name: `محل ${n}`, phone: `0101234567${n}`, password: 'secret-123', ...extra });
const category = (token) => call('POST', '/owner/categories', { name_ar: 'ركن المفاجآت', name_en: 'Surprise corner' }, token);
let shop; let token;

test('a new shop is a request: the team sees it at once', async () => {
  const r = await join(1, { kind: 'ملابس حريمي', address: 'شارع الاستاد' });
  assert.equal(r.status, 201); assert.equal(r.body.store.status, 'pending');
  token = r.body.token; shop = r.body.store;
  const list = (await admin('GET', '/applications')).body;
  assert.equal(list.counts.pending, 1);
  assert.equal(list.items[0].kind, 'ملابس حريمي'); assert.equal(list.items[0].address, 'شارع الاستاد');
  assert.equal((await admin('GET', '/notifications')).body.applicationsNew, 1);
});

test('until it is approved it can sign in and look, but every write is refused', async () => {
  assert.equal((await call('GET', '/auth/me', null, token)).status, 200);
  assert.equal((await call('GET', '/owner/overview', null, token)).status, 200);
  const writes = [
    ['POST', '/owner/products', {}], ['PUT', '/owner/products/1', {}], ['PATCH', '/owner/products/1', {}], ['DELETE', '/owner/products/1'], ['POST', '/owner/products/bulk', {}],
    ['POST', '/owner/media', {}], ['POST', '/owner/media/preview', {}], ['POST', '/owner/ai/product', {}], ['PATCH', '/owner/variants/1', {}],
    ['POST', '/owner/categories', {}], ['POST', '/owner/category-requests', {}], ['POST', '/owner/offers', {}], ['POST', '/owner/banners', {}], ['POST', '/owner/stories', {}],
    ['POST', '/owner/promotions', {}], ['PUT', '/owner/promotions/settings', {}], ['POST', '/owner/staff', {}], ['PUT', '/owner/store', {}], ['PUT', '/owner/store/theme', {}],
    ['PUT', '/owner/store/design', {}], ['POST', '/owner/store/logo', {}], ['POST', '/owner/services', {}], ['PUT', '/owner/desk/goal', {}], ['PATCH', '/owner/orders/1/status', {}],
    ['POST', '/pos/sales', {}], ['POST', '/pos/stock/receive', {}], ['POST', '/pos/shifts/open', {}],
  ];
  for (const [m, url, body] of writes) {
    const r = await call(m, url, body, token);
    assert.equal(r.status, 403, `${m} ${url}`); assert.equal(r.body.error.code, 'store_pending', `${m} ${url}`);
  }
  assert.equal(q.val('SELECT COUNT(*) FROM products WHERE store_id=?', [shop.id]), 0);
});

test('while it waits it can still turn its alerts on, read its inbox and change its password', async () => {
  assert.equal((await call('POST', '/push/fcm/owner', { token: `device-${'w'.repeat(30)}` }, token)).status, 201);
  assert.equal((await call('GET', '/push/inbox', null, token)).status, 200);
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/waiting-shop', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } };
  const on = await call('POST', '/owner/push/subscribe', sub, token);
  assert.notEqual(on.body?.error?.code, 'store_pending'); assert.ok(on.status < 300, JSON.stringify(on.body));
  const pw = await call('POST', '/auth/change-password', { current: 'secret-123', password: 'better-456' }, token);
  assert.equal(pw.status, 200); token = pw.body.token;
});

test('it can complete its request while it waits, without counting as a new one', async () => {
  const r = await call('PUT', '/owner/application', { store_name: 'محل منى', kind: 'أحذية', address: 'ميدان المحطة', instagram: 'instagram.com/mona', note: 'عندي 40 قطعة' }, token);
  assert.equal(r.status, 200); assert.equal(r.body.status, 'pending'); assert.equal(r.body.times, 1);
  const item = (await admin('GET', '/applications')).body.items[0];
  assert.equal(item.name, 'محل منى'); assert.equal(item.kind, 'أحذية'); assert.equal(item.note, 'عندي 40 قطعة');
  await join(2);
  assert.equal((await call('PUT', '/owner/application', { store_name: 'محل 2' }, token)).body.error.fields.store_name, 'name_taken');
});

test('a rejection shows its reason; the shop fixes it and sends it again', async () => {
  const no = await admin('POST', `/applications/${shop.id}/reject`, { reason: 'العنوان مش واضح' });
  assert.equal(no.status, 200); assert.match(no.body.message.text, /العنوان مش واضح/); assert.equal(no.body.message.phone, '01012345671');
  assert.equal((await category(token)).body.error.code, 'store_rejected');
  assert.equal((await call('GET', '/owner/application', null, token)).body.reviewNote, 'العنوان مش واضح');
  const again = await call('PUT', '/owner/application', { store_name: 'محل منى', address: 'ميدان المحطة، جنب البنك' }, token);
  assert.equal(again.body.status, 'pending'); assert.equal(again.body.reviewNote, null); assert.equal(again.body.times, 2);
  const item = (await admin('GET', '/applications')).body.items.find((x) => x.id === shop.id);
  assert.equal(item.lastReason, 'العنوان مش واضح'); assert.equal(item.times, 2); assert.equal(item.kind, 'أحذية');
});

test('saving the shop details in the admin never approves or drops the request', async () => {
  for (const status of ['active', 'suspended']) {
    assert.equal((await admin('PATCH', `/stores/${shop.slug}`, { delivery_zone: 'الفلل', status })).status, 200);
    assert.equal(q.val('SELECT status FROM stores WHERE id=?', [shop.id]), 'pending');
  }
  const r = await admin('POST', '/stores/bulk', { slugs: [shop.slug], action: 'suspend' });
  assert.equal(r.body.skipped, 1); assert.equal(q.val('SELECT status FROM stores WHERE id=?', [shop.id]), 'pending');
});

test('the team may prepare the shop before approving it', async () => {
  const key = await admin('POST', `/stores/${shop.slug}/as/categories`, { name_ar: 'صنادل', name_en: 'Sandals' });
  assert.ok(key.status < 300, JSON.stringify(key.body));
  const visit = (await admin('POST', `/stores/${shop.slug}/login-as`, {})).body.token;
  assert.equal((await call('GET', '/auth/me', null, visit)).body.user.adminVisit, true);
  const made = await category(visit); assert.ok(made.status < 300, JSON.stringify(made.body));
});

test('after the approval the same session can add, and the request is closed', async () => {
  const ok = await admin('POST', `/applications/${shop.id}/approve`, {});
  assert.equal(ok.status, 200); assert.match(ok.body.message.text, /اتفعّل/);
  assert.equal((await call('GET', '/auth/me', null, token)).body.store.status, 'active');
  const r = await call('POST', '/owner/categories', { name_ar: 'ركن الصيف الجديد', name_en: 'Fresh summer corner' }, token);
  assert.ok(r.status < 300, JSON.stringify(r.body));
  assert.equal((await call('PUT', '/owner/application', { store_name: 'تاني' }, token)).body.error.code, 'already_approved');
  assert.equal((await admin('POST', `/applications/${shop.id}/approve`, {})).status, 409);
});

test('activating a waiting shop from the shops list is an approval too', async () => {
  const st = q.get("SELECT id, slug FROM stores WHERE name_ar='محل 2'");
  assert.equal((await admin('POST', '/stores/bulk', { slugs: [st.slug], action: 'activate' })).body.done, 1);
  assert.equal(q.val('SELECT status FROM stores WHERE id=?', [st.id]), 'active');
});

test('the request is completed in small steps, and says what is still missing', async () => {
  const made = await join(5); const tk = made.body.token; const id = made.body.store.id; const put = (b) => call('PUT', '/owner/application', b, tk); const keys = (r) => r.body.missing.map((m) => m.key);
  const first = await call('GET', '/owner/application', null, tk); assert.deepEqual(keys(first), ['kind', 'pieces', 'where', 'address']); assert.equal(first.body.login, '01012345675');
  let r = await put({ kind: 'ملابس حريمي، أحذية', pieces: 'some' }); assert.equal(r.status, 200); assert.equal(r.body.storeName, 'محل 5'); assert.ok(!keys(r).includes('kind'));
  r = await put({ sells_from: 'street', city: 'طوخ', address: 'شارع المحطة', map_url: 'https://www.google.com/maps?q=30.35,31.2', hours: { open: '11:00', close: '23:00', off: 5 } });
  assert.deepEqual(keys(r), []); assert.deepEqual(r.body.hours, { open: '11:00', close: '23:00', off: 5 }); assert.equal(r.body.kind, 'ملابس حريمي، أحذية');
  assert.equal((await put({ map_url: 'https://evil.example/x' })).body.error.fields.map_url, 'map_url_invalid');
  assert.equal((await put({ phone2: '123' })).body.error.fields.phone2, 'phone_invalid');
  r = await put({ instagram: 'https://www.facebook.com/mona.store?ref=x', phone2: '٠١١١٢٣٤٥٦٧٨' }); assert.equal(r.body.phone2, '01112345678');
  assert.deepEqual({ ...q.get('SELECT instagram, facebook FROM stores WHERE id=?', [id]) }, { instagram: null, facebook: 'mona.store' });
  const item = (await admin('GET', '/applications')).body.items.find((x) => x.id === id); assert.equal(item.sellsFrom, 'street'); assert.equal(item.missing.length, 0); assert.equal(item.instagram, 'https://www.facebook.com/mona.store?ref=x');
  r = await put({ instagram: 'محل منى' }); assert.equal(r.body.instagram, 'محل منى'); assert.deepEqual({ ...q.get('SELECT instagram, facebook FROM stores WHERE id=?', [id]) }, { instagram: null, facebook: null }, 'a bare name is for the team, not a guessed link');
  r = await put({ sells_from: 'online', instagram: '' }); assert.deepEqual(keys(r), ['page']);
  r = await put({ sells_from: 'home' }); assert.deepEqual(keys(r), []); assert.equal(r.body.mapUrl, ''); assert.equal(r.body.hours, null);
});

test('the logo can be sent while the shop waits, and only then', async () => {
  const { default: sharp } = await import('sharp'); const png = await sharp({ create: { width: 200, height: 200, channels: 3, background: '#03244D' } }).png().toBuffer();
  const send = async (tk) => { const f = new FormData(); f.append('file', new Blob([png], { type: 'image/png' }), 'l.png'); const res = await fetch(`http://127.0.0.1:${server.address().port}/api/owner/application/logo`, { method: 'POST', headers: { Authorization: `Bearer ${tk}` }, body: f }); return { status: res.status, body: await res.json() }; };
  const tk = (await join(6)).body.token; const r = await send(tk); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.ok(r.body.logo);
  assert.equal((await send(token)).body.error.code, 'already_approved');
});
