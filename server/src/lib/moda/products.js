/**
 * تحليل المنتجات: من اسم المنتج ووصفه وتصنيفه نطلع: نوع القطعة، درجة الرسمية، الفئة (رجال/ست/أطفال)،
 * الألوان، الخامة، والمخزون. كله بقواعد من ملفات المعرفة، بدون موديل.
 */
import { sizeAudience, sizeSourcesConflict, ageAttrConflict } from './sizes.js';
import { norm, tokenize, tokenVariants } from './text.js';
import { loadKnowledge } from './knowledge.js';
import { matchTokens } from './parse.js';

const WEAK_KEYS = new Set(['top', 'tunic', 'shoes_any', 'dress_any']);
const GENERIC_KEYS = new Set(['trousers', 'jacket', 'shirt', 'tshirt']);
// "wrap" can mean a shawl, but in catalogue names like "wrap jacket" it must
// not override the explicit garment noun. Keep the alias for standalone wraps.
const AMBIGUOUS_ALIASES = new Set(['shawl:wrap', 'sneakers:كوتش', 'sneakers:coach']);
// short aliases that must match the exact word only: "روب" (robe) would otherwise also match "كروب" (crop top) through the prefix rule
const EXACT_ONLY_ALIASES = new Set(['robe:روب']);
const SHOE_KEYS = new Set(['sneakers', 'formal_shoes', 'loafers', 'heels_low', 'heels_high', 'flats', 'sandals', 'boots', 'slippers', 'sport_shoes', 'shoes_any']);
const SNEAKER_NAME_RE = /(sneaker|trainers?\b|running shoe|sport shoe|كوتش|كوتشي|حذاء رياضي|جزمه رياضه|جزمة رياضة)/i;
const OUTERWEAR_WORDS = new Set(['جاكيت', 'جاكت', 'جواكت', 'jacket', 'bomber', 'معطف', 'بالطو', 'بليزر', 'blazer']);

let aliasTable = null;
function table(K) {
  if (aliasTable && aliasTable.K === K) return aliasTable;
  const rows = [];
  let order = 0;
  for (const [key, aliases] of Object.entries(K.synonyms.garments)) {
    for (const a of aliases) { const t = tokenize(norm(a)); if (t.length) rows.push({ key, tokens: t, order: order++ }); }
  }
  aliasTable = { K, rows };
  return aliasTable;
}

const hasToken = (set, tok) => tokenVariants(tok).some((v) => set.has(v));

/** كلمات حاسمة: الاسم اللي فيه كفلينج/روب/لانجري/قميص نوم مستحيل يبقى قميص/فستان مهما كان معاه. */
/** قميص مانشت مزدوجة (French cuff / دابل مانشت): بيتلبس بكفلينج مع بدلة/سموكن (أفراح، مناسبات رسمية)، مش مع جينز وجاكيت كاجوال. */
const FRENCH_CUFF_RE = /(^|\s)(دابل|دبل|دوبل|مزدوج[هة]?)\s*(مانشت|مانشيت|مانشيط|كف)(\s|$)|french\s*cuff|double\s*cuff|wing\s*collar|ياق[هة]\s*ويج|(^|\s)(سموكن|تاكسيدو)\s*(قميص)?|قميص\s*(سموكن|تاكسيدو)/i;
export const isFrenchCuff = (key, name, desc) => key === 'shirt' && (FRENCH_CUFF_RE.test(norm(String(name || ''))) || (/(كافلينج|كفلينج|كافلينك|كفلينك|cufflink)/i.test(norm(String(desc || ''))) && /مانشت|مانشيت|cuff/i.test(norm(`${name || ''} ${desc || ''}`))));

const FORCE_RULES = [
  ['lingerie', /(بدل|بدله|بدلة|بدلات|حزام|طقم)\s*رقص/], // بدلة رقص (ملابس رقص شرقي) مش بدلة رجالي
  ['dress_evening', /\bsoiree?\b/i], // «Soire dress» (soirée = سهرة) عند محل حقيقي: فساتين سهرة مش كاجوال
  ['cufflinks', /(^|\s)(كافلينج|كفلينج|كافلينك|كفلينك|كافلينح|كفلينح|كافلنج|كفلنج|كفلينجز|ازرار اكمام|زرار قميص|ازرار قميص|زراير قميص)(\s|$)|\b(cufflinks?|cuff links?)\b/i],
  ['lingerie', /(^|\s)(لانجيري|لانجري|لينجري|لانجريه|لانجيريه|بيبي دول)(\s|$)|\b(lingerie|babydoll|baby doll)\b/i],
  ['sleepwear', /(^|\s)(قميص نوم|قمصان نوم|فستان نوم|لبس نوم|ملابس نوم|بيجامه|بيجاما|بجامه|بجاما|بيجامات)(\s|$)|\b(nightgown|nightwear|sleepwear|pajamas?|pyjamas?)\b/i],
  ['robe', /(^|\s)(روب|ارواب|رواب|برنس|برنس حمام)(\s|$)|\b(robe|bathrobe|dressing gown)\b/i],
  ['underwear', /(^|\s)(فانله|فانلة|فانلات|بوكسر|بوكسرات|سليب|ملابس داخليه|ملابس داخلية|لبس داخلي|تيشرت داخلي|تيشيرت داخلي|شورت داخلي|بنطلون داخلي|سوتيان|بدي داخلي)(\s|$)|\b(underwear|undershirt|boxers?|briefs|bra)\b/i],
];
// صفات بتتغلب على اسم القطعة الصريح لو اتساوت: بنقلل وزنها بقوة
const ALIAS_PENALTY = { 'sweater:اوفر سايز': 14, 'sweater:اوفرسايز': 14, 'sweater:oversize': 14, 'sweater:تريكو': 6, 'sweater:knit': 6, 'joggers:ميلتون': 6, 'dress_evening:سهره': 6, 'dress_evening:ماكسي': 6, 'dress_party:سواريه': 6, 'dress_party:كوكتيل': 6, 'bow_tie:فراشه': 6, 'tote:توت': 6 };
const SHORT_NEXT = new Set(['sleeve', 'sleeves', 'sleeved', 'dress', 'jacket', 'coat', 'boot', 'boots', 'top', 'shirt', 'skirt', 'cardigan', 'heel', 'heels']);

