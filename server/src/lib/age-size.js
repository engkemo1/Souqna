// Kids' products often carry their size only in the TEXT («مقاس 0/3 شهور») while the variants have no size, so the size filter never finds them.
// This reads the name/description and returns ONE canonical size label — only when the text names exactly one age range (anything ambiguous returns null).
import { parseChildSizes } from './moda/childfit.js';

export function ageSizeFromText(text) {
  const found = parseChildSizes(String(text || ''), { source: 'description', confidence: 'low' });
  const uniq = new Map(found.map((r) => [`${r.minAgeMonths}-${r.maxAgeMonths}`, r]));
  if (uniq.size === 0 && /(?:^|[\s(\-])(?:نيو ?بورن|نيوبورن|new ?born|مواليد|حديث(?:ي)? الولاد[هة])(?:$|[\s)\-])/i.test(String(text || ''))) return '0-3 شهور'; // «نيو بورن» alone = newborn size
  if (uniq.size !== 1) return null;
  const { minAgeMonths: lo, maxAgeMonths: hi } = [...uniq.values()][0];
  if (hi - lo > 12 && hi < 36) return null; // not a size bucket («6 شهور الى 2 سنه») — leave it
  if (hi < 36 && lo % 12 === 0 && hi - lo === 11) { const y = lo / 12; return y === 1 ? 'سنة' : y === 2 ? 'سنتين' : `${y} سنين`; } // exactly one year
  if (hi < 36) return lo === hi ? `${lo} شهور` : `${lo}-${hi} شهور`; // under 3 years it is quoted in months
  if (lo % 12 === 0 && (hi + 1) % 12 === 0) { const a = lo / 12, b = (hi + 1) / 12 - 1; return a === b ? (a === 1 ? 'سنة' : a === 2 ? 'سنتين' : `${a} سنين`) : `${a}-${b} سنين`; }
  return null;
}

// A GUESS from words that imply an age when no number is written («رضيع», «بيبي», «مدرسي», «تين»…). Used only for kids' products with no explicit age,
// only by the filter and by Twyla (low confidence), and only by the age script when APPLY_GUESS=1. Explicit ages always win (see ageSizeFromText).
const W = (s) => new RegExp(`(?:^|[\\s(\\-.،,/])(?:${s})(?:$|[\\s)\\-.،,/])`, 'i');
const AGE_WORDS = [
  { re: W('نيو ?بورن|new ?born|مواليد|مولود جديد|حديث(?:ي)? الولاد[هة]|حديث(?:ي)? ولاد[هة]'), min: 0, max: 3, why: 'newborn' },
  { re: W('رضيع|رضع|infant'), min: 0, max: 12, why: 'infant' },
  { re: W('بيبي|بيبى|بيبه|baby|بيبيه'), min: 0, max: 23, why: 'baby' },
  { re: W('تودلر|toddler|دبدوب صغير'), min: 12, max: 35, why: 'toddler' },
  { re: W('حضان[هة]|نيرسري|nursery'), min: 24, max: 47, why: 'nursery' },
  { re: W('روض[هة]|kindergarten'), min: 48, max: 71, why: 'kindergarten' },
  { re: W('مدرس(?:ي|يه|ية|ى|ه|ة)|ابتدائ[يى]|school'), min: 72, max: 143, why: 'school' },
  { re: W('تين|teen|teens|مراهق|مراهقين|مراهقات|اعدادي|إعدادي'), min: 144, max: 191, why: 'teen' },
];
const NOT_CLOTHING = /(?:baby[\s-]?g\b|\bg[\s-]?baby|g[\s-]?shock|watch|ساع[هة]|carrier|walker|stroller|حامل|مشاي[هة]|مرجيح|بطاني|بونسر|هزاز|شيل[هة]|blanket|bouncer|swing|عرب(?:ه|ة|ي[هة])|كرسي|لعب[هة]|لعب|toy|rattle|خشخيش|pacifier|رضاع[هة]|bottle|زجاج[هة]|شنط[هة]|\bbags?\b)/i;
const monthsLabel = (lo, hi) => {
  if (hi < 24) return lo === hi ? `${lo} شهور` : `${lo}-${hi} شهور`;
  const a = Math.floor(lo / 12); const b = Math.floor((hi + 1) / 12) - 1;
  return a === b ? (a === 1 ? 'سنة' : a === 2 ? 'سنتين' : `${a} سنين`) : `${a}-${b} سنين`;
};
/** -> { label, min, max, why } | null. Only when the text names NO explicit age. */
export function ageGuessFromText(text) {
  if (NOT_CLOTHING.test(String(text || ''))) return null; // a watch («G baby» / Baby-G), a carrier, a walker, a stroller, a toy: «baby» in the name says nothing about a size
  // «بيبي بينك» / «baby blue» / «بيبي دول» are a colour or a garment, not an age
  const t = String(text || '').replace(/(?:baby|بيبي|بيبى)\s*(?:pink|blue|بينك|بلو|ازرق|أزرق|وردي|روز|دول|doll)/gi, ' ');
  if (parseChildSizes(t, { source: 'description', confidence: 'low' }).length) return null; // an explicit age (even an ambiguous one) always wins; guesses are only for texts with no number
  for (const w of AGE_WORDS) if (w.re.test(t)) return { label: monthsLabel(w.min, w.max), min: w.min, max: w.max, why: w.why };
  return null;
}
