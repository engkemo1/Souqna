import test from 'node:test';
import assert from 'node:assert/strict';
import { ageLabel, ageLabels } from '../src/lib/age-label.js';

test('kids age sizes are written in words', () => {
  const ar = { '1Y': 'سنة', '2Y': 'سنتين', '3Y': '3 سنين', '8Y': '8 سنين', '12Y': '12 سنة', '2-5Y': '2–5 سنين', '0-3M': '0–3 شهور', '6-12M': '6–12 شهر', '1M': 'شهر' };
  for (const [k, v] of Object.entries(ar)) assert.equal(ageLabel(k), v, k);
  assert.equal(ageLabel('3Y', 'en'), '3 yrs');
  assert.equal(ageLabel('6-12M', 'en'), '6–12 mo');
});
test('every other size passes through untouched', () => {
  for (const s of ['S', 'XL', '42', 'Free size', 'One size', 'أطفال', '']) assert.equal(ageLabel(s), s);
  assert.deepEqual(ageLabels(['S', '3Y']), ['S', '3 سنين']);
  assert.deepEqual(ageLabels(null), []);
});
