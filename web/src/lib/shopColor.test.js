import test from 'node:test';
import assert from 'node:assert/strict';
import { shopColor } from './shopColor.js';

test('the first real colour of the logo palette wins, black and white are skipped', () => {
  assert.match(shopColor({ customization: { brand: { swatches: [{ hex: '#020001' }, { hex: '#EF0686' }] } } }), /^hsl\(327 56% 17%\)$/);
});
test('no colour at all gives charcoal, and a broken value does not throw', () => {
  assert.equal(shopColor({ logo: { color: '#ffffff' }, cover: { color: 'nope' } }), 'hsl(220 9% 13%)');
  assert.equal(shopColor(null), 'hsl(220 9% 13%)');
});
