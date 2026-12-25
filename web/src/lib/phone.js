/** Arabic («٠١٠…») and Persian digits → Latin. Many phones type Arabic digits by default, and «رقم غير صحيح» for a correct number loses the shopper. */
export const latinDigits = (v) => String(v ?? '')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** What the shopper typed or pasted → 01XXXXXXXXX when it can be (+20 / 0020 / spaces / dashes / missing first zero). Same rules as server/src/lib/phone.js. */
export function cleanPhone(v) {
  const d = latinDigits(v).replace(/\D/g, '').replace(/^00/, '');
  if (d.length === 12 && d.startsWith('20')) return `0${d.slice(2)}`;
  if (d.length === 13 && d.startsWith('200')) return d.slice(2);
  if (d.length === 10 && /^1[0125]/.test(d)) return `0${d}`;
  return d;
}

/** For onChange: digits become Latin right away; a complete number in another shape is tidied, a half-typed one is left as it is. */
export function typePhone(v) {
  const raw = latinDigits(v).replace(/[^\d+\s-]/g, '');
  const c = cleanPhone(raw);
  return /^01[0125]\d{8}$/.test(c) && !/^1\d{9}$/.test(raw.trim()) ? c : raw;
}
export const isEgMobile = (v) => /^01[0125]\d{8}$/.test(cleanPhone(v));