/** نوع القطعة من النص (اسم + تصنيف): أطول alias مكتمل، مع تفضيل الأقدم موضعًا. */
export function inferKey(text, K = loadKnowledge()) {
  const cleaned = norm(text || '');
  for (const [key, re] of FORCE_RULES) if (K.items.has(key) && re.test(cleaned)) return key;
  const tokens = tokenize(norm(text)); const set = new Set(tokens);
  const pos = new Map(); tokens.forEach((t, i) => { for (const v of tokenVariants(t)) if (!pos.has(v)) pos.set(v, i); });
  const hasOuterwear = [...OUTERWEAR_WORDS].some((w) => hasToken(set, w));
  let best = null;
  for (const row of table(K).rows) {
    if (hasOuterwear && SHOE_KEYS.has(row.key)) continue;
    if (EXACT_ONLY_ALIASES.has(`${row.key}:${row.tokens.join(' ')}`) && !row.tokens.every((t) => set.has(t))) continue;
    if (!row.tokens.every((t) => hasToken(set, t) || [...set].some((s) => tokenVariants(s).includes(t)))) continue;
    // «ستان» (قماش) مش «فستان» من غير الفاء: alias فيه «فستان» لازم الكلمة نفسها تكون في الاسم («طقم ستان سهرة» مش فستان سهرة)
    if (row.tokens.includes('فستان') && ![...set].some((x) => /فستان|فساتين/.test(x))) continue;
    const first = Math.min(...row.tokens.map((t) => pos.get(t) ?? 99));
    const aliasId = `${row.key}:${row.tokens.join(' ')}`;
    if (row.key === 'shorts' && aliasId === 'shorts:short' && SHORT_NEXT.has(tokens[tokens.indexOf('short') + 1])) continue;
    const ambiguous = ALIAS_PENALTY[aliasId] ?? (AMBIGUOUS_ALIASES.has(aliasId) ? 4 : 0);
    const score = row.tokens.length * 10 - (WEAK_KEYS.has(row.key) ? 4 : 0) - (GENERIC_KEYS.has(row.key) ? 2 : 0) - ambiguous - first * 0.1;
    if (!best || score > best.score) best = { key: row.key, score };
  }
  if (!best) { // أسماء بتكتبها المحلات بطريقتها (من كتالوج موقع حقيقي): نوع القطعة مش في القاموس بالشكل ده
    for (const [key, re] of NAME_FALLBACKS) if (K.items.has(key) && re.test(cleaned)) return key;
  }
  if (best?.key === 'trousers' && K.items.has('jeans') && /(^|\s)باجي(\s|$)/.test(cleaned)) return 'jeans'; // بنطلون باجي وايد ليج = جينز واسع (من صورة المنتج)
  if (!best && K.items.has('jeans') && /abalone/i.test(cleaned)) return 'jeans'; // abalone fit = جينز (من صورة المنتج)
  return best?.key || null;
}

// مرادفات على مستوى اسم المنتج بس (مش بتدخل في فهم رسالة العميل): «سوت» عند المحلات = طقم قطعتين/تلاتة، «كاش» = فستان قصير…
const NAME_FALLBACKS = [
  ['sleepwear', /(^|\s)(ايمو|دفاي|دفايه|دفاية|دفاى)(\s|$)/],
  ['robe', /(^|\s)(بلانكيت|بلانكت)(\s|$)/],
  ['abaya', /(^|\s)قطيف[هة] فرنساوي(\s|$)/],
  ['sweater', /(^|\s)(كرونيك|هاي كول|هاف كول|هاي نك|سويشرت|سوشيرت|سويتشرت)(\s|$)/],
  ['tshirt', /^t\s|(^|\s)(تي راوند|t round)(\s|$)/i],
  ['sneakers', /(^|\s)(air ?max|اير ماكس|jordan|جوردن)(\s|$)/i],
  ['clutch', /(^|\s)(كلاتش|clutch)(\s|$)/i],
  ['jewelry', /(^|\s)(انسيالات|اكسسورايز)(\s|$)/],
  ['dress_casual', /(^|\s)كاش(\s|$)/],
  ['jumpsuit', /(^|\s)(سلوبيت|سالوبيت)(\s|$)/],
  ['trousers', /(^|\s)(شروال|شراويل|وايد ليج|بالون فيت)(\s|$)/],
  ['two_piece_set', /(^|\s)(سوت|سووت)(\s|$)/],
];

