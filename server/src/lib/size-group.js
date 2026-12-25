import { dealGroup } from './deals-mix.js';

const KIDS = /طفال|بناتي|بناتى|ولادي|ولادى|رضع|بيبي|مواليد/;
const MEN = /رجالي|رجالى/;
const WOMEN = /حريمي|حريمى|نسائي|نسائى/;

/**
 * Which remembered size fits this product: 'men', 'women', 'men-shoes', 'women-shoes'; null = do not remember
 * (children grow and a parent buys for several; bags, accessories and beauty have no body size). `path` = the section and its parents, as "slug name".
 */
export function sizeGroup(name, path, sizes = []) {
  const n = String(name || '');
  if (!sizes.length || KIDS.test(n) || path.some((x) => /^kids(_|\s|$)|kids|أطفال|اطفال/.test(x)) || sizes.some((s) => /^\d.*[YM]$/i.test(String(s).trim()))) return null;
  const kind = dealGroup(name, path);
  if (kind === 'bags' || kind === 'beauty' || kind === 'small') return null;
  // the name is the shop's own word; the section only decides when the name does not say
  const who = MEN.test(n) ? 'men' : WOMEN.test(n) ? 'women' : path.some((x) => /^women(_|\s|$)|حريمي|نسائي/.test(x)) ? 'women' : path.some((x) => /^men(_|\s|$)|رجالي/.test(x)) ? 'men' : null;
  return who && (kind === 'shoes' ? `${who}-shoes` : who);
}
