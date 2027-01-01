import test from 'node:test';
import assert from 'node:assert/strict';
import { productTitle } from '@souqna/shared';

test('a product title always fits, and keeps the price and the shop', () => {
  for (const [name, store] of [['جاكيت أولادي كحلي في أصفر بكابيشو فرو', 'Karma للبرندات الاوربيه'], ['🌊🔥 Old Spice Captain – Scent of Fierce Ocean ⚓', 'RF Sparkle'], ['اسم طويل جدا '.repeat(12), 'محل '.repeat(15)], ['جيبة', 'X']]) {
    const t = productTitle({ name, price: 2750, store });
    assert.ok(t.length <= 70, `${t} (${t.length})`); assert.match(t, /2750 ج\.م \| /); assert.doesNotMatch(t, /\p{Extended_Pictographic}/u); assert.ok(!t.startsWith(' '));
  }
  assert.equal(productTitle({ name: 'جيبة جينز', price: 300, store: 'لولو' }), 'جيبة جينز - 300 ج.م | لولو | Twist بنها');
  assert.equal(productTitle({ name: 'x', seoTitle: 'فستان سواريه', price: 300, store: 'لولو', model: ' (موديل 2)' }), 'فستان سواريه (موديل 2) | لولو | Twist بنها');
  assert.match(productTitle({ name: '🔥', price: 50, store: 'لولو' }), /^لولو - 50/, 'a name of emoji only');
});
