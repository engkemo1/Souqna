/**
 * «مقاسي»: the size the shopper last put in the basket, kept on this device per group (the server's `sizeGroup`: men, women, men-shoes, women-shoes).
 * Letters and numbers are kept apart: XL for tops does not replace 34 for trousers. The app has the same rules (util/my_size.dart).
 */
const KEY = 'twist.mysize';
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };

/** One spelling per size: «xxl», «2XL» and «XX L» are the same. */
export const sizeKey = (size) => String(size || '').toUpperCase().replace(/\s/g, '').replace(/^(X{2,})L$/, (_, x) => `${x.length}XL`);
const slot = (group, key) => (/^\d+(\.5)?$/.test(key) ? `${group}:number` : /^(XXS|XS|S|M|L|XL|\dXL)$/.test(key) ? `${group}:letter` : null);

/** The product's own spelling of the remembered size, or null. */
export function rememberedSize(product) {
  if (!product?.sizeGroup || (product.sizes || []).length < 2) return null;
  const saved = load();
  return product.sizes.find((s) => { const k = sizeKey(s); const at = slot(product.sizeGroup, k); return at && saved[at] === k; }) || null;
}

export function rememberSize(product, size) {
  if (!product?.sizeGroup || !size || (product.sizes || []).length < 2) return;
  const k = sizeKey(size); const at = slot(product.sizeGroup, k);
  if (!at) return;
  try { localStorage.setItem(KEY, JSON.stringify({ ...load(), [at]: k })); } catch { /* private mode */ }
}
