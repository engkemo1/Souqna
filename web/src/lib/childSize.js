// Display helper: a generic word ("أطفال", "kids") is never shown as if it were a size.
// When the size label is generic we use the explicit age the shop wrote in the description (e.g. "مقاس ٦ سنه" -> "6 سنين").
const toAscii = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const GENERIC = /^(?:اطفال|أطفال|طفل|اطفالي|kids?|child(?:ren)?|صغار)$/i;
const RANGE = /(\d{1,2})\s*(?:-|–|—|الي|الى|إلى|ل|to)\s*(\d{1,2})\s*(?:سنه|سنة|سنين|سنوات|years?|yrs?|y)(?![a-z])/i;
const SINGLE = /(?:^|[^\d])(\d{1,2})\s*(?:سنه|سنة|سنين|سنوات|years?|yrs?|y)(?![a-z])|(?:سن|عمر)\s*(\d{1,2})(?!\d)/i;

export const isGenericSizeLabel = (s) => GENERIC.test(String(s || '').trim());
export function ageFromText(text, ar = true) {
  const t = toAscii(text);
  const r = t.match(RANGE); if (r && +r[1] <= +r[2] && +r[2] <= 16) return ar ? `${r[1]}–${r[2]} سنين` : `${r[1]}–${r[2]} years`;
  const m = t.match(SINGLE); const n = m && (m[1] || m[2]); if (n && +n <= 16) return ar ? `${n} سنين` : `${n} years`;
  return '';
}
/** Kids' age sizes are stored in one compact spelling ("3Y", "2-5Y", "6-12M"); shoppers must see words: "3 سنين", "2–5 سنين", "6–12 شهور". Anything else (S, M, 42…) passes through untouched. */
const AGE = /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s*([YM])$/i;
export function ageLabel(size, lang = 'ar') {
  if (lang === 'ar' && /^(free|one) ?size$/i.test(String(size || '').trim())) return 'فري سايز';
  const m = AGE.exec(toAscii(size).trim());
  if (!m) return /^(?=.*[sml])[\dxsml\s/–-]+$/i.test(String(size || '').trim()) ? String(size).trim().toUpperCase() : size; // «M-l», «Xl-xxl» as shops type them → M-L, XL-XXL
  const a = +m[1]; const b = m[2] ? +m[2] : null; const year = m[3].toUpperCase() === 'Y'; const n = b ?? a;
  const num = b ? `${a}–${b}` : String(a);
  if (lang !== 'ar') return `${num} ${year ? (n === 1 && !b ? 'yr' : 'yrs') : 'mo'}`;
  if (!b && a === 1) return year ? 'سنة' : 'شهر';
  if (!b && a === 2) return year ? 'سنتين' : 'شهرين';
  return `${num} ${year ? (n <= 10 ? 'سنين' : 'سنة') : (n <= 10 ? 'شهور' : 'شهر')}`;
}

/** Old free-text descriptions may still contain the compact spelling ("مقاس 3Y", "2-5Y"); show them as words too. Display only, nothing is saved. */
const AGE_IN_TEXT = /(?<![\w\u0600-\u06FF.])(\d{1,2}(?:\s?[-–]\s?\d{1,2})?)\s?([YM])(?![\w])/g;
export function ageText(text, lang = 'ar') {
  if (!text || typeof text !== 'string') return text;
  return text.replace(AGE_IN_TEXT, (all, n, u) => { const hi = Math.max(...n.match(/\d+/g).map(Number)); if (hi > (u === 'Y' ? 18 : 24)) return all; const out = ageLabel(`${n}${u}`, lang); return out === `${n}${u}` ? all : out; });
}

/** The label to show for a size button / message. Generic words are replaced by the explicit age when the product states one, else by a neutral "size not specified". */
export function displaySize(product, size, lang = 'ar') {
  if (/^(?:[2-5]?x{0,2}[sl]|m|[2-5]xl|xxs)$/i.test(String(size || '').trim())) size = String(size).trim().toUpperCase(); // Xl / Xxl typed by the shop → XL / XXL
  if (!isGenericSizeLabel(size)) return ageLabel(size, lang);
  const ar = lang === 'ar';
  const desc = [product?.description?.ar, product?.description?.en, typeof product?.description === 'string' ? product.description : ''].filter(Boolean).join(' . ');
  return ageFromText(desc, ar) || (ar ? 'مقاس غير محدد' : 'Size not specified');
}

/** The size text for a basket / checkout line: the label saved at add-to-cart time, else the raw size unless it is the generic word. */
export function cartSizeText(line, lang = 'ar') {
  if (line?.sizeLabel) return line.sizeLabel;
  if (isGenericSizeLabel(line?.size)) return lang === 'ar' ? 'مقاس غير محدد' : 'Size not specified';
  return ageLabel(line?.size || '', lang);
}

/** «مقاس L» — a bare «1» or «L» next to the colour did not say what it is. */
export function sizeWithWord(line, lang = 'ar') {
  if (!line?.size && !line?.sizeLabel) return '';
  const s = cartSizeText(line, lang);
  return /^(مقاس|فري|size|free|one)/i.test(s) ? s : `${lang === 'ar' ? 'مقاس' : 'Size'} ${s}`;
}