function fabricTokens(K, text) {
  const set = new Set(tokenize(norm(text)));
  const mats = new Set();
  for (const [m, aliases] of Object.entries(K.synonyms.materials)) if (m !== '_about' && aliases.some((a) => hasToken(set, norm(a)))) mats.add(m);
  return mats;
}

function hasAny(K, text, words) {
  const n = ` ${norm(text)} `;
  return words.some((w) => n.includes(` ${norm(w)} `) || tokenize(norm(text)).some((t) => tokenVariants(t).includes(norm(w))));
}

export function inferFormality(key, name, desc, K = loadKnowledge()) {
  const item = K.items.get(key); const [lo, hi] = item?.formality || [2, 3];
  const sig = K.taxonomy.formality_signals;
  const nameText = name;
  let f = null;
  for (const g of sig.name_words) if (hasAny(K, nameText, g.words)) { f = f === null ? g.formality : Math.max(f, g.formality); }
  if (f === null) f = key === 'dress_any' ? 3 : Math.ceil((lo + hi) / 2);
  const mats = `${name} ${desc || ''}`;
  if (hasAny(K, mats, sig.fabrics_up)) f += 1;
  else if (hasAny(K, mats, sig.fabrics_down)) f -= 1;
  return Math.max(lo, Math.min(hi, f));
}

const KIDS_GIRL = ['بنات', 'بنوته', 'بناتي', 'بناتى', 'girls', 'girl'];
const KIDS_BOY = ['ولادي', 'ولادى', 'اولادي', 'اولادى', 'اولاد', 'ولد', 'boys', 'boy'];
const KIDS_BOTH = ['اطفال', 'اطفالي', 'اطفالى', 'للاطفال', 'صغار', 'للصغار', 'رضع', 'رضيع', 'مواليد', 'حديثي الولاده', 'كيدز', 'kids', 'kid', 'children', 'child', 'toddler', 'junior', 'juniors'];
const KIDS_STORE = ['بيبي', 'baby', 'babies', 'kid', 'كيد', 'طفل', 'اطفالي'];
const MEN_WORDS = ['رجالي', 'رجاليه', 'للرجال', 'رجال', 'شبابي', 'men', 'mens', 'man', 'male'];
const WOMEN_WORDS = ['حريمي', 'نسائي', 'للنساء', 'ستاتي', 'سيدات', 'للسيدات', 'هوانم', 'محجبات', 'للمحجبات', 'women', 'womens', 'woman', 'ladies', 'female'];
const WOMEN_KEYS = new Set(['dress_any', 'dress_casual', 'dress_work', 'dress_party', 'dress_evening', 'dress_bridal', 'dress_beach', 'jumpsuit', 'skirt', 'blouse', 'abaya', 'hijab_cap', 'heels_low', 'heels_high', 'clutch', 'shawl', 'two_piece_set', 'womens_suit', 'hijab_set', 'tarha', 'long_cardigan', 'flats', 'tunic', 'lingerie']);
const MEN_KEYS = new Set(['suit', 'tuxedo', 'tie', 'bow_tie', 'pocket_square', 'waistcoat', 'classic_set']);

/** الفئة اللي المنتج ليها: men | women | boys | girls | kids | unisex
 *  بنجمع أدلة من كل مكان ونوزنها بدل ما نصدّق مصدر واحد:
 *  الاسم (4) · القسم المختار (3) · التصنيف (2) · فئة المنتج المحفوظة (2، لأن جزء منها اتملى بالتخمين) · اسم المحل (2) · الوصف (1).
 *  لو أدلة الأطفال قد أدلة الكبار أو أكتر → أطفال، عشان قطعة أطفال ما تترشحش لكبير. اسم صريح «رجالي/حريمي» بيغلب قسم أو محل غلط. */
