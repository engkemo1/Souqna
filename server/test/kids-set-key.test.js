// «طقم ولادي / طقم أولادي / طقم أطفال / طقم بناتي» without any other garment word is a kids' set (two_piece_set), so a «عاوز طقم» request can find it. Tracksuits and adult sets keep their own keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichProduct } from '../src/lib/moda/products.js';
import { loadKnowledge } from '../src/lib/moda/knowledge.js';
const K = loadKnowledge(); let id = 0;
const keyOf = (n) => enrichProduct({ id: ++id, name_ar: n, name_en: n, price: 300, stock: 5, track_stock: 1, store_slug: 's', size_list: '', color_text: '', department: 'kids_boys', audience: 'boys', dept_parent: 'kids' }, K).key;

test('plain kids sets get the set key', () => {
  for (const n of ['طقم ولادي شيك 💞', 'طقم أولادي', 'طقم اطفال شتوي', 'طقم بناتي']) assert.equal(keyOf(n), 'two_piece_set', n);
});
test('tracksuits and adult sets are untouched', () => {
  assert.equal(keyOf('طقم أولادي رياضي'), 'tracksuit');
  assert.equal(keyOf('طقم رجالي'), 'classic_set');
});

test('«كروكس» is a footwear item (slippers family), so it is found by shoe requests', () => {
  assert.equal(keyOf('كروكس حريمي'), 'slippers');
  assert.equal(keyOf('Crocs classic clog'), 'slippers');
});
