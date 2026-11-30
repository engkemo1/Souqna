// Twyla's conversation memory + catalog rescue: no per-phrase patches — the child (who + age) is remembered, adult pieces never reach a child, and a failed search falls back to the catalog itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runModa } from '../src/lib/moda/engine.js';
import { enrichAll } from '../src/lib/moda/products.js';
import { kidFacts, carryKid, carryTopic, canonicalKid, ageMonthsOf } from '../src/lib/moda/convo.js';
import { rescueSearch, kidGuard, isFailure } from '../src/lib/moda/rescue.js';
import { rows } from '../test-fixtures/twyla-kids-rows.mjs';
const E = enrichAll(rows); const now = new Date('2026-11-30T12:00:00Z');
const u = (...t) => t.map((content) => ({ role: 'user', content }));

test('ages are read in all their Arabic forms', () => {
  assert.equal(ageMonthsOf('ولد سنتين'), 24); assert.equal(ageMonthsOf('3 سنين'), 36); assert.equal(ageMonthsOf('بنت عمرها شهر'), 1); assert.equal(ageMonthsOf('6 شهور'), 6);
});
test('the child is remembered across turns, and forgotten when the shopper talks about herself', () => {
  assert.deepEqual(kidFacts(u('عندي ولد عنده 3 سنين', 'تيشيرت وبنطلون')), { who: 'boys', months: 36 });
  assert.equal(kidFacts(u('عندي ولد عنده 3 سنين', 'عاوزة حاجة ليا')), null);
  assert.match(carryKid([...u('عندي ولد عنده 3 سنين'), { role: 'assistant', content: 'x' }, ...u('تيشيرت وبنطلون')]), /لولد عنده 3 سنين/);
});
test('«ولد سنتين عاوز طقم» becomes the canonical child phrase', () => {
  assert.match(canonicalKid('ولد عنده سنتين عاوز طقم'), /عاوز طقم لولد عنده 2 سنين/);
});
test('a bare size follows the previous request', () => {
  assert.match(carryTopic([...u('عاوزة كروكس حريمي'), { role: 'assistant', content: 'x' }, ...u('مقاس 38')]), /كروكس حريمي مقاس 38/);
});
test('rescue finds a 2-year-old boy\'s sets by age, never an adult piece', () => {
  const f = rescueSearch(u('ولد عنده سنتين عاوز طقم'), E);
  assert.ok(f && f.hits.length >= 1); for (const p of f.hits) { assert.equal(p.gender, 'boys'); assert.match(p.name_ar, /طقم/); }
});
test('rescue respects a budget and a follow-up that only adds the budget', () => {
  const f = rescueSearch(u('عاوز جزمة وكوتشي', 'رجالي مقاس 43', 'تحت 600 جنيه'), E);
  assert.ok(f); for (const p of f.hits) assert.ok(Number(p.price) <= 600, p.name_ar);
});
test('rescue offers newborn pieces for a one-month-old and nothing for an unknown age', () => {
  const f = rescueSearch(u('عندي مولود جديد', 'بنت عمرها شهر'), E);
  assert.ok(f && f.hits.every((p) => /مولود|نيو بورن/.test(p.name_ar)));
  assert.equal(rescueSearch(u('بنت عندها 10 سنين حذاء'), E), null); // no shoe in her age: honest nothing
});
test('kidGuard strips adult pieces from a child\'s answer and fails the answer when none is left', async () => {
  const msgs = u('عندي ولد عنده 3 سنين', 'بنطلون بس');
  const adultPants = E.find((p) => p.name_ar === 'بنطلون أسود سليم');
  const res = { state: 'full', blocks: { tabs: [{ id: 'search', items: [{ id: adultPants.id, price: adultPants.price }], subtotal: adultPants.price }] } };
  const g = kidGuard(res, msgs, E); assert.equal(g.state, 'none'); assert.equal(isFailure(g), true);
});
test('engine: a repeated clarifying question is not asked a third time', async () => {
  let session; const msgs = []; let prev = '';
  for (const t of ['عاوزة هدية لمامتي', 'عندها 55 سنة ومحجبة', 'الميزانية 800 جنيه', 'ممكن حاجة تانية؟']) {
    msgs.push({ role: 'user', content: t }); const r = await runModa(msgs, { products: rows, session, now }); session = r.session; msgs.push({ role: 'assistant', content: r.say || '' });
    if (t !== 'عاوزة هدية لمامتي') assert.ok(!(r.state === 'clarify' && r.say === prev), `looped on «${t}»`); prev = r.say || '';
  }
});
test('engine: catalog words outside the dictionary are found even when the gender is known', async () => {
  const r = await runModa(u('عاوزة كروكس حريمي'), { products: rows, now });
  assert.equal(r.state, 'full'); assert.match(JSON.stringify(r.blocks), /كروكس/);
});
test('engine: service questions are answered, not looked up as shop names', async () => {
  const r = await runModa(u('بتبيعي ايه؟'), { products: rows, now }); assert.ok(!/ملقتش/.test(r.say), r.say);
});
test('engine: a catalog-word search keeps the known audience (no women\'s piece for a man)', async () => {
  const r = await runModa(u('عاوز كروكس رجالي'), { products: rows, now });
  assert.ok(!/كروكس حريمي|جلوجز حريمي/.test(JSON.stringify(r.blocks || {})), JSON.stringify(r.blocks || {}).slice(0, 200));
});
test('«انا بنت» is the shopper herself, not a child', () => {
  assert.equal(kidFacts(u('انا بنت وعندي مقابلة شغل', 'مقاسي لارج')), null);
  assert.equal(kidFacts(u('عندي بنت عندها 5 سنين')).who, 'girls');
});
