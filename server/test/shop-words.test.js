// what each shop sells, in its title and description
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-words-${randomUUID()}.db`); process.env.JWT_SECRET = `w-${randomUUID()}-${randomUUID()}`; process.env.NODE_ENV = 'test';
const { insert } = await import('../src/db/index.js'); const { joinWords, shopSeo, shopWords } = await import('../src/lib/shop-words.js');

test('words that share a head are joined', () => {
  assert.equal(joinWords(['ملابس حريمي', 'عطور', 'ملابس أطفال']), 'ملابس حريمي وأطفال وعطور');
  assert.equal(joinWords(['أحذية حريمي', 'أحذية رجالي']), 'أحذية حريمي ورجالي'); assert.equal(joinWords(['عبايات']), 'عبايات'); assert.equal(joinWords([]), '');
});
test('a shoe shop is not called a clothes shop, and a few scarves do not count', () => {
  const u = insert('users', { name: 'W', email: `${randomUUID()}@w.test`, password_hash: 'x' }); const s = insert('stores', { owner_id: u, slug: 'nn', code: 'NN', name_ar: 'N Shoes', name_en: 'N' }); let n = 0;
  const add = (department, k, price) => { for (let i = 0; i < k; i += 1) { n += 1; insert('products', { store_id: s, slug: `w${n}`, name_ar: 'x', name_en: '', price, status: 'active', department }); } };
  add('shoes', 12, 300); add('shoes_kids', 6, 150); add('women_hijab', 1, 90);
  const w = shopWords(s); assert.deepEqual(w.words, ['أحذية رجالي', 'أحذية أطفال']); assert.equal(w.count, 19);
  const seo = shopSeo('N Shoes', w); assert.equal(seo.title, 'N Shoes | أحذية رجالي وأطفال في بنها | Twist'); assert.match(seo.description, /19 منتج أحذية رجالي وأطفال بأسعار من 90 لـ 300 ج\.م/);
});
test('titles and descriptions always fit, whatever the name', () => {
  const w = { words: ['فساتين سواريه وزفاف', 'بيجامات وملابس بيت', 'ملابس محجبات'], count: 120, min: 100, max: 15000 };
  for (const name of ['الملكة | سارة شكري', 'Karma للبرندات الاوربيه', '🔥 لولو', 'اسم محل طويل جدا جدا عشان نشوف هيتقص ازاي في العنوان بتاع جوجل']) { const s = shopSeo(name, w); assert.ok(s.title.length <= 70, s.title); assert.ok(s.description.length <= 200 && s.description.length >= 70, s.description); assert.equal(s.title.match(/ \| /g).length <= 2, true); }
  assert.ok(shopSeo('لولو', { words: [], count: 0, min: Infinity, max: -Infinity }).description.length > 20);
});
