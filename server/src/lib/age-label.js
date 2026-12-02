// Kids' age sizes are stored in one compact spelling ("3Y", "2-5Y", "6-12M"). Anything a shopper or a shop owner READS must be words:
// "3 سنين", "2–5 سنين", "6–12 شهور". Every other size (S, M, 42, "Free size") passes through untouched.
const toAscii = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const AGE = /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s*([YM])$/i;

export function ageLabel(size, lang = 'ar') {
  const m = AGE.exec(toAscii(size).trim()); if (!m) return size;
  const a = +m[1]; const b = m[2] ? +m[2] : null; const year = m[3].toUpperCase() === 'Y'; const n = b ?? a;
  const num = b ? `${a}–${b}` : String(a);
  if (lang !== 'ar') return `${num} ${year ? (n === 1 && !b ? 'yr' : 'yrs') : 'mo'}`;
  if (!b && a === 1) return year ? 'سنة' : 'شهر';
  if (!b && a === 2) return year ? 'سنتين' : 'شهرين';
  return `${num} ${year ? (n <= 10 ? 'سنين' : 'سنة') : (n <= 10 ? 'شهور' : 'شهر')}`;
}
export const ageLabels = (list, lang = 'ar') => (Array.isArray(list) ? list : []).map((z) => ageLabel(z, lang));