const deptVotes = (slug) => {
  const d = String(slug || '').toLowerCase();
  if (!d) return null;
  if (/(^|_)(kids|baby|newborn)(_|$)/.test(d)) return /girls|dresses/.test(d) ? 'girls' : /boys/.test(d) ? 'boys' : 'kids';
  if (/(^|_)(women|hijab|abaya|modest|wedding_dress)(_|$)/.test(d)) return 'women';
  if (/(^|_)(men|wedding_suit)(_|$)/.test(d)) return 'men';
  return null;
};
export function genderEvidence(row, K = loadKnowledge(), key = '') {
  const v = { men: 0, women: 0, kids: 0, boys: 0, girls: 0, strongKids: false };
  const vote = (g, w, strong = false) => {
    if (!g || g === 'unisex') return;
    if (g === 'boys' || g === 'girls') { v[g] += w; v.kids += w; } else v[g] += w;
    if (strong && (g === 'boys' || g === 'girls' || g === 'kids')) v.strongKids = true;
  };
  const fromText = (text) => (hasAny(K, text, KIDS_GIRL) ? 'girls' : hasAny(K, text, KIDS_BOY) ? 'boys' : hasAny(K, text, KIDS_BOTH) ? 'kids'
    : hasAny(K, text, MEN_WORDS) && !hasAny(K, text, WOMEN_WORDS) ? 'men' : hasAny(K, text, WOMEN_WORDS) && !hasAny(K, text, MEN_WORDS) ? 'women' : null);
  vote(fromText(`${row.name_ar || ''} ${row.name_en || ''}`), 4, true);
  if (/(^|\s)(ل?بيب[يى]|للبيب[يى])(\s|$)/.test(`${row.name_ar || ''}`.replace(/بيب[يى]\s*(بلو|بينك|بنك|دول)/g, '')) && !/(^|\s)(رجالي|حريمي|نسائي)(\s|$)/.test(`${row.name_ar || ''}`)) vote('kids', 4, true); // «سالوبيت بيبي» = أطفال (مش «بيبي بلو» اللون ولا «بيبي دول»)
  if (/\b(baby|babies)\b/i.test(`${row.name_en || ''} ${row.name_ar || ''}`) && !/baby\s?-?doll/i.test(`${row.name_en || ''} ${row.name_ar || ''}`) && !/\b(men|man|mens|women|woman|womens|ladies)\b/i.test(`${row.name_en || ''} ${row.name_ar || ''}`)) vote('kids', 4, true); // «Baby» في عنوان جوميا = أطفال
  // القسم: القسم نفسه، ولو مش واضح منه، القسم الأب/الجد («بدل» تحت «رجالي»، «ولادي» تحت «أطفال»). السيرفر بيبعت dept_parent/dept_grand/dept_name لو متاحين.
  { const dv = deptVotes(row.department) || deptVotes(row.dept_parent) || deptVotes(row.dept_grand);
    // audience=unisex (التصنيف ملقاش أي دليل جمهور) على قسم حريمي/رجالي عام (بناطيل/إكسسوارات…): القسم هنا مجرد تبويب، مش جمهور
    if (!(row.audience === 'unisex' && (dv === 'men' || dv === 'women') && /^(women|men)_(pants|tops|accessories|bags)$/.test(String(row.department || '')))) vote(dv, 3, true); }
  if (!deptVotes(row.department) && row.dept_name) vote(fromText(row.dept_name) || (/\b(baby|babies)\b|بيبي|رضع/i.test(row.dept_name) ? 'kids' : null), 2, true);
  // الفئة العمرية المختارة من خصائص المنتج (attrs_json.age): أطفال أكيد
  { let at = row.attrs_json; if (typeof at === 'string') { try { at = JSON.parse(at); } catch { at = null; } }
    if (at && ['newborn', 'baby', 'toddler', 'kid', 'kids', 'teen', 'child'].includes(String(at.age || '').toLowerCase())) vote('kids', 4, true); }
  vote(fromText(row.cat_text || ''), 2, true);
  if (['men', 'women', 'boys', 'girls', 'kids'].includes(row.audience)) vote(row.audience, 2);
  const descText = `${row.description_ar || ''} ${row.description_en || ''}`.slice(0, 600);
  if (!hasAny(K, descText, ['كبار', 'الكبار', 'للكبار', 'adults', 'adult'])) { // «للكبار والصغار» مش دليل
    const dt = fromText(descText);
    // كلمة أطفال صريحة في الوصف («اطفالي / بناتي / ولادي») دليل قوي: المحلات مبتكتبهاش على لبس كبار، حتى لو القسم مختار غلط
    vote(dt, dt === 'kids' || dt === 'boys' || dt === 'girls' ? 3 : 1, dt === 'kids' || dt === 'boys' || dt === 'girls');
  }
  // أعمار أطفال في الاسم أو الوصف («من 2 ل 8 سنين»، «سن 6 سنوات»، «3-4Y») = قطعة أطفال
  const ageText = norm(`${row.name_ar || ''} ${row.name_en || ''} ${descText}`);
  if (/(^| )([1-9]|1[0-4]) ?(-|ل|لـ|الي|الى|to) ?([1-9]|1[0-6]) ?(سنه|سنين|سنوات|years|yrs|y)( |$)|(^| )(سن|عمر) ([1-9]|1[0-4]) (سنه|سنين|سنوات)( |$)|(^| )([1-9]|1[0-4]) ?(-|ل|to) ?([1-9]|1[0-6]) ?y( |$)/.test(ageText)) vote('kids', 3, true);
  if (sizeAudience(row, key) === 'kids') vote('kids', 3, true); // مقاسات بالعمر («4Y، 0-3M، 6-7 سنين») أو جزم 20–34 = أطفال (من خانة المقاسات أو sizes_json أو الوصف)
  const storeText = `${row.store_name_ar || ''} ${row.store_name_en || ''}`;
  if (hasAny(K, storeText, KIDS_BOTH) || hasAny(K, storeText, KIDS_STORE)) vote('kids', 2);
  return v;
}
export function inferGender(row, key, K = loadKnowledge()) {
  const v = genderEvidence(row, K, key);
  const adult = Math.max(v.men, v.women);
  if (v.kids > 0 && v.kids >= adult) return v.girls > v.boys ? 'girls' : v.boys > v.girls ? 'boys' : 'kids';
  if (v.men > v.women) return 'men';
  if (v.women > v.men) return 'women';
  if (row.department === 'jalabiya') return 'unisex';
  if (WOMEN_KEYS.has(key)) return 'women';
  if (MEN_KEYS.has(key)) return 'men';
  // «حذاء رسمي/قرنية/أوكسفورد» من غير أي دليل إنه حريمي = موديل رجالي، عشان ميترشحش لست طالبة حذاء رسمي مع فستان
  if (key === 'formal_shoes') return 'men';
  return 'unisex';
}

