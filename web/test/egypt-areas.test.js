import test from 'node:test';
import assert from 'node:assert/strict';
import { EGYPT_AREAS, GOV_CODE_BY_AR, followGov, govForArea } from '../src/lib/egyptAreas.js';

/** What the checkout does: the governorate is worked out again after every letter. */
const type = (text, start) => {
  let gov = start; let auto = null;
  for (let i = 1; i <= text.length; i++) ({ gov, auto } = followGov(auto, text.slice(0, i).trim(), gov));
  return { gov, auto };
};

test('a longer name that starts with a known place does not leave its governorate behind', () => {
  // «شرق» and «وسط» alone are districts of Alexandria, «السلام» is in Cairo, «الرياض» in Kafr El-Sheikh
  for (const name of ['شرق بنها', 'وسط بنها', 'السلام شارع 5', 'الرياض بنها', 'الزهور خلف المستشفى', 'الشهداء بنها']) assert.equal(type(name, 'Qalyubia').gov, 'Qalyubia', name);
});

test('every listed place typed letter by letter ends where choosing it at once does', () => {
  for (const name of new Set(Object.values(EGYPT_AREAS).flat())) for (const start of Object.values(GOV_CODE_BY_AR)) assert.equal(type(name, start).gov, govForArea(name, start), `${name} from ${start}`);
});

test('erasing the area brings the first governorate back, a governorate chosen by hand stays', () => {
  const typed = type('طنطا', 'Cairo');
  assert.equal(typed.gov, 'Gharbia');
  assert.equal(followGov(typed.auto, '', typed.gov).gov, 'Cairo');
  assert.equal(followGov(typed.auto, 'قرية مش في القايمة', 'Aswan').gov, 'Aswan'); // the shopper switched to Aswan himself
});
