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
