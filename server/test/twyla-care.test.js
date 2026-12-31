// Twyla QA (Dec 2026), through the real endpoint: delivery price, choices instead of one card, no tracksuit for an evening dress, no repeated trousers, reply deadline.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createServer } from 'node:http'; import { randomUUID } from 'node:crypto';
const dbFile = path.join(os.tmpdir(), `souqna-twyla-${randomUUID()}.db`);
process.env.DB_FILE = dbFile; process.env.JWT_SECRET = `twyla-${randomUUID()}`;
const { default: express } = await import('express');
const { insert, q } = await import('../src/db/index.js');
const uid = insert('users', { name: 'O', email: `${randomUUID()}@x.test`, password_hash: 'x' });
const sid = insert('stores', { owner_id: uid, slug: 'nerval', code: 'N', name_ar: 'نرفال', name_en: 'Nerval' });
q.run("INSERT OR IGNORE INTO delivery_rates(governorate, city, fee) VALUES('Qalyubia','بنها',50)");
let n = 0;
for (const [name, price, department, color] of [['فستان سواريه ترتر بحمالات', 2800, 'women_dresses', 'أسود'], ['فستان سهرة طويل كحلي ترتر بكاب', 1000, 'women_dresses', 'كحلي'], ['فستان سهرة طويل بني مطرز', 1000, 'women_dresses', 'بني'], ['سوت حريمي سادة شتوي', 550, 'women', 'أسود'], ['لانجيري تنكري', 285, 'underwear', 'أسود'], ['هودي رجالي زيتي بكتابة', 650, 'men', 'زيتي'], ['هودي رجالي أوفر سيز', 700, 'men', 'رمادي'], ['هودي رجالي سوستة', 800, 'men', 'كحلي'], ['حقيبة يد سبيدي بيج بمسامير', 850, 'women_bags', 'بيج'], ['شنطة كتف بيج', 400, 'women_bags', 'بيج'], ['بنطلون جينز رجالي سليم', 520, 'men', 'أزرق'], ['بنطلون جينز رجالي واسع', 480, 'men', 'أسود'], ['قميص كلاسيك رجالي', 450, 'men', 'أبيض'], ['كوتشي رجالي', 450, 'men', 'أبيض']]) {
  const id = insert('products', { store_id: sid, slug: `p${++n}`, name_ar: name, name_en: '', price, department, stock: 9, colors_json: JSON.stringify([{ name_ar: color }]) });
  for (const size of department === 'women_bags' ? ['Free size'] : ['L', 'XL']) insert('variants', { product_id: id, color, size, stock: 5 });
}
const { default: routes } = await import('../src/routes/public.js'); const { errorHandler } = await import('../src/lib/errors.js');
const { withinBudget } = await import('../src/lib/moda/care.js');
const app = express(); app.use(express.json()); app.use('/api', routes); app.use(errorHandler);
const server = createServer(app); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
after(async () => { await new Promise((ok) => server.close(ok)); try { fs.rmSync(dbFile, { force: true }); } catch { /* ignore */ } });
const chat = async (...turns) => {
  const messages = []; let session; let d;
  for (const content of turns) {
    messages.push({ role: 'user', content });
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api/stylist`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages, ...(session ? { session } : {}) }) });
    assert.equal(r.status, 200); d = await r.json(); session = d.session || session; messages.push({ role: 'assistant', content: d.say || '.' });
  }
  return { say: d.say || '', names: (d.tabs || []).flatMap((t) => t.items.map((i) => i.card.name.ar)), d };
};

test('the delivery price is told, from the same list as the checkout', async () => {
  assert.match((await chat('التوصيل بكام لبنها؟')).say, /بنها 50 جنيه/);
  const cairo = (await chat('التوصيل للقاهرة بكام')).say;
  assert.match(cairo, /القاهرة/); assert.doesNotMatch(cairo, /\d+ جنيه/); // no agreed price: none is invented
});
test('an evening dress is never a tracksuit or lingerie', async () => {
  const r = await chat('عايزة فستان سواريه أسود تحت 1000 جنيه');
  assert.match(r.say, /مفيش/); assert.ok(r.names.length >= 2); assert.ok(r.names.every((x) => x.includes('فستان')), r.names.join());
});
test('one asked piece gets a few choices', async () => {
  assert.equal((await chat('هودي رجالي مقاس XL')).names.length, 3);
  const bags = (await chat('شنطة بيج')).names; assert.equal(bags.length, 2);
});
test('«غيرلي البنطلون» brings other trousers', async () => {
  const first = await chat('عايز طقم خروج رجالي ب 1500'); const had = first.names.find((x) => x.includes('بنطلون')); assert.ok(had);
  const next = await chat('عايز طقم خروج رجالي ب 1500', 'غيرلي البنطلون');
  assert.ok(next.names.length); assert.ok(!next.names.includes(had), next.names.join());
});
test('things we do not sell are said plainly, greetings stay greetings', async () => {
  assert.match((await chat('عندكم ايفون؟')).say, /مابنبيعش/); assert.equal((await chat('ازيك يا تويلا')).names.length, 0);
});
test('a slow language model cannot hold the reply', async () => {
  const t = Date.now(); const slow = withinBudget(() => new Promise((ok) => setTimeout(() => ok('late'), 5000).unref()), Date.now() + 500);
  assert.equal(await slow(), null); assert.ok(Date.now() - t < 1500);
  assert.equal(await withinBudget(async () => 'ok', Date.now() + 2000)(), 'ok');
});
