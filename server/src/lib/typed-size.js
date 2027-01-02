/**
 * A size typed in the search box («كوتشي مقاس 42», «هودي XL», «بنطلون 36», «طقم أطفال 6 سنين»). Product names hardly ever carry the size, so as a word it
 * matched almost nothing, or everything that shares one of the other words. Here it is taken out of the words and used as the size filter instead.
 * typedSize('كوتشي مقاس ٤٢') → { sizes: ['42'], rest: 'كوتشي' }; null = no size in the text (or nothing but a size).
 */
const DIGITS = '٠١٢٣٤٥٦٧٨٩';
const latin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => String(DIGITS.indexOf(d))).replace(/\s+/g, ' ').trim();
const B = '(?<![\\p{L}\\p{N}])'; const E = '(?![\\p{L}\\p{N}])';
const WORD = `${B}(?:ال)?(?:مقاس|مقاسات|نمرة|نمره|size)${E}\\s*:?\\s*`;
const LETTER = '(?:x{1,3}[sl]|[2-6]\\s?x{1,2}l|[sml])';
const SPOKEN = [[/(?:تلات|ثلاث|3)\s?[إا]كس(?:\s?لارج)?/, 'XXXL'], [/(?:دبل|2)\s?[إا]كس(?:\s?لارج)?/, 'XXL'], [/[إا]كس\s?لارج/, 'XL'], [/[إا]كس\s?سمول/, 'XS'], [/لارج/, 'L'], [/ميديم|ميديام/, 'M'], [/سمول/, 'S']];
const SAME = { XXL: ['XXL', '2XL'], '2XL': ['2XL', 'XXL'], XXXL: ['XXXL', '3XL'], '3XL': ['3XL', 'XXXL'] };
const letters = (v) => { const k = v.replace(/\s/g, '').toUpperCase().replace(/^([2-6])XX?L$/, '$1XL'); return SAME[k] || [k]; };
// a number that is a price, a discount, a model, or a count is not a size
const NOT_SIZE_AFTER = '(?!\\s*(?:جنيه|جنية|ج(?![\\p{L}])|le|egp|%|قطع|قطعه|قطعة|سم|مل|ml|لون))';
const NOT_SIZE_BEFORE = '(?<!(?:تحت|اقل من|أقل من|اكتر من|أكتر من|فوق|بسعر|سعر|كود|رقم|موديل|خصم|لحد)\\s)';

export function typedSize(term) {
  const text = latin(term).slice(0, 80);
  if (!text) return null;
  const take = (re, toSizes) => {
    const m = text.match(re); if (!m) return null;
    const rest = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
    return /\p{L}{2,}/u.test(rest) && !new RegExp(`^${WORD}$`, 'iu').test(rest) ? { sizes: toSizes(m), rest } : null;
  };
  const ages = take(new RegExp(`${B}(?:من\\s+)?(\\d{1,2})\\s*(?:-|ل|الى|إلى|لـ)\\s*(\\d{1,2})\\s?(?:سنين|سنوات|سنه|سنة)${E}`, 'iu'), (m) => [`${Math.min(m[1], m[2])}-${Math.max(m[1], m[2])} سنين`]);
  if (ages) return ages;
  const age = take(new RegExp(`(?:${WORD})?${B}(?:(?:سن|عمر)\\s)?(\\d{1,2})\\s?(سنين|سنوات|سنه|سنة|شهور|شهر|اشهر|أشهر)${E}`, 'iu'), (m) => [`${m[1]} ${/ش/.test(m[2]) ? 'شهور' : 'سنين'}`]);
  if (age) return age;
  const named = take(new RegExp(`${WORD}(\\d{2}(?:\\.5)?|${LETTER})${E}`, 'iu'), (m) => (/^\d+(\.5)?$/.test(m[1]) ? [m[1]] : letters(m[1])));
  if (named) return named;
  for (const [re, size] of SPOKEN) { const r = take(new RegExp(`(?:${WORD})?${B}(?:${re.source})${E}`, 'iu'), () => letters(size)); if (r) return r; }
  const bareLetter = take(new RegExp(`${B}(x{1,3}[sl]|[2-6]\\s?x{1,2}l)${E}`, 'iu'), (m) => letters(m[1])) || take(/(?<=[\u0600-\u06FF]\s)([sml])$/iu, (m) => letters(m[1]));
  if (bareLetter) return bareLetter;
  const n = take(new RegExp(`${NOT_SIZE_BEFORE}${B}(\\d{2})${E}${NOT_SIZE_AFTER}`, 'iu'), (m) => [m[1]]);
  return n && Number(n.sizes[0]) >= 24 && Number(n.sizes[0]) <= 60 && !/\d/.test(n.rest) ? n : null;
}

