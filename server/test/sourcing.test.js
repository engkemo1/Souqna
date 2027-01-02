// «مش لاقيها؟ نوفرهالك» end to end: what is missing, asking the customer, his answer on his own page, the shops' answers, the price and his reply.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-sourcing-${randomUUID()}.db`);
process.env.JWT_SECRET = `src-${randomUUID()}-min32charslong-xxxxxxxx`;
process.env.ADMIN_KEY = `src-admin-${randomUUID()}`;
const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const base = `http://127.0.0.1:${server.address().port}/api`;
const call = async (method, url, body, admin) => {
  const form = body instanceof FormData;
  const res = await fetch(base + url, { method, headers: { ...(body && !form ? { 'content-type': 'application/json' } : {}), ...(admin ? { 'x-admin-key': process.env.ADMIN_KEY } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined });
  return { status: res.status, type: res.headers.get('content-type'), body: await (res.headers.get('content-type')?.includes('json') ? res.json() : res.arrayBuffer()) };
};
const admin = (m, u, b) => call(m, `/admin/sourcing${u}`, b, true);
const png = await sharp({ create: { width: 700, height: 500, channels: 3, background: '#aa3322' } }).png().toBuffer();
const form = (o, photos = 0) => { const f = new FormData(); Object.entries(o).forEach(([k, v]) => f.set(k, v)); for (let i = 0; i < photos; i++) f.append('photos', new Blob([png], { type: 'image/png' }), `p${i}.png`); return f; };
const who = { name: 'حنان علي', phone: '01012345678', address: 'شارع المحطة، بنها' };
let token; let id;
const mine = async () => (await call('GET', `/sourcing/${token}`)).body.request;
const item = async () => (await admin('GET', '')).body.items.find((x) => x.id === id);

test('a bare request arrives and the team sees exactly what is missing', async () => {
  const r = await call('POST', '/sourcing', form({ title: 'جاكيت', budget: '900', ...who }));
  assert.equal(r.status, 201); token = r.body.token;
  const list = (await admin('GET', '')).body; id = list.items[0].id;
  assert.deepEqual(list.items[0].missing, ['photo', 'details', 'size', 'color', 'audience']);
});
test('the team asks; the customer completes it on his page and the product itself is updated', async () => {
  const a = await admin('POST', `/${id}/ask`, { fields: ['photo', 'size', 'brand'], note: 'ولو معاك اسم الموديل ابعته' });
  assert.equal(a.status, 200); assert.equal(a.body.item.status, 'info');
  let x = await mine();
  assert.deepEqual(x.asks.map((k) => k.key), ['photo', 'size', 'brand']); assert.match(x.messages[0].body, /المقاس/);
  assert.equal((await admin('POST', `/${id}/ask`, {})).status, 422);
  const c = await call('POST', `/sourcing/${token}/details`, form({ size: 'L', color: 'أسود', audience: 'men', kind: 'clothes', details: 'جلد طبيعي' }, 2));
  assert.equal(c.status, 200);
  x = await item();
  assert.equal(x.status, 'new'); assert.equal(x.unread, true); assert.equal(x.size, 'L'); assert.equal(x.photos.length, 2);
  assert.deepEqual(x.asks.map((k) => k.key), ['brand'], 'only what he did not answer stays'); assert.deepEqual(x.missing, []);
  assert.match(x.messages.at(-1).body, /لمين: رجالي/);
  assert.equal((await admin('POST', `/${id}/seen`)).status, 200); assert.equal((await item()).unread, false);
});
test('photos: his page and the shops each have their own address, and a chat photo is never given to a shop', async () => {
  const f = new FormData(); f.set('body', 'دي بطاقتي'); f.set('photo', new Blob([png], { type: 'image/png' }), 'id.png');
  await call('POST', `/sourcing/${token}/message`, f);
  const x = await item();
  assert.ok(x.sharePhotos.every((u) => !u.includes(token)));
  const shared = await call('GET', x.sharePhotos[0].replace('/api', '')); assert.equal(shared.status, 200); assert.equal(shared.type, 'image/jpeg');
  const chat = x.messages.at(-1).image; assert.equal((await call('GET', chat.replace('/api', ''))).status, 200);
  assert.equal((await call('GET', `/sourcing/photo/${x.photo_key}/${chat.split('/').pop()}`)).status, 404);
  assert.equal((await call('GET', `/sourcing/${x.photo_key}`)).status, 404, 'the photo key does not open his page');
});
test('the shops: who was asked, what each one said, and asking again keeps the answer', async () => {
  const owner = insert('users', { name: 'O', email: 'o@src.test', password_hash: 'x' });
  const s = insert('stores', { owner_id: owner, slug: 'src-1', code: 'SR1', name_ar: 'محل الأناقة', name_en: 'S1', status: 'active', phone: '01099998888' });
  assert.equal((await admin('PUT', `/${id}/stores/${s}`, { answer: 'yes', price: 600 })).status, 404);
  await admin('POST', `/${id}/stores`, { storeIds: [s] });
  const y = await admin('PUT', `/${id}/stores/${s}`, { answer: 'yes', price: 600, note: 'بكرة يوصل' });
  assert.equal(y.body.item.asked[0].price, 600);
  assert.equal((await admin('POST', `/${id}/stores`, { storeIds: [s] })).body.item.asked[0].answer, 'yes');
});
test('the price: cost and supplier stay with the team; he can ask for a change, then accept', async () => {
  assert.equal((await admin('POST', `/${id}/quote`, { price: 800, days: 3, cost: 600, supplier: 'محل الأناقة' })).body.item.status, 'quoted');
  const x = await mine();
  assert.equal(x.quotePrice, 800); assert.equal(x.quoteDays, 3);
  assert.ok(!JSON.stringify(x).includes('الأناقة') && !('cost_price' in x) && !('asked' in x), 'he never sees where it comes from or what it cost');
  await admin('PATCH', `/${id}`, { team_note: 'زبونة مهمة', admin_note: 'متاح لحد الخميس' });
  assert.equal((await mine()).note, 'متاح لحد الخميس'); assert.ok(!JSON.stringify(await mine()).includes('زبونة مهمة'));
  await call('POST', `/sourcing/${token}/respond`, { answer: 'changes', note: 'غالي شوية' });
  assert.equal((await item()).status, 'new');
  await admin('POST', `/${id}/quote`, { price: 750 });
  assert.equal((await item()).cost_price, 600, 'a second price keeps the cost');
  assert.equal((await call('POST', `/sourcing/${token}/respond`, { accept: true })).status, 200, 'the old page still answers');
  assert.equal((await item()).status, 'approved');
  assert.equal((await call('POST', `/sourcing/${token}/details`, form({ size: 'XL' }))).status, 409);
  assert.equal((await call('POST', `/sourcing/${token}/respond`, { accept: true })).status, 409);
});
test('the team can correct the product, and deleting takes its photos and messages with it', async () => {
  assert.equal((await admin('PATCH', `/${id}`, { title: 'جاكيت جلد رجالي', brand: 'Zara', link: '' })).body.item.title, 'جاكيت جلد رجالي');
  assert.equal((await admin('PATCH', `/${id}`, { link: 'javascript:alert(1)' })).status, 422);
  await admin('DELETE', `/${id}`);
  assert.equal(q.val('SELECT COUNT(*) FROM sourcing_files WHERE request_id=?', [id]) + q.val('SELECT COUNT(*) FROM sourcing_messages WHERE request_id=?', [id]), 0);
});
test('a request from before (one photo saved as text) still opens', async () => {
  const old = insert('sourcing_requests', { number: 'RQ-OLD', track_token: 'oldtoken1234', title: 'شنطة', photo: `data:image/jpeg;base64,${(await sharp(png).jpeg().toBuffer()).toString('base64')}`, name: 'م', phone: '01012345678', address: 'عنوان' });
  const x = (await admin('GET', '')).body.items.find((i) => i.id === old);
  assert.equal(x.photos.length, 1); assert.ok(!JSON.stringify(x.photo).includes('base64'));
  for (const u of [x.photo, x.sharePhotos[0], '/api/sourcing/oldtoken1234/photo']) assert.equal((await call('GET', u.replace('/api', ''))).status, 200, u);
});
test('no address is asked for before the price: it comes with the yes', async () => {
  const r = await call('POST', '/sourcing', form({ title: 'جاكيت جلد أسود', details: 'جاكيت جلد أسود حريمي قصير', name: who.name, phone: '01112345678' }));
  assert.equal(r.status, 201); const t = r.body.token; const see = async () => (await call('GET', `/sourcing/${t}`)).body.request;
  assert.equal((await see()).needsAddress, true);
  const row = (await admin('GET', '')).body.items.find((x) => x.track_token === t);
  await admin('PATCH', `/${row.id}`, { quote_price: 700, quote_days: 3, status: 'quoted' });
  const no = await call('POST', `/sourcing/${t}/respond`, { answer: 'accept' });
  assert.equal(no.status, 422); assert.equal(no.body.error?.fields?.address ?? no.body.fields?.address, 'required'); assert.equal((await see()).status, 'quoted', 'a refused yes changes nothing');
  assert.equal((await call('POST', `/sourcing/${t}/respond`, { answer: 'accept', address: 'مدينة نصر، شارع الطيران', governorate: 'Cairo' })).status, 200);
  const after = (await admin('GET', '')).body.items.find((x) => x.track_token === t);
  assert.equal(after.status, 'approved'); assert.equal(after.address, 'مدينة نصر، شارع الطيران'); assert.equal(after.governorate, 'Cairo'); assert.equal((await see()).needsAddress, false);
});
