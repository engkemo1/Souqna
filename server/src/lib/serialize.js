import { mergeColors } from './product-colors.js';
import { decodeDepartments } from '@souqna/shared';
import { buildTheme } from '@souqna/shared';
import { SEASONS, BADGE_TONES } from '@souqna/shared/layout';
import { q, json } from '../db/index.js';
import { mediaMap, getMedia, serializeMedia } from './media.js';
import { sameDayActive, cairoNow } from './sameDay.js';
import { storeHours } from './hours.js';
import { cardPricing } from './sale-campaigns.js';
import { buyersFit } from './fit-votes.js';
import { storeNearBanha } from './banhaZone.js';

const LETTERS = ['XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL', '7XL', '8XL'];
const SAME = { '2XL': 'XXL', XXXL: '3XL', XXXXL: '4XL', XXXXXL: '5XL' };
/** Smallest first, whatever order the shop typed them in: letters, then plain numbers. A list with anything else in it (ages, ranges, «فري سايز») stays as the shop wrote it. */
export function orderSizes(list) {
  const rank = (v) => { const s = String(v).trim().toUpperCase(); const i = LETTERS.indexOf(SAME[s] || s); return i >= 0 ? i : /^\d{1,3}(\.\d)?$/.test(s) ? 100 + Number(s) : null; };
  if (!Array.isArray(list) || list.some((v) => rank(v) == null)) return list;
  return [...list].sort((a, b) => rank(a) - rank(b));
}

export const bi = (row, field) => ({ ar: row[`${field}_ar`] ?? '', en: row[`${field}_en`] ?? '' });

/** Store rating comes only from genuinely published reviews. The stored stores.rating / rating_count columns can hold seed or stale values, so they are never shown. */
export function realStoreRating(storeId) {
  const r = q.get("SELECT COUNT(*) AS n, AVG(rating) AS a FROM reviews WHERE store_id=? AND status='published'", [storeId]);
  return r && r.n > 0 ? { rating: Math.round(r.a * 10) / 10, ratingCount: r.n } : { rating: null, ratingCount: 0 };
}

export function serializeStore(s, { withTheme = true } = {}) {
  const media = mediaMap([s.logo_media_id, s.cover_media_id]);
  const out = {
    id: s.id,
    slug: s.slug,
    status: s.status || 'active', // pending (waiting for the platform) / active / rejected / suspended
    reviewNote: s.review_note || null,
    code: s.code,
    name: bi(s, 'name'),
    tagline: bi(s, 'tagline'),
    description: bi(s, 'description'),
    address: bi(s, 'address'),
    category: s.category,
    departments: decodeDepartments(s.departments),
    returnDays: s.return_days ?? 3,
    reserveHours: s.reserve_hours ?? 24,
    deliveryDays: Math.max(1, Number(s.delivery_days) || 1), // not set = the normal 24 hours
    nearBanha: storeNearBanha(s.lat, s.lng, s.delivery_days), // the one-day promise holds for Banha deliveries only when the shop is in / near Banha
    deliveryMode: s.delivery_mode === 'platform' ? 'platform' : 'store',
    city: s.city,
    phone: s.phone,
    whatsapp: s.whatsapp,
    mapUrl: s.map_url || null,
    contacts: (() => { try { const c = JSON.parse(s.contacts_json || '[]'); return Array.isArray(c) ? c : []; } catch { return []; } })(),
    branches: (() => { try { const b = JSON.parse(s.branches_json || '[]'); return Array.isArray(b) ? b : []; } catch { return []; } })(),
    lat: s.lat ?? null,
    lng: s.lng ?? null,
    heroMode: s.hero_mode || 'auto',
    photoStyle: s.photo_style || 'white',
    hours: storeHours(s),
    instagram: s.instagram,
    facebook: s.facebook,
    tiktok: s.tiktok,
    logo: media.get(s.logo_media_id) || null,
    logoInitials: s.logo_initials || '',
    logoColor: s.logo_color || '#1B1B1B',
    cover: media.get(s.cover_media_id) || null,
    ...realStoreRating(s.id),
    featured: !!s.featured,
    offerBadge: s.offer_badge_ar || s.offer_badge_en ? bi(s, 'offer_badge') : null,
    shippingFee: s.shipping_fee,
    freeShippingOver: s.free_shipping_over,
    productCount: s.product_count ?? undefined,
    sameDay: sameDayActive(s),
    sameDayUntil: sameDayActive(s) ? s.same_day_until : null,
    sameDaySet: s.same_day_date === cairoNow().date, // owner UI: already switched on today (even if the cut-off has passed)
    customization: json(s.customization_json, {}),
  };
  if (withTheme) {
    // سكن الموسم (رمضان/العيد/…): ألوانه بتتركّب فوق ثيم المحل وقت تفعيله، وثيم المحل المحفوظ ما بيتغيّرش.
    const season = SEASONS[json(s.customization_json, {}).design?.season];
    const own = buildTheme(json(s.theme_json, {}));
    const t = season ? buildTheme({ ...json(s.theme_json, {}), ...season.palette }) : own;
    out.theme = { input: own.input, cssVars: t.cssVars, dark: t.dark }; // input = ألوان المحل نفسها (المحرر بيحفظها)، cssVars = اللي بيتعرض فعلًا (مع سكن الموسم)
  }
  return out;
}

