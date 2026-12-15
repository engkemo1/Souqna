/**
 * «Delivery within a day» is a promise for BANHA: a shop that is in (or close to) Banha delivering to a Banha neighbourhood.
 * Anywhere else the honest promise is a range («1 to 3 days»).
 *  - customer inside Banha = the area is one of the city neighbourhoods of the delivery price sheet (shipping up to CITY_MAX_FEE);
 *    a bare «بنها» / «Banha» counts, an empty city is "unknown" and gets the shop's own promise.
 *  - shop near Banha = its map location is within NEAR_KM of the city centre; a shop with no location follows its own delivery days (1 = Banha).
 */
import { PAPER_RATES } from './banhaRates.js';

export const CITY_MAX_FEE = 35;
export const NEAR_KM = 20;
export const OUTSIDE_MAX_DAYS = 3;
export const BANHA_CENTER = { lat: 30.4659, lng: 31.1848 };

const norm = (v) => String(v || '').trim().toLocaleLowerCase('ar-EG')
  .replace(/[ً-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[,\-،_.()]/g, ' ').replace(/\s+/g, ' ').trim();

const AREAS = PAPER_RATES.map(([name, fee]) => ({ name: norm(name), fee })).filter((a) => a.name.length >= 2).sort((a, b) => b.name.length - a.name.length);

/** true = the delivery area is inside Banha city, false = outside, null = nothing typed yet */
export function customerInsideBanha(city) {
  const c = norm(city);
  if (!c) return null;
  if (/^(مدينه )?(بنها|banha|benha)( مدينه)?$/.test(c)) return true;
  const padded = ` ${c} `;
  const hit = AREAS.find((a) => padded.includes(` ${a.name} `));
  if (hit) return hit.fee <= CITY_MAX_FEE;
  return /(^| )(بنها|banha|benha)( |$)/.test(c); // «حي ... بنها»: not on the sheet but named as Banha
}

const rad = (d) => (d * Math.PI) / 180;
export function distanceFromBanhaKm(lat, lng) {
  const a = Number(lat); const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b) || (a === 0 && b === 0)) return null;
  const dLat = rad(a - BANHA_CENTER.lat); const dLng = rad(b - BANHA_CENTER.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(BANHA_CENTER.lat)) * Math.cos(rad(a)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(x));
}
/** a shop with no map location follows the delivery time it set itself: «within a day» = it delivers in Banha, anything slower = not near */
export function storeNearBanha(lat, lng, storeDays) {
  const km = distanceFromBanhaKm(lat, lng);
  return km == null ? Math.max(1, Number(storeDays) || 1) <= 1 : km <= NEAR_KM;
}

/** {min, max, inside}: inside Banha = the shop's own promise; otherwise from that promise up to OUTSIDE_MAX_DAYS. */
export function deliveryPromise(storeDays, storesNear, city) {
  const min = Math.max(1, Number(storeDays) || 1);
  const cityIn = customerInsideBanha(city); // null (unknown) behaves like inside
  const inside = storesNear !== false && cityIn !== false;
  return { min, max: inside ? min : Math.max(min, OUTSIDE_MAX_DAYS), inside };
}
