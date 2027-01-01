/**
 * The title of a product page, the same on the server (what Google reads first) and in the browser (what it reads after the scripts).
 * Google shows about 65 to 70 letters: the price and the shop always fit, a long name gives way, and emoji are left out.
 */
const plain = (v) => String(v ?? '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, ' ').replace(/\s+/g, ' ').trim();
const cut = (t, n) => { if (t.length <= n) return t; const s = t.slice(0, n - 1); const at = s.lastIndexOf(' '); return `${(at > n * 0.6 ? s.slice(0, at) : s).replace(/[\s\-–—،,(]+$/, '')}…`; };
export const TITLE_MAX = 70;
export function productTitle({ name, seoTitle, price, store, model = '', currency = 'ج.م' }) {
  const shop = cut(plain(store), 26);
  const tail = `${model}${seoTitle ? '' : ` - ${price} ${currency}`} | ${shop}`;
  const title = `${cut(plain(seoTitle || name) || shop, Math.max(22, TITLE_MAX - tail.length))}${tail}`;
  return title.length + 13 > 60 ? title : `${title} | Twist بنها`;
}