export function colorKeysOf(row, K = loadKnowledge()) {
  let list = row.colors_json;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { list = []; } }
  list = Array.isArray(list) ? list : [];
  const keys = [];
  for (const c of list) {
    const m = matchTokens(tokenize(norm(`${c.name_ar || ''}`)), K).flatMap((x) => x.entries).filter((e) => e.group === 'color').map((e) => e.key);
    const m2 = m.length ? m : matchTokens(tokenize(norm(`${c.name_en || ''}`)), K).flatMap((x) => x.entries).filter((e) => e.group === 'color').map((e) => e.key);
    if (m2[0]) keys.push(m2[0]);
  }
  if (!keys.length) {
    const m = matchTokens(tokenize(norm(`${row.name_ar || ''} ${row.name_en || ''}`)), K).flatMap((x) => x.entries).filter((e) => e.group === 'color').map((e) => e.key);
    keys.push(...m.slice(0, 1));
  }
  if (!keys.length) { // عبارة زي «بدلة سوداء» ممكن تاخد الكلمتين كقطعة؛ نمسح كل كلمة لوحدها عشان اللون مايضيعش
    const toks = tokenize(norm(`${row.name_ar || ''} ${row.name_en || ''}`));
    for (const t of toks) { const hit = matchTokens([t], K).flatMap((x) => x.entries).find((e) => e.group === 'color'); if (hit) { keys.push(hit.key); break; } }
  }
  return [...new Set(keys)];
}

const SPORTY_RE = /(running|runner|sport|training|trainer|jog|basket|football|hiking|air\s?max|mesh|knit|neon|chunky|print|printed|logo|pattern|camo|glitter|multi|colou?rful|metallic|platform|طباعة|مطبوع|مطبع|مزخرف|ملون|لامع|رياضي|رياضة|ركض|جري|تدريب)/i;
const MINIMAL_COLORS = new Set(['white', 'off_white', 'black', 'cream']);
/** كوتشي كلاسيك ساده (أبيض أو أسود، من غير طباعة أو لوجو كبير، مش رياضي) ينفع مع طقم كلاسيك في المناسبات. */
export function isMinimalSneaker(key, name, colorKeys) {
  return key === 'sneakers' && !SPORTY_RE.test(name || '') && Boolean(colorKeys?.length) && colorKeys.length <= 2 && colorKeys.every((c) => MINIMAL_COLORS.has(c));
}


