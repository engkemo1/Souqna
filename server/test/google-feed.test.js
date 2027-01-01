import test from 'node:test';
import assert from 'node:assert/strict';
import { feedFacts } from '../src/lib/google-feed.js';

const facts = (name, section, audience = null, more = {}) => feedFacts({ name, text: '', audience, slug: '', sections: [].concat(section), store: 'محل', ...more });
const rows = [ // name, sections, the shop's audience → gender, age, end of the category, title
  ['هودي بوكس فيت', ['هودي وسويت شيرت', 'رجالي'], 'men', 'male', 'adult', 'Shirts & Tops', 'هودي بوكس فيت رجالي'],
  ['جاكيت جينز أزرق ببطانة فرو', ['جاكيتات بناتي', 'أطفال ورضع'], null, 'female', 'kids', 'Coats & Jackets', 'جاكيت جينز أزرق ببطانة فرو بناتي'],
  ['شروال أولادي أسود', ['بناطيل وشروال أطفال'], null, 'male', 'kids', 'Pants', 'شروال أولادي أسود'],
  ['بدلة بوكس فيت أولادي أوف وايت', ['بدل أفراح', 'رجالي'], 'men', 'male', 'kids', 'Suits', 'بدلة بوكس فيت أولادي أوف وايت'],
  ['هاي كول', ['أولاد وبنات', 'أطفال ورضع'], null, 'unisex', 'kids', 'Clothing', 'هاي كول أطفال'],
  ['Air max 270', ['أحذية حريمي'], 'men', null, null, 'Shoes', 'Air max 270'], // the shop and the section disagree: say nothing
  ['شنطه Lv', ['شنط حريمي'], 'unisex', 'unisex', 'adult', 'Handbags', 'شنطه Lv'],
  ['كريم ماسك ستاركي', ['عناية بالبشرة'], null, null, null, 'Skin Care', 'كريم ماسك ستاركي'],
  ['صينيه شبكه مرايا', ['اكسسوارات عروسه'], 'unisex', null, null, 'Party & Celebration', 'صينيه شبكه مرايا'],
  ['سالوبيت بيبي نجوم✨', ['سلوبيت أطفال'], null, 'unisex', 'kids', 'Baby & Toddler Clothing', 'سالوبيت بيبي نجوم'],
  ['طاقية سوداء كلاسيك', ['إكسسوارات', 'حريمي'], 'unisex', 'unisex', 'adult', 'Clothing Accessories', 'طاقية سوداء كلاسيك'],
  ['جاكيت واقي رياح', ['رجالي'], 'men', 'male', 'adult', 'Coats & Jackets', 'جاكيت واقي رياح رجالي'],
  ['فستان بناتي منقط', ['فساتين وجيبات بناتي', 'أطفال ورضع'], null, 'female', 'kids', 'Dresses', 'فستان بناتي منقط'],
  ['تراك انديه مستورد', ['ملابس رياضية رجالي'], 'men', 'male', 'adult', 'Outfit Sets', 'تراك انديه مستورد رجالي'],
  ['استشوار في جي ار', ['إكسسوارات شعر'], null, null, null, 'Hair Styling Tools', 'استشوار في جي ار'],
  ['ترنج كابتشو رجالي', ['سوت وترنجات'], 'men', 'male', 'adult', 'Outfit Sets', 'ترنج كابيشو رجالي'],
  ['لانجيري سهرة قصير', ['لانجيري وبدل رقص', 'حريمي'], 'women', 'female', 'adult', 'Clothing', 'لانجيري سهرة قصير حريمي'],
];
test('google feed: who it is for, category and title are filled only from what the shop wrote', () => {
  for (const [name, section, audience, gender, age, cat, title] of rows) {
    const f = facts(name, section, audience);
    assert.deepEqual([f.gender, f.ageGroup, f.category.split(' > ').pop(), f.title], [gender, age, cat, title], name);
  }
});
test('google feed: one colour joins the title, a short description gets the facts, a long one is left alone', () => {
  const f = facts('هودي', ['هودي وسويت شيرت', 'رجالي'], 'men', { colors: ['أسود'], sizes: ['L', 'XL'] });
  assert.equal(f.title, 'هودي رجالي أسود'); assert.equal(f.color, 'أسود'); assert.equal(f.size, null);
  assert.match(f.description, /المقاسات: L، XL/);
  assert.equal(facts('طاقية سوداء', ['إكسسوارات'], null, { colors: ['أسود'] }).title, 'طاقية سوداء');
  assert.equal(facts('هودي', ['هودي'], 'men', { colors: ['أسود', 'بيج'] }).title, 'هودي رجالي');
  const long = 'وصف طويل كتبه المحل '.repeat(8).trim();
  assert.equal(facts('هودي', ['هودي'], 'men', { text: long }).description, long);
});
