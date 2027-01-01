/**
 * What Google Shopping is told about a product, worked out from what the shop already wrote (its name, section, audience, colours, sizes).
 * Shops write «هودي بوكس فيت» and leave the rest to the picture; Google matches «هودي رجالي اسود» with words, so the missing ones are added here, only when we are sure of them.
 * Nothing in the shop or on the product page changes.
 */
const fold = (s) => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
const CLOTHING = 'Apparel & Accessories > Clothing';
const ACC = 'Apparel & Accessories > Clothing Accessories';
const CARE = 'Health & Beauty > Personal Care';

/** Section names (the product's own section first) → Google's category, first match wins. Names, not slugs: many sections have made-up slugs. */
const BY_SECTION = [
  [/العاب|لعب|دمي/, 'Toys & Games'],
  [/اكسسوارات عروسه|تصميمات جاهزه|كتب الكتاب/, 'Arts & Entertainment > Party & Celebration'],
  [/عطور|برفان|بخور/, `${CARE} > Cosmetics > Perfume & Cologne`],
  [/عنايه بالشعر/, `${CARE} > Hair Care`],
  [/عنايه بالبشره|عنايه بالجسم/, `${CARE} > Cosmetics > Skin Care`],
  [/مكياج|اظافر/, `${CARE} > Cosmetics > Makeup`],
  [/عنايه شخصيه|تجميل/, CARE],
  [/ساعات/, 'Apparel & Accessories > Jewelry > Watches'],
  [/نظارات/, `${ACC} > Sunglasses`],
  [/استشوار|(^| )مكواه|سيشوار|فير شعر/, `${CARE} > Hair Care > Hair Styling Tools`],
  [/اكسسوارات شعر/, `${ACC} > Hair Accessories`],
  [/شنط|محافظ/, 'Apparel & Accessories > Handbags, Wallets & Cases > Handbags'],
  [/احذيه|كوتش|شباشب|صنادل|كلوجز|صابو|بوت|سنيكرز/, 'Apparel & Accessories > Shoes'],
  [/خواتم|سلاسل|حلقان|اساور|حلي|مجوهرات/, 'Apparel & Accessories > Jewelry'],
  [/طرح|ايشارب|شالات|سكارف/, `${ACC} > Scarves & Shawls`],
  [/مستلزمات.*(اطفال|بيبي|رضع)|دفايه اطفال/, 'Baby & Toddler'],
  [/^اكسسوارات/, ACC],
  [/لانجيري|بدل رقص/, CLOTHING], // left general on purpose
  [/حديثي الولاده|سلوبيت|سالوبيت/, `${CLOTHING} > Baby & Toddler Clothing`],
  [/بيجام|ملابس بيت|نوم|(^| )روب( |$)/, `${CLOTHING} > Sleepwear & Loungewear`],
  [/داخلي|شرابات/, `${CLOTHING} > Underwear & Socks`],
  [/عبايات|جلاليب|اسدال|صلاه/, `${CLOTHING} > Traditional & Ceremonial Clothing`],
  [/بدل/, `${CLOTHING} > Suits`],
  [/سوت|ترنج|(^| )تراك( |$)|اطقم|طقم/, `${CLOTHING} > Outfit Sets`],
  [/جاكيت|كوت|معاطف|بليزر|فيست/, `${CLOTHING} > Outerwear > Coats & Jackets`],
  [/^فساتين وجيبات/, CLOTHING],
  [/فساتين|فستان|دريس/, `${CLOTHING} > Dresses`],
  [/جيبات|جونل/, `${CLOTHING} > Skirts`],
  [/بناطيل|جينز|شروال|شورت|ليجن/, `${CLOTHING} > Pants`],
  [/هودي|سويت شيرت|بلوفر|تيشيرت|قمصان|بلوز|كارديجان/, `${CLOTHING} > Shirts & Tops`],
];
export function googleCategory(sections, fallback = CLOTHING) {
  for (const s of sections) { const t = fold(s); for (const [re, cat] of BY_SECTION) if (re.test(t)) return cat; }
  return fallback;
}
const isWorn = (cat) => /^Apparel/.test(cat);

const said = (text) => {
  const t = ` ${fold(text)} `; const w = (l) => new RegExp(` و?(ال)?(${l})[ ،]`).test(t);
  const girls = w('بناتي|بنات|بنوتي|بناتيه'); const boys = w('اولادي|ولادي|اولاد|ولاد|صبياني|ولد');
  if (girls || boys) return girls && boys ? 'kids' : girls ? 'girls' : 'boys';
  if (w('اطفال|اطفالي|بيبي|رضع|مواليد|حديثي')) return 'kids';
  const women = w('حريمي|نسائي|نسايي|محجبات'); const men = w('رجالي|شبابي');
  if (women || men) return women && men ? 'unisex' : women ? 'women' : 'men';
  return null;
};
/**
 * Who it is for: women / men / unisex / girls / boys / kids, or null when nothing says so or two places disagree.
 * The name is read first (a «بدلة أولادي» filed as men's is a boy's suit), then the shop's own answer, then the section and the ones above it.
 */