/** ألوان المنتج المسجلة في خانة الألوان بس (من غير تخمين من الاسم). */
function listedColorKeys(row, K) {
  let list = row.colors_json;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { list = []; } }
  list = Array.isArray(list) ? list : [];
  const keys = [];
  for (const c of list) {
    const m = matchTokens(tokenize(norm(`${c.name_ar || ''}`)), K).flatMap((x) => x.entries).filter((e) => e.group === 'color').map((e) => e.key);
    const m2 = m.length ? m : matchTokens(tokenize(norm(`${c.name_en || ''}`)), K).flatMap((x) => x.entries).filter((e) => e.group === 'color').map((e) => e.key);
    if (m2[0]) keys.push(m2[0]);
  }
  return [...new Set(keys)];
}
/** ألوان مذكورة صراحة في الاسم، أو في الوصف بعد كلمة «لون/باللون/بلون/color». */
function statedColorKeys(row, K) {
  const out = new Set();
  const add = (text) => { for (const t of tokenize(norm(text))) { const hit = matchTokens([t], K).flatMap((x) => x.entries).find((e) => e.group === 'color'); if (hit) out.add(hit.key); } };
  add(`${row.name_ar || ''}`);
  const desc = `${row.description_ar || ''} ${row.description_en || ''}`;
  for (const m of desc.matchAll(/(?:ب?ال?لون|colou?rs?)\s*:?\s*((?:\S+\s*(?:و|,|،|\/)?\s*){1,3})/gi)) add(m[1]);
  return out;
}
/** تعارض لون: الاسم/الوصف بيقولوا لون والألوان المسجلة مفيهاش أي لون منهم. */
const COLOR_FAMILY = [['green', 'emerald', 'olive', 'mint'], ['blue', 'sky_blue', 'royal_blue', 'navy'], ['pink', 'blush', 'fuchsia', 'coral'], ['red', 'burgundy', 'coral'], ['white', 'off_white', 'cream', 'champagne', 'silver'], ['beige', 'cream', 'camel', 'champagne'], ['brown', 'camel', 'olive'], ['purple', 'lavender', 'fuchsia'], ['grey', 'silver'], ['gold', 'champagne', 'yellow'], ['orange', 'coral', 'yellow']];
const sameFamily = (a, b) => a === b || COLOR_FAMILY.some((f) => f.includes(a) && f.includes(b));
export function colorConflictOf(row, K = loadKnowledge()) {
  const listed = listedColorKeys(row, K); if (!listed.length) return false;
  const stated = statedColorKeys(row, K); if (!stated.size) return false;
  return ![...stated].some((c) => listed.some((l) => sameFamily(c, l)));
}

/** يضيف حقول تويلا لصف المنتج (بدون تعديل الأصل). */
export // تصنيفات قريبة مش بتعتبر تعارض (تيشيرت رياضي/تصنيف تيشيرت، جاكيت تريكو/جواكت)
const NEAR_KEYS = { sport_top: ['tshirt', 'polo', 'top', 'hoodie', 'sweater', 'shirt', 'jacket', 'sport_top'], sport_bottom: ['shorts', 'trousers', 'leggings', 'joggers', 'jeans', 'sport_bottom'], sweater: ['jacket', 'hoodie', 'cardigan', 'long_cardigan', 'sweater'], cardigan: ['jacket', 'sweater'], jacket: ['sweater', 'cardigan', 'hoodie'], hoodie: ['jacket', 'sweater', 'sport_top'] };
const nearKeys = (a, b) => (NEAR_KEYS[a] || []).includes(b) || (NEAR_KEYS[b] || []).includes(a);

