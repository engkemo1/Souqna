import test from 'node:test';
import assert from 'node:assert/strict';
import { norm, sqlWords } from '../src/lib/search-text.js';
import { norm as modaNorm } from '../src/lib/moda/text.js';
import { matchStore } from '../src/lib/moda/stores.js';

test('Latin accents are folded so «nerval» finds the shop «NÉRVAL»', () => {
  assert.equal(norm('NÉRVAL'), 'nerval');
  assert.equal(modaNorm('NÉRVAL'), 'nerval');
  assert.equal(norm('nérval'), norm('NERVAL'));
  assert.match(sqlWords('x'), /'É','e'/); // the SQL side folds the capital too (SQLite LOWER() only handles ASCII)
});

test('Arabic letters are untouched by the accent folding', () => {
  assert.equal(norm('أحمد'), 'احمد');
  assert.equal(modaNorm('مدرسة'), 'مدرسه');
});

test('a shop with an accented name is matched by the plain spelling', () => {
  const stores = [{ id: 1, slug: 'n-rval', name_ar: 'NÉRVAL', name_en: 'NÉRVAL' }, { id: 2, slug: 'other', name_ar: 'محل تاني', name_en: 'Other' }];
  assert.equal(matchStore('nerval', stores)?.store?.slug, 'n-rval');
  assert.equal(matchStore('NÉRVAL', stores)?.store?.slug, 'n-rval');
});
