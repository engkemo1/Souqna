import test from 'node:test';
import assert from 'node:assert/strict';
import { composeName, missing, toProduct, digits, vkey, asksSizes } from './quickAdd.js';

const black = { hex: '#111111', name_ar: 'أسود', name_en: 'Black' }; const red = { hex: '#C0392B', name_ar: 'أحمر', name_en: 'Red' };
const base = { media: [{ id: 5 }], name: 'جاكيت', desc: '', price: '350', was: '', brand: '', colors: [], sizes: [], count: false, qty: '', grid: {}, noReturn: false };
const jacket = { slug: 'j', noun: 'جاكيت', root: 'women', kind: 'clothes' };

test('names', () => {
  assert.equal(composeName(jacket, { details: ['قطيفة'], colors: [black] }), 'جاكيت حريمي قطيفة أسود');
  assert.equal(composeName(jacket, { colors: [black, red] }), 'جاكيت حريمي');
  assert.equal(composeName({ noun: 'فستان', root: 'women', kind: 'clothes' }, {}), 'فستان');
  assert.equal(composeName({ noun: 'عطر', root: 'beauty', kind: 'perfume' }, {}), '');
});
test('a section of several kinds: the picked one names the product and becomes its filter', () => {
  const tops = { slug: 't', noun: 'بلوزة', root: 'women', kind: 'clothes', types: { key: 'kind', options: [{ v: 'shirt', ar: 'قميص', one: 'قميص' }, { v: 'blouse', ar: 'بلوزة', one: 'بلوزة' }] } };
  assert.equal(composeName(tops, {}), '');
  assert.equal(composeName(tops, { type: 'shirt', colors: [black] }), 'قميص حريمي أسود');
  assert.deepEqual(toProduct({ ...base, type: 'shirt' }, tops, 'active').attrs, { kind: 'shirt' });
  assert.deepEqual(toProduct({ ...base, type: 'shirt' }, jacket, 'active').attrs, {}); // left over from another section
});
test('sold without a count: every colour and size is there, nothing counted', () => {
  const p = toProduct({ ...base, colors: [black, red], sizes: ['M', 'L'], media: [{ id: 5, colorHex: '#C0392B' }, { id: 6 }] }, jacket, 'active');
  assert.equal(p.variants.length, 4); assert.equal(p.track_stock, false); assert.equal(p.department, 'j'); assert.equal(p.audience, 'women');
  assert.deepEqual(p.media_colors, { 5: '#C0392B', 6: null });
});
test('counted pieces', () => {
  const f = { ...base, sizes: ['M', 'L'], count: true };
  assert.ok(missing(f, jacket).qty);
  const g = { ...f, grid: { [vkey(null, 'M')]: '3' } };
  assert.deepEqual(missing(g, jacket), {});
  assert.deepEqual(toProduct(g, jacket, 'active').variants, [{ color: null, size: 'M', stock: 3 }, { color: null, size: 'L', stock: 0 }]);
  assert.equal(toProduct({ ...base, count: true, qty: '7' }, jacket, 'active').stock, 7);
});
test('what is missing, and a discount that is not one', () => {
  assert.deepEqual(Object.keys(missing({ ...base, media: [], price: '', name: '' }, null)), ['media', 'section', 'price', 'name']);
  assert.ok(missing({ ...base, was: '300' }, jacket).was); assert.deepEqual(missing({ ...base, was: '400' }, jacket), {});
});
test('Arabic digits, and a brand only where it is asked', () => {
  assert.equal(digits('٣٥٠ ج'), '350'); assert.equal(asksSizes('one'), false);
  assert.deepEqual(toProduct({ ...base, brand: 'Nars' }, { slug: 'm', root: 'beauty', kind: 'beauty' }, 'active').attrs, { brand: 'Nars' });
  assert.deepEqual(toProduct({ ...base, brand: 'Nars' }, jacket, 'active').attrs, {});
});
