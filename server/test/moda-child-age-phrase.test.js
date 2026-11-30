// «ولد سنتين» / «بنت 5 سنين» (a child + an age, no verb) is a request for that child — not a product name that "isn't found". «مولود جديد» is not «what's new».
import test from 'node:test';
import assert from 'node:assert/strict';
import { runModa } from '../src/lib/moda/engine.js';
import { enrichProduct } from '../src/lib/moda/products.js';
import { loadKnowledge } from '../src/lib/moda/knowledge.js';

const K = loadKnowledge(); let id = 0;
const P = (n, c, x = {}) => enrichProduct({ id: ++id, name_ar: n, cat_text: c, price: 300, stock: 5, track_stock: 1, store_slug: 's', size_list: '2-4 سنين', color_text: '', dept_name: 'ولادي', dept_parent: 'kids', ...x }, K);
const products = [P('تيشيرت اولادي', 'تيشيرتات'), P('بنطلون اولادي', 'بناطيل'), P('كوتشي اولادي', 'احذية'), P('هودي بورغندي', 'هوديز', { dept_name: 'حريمي', dept_parent: 'women', size_list: 'S,M' })];
const stores = [{ slug: 'karma', name_ar: 'Karma للبرندات الاوربيه', name_en: 'Karma' }, { slug: 'pim', name_ar: 'بيم بيم', name_en: 'Pim' }]; // real shops are present: «عنده» must not be read as a shop question
const ask = (t) => runModa([{ role: 'user', content: t }], { products, K, session: null, stores });

test('«ولد سنتين» and «ولد عنده 2 سنين» behave like «عاوز حاجة لولد عنده سنتين»', async () => {
  const ref = await ask('عاوز حاجة لولد عنده سنتين');
  for (const t of ['ولد سنتين', 'ولد عنده 2 سنين', 'عاوز حاجة لولد عنده سنتين', 'عاوز طقم لولد سنتين']) {
    const r = await ask(t);
    assert.equal(r.intent, ref.intent, t); assert.equal(r.state, ref.state, t);
    assert.ok(!/ملقتش «|متجر مسجل/.test(r.say || ''), `${t}: ${r.say}`);
  }
});
test('«مولود جديد» is a newborn request, not «show me the newest items»', async () => {
  const r = await ask('عاوز هدية لمولود جديد');
  assert.ok(!/أحدث القطع/.test(r.say || ''), r.say);
});
test('a plain «جديد» still shows what is new', async () => {
  const r = await ask('ايه الجديد');
  assert.match(r.say || '', /أحدث القطع/);
});

test('a baby + an age in the message only asks boy or girl (not the age again)', async () => {
  const r = await ask('طقم رضيع 6 شهور');
  assert.equal(r.state, 'clarify'); assert.ok(!/كام شهر/.test(r.say || ''), r.say);
});

test('«مولود جديد» وحدها أو «لمولود» أو «حديث الولادة» = طلب لرضيع (بيسأل ولد ولا بنت)، مش «قطعة مش متسجلة»', async () => {
  for (const t of ['مولود جديد', 'عاوز لمولود جديد', 'هدية لمولود جديد', 'حديث الولادة', 'نيو بورن']) {
    const r = await ask(t);
    assert.equal(r.intent, 'shop', t); assert.ok(!/مش متسجلة|مش فاهمة|أحدث القطع/.test(r.say || ''), `${t}: ${r.say}`);
  }
});
