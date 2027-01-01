import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichAll, enrichAllSoftly } from '../src/lib/moda/products.js';

const row = (id, more = {}) => ({ id, name_ar: 'هودي رجالي أسود', name_en: '', description_ar: '', price: 300, track_stock: 1, stock: 4, views: 1, sold_count: 0, rating: 0, rating_count: 0, updated_at: 'a', department: 'men_hoodies', ...more });

test('a visit or a sale does not make the product be analysed again, and its live numbers stay right', async () => {
  await enrichAllSoftly([row(1)]);
  const [a] = enrichAll([row(1)]);
  assert.equal(enrichAll([row(1)])[0], a, 'same row, same object');
  const [b] = enrichAll([row(1, { views: 9, sold_count: 48, rating: 5, rating_count: 2, stock: 0 })]);
  assert.equal(b.key, a.key); assert.equal(b.colorKeys, a.colorKeys, 'the analysis itself was reused');
  assert.deepEqual([b.views, b.sold_count, b.stock, b.inStock, b.popularity], [9, 48, 0, false, 2.5]);
  assert.equal(a.inStock, true, 'the earlier answer is not touched');
});
test('a changed name is analysed again', () => {
  const [a] = enrichAll([row(2)]); const [b] = enrichAll([row(2, { name_ar: 'فستان حريمي أحمر' })]);
  assert.notEqual(a.key, b.key);
});
