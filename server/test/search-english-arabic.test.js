import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuery, matchProducts, prepareRow } from '../src/lib/search-text.js';

// A shop may name its products in English while customers search in Arabic (and the other way round).
const NAMES = ['PARKA JACKET', 'Cropped Puffer Vest', 'Cropped Leather Jacket with Wide Sleeves', 'Long Belted Double-Breasted Trench Coat', 'Wide Leg Cargo Pants', 'Sweat Pants Grey', 'Oversized Hoodie Pink', 'Knit Cardigan Beige', 'Black Leggings High Waist', 'Linen Blazer', 'Corset Top'];
const rows = NAMES.map((n, i) => prepareRow({ id: i, name_en: n, name_ar: '' }));
const find = (q) => matchProducts(buildQuery(q).tokens, rows, { depts: [], cats: [], stores: [] }).hits.map((h) => NAMES[h.id]);

test('Arabic words find English product names', () => {
  const cases = [['كوت', 'Trench Coat'], ['ترنش', 'Trench Coat'], ['فيست', 'Puffer Vest'], ['باركا', 'PARKA JACKET'], ['كارجو', 'Cargo Pants'], ['سويت بانتس', 'Sweat Pants'], ['اوفر سايز', 'Oversized Hoodie'], ['كارديجان', 'Cardigan'], ['ليجن', 'Leggings'], ['بليزر', 'Blazer'], ['كورسيه', 'Corset'], ['اسود', 'Black Leggings'], ['بيج', 'Cardigan Beige'], ['جاكيت جلد', 'Leather Jacket']];
  for (const [q, expect] of cases) assert.ok(find(q).some((n) => n.includes(expect)), `«${q}» should find «${expect}», got: ${find(q).join(' | ') || 'nothing'}`);
});

test('English spellings of the same thing match each other', () => {
  assert.ok(find('sweat pants').some((n) => n.includes('Sweat Pants')));
  assert.ok(find('coat').some((n) => n.includes('Trench Coat')));
});
