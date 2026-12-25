/**
 * Egyptian mobile numbers as shoppers really type them: Arabic digits («٠١٠١٢٣٤٥٦٧٨», the default keypad on many phones), spaces, dashes,
 * +20 / 0020 in front, or without the leading zero. Everything becomes 01XXXXXXXXX before it is checked, compared or saved.
 */
export const latinDigits = (v) => String(v ?? '')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

export function normPhone(v) {
  const d = latinDigits(v).replace(/\D/g, '').replace(/^00/, '');
  if (d.length === 12 && d.startsWith('20')) return `0${d.slice(2)}`;
  if (d.length === 13 && d.startsWith('200')) return d.slice(2); // +20 010…
  if (d.length === 10 && /^1[0125]/.test(d)) return `0${d}`;
  return d;
}