export function stockStatus(p) {
  if (!p.track_stock) return 'in';
  if (p.stock <= 0) return 'out';
  if (p.stock <= p.low_stock_at) return 'low';
  return 'in';
}

const NEW_DAYS = 21;
export function isNew(p) {
  if (p.is_new) return true;
  return Date.now() - new Date(p.created_at.replace(' ', 'T') + 'Z').getTime() < NEW_DAYS * 864e5;
}

/** Product cards for grids — 2 images (primary + hover), batched. */
export function serializeCards(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const pm = q.all(
    `SELECT product_id, media_id, is_primary, position FROM product_media
     WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY product_id, is_primary DESC, position`,
    ids,
  );
  const byProduct = new Map();
  for (const r of pm) {
    const list = byProduct.get(r.product_id) || [];
    if (list.length < 2) list.push(r.media_id);
    byProduct.set(r.product_id, list);
  }
  const media = mediaMap(pm.map((r) => r.media_id));
  // colours that only the stock rows mention still show on the card
  const bare = rows.filter((p) => !p.colors_json || p.colors_json === '[]').map((p) => p.id);
  const vc = new Map();
  if (bare.length) for (const v of q.all(`SELECT DISTINCT product_id, color FROM variants WHERE color IS NOT NULL AND color<>'' AND product_id IN (${bare.map(() => '?').join(',')})`, bare)) vc.set(v.product_id, [...(vc.get(v.product_id) || []), v.color]);
  const nowC = cairoNow();
  const sd = new Map(q.all(`SELECT id, same_day_date, same_day_until FROM stores WHERE id IN (${[...new Set(rows.map((r) => r.store_id))].map(() => '?').join(',')})`, [...new Set(rows.map((r) => r.store_id))]).map((x) => [x.id, sameDayActive(x, nowC)]));
  return rows.map((p) => {
    const images = (byProduct.get(p.id) || []).map((id) => media.get(id)).filter(Boolean);
    const cp = cardPricing(p); // Twist-wide sale campaign (null when the product isn't in it)
    return {
      id: p.id,
      slug: p.slug,
      name: bi(p, 'name'),
      price: cp ? cp.price : p.price,
      compareAt: cp ? cp.compareAt : p.compare_at_price && p.compare_at_price > p.price ? p.compare_at_price : null,
      discount: cp ? cp.discount : p.compare_at_price > p.price ? Math.round((1 - p.price / p.compare_at_price) * 100) : 0,
      saleEndsAt: cp ? cp.endsAt : p.compare_at_price > p.price && p.sale_ends_at > Date.now() ? p.sale_ends_at : null, // a timed discount: when it ends (ms)
      campaign: cp ? { id: cp.id, name: cp.name, endsAt: cp.endsAt, mode: cp.mode, storePrice: cp.storePrice } : null,
      image: images[0] || null,
      hoverImage: images[1] || null,
      colors: mergeColors(json(p.colors_json, []), vc.get(p.id) || []),
      sizes: orderSizes(json(p.sizes_json, [])), // shown on the product card so shoppers see the sizes before opening it
      isNew: isNew(p),
      noReturn: !!p.no_return,
      stock: stockStatus(p),
      rating: p.rating,
      ratingCount: p.rating_count,
      categoryId: p.category_id,
      sameDay: !!sd.get(p.store_id),
      badge: p.badge_text ? { text: p.badge_text, tone: BADGE_TONES.includes(p.badge_tone) ? p.badge_tone : 'brand' } : null,
    };
  });
}

