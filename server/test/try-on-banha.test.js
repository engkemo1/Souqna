/** «قيس وعاين» and «ابعتلي مقاسين» are for Banha only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { tryOnAt, tryOnText } from '../../web/src/lib/tryOn.js';
import { prepareTry } from '../src/lib/try-sizes.js';

const areas = [{ name: 'الفلل', banha: true }, { name: 'طوخ', banha: false }];
test('the promise is for Banha and its neighbourhoods only', () => {
  const at = (governorate, city, a = areas) => tryOnAt({ governorate, city }, a);
  assert.equal(at('Qalyubia', 'بنها'), 'yes'); assert.equal(at('Qalyubia', 'الفلل'), 'yes'); assert.equal(at('Qalyubia', 'بنها شارع فريد ندا'), 'yes');
  assert.equal(at('Qalyubia', 'طوخ'), 'no'); assert.equal(at('Cairo', 'الفلل'), 'no'); assert.equal(at('Aswan', ''), 'no');
  assert.equal(at('Qalyubia', ''), 'unknown'); assert.equal(at('', ''), 'unknown'); assert.equal(at('Qalyubia', 'الفلل', null), 'unknown');
  assert.equal(tryOnText('no', true), ''); assert.match(tryOnText('unknown', true), /بنها/); assert.match(tryOnText('yes', true), /قيس وعاين/);
});
test('the server refuses two sizes for another place, and lets a normal order through', () => {
  assert.throws(() => prepareTry({ id: 1 }, [{ productId: 1, variantId: 1, tryVariantId: 2, qty: 1 }], '01000000000', false), { code: 'try_unavailable' });
  assert.equal(prepareTry({ id: 1 }, [{ productId: 1, variantId: 1, qty: 1 }], '01000000000', false), null);
});
