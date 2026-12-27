// A section made of several kinds: a word that names one kind finds that kind only; every other word works as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuery, matchProducts, prepareRow } from '../src/lib/search-text.js';

const depts = [{ slug: 'tops', name_ar: 'بلوزات وتيشيرتات وقمصان', name_en: 'Tops' }, { slug: 'jackets', name_ar: 'جاكيتات', name_en: 'Jackets' }];
const kinds = new Map([['tops', [{ v: 'shirt', find: 'قميص قمصان شيميز' }, { v: 'blouse', find: 'بلوزة بلوزات' }]]]);
const rows = [[1, 'موديل لينا', 'shirt'], [2, 'موديل سارة', 'blouse'], [3, 'قميص اوفر', 'blouse'], [4, 'موديل من غير نوع', null]].map(([id, name_ar, kind]) => prepareRow({ id, name_ar, kind, department: 'tops', category_id: 9 }))
  .concat(prepareRow({ id: 5, name_ar: 'موديل ليلى', department: 'jackets' }));
const order = (q, k = kinds) => matchProducts(buildQuery(q, { vocab: new Map() }).tokens, rows, { depts, cats: [{ id: 9, name_ar: 'بلوزات وتيشيرتات وقمصان' }], stores: [], kinds: k }).hits.map((h) => h.id);
const find = (q, k) => order(q, k).sort();

test('«قميص» and «قمصان» find the shirts, not the blouses; one whose kind was never said comes last', () => {
  for (const q of ['قميص', 'قمصان']) { assert.deepEqual(find(q), [1, 3, 4]); assert.equal(order(q).at(-1), 4); }
});
test('a word that is not one of the kinds still finds the whole section', () => { assert.deepEqual(find('tops'), [1, 2, 3, 4]); assert.deepEqual(find('جاكيت'), [5]); });
test('without kinds nothing changes', () => { assert.deepEqual(find('بلوزات', null), [1, 2, 3, 4]); });
