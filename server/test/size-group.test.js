import test from 'node:test';
import assert from 'node:assert/strict';
import { sizeGroup } from '../src/lib/size-group.js';

const W = ['women_tops بلوزات', 'women حريمي']; const M = ['c31_x سويت شيرت', 'men رجالي'];
test('a remembered size is only used for the same person and the same kind of piece', () => {
  assert.equal(sizeGroup('هودي مطبوع', M, ['L', 'XL']), 'men');
  assert.equal(sizeGroup('بلوزه تريكو', W, ['L', 'XL']), 'women');
  assert.equal(sizeGroup('كوتشي سكيتشرز', ['women_shoes_sneakers سنيكرز', 'custom_1 أحذية حريمي', 'women حريمي'], ['37', '38']), 'women-shoes');
  assert.equal(sizeGroup('كوتش', ['shoes_sneakers سنيكرز', 'shoes أحذية', 'men رجالي'], ['42']), 'men-shoes');
  assert.equal(sizeGroup('كوتش حريمي', ['shoes أحذية', 'men رجالي'], ['38']), 'women-shoes');
  assert.equal(sizeGroup('كوتشي أطفال', ['c55 كوتشي', 'shoes_kids أحذية أطفال', 'kids أطفال ورضع'], ['27']), null);
  assert.equal(sizeGroup('طقم بناتي', W, ['6Y', '7Y']), null);
  assert.equal(sizeGroup('شنطه كروس', ['women_bags شنط'], ['20*26']), null);
  assert.equal(sizeGroup('هودي', [], ['L']), null);
  assert.equal(sizeGroup('هودي', M, []), null);
});
