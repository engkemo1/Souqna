/**
 * Where the shopper wants the order delivered, chosen on the product page / in the basket so the delivery price is known BEFORE the checkout.
 * (27 of 49 shoppers left the checkout without touching a field: the price of delivery was the first thing they looked for and could not find.)
 * Kept on this device only and carried into the checkout form. The names around Banha are saved without a governorate («وسط البلد», «المنشية»):
 * they only count for the governorates the price sheet covers, and Banha's own neighbourhoods (`banha`) for Qalyubia only, the same rule as the server.
 */
export const SHEET_GOVS = ['Qalyubia', 'Monufia'];
export const areasFor = (areas = [], gov) => areas.filter((a) => a.governorate === gov || (a.governorate === '*' && SHEET_GOVS.includes(gov) && !(gov === 'Monufia' && a.banha)));

const KEY = 'twist.shipTo';
const text = (v) => (typeof v === 'string' ? v.trim() : '');
export function readShipTo() {
  for (const k of [KEY, 'souqna.customer']) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      if (v && typeof v === 'object' && text(v.governorate) && (k === KEY || text(v.city))) return { governorate: text(v.governorate), city: text(v.city) };
    } catch { /* storage unavailable */ }
  }
  return null;
}
export function saveShipTo(place) { try { localStorage.setItem(KEY, JSON.stringify({ governorate: place.governorate, city: place.city || '' })); } catch { /* storage unavailable */ } }

/** The price for a place: a number, or null when the team has to confirm it. `undefined` = not enough is known yet. */
export function feeFor({ areas = [], governorates = {} } = {}, gov, city = '') {
  if (!gov) return undefined;
  const row = areasFor(areas, gov).find((a) => (a.city || a.name) === city.trim());
  if (row) return row.fee;
  if (gov === 'Qalyubia' && !city.trim()) return undefined; // prices differ from one area to the next
  return governorates[gov] || null;
}
