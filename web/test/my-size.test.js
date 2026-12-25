import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
const { rememberSize, rememberedSize, sizeKey } = await import('../src/lib/mySize.js');
const p = (sizeGroup, ...sizes) => ({ sizeGroup, sizes });

test('the last size is offered on the next piece of the same group, in that piece\'s own spelling', () => {
  assert.equal(sizeKey('xxl'), sizeKey('2XL'));
  rememberSize(p('men', 'L', 'XXL'), 'XXL');
  assert.equal(rememberedSize(p('men', 'XL', '2xl')), '2xl');
  assert.equal(rememberedSize(p('women', 'XL', 'XXL')), null);
  assert.equal(rememberedSize(p('men', 'M', 'L')), null);
  rememberSize(p('men', '32', '34'), '34');
  assert.equal(rememberedSize(p('men', '32', '34')), '34');
  assert.equal(rememberedSize(p('men', 'XXL', 'L')), 'XXL');
  assert.equal(rememberedSize(p(null, 'XXL', 'L')), null);
  rememberSize(p('women', 'M-L', 'XL-XXL'), 'M-L');
  assert.equal(rememberedSize(p('women', 'M-L', 'XL-XXL')), null);
});
