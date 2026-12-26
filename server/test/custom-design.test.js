import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-custom-${randomUUID()}.db`);
process.env.JWT_SECRET = `custom-secret-${randomUUID()}-long-enough`;
process.env.ADMIN_KEY = `custom-admin-${randomUUID()}`;
const { app } = await import('../src/index.js');
const { q } = await import('../src/db/index.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body, admin) => {
  const form = body instanceof FormData;
  const res = await fetch(`${base}/api${url}`, { method, headers: { ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...(admin ? { 'x-admin-key': process.env.ADMIN_KEY } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const png = new Blob([await sharp({ create: { width: 60, height: 40, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer()], { type: 'image/png' });
const fd = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) (Array.isArray(v) ? v : [v]).forEach((x) => (x instanceof Blob ? f.append(k, x, 'a.png') : f.append(k, x))); return f; };
const base0 = { name: 'منى أحمد', phone: '٠١٠١٢٣٤٥٦٧٨', details: 'تيشيرتات للدفعة' };
let token; let id; let sizes;

test('every kind on the page is accepted, dresses and suits too (they used to be refused)', async () => {
  let n = 0;
  for (const kind of ['dress', 'suit', 'graduation']) { const r = await call('POST', '/custom-requests', { ...base0, phone: `0101234560${n++}`, kind }); assert.equal(r.status, 201, kind); assert.ok(r.body.token); }
  assert.equal((await call('POST', '/custom-requests', { ...base0, phone: '0123' })).status, 422);
});

test('a request with a design and photos; the private link shows it all and hides the phone', async () => {
  const design = { garment: 'tshirt', color: '#111111', front: { logo: { x: 150, y: 120, w: 90 }, text: { value: 'دفعة 2027', x: 200, y: 300, size: 30, color: '#ffffff' } }, back: null };
  const r = await call('POST', '/custom-requests', fd({ ...base0, kind: 'graduation', qty: '80', design: JSON.stringify(design), photos: [png, png], logo_front: png, preview_front: png }));
  assert.equal(r.status, 201); token = r.body.token;
  const v = (await call('GET', `/custom/${token}`)).body.request;
  assert.equal(v.photos.length, 2); assert.equal(v.design.front.text.value, 'دفعة 2027'); assert.ok(v.logos.front && v.previews.front);
  assert.ok(!JSON.stringify(v).includes('01012345678'));
  const img = await fetch(base + v.logos.front); assert.equal(img.headers.get('content-type'), 'image/webp');
  assert.ok((await sharp(Buffer.from(await img.arrayBuffer())).metadata()).hasAlpha, 'a transparent logo stays transparent');
  assert.equal((await call('GET', '/custom/doesnotexist123')).status, 404);
  assert.equal((await call('POST', '/custom-requests', fd({ ...base0, phone: '01012345699', design: '{"garment":"x"}' }))).status, 422);
  const it = (await call('GET', '/admin/custom-requests', null, true)).body.items.find((x) => x.track_token === token); id = it.id;
  assert.equal(it.phone, '01012345678'); assert.equal(it.photos.length, 2);
});

test('offer → changes → new offer → accepted; an old offer can no longer be accepted', async () => {
  assert.equal((await call('POST', `/admin/custom-requests/${id}/offer`, { price: 100, deposit: 200 }, true)).status, 422);
  const o1 = (await call('POST', `/admin/custom-requests/${id}/offer`, fd({ price: '16000', deposit: '5000', days: '10', note: 'قطن', photo: png }), true)).body.item.offers[0];
  assert.ok(o1.image);
  assert.equal((await call('POST', `/custom/${token}/offer/${o1.id}`, { answer: 'changes' })).status, 422);
  const v1 = (await call('POST', `/custom/${token}/offer/${o1.id}`, { answer: 'changes', note: 'عايزين الاسم أكبر' })).body.request;
  assert.equal(v1.status, 'contacted'); assert.equal(v1.messages.at(-1).body, 'عايزين الاسم أكبر');
  assert.equal((await call('GET', '/admin/custom-requests', null, true)).body.items.find((x) => x.id === id).unread, true);
  const o2 = (await call('POST', `/admin/custom-requests/${id}/offer`, { price: 15000 }, true)).body.item.offers[0];
  const o3 = (await call('POST', `/admin/custom-requests/${id}/offer`, { price: 14000, deposit: 4000 }, true)).body.item.offers[0];
  assert.equal((await call('POST', `/custom/${token}/offer/${o2.id}`, { answer: 'accept' })).status, 409);
  const v = (await call('POST', `/custom/${token}/offer/${o3.id}`, { answer: 'accept' })).body.request;
  assert.deepEqual([v.status, v.price, v.deposit], ['agreed', 14000, 4000]);
});

test('messages go both ways', async () => {
  assert.equal((await call('POST', `/custom/${token}/message`, fd({}))).status, 422);
  assert.equal((await call('POST', `/custom/${token}/message`, fd({ body: 'ده اللوجو الجديد', photo: png }))).body.request.messages.at(-1).who, 'customer');
  const m = (await call('POST', `/admin/custom-requests/${id}/message`, { body: 'وصل، شكرًا' }, true)).body.item;
  assert.equal(m.messages.at(-1).who, 'team'); assert.equal(m.unread, false);
});

test('the sizes link: each member writes and corrects his own, nobody sees the others, and it closes when work starts', async () => {
  sizes = (await call('POST', `/custom/${token}/sizes`, {})).body.request.sizes.token;
  assert.equal((await call('POST', `/custom/${token}/sizes`, {})).body.request.sizes.token, sizes, 'the link does not change');
  const a = (await call('POST', `/custom-sizes/${sizes}`, { name: 'علي', size: 'L' })).body;
  await call('POST', `/custom-sizes/${sizes}`, { name: 'سارة', size: 'M' }); await call('POST', `/custom-sizes/${sizes}`, { name: 'كريم', size: 'L' });
  await call('POST', `/custom-sizes/${sizes}`, { name: 'علي', size: 'XL', id: a.id, key: a.key });
  await call('POST', `/custom-sizes/${sizes}`, { name: 'حد تاني', size: 'S', id: a.id, key: 'wrong-key-000' });
  const pub = (await call('GET', `/custom-sizes/${sizes}`)).body;
  assert.equal(pub.count, 4); assert.ok(!JSON.stringify(pub).includes('سارة'));
  const v = (await call('GET', `/custom/${token}`)).body.request.sizes;
  assert.deepEqual(v.totals, [{ size: 'S', n: 1 }, { size: 'M', n: 1 }, { size: 'L', n: 1 }, { size: 'XL', n: 1 }]);
  assert.equal((await call('DELETE', `/custom/${token}/sizes/${v.people[3].id}`)).body.request.sizes.people.length, 3);
  await call('PATCH', `/admin/custom-requests/${id}`, { status: 'in_progress' }, true);
  assert.equal((await call('POST', `/custom-sizes/${sizes}`, { name: 'متأخر', size: 'M' })).status, 409);
});

test('deleting a request leaves nothing behind', async () => {
  assert.equal((await call('DELETE', `/admin/custom-requests/${id}`, null, true)).status, 200);
  for (const t of ['custom_files', 'custom_offers', 'custom_messages', 'custom_people']) assert.equal(q.val(`SELECT COUNT(*) FROM ${t} WHERE request_id=?`, [id]), 0, t);
});