/** فحص تضارب البيانات (اسم/وصف/قسم/مقاسات/ألوان): أي تعارض = المنتج مش مؤكد ومايترشحش. */
function dataChecks(row, K, key) {
  const conflicts = [];
  if (colorConflictOf(row, K)) conflicts.push('color');
  const sc = sizeSourcesConflict(row); if (sc) conflicts.push(`size:${sc}`);
  if (ageAttrConflict(row)) conflicts.push('size:age_attr');
  const v = genderEvidence(row, K, key);
  if (v.men >= 3 && v.women >= 3 && !v.strongKids) conflicts.push('audience');
  return { colorConflict: conflicts.includes('color'), sizeConflict: conflicts.some((c) => c.startsWith('size')), audienceConflict: conflicts.includes('audience'), dataConflicts: conflicts };
}
export function enrichProduct(row, K = loadKnowledge()) {
  const name = `${row.name_ar || ''} ${row.name_en || ''}`;
  const explicitItem = K.items.get(row.moda_key);
  const explicitKey = explicitItem && !explicitItem.virtual ? row.moda_key : null;
  let key = explicitKey || inferKey(name, K);
  if (!explicitKey && !key && K.items.get('tshirt') && /\b(round|crew|square|wide|v|high|boat)\s*neck\b.*\b(short|long)\s*sleeves?\b|\b(short|long)\s*sleeves?\b.*\bneck\b/i.test(name) && !/\b(dress|jacket|coat|shirt\b.*button)/i.test(name)) key = 'tshirt'; // عنوان بيوصف الياقة والكم بس («Square Neck Long Sleeve»)
  // «طقم ولادي / طقم أولادي / طقم بناتي / طقم أطفال»: طقم أطفال كامل (زي «سوت أولادي»)، مش منتج من غير نوع
  if (!explicitKey && !key && K.items.get('two_piece_set') && /(^|\s)طقم\s+(?:ال)?(?:[اأإ]ولادي|[اأإ]ولادى|ولادي|ولادى|بناتي|بناتى|[اأإ]طفال|[اأإ]طفالي|للاطفال|للأطفال|كيدز)(\s|$)/.test(norm(String(name).replace(/[\u064B-\u0652]/g, '')))) key = 'two_piece_set';
  // «كروكس / Crocs» (حذاء مطاط مفتوح): من فئة الشباشب لو مفيش نوع تاني اتعرف
  if (!explicitKey && !key && K.items.get('slippers') && /(^|\s)(كروكس|كروكز|crocs?)(\s|$)/i.test(name)) key = 'slippers';
  if (!explicitKey && key === 'sweater' && K.items.get('hoodie') && /\bhood(ie|y|ed)?\b/i.test(name) && !/\b(women|womens)'?s?\s+hooded\b.*\b(coat|puffer)\b/i.test(name)) key = 'hoodie'; // «Pullover Hoodie» هودي مش سويتر
  if (!explicitKey && /\bskirts?\s*[.\-–]?\s*$/i.test(String(name).trim()) && K.items.get('skirt') && ['jeans', 'trousers', 'shorts', 'chinos'].includes(key)) key = 'skirt'; // «Jean Shorts Skirt»: آخر كلمة هي النوع
  // مطابقة مزدوجة: الاسم + النوع المحفوظ.
  // - نفس العائلة ومختلفين (مثلاً "Sneakers" متصنّف "حذاء رسمي"): الاسم هو اللي يكسب.
  // - عائلتين مختلفتين (اسم بيقول بنطلون والنوع قميص): بنعلّم typeConflict ومنسّق الذكاء الاصطناعي مش بيستخدمه.
  let typeConflict = false;
  if (explicitKey) {
    const byName = inferKey(name, K);
    if (byName && byName !== explicitKey) {
      if (FORCE_RULES.some(([k]) => k === byName)) key = byName; // الاسم حاسم (كفلينج/لانجري/روب/نوم) مهما كان النوع المحفوظ
      else if (K.items.get(byName)?.family === K.items.get(explicitKey)?.family) key = byName;
      else if (nearKeys(byName, explicitKey)) { /* قريبين (تراك/جاكيت): النوع المحفوظ يفضل من غير تعارض */ }
      else if (inferKey(String(name).trim().split(/\s+/)[0] || '', K) === explicitKey) { /* أول كلمة في الاسم بتأكد النوع المحفوظ («جاكيت تراك») */ }
      else typeConflict = true;
    }
  }
  // كلمات الكوتشي في الاسم حاسمة: أي حذاء اسمه كوتشي/sneakers/running يتصنّف كوتشي مهما كان النوع المحفوظ.
  if (key && SHOE_KEYS.has(key) && key !== 'sneakers' && SNEAKER_NAME_RE.test(name)) { key = 'sneakers'; typeConflict = false; }
  if (!key) key = inferKey(`${row.cat_text || ''}`, K);
  // «طقم …» من غير نوع تاني في الاسم: طقم قطعتين للستات / طقم كلاسيك للرجالة (حسب القسم أو كلمة في الاسم)، بدل ما يفضل من غير نوع ومايظهرش
  if (!key && /(^|\s)(طقم|اطقم|set)(\s|$)/i.test(norm(name))) {
    const d = [row.department, row.dept_parent, row.dept_grand].filter(Boolean).join(' ').toLowerCase();
    const w = /(^|_)(women|modest|hijab)(_|$)/.test(d) || /(حريمي|نسائي|ستاتي|بناتي)/.test(norm(name));
    const m = /(^|_)men(_|$)/.test(d) || /(رجالي|شبابي)/.test(norm(name));
    if (w && !m && K.items.has('two_piece_set')) key = 'two_piece_set'; else if (m && !w && K.items.has('classic_set')) key = 'classic_set';
  }
  // تأكيد ثلاثي: الاسم + القسم (+ النوع المحفوظ): لو الاسم بيقول نوع والقسم نوع من عيلة تانية خالص، المنتج مش موثوق → مايترشحش.
  if (key && !typeConflict) {
    const catKey = row.cat_text ? inferKey(String(row.cat_text), K) : null;
    const nameKey = inferKey(name, K);
    const fam = (k) => K.items.get(k)?.family || null;
    // اسم رياضي/تريكو على تصنيف قريب (تيشيرت رياضي تحت «تيشيرتات»، جاكيت تريكو تحت «جواكت») مش تعارض حقيقي
    const near = nearKeys(nameKey, catKey);
    const headK = inferKey(String(name).trim().split(/\s+/)[0] || '', K);
    if (!near && !(headK && headK === key && headK === catKey) && catKey && nameKey && !WEAK_KEYS.has(catKey) && !WEAK_KEYS.has(nameKey) && fam(catKey) && fam(nameKey) && fam(catKey) !== fam(nameKey)) typeConflict = true;
  }
  if (/(^|\s)(رقص|راقصه|راقصة)(\s|$)|belly\s?dance/i.test(norm(name))) typeConflict = true; // أزياء الرقص مش للتنسيق
  // ألعاب الكروت («كوتشينة» / قسم ألعاب وهدايا) مش لبس: مفيش نوع، فمتدخلش في أي تنسيق ولا تتفهم على إنها «كوتشي».
  const notFashion = row.department === 'games_gifts' || /(^|\s)كوتشين[ةه](\s|$)/.test(norm(name))
    // مستلزمات الرضع واللعب مش لبس ولا إكسسوار موضة: «طقم الأكل / رضاعة / حفاضات / كرسي نط / hoverboard»
    || /(^|\s)(طقم\s*(ال)?اك[لا]|اكل\s*(ال)?(بيبي|اطفال)|رضاع[هة]|بيبرون|حفاض|لعب[هة]|كرسي\s*نط|hoverboard)/i.test(norm(name));
  if (notFashion) { key = null; typeConflict = false; }
  if (Number(row.photo_mismatch) === 1) typeConflict = true; // صورة المنتج (CLIP) نوعها مختلف عن اسمه/قسمه
  const desc = `${row.description_ar || ''}`;
  if (key === 'dress_any') {
    const f0 = inferFormality('dress_any', name, desc, K);
    key = hasAny(K, name, ['شغل', 'work', 'office']) ? 'dress_work' : f0 >= 4 ? 'dress_party' : 'dress_casual';
  }
  const owner = Number(row.style_level) >= 1 && Number(row.style_level) <= 5 ? Number(row.style_level) : null;
  const range = K.items.get(key)?.formality || [1, 5];
  const inferredFormality = key ? inferFormality(key, name, desc, K) : null;
  const requestedFormality = owner ?? (isFrenchCuff(key, name, desc) ? Math.max(inferredFormality ?? 0, 5) : inferredFormality);
  const formality = key && requestedFormality != null ? Math.max(range[0], Math.min(range[1], requestedFormality)) : requestedFormality;
  const inStock = stockOf(row);
  const materials = fabricTokens(K, `${name} ${desc}`);
  const isSleeveless = hasAny(K, name, ['بدون اكمام', 'بدون كم', 'sleeveless', 'مكشوف', 'strapless', 'تانك', 'tank', 'كروب', 'crop top', 'camisole', 'كاميسول', 'حمالات', 'حمالة', 'ستراب']);
  return {
    ...row, key, notFashion, typeConflict, frenchCuff: isFrenchCuff(key, name, desc), ...dataChecks(row, K, key), headKey: (() => { const h = inferKey(String(name).trim().split(/\s+/)[0] || '', K); return h && h !== key && nearKeys(h, key) ? h : null; })(), minimalSneaker: isMinimalSneaker(key, name, colorKeysOf(row, K)), formality, gender: inferGender(row, key, K), colorKeys: colorKeysOf(row, K), materials, inStock,
    sleeveless: isSleeveless, price: Number(row.price) || 0, popularity: popularityOf(row),
  };
}

const stockOf = (row) => (row.track_stock === 0 || row.track_stock === false ? true : Number(row.stock ?? 1) > 0);
const popularityOf = (row) => Math.min(2.5, Number(row.sold_count || 0) / 24) + (Number(row.rating || 0) >= 4.3 ? 0.5 : 0);
// كاش بين الطلبات: نفس المنتج مايتحللش تاني. الأرقام اللي بتتغيّر مع كل زيارة أو بيعة (مشاهدات، مبيعات، مخزون، تقييم) مش جزء من المفتاح:
// كانت كل زيارة لمنتج بتلغي تحليله، فالتسخين كل 10 دقايق كان بيحلل جزء كبير من الكتالوج من الأول والموقع واقف. الأرقام بتتحدّث على النتيجة الجاهزة.
const LIVE_FIELDS = ['views', 'sold_count', 'rating', 'rating_count', 'stock', 'updated_at'];
const LIVE = new Set(LIVE_FIELDS); const withoutLive = (k, v) => (LIVE.has(k) ? undefined : v);
const ENRICH_CACHE = new Map(); let ENRICH_K = null;
function enrichOne(r, K) {
  let key = null;
  try { key = JSON.stringify(r, withoutLive); } catch { /* صف غريب: نحلله من غير كاش */ }
  if (key === null) return enrichProduct(r, K);
  let hit = ENRICH_CACHE.get(key);
  if (hit && LIVE_FIELDS.every((f) => hit[f] === r[f])) return hit;
  if (hit) { hit = { ...hit, inStock: stockOf(r), popularity: popularityOf(r) }; for (const f of LIVE_FIELDS) if (f in r) hit[f] = r[f]; } else hit = enrichProduct(r, K);
  ENRICH_CACHE.set(key, hit);
  return hit;
}
function readyCache(K) {
  if (ENRICH_K !== K) { ENRICH_CACHE.clear(); ENRICH_K = K; }
  if (ENRICH_CACHE.size > 20000) ENRICH_CACHE.clear();
}
export function enrichAll(rows, K = loadKnowledge()) {
  readyCache(K);
  return rows.map((r) => enrichOne(r, K));
}
/** التسخين في الخلفية: نفس التحليل على دفعات صغيرة، والزوار بيعدّوا بين كل دفعة والتانية. */
export async function enrichAllSoftly(rows, K = loadKnowledge(), sliceMs = 12) {
  readyCache(K); let from = performance.now();
  for (const r of rows) {
    enrichOne(r, K);
    if (performance.now() - from > sliceMs) { await new Promise((ok) => setTimeout(ok, 4)); from = performance.now(); }
  }
}
