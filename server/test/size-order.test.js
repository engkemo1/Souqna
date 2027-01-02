import test from 'node:test';
import assert from 'node:assert/strict';
import { orderSizes } from '../src/lib/serialize.js';

test('sizes show smallest first whatever order the shop typed', () => {
  assert.deepEqual(orderSizes(['XL', 'XXL', '3XL', 'L', '5']), ['L', 'XL', 'XXL', '3XL', '5']);
  assert.deepEqual(orderSizes(['41', '45', '42', '43', '44']), ['41', '42', '43', '44', '45']);
  assert.deepEqual(orderSizes(['2XL', 'm', 'XXXL', 'S']), ['S', 'm', '2XL', 'XXXL']);
});
test('ages, ranges and free size stay as written', () => {
  for (const l of [['4 سنين', 'سنتين'], ['فري سايز', 'L'], ['XL-XXL', 'M'], []]) assert.deepEqual(orderSizes(l), l);
});
