// A children's piece whose age is only in its NAME («سلوبيت مقاس 3/6 شهور») or is «نيو بورن» still has an age band; a piece with no age anywhere stays unknown (never guessed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { childOutfitGate } from '../src/lib/moda/childfit.js';

const kid = (id, key, o = {}) => ({ id, key, gender: 'girls', name_ar: '', name_en: '', description_ar: '', description_en: '', track_stock: 0, ...o });
const gate = (pieces) => childOutfitGate(pieces, { variantsOf: () => [{ id: 1, size: '', stock: 3 }] });

test('age in the name counts', () => {
  const r = gate([kid(1, 'tshirt', { name_ar: 'تيشيرت مقاس 3/6 شهور' }), kid(2, 'pants', { name_ar: 'بنطلون مقاس 3/6 شهور' })]);
  assert.equal(r.ok, true, JSON.stringify(r.reasons));
});
test('«نيو بورن» alone is the newborn band, and it does not fit a 3-year-old', () => {
  const nb = gate([kid(1, 'tshirt', { name_ar: 'سلوبيت نيو بورن' }), kid(2, 'pants', { name_ar: 'شروال نيو بورن' })]);
  assert.equal(nb.ok, true, JSON.stringify(nb.reasons)); assert.equal(nb.common.maxAgeMonths, 3);
  const mixed = gate([kid(1, 'tshirt', { name_ar: 'تيشيرت نيو بورن' }), kid(2, 'pants', { name_ar: 'بنطلون مقاس 3 سنين' })]);
  assert.equal(mixed.ok, false);
});
test('no age anywhere stays unknown', () => {
  const r = gate([kid(1, 'tshirt', { name_ar: 'تيشيرت بناتي' }), kid(2, 'pants', { name_ar: 'بنطلون بناتي' })]);
  assert.equal(r.ok, false); assert.match(r.reasons.join('|'), /child_age_unknown/);
});

test('words that imply an age count when no number is written: رضيع 0-12, مدرسي 6-11', () => {
  const baby = gate([kid(1, 'tshirt', { name_ar: 'تيشيرت رضيع' }), kid(2, 'pants', { name_ar: 'بنطلون رضيع' })]);
  assert.equal(baby.ok, true, JSON.stringify(baby.reasons)); assert.ok(baby.common.maxAgeMonths <= 12);
  const school = gate([kid(1, 'tshirt', { name_ar: 'تيشيرت مدرسي' }), kid(2, 'pants', { name_ar: 'بنطلون مدرسي' })]);
  assert.equal(school.ok, true, JSON.stringify(school.reasons)); assert.ok(school.common.minAgeMonths >= 72);
  assert.equal(gate([kid(1, 'tshirt', { name_ar: 'تيشيرت رضيع' }), kid(2, 'pants', { name_ar: 'بنطلون مدرسي' })]).ok, false);
});

test('the age group the shop picked in the product properties (attrs.age) counts as shop data', () => {
  const baby = gate([kid(1, 'tshirt', { name_ar: 'تيشيرت اولادي', attrs_json: '{"age":"baby"}' }), kid(2, 'pants', { name_ar: 'بنطلون اولادي', attrs_json: { age: 'baby' } })]);
  assert.equal(baby.ok, true, JSON.stringify(baby.reasons)); assert.equal(baby.common.maxAgeMonths, 24);
  const teen = gate([kid(1, 'tshirt', { name_ar: 'تيشيرت اولادي', attrs_json: '{"age":"teen"}' }), kid(2, 'pants', { name_ar: 'بنطلون اولادي', attrs_json: '{"age":"baby"}' })]);
  assert.equal(teen.ok, false); // a teen piece and a baby piece never form one outfit
  const none = gate([kid(1, 'tshirt', { name_ar: 'تيشيرت بناتي' }), kid(2, 'pants', { name_ar: 'بنطلون بناتي', attrs_json: '{"season":"winter"}' })]);
  assert.equal(none.ok, false);
});
