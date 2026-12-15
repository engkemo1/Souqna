import { api } from './api.js';
import { ALL_AREA_NAMES } from './egyptAreas.js';
// Does the typed area look like a real place? A shopper can type any area that is not on the price list, but a random word
// («اسطنها») just to get past the field should be caught before the order, while the shopper is still there to fix it.
const norm = (s) => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

const KNOWN = ALL_AREA_NAMES.map(norm);
/** Asks the server (Google Geocoding when keyed, OpenStreetMap otherwise; cached and capped there). null = could not tell. */
async function askServer(city, governorate) {
  try {
    const r = await api('/marketplace/check-area', { method: 'POST', body: { city: String(city).trim(), governorate: governorate || '' } });
    return typeof r?.real === 'boolean' ? r.real : null;
  } catch { return null; }
}
export async function areaLooksReal(city, address, areas = [], governorate = '') {
  const n = norm(city);
  if (n.length < 2 || !/\p{L}/u.test(n)) return false;
  if (areas.some((a) => norm(a.name) === n)) return true;
  if (KNOWN.some((k) => k === n || (k.length > 3 && (n.includes(k) || k.includes(n) && n.length > 3)))) return true;
  const addr = norm(address);
  if (addr.includes(n) || n.split(' ').some((w) => w.length > 2 && addr.includes(w))) return true; // the shopper repeated it in the address
  try {
    const { CURATED_PLACES, normalizeArabic } = await import('./egyptPlaces.js');
    if (CURATED_PLACES.some((p) => [p.name, p.shortName, p.city, ...(p.aliases || [])].some((x) => {
      const v = norm(normalizeArabic(x)); return v && (v.includes(n) || (v.length > 3 && n.includes(v)));
    }))) return true;
  } catch { /* fall through to the map service */ }
  const online = await askServer(city, governorate);
  return online === null ? true : online; // never block an order because the check itself could not run
}
