// «ولد عنده سنتين عاوز طقم» is a 2-year-old boy (it used to parse as a grown man), and baby feeding sets are never "clothes".
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage } from '../src/lib/moda/parse.js';
import { enrichProduct } from '../src/lib/moda/products.js';
import { loadKnowledge } from '../src/lib/moda/knowledge.js';

const K = loadKnowledge();

test('dual and spelled-out ages are read as ages', () => {
  for (const [t, age, who] of [['ولد عنده سنتين عاوز طقم', 2, 'boys'], ['ابني عنده عامين', 2, 'boys'], ['بنت خمس سنين عايزة لبس شتوي', 5, 'girls'], ['ولد عنده تلات سنين', 3, 'boys']]) {
    const p = parseMessage(t);
    assert.deepEqual(p.ages, [age], t);
    assert.ok(p.persons.includes(who) && !p.persons.includes('men'), `${t}: ${p.persons}`);
  }
});

test('a baby feeding set is not fashion', () => {
  const r = enrichProduct({ id: 1, name_ar: 'طقم الأكل', cat_text: 'مستلزمات', price: 265, stock: 5, track_stock: 1, store_slug: 's', size_list: '', color_text: '', dept_name: 'مستلزمات وإكسسوارات أطفال', department: 'kids_baby_acc' }, K);
  assert.equal(r.key, null);
  assert.equal(r.notFashion, true);
});

test('«لبس شتوي لبنتي 5 سنين» gets real picks instead of «no ready look for an outing»', async () => {
  const { runModa } = await import('../src/lib/moda/engine.js');
  let id = 100;
  const P = (n, c) => enrichProduct({ id: ++id, name_ar: n, cat_text: c, price: 300, stock: 5, track_stock: 1, store_slug: 's', size_list: '4-6 سنين', color_text: '', dept_name: 'بناتي', department: 'kids_girls', audience: 'girls' }, K);
  const products = [P('جاكت بناتي شتوي', 'جاكيتات'), P('بلوفر بناتي', 'بلوفر'), P('بنطلون بناتي', 'بناطيل'), P('كوتشي بناتي', 'احذية')];
  for (const t of ['لبس شتوي لبنتي 5 سنين', 'لبس صيفي لبنتي 5 سنين']) {
    const r = await runModa([{ role: 'user', content: t }], { products, K, session: null, stores: [] });
    assert.notEqual(r.state, 'no_look', t);
    assert.ok(!/تركيبة جاهزة/.test(r.say || ''), `${t}: ${r.say}`);
  }
});