export function serializeProductDetail(p) {
  const media = q
    .all('SELECT m.*, pm.is_primary, pm.position, pm.color_hex FROM product_media pm JOIN media m ON m.id=pm.media_id WHERE pm.product_id=? ORDER BY pm.is_primary DESC, pm.position', [p.id])
    .map((m) => ({ ...serializeMedia(m), primary: !!m.is_primary, colorHex: m.color_hex || null }));
  const variants = q.all('SELECT id, color, size, sku, barcode, stock FROM variants WHERE product_id=? ORDER BY id', [p.id]);
  const category = p.category_id ? q.get('SELECT id, slug, name_ar, name_en FROM categories WHERE id=?', [p.category_id]) : null;
  const [card] = serializeCards([p]);
  return {
    ...card,
    colors: mergeColors(json(p.colors_json, []), variants.map((v) => v.color)),
    attrs: json(p.attrs_json, {}),
    description: bi(p, 'description'),
    care: p.care_ar || null,
    material: p.material_ar || null,
    trySizes: !!p.try_sizes,
    sizeFit: p.size_fit || null,
    buyersFit: buyersFit(p.id), // what people who received it said (null until enough of them agree)
    sizeFitAi: !p.size_fit && p.size_fit_ai_on && p.size_fit_ai ? { fit: p.size_fit_ai, note: p.size_fit_ai_note || null, stretch: !!p.size_fit_ai_stretch } : null,
    sku: p.sku,
    barcode: p.barcode || null,
    department: p.department || null,
    media,
    sizes: (() => { const d = json(p.sizes_json, []); const seen = new Set(d.map(String)); for (const v of variants) if (v.size && !seen.has(String(v.size))) { seen.add(String(v.size)); d.push(v.size); } return orderSizes(d); })(), // sizes the variants carry but the declared list forgot (e.g. an age set by the age script) still show
    variants,
    trackStock: !!p.track_stock,
    stockCount: p.stock,
    lowStockAt: p.low_stock_at,
    category: category ? { id: category.id, slug: category.slug, name: bi(category, 'name') } : null,
    seo: { title: p.seo_title, description: p.seo_description },
  };
}

export function serializeCategory(c) {
  return { id: c.id, slug: c.slug, name: bi(c, 'name'), image: c.media_id ? serializeMedia(getMedia(c.media_id)) : null, count: c.count ?? undefined, sort: c.sort, parentId: c.parent_id ?? null, system: !!c.system };
}

export function serializeBanner(b, media) {
  return {
    id: b.id,
    image: media.get(b.media_id) || null,
    mobileImage: media.get(b.mobile_media_id) || null,
    eyebrow: bi(b, 'eyebrow'),
    title: bi(b, 'title'),
    subtitle: bi(b, 'subtitle'),
    cta: bi(b, 'cta'),
    link: b.link,
    align: b.align,
    tone: b.tone,
    mirrorRtl: !!b.mirror_rtl,
    fit: b.fit || 'contain', focus: b.focus || 'center', height: b.height || 'normal', textColor: b.text_color || '', font: b.font || '',
    position: b.position,
    active: !!b.active,
  };
}

export function serializeOffer(o) {
  return {
    id: o.id, type: o.type, code: o.code, title: bi(o, 'title'), value: o.value, minSubtotal: o.min_subtotal,
    startsAt: o.starts_at, endsAt: o.ends_at, usageLimit: o.usage_limit, usageCount: o.usage_count, active: !!o.active,
  };
}
