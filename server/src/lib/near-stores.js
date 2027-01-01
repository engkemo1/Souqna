/** «قريب منك»: the shops around a point, nearest first, and the customers' own photos for «لابسينها». */
import { db, q } from '../db/index.js';
import { bi } from './serialize.js';
import { mediaMap } from './media.js';
import { storeHours } from './hours.js';
import { cardsOf } from './friends-share.js';

const km = (aLat, aLng, bLat, bLng) => { const r = Math.PI / 180; const d = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(d)); };
const cairo = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value])); return { date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()), day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), time: `${p.hour}:${p.minute}` }; };
/** true / false, or null when the shop never said when it opens. */
export function openNow(s, at = cairo()) {
  const h = storeHours(s); if (!h || !(h.days || (h.open && h.close))) return null;
  if (at.date && (h.holidays || []).some((x) => x.from <= at.date && at.date <= x.to)) return false;
  const shifts = (d) => (h.days ? (h.days[d].closed ? [] : h.days[d].shifts) : h.dayOff === d ? [] : [{ open: h.open, close: h.close }]);
  const today = shifts(at.day).some((x) => (x.close > x.open ? at.time >= x.open && at.time < x.close : at.time >= x.open));
  return today || shifts((at.day + 6) % 7).some((x) => x.close <= x.open && at.time < x.close); // still open from yesterday evening
}
// Where a shop's short Google Maps link leads. Kept apart from stores.lat / lng, which decide delivery prices and must stay what the team set.
db.exec('CREATE TABLE IF NOT EXISTS shop_points (store_id INTEGER PRIMARY KEY REFERENCES stores(id) ON DELETE CASCADE, url TEXT NOT NULL, lat REAL, lng REAL)');
/** The numbers written inside a full Google Maps link. */
export const pointInLink = (url) => {
  const m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(url || '') || /[?&](?:q|query|ll)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i.exec(url || '') || /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(url || '');
  const p = m && [Number(m[1]), Number(m[2])];
  return p && p[0] > 21 && p[0] < 32.5 && p[1] > 24 && p[1] < 37.5 ? p : null;
};
const pointOf = (s) => {
  if (s.lat != null && s.lng != null) return [Number(s.lat), Number(s.lng)];
  const inside = pointInLink(s.map_url); if (inside) return inside;
  const kept = s.map_url && q.get('SELECT * FROM shop_points WHERE store_id=? AND url=? AND lat IS NOT NULL', [s.id, s.map_url]);
  return kept ? [kept.lat, kept.lng] : null;
};
const SHORT = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i; const GOOGLE = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|com\.eg))$/i;
let busy = false;
/** Follows each new short link once (Google's own addresses only), a few at a time, without holding anyone up. */
export async function followShortLinks(get = fetch) {
  if (busy) return 0; busy = true; let found = 0;
  try {
    const rows = q.all("SELECT s.id, s.map_url FROM stores s LEFT JOIN shop_points x ON x.store_id=s.id AND x.url=s.map_url WHERE s.status='active' AND s.lat IS NULL AND s.map_url IS NOT NULL AND x.store_id IS NULL LIMIT 200").filter((s) => SHORT.test(s.map_url));
    for (const s of rows.slice(0, 20)) {
      let url = s.map_url; let p = null; let failed = false;
      for (let hop = 0; hop < 4 && !p && url; hop += 1) {
        const u = new URL(url); if (u.protocol !== 'https:' || !GOOGLE.test(u.hostname)) break;
        try { const res = await get(url, { redirect: 'manual', signal: AbortSignal.timeout(6000) }); const to = res.headers.get('location'); res.body?.cancel?.().catch(() => {}); url = to ? new URL(to, url).href : null; p = pointInLink(url ? decodeURIComponent(url) : ''); } catch { failed = true; break; }
      }
      if (failed) continue; // no network now: another time
      if (p) found += 1;
      q.run('INSERT INTO shop_points (store_id, url, lat, lng) VALUES (?,?,?,?) ON CONFLICT(store_id) DO UPDATE SET url=excluded.url, lat=excluded.lat, lng=excluded.lng', [s.id, s.map_url, p?.[0] ?? null, p?.[1] ?? null]);
    }
  } catch (e) { console.error(`[near] ${e.message}`); } finally { busy = false; }
  return found;
}
const LIVE = "s.status='active' AND s.hidden=0 AND (s.lat IS NOT NULL OR s.map_url IS NOT NULL) AND EXISTS (SELECT 1 FROM products p WHERE p.store_id=s.id AND p.status='active')";
export function nearStores(lat, lng) {
  const rows = q.all(`SELECT s.*, (SELECT COUNT(*) FROM products p WHERE p.store_id=s.id AND p.status='active') AS product_count FROM stores s WHERE ${LIVE}`).map((s) => ({ ...s, pt: pointOf(s) })).filter((s) => s.pt); const media = mediaMap(rows.map((s) => s.logo_media_id)); const at = cairo();
  return rows.map((s) => ({ slug: s.slug, name: bi(s, 'name'), address: bi(s, 'address'), logo: media.get(s.logo_media_id) || null, logoInitials: s.logo_initials || '', logoColor: s.logo_color || '#1B1B1B', productCount: s.product_count, km: Math.round(km(lat, lng, s.pt[0], s.pt[1]) * 10) / 10, open: openNow(s, at), mapUrl: s.map_url || `https://www.google.com/maps?q=${s.pt[0]},${s.pt[1]}` })).filter((s) => s.km <= 60).sort((a, b) => a.km - b.km).slice(0, 60);
}
export const locatedStores = () => q.all(`SELECT s.id, s.lat, s.lng, s.map_url FROM stores s WHERE ${LIVE}`).filter(pointOf).length;

/** The same shops as plain links, for the page's own HTML. */
export const locatedLinks = () => q.all(`SELECT s.id, s.slug, s.name_ar, s.lat, s.lng, s.map_url FROM stores s WHERE ${LIVE} AND s.search_indexable=1 ORDER BY s.id`).filter(pointOf).map((s) => [`/s/${encodeURIComponent(s.slug)}`, s.name_ar]);

export function wornWall() {
  const rows = q.all("SELECT r.id, r.name, r.rating, r.media_ids, r.product_id FROM reviews r JOIN products p ON p.id=r.product_id JOIN stores s ON s.id=p.store_id WHERE r.status='published' AND r.rating>=4 AND r.media_ids<>'[]' AND p.status='active' AND s.status='active' AND s.hidden=0 ORDER BY r.id DESC LIMIT 60");
  const first = (r) => { try { return JSON.parse(r.media_ids)[0]; } catch { return null; } };
  const media = mediaMap(rows.map(first)); const cards = new Map(cardsOf([...new Set(rows.map((r) => r.product_id))]).map((c) => [c.id, c]));
  return rows.map((r) => ({ id: r.id, name: String(r.name || '').trim().split(/\s+/)[0], rating: r.rating, photo: media.get(first(r)) || null, product: cards.get(r.product_id) })).filter((x) => x.photo && x.product).slice(0, 24);
}