export function whoFor(audience, name, sections, slug = '') {
  const inName = said(name); if (inName) return inName;
  let shelf = null; for (const s of sections) if ((shelf = said(s))) break;
  if (!shelf) shelf = /^kids/.test(slug) ? 'kids' : /^women/.test(slug) || sections.some((s) => /لانجيري|عبايات|اسدال|سواريه/.test(fold(s))) ? 'women' : /^men/.test(slug) ? 'men' : null;
  if (audience === 'unisex') return ['girls', 'boys', 'kids'].includes(shelf) ? 'kids' : 'unisex';
  if (['women', 'men', 'girls', 'boys'].includes(audience)) return ['women', 'men'].includes(shelf) && ['women', 'men'].includes(audience) && shelf !== audience ? null : audience;
  return shelf || (audience === 'kids' ? 'kids' : null);
}
const WHO_AR = { women: 'حريمي', men: 'رجالي', girls: 'بناتي', boys: 'ولادي', kids: 'أطفال' };
const SAID = /حريمي|نسائي|محجبات|للبنات|رجالي|شبابي|بناتي|بنات|ولادي|اولادي|اولاد|ولاد|اطفال|بيبي|رضع|مواليد|women|\bmen\b|girl|boy|kids|baby/i;

const plain = (s) => String(s || '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, ' ').replace(/\s+/g, ' ').trim(); // Google refuses symbols used to draw attention
const COLOUR = /اسود|سودا|سوده|ابيض|بيضا|احمر|حمرا|ازرق|زرقا|اخضر|خضرا|اصفر|صفرا|كحلي|بيج|رمادي|رصاصي|بني( |$)|وردي|بمبي|بينك|فوشيا|موف|بنفسجي|نبيتي|زيتي|كاكي|هافان|جملي|اوف وايت|black|white|blue|red|green|beige/i; // the name already says a colour («سوداء»): no second one
export function feedTitle(name, who, colors, worn) {
  let t = (plain(name) || String(name || '')).replace(/كابتشو/g, 'كابيشو'); // a common misspelling of «hood»: a tracksuit written this way was refused as a drink
  if (worn && WHO_AR[who] && !SAID.test(fold(t))) t += ` ${WHO_AR[who]}`;
  if (worn && colors.length === 1 && !COLOUR.test(fold(t)) && !fold(t).includes(fold(colors[0]))) t += ` ${colors[0]}`;
  return t.length > 150 ? t.slice(0, 150).trimEnd() : t;
}
/** The shop's own words, and when they are few: the facts a buyer asks about. */
export function feedDescription({ text, title, store, section, colors, sizes }) {
  const own = plain(text);
  if (own.length >= 90) return own.slice(0, 4800);
  return [own, `${title} من ${store}${section ? `، قسم ${section}` : ''}.`, colors.length ? `الألوان: ${colors.join('، ')}.` : '', sizes.length ? `المقاسات: ${sizes.slice(0, 14).join('، ')}.` : '', 'اطلب أونلاين من تويست، وقيس وعاين مع المندوب وبعدها ادفع كاش.'].filter(Boolean).join(' ');
}

/** Everything above for one row: { title, description, category, gender, ageGroup, color, size }. */
export function feedFacts({ name, text, audience, slug, sections, store, colors = [], sizes = [], fallbackCategory }) {
  let category = googleCategory(sections, fallbackCategory);
  if (/استشوار|سيشوار|(^| )مكواه/.test(fold(name))) category = googleCategory([name], category); // a hair tool filed under hair accessories
  if (category === CLOTHING && !sections.some((s) => /لانجيري|بدل رقص/.test(fold(s)))) { // a general section («رجالي»): the first words of the name say what it is
    const byName = googleCategory([String(name || '').trim().split(/\s+/).slice(0, 2).join(' ')], CLOTHING); if (isWorn(byName)) category = byName;
  }
  const worn = isWorn(category); const baby = category === 'Baby & Toddler' || /Baby & Toddler/.test(category);
  const who = whoFor(audience, name, sections, slug);
  const title = feedTitle(name, who, colors, worn);
  return {
    title, category, description: feedDescription({ text, title, store, section: sections[0], colors, sizes }),
    gender: !worn || !who ? null : { women: 'female', girls: 'female', men: 'male', boys: 'male', kids: 'unisex', unisex: 'unisex' }[who],
    ageGroup: !worn && !baby ? null : baby || ['girls', 'boys', 'kids'].includes(who) ? 'kids' : who ? 'adult' : null,
    color: colors.slice(0, 3).join('/') || null, size: sizes.length === 1 ? sizes[0] : null,
  };
}
