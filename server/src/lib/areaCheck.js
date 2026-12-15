/**
 * «Is this a real place in Egypt?» for the area a shopper typed at checkout (the area is free text when it is not on the price list).
 * Google Geocoding when GOOGLE_MAPS_API_KEY is set (best coverage of Egyptian districts), OpenStreetMap otherwise or when Google cannot answer.
 * Answers are cached (a place name does not change) and the paid calls are capped per day, so the cost stays small and fixed.
 * Returns true / false, or null when nobody could tell (offline, over the cap): the checkout never blocks an order on null.
 */
const TTL_MS = 30 * 24 * 3600e3;
const MAX_CACHE = 5000;
const cache = new Map(); // key -> { v, at }
let day = ''; let used = 0;

const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const GOOGLE_TYPES = new Set(['locality', 'sublocality', 'sublocality_level_1', 'sublocality_level_2', 'neighborhood', 'administrative_area_level_1', 'administrative_area_level_2', 'administrative_area_level_3', 'administrative_area_level_4', 'colloquial_area', 'postal_town', 'route', 'natural_feature']);
const OSM_TYPES = new Set(['city', 'town', 'village', 'suburb', 'neighbourhood', 'quarter', 'state', 'county', 'city_district', 'hamlet', 'municipality', 'district', 'region', 'borough', 'province', 'locality']);

const withTimeout = async (url, init = {}, ms = 4000) => {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctl.signal }); } finally { clearTimeout(timer); }
};

async function viaGoogle(city, gov, key) {
  const address = encodeURIComponent(`${city}${gov ? `, ${gov}` : ''}, مصر`);
  const res = await withTimeout(`https://maps.googleapis.com/maps/api/geocode/json?address=${address}&components=country:EG&language=ar&key=${encodeURIComponent(key)}`);
  if (!res.ok) return null;
  const body = await res.json();
  if (body.status === 'ZERO_RESULTS') return false;
  if (body.status !== 'OK') return null; // quota / key / billing problems: let OpenStreetMap answer
  return (body.results || []).some((r) => (r.types || []).some((t) => GOOGLE_TYPES.has(t)));
}

async function viaOpenStreetMap(city, gov) {
  const q = encodeURIComponent(`${city}${gov ? ` ${gov}` : ''}`);
  const res = await withTimeout(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=eg&accept-language=ar&q=${q}`, { headers: { Accept: 'application/json', 'User-Agent': 'twistegy-checkout/1.0 (support@twistegy.com)' } });
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows)) return null;
  return rows.some((r) => r.category === 'place' || r.category === 'boundary' || OSM_TYPES.has(r.addresstype) || OSM_TYPES.has(r.type));
}

export async function areaIsReal(city, governorate = '', { key = process.env.GOOGLE_MAPS_API_KEY, dailyMax = Number(process.env.AREA_CHECK_DAILY_MAX) || 300 } = {}) {
  const k = `${norm(city)}|${norm(governorate)}`;
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.v;
  const today = new Date().toISOString().slice(0, 10);
  if (day !== today) { day = today; used = 0; }
  let v = null;
  if (used < dailyMax) {
    used += 1;
    try { if (key) v = await viaGoogle(city, governorate, key); } catch { v = null; }
    if (v === null) { try { v = await viaOpenStreetMap(city, governorate); } catch { v = null; } }
  }
  if (v !== null) { if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value); cache.set(k, { v, at: Date.now() }); }
  return v;
}
export const _areaCheckReset = () => { cache.clear(); day = ''; used = 0; };
