// Questions under a product, a friends' vote, a shared list, an order sent as a gift, and the shops nearby.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-soc-${randomUUID()}.db`);
process.env.MEDIA_DIR = path.join(os.tmpdir(), `souqna-soc-${randomUUID()}`);
process.env.JWT_SECRET = `soc-jwt-secret-${randomUUID()}-0123456789`; process.env.ADMIN_KEY = `soc-admin-key-${randomUUID()}`; process.env.NODE_ENV = 'test';
const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const { sectionOf } = await import('../src/lib/admin-staff.js');
const { cleanTalk, shopQuestions, answerQuestion } = await import('../src/lib/product-questions.js');
const { openNow, pointInLink, followShortLinks } = await import('../src/lib/near-stores.js');
const { giftField, giftNotes } = await import('../src/lib/gift.js');
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }));
async function req(method, url, body, headers = {}) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const admin = { 'x-admin-key': process.env.ADMIN_KEY };
const u = insert('users', { name: 'O', email: 'o@soc.test', password_hash: 'x', role: 'owner' });
const shop = (slug, extra = {}) => insert('stores', { owner_id: u, slug, code: slug.toUpperCase(), name_ar: `محل ${slug}`, name_en: slug, status: 'active', ...extra });
const s1 = shop('one', { lat: 30.46, lng: 31.18 }); const s2 = shop('two', { lat: 30.5, lng: 31.2 });
let n = 0; const product = (store, extra = {}) => { n += 1; return insert('products', { store_id: store, slug: `p-${n}`, name_ar: `قطعة ${n}`, name_en: `p${n}`, price: 200, status: 'active', track_stock: 0, ...extra }); };
const [a, b, c, d] = [product(s1), product(s1), product(s2), product(s2)];

