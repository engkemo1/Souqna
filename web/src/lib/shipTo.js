/**
 * Where the shopper wants the order delivered, chosen on the product page / in the basket so the delivery price is known BEFORE the checkout.
 * (27 of 49 shoppers left the checkout without touching a field: the price of delivery was the first thing they looked for and could not find.)
 * Kept on this device only and carried into the checkout form. The names around Banha are saved without a governorate («وسط البلد», «المنشية»):
 * they only count for the governorates the price sheet covers, and Banha's own neighbourhoods (`banha`) for Qalyubia only, the same rule as the server.
 */
export const SHEET_GOVS = ['Qalyubia', 'Monufia'];
export const areasFor = (areas = [], gov) => areas.filter((a) => a.governorate === gov || (a.governorate === '*' && SHEET_GOVS.includes(gov) && !(gov === 'Monufia' && a.banha)));

/** May this typed name move the governorate to Qalyubia? Only the villages and towns of the price list: a neighbourhood inside Banha («كورنيش النيل», «المحطة», «السوق»)
 *  has a name that every city has, so a shopper who chose Cairo stays in Cairo. */
export const isBanhaVillage = (areas = [], name = '') => areas.some((a) => !a.banha && String(a.name || a.city || '').trim() === name.trim());

const KEY = 'twist.shipTo';
const text = (v) => (typeof v === 'string' ? v.trim() : '');
export function readShipTo() {
  for (const k of [KEY, 'souqna.customer']) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      if (v && typeof v === 'object' && text(v.governorate) && (k === KEY || text(v.city))) return { governorate: text(v.governorate), city: text(v.city), ...(typeof v.banha === 'boolean' ? { banha: v.banha } : {}) };
    } catch { /* storage unavailable */ }
  }
  return null;
}
/** The place chosen last in the basket / on a product page, when it is not the one of the last order: the checkout has to open on it (same price as the basket),
 *  without the street of the old address. null = nothing newer was chosen. */
export function newerShipTo(saved) {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* storage unavailable */ }
  if (!v || typeof v !== 'object' || !text(v.governorate)) return null;
  const place = { governorate: text(v.governorate), city: text(v.city) };
  if (place.governorate === text(saved?.governorate) && (!place.city || place.city === text(saved?.city))) return null;
  return place;
}
export function saveShipTo(place) { try { localStorage.setItem(KEY, JSON.stringify({ governorate: place.governorate, city: place.city || '', ...(typeof place.banha === 'boolean' ? { banha: place.banha } : {}) })); } catch { /* storage unavailable */ } }

/** The price for a place: a number, or null when the team has to confirm it. `undefined` = not enough is known yet. */
export function feeFor({ areas = [], governorates = {} } = {}, gov, city = '') {
  if (!gov) return undefined;
  const row = areasFor(areas, gov).find((a) => (a.city || a.name) === city.trim());
  if (row) return row.fee;
  if (gov === 'Qalyubia' && !city.trim()) return undefined; // prices differ from one area to the next
  return governorates[gov] || null;
}
