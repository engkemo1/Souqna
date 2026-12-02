// «لبس شتوي لبنتي 8 سنين ميزانيتي 1000» → a real warm outfit (not a price list of random cheap pieces); gifts with a budget stay gifts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichProduct } from '../src/lib/moda/products.js';
import { loadKnowledge } from '../src/lib/moda/knowledge.js';
import { runModa } from '../src/lib/moda/engine.js';

const K = loadKnowledge();
let id = 500;
const P = (name, cat, price, extra = {}) => enrichProduct({ id: ++id, name_ar: name, cat_text: cat, price, stock: 5, track_stock: 1, store_slug: 's', size_list: '6Y/8Y/10Y', color_text: '', dept_name: 'بناتي', department: 'kids_girls', audience: 'girls', ...extra }, K);
const girls = [P('سويتر بناتى', 'سويتر', 300), P('بنطلون جينز بناتي', 'بناطيل', 380), P('فستان اطفال', 'فساتين', 249), P('مجموعه خواتم', 'اكسسوار', 75), P('جراب بيبرونه', 'مستلزمات', 120, { dept_name: 'مستلزمات وإكسسوارات أطفال', department: 'kids_baby_acc' }), P('جاكيت مبطن', 'جاكيتات', 250)];

test('kids winter request with a budget builds a warm outfit, not a cheapest-pieces list', async () => {
  const r = await runModa([{ role: 'user', content: 'لبس شتوي لبنتي 8 سنين ميزانيتي 1000' }], { products: girls, K, session: null, stores: [] });
  assert.ok(!/أرخص القطع المتاحة/.test(r.say || ''), r.say);
  const names = (r.blocks?.tabs || []).flatMap((t) => t.items.map((i) => i.name)).join('|');
  assert.ok(/سويتر/.test(names), names);
  assert.ok(!/(خواتم|بيبرونه)/.test(names), names);
});

test('«هدية لأمي ميزانيتي X» is a gift outfit, not the cheapest-pieces list', async () => {
  const women = [['شنطة يد', 'شنط', 300, 'handbag'], ['برفان جورجينا', 'عطور', 250, 'perfume'], ['طرحة', 'طرح', 150, 'tarha']].map(([n, c, pr]) => enrichProduct({ id: ++id, name_ar: n, cat_text: c, price: pr, stock: 5, track_stock: 1, store_slug: 's', size_list: '', color_text: '', dept_name: 'حريمي', department: 'women', audience: 'women' }, K));
  const r = await runModa([{ role: 'user', content: 'هدية لأمي ميزانيتي 800' }], { products: women, K, session: null, stores: [] });
  assert.ok(!/أرخص القطع المتاحة/.test(r.say || ''), r.say);
});