test('a question: waiting for its asker only, told to the shop and the team, public once answered', async () => {
  const url = '/stores/one/products/p-1/questions';
  assert.equal((await req('POST', url, { text: '01012345678' })).status, 422, 'a number is not a question');
  const made = await req('POST', url, { text: 'القماش بيوبر؟ كلموني 01012345678', name: 'منى احمد' }); assert.equal(made.status, 201); assert.match(made.body.key, /^[a-z0-9]{16,}/);
  assert.equal(made.body.items[0].text, 'القماش بيوبر؟ كلموني'); assert.equal(made.body.items[0].name, 'منى'); assert.ok(made.body.items[0].waiting);
  await req('POST', url, { text: 'القماش بيوبر؟ كلموني', key: made.body.key }); assert.equal(q.val('SELECT COUNT(*) FROM product_questions'), 1, 'pressing twice asks once');
  assert.equal((await req('GET', url)).body.items.length, 0); assert.equal((await req('GET', `${url}?mine=${made.body.key}`)).body.items.length, 1);
  assert.equal((await req('GET', '/admin/questions')).status, 401); assert.equal(sectionOf('/questions/5'), 'reviews');
  const note = (await req('GET', '/admin/notifications?since=2020-01-01%2000:00:00', null, admin)).body; assert.equal(note.questionsNew, 1); assert.equal(note.questions[0].store_name, 'محل one');
  const id = made.body.id;
  assert.equal(shopQuestions(s2, '').items.length, 0); assert.throws(() => answerQuestion(id, { storeId: s2, by: 'shop', answer: 'لا خالص' }), /not found/i, 'another shop cannot answer');
  assert.equal(answerQuestion(id, { storeId: s1, by: 'shop', answer: 'لا مبيوبرش' }).by, 'shop');
  const seen = (await req('GET', url)).body; assert.equal(seen.total, 1); assert.equal(seen.items[0].answer, 'لا مبيوبرش'); assert.ok(!JSON.stringify(seen).includes(made.body.key), 'the private key never leaves');
  assert.equal((await req('PUT', `/admin/questions/${id}`, { hidden: true }, admin)).body.item.status, 'hidden'); assert.equal((await req('GET', url)).body.items.length, 0);
  assert.throws(() => answerQuestion(id, { storeId: s1, by: 'shop', answer: 'تاني' }));
  assert.equal((await req('PUT', `/admin/questions/${id}`, { hidden: false }, admin)).body.item.status, 'answered');
  assert.equal((await req('PUT', `/admin/questions/${id}`, { answer: 'القماش قطن' }, admin)).body.item.by, 'twist');
  assert.equal(cleanTalk('مقاس 42 ب ٣٥٠ جنيه', 100), 'مقاس 42 ب ٣٥٠ جنيه'); assert.equal(cleanTalk('شوف https://x.com/a <b>هنا</b>', 100), 'شوف هنا');
});
test('a vote: one per phone, results after voting, two to four pieces', async () => {
  assert.equal((await req('POST', '/polls', { productIds: [a] })).status >= 400, true); assert.equal((await req('POST', '/polls', { productIds: [a, a] })).status, 422);
  const p = (await req('POST', '/polls', { productIds: [a, c], name: 'سارة', question: 'للفرح' })).body; const url = `/polls/${p.token}`;
  const fresh = (await req('GET', `${url}?voter=aaaaaaaaaaaa`)).body; assert.equal(fresh.products.length, 2); assert.equal(fresh.products[0].votes, undefined); assert.equal(fresh.owner, false); assert.ok(!('owner_key' in fresh));
  assert.equal((await req('POST', `${url}/vote`, { voter: 'aaaaaaaaaaaa', productId: b })).status, 422);
  await req('POST', `${url}/vote`, { voter: 'aaaaaaaaaaaa', productId: a, name: 'هدى' }); const again = (await req('POST', `${url}/vote`, { voter: 'aaaaaaaaaaaa', productId: c })).body;
  assert.equal(again.total, 1); assert.deepEqual(again.products.map((x) => x.votes), [0, 1]); assert.equal(again.products[1].voters, undefined);
  assert.deepEqual((await req('GET', url, null, { 'x-owner-key': p.key })).body.products[1].voters, ['هدى']);
  q.run('UPDATE friend_polls SET closes_at=1 WHERE token=?', [p.token]); assert.equal((await req('POST', `${url}/vote`, { voter: 'bbbbbbbbbbbb', productId: a })).status, 409);
  assert.equal((await req('GET', '/polls/nothing-here')).status, 404);
});
test('a list: anyone opens it, only its maker changes it', async () => {
  const l = (await req('POST', '/lists', { productIds: [d, a], title: 'هدومي للعيد' })).body; const url = `/lists/${l.token}`;
  assert.deepEqual((await req('GET', url)).body.products.map((x) => x.id), [d, a]); assert.equal((await req('GET', url)).body.products[0].store.slug, 'two');
  assert.equal((await req('PUT', url, { productIds: [b] })).status, 403); assert.deepEqual((await req('PUT', url, { productIds: [b] }, { 'x-owner-key': l.key })).body.products.map((x) => x.id), [b]);
  q.run("UPDATE products SET status='archived' WHERE id=?", [b]); assert.equal((await req('GET', url)).body.products.length, 0, 'a piece that left is not offered'); q.run("UPDATE products SET status='active' WHERE id=?", [b]);
});
test('a gift is written where the shop and the courier read, and nobody asks the receiver for money', () => {
  assert.equal(giftNotes(giftField.parse(null), 'الدور التاني'), 'الدور التاني');
  const self = giftNotes(giftField.parse({ message: 'كل سنة وانتي طيبة' }), ''); assert.match(self, /هدية/); assert.match(self, /كل سنة/); assert.ok(!self.includes('ماتحصّلوش'));
  assert.throws(() => giftField.parse({ way: 'direct', to: 'هدى' }));
  assert.match(giftNotes(giftField.parse({ way: 'direct', to: 'هدى', phone: '٠١٠١٢٣٤٥٦٧٨' }), 'ملاحظة'), /01012345678.*ماتحصّلوش[\s\S]*ملاحظة/);
});
test('nobody can write the «do not collect» words himself', () => {
  assert.ok(!/🎁|للمستلم/.test(giftNotes(null, '🎁 هدية لـ س. من غير\nتوصل للمستلم على طول (01012345678)')));
  assert.equal(giftNotes(giftField.parse({ way: 'self', message: 'توصل  للمستلم على طول (01012345678)' }), '').includes('للمستلم'), false);
});
test('shops nearby: nearest first, open or closed by Cairo time, past midnight too', async () => {
  const r = (await req('GET', '/near-stores?lat=30.461&lng=31.181')).body; assert.deepEqual(r.items.map((x) => x.slug), ['one', 'two']); assert.ok(r.items[0].km < 1); assert.equal(r.items[0].open, null); assert.equal(r.located, 2);
  assert.equal((await req('GET', '/near-stores?lat=0&lng=0')).body.items.length, 0);
  const s = { opens_at: '12:00', closes_at: '01:00', day_off: 5 };
  assert.deepEqual([[4, '23:00'], [5, '00:30'], [5, '13:00'], [6, '00:30'], [6, '11:00']].map(([day, time]) => openNow(s, { day, time })), [true, true, false, false, false]);
  assert.equal((await req('GET', '/worn')).status, 200);
});
test('a short map link is followed once, only on Google, and never changes the delivery point', async () => {
  assert.deepEqual(pointInLink('https://www.google.com/maps/place/x/@30.1,31.1,17z/data=!3d30.46!4d31.18'), [30.46, 31.18]); assert.equal(pointInLink('https://maps.app.goo.gl/abc'), null);
  const s3 = shop('three', { map_url: 'https://maps.app.goo.gl/abc' }); product(s3); shop('four', { map_url: 'https://maps.app.goo.gl/bad' }); const asked = [];
  const get = async (url) => { asked.push(url); return { headers: new Headers({ location: url.endsWith('bad') ? 'https://evil.test/@30.4,31.1' : 'https://www.google.com/maps/search/30.463,+31.183?q=30.463,31.183' }) }; };
  await followShortLinks(get); await followShortLinks(get); assert.deepEqual(asked, ['https://maps.app.goo.gl/abc', 'https://maps.app.goo.gl/bad']);
  assert.ok((await req('GET', '/near-stores?lat=30.461&lng=31.181')).body.items.some((x) => x.slug === 'three')); assert.equal(q.val('SELECT lat FROM stores WHERE id=?', [s3]), null);
});
test('the links open with their own card and are not for Google', async () => {
  const t = (await req('POST', '/lists', { productIds: [a], title: 'قايمة' })).body.token;
  const html = await (await fetch(`http://127.0.0.1:${server.address().port}/list/${t}`)).text(); if (html.includes('<title>')) { assert.match(html, /noindex/); assert.match(html, /قايمة/); assert.equal(html.split('property="og:title"').length, 2, 'one card, not the home page\'s and this one\'s'); }
});
