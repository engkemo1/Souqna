import test from 'node:test';
import assert from 'node:assert/strict';
import { mixDeals, dealGroup } from '../src/lib/deals-mix.js';

const PATHS = { women_abaya: ['women_abaya عبايات', 'women حريمي'], men_jackets: ['men_jackets جواكت', 'men رجالي'], kids_girls: ['kids_girls بناتي', 'kids أطفال'], custom_x: ['custom_x أحذية حريمي', 'women حريمي'], bags: ['bags شنط ومحافظ'], women_bags: ['women_bags شنط حريمي', 'bags شنط'], acc_rings: ['acc_rings خواتم', 'accessories إكسسوارات'], care: ['care العناية', 'beauty تجميل'] };
const pathOf = (d) => PATHS[d] || [];
let id = 0;
const p = (name_ar, department, store_slug = 'a') => ({ id: ++id, name_ar, department, store_slug });
const many = (n, name, dept) => Array.from({ length: n }, (_, i) => p(name, dept, `s${i % 3}`));
const groups = (rows) => rows.map((r) => dealGroup(r.name_ar, pathOf(r.department)));

test('clothes, shoes and bags take turns; accessories then beauty close the shelf', () => {
  const rows = [p('شفرات فلامنجو', 'women_abaya'), ...many(10, 'خاتم حريمي', 'acc_rings'), ...many(20, 'عبايه قطيفه', 'women_abaya'), ...many(5, 'ترنج بناتى', 'kids_girls'), ...many(5, 'كوتش حريمي', 'custom_x'), ...many(5, 'شنطه كروس', 'women_bags'), ...many(3, 'جاكيت', 'men_jackets')];
  const out = mixDeals(rows, pathOf, 12); const g = groups(out);
  assert.equal(out.length, 12);
  assert.deepEqual(g.slice(0, 5), ['women', 'men', 'kids', 'shoes', 'bags']);
  assert.deepEqual(g.slice(-2), ['small', 'beauty']);
  for (let i = 1; i < g.length; i++) assert.notEqual(g[i], g[i - 1]);
  assert.equal(new Set(out.map((r) => r.id)).size, 12);
});

test('inside a turn, a new kind of piece comes before a repeat', () => {
  const out = mixDeals([...many(4, 'عبايه قطيفه', 'women_abaya'), p('سوت تريند', 'women_abaya'), p('عباية خليجي', 'women_abaya')], pathOf, 3);
  assert.deepEqual(out.slice(0, 2).map((r) => r.name_ar), ['عبايه قطيفه', 'سوت تريند']);
});

test('few offers: nothing is lost, and beauty stays last', () => {
  const out = mixDeals([p('كريم ماسك', 'care'), p('حلق', 'acc_rings'), p('فستان كريم', 'women_abaya')], pathOf, 12);
  assert.deepEqual(out.map((r) => r.name_ar), ['فستان كريم', 'حلق', 'كريم ماسك']);
  assert.deepEqual(mixDeals([], pathOf), []);
});