const CUR = '(?:\\s*(?:جنيه|جنية|ج\\.م|ج(?![\\p{L}])|le|egp))';
const AMOUNT = `(\\d{2,6})(?!\\d|\\s*(?:%|سنين|سنه|سنة|سنوات|شهور|شهر|سم|مل|ml|قطع))${CUR}?`;
const ALL = 1e7;
/**
 * A price typed in the search box: «فستان تحت 500», «كوتشي اقل من 400», «شنطة من 200 ل 400», «فستان ب 300» (around it), «جاكيت فوق 1000».
 * → { min, max, rest }; null = no price in the text (or nothing but a price). «مقاس من 38 ل 42» and «من 4 ل 6 سنين» are not prices.
 */
export function typedPrice(term) {
  const text = latin(term).slice(0, 80);
  if (!text) return null;
  const take = (re, bounds) => {
    const m = text.match(re); if (!m) return null;
    const { min, max } = bounds(m); if (!(max >= 20) || min > max) return null;
    const rest = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
    return /\p{L}{2,}/u.test(rest) ? { min, max, rest } : null;
  };
  if (new RegExp(`${WORD}من`, 'iu').test(text)) return null;
  const range = take(new RegExp(`${B}(?:بين|من)\\s+(\\d{2,6})${CUR}?\\s*(?:ل|الى|إلى|لحد|و|-)\\s*${AMOUNT}${E}`, 'iu'), (m) => ({ min: Number(m[1]), max: Number(m[2]) }));
  if (range) return range.max >= 100 ? range : null;
  return take(new RegExp(`${B}(?:سعر\\p{L}*\\s+)?(?:تحت|[أا]قل من|[أا]رخص من|مش [أا]كتر من|لحد|under|below)\\s+(?:ال)?${AMOUNT}${E}`, 'iu'), (m) => ({ min: 0, max: Number(m[1]) }))
    || take(new RegExp(`${B}(?:فوق|[أا]كتر من|[أا]كثر من|[أا]غلى من|over|above)\\s+(?:ال)?${AMOUNT}${E}`, 'iu'), (m) => ({ min: Number(m[1]), max: ALL }))
    || take(new RegExp(`${B}(?:بسعر|بحوالي|حوالي|في حدود|ب)\\s?${AMOUNT}${E}`, 'iu'), (m) => (Number(m[1]) < 50 ? { min: 1, max: 0 } : { min: Math.floor(m[1] * 0.7), max: Math.ceil(m[1] * 1.1) }));
}

/** What was understood, in one line for the page and the app: «بنعرض: مقاس 42 · لحد 500 ج.م», and plainly when nobody has that size or price. */
export function typedNote(typed, sizeApplied, money) {
  const size = typed?.sizes[0]; const ar = []; const en = []; const noAr = []; const noEn = [];
  const sizeAr = size && (/سن|شه/.test(size) ? `سن ${size}` : `مقاس ${size}`);
  if (size) { if (sizeApplied) { ar.push(sizeAr); en.push(`size ${size}`); } else { noAr.push(`${sizeAr} مش متوفر دلوقتي، دي باقي المقاسات.`); noEn.push(`Size ${size} is not available now, these are the other sizes.`); } }
  if (money) {
    const a = money.min ? (money.max >= ALL ? `من ${money.min} ج.م` : `من ${money.min} لـ ${money.max} ج.م`) : `لحد ${money.max} ج.م`;
    const e = money.min ? (money.max >= ALL ? `from EGP ${money.min}` : `EGP ${money.min}–${money.max}`) : `up to EGP ${money.max}`;
    if (money.applied) { ar.push(a); en.push(e); } else { noAr.push('مفيش حاجة بالسعر ده دلوقتي، دي أقرب المنتجات.'); noEn.push('Nothing at that price now, these are the closest products.'); }
  }
  if (!ar.length && !noAr.length) return undefined;
  return { ar: [ar.length ? `بنعرض: ${ar.join(' · ')}` : '', ...noAr].filter(Boolean).join(' — '), en: [en.length ? `Showing: ${en.join(' · ')}` : '', ...noEn].filter(Boolean).join(' — ') };
}
