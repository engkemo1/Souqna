import { decodeDepartments } from '@souqna/shared';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { listDepartments, customerDepartments, browsableDepartments, isThinDept, MIN_SECTION_PRODUCTS, deptSubtree, deptAncestors, deptAttrDefs, deptAttrReader, deptProfile } from '../lib/departments.js';
import { sectionType } from '../lib/quick-add.js';
import { ageSizeFromText, ageGuessFromText } from '../lib/age-size.js';
import { sizeFacets, sizeFilterSets, babySizes, newbornSizes, olderKidSizes, AGE_BUCKETS } from '../lib/size-normalize.js';
import { z } from 'zod';
import { q, tx, insert, json, db } from '../db/index.js';
import { movedSection, resolveAlias } from '../lib/category-aliases.js';
import { publicSlug, storedSlug } from '../lib/seo-slugs.js';
import { kindPages } from '../lib/seo-sections.js';
import { randomBytes } from 'node:crypto';
import { h, notFound, badRequest, AppError } from '../lib/errors.js';
import { adminSetStatus } from './admin-orders.js';
import { confirmByBuyer } from '../lib/order-guard.js';
import { swapsOut, answerSwap } from '../lib/order-swap.js';
import { rewardReview } from '../lib/return-requests.js';
import { saveFit, myFit, fitCounts, FITS } from '../lib/fit-votes.js';
import { clampInt, nowIso } from '../lib/util.js';
import { checkRateLimit, recordRateLimitHit } from '../lib/rate-limit.js';
import { areaIsReal } from '../lib/areaCheck.js';
import { mediaMap, processImage } from '../lib/media.js';
import { recordOrderPromotions, promoItemCols, orderPromotions } from '../lib/promotions/orders.js';
import { storeOffers, productOffers, offerBadges, countView } from '../lib/promotions/public.js';
// Soft ranking: a product whose main photo scored clearly weak (<50) sits just below the others of the same standing. Older photos (no score) are never demoted.
const WEAK_PHOTO = `(CASE WHEN COALESCE((SELECT m.quality FROM product_media pm JOIN media m ON m.id=pm.media_id WHERE pm.product_id=p.id AND pm.is_primary=1 LIMIT 1), 100) < 50 THEN 1 ELSE 0 END)`;
import { sameDaySql, cairoNow } from '../lib/sameDay.js';
import { buyerFromReq, assertCustomerAllowed } from '../lib/buyers.js';
import { recordSiteVisit, recordConversion, cairoDay, BOT } from '../lib/traffic.js';
import { recordJourney } from '../lib/journeys.js';
import { normPhone } from '../lib/phone.js';
import { subscribeVisitor } from '../lib/journey-offers.js';
import { messageFor, answerMessage, saveWaOptin } from '../lib/site-messages.js';
import { wheelConfig, spinWheel, wheelNeedsLogin } from '../lib/wheel.js';
import { logSearch, undoMiss, trackEvent } from '../lib/insights.js';
import { typedNote, typedPrice, typedSize } from '../lib/typed-size.js';
import { buildQuery, matchProducts, prepareRow, vocabFrom, suggestCorrection, setExtraGroups } from '../lib/search-text.js';
import { ensureSearchAltColumns, startSearchAltJobs } from '../lib/search-alt.js';
import { synonymGroups, synonymVersion } from '../lib/search-synonyms.js';
ensureSearchAltColumns(); // products.search_alt (keywords in the other language) must exist before the first search
startSearchAltJobs();
import { recomputeRatings } from '../lib/reviews.js';
import { topicsOf, mentions } from '../lib/review-topics.js';
import { publicCampaigns, recordEvent, PLACEMENT_KEYS } from '../lib/featured.js';
import { publicAdvertiser, recordAdvertiserEvent } from '../lib/advertisers.js';
import { logoBrand } from '../lib/advertiser-shop.js';
import { searchByImage, visualSettings, visualTypeOptions, VisualProviderError, photoKey, warmVisual } from '../lib/visual.js';
import { logVisualSearch } from '../lib/visual-demand.js';
import { runStylist, modaBrain, modaCurator, modaUnderstander, modaVerifier, stylistSettings, stylistTrainingSettings, addStylistFeedback, lookOfDay, cardsByIds, liveOffersForModa, storesForModa } from '../lib/stylist.js';
import { matchStore } from '../lib/moda/stores.js';
import { contactFromEnv } from '../lib/moda/contact.js';
import { logStylist } from '../lib/stylist-log.js';
import { runModa } from '../lib/moda/engine.js';
import { isFailure as modaFailed, rescueSearch, rescueReply, kidGuard } from '../lib/moda/rescue.js';
import { childOutfitGate, isKidsPiece } from '../lib/moda/childfit.js';
import { variantAvailability } from '../lib/moda/smartlook.js';
import { smartLookText, acceptSmartLook, isFormalAnchor, reviewLook, minimumPiecesForLook, SOFT_MIN_SCORE } from '../lib/moda/smartlook.js';
import { visualGateConfig, visualOutfitCheck } from '../lib/moda/visualtags.js';
import { activeStories, expireStories, bumpStory } from '../lib/stories.js';
import { enrichAll as enrichModaRows, enrichAllSoftly } from '../lib/moda/products.js';
import { giftField, giftNotes } from '../lib/gift.js';
import { careForReply, withinBudget } from '../lib/moda/care.js';
import { getModaPrompts } from '../lib/modaPrompts.js';
import { AUDIENCE_KEYS } from '../lib/product-types.js';
import { loadKnowledge as loadModaKnowledge } from '../lib/moda/knowledge.js';
import { quote } from '../lib/cart.js';
import { isBanhaTown, computeBasketDelivery, resolveDeliveryRate, splitSharedDeliveryFee, platformFreeApplies, shippingCampaignOnly, getPlatformFreeShipping, getGovernorateFees } from '../lib/deliveryRates.js';
import { publicCampaigns as publicSaleCampaigns, onSaleSql } from '../lib/sale-campaigns.js';
import { notifyStore, vapidPublicKey } from '../lib/push.js';
import { knownTokens } from '../lib/known-tokens.js';
import { notifyAdminFcm } from '../lib/fcm.js';
import { waMuted, sendNewOrderAlert, notifyPlatformAlert, notifyCustomerOrderPlaced, isWhatsAppConfigured, customerWaReady } from '../lib/whatsapp.js';
import { config } from '../config.js';
import { confirmDeadline, reserveRecord } from '../lib/reserve.js';
import { prepareTry, attachTry, tryAlternatives, tryRecord } from '../lib/try-sizes.js';
import { storeHours } from '../lib/hours.js';
import { returningFor, signReturning } from '../lib/returning-buyer.js';
import { microCache } from '../lib/micro-cache.js';
import { mixDeals } from '../lib/deals-mix.js';
import { sizeGroup } from '../lib/size-group.js';
import { rankedColumns, fillRanks } from '../lib/product-ranks.js';
import { waAuthReady } from '../lib/wa.js';
import {
  serializeStore, serializeCards, serializeProductDetail, serializeCategory, serializeBanner, serializeOffer, bi,
} from '../lib/serialize.js';
import { deliveryPromise, storeNearBanha } from '../lib/banhaZone.js';

const r = Router();

// Public, user-independent GETs are answered from memory for a few seconds (see lib/micro-cache.js): the first visitor
// computes, the next thousands get the stored answer. Admin edits appear within the TTL.
{
  const mc = microCache(15); const mcShort = microCache(8); const mcHome = microCache(75); // the warm-up replaces these every 30s; 75s is only the safety net, so nobody ever finds them expired
  for (const p of ['/marketplace', '/departments']) r.get(p, mcHome, (_req, _res, next) => next());
  for (const p of ['/departments/:slug', '/homepage-ads', '/featured', '/stories', '/stylist/prompts', '/look-of-day', '/marketplace/free-shipping', '/marketplace/delivery-areas', '/promo', '/search/popular', '/stores/:slug', '/stores/:slug/home']) r.get(p, mc, (_req, _res, next) => next());
  r.get('/stores/:slug/products', mcShort, (_req, _res, next) => next());
  // browsing pages (category / sale / newest, no typed words) are shared by many visitors; typed searches stay uncached because each one is logged
  r.get('/search', (req, res, next) => (req.query.q ? next() : mcShort(req, res, next)), (_req, _res, next) => next());
}

/** Tiny time-boxed memo for heavy read-only queries (facet counts): identical questions inside `ms` reuse the answer. Bounded size. */
const MEMO = new Map();
/** every distinct (size, is-a-kids-product) pair in the catalogue: lets the size filter understand «10Y = 10y = ١٠» and kids' ages (kept 60 s) */
/** Kids' products whose variants carry NO size but whose name / description names the age («مقاس 0/3 شهور», «نيو بورن»): [{ pid, label }] — so the age filter finds them by their text too (60 s memo). */
const textAgeProducts = () => memo('text-age', 60_000, () => {
  const kids = deptSubtree('kids');
  const out = [];
  for (const r of q.all(`SELECT p.id, p.name_ar, p.name_en, p.description_ar, p.description_en FROM products p WHERE p.status='active' AND (p.department IN (${kids.map(() => '?').join(',') || "''"}) OR p.audience IN ('kids','boys','girls')) AND NOT EXISTS (SELECT 1 FROM variants nv WHERE nv.product_id=p.id AND nv.size IS NOT NULL AND nv.size<>'') AND EXISTS (SELECT 1 FROM variants sv WHERE sv.product_id=p.id AND (p.track_stock=0 OR sv.stock>0)) LIMIT 5000`, kids)) {
    const text = `${r.name_ar || ''} ${r.name_en || ''} ${r.description_ar || ''} ${r.description_en || ''}`;
    const label = ageSizeFromText(text) || ageGuessFromText(text)?.label; // an explicit age first, else a word that implies one («رضيع», «مدرسي», «تين»…)
    if (label) out.push({ pid: r.id, label });
  }
  return out;
});
const distinctSizeRows = () => memo('size-rows', 60_000, () => {
  const kids = deptSubtree('kids');
  const textRows = [...new Set(textAgeProducts().map((t) => t.label))].map((label) => ({ size: label, kid: 1 }));
  return textRows.concat(q.all(`SELECT DISTINCT v.size AS size, CASE WHEN p.department IN (${kids.map(() => '?').join(',') || "''"}) OR p.audience IN ('kids','boys','girls') THEN 1 ELSE 0 END AS kid FROM variants v JOIN products p ON p.id=v.product_id WHERE p.status='active' AND v.size IS NOT NULL AND v.size<>''`, kids));
});
const BABY_WORDS = ['بيبي', 'بيبى', 'رضيع', 'رضع', 'مولود', 'حديث الولاد', 'حديثي الولاد', 'baby', 'newborn', 'سلوبيت بيبي', 'نيو بورن', 'نيوبورن'];
const NEWBORN_WORDS = ['حديث الولاد', 'حديثي الولاد', 'مواليد', 'مولود جديد', 'newborn', 'new born', 'نيو بورن', 'نيوبورن'];
const memo = (key, ms, fn) => {
  const hit = MEMO.get(key); const now = Date.now();
  if (hit && hit.exp > now) return hit.val;
  const val = fn();
  if (MEMO.size >= 300) MEMO.delete(MEMO.keys().next().value);
  MEMO.set(key, { val, exp: now + ms });
  return val;
};

const cache = (res, seconds = 30) => res.set('Cache-Control', `public, max-age=${seconds}, stale-while-revalidate=${seconds * 4}`);

const ACTIVE = "status='active'";
const STORE_COLS = `s.*, (SELECT COUNT(*) FROM products p WHERE p.store_id=s.id AND p.status='active') AS product_count`;

function loadStore(slug) {
  let s = q.get(`SELECT ${STORE_COLS} FROM stores s WHERE s.slug=? AND s.status='active'`, [slug]);
  if (!s) {
    const al = q.get('SELECT store_id FROM store_slug_aliases WHERE old_slug=?', [slug]);
    if (al) s = q.get(`SELECT ${STORE_COLS} FROM stores s WHERE s.id=? AND s.status='active'`, [al.store_id]);
  }
  if (!s) throw notFound('Store');
  return s;
}

/* ---------------------------------------------------------- marketplace */

/** Customer-facing tree: hidden sections and sections with nothing in them (no products, no shops) stay out unless the admin set "show when empty". */
const publicDept = ({ slug, name, sizes, image, images, parent, level, profile_effective: profile, attrs_effective: attrs, description, icon, product_count, stores_count, seo }) => ({ slug, name, sizes, image, images, parent, level, profile, attrs, description, icon, product_count, stores_count, seo });
// ?all=1: every non-hidden section (store setup, product forms and labels need sections that have no products yet)
r.get('/departments', h((req, res) => { cache(res, 60); const list = (req.query.all ? listDepartments().filter((d) => d.visibility !== 'hidden') : customerDepartments()).map((d) => ({ ...publicDept(d), thin: isThinDept(d) })); res.json({ min_products: MIN_SECTION_PRODUCTS, departments: req.query.attrs ? list : list.map(({ attrs, ...d }) => d) }); })); // attribute definitions are ~75% of the payload and only product pages / the product editor need them: ask with ?attrs=1
/** One real product picture per section (rolled up to its parents) — the round section pictures on /categories show it until the platform uploads its own. Lingerie never fronts a parent section. */
/** One real product photo per section (its best-selling, well-photographed, in-stock product), cached 5 min. Sections without a stored picture show it instead of a placeholder. */
let coversMemo = { at: 0, v: null };
function sectionCovers() {
  if (coversMemo.v && Date.now() - coversMemo.at < 300000) return coversMemo.v;
  const rows = q.all(`SELECT p.id, p.department FROM products p JOIN stores s ON s.id=p.store_id
    WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND p.department IS NOT NULL AND (p.track_stock=0 OR p.stock>0) AND NOT ${SHABKA_COND}
    ORDER BY ${DEMOTE_LAST}, ${WEAK_PHOTO} ASC, p.featured DESC, p.sold_count DESC, p.id DESC`);
  const pick = new Map(); // section slug → product id (first in the order above wins)
  for (const p of rows) for (const sl of [p.department, ...deptAncestors(p.department)]) if (!pick.has(sl)) pick.set(sl, p.id);
  const ids = [...new Set(pick.values())];
  const prods = ids.length ? q.all(`SELECT p.* FROM products p WHERE p.id IN (${ids.map(() => '?').join(',')})`, ids) : [];
  const image = new Map(serializeCards(prods).map((c) => [c.id, c.image]));
  const covers = {};
  for (const [sl, id] of pick) if (image.get(id)) covers[sl] = image.get(id);
  coversMemo = { at: Date.now(), v: covers };
  return covers;
}
r.get('/departments/covers', h((_req, res) => {
  cache(res, 300);
  res.json({ covers: sectionCovers() });
}));
/** One section's landing data: breadcrumb, own details, visible children (with images), SEO. Reads stored rows only — never generates anything. */
r.get('/departments/:slug', h((req, res) => {
  const all = listDepartments(); const by = new Map(all.map((d) => [d.slug, d]));
  const reqSlug = String(req.params.slug);
  let d = by.get(storedSlug(reqSlug)); let redirectedFrom = publicSlug(reqSlug) !== reqSlug ? reqSlug : null; // an opaque stored slug in the URL -> the page replaces it with the readable one
  let kind = null; // the kind an old section became («بيجامات» inside «بيجامات وملابس بيت ونوم»)
  if (!d) { const canon = resolveAlias(db, req.params.slug); if (canon && by.get(canon)) { redirectedFrom = String(req.params.slug); d = by.get(canon); const m = movedSection(db, reqSlug); if (m) kind = kindPages(canon).find((k) => m.attrs[k.key] === k.v && k.n > 0)?.v || null; } } // old URL -> canonical section (the page replaces its URL)
  if (!d || d.visibility === 'hidden') throw new AppError(404, 'not_found', 'Section not found.');
  const visible = new Set(customerDepartments().map((x) => x.slug));
  if (!visible.has(d.slug)) { // an existing but empty section (e.g. a link to «ترنج» before it has products): land on the nearest section that has products instead of a dead 404 page
    let up = by.get(d.parent); for (let i = 0; up && !visible.has(up.slug) && i < 10; i++) up = by.get(up.parent);
    if (!up || up.visibility === 'hidden') throw new AppError(404, 'not_found', 'Section not found.');
    redirectedFrom = reqSlug; d = up;
  }
  const listed = new Set(browsableDepartments().map((x) => x.slug)); // a section with a handful of products opens from its link and from search, but is not offered as a tile
  const crumbs = []; for (let c = d, i = 0; c && i < 10; c = by.get(c.parent), i++) crumbs.unshift({ slug: publicSlug(c.slug), name: c.name });
  cache(res, 60);
  const covers = sectionCovers(); const withCover = (x) => { const o = publicDept(x); if (covers[x.slug]) o.cover = covers[x.slug]; return o; }; // a real product photo: shown when a section has no stored picture, and preferred on the small round tiles
  res.json({ department: withCover(d), canonical: publicSlug(d.slug), redirected_from: redirectedFrom, redirected_kind: kind || undefined, kinds: kindPages(d.slug).filter((k) => k.n > 0), breadcrumb: crumbs, children: all.filter((x) => x.parent === d.slug && listed.has(x.slug)).map(withCover),
    // the other sections under the same parent, so a leaf page can keep showing its siblings as the filter row
    siblings: d.parent ? all.filter((x) => x.parent === d.parent && (x.slug === d.slug || listed.has(x.slug))).map(withCover) : [] });
}));

r.get('/homepage-ads', h((_req, res) => {
  const today = cairoNow().date;
  const items = q.all(`SELECT id, image_url, title_ar, title_en, subtitle_ar, subtitle_en, cta_ar, cta_en, link
    FROM homepage_ads WHERE active=1 AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>=?)
    ORDER BY position, id LIMIT 6`, [today, today]).map((ad) => ({
    id: ad.id, image: ad.image_url, title: bi(ad, 'title'), subtitle: bi(ad, 'subtitle'), cta: bi(ad, 'cta'), link: ad.link,
  }));
  cache(res, 30);
  res.json({ items });
}));

/* ---------------------------------------------------------- featured ads & offers (platform-admin campaigns) */
r.get('/featured', h((req, res) => {
  const placement = String(req.query.placement || '');
  if (!PLACEMENT_KEYS.includes(placement)) throw new AppError(422, 'validation_failed', 'Unknown placement', { placement: 'bad_value' });
  const device = ['desktop', 'mobile'].includes(String(req.query.device)) ? String(req.query.device) : null;
  cache(res, 30);
  res.json({ items: publicCampaigns({ placement, store: String(req.query.store || '').slice(0, 80) || null, category: String(req.query.category || '').slice(0, 80) || null, device }) });
}));
const featuredEvent = (event) => h((req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const counted = recordEvent({ id: Number(req.params.id) || 0, placement: String(body.placement || ''), event, ip: req.ip || '', ua: String(req.headers['user-agent'] || '').slice(0, 200) });
  res.status(202).json({ counted });
});
r.post('/featured/:id/impression', featuredEvent('impression'));
r.post('/featured/:id/click', featuredEvent('click'));
/* outside advertisers' profile pages (reached from a featured ad) */
r.get('/advertiser/:slug', h(async (req, res) => {
  const a = publicAdvertiser(req.params.slug);
  if (!a) throw new AppError(404, 'not_found', 'Page not found');
  cache(res, 30);
  res.json({ advertiser: { ...a, brand: await logoBrand(a.logo) } });
}));
r.post('/advertiser/:slug/event', h((req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const counted = recordAdvertiserEvent({ slug: req.params.slug, event: String(body.event || ''), ip: req.ip || '', ua: String(req.headers['user-agent'] || '').slice(0, 200) });
  res.status(202).json({ counted });
}));

/* ---------------------------------------------------------- global product search */

const NORM = (col) => `REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(${col}),'أ','ا'),'إ','ا'),'آ','ا'),'ة','ه'),'ى','ي'),'ـ','')`;
const normText = (s) => String(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ـ/g, '').trim();

// ---- smarter search (see lib/search-text.js): words, spellings, synonyms, typos ----
let searchCache = { at: 0, vocab: new Map(), rows: [], depts: [], cats: [], stores: [] };
// Rebuilding this index walks every product, so on a big catalogue it freezes the server for a moment. It is rebuilt only when the catalogue
// actually changed (cheap fingerprint below), and in any case at most every 5 minutes.
const searchFingerprint = () => {
  const p = q.get("SELECT COUNT(*) AS n, COALESCE(MAX(updated_at),'') AS u, COALESCE(MAX(id),0) AS m, COALESCE(SUM(search_alt IS NOT NULL),0) AS a FROM products WHERE status='active'");
  const s = q.get("SELECT COUNT(*) AS n FROM stores WHERE status='active' AND hidden=0");
  return `${p.n}|${p.u}|${p.m}|${p.a}|${s.n}|${synonymVersion()}`;
};
const searchLookups = () => {
  const now = Date.now();
  if (now - searchCache.at < 20000) return searchCache;
  const fp = searchFingerprint();
  if (searchCache.fp === fp && now - searchCache.built < 300000) { searchCache.at = now; return searchCache; }
  const prods = q.all("SELECT p.id, p.name_ar, p.name_en, p.description_ar, p.description_en, p.badge_text, p.search_alt, p.department, p.category_id, p.store_id, p.attrs_json FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND s.status='active' AND s.hidden=0");
  setExtraGroups(synonymGroups());
  const depts = q.all('SELECT slug, name_ar, name_en FROM departments WHERE active=1');
  // sections made of several kinds (options that carry their search words): «قميص» must find the shirts of «بلوزات وتيشيرتات وقمصان», not the whole section
  const defsOf = deptAttrReader(); const kinds = new Map(); const kindKey = new Map();
  for (const d of depts) { const f = sectionType(defsOf(d.slug)); const list = (f?.options || []).filter((o) => o.find); if (list.length) { kinds.set(d.slug, list); kindKey.set(d.slug, f.key); } }
  for (const p of prods) if (kindKey.has(p.department)) p.kind = json(p.attrs_json, {})?.[kindKey.get(p.department)] || null;
  const cats = q.all("SELECT c.id, c.name_ar, c.name_en FROM categories c WHERE EXISTS (SELECT 1 FROM products p WHERE p.category_id=c.id AND p.status='active')");
  const stores = q.all("SELECT id, name_ar, name_en FROM stores WHERE status='active' AND hidden=0");
  searchCache = {
    at: Date.now(), built: Date.now(), fp, rows: prods.map(prepareRow), depts, cats, stores, kinds,
    vocab: vocabFrom([...prods.flatMap((n) => [n.name_ar, n.name_en, n.search_alt]), ...depts.flatMap((d) => [d.name_ar, d.name_en]), ...cats.flatMap((c) => [c.name_ar, c.name_en])]),
  };
  return searchCache;
};
/** Forget the cached search index (tests; the index otherwise refreshes itself within 20 seconds). */
export const _resetSearchCache = () => { searchCache.at = 0; searchCache.fp = null; };
/** Products matching what the customer typed (optionally only one shop's). `ids` is ready to drop into a WHERE, `score` into an ORDER BY. */
const searchPlan = (term, onlyStore = null, opts = {}) => {
  const L = searchLookups();
  const built = buildQuery(term, { vocab: L.vocab, prefix: !!opts.prefix });
  if (!built.tokens.length) return built.onlyFiller || !built.text ? null : { level: 1, count: 0, where: '0', params: [], score: '(p.id * 0)', scoreParams: [] };
  const rows = onlyStore ? L.rows.filter((r) => r.store === onlyStore) : L.rows;
  const m = matchProducts(built.tokens, rows, L);
  const hits = m.hits.slice(0, 3000);
  return {
    level: m.level, count: hits.length,
    where: 'p.id IN (SELECT value FROM json_each(?))', params: [JSON.stringify(hits.map((x) => x.id))],
    score: `COALESCE(json_extract(?, '$."' || p.id || '"'), 0)`, scoreParams: [JSON.stringify(Object.fromEntries(hits.map((x) => [x.id, x.score])))],
  };
};

/** Autocomplete for the search box: product names (prefix matches first), departments and stores. Cheap, cached, no personal data. */
r.get('/search/suggest', h((req, res) => {
  const term = normText(String(req.query.q || '').slice(0, 40));
  if (term.length < 2) { cache(res, 60); return res.json({ products: [], departments: [], stores: [] }); }
  const like = `%${term}%`; const starts = `${term}%`;
  const plan = searchPlan(term, null, { prefix: true });
  const products = plan && plan.level <= 2 ? q.all(
    `SELECT p.name_ar, p.name_en, s.slug AS store_slug, s.name_ar AS store_ar, s.name_en AS store_en,
            (CASE WHEN ${NORM('p.name_ar')} LIKE ? OR ${NORM('p.name_en')} LIKE ? THEN 0 ELSE 1 END) AS rank
     FROM products p JOIN stores s ON s.id=p.store_id
     WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND ${plan.where}
     ORDER BY rank, ${plan.score} DESC, p.sold_count DESC LIMIT 40`, [starts, starts, ...plan.params, ...plan.scoreParams]) : [];
  const seen = new Set(); const names = [];
  for (const p of products) {
    const key = normText(p.name_ar);
    if (seen.has(key)) continue; seen.add(key);
    names.push({ name: { ar: p.name_ar, en: p.name_en } });
    if (names.length >= 6) break;
  }
  const departments = q.all(`SELECT d.slug, d.name_ar, d.name_en FROM departments d WHERE d.active=1 AND (${NORM('d.name_ar')} LIKE ? OR ${NORM('d.name_en')} LIKE ? OR d.slug LIKE ?) LIMIT 12`, [like, like, like])
    // a section with no live product is never suggested (it opens an empty page): count its products, including its sub-sections
    .filter((d) => { const sub = deptSubtree(d.slug); return !!q.get(`SELECT 1 FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND p.department IN (${sub.map(() => '?').join(',')}) LIMIT 1`, sub); })
    .slice(0, 3)
    .map((d) => ({ slug: d.slug, name: { ar: d.name_ar, en: d.name_en } }));
  const stores = q.all(`SELECT s.slug, s.name_ar, s.name_en FROM stores s WHERE s.status='active' AND s.hidden=0 AND (${NORM('s.name_ar')} LIKE ? OR ${NORM('s.name_en')} LIKE ?) LIMIT 3`, [like, like])
    .map((x) => ({ slug: x.slug, name: { ar: x.name_ar, en: x.name_en } }));
  // typo help right in the dropdown: nothing matches as typed, but a close spelling does
  let didYouMean;
  if (!names.length && term.length >= 3) {
    const fixed = suggestCorrection(term, searchLookups().vocab);
    if (fixed && fixed !== term) { const p2 = searchPlan(fixed); if (p2 && p2.level <= 2 && p2.count > 0) didYouMean = fixed; }
  }
  cache(res, 30);
  res.json({ products: names, departments, stores, didYouMean });
}));

/** What other shoppers search most (last 2 weeks): only words searched by at least 3 sessions' worth of searches that still find products today. Aggregate only, no personal data. */
let popularCache = { at: 0, items: [] };
r.get('/search/popular', h((_req, res) => {
  if (Date.now() - popularCache.at > 10 * 60 * 1000) {
    const rows = q.all("SELECT term, SUM(searches) AS n, SUM(misses) AS m FROM search_terms WHERE day >= date('now', '-14 day') GROUP BY term HAVING SUM(searches) >= 3 AND SUM(misses) * 2 < SUM(searches) ORDER BY n DESC LIMIT 30");
    const items = [];
    for (const row of rows) {
      if (/\d{5,}|@|https?:/i.test(row.term)) continue;
      const plan = searchPlan(row.term);
      if (plan && plan.level <= 2 && plan.count > 0) items.push(row.term);
      if (items.length >= 6) break;
    }
    popularCache = { at: Date.now(), items };
  }
  cache(res, 300);
  res.json({ items: popularCache.items });
}));

const AUD_GROUP = { men: ['men', 'unisex'], women: ['women', 'unisex'], kids: ['kids', 'boys', 'girls'], boys: ['boys', 'kids'], girls: ['girls', 'kids'], unisex: ['unisex'] };
// خامات بنستنتجها من اسم المنتج / وصفه / شارته (مفيش عمود خامة في الداتا): قطن، جينز، جلد…
const MATERIALS = [
  { key: 'cotton', ar: 'قطن', en: 'Cotton', words: ['قطن', 'cotton'] },
  { key: 'denim', ar: 'جينز / دنيم', en: 'Denim', words: ['جينز', 'دنيم', 'denim', 'jeans'] },
  { key: 'leather', ar: 'جلد', en: 'Leather', words: ['جلد', 'leather'] },
  { key: 'linen', ar: 'كتان', en: 'Linen', words: ['كتان', 'linen'] },
  { key: 'wool', ar: 'صوف / تريكو', en: 'Wool & knit', words: ['صوف', 'تريكو', 'wool', 'knit'] },
  { key: 'fleece', ar: 'فليس', en: 'Fleece', words: ['فليس', 'fleece'] },
  { key: 'polyester', ar: 'بوليستر', en: 'Polyester', words: ['بوليستر', 'polyester'] },
  { key: 'satin', ar: 'ساتان / حرير', en: 'Satin & silk', words: ['ساتان', 'حرير', 'satin', 'silk'] },
  { key: 'chiffon', ar: 'شيفون', en: 'Chiffon', words: ['شيفون', 'chiffon'] },
  { key: 'velvet', ar: 'مخمل / قطيفة', en: 'Velvet', words: ['مخمل', 'قطيفه', 'velvet'] },
  { key: 'stretch', ar: 'استريتش / لايكرا', en: 'Stretch', words: ['استريتش', 'لايكرا', 'stretch', 'lycra'] },
  { key: 'dryfit', ar: 'دراي فيت', en: 'Dri-fit', words: ['دراي فيت', 'دراي-فيت', 'dri fit', 'dri-fit', 'dryfit'] },
];
const MATERIAL_KEYS = new Set(MATERIALS.map((m) => m.key));
const MAT_TEXT = () => `(' ' || ${NORM('COALESCE(p.name_ar,\'\')')} || ' ' || ${NORM('COALESCE(p.name_en,\'\')')} || ' ' || ${NORM('COALESCE(p.description_ar,\'\')')} || ' ' || ${NORM('COALESCE(p.description_en,\'\')')} || ' ' || ${NORM('COALESCE(p.badge_text,\'\')')})`;
const matCond = (m) => ({ sql: `(${m.words.map(() => `${MAT_TEXT()} LIKE ?`).join(' OR ')})`, params: m.words.map((w) => `%${normText(w)}%`) });

// sold-out products stay visible (own page, SEO) but always sort after the ones that can be bought
const SOLD_OUT_LAST = '(CASE WHEN p.track_stock=1 AND p.stock<=0 THEN 1 ELSE 0 END) ASC';

// Lingerie sinks to the end of the default ("relevance") order — casual wear, abayas, hijab, bags… come first. It stays in the same
// pages (حريمي included) and in every other sort, so nothing is hidden; it just isn't what a shopper meets first.
// Matches the product name or its store category (normalised: لانجري / لانجيري / lingerie).
const LINGERIE_WORDS = ['لانجري', 'لانجيري', 'رقص']; // + dance wear (بدلة رقص…)
const LINGERIE_RAW = `(${LINGERIE_WORDS.map((w) => `${NORM("COALESCE(p.name_ar,'')")} LIKE '%${w}%'`).join(' OR ')} OR LOWER(COALESCE(p.name_en,'')) LIKE '%lingerie%' OR LOWER(COALESCE(p.name_en,'')) LIKE '%bodysuit%' OR EXISTS (SELECT 1 FROM categories lc WHERE lc.id=p.category_id AND (${LINGERIE_WORDS.map((w) => `${NORM("COALESCE(lc.name_ar,'')")} LIKE '%${w}%'`).join(' OR ')})))`;
// «صنية شبكة» (shabka trays): always at the very END of the home page, search and section listings — even when brand new.
const SHABKA_HAS = (col) => `(${NORM(`COALESCE(${col},'')`)} LIKE '%شبك%' AND (${NORM(`COALESCE(${col},'')`)} LIKE '%صني%' OR ${NORM(`COALESCE(${col},'')`)} LIKE '%صين%' OR ${NORM(`COALESCE(${col},'')`)} LIKE '%صواني%'))`;
const SHABKA_RAW = `(${SHABKA_HAS('p.name_ar')} OR EXISTS (SELECT 1 FROM categories sc WHERE sc.id=p.category_id AND ${SHABKA_HAS('sc.name_ar')}))`;
// Flower bouquets («بوكيه ورد» / bouquet / «باقة ورد») sink to the end of the home rails, search and section listings — they stay visible, just never first.
// Deliberately NOT matching a bare «ورد» (a rose-print dress is not a bouquet) or «بوكس» (a box).
const BOUQUET_HAS = (col) => { const t = `(' ' || ${NORM(`COALESCE(${col},'')`)} || ' ')`; return `(${t} LIKE '% بوكي%' OR ${t} LIKE '% باقه ورد%' OR ${t} LIKE '% باقات ورد%' OR ${t} LIKE '%bouquet%')`; };
const BOUQUET_RAW = `(${BOUQUET_HAS('p.name_ar')} OR ${BOUQUET_HAS('p.name_en')} OR EXISTS (SELECT 1 FROM categories bc WHERE bc.id=p.category_id AND ${BOUQUET_HAS('bc.name_ar')}))`;
// Everyday casual wear (t-shirts, pants, jeans, sweatshirts, hoodies, jackets, shorts, knitwear, tracksuits…) comes first in the default order of
// search and section listings (حريمي / رجالي / أطفال). Nothing is hidden: dresses, abayas, shoes, bags… follow right after it.
// A product counts as casual by its explicit type (moda_key) or by words in its Arabic / English name; sleepwear and lingerie never do.
const CASUAL_KEYS = ['tshirt', 'polo', 'shirt', 'hoodie', 'sweater', 'jeans', 'chinos', 'trousers', 'shorts', 'leggings', 'joggers', 'jacket', 'cardigan', 'tracksuit', 'sport_top', 'sport_bottom', 'top', 'blouse'];
const CASUAL_AR = ['تيشرت', 'تيشيرت', 'تي شيرت', 'بولو', 'سويت', 'هودي', 'بنطلون', 'بناطيل', 'بنطال', 'جينز', 'جاكيت', 'جاكت', 'شورت', 'بلوفر', 'سويتر', 'كارديجان', 'ترنج', 'ترينج', 'جوجر', 'كارجو', 'قميص', 'تيرتل', 'ستره', 'ليجن', 'شيميز', 'شميز', 'شيمز', 'بلوز', 'تونيك', 'بيزيك', 'كاجوال', 'كاچوال', 'كاجول', 'كاچول', 'بالطو', 'بلطو', 'معطف']; // + shirts spelled «شيميز», blouses, tunics, basics and anything the shop calls «كاجوال»
const CASUAL_AR_WORD = ['كوت', 'كوتات', 'كوتي']; // whole words only: «كوت» (coat) must never match «كوتشي» (sneakers)
const CASUAL_EN = ['t-shirt', 'tshirt', 't shirt', ' tee ', ' tees ', 'polo', 'hoodie', 'sweatshirt', 'sweater', 'jeans', ' pants', 'sweatpants', 'trouser', 'jacket', 'cargo', 'jogger', 'cardigan', 'shorts', 'shirt', 'denim', 'tracksuit', 'legging', 'turtleneck', 'parka', 'bomber', 'puffer', ' vest'];
const NOT_CASUAL_EN = ['pajama', 'pyjama', 'nightwear', 'sleepwear', 'nightgown', 'nightshirt', 'night shirt', 'swim', 'lingerie', 'underwear', 'undershirt', 'underpants', 'boxer', 'briefs', 'dress', 'gown', 'skirt']; // a «shirt dress» is a dress, not a shirt
const TRACKSUIT_COND = (() => {
  const ar = NORM("COALESCE(p.name_ar,'')"); const en = "(' ' || LOWER(COALESCE(p.name_ar,'')) || ' ' || LOWER(COALESCE(p.name_en,'')) || ' ')";
  return `(COALESCE(p.moda_key,'')='tracksuit' OR ${ar} LIKE '%ترنج%' OR ${ar} LIKE '%ترينج%' OR ${en} LIKE '%tracksuit%')`;
})();
// «سوت» = a matching top + bottom set for going out (not a tracksuit): treated as casual wear, its own type in the rotation
// «طقم» = a matching clothing set (top + bottom…): treated like «سوت». Only real clothes: jewellery / accessory / beauty / bag / home sets are left out,
// by their section and by the words in their name.
const SET_COND = (() => {
  const ar = NORM("COALESCE(p.name_ar,'')");
  const word = `((' ' || ${ar} || ' ') LIKE '% طقم %' OR (' ' || ${ar} || ' ') LIKE '% اطقم %' OR (' ' || ${ar} || ' ') LIKE '% اطقم%')`;
  const notNames = ['اكسسوار', 'حلق', 'خاتم', 'سلسل', 'عقد', 'اسور', 'خلخال', 'مجوهر', 'مكياج', 'عطر', 'برفان', 'شنط', 'حقيب', 'محفظ', 'فرش', 'ملاي', 'مفرش', 'شاي', 'قهو', 'اواني', 'طبخ', 'مطبخ', 'بوكس', 'هديه', 'هدايا', 'نوم', 'بيجام', 'فستان', 'دريس', 'لانجري', 'لانجيري', 'عباي', 'اسدال', 'ترنج', 'ترينج'].map((w) => `${ar} NOT LIKE '%${w}%'`).join(' AND ');
  const notDepts = ['accessor', 'bag', 'perfume', 'cosm', 'makeup', 'skincare', 'beauty', 'jewel', 'home', 'gift', 'toy', 'lingerie', 'shoe', 'slipper'].map((w) => `LOWER(COALESCE(p.department,'')) NOT LIKE '%${w}%'`).join(' AND ');
  return `(${word} AND ${notNames} AND ${notDepts})`;
})();
const SUIT_COND = `(${SET_COND} OR (' ' || ${NORM("COALESCE(p.name_ar,'')")} || ' ') LIKE '% سوت %' OR (' ' || ${NORM("COALESCE(p.name_ar,'')")} || ' ') LIKE '% سوتات %' OR EXISTS (SELECT 1 FROM categories sc WHERE sc.id=p.category_id AND TRIM(sc.name_ar)='سوت'))`;
// Going-out / everyday dresses join the casual wear at the top of the default order, in their own type, so they take turns with the tops and bottoms
// instead of sitting behind them. Nightwear, lingerie and abayas never count (they keep their old place).
const DRESS_OUT_COND = (() => {
  const ar = NORM("COALESCE(p.name_ar,'')"); const en = "(' ' || LOWER(COALESCE(p.name_ar,'')) || ' ' || LOWER(COALESCE(p.name_en,'')) || ' ')";
  const isDress = `(COALESCE(p.moda_key,'')='dress' OR ${ar} LIKE '%فستان%' OR ${ar} LIKE '%فساتين%' OR ${ar} LIKE '%دريس%' OR ${en} LIKE '%dress%' OR ${en} LIKE '%gown%')`;
  const notThese = `${ar} NOT LIKE '%نوم%' AND ${ar} NOT LIKE '%بيجام%' AND ${ar} NOT LIKE '%لانجري%' AND ${ar} NOT LIKE '%لانجيري%' AND ${ar} NOT LIKE '%عباي%' AND ${ar} NOT LIKE '%ابايه%' AND ${en} NOT LIKE '%nightgown%' AND ${en} NOT LIKE '%pajama%' AND ${en} NOT LIKE '%lingerie%' AND ${en} NOT LIKE '%abaya%'`;
  return `(${isDress} AND ${notThese} AND NOT ${LINGERIE_RAW})`;
})();
// Evening / occasion dresses (سهرة، سواريه، زفاف، خطوبة، عروس، كوكتيل) come right AFTER the casual wear and everyday dresses, before abayas and everything else.
const EVENING_COND = (() => {
  const ar = NORM("COALESCE(p.name_ar,'')"); const en = "(' ' || LOWER(COALESCE(p.name_ar,'')) || ' ' || LOWER(COALESCE(p.name_en,'')) || ' ')";
  const words = ['سهر', 'سواري', 'زفاف', 'خطوب', 'عروس', 'كوكتيل', 'كتب كتاب', 'حفل'].map((w) => `${ar} LIKE '%${w}%'`).concat(['evening', 'soiree', 'soire ', 'wedding', 'bridal', 'cocktail', 'prom', 'party'].map((w) => `${en} LIKE '%${w}%'`)).join(' OR ');
  return `(${DRESS_OUT_COND} AND (${words}))`;
})();
const EVERYDAY_DRESS_COND = `(${DRESS_OUT_COND} AND NOT ${EVENING_COND})`;
let CASUAL_NOT_AND_HIT = '0';
const CASUAL_RAW = (() => {
  const ar = NORM("COALESCE(p.name_ar,'')"); const en = "(' ' || LOWER(COALESCE(p.name_ar,'')) || ' ' || LOWER(COALESCE(p.name_en,'')) || ' ')"; // shops often write the English name in either field
  const hit = `(${SUIT_COND} OR p.moda_key IN (${CASUAL_KEYS.map((k) => `'${k}'`).join(',')}) OR ${CASUAL_AR.map((w) => `${ar} LIKE '%${normText(w)}%'`).join(' OR ')} OR ${CASUAL_AR_WORD.map((w) => `(' ' || ${ar} || ' ') LIKE '% ${normText(w)} %'`).join(' OR ')} OR ${CASUAL_EN.map((w) => `${en} LIKE '%${w}%'`).join(' OR ')})`;
  const not = `${ar} NOT LIKE '%كوتشي%' AND ${ar} NOT LIKE '%كوتش%' AND ${ar} NOT LIKE '%حذاء%' AND ${ar} NOT LIKE '%احذيه%' AND ${ar} NOT LIKE '%جزمه%' AND ${ar} NOT LIKE '%جزم%' AND ${ar} NOT LIKE '%صندل%' AND ${ar} NOT LIKE '%شبشب%' AND ${ar} NOT LIKE '%سنيكر%' AND ${ar} NOT LIKE '%بوت%' AND ${ar} NOT LIKE '%كروكس%' AND ${ar} NOT LIKE '%شحاطه%' AND ${ar} NOT LIKE '%سليبر%' AND ${en} NOT LIKE '%sneaker%' AND ${en} NOT LIKE '%shoe%' AND ${ar} NOT LIKE '%نوم%' AND ${ar} NOT LIKE '%بيجام%' AND ${ar} NOT LIKE '%فستان%' AND ${ar} NOT LIKE '%دريس%' AND ${ar} NOT LIKE '%عباي%' AND ${ar} NOT LIKE '%ابايه%' AND ${ar} NOT LIKE '%جيبه%' AND ${CASUAL_EN.length ? NOT_CASUAL_EN.map((w) => `${en} NOT LIKE '%${w}%'`).join(' AND ') : '1'}`;
  CASUAL_NOT_AND_HIT = `(${not} AND (${hit} OR ${TRACKSUIT_COND}))`; // tracksuits are casual wear too (their own type in the rotation) // tracksuits are listed after the dresses and abayas
  return `(CASE WHEN (${CASUAL_NOT_AND_HIT} OR ${EVERYDAY_DRESS_COND}) THEN 0 WHEN ${EVENING_COND} THEN 1 ELSE 2 END)`;
})();

// Casual first, but not one kind on top and not the same order every visit: every casual TYPE (tops, bottoms, sweats, jackets, tracksuits, …) takes turns,
// then everything else (abayas, dresses, shoes…) takes turns per category in a shuffled order that changes daily (stable all day, so paging never repeats).
// Inside a type the featured / good-photo products come first. This is only the order of equals: text relevance, sold-out and demotions still rule.
const TYPE_RAW = (() => {
  const ar = NORM("COALESCE(p.name_ar,'')"); const en = "(' ' || LOWER(COALESCE(p.name_ar,'')) || ' ' || LOWER(COALESCE(p.name_en,'')) || ' ')";
  const has = (arW, enW) => `(${[...arW.map((w) => `${ar} LIKE '%${normText(w)}%'`), ...enW.map((w) => `${en} LIKE '%${w}%'`)].join(' OR ')})`;
  const byKey = (keys) => `p.moda_key IN (${keys.map((k) => `'${k}'`).join(',')})`;
  return `(CASE WHEN ${TRACKSUIT_COND} THEN 'trk' WHEN ${EVENING_COND} THEN 'evn' WHEN ${EVERYDAY_DRESS_COND} THEN 'drs' WHEN ${CASUAL_NOT_AND_HIT} THEN (CASE
    WHEN ${SUIT_COND} THEN 'sut'
    WHEN ${byKey(['tracksuit'])} OR ${has(['ترنج', 'ترينج'], ['tracksuit'])} THEN 'trk'
    WHEN ${byKey(['jacket'])} OR ${has(['جاكيت', 'جاكت'], ['jacket', 'bomber', 'puffer', 'parka', ' vest'])} OR ${has(['بالطو', 'بلطو', 'معطف'], ['coat'])} OR ${CASUAL_AR_WORD.map((w) => `(' ' || ${ar} || ' ') LIKE '% ${normText(w)} %'`).join(' OR ')} THEN 'jkt'
    WHEN ${byKey(['jeans', 'chinos', 'trousers', 'shorts', 'leggings', 'joggers', 'sport_bottom'])} OR ${has(['بنطلون', 'بناطيل', 'بنطال', 'جينز', 'شورت', 'جوجر', 'كارجو', 'ليجن'], [' pants', 'jeans', 'jogger', 'cargo', 'shorts', 'legging', 'denim', 'trouser'])} THEN 'btm'
    WHEN ${byKey(['hoodie', 'sweater', 'cardigan'])} OR ${has(['سويت', 'هودي', 'بلوفر', 'كارديجان', 'تيرتل'], ['hoodie', 'sweatshirt', 'sweater', 'cardigan', 'turtleneck'])} THEN 'swt'
    WHEN ${byKey(['shirt', 'blouse'])} OR ${has(['قميص', 'شيميز', 'شميز', 'شيمز'], ['shirt'])} THEN 'shr'
    ELSE 'top' END)
  ELSE 'c' || COALESCE(p.category_id, 0) END)`;
})();
// after the casual wear and the going-out dresses (which rank with it): abayas, then tracksuits, then everything else
const AFTER_CASUAL_RAW = (() => {
  const ar = NORM("COALESCE(p.name_ar,'')"); const en = "(' ' || LOWER(COALESCE(p.name_ar,'')) || ' ' || LOWER(COALESCE(p.name_en,'')) || ' ')";
  const abaya = `(${['عباي', 'عبايه', 'ابايه', 'ابايا'].map((w) => `${ar} LIKE '%${normText(w)}%'`).join(' OR ')} OR ${en} LIKE '%abaya%' OR ${en} LIKE '%abayah%')`;
  return `(CASE WHEN ${abaya} THEN 2 ELSE 4 END)`;
})();
const DAILY_HASH = () => `((p.id * 7919 + ${Math.floor(Date.now() / 86400000)}) * 2654435761 % 1000003)`;
const SHUFFLED_FAIRLY = () => `ROW_NUMBER() OVER (PARTITION BY ${TYPE_GROUP} ORDER BY p.featured DESC, ${WEAK_PHOTO} ASC, ${DAILY_HASH()}), ${DAILY_HASH()}`;

// العطور: صف مستقل في الرئيسية (بعد مستحضرات التجميل). بنعرفها بالقسم (perfumes…) أو باسم المنتج، لأن القسم القديم «عطور ومكياج» فيه الاتنين.
const PERFUME_WORDS = ['عطر', 'عطور', 'برفيوم', 'برفان', 'بارفان', 'بيرفيوم', 'بخور', 'perfume', 'parfum', 'cologne', 'eau de', 'body mist', 'بودي ميست', 'بودي سبراي'];
const PERFUME_HAS = (col) => `(${PERFUME_WORDS.map((w) => `${NORM(`COALESCE(${col},'')`)} LIKE '%${normText(w)}%'`).join(' OR ')})`;
const PERFUME_RAW = `(${PERFUME_HAS('p.name_ar')} OR LOWER(COALESCE(p.name_en,'')) LIKE '%perfume%' OR LOWER(COALESCE(p.name_en,'')) LIKE '%parfum%' OR LOWER(COALESCE(p.name_en,'')) LIKE '%eau de%')`;
// abayas + prayer dresses (إسدالات) share one shelf; an abaya filed in another women's section still belongs on the abayas shelf, not the women's one
const ABAYA_RAW = `(${['عباي', 'ابايه', 'ابايا', 'اسدال', 'إسدال'].map((w) => `${NORM("COALESCE(p.name_ar,'')")} LIKE '%${normText(w)}%'`).join(' OR ')} OR LOWER(COALESCE(p.name_en,'')) LIKE '%abaya%' OR LOWER(COALESCE(p.name_en,'')) LIKE '%prayer dress%' OR LOWER(COALESCE(p.name_en,'')) LIKE '%isdal%')`;

// Every question above is a chain of text comparisons per product: the answers are kept with the product (lib/product-ranks.js) instead of asked again on each request.
const RANK = rankedColumns({ shabka: SHABKA_RAW, bouquet: BOUQUET_RAW, lingerie: LINGERIE_RAW, perfume: PERFUME_RAW, abaya: ABAYA_RAW, casual: CASUAL_RAW, type_group: TYPE_RAW, after_casual: AFTER_CASUAL_RAW });
const SHABKA_COND = RANK.shabka; const LINGERIE_COND = RANK.lingerie; const PERFUME_NAME_COND = RANK.perfume; const ABAYA_NAME = RANK.abaya; const TYPE_GROUP = RANK.type_group;
const CASUAL_FIRST = `${RANK.casual} ASC`; const AFTER_CASUAL = `${RANK.after_casual} ASC`;
const DEMOTE_LAST = `${RANK.shabka} ASC, ${RANK.bouquet} ASC, ${RANK.lingerie} ASC`;

const AUD_DEPT = { men: 'men', women: 'women', kids: 'kids', boys: 'kids', girls: 'kids' };

/** Side-by-side comparison: up to 4 products with everything a shopper compares (price, material, colours, sizes in stock, store, rating). Public data only. */
r.get('/compare', h((req, res) => {
  const ids = [...new Set(String(req.query.ids || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 4);
  if (!ids.length) { cache(res, 30); return res.json({ items: [] }); }
  const rows = q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en FROM products p JOIN stores s ON s.id=p.store_id WHERE p.id IN (${ids.map(() => '?').join(',')}) AND p.status='active' AND s.status='active' AND s.hidden=0`, ids);
  const byId = new Map(rows.map((x) => [x.id, x]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean); // keep the order the shopper added them in
  const cards = serializeCards(ordered);
  const variants = ordered.length ? q.all(`SELECT product_id, size, stock FROM variants WHERE product_id IN (${ordered.map(() => '?').join(',')}) ORDER BY id`, ordered.map((x) => x.id)) : [];
  const items = cards.map((c, i) => {
    const p = ordered[i];
    const hay = ` ${normText(`${p.name_ar || ''} ${p.name_en || ''} ${p.description_ar || ''} ${p.description_en || ''}`)} `;
    const mats = MATERIALS.filter((m) => m.words.some((w) => hay.includes(normText(w)))).map((m) => ({ ar: m.ar, en: m.en }));
    const mine = variants.filter((v) => v.product_id === p.id);
    const inStock = [...new Set(mine.filter((v) => v.size && (!p.track_stock || v.stock > 0)).map((v) => v.size))];
    const declared = json(p.sizes_json, []).map(String);
    const sizes = mine.length ? inStock : declared;
    return {
      ...c,
      store: { slug: p.store_slug, name: bi(p, 'store_name') },
      material: p.material_ar ? { ar: p.material_ar, en: p.material_ar } : (mats[0] || null),
      colors: (c.colors || []).filter((x) => x && x.hex).slice(0, 12),
      sizes: sizes.slice(0, 20),
    };
  });
  cache(res, 30);
  res.json({ items });
}));

r.get('/search', h((req, res) => {
  fillRanks();
  const { q: term = '', department = '', store = '', sort = 'relevance', min, max, page = '1', sale, new: isNew, in_stock: inStock, rating, ids, sizes, colors } = req.query;
  const where = ["p.status='active'", "s.status='active'", 's.hidden=0']; const params = [];
  if (ids) {
    const list = String(ids).split(',').map(Number).filter(Boolean).slice(0, 100);
    if (!list.length) return res.json({ items: [], total: 0, page: 1, pages: 1, price: { min: 0, max: 0 }, facets: { departments: [], stores: [] } });
    where.push(`p.id IN (${list.map(() => '?').join(',')})`);
    params.push(...list);
  }
  // relevance + matching live in lib/search-text.js: words match at the start of a word, spellings / synonyms / typos are understood,
  // and if nothing matches strictly the search widens (descriptions, then "at least one word") instead of showing an empty page.
  // ?prefix=1: the page asks for it only after the strict search found nothing, so a half-typed word («ترن») finds the products that start with it
  // «كوتشي مقاس 42»: the size is a filter, not a word to look for in the names (see lib/typed-size.js)
  const money = term && !ids && !min && !max ? typedPrice(term) : null; // «فستان تحت 500» is a price filter in the same way
  const words = money ? money.rest : term;
  const typed = words && !ids && !sizes ? typedSize(words) : null;
  const plan = searchPlan(typed ? typed.rest : words, null, { prefix: req.query.prefix === '1' });
  const scoreSql = plan ? [plan.score] : []; const scoreParams = plan ? [...plan.scoreParams] : [];
  if (plan) { where.push(plan.where); params.push(...plan.params); }
  if (min) { where.push('p.price >= ?'); params.push(clampInt(min, 0, 1e7, 0)); }
  if (max) { where.push('p.price <= ?'); params.push(clampInt(max, 0, 1e7, 1e7)); }
  if (sale === '1') where.push(onSaleSql('p'));
  if (isNew) { const days = isNew === '1' ? 30 : [7, 30, 90].includes(Number(isNew)) ? Number(isNew) : 0; if (days) where.push(`(p.is_new=1 OR p.created_at >= datetime('now','-${days} days'))`); }
  if (inStock === '1') where.push('(p.track_stock=0 OR p.stock>0)');
  if (rating === '1' || rating === '4') where.push('p.rating >= 4');
  else if (rating === '3') where.push('p.rating >= 3');
  const discMin = [20, 30, 50, 70].includes(Number(req.query.discount)) ? Number(req.query.discount) : 0;
  if (discMin) { where.push('(p.compare_at_price IS NOT NULL AND p.compare_at_price > p.price AND (p.compare_at_price - p.price) * 100.0 / p.compare_at_price >= ?)'); params.push(discMin); }
  if (req.query.same_day === '1') { const sd = sameDaySql(); where.push(sd.sql); params.push(...sd.params); }
  // facets (counts per department / per store) are computed with every filter EXCEPT their own
  const rawCat = String(req.query.category || '').slice(0, 60);
  const KN = loadModaKnowledge();
  const typeKey = /^[a-z_]{2,30}$/.test(rawCat) && KN.items.has(rawCat) && !KN.items.get(rawCat).virtual ? rawCat : ''; // نوع المنتج (قميص/جينز…) أو اسم مجموعة قديمة
  const catKey = typeKey ? '' : normText(rawCat);
  const catClause = catKey ? `EXISTS (SELECT 1 FROM categories c WHERE c.id=p.category_id AND ${NORM('c.name_ar')}=?)` : null;
  const baseWhere = [...where]; const baseParams = [...params];
  if (catClause) { baseWhere.push(catClause); baseParams.push(catKey); } // department / store counts respect the chosen category
  const deptSlug = (() => { const raw = storedSlug(String(department)).replace(/[^a-z0-9_]/g, ''); return department && !(raw && q.get('SELECT 1 FROM departments WHERE slug=? AND active=1', [raw])) ? (resolveAlias(db, department) || raw) : raw; })();
  // an old link to a section that became a filter («قمصان» → «بلوزات وتيشيرتات وقمصان» + النوع: قميص) still opens exactly those products
  let moved = department && String(department) !== deptSlug ? movedSection(db, department) : null;
  // ?kind=pajama (the page /c/<section>/<kind>): the filter it stands for
  const kindAsked = !moved && deptSlug && req.query.kind ? kindPages(deptSlug).find((k) => k.v === String(req.query.kind)) : null;
  if (kindAsked) moved = { department: deptSlug, attrs: { [kindAsked.key]: kindAsked.v }, audience: null };
  // «تصميمات جاهزة» (باكدج كتب الكتاب، مروحة اليد…) قسم مستقل: بيظهر في صفحته بس، مش في العروض ولا في تصفّح باقي الأقسام.
  // البحث بالكلمة (زي «باكدج») لسه بيلاقيها، إلا لو العروض.
  if (!ids && !deptSlug.startsWith('ready_designs') && (!String(term).trim() || sale === '1')) {
    const readyIds = deptSubtree('ready_designs').filter((x) => x === 'ready_designs' || deptAncestors(x).includes('ready_designs'));
    if (readyIds.length) {
      const notReady = `(p.department IS NULL OR p.department NOT IN (${readyIds.map((x) => `'${String(x).replace(/[^a-z0-9_]/g, '')}'`).join(',')}))`;
      where.push(notReady); baseWhere.push(notReady);
    }
  }
  const storeSlug = String(store).replace(/[^a-z0-9_-]/gi, '');
  const facetFrom = (extra, extraParams) => ({ sql: `FROM products p JOIN stores s ON s.id=p.store_id WHERE ${[...baseWhere, ...extra].join(' AND ')}`, params: [...baseParams, ...extraParams] });
  const deptList = deptSlug ? deptSubtree(deptSlug) : [];
  let deptIn = `p.department IN (${deptList.map(() => '?').join(',') || "''"})`; let deptParams = deptList;
  if (deptSlug === 'kids') {
    // The main kids shelf also catches products whose audience is known but whose department was left wrong or blank.
    deptIn = `(p.department IN (${deptList.map(() => '?').join(',')}) OR p.audience IN ('kids','boys','girls'))`;
    deptParams = deptList;
  } else if (deptSlug === 'kids_baby' || deptSlug === 'kids_newborn') {
    const kidList = deptSubtree('kids');
    const isNewborn = deptSlug === 'kids_newborn';
    const ageSizes = isNewborn ? newbornSizes(distinctSizeRows()) : babySizes(distinctSizeRows());
    const words = isNewborn ? NEWBORN_WORDS : BABY_WORDS;
    const audienceKid = `(p.department IN (${kidList.map(() => '?').join(',')}) OR (p.audience IN ('kids','boys','girls') AND p.department NOT LIKE 'women%' AND p.department NOT LIKE 'men%' AND p.department NOT LIKE 'beauty%'))`;
    // Baby/newborn by size: has a baby size AND no size for children of 3+ (a 2Y-6Y suit is a kids product, not babywear).
    const older = olderKidSizes(distinctSizeRows());
    const sizeParams = ageSizes.length ? [...ageSizes, ...older] : []; // no baby sizes in the catalog → no size clause, so no placeholders either
    const sizeMatch = ageSizes.length ? `(EXISTS (SELECT 1 FROM variants bv WHERE bv.product_id=p.id AND (p.track_stock=0 OR bv.stock>0) AND bv.size IN (${ageSizes.map(() => '?').join(',')}))${older.length ? ` AND NOT EXISTS (SELECT 1 FROM variants ov WHERE ov.product_id=p.id AND ov.size IN (${older.map(() => '?').join(',')}))` : ''})` : '0=1';
    const wordMatch = words.map(() => '(p.name_ar LIKE ? OR p.name_en LIKE ? OR p.description_ar LIKE ? OR p.description_en LIKE ?)').join(' OR ');
    const assigned = isNewborn
      ? `(p.department IN (${deptList.map(() => '?').join(',')}) AND (${sizeMatch} OR ${wordMatch}))`
      : `p.department IN (${deptList.map(() => '?').join(',')})`;
    // a «سلوبيت» (romper) is babywear even when the store filed it under its own custom section with no kids audience
    const romper = !isNewborn ? " OR ((p.name_ar LIKE '%سلوبيت%' OR p.name_ar LIKE '%سالوبيت%') AND p.department NOT LIKE 'women%' AND p.department NOT LIKE 'men%' AND p.department NOT LIKE 'beauty%')" : " OR ((p.name_ar LIKE '%نيو بورن%' OR p.name_ar LIKE '%نيوبورن%' OR p.name_ar LIKE '%مواليد%') AND p.department NOT LIKE 'women%' AND p.department NOT LIKE 'men%' AND p.department NOT LIKE 'beauty%')";
    // حديثي الولادة بيشمل كمان لبس ومستلزمات الرضع (age=baby من خصائص المحل) اللي بتنفع للمولود: سالوبيت/بودي/جوانب سرير/بطانية/شيلة/جراب رضاعة... مش العربيات والمشايات والكراسي والمرجيحة
    const NB_ESSENTIAL = ['سالوبيت', 'سلوبيت', 'بودي', 'جوانب سرير', 'بطانيه', 'بطانية', 'شيلة', 'شيله', 'جراب', 'بيبرونه', 'بيبرونة', 'مسند حمام', 'لفافه', 'لفافة'];
    const NB_GEAR = ['عربية', 'عربيه', 'مشاية', 'مشايه', 'مرجيح', 'بونسر', 'هزاز', 'كرسي', 'كرسيت', 'كاديلو', 'شنطة', 'شنطه', 'G baby', 'G-baby'];
    const essentials = isNewborn ? ` OR (p.department IN (${kidList.map(() => '?').join(',')}) AND EXISTS (SELECT 1 FROM json_each(p.attrs_json, '$.age') na WHERE na.value IN ('baby','newborn')) AND (${NB_ESSENTIAL.map(() => 'p.name_ar LIKE ?').join(' OR ')}) AND NOT (${NB_GEAR.map(() => 'p.name_ar LIKE ?').join(' OR ')}))` : '';
    deptIn = `(${assigned} OR (${audienceKid} AND (${sizeMatch} OR ${wordMatch}))${romper}${essentials})`;
    deptParams = [
      ...deptList, ...(!isNewborn ? [] : [...sizeParams, ...words.flatMap((w) => [`%${w}%`, `%${w}%`, `%${w}%`, `%${w}%`])]),
      ...kidList, ...sizeParams, ...words.flatMap((w) => [`%${w}%`, `%${w}%`, `%${w}%`, `%${w}%`]),
      ...(isNewborn ? [...kidList, ...NB_ESSENTIAL.map((w) => `%${w}%`), ...NB_GEAR.map((w) => `%${w}%`)] : []),
    ];
  }
  if (moved && !kindAsked && (moved.audience || Object.keys(moved.attrs).length)) { // nothing of that kind right now: show the whole section rather than an empty page
    const w = Object.keys(moved.attrs).map((k) => `json_extract(p.attrs_json, '$.' || ?)=?`); const v = Object.entries(moved.attrs).flat();
    if (moved.audience) { w.push('p.audience IN (?,\'unisex\')'); v.push(moved.audience); }
    if (!q.val(`SELECT 1 FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND ${deptIn} AND ${w.join(' AND ')} LIMIT 1`, [...deptParams, ...v])) moved = { ...moved, attrs: {}, audience: null };
  }
  if (deptSlug) { where.push(deptIn); params.push(...deptParams); }
  if (storeSlug) { where.push('s.slug=?'); params.push(storeSlug); }
  const preAud = { where: [...where], params: [...params] }; // the audience facet ignores its own filter
  const wantAud = String(req.query.audience || moved?.audience || '');
  const audKey = AUDIENCE_KEYS.has(wantAud) ? wantAud : '';
  if (audKey) {
    // "رجالي" = every product made for men, whatever its department (shoes, jalabiya, accessories…), plus unisex ones;
    // old products with no audience yet fall back to their department.
    const g = AUD_GROUP[audKey];
    const audDepts = deptSubtree(AUD_DEPT[audKey] || '_none');
    where.push(`(p.audience IN (${g.map(() => '?').join(',')}) OR (p.audience IS NULL AND p.department IN (${audDepts.map(() => '?').join(',')})))`);
    params.push(...g, ...audDepts);
  }
  const noCat = { where: [...where], params: [...params] }; // the category / type facet ignores its own filter
  if (catClause) { where.push(catClause); params.push(catKey); }
  if (typeKey) { where.push('p.moda_key=?'); params.push(typeKey); }
  const preMat = { where: [...where], params: [...params] }; // facet الخامة بتتجاهل فلتر الخامة نفسه
  const matList = String(req.query.material || '').split(',').filter((k) => MATERIAL_KEYS.has(k)).slice(0, 6);
  if (matList.length) {
    const cs = matList.map((k) => matCond(MATERIALS.find((m) => m.key === k)));
    where.push(`(${cs.map((c) => c.sql).join(' OR ')})`); params.push(...cs.flatMap((c) => c.params));
  }
  // product-type filters (material, fit, fabric, finish...): defined per department, chosen as ?a_<key>=v1,v2
  const attrDefs = deptSlug ? deptAttrDefs(deptSlug) : [];
  const attrCond = (d, vals) => ({ sql: `EXISTS (SELECT 1 FROM json_each(p.attrs_json, '$.${d.key}') j WHERE ${d.type === 'text' ? 'LOWER(j.value)' : 'j.value'} IN (${vals.map(() => '?').join(',')}))`, params: d.type === 'text' ? vals.map((v) => v.toLowerCase()) : vals });
  const attrSel = new Map();
  for (const d of attrDefs) {
    const allowed = d.type === 'text' ? null : new Set(d.options.map((x) => x.v));
    const vals = String(req.query[`a_${d.key}`] || moved?.attrs[d.key] || '').split(',').map((x) => x.trim().slice(0, 40)).filter((x) => x && (!allowed || allowed.has(x))).slice(0, 8);
    if (vals.length) attrSel.set(d.key, vals);
  }
  const preAttr = { where: [...where], params: [...params] };
  for (const d of attrDefs) if (attrSel.has(d.key)) { const c = attrCond(d, attrSel.get(d.key)); where.push(c.sql); params.push(...c.params); }
  if (money) {
    const clause = 'p.price >= ? AND p.price <= ?';
    // nothing at that price: the closest products beat an empty page
    money.applied = Boolean(q.get(`SELECT 1 AS ok FROM products p JOIN stores s ON s.id=p.store_id WHERE ${[...where, clause].join(' AND ')} LIMIT 1`, [...params, money.min, money.max]));
    if (money.applied) { where.push(clause); params.push(money.min, money.max); }
  }
  const preVariant = { where: [...where], params: [...params] }; // facets for size/colour ignore their own filter
  let typedUsed = null;
  if (sizes || typed) {
    const list = (typed ? typed.sizes : String(sizes).split(',')).map((x) => x.trim()).filter(Boolean).slice(0, 12);
    if (list.length) {
      // the chosen labels (an age bucket, a canonical size, or an old raw spelling) → every raw spelling they cover: 10Y / 10y / ١٠ are one size; ages match by range
      const { kidSizes, anySizes } = sizeFilterSets(list, distinctSizeRows()); const kidList = deptSubtree('kids');
      const parts = []; const sp = [];
      if (anySizes.length) { parts.push(`v.size IN (${anySizes.map(() => '?').join(',')})`); sp.push(...anySizes); }
      if (kidSizes.length) { parts.push(`(p.department IN (${kidList.map(() => '?').join(',')}) AND v.size IN (${kidSizes.map(() => '?').join(',')}))`); sp.push(...kidList, ...kidSizes); }
      // a baby product (its «الفئة العمرية» is 0–2 years) whose shop never typed a size is shown under the baby age chips rather than hidden
      const babyChip = list.some((v) => AGE_BUCKETS.some((b) => b.label === v && b.from < 24));
      const newbornChip = list.some((v) => AGE_BUCKETS.some((b) => b.label === v && b.from < 3)); // the newborn chip also lists unsized products filed under «حديثي الولادة»
      const textIds = textAgeProducts().filter((t) => kidSizes.includes(t.label)).map((t) => t.pid); // age named only in the name / description
      const textSql = textIds.length ? ` OR p.id IN (${textIds.map(() => '?').join(',')})` : '';
      const noSize = babyChip ? " OR ((EXISTS (SELECT 1 FROM json_each(p.attrs_json, '$.age') aj WHERE aj.value='baby')" + (newbornChip ? " OR p.department='kids_newborn'" : '') + ") AND NOT EXISTS (SELECT 1 FROM variants nv WHERE nv.product_id=p.id AND nv.size IS NOT NULL AND nv.size<>'') AND EXISTS (SELECT 1 FROM variants sv WHERE sv.product_id=p.id AND (p.track_stock=0 OR sv.stock>0)))" : '';
      const sizeClause = parts.length || noSize || textSql ? `(${parts.length ? `EXISTS (SELECT 1 FROM variants v WHERE v.product_id=p.id AND (p.track_stock=0 OR v.stock>0) AND (${parts.join(' OR ')}))` : '0=1'}${noSize}${textSql})` : '0=1'; sp.push(...textIds);
      // a typed size nobody has in stock is dropped: the same products without it beat an empty page
      const any = !typed || q.get(`SELECT 1 AS ok FROM products p JOIN stores s ON s.id=p.store_id WHERE ${[...where, sizeClause].join(' AND ')} LIMIT 1`, [...params, ...sp]);
      if (any) { where.push(sizeClause); params.push(...sp); if (typed) typedUsed = typed.sizes[0]; }
    }
  }
  if (colors) {
    const list = String(colors).split(',').map((x) => x.trim().toUpperCase()).filter((x) => /^#[0-9A-F]{3,8}$/.test(x)).slice(0, 12);
    if (list.length) { where.push(`EXISTS (SELECT 1 FROM variants v WHERE v.product_id=p.id AND (p.track_stock=0 OR v.stock>0) AND UPPER(v.color) IN (${list.map(() => '?').join(',')}))`); params.push(...list); }
  }
  const rel = scoreSql.length ? `(${scoreSql.join(' + ')}) DESC, ` : '';
  const orderParams = [];
  // inside رجالي / حريمي the products marked «للجنسين» come after the ones made for that audience (a men's tracksuit filed as unisex must not sit among the women's)
  const forOneGender = ['men', 'women'].includes(audKey) || ['men', 'women'].includes(deptSlug);
  const unisexLast = forOneGender ? "(CASE WHEN p.audience='unisex' THEN 1 ELSE 0 END) ASC, " : '';
  const order = {
    relevance: `${rel}${DEMOTE_LAST}, ${CASUAL_FIRST}, ${AFTER_CASUAL}, ${unisexLast}${SHUFFLED_FAIRLY()}, p.sold_count DESC, p.id DESC`, price_asc: 'p.price ASC', price_desc: 'p.price DESC', newest: `${DEMOTE_LAST}, p.created_at DESC`, best: `${DEMOTE_LAST}, p.sold_count DESC`,
    discount: '(1.0*p.price/COALESCE(p.compare_at_price,p.price)) ASC, p.sold_count DESC', rating: 'p.rating DESC, p.rating_count DESC, p.sold_count DESC',
  }[sort] || `${DEMOTE_LAST}, p.sold_count DESC`;
  if (sort === 'relevance' || !['price_asc', 'price_desc', 'newest', 'best', 'discount', 'rating'].includes(sort)) orderParams.push(...scoreParams);
  const limit = ids ? 100 : 24; const pg = clampInt(page, 1, 1000, 1);
  const from = `FROM products p JOIN stores s ON s.id=p.store_id WHERE ${where.join(' AND ')}`;
  const total = q.val(`SELECT COUNT(*) ${from}`, params);
  const rows = q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en ${from} ORDER BY ${SOLD_OUT_LAST}, ${order} LIMIT ? OFFSET ?`, [...params, ...orderParams, limit, (pg - 1) * limit]);
  const items = serializeCards(rows).map((c, i) => ({ ...c, store: { slug: rows[i].store_slug, name: bi(rows[i], 'store_name') } }));
  const price = q.get(`SELECT MIN(p.price) AS min, MAX(p.price) AS max ${from}`, params);
  const fd = facetFrom(storeSlug ? ['s.slug=?'] : [], storeSlug ? [storeSlug] : []);
  // inside رجالي / حريمي / أطفال the section counts only count that audience's products (its sections + its shoes, bags…)
  const audFacet = { sql: '', params: [] };
  if (audKey) {
    const g = AUD_GROUP[audKey]; const ad = deptSubtree(AUD_DEPT[audKey] || '_none');
    audFacet.sql = ` AND (p.audience IN (${g.map(() => '?').join(',')}) OR (p.audience IS NULL AND p.department IN (${ad.map(() => '?').join(',')})))`;
    audFacet.params = [...g, ...ad];
  }
  const deptRows = q.all(`SELECT p.department AS slug, COUNT(*) AS n ${fd.sql}${audFacet.sql} AND p.department IS NOT NULL GROUP BY p.department`, [...fd.params, ...audFacet.params]);
  const deptRoll = new Map();
  for (const d of deptRows) for (const sl of [d.slug, ...deptAncestors(d.slug)]) deptRoll.set(sl, (deptRoll.get(sl) || 0) + d.n); // الأب بيعد منتجات اللي تحته
  const departments = [...deptRoll].map(([slug, n]) => ({ slug, n }));
  const fs2 = facetFrom(deptSlug ? [deptIn] : [], deptSlug ? deptParams : []);
  const stores = q.all(`SELECT s.slug AS slug, s.name_ar AS name_ar, s.name_en AS name_en, COUNT(*) AS n ${fs2.sql} GROUP BY s.id ORDER BY n DESC LIMIT 12`, fs2.params)
    .map((x) => ({ slug: x.slug, name: { ar: x.name_ar, en: x.name_en }, n: x.n }));
  const audiences = q.all(`SELECT p.audience AS key, COUNT(*) AS n FROM products p JOIN stores s ON s.id=p.store_id WHERE ${preAud.where.join(' AND ')} AND p.audience IS NOT NULL GROUP BY p.audience ORDER BY n DESC`, preAud.params);
  const typeRows = q.all(`SELECT p.moda_key AS key, COUNT(*) AS n FROM products p JOIN stores s ON s.id=p.store_id WHERE ${noCat.where.join(' AND ')} AND p.moda_key IS NOT NULL GROUP BY p.moda_key ORDER BY n DESC LIMIT 16`, noCat.params);
  const typeFacet = typeRows.filter((t) => KN.items.get(t.key)).map((t) => {
    const top = q.get(`SELECT p.* FROM products p JOIN stores s ON s.id=p.store_id WHERE ${noCat.where.join(' AND ')} AND p.moda_key=? ORDER BY p.featured DESC, p.sold_count DESC LIMIT 1`, [...noCat.params, t.key]);
    const ar = String(KN.items.get(t.key).ar).replace(/\s*\(.*?\)\s*/g, '').split(' / ')[0].trim();
    return { key: t.key, name: { ar, en: ar }, n: t.n, image: top ? serializeCards([top])[0]?.image || null : null };
  });
  const catRows = q.all(`SELECT c.name_ar AS name_ar, c.name_en AS name_en, COUNT(*) AS n FROM products p JOIN stores s ON s.id=p.store_id JOIN categories c ON c.id=p.category_id WHERE ${noCat.where.join(' AND ')} GROUP BY ${NORM('c.name_ar')} ORDER BY n DESC LIMIT 14`, noCat.params);
  const legacyCategories = catRows.map((c) => {
    const top = q.get(`SELECT p.* FROM products p JOIN stores s ON s.id=p.store_id JOIN categories c ON c.id=p.category_id WHERE ${noCat.where.join(' AND ')} AND ${NORM('c.name_ar')}=? ORDER BY p.featured DESC, p.sold_count DESC LIMIT 1`, [...noCat.params, normText(c.name_ar)]);
    return { key: normText(c.name_ar), name: { ar: c.name_ar, en: c.name_en || c.name_ar }, n: c.n, image: top ? serializeCards([top])[0]?.image || null : null };
  });
  const categories = typeFacet.length >= 1 || typeKey ? typeFacet : legacyCategories; // أنواع المنتجات لما تكون متاحة، وإلا مجموعات المحلات القديمة
  const fromV = `FROM products p JOIN stores s ON s.id=p.store_id WHERE ${preVariant.where.join(' AND ')}`;
  const sizeOrder = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'One size', 'Free size'];
  // one entry per canonical size (10Y / 10y / ١٠ are one), and kids' ages as age buckets (سنة لسنتين، 2-4 سنين…)
  const kidDepts = deptSubtree('kids');
  // baby products whose shop never typed a size count under the baby age chips too (the filter lists them there)
  const babyNoSize = q.all(`SELECT DISTINCT p.id AS pid FROM products p JOIN stores s ON s.id=p.store_id WHERE ${preVariant.where.join(' AND ')} AND EXISTS (SELECT 1 FROM json_each(p.attrs_json, '$.age') aj WHERE aj.value='baby') AND NOT EXISTS (SELECT 1 FROM variants nv WHERE nv.product_id=p.id AND nv.size IS NOT NULL AND nv.size<>'') AND EXISTS (SELECT 1 FROM variants sv WHERE sv.product_id=p.id AND (p.track_stock=0 OR sv.stock>0)) LIMIT 5000`, preVariant.params).map((r) => ({ size: '0-23 شهور', pid: r.pid, kid: 1, shoe: 0 }));
  const textAge = textAgeProducts(); // ages named only in the text: add them to the chips, inside this search's scope
  const textInScope = textAge.length ? new Set(q.all(`SELECT DISTINCT p.id AS pid FROM products p JOIN stores s ON s.id=p.store_id WHERE ${preVariant.where.join(' AND ')} LIMIT 20000`, preVariant.params).map((r) => r.pid)) : new Set();
  const textRowsF = textAge.filter((t) => textInScope.has(t.pid)).map((t) => ({ size: t.label, pid: t.pid, kid: 1, shoe: 0 }));
  const facetSizes = sizeFacets([...(q.all(`SELECT DISTINCT v.size AS size, p.id AS pid, CASE WHEN p.department IN (${kidDepts.map(() => '?').join(',') || "''"}) THEN 1 ELSE 0 END AS kid, CASE WHEN p.department LIKE '%shoes%' THEN 1 ELSE 0 END AS shoe FROM variants v JOIN products p ON p.id=v.product_id JOIN stores s ON s.id=p.store_id WHERE ${preVariant.where.join(' AND ')} AND (p.track_stock=0 OR v.stock>0) AND v.size IS NOT NULL AND v.size<>'' LIMIT 60000`, [...kidDepts, ...preVariant.params])), ...babyNoSize, ...textRowsF]).slice(0, 60);
  const colorMap = new Map();
  for (const row of q.all(`SELECT p.colors_json AS cj ${fromV} LIMIT 600`, preVariant.params)) {
    for (const c of json(row.cj, [])) { const hex = String(c.hex || '').toUpperCase(); if (hex) { const e = colorMap.get(hex) || { hex, name: c.name_ar || c.name || null, n: 0 }; e.n++; colorMap.set(hex, e); } }
  }
  const facetColors = [...colorMap.values()].sort((a, b) => b.n - a.n).slice(0, 16);
  // الخامات: عدد المنتجات لكل خامة (جوه نفس القسم والفئة) في استعلام واحد
  // The text of each product is normalised ONCE (materialised CTE) and then matched against every material word. Normalising it again for every word
  // made this single query take seconds on a big catalogue and froze the whole server while it ran. The answer is also kept 60 s (see memo).
  const matSums = MATERIALS.map((m, i) => ({ sql: `SUM(CASE WHEN (${m.words.map(() => 't LIKE ?').join(' OR ')}) THEN 1 ELSE 0 END) AS m${i}`, params: m.words.map((w) => `%${normText(w)}%`) }));
  const matSql = `WITH pt AS MATERIALIZED (SELECT ${MAT_TEXT()} AS t FROM products p JOIN stores s ON s.id=p.store_id WHERE ${preMat.where.join(' AND ')}) SELECT ${matSums.map((x) => x.sql).join(', ')} FROM pt`;
  const matParams = [...preMat.params, ...matSums.flatMap((x) => x.params)];
  const matRow = memo(`mat|${matSql}|${JSON.stringify(matParams)}`, 60_000, () => q.get(matSql, matParams)) || {};
    const materials = MATERIALS.map((m, i) => ({ key: m.key, name: { ar: m.ar, en: m.en }, n: Number(matRow[`m${i}`]) || 0 })).filter((m) => m.n > 0 || matList.includes(m.key)).sort((a, b) => b.n - a.n);
  // counts per option of every department filter; each one ignores its own selection but respects the others
  const attrFacets = attrDefs.map((d) => {
    const w = [...preAttr.where]; const pr = [...preAttr.params];
    for (const o of attrDefs) if (o.key !== d.key && attrSel.has(o.key)) { const c = attrCond(o, attrSel.get(o.key)); w.push(c.sql); pr.push(...c.params); }
    const rows = q.all(`SELECT j.value AS v, COUNT(DISTINCT p.id) AS n FROM products p JOIN stores s ON s.id=p.store_id, json_each(p.attrs_json, '$.${d.key}') j WHERE ${w.join(' AND ')} AND p.attrs_json IS NOT NULL GROUP BY j.value ORDER BY n DESC LIMIT 30`, pr);
    const byV = new Map(rows.map((r) => [String(r.v), r.n]));
    const options = d.type === 'text' ? rows.map((r) => ({ v: String(r.v), ar: String(r.v), en: String(r.v), n: r.n }))
      : d.options.map((o) => ({ ...o, n: byV.get(o.v) || 0 })).filter((o) => o.n > 0 || (attrSel.get(d.key) || []).includes(o.v));
    return { key: d.key, name: { ar: d.ar, en: d.en }, type: d.type, options, selected: attrSel.get(d.key) || [] };
  }).filter((f) => f.options.length);
  if (term && !ids && pg === 1 && !department && !store && !min && !max && !sale && !isNew && !inStock && !rating && !sizes && !colors && req.query.live !== '1' && req.query.prefix !== '1') logSearch(term, total > 0 && (!plan || plan.level <= 2));
  else if (term && !ids && pg === 1 && !department && !store && req.query.prefix === '1' && req.query.live !== '1' && total > 0) undoMiss(term); // plain text searches only; feeds admin → تحليلات السوق
  // "did you mean": when the words didn't match as typed (nothing, or only a loose match) offer the corrected spelling if it really finds products
  let didYouMean;
  if (term && !ids && plan && (plan.level >= 3 || total === 0)) {
    const fixed = typed || money ? null : suggestCorrection(term, searchLookups().vocab);
    if (fixed && fixed !== normText(String(term))) { const p2 = searchPlan(fixed); if (p2 && p2.level <= 2 && p2.count > 0) didYouMean = fixed; }
  }
  let matchedStore = null;
  if (term && !storeSlug && pg === 1) {
    try {
      const ms = matchStore(String(term), storesForModa());
      if (ms?.store) {
        matchedStore = {
          id: ms.store.id,
          slug: ms.store.slug,
          name: { ar: ms.store.name_ar, en: ms.store.name_en || ms.store.name_ar },
          logo: ms.store.logo || null,
          address: ms.store.address_ar || '',
          city: ms.store.city || '',
          phone: ms.store.phone || '',
          whatsapp: ms.store.whatsapp || '',
          map_url: ms.store.map_url || null,
        };
      }
    } catch (_) {}
  }
  cache(res, 20);
  res.json({ items, total, didYouMean, matchedStore, typedSize: typed ? { size: typed.sizes[0], applied: Boolean(typedUsed) } : undefined, typedPrice: money ? { min: money.min, max: money.max, applied: money.applied } : undefined, searchNote: typedNote(typed, Boolean(typedUsed), money), moved: moved || undefined, match: plan ? (plan.level === 1 ? 'exact' : plan.level === 2 ? 'wide' : 'partial') : undefined, page: pg, pages: Math.max(1, Math.ceil(total / limit)), price: { min: price?.min ?? 0, max: price?.max ?? 0 }, facets: { departments, stores, sizes: facetSizes, colors: facetColors, categories, audiences, materials, attrs: attrFacets } });
}));

/* ---------------------------------------------------------- visual search: "snap it, find it in Banha" */
const photoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });
const hits = new Map(); // ip -> [timestamps] (simple per-IP limit: 40 photos / hour)
r.get('/visual-search/types', h((_req, res) => { warmVisual(); res.json({ types: visualTypeOptions() }); })); // the page asks for this as it opens
const samePhoto = new Map(); // `ip:photo` → when: another type / section on the same photo is one search, not a new one

r.post('/visual-search', photoUpload.single('file'), h(async (req, res) => {
  const vs = visualSettings();
  if (!vs.enabled) throw new AppError(503, 'visual_disabled', 'Visual search is switched off.');
  const ip = req.ip || 'x'; const now = Date.now();
  if (!req.file) throw new AppError(422, 'validation_failed', 'Pick a photo.', { file: 'required' });
  const photoId = `${ip}:${photoKey(req.file.buffer)}`;
  const repeat = now - (samePhoto.get(photoId) || 0) < 15 * 60e3;
  if (repeat) checkRateLimit(`public:visual-repeat:${ip}`, { max: 150, windowMs: 3600e3, code: 'rate_limited', message: 'Too many searches, try again later.' });
  const recent = (hits.get(ip) || []).filter((t) => now - t < 86400e3);
  if (!repeat && (recent.length >= 120 || recent.filter((t) => now - t < 3600e3).length >= 40)) throw new AppError(429, 'rate_limited', 'Too many searches, try again later.');
  // free daily quota per visitor (0 = unlimited). Admin → النظام → البحث بالصورة.
  if (!repeat && vs.dailyFree && recent.filter((t) => t > new Date().setHours(0, 0, 0, 0)).length >= vs.dailyFree) throw new AppError(429, 'visual_quota', 'Daily free searches used up.');
  // a file the server cannot open (HEIC from some phones, a broken download): say so clearly, before counting it as a search
  try { await sharp(req.file.buffer).resize(8, 8, { fit: 'inside' }).toBuffer(); }
  catch { throw new AppError(422, 'photo_unreadable', 'This photo format cannot be opened. Take a screenshot of it and upload that.'); }
  // «حدّد القطعة» in the app: the marked part as "left,top,right,bottom" fractions; the phone sends the same photo again and the cut is made here
  let photo = req.file.buffer; let marked = false;
  const box = String(req.body?.box || '').split(',').map(Number);
  if (box.length === 4 && box.every((v) => v >= 0 && v <= 1) && box[2] - box[0] >= 0.05 && box[3] - box[1] >= 0.05) {
    const { data, info } = await sharp(photo).rotate().toBuffer({ resolveWithObject: true });
    const left = Math.min(info.width - 1, Math.floor(box[0] * info.width)), top = Math.min(info.height - 1, Math.floor(box[1] * info.height));
    photo = await sharp(data).extract({ left, top, width: Math.max(1, Math.min(info.width - left, Math.round((box[2] - box[0]) * info.width))), height: Math.max(1, Math.min(info.height - top, Math.round((box[3] - box[1]) * info.height))) }).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer();
    marked = true;
  }
  if (!repeat) { hits.set(ip, [...recent, now]); if (samePhoto.size > 2000) samePhoto.clear(); samePhoto.set(photoId, now); }
  const department = String(req.body?.department || '').replace(/[^a-z0-9_]/g, '');
  const type = String(req.body?.type || '').replace(/[^a-z0-9_]/g, ''); // optional: empty = detect the pieces automatically
  let found;
  let timer;
  const busy = new Promise((_, reject) => { timer = setTimeout(() => reject(new VisualProviderError('Visual search is busy, please try again in a moment.')), 25_000); timer.unref?.(); });
  try { found = await Promise.race([searchByImage(photo, { department, type, limit: 24, marked }), busy]); }
  catch (e) {
    if (e instanceof VisualProviderError) throw new AppError(e.status, e.code, e.message);
    throw new AppError(422, 'invalid_image', 'This file is not a supported image.');
  } finally { clearTimeout(timer); }
  // Only genuinely similar products are returned (quality gate in searchByImage); an empty result is a valid, honest answer.
  if (!repeat) logVisualSearch({ ip, model: found.model, department, groups: found.groups }); // demand log: what people look for and don't find
  const ids = [...new Set(found.groups.flatMap((g) => [...g.items, ...(g.similar || [])].map((x) => x.id)))];
  const byCard = new Map();
  if (ids.length) {
    const rows = q.all(
      `SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en FROM products p JOIN stores s ON s.id=p.store_id WHERE p.id IN (${ids.map(() => '?').join(',')})`, ids);
    const byId = new Map(rows.map((x) => [x.id, x]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
    serializeCards(ordered).forEach((c, i) => byCard.set(ordered[i].id, { ...c, store: { slug: ordered[i].store_slug, name: bi(ordered[i], 'store_name') } }));
  }
  const groups = found.groups.map((g) => ({ type: g.type, label: g.label, confidence: g.confidence, items: g.items.map((x) => byCard.get(x.id)).filter(Boolean), similar: (g.similar || []).map((x) => byCard.get(x.id)).filter(Boolean) }));
  const withItems = groups.filter((g) => g.items.length);
  const first = withItems[0] || groups[0];
  // `reliable` is false when only the colour model answered (it matches colours, not garment types): the page says so honestly
  res.json({ items: first?.items || [], total: withItems.reduce((n, g) => n + g.items.length, 0), groups, detected: found.detected, noMatch: withItems.length === 0, reliable: found.model !== 'color-v1', model: found.model, diag: found.diag });
}));

/** «مش شبه»: a shopper says a visual-search result does not match their photo. Only counted, never shown to other shoppers. */
r.post('/visual-feedback', h((req, res) => {
  const bucket = `public:visual-feedback:${req.ip}`;
  checkRateLimit(bucket, { max: 60, windowMs: 3600e3, record: false, code: 'rate_limited', message: 'Too many requests.' });
  const b = z.object({ product_id: z.coerce.number().int().positive(), model: z.string().trim().max(60).optional(), family: z.string().trim().max(40).optional() }).parse(req.body);
  if (!q.get('SELECT id FROM products WHERE id=?', [b.product_id])) throw notFound('Product');
  recordRateLimitHit(bucket);
  insert('visual_feedback', { product_id: b.product_id, model: b.model || null, family: b.family || null });
  res.status(201).json({ ok: true });
}));

/* Web Share Target: «Share → Twist» from Instagram / WhatsApp / the gallery (installed PWA, see manifest.webmanifest).
 * The shared photo is shrunk, kept in memory for 10 minutes and handed to /visual exactly once. Nothing is written to disk. */
const sharedPhotos = new Map(); // token -> { buf, at }
const SHARED_TTL = 600e3;
r.post('/share-target', photoUpload.single('photo'), h(async (req, res) => {
  let token = '';
  try {
    if (req.file) {
      const buf = await sharp(req.file.buffer).rotate().resize(1000, 1000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      for (const [k, v] of sharedPhotos) if (Date.now() - v.at > SHARED_TTL) sharedPhotos.delete(k);
      if (sharedPhotos.size >= 20) sharedPhotos.delete(sharedPhotos.keys().next().value);
      token = crypto.randomBytes(9).toString('base64url');
      sharedPhotos.set(token, { buf, at: Date.now() });
    }
  } catch { token = ''; }
  res.redirect(303, token ? `/visual?shared=${token}` : '/visual');
}));
r.get('/visual-search/shared/:token', h((req, res) => {
  const v = sharedPhotos.get(req.params.token);
  sharedPhotos.delete(req.params.token);
  if (!v || Date.now() - v.at > SHARED_TTL) throw notFound('This shared photo has expired.');
  res.set('Cache-Control', 'no-store').type('image/jpeg').send(v.buf);
}));

/* ---------------------------------------------------------- stylist chat ("تويلا") */
const chatHits = new Map();
const brainHits = new Map();
const curatorHits = new Map();
const understandHits = new Map();
// dept_parent/dept_grand/dept_name: تويلا بتعرف منها رجالي/حريمي/أطفال لو القسم نفسه مش واضح («بدل» تحت «رجالي»)
// the image-analysis facts table is created by the enrich script; until it has ever run the table does not exist, and every Twyla / smart-look request would fail
let aiFactsReady = false;
const ensureAiFactsTable = () => { if (aiFactsReady) return; q.run("CREATE TABLE IF NOT EXISTS product_ai_facts (product_id INTEGER PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE, facts_json TEXT NOT NULL, media_id INTEGER, model TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))"); aiFactsReady = true; };
export function modaCatalogRows() {
  ensureAiFactsTable();
  return q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en,
      COALESCE(c.name_ar || ' ' || c.name_en, '') AS cat_text,
      (SELECT t.tags_json FROM product_visual_tags t WHERE t.product_id=p.id) AS vtags_json,
      (SELECT f.facts_json FROM product_ai_facts f WHERE f.product_id=p.id) AS ai_json,
      (SELECT GROUP_CONCAT(DISTINCT v.size) FROM variants v WHERE v.product_id=p.id AND (p.track_stock=0 OR v.stock>0) AND v.size IS NOT NULL) AS size_list,
      (SELECT d.parent_slug FROM departments d WHERE d.slug=p.department) AS dept_parent, (SELECT d2.parent_slug FROM departments d JOIN departments d2 ON d2.slug=d.parent_slug WHERE d.slug=p.department) AS dept_grand, (SELECT d.name_ar FROM departments d WHERE d.slug=p.department) AS dept_name
    FROM products p JOIN stores s ON s.id=p.store_id LEFT JOIN categories c ON c.id=p.category_id
    WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND (p.track_stock=0 OR p.stock>0)
    ORDER BY p.featured DESC, p.sold_count DESC, p.id DESC LIMIT 5000`);
}
// تسخين: تحليل المنتجات أول مرة تقيل (ثواني)، فنعمله مرة عند التشغيل وكل 10 دقايق، والطلبات بتلاقيه جاهز في الكاش.
const warmModa = () => { try { enrichAllSoftly(modaCatalogRows(), loadModaKnowledge()).catch(() => { /* مش حرج */ }); } catch { /* مش حرج */ } };
setTimeout(warmModa, 4000).unref?.();
setInterval(warmModa, 10 * 60 * 1000).unref?.();
function modaClientResponse(result) {
  const base = { intent: result.intent === 'brain' ? 'chat' : result.intent || (result.state === 'chat' ? 'chat' : 'shop'), state: result.state, say: result.say, tips: result.tips || [], styleTips: result.styleTips || [], questions: result.questions || [], session: result.session, remember: result.remember || {}, storeCard: result.storeCard || null };
  if (!result.blocks) return { ...base, looks: [], total: 0, weatherSource: result.weatherSource || null, ...(result.rejected ? { rejected: result.rejected } : {}) };
  const cards = new Map(cardsByIds(result.blocks.tabs.flatMap((tab) => tab.items.map((item) => item.id))).map((card) => [card.id, card]));
  const tabs = result.blocks.tabs.map((tab) => ({
    id: tab.id, label: tab.label, subtotal: tab.id === 'search' ? null : tab.subtotal, // choices to pick from: adding their prices up means nothing
    items: tab.items.map((item) => {
      const card = cards.get(item.id);
      return card ? { ...item, card: { ...card, fitTip: item.fitTip || null, rec: item.rec || null } } : null;
    }).filter(Boolean),
  }));
  const looks = tabs.flatMap((tab) => tab.items.map((item) => ({ label: item.label, items: [item.card], pick: 0 })));
  const missingItems = result.blocks.tabs.flatMap((tab) => tab.missing.map((item) => ({
    key: item.payload?.key || item.key, label: item.label, material: item.payload?.material,
    button: item.button, hint: item.hint, tab: tab.label,
  })));
  return {
    ...base, intent: 'shop', looks, tabs, total: result.blocks.total, budget: result.blocks.budget,
    overBudget: result.blocks.over > 0, palette: result.blocks.palette.map((color) => color.ar),
    missing: result.missing.map((item) => item.label), missingItems,
    weatherSource: result.weatherSource || null,
    // نتيجة بحث (مش لوك): الواجهة تعرضها صف أفقي من غير إجمالي
    isSearch: result.blocks.tabs.length === 1 && result.blocks.tabs[0].id === 'search',
  };
}

// ستوري المحلات للصفحة الرئيسية: اللي لسه ما انتهاش (24 ساعة)، والتنضيف بيتم في الخلفية كل 10 دقايق
r.get('/stories', h((_req, res) => { res.set('Cache-Control', 'public, max-age=60'); res.json({ items: activeStories() }); }));
r.post('/stories/:id/:event(view|click)', h((req, res) => {
  checkRateLimit(`public:story:${req.ip}`, { max: 400, windowMs: 3600e3, code: 'rate_limited', message: 'Too many requests.' });
  bumpStory(Number(req.params.id), req.params.event === 'click' ? 'clicks' : 'views', `${req.ip}|${req.get('user-agent') || ''}`);
  res.status(204).end();
}));
const sweepStories = () => { expireStories().catch(() => { /* مش حرج */ }); };
setTimeout(sweepStories, 20000).unref?.();
setInterval(sweepStories, 10 * 60 * 1000).unref?.();

r.get('/stylist/prompts', h((_req, res) => { res.set('Cache-Control', 'public, max-age=60'); res.json(getModaPrompts()); }));

// Twila chat: a COMPLETE outfit (state full, a non-search tab with 2+ pieces, or a named look, and nothing missing) goes through the same independent reviewer as the product-page look.
// Plain searches ("show me a red hoodie": search tab / a single piece) and partial answers are left untouched. A tab that does not reach the bar is dropped; if none is left the shopper gets an honest chat reply, never a bad outfit.
function reviewChatOutfits(result, rows, { wanted = null } = {}) {
  const tabs = result?.blocks?.tabs;
  if (result?.state !== 'full' || !Array.isArray(tabs)) return { result, reviewed: 0 };
  const isOutfit = (t) => t.id !== 'search' && ((t.items || []).length >= 2 || (t.look && (t.items || []).length >= 1)) && !(t.missing || []).length; // a named look template counts as an outfit even with one piece (e.g. a lone dress)
  if (!tabs.some(isOutfit)) return { result, reviewed: 0 };
  const K = loadModaKnowledge();
  const byId = new Map(enrichModaRows(rows, K).map((x) => [x.id, x]));
  const month = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', month: 'numeric' }).format(new Date()));
  const vmap = new Map();
  const load = (ids) => { const need = [...new Set(ids)].filter((id) => !vmap.has(id)); if (!need.length) return; for (const id of need) vmap.set(id, []); for (const v of q.all(`SELECT id, product_id, color, size, stock FROM variants WHERE product_id IN (${need.map(() => '?').join(',')})`, need)) vmap.get(v.product_id).push(v); };
  const review = (pieces, audience = null) => { if (pieces.some((x) => !x)) return { ok: false, score: 0, reasons: ['piece_not_found'] }; load(pieces.map((x) => x.id)); const vg = visualGateConfig(); return reviewLook(pieces, { visual: vg.visual, visualObserve: vg.observe, audience: ['men', 'women', 'boys', 'girls', 'kids'].includes(audience) ? audience : null, wantedSizes: wanted, variantsOf: (id) => vmap.get(id) || [], seasonOf: (k) => K.kb?.seasonOf?.(k) || null, familyOf: (k) => K.items.get(k)?.family || null, month }); };
  const kept = []; const rejected = []; const softTabs = []; let reviewed = 0;
  let softNote = '';
  const recOf = (rv) => new Map((rv.child?.picks || []).map((x) => [x.id, { size: x.size, left: x.left, variantId: x.variantId }]));
  const buildTab = (t, v, pieces) => {
    const recs = recOf(v);
    const items = t.items.map((it, i) => ({ ...it, rec: recs.get(it.id) || null, alts: (it.alts || []).map((a) => { const alt = byId.get(a.id); if (!alt) return null; const p2 = [...pieces]; p2[i] = alt; const rv = review(p2, t.id); return rv.ok ? { ...a, rec: recOf(rv).get(a.id) || null } : null; }).filter(Boolean) }));
    return { ...t, items, __score: v.score };
  };
  for (const t of tabs) {
    if (!isOutfit(t)) { kept.push(t); continue; }
    reviewed += 1;
    const pieces = t.items.map((i) => byId.get(i.id));
    const v = review(pieces, t.id);
    if (!v.ok) { rejected.push({ tab: t.id, score: v.score, why: v.reasons.slice(0, 8) }); if (!v.hard && v.score >= SOFT_MIN_SCORE) softTabs.push({ t, v, pieces }); continue; }
    if (v.visual?.observed?.length) logSmartLook('visual_would_reject', null, { where: 'chat', reasons: v.visual.observed, missing: v.visual.missing.slice(0, 6) }); // shadow mode: seen, not hidden
    // swap options inside the tab must keep the whole outfit above the bar too
    kept.push(buildTab(t, v, pieces));
  }
  if (!kept.length && softTabs.length) { // nothing reached the bar, but some outfits fail only on soft details (missing colour tags…): show the best, honestly
    softTabs.sort((x, y) => y.v.score - x.v.score);
    const best = softTabs[0];
    kept.push({ ...buildTab(best.t, best.v, best.pieces), __soft: true });
    softNote = ' (ده أقرب طقم متاح دلوقتي، وبعض تفاصيل القطع زي اللون مش متسجلة كاملة)';
  }
  if (!rejected.length) return { result: { ...result, blocks: { ...result.blocks, tabs: kept } }, reviewed, scores: kept.map((t) => t.__score).filter((x) => x != null) };
  if (!kept.length && tabs.some((t) => (t.items || []).some((i) => isKidsPiece(byId.get(i.id))))) {
    // a child's full outfit did not reach the bar (e.g. no shoes in her age): never a dead end — show the single pieces that DO fit her age and are in stock, honestly as pieces
    const seen = new Set(); const items = [];
    for (const t of tabs) for (const it of t.items || []) {
      const piece = byId.get(it.id); if (!piece || seen.has(it.id) || !isKidsPiece(piece) || piece.notFashion || piece.typeConflict || piece.audienceConflict || piece.sizeConflict) continue;
      load([it.id]); const vs = vmap.get(it.id) || [];
      if (!variantAvailability(piece, vs).ok) continue;
      const g = childOutfitGate([piece], { variantsOf: () => vs }); if (!g || !g.ok) continue;
      seen.add(it.id); items.push({ ...it, alts: [], rec: g.picks?.[0] ? { size: g.picks[0].size, left: g.picks[0].left, variantId: g.picks[0].variantId } : null });
      if (items.length >= 6) break;
    }
    if (items.length) {
      const subtotal = items.reduce((n, i) => n + (Number(byId.get(i.id)?.price) || 0), 0);
      return { result: { ...result, state: 'full', blocks: { ...result.blocks, tabs: [{ id: 'search', label: 'قطع مناسبة لسنها', items, missing: [], subtotal }], total: subtotal, over: 0 }, missing: [], say: 'ملقيتش طقم كامل متناسق دلوقتي، بس دي قطع مناسبة لسنها ومتاحة. قولي أي قطعة تحبي أكمّل حواليها.' }, reviewed, rejected };
    }
  }
  if (!kept.length) {
    return { result: { ...result, state: 'chat', intent: 'chat', blocks: null, missing: [], relaxed: [], styleTips: [], tips: [], questions: [], say: 'مش لاقية دلوقتي طقم كامل متناسق ومتاح بالجودة اللي أرضاها ليك. قولي قطعة معينة تدوري عليها، أو غيّري الميزانية أو المناسبة وأجرب تاني.' }, reviewed, rejected };
  }
  const total = kept.reduce((s, t) => s + (Number(t.subtotal) || 0), 0);
  return { result: { ...result, ...(softNote ? { say: `${result.say || ''}${softNote}` } : {}), blocks: { ...result.blocks, tabs: kept, total } }, reviewed, rejected, scores: kept.map((t) => t.__score).filter((x) => x != null) };
}

r.post('/stylist', h(async (req, res) => {
  const st = stylistSettings();
  if (!st.enabled) throw new AppError(503, 'stylist_disabled', 'The stylist is switched off.');
  // محادثة طويلة ما تتحوّلش لخطأ تحقّق: نقصّ التاريخ لآخر 30 رسالة ونقصّ النص الطويل
  if (req.body && Array.isArray(req.body.messages)) {
    req.body.messages = req.body.messages.slice(-30).map((m) => (m && typeof m.content === 'string' ? { ...m, content: m.content.slice(0, 1200) } : m));
    while (req.body.messages.length > 1 && req.body.messages[0]?.role !== 'user') req.body.messages.shift();
  }
  const body = z.object({ messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(1200) })).min(1).max(30), image: z.string().max(950000).optional(), image2: z.string().max(950000).optional(), profile: z.record(z.string(), z.string().max(500)).optional(), session: z.record(z.string(), z.any()).optional(), answers: z.record(z.string(), z.any()).optional(), startLook: z.boolean().optional(), similar: z.boolean().optional(), lang: z.enum(['ar', 'en']).optional(), sizes: z.object({ top: z.string().max(12).optional(), bottom: z.string().max(12).optional(), shoes: z.string().max(12).optional() }).optional() }).parse(req.body);
  if (body.session && JSON.stringify(body.session).length > 8000) {
    // نشيل التقيل (قوائم العناصر الكبيرة) ونحتفظ بالتفضيلات بدل ما نرفض الرسالة
    for (const [k, v] of Object.entries(body.session)) if (JSON.stringify(v ?? null).length > 1500) delete body.session[k];
    if (JSON.stringify(body.session).length > 8000) body.session = undefined;
  }
  if (body.messages[body.messages.length - 1].role !== 'user') throw new AppError(422, 'validation_failed', 'Last message must be from the shopper.');
  const ip = req.ip || 'x'; const now = Date.now();
  const recent = (chatHits.get(ip) || []).filter((t) => now - t < 86400e3);
  if (recent.length >= 200 || recent.filter((t) => now - t < 3600e3).length >= 40) throw new AppError(429, 'rate_limited', 'Too many messages, try again later.');
  if (st.dailyFree && recent.filter((t) => t > new Date().setHours(0, 0, 0, 0)).length >= st.dailyFree) throw new AppError(429, 'stylist_quota', 'Daily free messages used up.');
  chatHits.set(ip, [...recent, now]);
  // a signed-in shopper's wardrobe (what she/he really bought) lets Twila build looks around it
  const me = buyerFromReq(req); let profile = body.profile;
  if (me) {
    const owned = q.all("SELECT oi.name_ar, oi.color FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.buyer_id=? AND o.status='delivered' ORDER BY o.id DESC LIMIT 8", [me.id]);
    if (owned.length) profile = { ...(profile || {}), owns: owned.map((x) => [x.name_ar, x.color].filter(Boolean).join(' ')).join('، ').slice(0, 300), ...(me.name ? { name: me.name.split(' ')[0] } : {}) };
  }
  try {
    // Photos still use the vision-capable provider. Text chat uses the local, rule-based Twila engine and live shop inventory.
    const t0 = Date.now(); const lastText = body.messages[body.messages.length - 1]?.content || '';
    // photo analysis needs the vision provider (free quota / credits can run out): then Twila carries on from the shopper's WORDS instead of showing a red error
    let photoDown = false;
    if (body.image || body.image2) {
      try { const out = await runStylist(body.messages, { image: body.image, image2: body.image2, profile, session: body.session, answers: body.answers, similar: body.similar }); logStylist(lastText || '[photo]', out, Date.now() - t0, { photo: true }); return res.json(out); }
      catch (e) { if (e.code !== 'stylist_unavailable' || lastText.trim().length < 3) throw e; photoDown = true; }
    }
    const modaProfile = { ...(profile || {}) };
    const rows = modaCatalogRows();
    const messages = body.startLook
      ? [{ role: 'user', content: body.lang === 'en' ? 'I want a complete outfit' : 'رشحلي إطلالة كاملة' }]
      : body.messages;
    // موديل اللغة (لو متظبط) بيجاوب الأسئلة الحرة ويسأل — بحد يومي لكل عميل، وبعده المحرك بقواعده
    let brain = modaBrain();
    if (brain) {
      const cap = Number(process.env.MODA_BRAIN_DAILY ?? 40); const inner = brain;
      brain = async (a) => { const k = `${ip}`; const hits = (brainHits.get(k) || []).filter((t) => Date.now() - t < 86400e3); if (cap > 0 && hits.length >= cap) return null; brainHits.set(k, [...hits, Date.now()]); return inner(a); };
    }
    let curator = modaCurator();
    if (curator) {
      const cap = Number(process.env.MODA_CURATOR_DAILY ?? 30); const inner = curator;
      curator = async (a) => { const k = `${ip}`; const hits = (curatorHits.get(k) || []).filter((t) => Date.now() - t < 86400e3); if (cap > 0 && hits.length >= cap) return null; curatorHits.set(k, [...hits, Date.now()]); return inner(a); };
    }
    let understand = modaUnderstander();
    let verifier = modaVerifier();
    if (understand) {
      const cap = Number(process.env.MODA_UNDERSTAND_DAILY ?? 150); const inner = understand;
      understand = async (a) => { const k = `${ip}`; const hits = (understandHits.get(k) || []).filter((t) => Date.now() - t < 86400e3); if (cap > 0 && hits.length >= cap) return null; understandHits.set(k, [...hits, Date.now()]); return inner(a); };
    }
    const deadline = t0 + Number(process.env.MODA_REPLY_MS || 7000); // all the language-model steps of one reply together
    brain = withinBudget(brain, deadline); curator = withinBudget(curator, deadline); understand = withinBudget(understand, deadline); verifier = withinBudget(verifier, deadline);
    let result = await runModa(messages, { products: rows, profile: modaProfile, session: body.session, answers: body.answers, assistantName: stylistSettings().name, brain, curator, understand, verifier, offers: liveOffersForModa, stores: storesForModa, contact: contactFromEnv(), training: stylistTrainingSettings() });
    { const rv = reviewChatOutfits(result, rows, { wanted: body.sizes || null }); result = rv.rejected?.length ? { ...rv.result, rejected: rv.rejected.slice(0, 6).map((x) => ({ tab: x.tab, why: x.why })) } : rv.result; // `rejected`: reason codes only (no text), so a «مش لاقية» can be diagnosed from the outside
      if (rv.reviewed) logSmartLook(rv.rejected?.length ? 'chat_rejected' : 'chat_shown', null, { scores: rv.scores, rejected: rv.rejected }); /* no raw messages or personal data in telemetry */ }
    // شبكة إنقاذ: لو المحرك فشل («ملقتش» / «مش لاقية طقم»)، نبحث في الكتالوج نفسه بسن وجنس الطفل من المحادثة بدل ما نقول «مفيش»
    try { result = kidGuard(result, body.messages, enrichModaRows(rows, loadModaKnowledge())); } catch { /* guard is best-effort */ }
    if (modaFailed(result)) { try { const found = rescueSearch(body.messages, rows, { K: loadModaKnowledge() }); if (found) { result = rescueReply(found, loadModaKnowledge(), { session: result.session, parsed: result.parsed }); logSmartLook('chat_rescued', null, { n: found.hits.length }); } } catch { /* the rescue is best-effort */ } }
    try { result = careForReply(result, { text: lastText, products: enrichModaRows(rows, loadModaKnowledge()), K: loadModaKnowledge(), soldOut: (ids) => new Set(q.all(`SELECT product_id FROM variants WHERE product_id IN (${ids.map(() => '?').join(',')}) GROUP BY product_id HAVING MAX(stock)<=0`, ids).map((x) => x.product_id)), shownBefore: Array.isArray(body.session?.shown) ? body.session.shown.map(Number) : [], delivery: { cities: q.all("SELECT DISTINCT city FROM delivery_rates WHERE city<>'*'").map((r2) => r2.city), rate: resolveDeliveryRate } }); } catch (e) { console.error('[twyla] care step failed:', e.message); }
    if (photoDown && result?.say) result = { ...result, say: `مش قادرة أشوف الصورة دلوقتي، فهساعدك من كلامك. ${result.say}` };
    logStylist(body.startLook ? '[start look]' : lastText, result, Date.now() - t0);
    return res.json(modaClientResponse(result));
  }
  catch (e) { if (e.code === 'stylist_no_vision') throw new AppError(422, 'stylist_no_vision', 'Photos need the Anthropic provider.'); if (e.code === 'stylist_bad_image') throw new AppError(422, 'stylist_bad_image', 'Unsupported image.'); if (e.code === 'stylist_unavailable') throw new AppError(503, 'stylist_unavailable', 'The stylist is unavailable right now.'); throw e; }
}));

// «طقم كامل يكمّل القطعة دي» (اقتراح اختياري في صفحة المنتج): بنسأل محرك تويلا (قواعد بس، من غير موديل لغة) ونرد بالطقم
// لو ومعاه بس لو كامل ومتناسق (acceptSmartLook)؛ غير كده ok:false والواجهة تسكت. مفيش إجبار ولا قطعة عشوائية.
const smartLookCache = new Map();
// what the shopper does with a suggested look (removes / swaps a piece, asks for another look, adds it all) and why looks were rejected: the feedback loop for the quality bar
function logSmartLook(event, productId, data = {}) {
  try { q.run('INSERT INTO smart_look_events (product_id, event, data_json) VALUES (?,?,?)', [Number(productId) || null, String(event).slice(0, 24), JSON.stringify(data).slice(0, 1500)]); } catch { /* telemetry never breaks a page */ }
}
const smartLookEventHits = new Map();
r.post('/stylist/smart-look/event', h((req, res) => {
  const body = z.object({ productId: z.number().int().positive(), event: z.enum(['remove', 'restore', 'swap', 'another', 'add_all']), pieceId: z.number().int().positive().optional(), ids: z.array(z.number().int().positive()).max(12).optional() }).parse(req.body);
  const ip = req.ip || 'x'; const now = Date.now();
  const recent = (smartLookEventHits.get(ip) || []).filter((t) => now - t < 3600e3);
  if (recent.length >= 120) return res.status(204).end();
  smartLookEventHits.set(ip, [...recent, now]);
  logSmartLook(body.event, body.productId, { pieceId: body.pieceId, ids: body.ids });
  res.status(204).end();
}));
const smartLookHits = new Map();
r.post('/stylist/smart-look', h(async (req, res) => {
  const st = stylistSettings();
  if (!st.enabled) return res.json({ ok: false, reason: 'disabled' });
  const body = z.object({ productId: z.number().int().positive(), budget: z.number().positive().max(1e6).optional(), exclude: z.array(z.number().int().positive()).max(40).optional() }).parse(req.body);
  const ex = new Set(body.exclude || []); // «طقم تاني»: القطع اللي اتعرضت قبل كده ما بترجعش
  const ip = req.ip || 'x'; const now = Date.now();
  const recent = (smartLookHits.get(ip) || []).filter((t) => now - t < 3600e3);
  if (recent.length >= 60) throw new AppError(429, 'rate_limited', 'Too many requests, try again later.');
  smartLookHits.set(ip, [...recent, now]);
  const cacheKey = `${body.productId}:${body.budget || 0}`;
  // a cached look is only reused while every piece (picked or offered as a swap) is still buyable: active, in stock, and with at least one variant that has stock
  const stillBuyable = (out) => {
    if (!out?.ok) return true;
    const ids = [...new Set((out.looks || []).flatMap((l) => (l.items || []).map((i) => i.id)))];
    if (!ids.length) return true;
    const ph = ids.map(() => '?').join(',');
    const live = new Set(q.all(`SELECT p.id FROM products p JOIN stores s ON s.id=p.store_id WHERE p.id IN (${ph}) AND p.status='active' AND s.status='active' AND s.hidden=0 AND (p.track_stock=0 OR p.stock>0)`, ids).map((x) => x.id));
    if (live.size !== ids.length) return false;
    return !q.all(`SELECT v.product_id FROM variants v JOIN products p ON p.id=v.product_id WHERE v.product_id IN (${ph}) AND p.track_stock<>0 GROUP BY v.product_id HAVING SUM(CASE WHEN v.stock>0 THEN 1 ELSE 0 END)=0`, ids).length;
  };
  const hit0 = ex.size ? null : smartLookCache.get(cacheKey);
  const hit = hit0 && now - hit0.at < Number(process.env.SMARTLOOK_CACHE_MS ?? 10 * 60e3) && stillBuyable(hit0.out) ? hit0 : null;
  if (hit) return res.json(hit.out);
  const rows = modaCatalogRows();
  const enriched = enrichModaRows(rows, loadModaKnowledge());
  const anchor = enriched.find((x) => x.id === body.productId);
  const finish = (out) => { if (!ex.size) { if (smartLookCache.size > 500) smartLookCache.clear(); smartLookCache.set(cacheKey, { at: now, out }); } return res.json(out); };
  if (!anchor) return finish({ ok: false, reason: 'not_found' });
  const text = smartLookText(anchor);
  if (!text) return finish({ ok: false, reason: 'audience_unknown' });
  const visualCfg = visualGateConfig();
  const enforcedVisualReasons = visualCfg.visual === true ? null : new Set(Array.isArray(visualCfg.visual) ? visualCfg.visual : []);
  const byProductId = new Map(enriched.map((x) => [x.id, x]));
  const filteredRows = (ex.size ? rows.filter((x) => x.id === anchor.id || !ex.has(x.id)) : rows).filter((row) => {
    if (!visualCfg.visual || row.id === anchor.id) return true;
    const candidate = byProductId.get(row.id);
    if (!candidate) return true;
    const hard = visualOutfitCheck([anchor, candidate]).hard;
    return !hard.some((reason) => enforcedVisualReasons === null || enforcedVisualReasons.has(reason));
  });
  const result = await runModa([{ role: 'user', content: text }], { products: filteredRows, assistantName: st.name, offers: liveOffersForModa, stores: storesForModa, training: stylistTrainingSettings() });
  const verdict = acceptSmartLook(result, { anchorId: anchor.id, anchorKey: anchor.key, anchorFormal: isFormalAnchor(anchor), keyOf: (id) => enriched.find((x) => x.id === id)?.key, budget: body.budget || null, minPieces: Math.max(1, minimumPiecesForLook(anchor.key) - 1) });
  if (!verdict.ok) { logSmartLook('rejected', body.productId, { reason: verdict.reason }); return finish({ ok: false, reason: verdict.reason }); }
  // independent reviewer of the final outfit (anchor + pieces): real variant stock, data safety, quality score. Below the bar = nothing shown.
  const K = loadModaKnowledge();
  const monthNow = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', month: 'numeric' }).format(new Date()));
  const vmap = new Map();
  const loadVariants = (ids) => { const need = [...new Set(ids)].filter((id) => !vmap.has(id)); if (!need.length) return; for (const id of need) vmap.set(id, []); for (const v of q.all(`SELECT id, product_id, color, size, stock FROM variants WHERE product_id IN (${need.map(() => '?').join(',')})`, need)) vmap.get(v.product_id).push(v); };
  const reviewRows = (rows) => { loadVariants(rows.filter(Boolean).map((x) => x.id)); const vg = visualGateConfig(); return reviewLook(rows, { visual: vg.visual, visualObserve: vg.observe, heroKey: anchor?.key, audience: ['men', 'women', 'boys', 'girls', 'kids'].includes(anchor?.gender) ? anchor.gender : null, variantsOf: (id) => vmap.get(id) || [], seasonOf: (k) => K.kb?.seasonOf?.(k) || null, familyOf: (k) => K.items.get(k)?.family || null, month: monthNow }); };
  const pieceRows = verdict.ids.map((id) => enriched.find((x) => x.id === id));
  const review = reviewRows([anchor, ...pieceRows]);
  if (!review.ok) { logSmartLook('rejected', body.productId, { reason: 'review', score: review.score, why: review.reasons.slice(0, 8) }); return finish({ ok: false, reason: 'review_failed' }); }
  result.__reviewScore = review.score;
  if (review.visual?.observed?.length) logSmartLook('visual_would_reject', body.productId, { where: 'smart_look', reasons: review.visual.observed, missing: review.visual.missing.slice(0, 6) }); // shadow mode: seen, not hidden
  const recOf = (rv) => new Map((rv.child?.picks || []).map((x) => [x.id, { size: x.size, left: x.left, variantId: x.variantId }]));
  const recs = recOf(review);
  const resp = modaClientResponse(result);
  if (!resp.looks?.length || resp.looks.length !== verdict.ids.length) return finish({ ok: false, reason: 'cards_missing' });
  // بدائل كل قطعة (تيشرت/بولو/هودي/جاكيت…) عشان العميل يبدّل جوه نفس الطقم؛ items[0] هو الاختيار الأساسي
  const flatItems = result.blocks.tabs.flatMap((tab) => tab.items);
  // ببيون ⇄ كرافتة: كل واحدة بديل التانية جوه نفس الطقم (لو متاحة عند المحلات)
  const TIE_PAIR = { bow_tie: 'tie', tie: 'bow_tie' };
  const hasCuff = anchor.frenchCuff || flatItems.some((x) => enriched.find((e) => e.id === x.id)?.frenchCuff); // الكرافتة العادية ما بتتلبسش مع قميص المانشت المزدوجة
  const tieAlt = (it) => hasCuff && it?.key === 'bow_tie' ? [] : enriched.filter((x) => x.key === TIE_PAIR[it?.key] && !ex.has(x.id) && x.gender === anchor.gender && x.inStock && !x.typeConflict).sort((a, b) => a.price - b.price).slice(0, 1).map((x) => ({ id: x.id }));
  const altsOf = (it) => [...(it.alts || []), ...tieAlt(it)];
  // a swap option is only offered if the look WITH that option still passes the same review (stock, data safety, colours, season…)
  const altIdsOf = (i) => [...new Set(altsOf(flatItems[i] || {}).map((a) => a.id))].filter((id) => !ex.has(id) && id !== anchor.id && !verdict.ids.includes(id));
  loadVariants(flatItems.flatMap((_, i) => altIdsOf(i)));
  const altRecs = new Map();
  const goodAlts = flatItems.map((_, i) => new Set(altIdsOf(i).filter((id) => { const alt = enriched.find((x) => x.id === id); if (!alt) return false; const rows = [...pieceRows]; rows[i] = alt; const rv = reviewRows([anchor, ...rows]); if (rv.ok) { const m = recOf(rv).get(id); if (m) altRecs.set(id, m); } return rv.ok; })));
  const altCards = new Map(cardsByIds([...new Set(goodAlts.flatMap((g) => [...g]))]).map((c) => [c.id, c]));
  const withRec = (c, m) => (c && m ? { ...c, rec: m } : c);
  resp.looks = resp.looks.map((l, i) => ({ ...l, items: [...l.items.map((c) => withRec(c, recs.get(c.id))), ...[...(goodAlts[i] || [])].map((id) => withRec(altCards.get(id), altRecs.get(id))).filter(Boolean)] }));
  logSmartLook('shown', body.productId, { score: result.__reviewScore, ids: verdict.ids });
  return finish({ ok: true, score: result.__reviewScore, anchorRec: recs.get(anchor.id) || null, anchorId: anchor.id, total: resp.total, looks: resp.looks, styleTips: resp.styleTips || [], palette: resp.palette || [] });
}));

r.post('/stylist/feedback', h((req, res) => {
  const body = z.object({
    rating: z.enum(['good', 'bad']),
    reason: z.enum(['mismatch', 'color', 'occasion', 'price', 'fit', 'other']).optional(),
    note: z.string().trim().max(240).optional().default(''),
    question: z.string().trim().min(1).max(300),
    reply: z.string().max(500).optional().default(''),
    items: z.array(z.string().max(120)).max(12).optional().default([]),
  }).parse(req.body);
  if (body.rating === 'bad' && !body.reason) throw new AppError(422, 'validation_failed', 'Choose a reason for the feedback.');
  const item = addStylistFeedback({ ...body, note: body.note.slice(0, 240) });
  res.status(201).json({ id: item.id });
}));

r.post('/look-share', h(async (req, res) => {
  const b = z.object({ title: z.string().max(80).optional(), kind: z.enum(['look', 'visual']).optional(), items: z.array(z.object({ id: z.number().int(), label: z.string().max(60).optional() })).min(1).max(12) }).parse(req.body);
  const valid = new Set(cardsByIds(b.items.map((i) => i.id)).map((c) => c.id));
  const items = b.items.filter((i) => valid.has(i.id));
  if (!items.length) throw badRequest('No valid products.');
  const token = randomBytes(6).toString('base64url');
  q.run('INSERT INTO shared_looks(token,title,items_json,kind) VALUES(?,?,?,?)', [token, (b.title || '').trim(), JSON.stringify(items), b.kind || 'look']);
  res.status(201).json({ token, url: `/look/${token}` });
}));

export function loadSharedLook(token) {
  const row = /^[\w-]{6,16}$/.test(token || '') ? q.get('SELECT * FROM shared_looks WHERE token=?', [token]) : null;
  if (!row) return null;
  let items = []; try { items = JSON.parse(row.items_json); } catch { /* empty */ }
  const cards = new Map(cardsByIds(items.map((i) => i.id)).map((c) => [c.id, c]));
  const pieces = items.map((i) => (cards.get(i.id) ? { label: i.label || '', ...cards.get(i.id) } : null)).filter(Boolean);
  return { token, title: row.title, kind: row.kind || 'look', pieces, total: pieces.reduce((s, p) => s + p.price, 0) };
}

r.get('/look-share/:token', h(async (req, res) => {
  const look = loadSharedLook(req.params.token);
  if (!look) throw notFound('Look not found.');
  res.json(look);
}));

r.get('/look-of-day', h(async (_req, res) => {
  const mode = q.get("SELECT value FROM app_settings WHERE key='look_of_day_mode'")?.value || 'ai';
  res.set('Cache-Control', mode === 'manual' || mode === 'off' ? 'no-store' : 'public, max-age=300');
  res.json(await lookOfDay());
}));

/** The marketplace list is read by the home page, the cart and the stores strip: they only need the card fields, not each shop's hours / contacts / theme / customization (that was ~180KB of the response). */
const MARKET_STORE_KEYS = ['id', 'slug', 'name', 'tagline', 'category', 'departments', 'city', 'logo', 'logoInitials', 'logoColor', 'cover', 'rating', 'ratingCount', 'featured', 'offerBadge', 'shippingFee', 'freeShippingOver', 'productCount', 'sameDay', 'sameDayUntil', 'deliveryMode', 'returnDays'];
const slimStore = (st) => { const o = {}; for (const k of MARKET_STORE_KEYS) o[k] = st[k]; const c = st.theme?.cssVars?.['--c-primary']; if (c) o.theme = { cssVars: { '--c-primary': c } }; return o; };
r.get('/marketplace', h((req, res) => {
  fillRanks();
  const { q: term = '', category = '', sort = 'featured' } = req.query;
  // a shop with no products yet (a test / just-created store) is not shown on the public pages until it has something to sell
  const where = ["s.status='active'", 's.hidden=0', "((SELECT COUNT(*) FROM products px WHERE px.store_id=s.id AND px.status='active') > 0)"];
  const params = [];
  if (category && category !== 'all') {
    const cl = deptSubtree(String(category).replace(/[^a-z_]/g, ''));
    // a store matches when it declared the section OR actually sells an active product filed under it
    where.push(`EXISTS (SELECT 1 FROM products pd WHERE pd.store_id=s.id AND pd.status='active' AND pd.department IN (${cl.map(() => '?').join(',')}))`); params.push(...cl);
  }
  if (term) {
    where.push('(s.name_ar LIKE ? OR s.name_en LIKE ? OR s.tagline_ar LIKE ? OR s.tagline_en LIKE ?)');
    const like = `%${String(term).slice(0, 60)}%`;
    params.push(like, like, like, like);
  }
  if (req.query.same_day === '1') { const sd = sameDaySql(); where.push(sd.sql); params.push(...sd.params); }
  const order = {
    featured: 's.featured DESC, s.rating DESC',
    rating: 's.rating DESC, s.rating_count DESC',
    newest: 's.created_at DESC',
    products: 'product_count DESC',
  }[sort] || 's.featured DESC, s.rating DESC';
  const rows = q.all(`SELECT ${STORE_COLS} FROM stores s WHERE ${where.join(' AND ')} ORDER BY s.sort_order ASC, ${order}`, params);
  const deptCount = new Map();
  for (const row of q.all("SELECT departments FROM stores s WHERE status='active' AND hidden=0 AND (s.show_when_empty=1 OR (SELECT COUNT(*) FROM products px WHERE px.store_id=s.id AND px.status='active') > 0)")) {
    const seen = new Set();
    for (const d of decodeDepartments(row.departments)) for (const x of [d, ...deptAncestors(d)]) if (!seen.has(x)) { seen.add(x); deptCount.set(x, (deptCount.get(x) || 0) + 1); }
  }
  // sections a store really sells in (by product), even if the owner never ticked them in settings
  for (const row of q.all("SELECT p.store_id AS sid, p.department AS d FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND p.department IS NOT NULL GROUP BY p.store_id, p.department")) {
    const declared = new Set();
    for (const d of decodeDepartments(q.val('SELECT departments FROM stores WHERE id=?', [row.sid]) || '')) for (const x of [d, ...deptAncestors(d)]) declared.add(x);
    for (const x of [row.d, ...deptAncestors(row.d)]) if (!declared.has(x)) { declared.add(x); deptCount.set(x, (deptCount.get(x) || 0) + 1); }
  }
  const names = new Map(listDepartments().map((d) => [d.slug, d]));
  const categories = [...deptCount].filter(([id]) => names.has(id)).map(([id, count]) => ({ id, count, name: names.get(id).name })).sort((a, b) => b.count - a.count);
  const stats = {
    stores: q.val("SELECT COUNT(*) FROM stores s WHERE status='active' AND hidden=0 AND (s.show_when_empty=1 OR (SELECT COUNT(*) FROM products px WHERE px.store_id=s.id AND px.status='active') > 0)"),
    products: q.val("SELECT COUNT(*) FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND s.status='active' AND s.hidden=0"),
  };
  // «تصميمات جاهزة» (باكدج كتب الكتاب…): قسم مستقل بيظهر في البحث وصفحة القسم بس — مش في أي صف في الرئيسية
  const readyDepts = deptSubtree('ready_designs').filter((x) => x === 'ready_designs' || deptAncestors(x).includes('ready_designs'));
  const NOT_READY = readyDepts.length ? `AND (p.department IS NULL OR p.department NOT IN (${readyDepts.map((x) => `'${String(x).replace(/'/g, "''")}'`).join(',')}))` : '';
  // A few trending products across stores for the marketplace home
  const trendingRows = q.all(
    `SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en FROM products p JOIN stores s ON s.id=p.store_id
     WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND p.sold_count > 0 AND (p.track_stock=0 OR p.stock>0) AND NOT ${SHABKA_COND} ${NOT_READY} ORDER BY ${DEMOTE_LAST}, p.sold_count DESC LIMIT 18`,
  );
  // home rails: skip sold-out items and exact repeats (same store + same name + same price), then cap the list
  const dedupe = (rows, cap) => { const seen = new Set(); const out = []; for (const r0 of rows) { const k = `${r0.store_slug}|${r0.name_ar}|${r0.price}`; if (seen.has(k)) continue; seen.add(k); out.push(r0); if (out.length >= cap) break; } return out; };
  const trendingDedup = dedupe(trendingRows, 12);
  const trending = serializeCards(trendingDedup).map((c, i) => ({ ...c, store: { slug: trendingDedup[i].store_slug, name: bi(trendingDedup[i], 'store_name') } }));
  const railRows = (sql, params = [], cap = 12, pick = null) => {
    const rs0 = q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en FROM products p JOIN stores s ON s.id=p.store_id
      WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND (p.track_stock=0 OR p.stock>0) AND NOT ${SHABKA_COND} ${NOT_READY} ${sql}`, params); // «صنية شبكة» never shows on the home rails
    const rs = pick ? pick(dedupe(rs0, rs0.length)) : dedupe(rs0, cap);
    return serializeCards(rs).map((c, i) => ({ ...c, store: { slug: rs[i].store_slug, name: bi(rs[i], 'store_name') } }));
  };
  const newest = railRows(`ORDER BY ${DEMOTE_LAST}, p.created_at DESC, p.id DESC LIMIT 30`);
  // the offers shelf: biggest discounts, taken in turns (women, men, kids, shoes, bags) so it does not open with razors and rings
  const deptNames = new Map(listDepartments().map((d) => [d.slug, `${d.slug} ${d.name?.ar || ''} ${d.name?.en || ''}`]));
  const deptPath = (slug) => (slug ? [slug, ...deptAncestors(slug)].map((x) => deptNames.get(x) || x) : []);
  const deals = railRows(`AND ${onSaleSql('p')} AND NOT ${LINGERIE_COND} ORDER BY ${DEMOTE_LAST}, ${WEAK_PHOTO} ASC, (CASE WHEN p.compare_at_price > p.price THEN (p.compare_at_price - p.price) * 1.0 / p.compare_at_price ELSE 0 END) DESC, p.sold_count DESC LIMIT 300`, [], 12, (list) => mixDeals(list, deptPath, 12));
  const deptCounts = q.all("SELECT p.department AS slug, COUNT(*) AS n FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND p.department IS NOT NULL GROUP BY p.department");
  const countBy = new Map();
  for (const d of deptCounts) for (const sl of [d.slug, ...deptAncestors(d.slug)]) countBy.set(sl, (countBy.get(sl) || 0) + d.n);
  const departments = listDepartments().map((d) => ({ slug: d.slug, name: d.name, image: d.image, parent: d.parent, products: countBy.get(d.slug) || 0 }));
  // Home order: women → abayas → men → kids → … (fixed). Women first: more than half of the catalogue. A section with no products renders nothing.
  // صف الشنط ما يظهرش إلا لو القسم فيه منتجات كفاية (BAG_ROW_MIN): شنط رجالي بمنتجين مثلًا مش بتاخد صف في الرئيسية
  const BAG_ROW_MIN = 6;
  const BAG_RE = /^bags?(\s|$)|شنط|حقائب/i;
  const abayaRow = departments.some((d) => d.slug === 'women_abaya' && d.products >= BAG_ROW_MIN); // العبايات: صف مستقل تحت صف الحريمي مباشرة لو فيه منتجات كفاية
  const hijabRow = departments.some((d) => d.slug === 'women_hijab' && d.products >= BAG_ROW_MIN); // الطرح والإيشاربات: صف مستقل بعد الشنط لو فيه منتجات كفاية
  const bagRows = ['women_bags', 'men_bags'].filter((sl) => departments.some((d) => d.slug === sl && d.products >= BAG_ROW_MIN));
  const bagsTotal = Math.max(0, ...departments.filter((d) => !d.parent && BAG_RE.test(`${d.slug || ''} ${d.name?.ar || ''} ${d.name?.en || ''}`)).map((d) => d.products || 0));
  const BAG_GROUPS = { women_bags: { re: /^women_bags$/, name: { ar: 'شنط حريمي', en: "Women's bags" }, sub: true, plainTitle: true }, men_bags: { re: /^men_bags$/, name: { ar: 'شنط رجالي', en: "Men's bags" }, sub: true, plainTitle: true } };
  const COSM_RE = /cosmetic|beauty|make-?up|skin|perfume|fragrance|تجميل|مكياج|ماك ?اب|ميك ?اب|عطور|عطر|برفان|بيرفيوم|عناية|بشرة/i;
  const PERFUME_ROW_MIN = 6; // رف العطور ما يظهرش إلا لو فيه منتجات كفاية
  const perfumeDepts = deptSubtree('perfumes');
  const perfumePh = perfumeDepts.map(() => '?').join(',');
  const PERFUME_SCOPE = `(p.department IN (${perfumePh}) OR ${PERFUME_NAME_COND})`;
  const perfumeCount = q.val(`SELECT COUNT(*) FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND (p.track_stock=0 OR p.stock>0) AND ${PERFUME_SCOPE} ${NOT_READY}`, perfumeDepts) || 0;
  const perfumeRow = perfumeCount >= PERFUME_ROW_MIN;
  const perfumeHref = departments.some((d) => d.slug === 'perfumes' && d.products >= PERFUME_ROW_MIN) ? '/search?department=perfumes' : `/search?q=${encodeURIComponent('عطور')}`;
  // "Cosmetics" is one shelf that gathers every beauty section (makeup, skincare, perfumes…) even if they are separate top-level departments.
  const DEPT_GROUPS = [
    { re: /^women(_|$)|حريمي/i, name: null, women: true },
    ...(abayaRow ? [{ re: /^women_abaya$/, name: { ar: 'عبايات وإسدالات', en: 'Abayas & prayer dresses' }, sub: true, abaya: true }] : []),
    { re: /^men(_|$)|رجالي/i, name: null },
    { re: /^kids(_|$)|أطفال|اطفال/i, name: null },
    // الشنط: كل نوع (حريمي/رجالي) ليه صفه لو فيه منتجات كفاية، ولو ولا واحد كفاية بس القسم الكبير كفاية يبقى صف واحد «شنط ومحافظ»
    ...(bagRows.length ? bagRows.map((sl) => BAG_GROUPS[sl]) : bagsTotal >= BAG_ROW_MIN ? [{ re: BAG_RE, name: null, plainTitle: true }] : []),
    { re: /^slippers_men(\s|$)|(شباشب|بشبوشة)\s*(رجالي|رجالى)/i, name: { ar: 'شباشب رجالي', en: "Men's Slippers" }, all: true, shoes: true },
    { re: /^slippers_women(\s|$)|(شباشب|بشبوشة)\s*(حريمي|نسائي|بناتي)/i, name: { ar: 'شباشب نسائي', en: "Women's Slippers" }, all: true, shoes: true },
    { re: /^kids_shoes(\s|$)|أحذية\s*أطفال|احذية\s*اطفال/i, name: { ar: 'أحذية أطفال', en: "Kids' Shoes" }, all: true, shoes: true },
    { re: /^slippers_kids(\s|$)|(شباشب|بشبوشة)\s*(أطفال|اطفال|أطفالي)/i, name: { ar: 'شباشب أطفال', en: "Kids' Slippers" }, all: true, shoes: true },
    { re: /^(shoes_women|women_shoes)(_|\s|$)|(أحذية|احذية|جزم|كوتش)\s*(حريمي|نسائي|بناتي)/i, name: { ar: 'أحذية حريمي', en: "Women's shoes" }, all: true, shoes: true }, // الأحذية زي نون ونمشي: قسم لكل فئة (حريمي/رجالي)، وأحذية الأطفال تفضل في رف الأطفال
    { re: /^shoes(_men)?(\s|$)|(أحذية|احذية|جزم|كوتش)\s*(رجالي|رجالى)/i, name: { ar: 'أحذية رجالي', en: "Men's shoes" }, all: true, shoes: true },
    ...(hijabRow ? [{ re: /^women_hijab$/, name: { ar: 'طرح وإيشاربات', en: 'Hijabs & scarves' }, sub: true, hijab: true }] : []),
    { re: /^accessories(\s|$)/i, name: null }, // إكسسوارات: صف مستقل بعد الشنط وقبل التجميل
    { re: COSM_RE, name: { ar: 'مستحضرات تجميل', en: 'Cosmetics' }, cosmetics: true },
    ...(perfumeRow ? [{ re: COSM_RE, name: { ar: 'عطور', en: 'Perfumes' }, perfume: true, href: perfumeHref }] : []),
    { re: /^women_lingerie$/, name: { ar: 'لانجيري', en: 'Lingerie' }, sub: true, lingerie: true }, // اللانجيري: صفه الخاص في آخر الرئيسية (مش بيزحم حريمي)
  ];
  const deptKey = (d) => `${d.slug || ''} ${d.name?.ar || ''} ${d.name?.en || ''}`;
  const tops = departments.filter((d) => !d.parent && d.products >= 1);
  const BEST_MIN = 10;
  // Per shelf: until it has 10 products that actually sold, show its regular products (newest first);
  // once it has 10 sellers, it turns into "الأكثر طلباً في <القسم>" (best sellers of that shelf only).
  const abayaSet = new Set(abayaRow ? deptSubtree('women_abaya') : []); // العبايات لو ليها صفها الخاص مايتكررش في صف حريمي
  const hijabSet = new Set(hijabRow ? deptSubtree('women_hijab') : []); // الطرح لو ليه صفه الخاص مايتكررش في صف حريمي
  const shoeGroups = DEPT_GROUPS.filter((g) => g.shoes);
  const shoeSet = new Set(departments.filter((d) => shoeGroups.some((g) => g.re.test(deptKey(d)))).flatMap((d) => deptSubtree(d.slug))); // أقسام الأحذية ليها صفها الخاص، فمش بتتكرر في رجالي/حريمي/أطفال
  const deptRails = DEPT_GROUPS.map((g) => {
    const hits = ((g.sub || g.all) ? departments : tops).filter((x) => g.re.test(g.sub ? x.slug : deptKey(x))).sort((a, b) => b.products - a.products);
    if (!hits.length) return null;
    const noLingerie = new Set(deptSubtree('women_lingerie')); // اللانجيري ليه قسمه الخاص — مش بيزحم صف حريمي في الرئيسية
    const sub = [...new Set(hits.flatMap((d) => deptSubtree(d.slug)))].filter((x) => (g.lingerie || !noLingerie.has(x)) && (g.shoes || !shoeSet.has(x)) && (g.hijab || !hijabSet.has(x)) && (g.abaya || !abayaSet.has(x))); const ph = sub.map(() => '?').join(',');
    const name = g.name || hits[0].name; // shelf title (cosmetics is always «مستحضرات تجميل»)
    // الصف بتاع اللانجيري بيشمل كمان بدل/أحزمة الرقص (أي قسم)، وباقي الصفوف مش بتعرضهم
    let scope = g.lingerie ? `AND (p.department IN (${ph}) OR ${LINGERIE_COND})` : `AND p.department IN (${ph}) AND NOT ${LINGERIE_COND}`;
    let scopeParams = sub;
    if (abayaRow && g.women) scope += ` AND NOT ${ABAYA_NAME}`; // العبايات ليها صفها — مش بتظهر في صف حريمي حتى لو اتحطت في قسم تاني
    if (g.abaya) { const womenAll = deptSubtree('women'); scope = `AND (p.department IN (${ph}) OR (${ABAYA_NAME} AND p.department IN (${womenAll.map(() => '?').join(',')}))) AND NOT ${LINGERIE_COND}`; scopeParams = [...sub, ...womenAll]; }
    if (g.perfume) { scope = `AND ${PERFUME_SCOPE}`; scopeParams = perfumeDepts; } // العطور: القسم أو الاسم، من أي قسم
    else if (g.cosmetics && perfumeRow) { scope += ` AND NOT ${PERFUME_NAME_COND} AND p.department NOT IN (${perfumePh})`; scopeParams = [...sub, ...perfumeDepts]; } // والتجميل من غير العطور
    const sold = railRows(`AND p.sold_count > 0 ${scope} ORDER BY ${DEMOTE_LAST}, p.sold_count DESC, p.id DESC LIMIT 40`, scopeParams, BEST_MIN);
    if (sold.length >= BEST_MIN) return { slug: hits[0].slug, href: g.href || `/search?department=${encodeURIComponent(hits[0].slug)}`, name, bestSellers: !g.plainTitle, items: sold }; // the bag shelves keep a plain title («شنط حريمي»), still filled with their best sellers
    return { slug: hits[0].slug, href: g.href || `/search?department=${encodeURIComponent(hits[0].slug)}`, name, bestSellers: false, items: railRows(`${scope} ORDER BY ${DEMOTE_LAST}, p.created_at DESC, p.id DESC LIMIT 40`, scopeParams, BEST_MIN) };
  }).filter(Boolean);
  cache(res, 60);
  res.json({ stores: rows.map((s) => slimStore(serializeStore(s))), categories, stats, trending, newest, deals, departments, deptRails, features: { visual: visualSettings().enabled, stylist: stylistSettings().enabled, stylistName: stylistSettings().name, stylistAvatar: stylistSettings().avatar || null } });
}));

/* ---------------------------------------------------------- storefront */

/** Which products belong to a store category: its own + its sub-categories', plus — for a platform section — every product filed under that department tree. */
function catScope(categories, c) {
  const nodes = [c, ...categories.filter((k) => k.parent_id === c.id)];
  const depts = [...new Set(nodes.filter((n) => n.system).flatMap((n) => deptSubtree(n.slug.replace(/-/g, '_'))))];
  return { ids: nodes.map((n) => n.id), depts };
}
// two sections of one shop with the same name under the same parent («شروال» twice) are ONE section to the shopper: listed once, holding the products of both
const PLURALS = { فساتين: 'فستان', بناطيل: 'بنطلون', بنطلونات: 'بنطلون', قمصان: 'قميص', اطقم: 'طقم', جزم: 'جزمه', شباشب: 'شبشب', شنط: 'شنطه', بلوزات: 'بلوزه', جيبات: 'جيبه', تيشيرتات: 'تيشيرت', جاكيتات: 'جاكيت', سويتات: 'سويت', هوديات: 'هودي', سلوبيتات: 'سلوبيت', شروالات: 'شروال' };
/** a section name reduced to what it means: «فساتين أطفال» = «فستان», «سلوبيت اطفال» = «سلوبيت» (spelling, plural of the common garments, a trailing «أطفال»); anything else keeps its own name */
const catName = (c) => {
  const words = String(c.name_ar || c.name_en || '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').split(/\s+/).filter(Boolean).map((w) => PLURALS[w] || w);
  while (words.length > 1 && /^(?:اطفال|للاطفال|طفلي)$/.test(words[words.length - 1])) words.pop();
  return words.join(' ');
};
const catKey = (c) => `${c.parent_id || 0}|${catName(c)}`;
const sameNameCats = (all, c) => all.filter((k) => catKey(k) === catKey(c));
function catScopeMany(all, members) { const parts = members.map((m) => catScope(all, m)); return { ids: [...new Set(parts.flatMap((p) => p.ids))], depts: [...new Set(parts.flatMap((p) => p.depts))] }; }
const catWhere = (sc) => ({ sql: `(p.category_id IN (${sc.ids.map(() => '?').join(',')})${sc.depts.length ? ` OR p.department IN (${sc.depts.map(() => '?').join(',')})` : ''})`, params: [...sc.ids, ...sc.depts] });

r.get('/stores/:slug', h((req, res) => {
  const s = loadStore(req.params.slug);
  const categories = q.all('SELECT c.* FROM categories c WHERE c.store_id=? ORDER BY c.sort, c.id', [s.id]);
  const primaryOf = new Map(); const primaries = [];
  for (const c of categories) { const first = sameNameCats(categories, c)[0]; primaryOf.set(c.id, first.id); if (first.id === c.id) primaries.push(c); }
  for (const c of primaries) {
    const w = catWhere(catScopeMany(categories, sameNameCats(categories, c)));
    c.count = q.val(`SELECT COUNT(*) FROM products p WHERE p.store_id=? AND p.status='active' AND ${w.sql}`, [s.id, ...w.params]);
    // no photo of its own → use the photo of the category's best product (shown, not saved), so a tile is never an empty grey box
    if (!c.media_id && c.count) {
      c.media_id = q.val(`SELECT pm.media_id FROM products p JOIN product_media pm ON pm.product_id=p.id AND pm.is_primary=1 WHERE p.store_id=? AND p.status='active' AND ${w.sql} ORDER BY p.featured DESC, p.sold_count DESC, p.id DESC LIMIT 1`, [s.id, ...w.params]) || null;
    }
  }
  const aliasSlugs = (c) => sameNameCats(categories, c).filter((k) => k.id !== c.id).map((k) => k.slug); // slugs of the merged duplicates: old links to them still resolve
  const banners = q.all('SELECT * FROM banners WHERE store_id=? AND active=1 ORDER BY position, id', [s.id]);
  const bm = mediaMap(banners.flatMap((b) => [b.media_id, b.mobile_media_id]));
  const d = new Date().toISOString().slice(0, 10);
  const offers = q.all(
    `SELECT * FROM offers WHERE store_id=? AND active=1 AND code IS NOT NULL
     AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>=?)
     AND (usage_limit IS NULL OR usage_count<usage_limit) ORDER BY value DESC LIMIT 3`, [s.id, d, d],
  );
  cache(res, 30);
  res.json({
    requestedSlug: req.params.slug,
    store: serializeStore(s),
    // Top-level categories carry their sub-categories (counts include them); allCategories is the flat list.
    categories: primaries.filter((c) => !c.parent_id).map((c) => {
      const kids = primaries.filter((k) => k.parent_id && primaryOf.get(k.parent_id) === c.id);
      return { ...serializeCategory(c), aliases: aliasSlugs(c), children: kids.map((k) => ({ ...serializeCategory(k), aliases: aliasSlugs(k), parentId: c.id })) };
    }),
    allCategories: primaries.map((c) => ({ ...serializeCategory(c), aliases: aliasSlugs(c), parentId: c.parent_id ? primaryOf.get(c.parent_id) ?? c.parent_id : null })),
    banners: banners.map((b) => serializeBanner(b, bm)),
    offers: offers.map(serializeOffer),
  });
}));

/** Adds the live offer headline to product cards (display only - the price a shopper pays always comes from the quote). */
const withBadges = (storeId, cards) => { const b = offerBadges(storeId, cards.map((c) => c.id)); return cards.map((c) => (b.has(c.id) ? { ...c, offer: b.get(c.id) } : c)); };

r.get('/stores/:slug/promotions', h((req, res) => {
  const s = loadStore(req.params.slug);
  cache(res, 20);
  const items = storeOffers(s.id);
  const media = mediaMap(items.map((o) => o.imageMediaId));
  res.json({ items: items.map(({ imageMediaId, ...o }) => ({ ...o, image: media.get(imageMediaId) || null })) });
}));

r.post('/stores/:slug/promotions/:id/view', h((req, res) => {
  const s = loadStore(req.params.slug);
  res.json({ ok: countView(s.id, Number(req.params.id) || 0, req.ip || 'unknown') });
}));

r.get('/stores/:slug/home', h((req, res) => {
  const s = loadStore(req.params.slug);
  const sec = (order, extra = '') => withBadges(s.id, serializeCards(q.all(`SELECT * FROM products WHERE store_id=? AND ${ACTIVE} ${extra} ORDER BY ${order} LIMIT 8`, [s.id])));
  cache(res, 30);
  res.json({
    newArrivals: sec('created_at DESC'),
    bestSellers: sec('sold_count DESC'),
    onSale: sec('(1.0*price/compare_at_price) ASC', 'AND compare_at_price > price'),
    featured: sec('sold_count DESC', 'AND featured=1'),
  });
}));

r.get('/stores/:slug/products', h((req, res) => {
  const s = loadStore(req.params.slug);
  const { category, q: term, sort = 'featured', sale, sizes, colors, min, max, ids } = req.query;
  const where = ['p.store_id=?', "p.status='active'"];
  const params = [s.id];
  if (ids) {
    const list = String(ids).split(',').map(Number).filter(Boolean).slice(0, 100);
    if (!list.length) return res.json({ items: [], total: 0, page: 1, pages: 1 });
    where.push(`p.id IN (${list.map(() => '?').join(',')})`);
    params.push(...list);
  }
  if (category) {
    const allCats = q.all('SELECT * FROM categories WHERE store_id=?', [s.id]);
    const cur = allCats.find((c) => c.slug === String(category));
    if (cur) { const w = catWhere(catScopeMany(allCats, sameNameCats(allCats, cur))); where.push(w.sql); params.push(...w.params); } else where.push('1=0');
  }
  const money = term && !ids && !min && !max ? typedPrice(term) : null; const words = money ? money.rest : term; // «تحت 500» and «مقاس 42», as in the marketplace search
  const typed = words && !ids && !sizes ? typedSize(words) : null;
  if (term) {
    // same engine as the marketplace search, limited to this shop's products
    const plan = searchPlan(typed ? typed.rest : words, s.id);
    where.push(plan ? plan.where : '1=0'); if (plan) params.push(...plan.params);
  }
  if (sale === '1') where.push(onSaleSql('p'));
  if (min) { where.push('p.price >= ?'); params.push(clampInt(min, 0, 1e7, 0)); }
  if (max) { where.push('p.price <= ?'); params.push(clampInt(max, 0, 1e7, 1e7)); }
  if (money && q.get(`SELECT 1 AS ok FROM products p WHERE ${where.join(' AND ')} AND p.price >= ? AND p.price <= ? LIMIT 1`, [...params, money.min, money.max])) { where.push('p.price >= ? AND p.price <= ?'); params.push(money.min, money.max); }
  if (sizes || typed) {
    const list = (typed ? typed.sizes : String(sizes).split(',')).map((x) => x.trim()).filter(Boolean).slice(0, 12);
    if (list.length) {
      // same understanding as the marketplace filter: 10Y = 10y = ١٠, and a chosen age bucket covers every spelling inside it
      const { kidSizes, anySizes } = sizeFilterSets(list, distinctSizeRows()); const kidList = deptSubtree('kids');
      const parts = []; const sp = [];
      if (anySizes.length) { parts.push(`v.size IN (${anySizes.map(() => '?').join(',')})`); sp.push(...anySizes); }
      if (kidSizes.length) { parts.push(`(p.department IN (${kidList.map(() => '?').join(',')}) AND v.size IN (${kidSizes.map(() => '?').join(',')}))`); sp.push(...kidList, ...kidSizes); }
      // a baby product (its «الفئة العمرية» is 0–2 years) whose shop never typed a size is shown under the baby age chips rather than hidden
      const babyChip = list.some((v) => AGE_BUCKETS.some((b) => b.label === v && b.from < 24));
      const newbornChip = list.some((v) => AGE_BUCKETS.some((b) => b.label === v && b.from < 3)); // the newborn chip also lists unsized products filed under «حديثي الولادة»
      const textIds = textAgeProducts().filter((t) => kidSizes.includes(t.label)).map((t) => t.pid); // age named only in the name / description
      const textSql = textIds.length ? ` OR p.id IN (${textIds.map(() => '?').join(',')})` : '';
      const noSize = babyChip ? " OR ((EXISTS (SELECT 1 FROM json_each(p.attrs_json, '$.age') aj WHERE aj.value='baby')" + (newbornChip ? " OR p.department='kids_newborn'" : '') + ") AND NOT EXISTS (SELECT 1 FROM variants nv WHERE nv.product_id=p.id AND nv.size IS NOT NULL AND nv.size<>'') AND EXISTS (SELECT 1 FROM variants sv WHERE sv.product_id=p.id AND (p.track_stock=0 OR sv.stock>0)))" : '';
      const sizeClause = parts.length || noSize || textSql ? `(${parts.length ? `EXISTS (SELECT 1 FROM variants v WHERE v.product_id=p.id AND (p.track_stock=0 OR v.stock>0) AND (${parts.join(' OR ')}))` : '0=1'}${noSize}${textSql})` : '0=1'; sp.push(...textIds);
      if (!typed || q.get(`SELECT 1 AS ok FROM products p WHERE ${[...where, sizeClause].join(' AND ')} LIMIT 1`, [...params, ...sp])) { where.push(sizeClause); params.push(...sp); } // nobody has it in stock: drop the size, keep the products
    }
  }
  if (colors) {
    const list = String(colors).split(',').slice(0, 10).map((c) => c.toUpperCase());
    where.push(`EXISTS (SELECT 1 FROM variants v WHERE v.product_id=p.id AND (p.track_stock=0 OR v.stock>0) AND UPPER(v.color) IN (${list.map(() => '?').join(',')}))`);
    params.push(...list);
  }
  // department-specific filters (fabric, fit, shade, ...) for what this store sells in the current scope
  const scopeWhere = [...where]; const scopeParams = [...params];
  const scopeDepts = q.all(`SELECT p.department AS d, COUNT(*) AS n FROM products p WHERE ${scopeWhere.join(' AND ')} AND p.department IS NOT NULL GROUP BY p.department ORDER BY n DESC`, scopeParams);
  const sDefs = []; const sSeen = new Set();
  for (const { d } of scopeDepts.slice(0, 8)) for (const def of deptAttrDefs(d)) if (!sSeen.has(def.key)) { sSeen.add(def.key); sDefs.push(def); }
  const sCond = (d, vals) => ({ sql: `EXISTS (SELECT 1 FROM json_each(p.attrs_json, '$.${d.key}') j WHERE ${d.type === 'text' ? 'LOWER(j.value)' : 'j.value'} IN (${vals.map(() => '?').join(',')}))`, params: d.type === 'text' ? vals.map((v) => v.toLowerCase()) : vals });
  const sSel = new Map();
  for (const d of sDefs) {
    const allowed = d.type === 'text' ? null : new Set(d.options.map((x) => x.v));
    const vals = String(req.query[`a_${d.key}`] || '').split(',').map((x) => x.trim().slice(0, 40)).filter((x) => x && (!allowed || allowed.has(x))).slice(0, 8);
    if (vals.length) { sSel.set(d.key, vals); const c = sCond(d, vals); where.push(c.sql); params.push(...c.params); }
  }
  const order = {
    featured: `${DEMOTE_LAST}, p.featured DESC, ${WEAK_PHOTO} ASC, p.sold_count DESC`,
    newest: `${DEMOTE_LAST}, p.created_at DESC`,
    price_asc: 'p.price ASC',
    price_desc: 'p.price DESC',
    best: 'p.sold_count DESC',
    discount: '(1.0*p.price/COALESCE(p.compare_at_price,p.price)) ASC',
  }[sort] || `${DEMOTE_LAST}, p.featured DESC, ${WEAK_PHOTO} ASC, p.sold_count DESC`;

  const limit = clampInt(req.query.limit, 1, 48, 24);
  const page = clampInt(req.query.page, 1, 1000, 1);
  const whereSql = where.join(' AND ');
  const total = q.val(`SELECT COUNT(*) FROM products p WHERE ${whereSql}`, params);
  const rows = q.all(`SELECT p.* FROM products p WHERE ${whereSql} ORDER BY ${SOLD_OUT_LAST}, ${order} LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]);

  // facets for the filter sheet (store-wide, so options don't vanish as you filter)
  // one chip per real size (10Y/10y/١٠ merged, kids' ages grouped into age buckets), in the same order as the marketplace filter
  const storeKidDepts = deptSubtree('kids');
  const storeTextIds = new Set(q.all("SELECT id FROM products WHERE store_id=? AND status='active'", [s.id]).map((r) => r.id));
  const storeTextRows = textAgeProducts().filter((t) => storeTextIds.has(t.pid)).map((t) => ({ size: t.label, pid: t.pid, kid: 1, shoe: 0 }));
  const facetSizes = sizeFacets([...q.all(`SELECT DISTINCT v.size AS size, p.id AS pid, CASE WHEN p.department IN (${storeKidDepts.map(() => '?').join(',') || "''"}) OR p.audience IN ('kids','boys','girls') THEN 1 ELSE 0 END AS kid, CASE WHEN p.department LIKE '%shoes%' THEN 1 ELSE 0 END AS shoe FROM variants v JOIN products p ON p.id=v.product_id WHERE p.store_id=? AND p.status='active' AND v.size IS NOT NULL AND v.size<>'' LIMIT 20000`, [...storeKidDepts, s.id]), ...storeTextRows]).map((x) => x.size).slice(0, 40);
  const colorMap = new Map();
  for (const row of q.all("SELECT colors_json FROM products WHERE store_id=? AND status='active'", [s.id])) {
    for (const c of JSON.parse(row.colors_json || '[]')) if (!colorMap.has(c.hex.toUpperCase())) colorMap.set(c.hex.toUpperCase(), c);
  }
  const price = q.get("SELECT MIN(price) AS min, MAX(price) AS max FROM products WHERE store_id=? AND status='active'", [s.id]);

  cache(res, 20);
  res.json({
    items: withBadges(s.id, serializeCards(rows)),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    profile: scopeDepts.length ? deptProfile(scopeDepts[0].d) : 'women',
    facets: {
      sizes: facetSizes, colors: [...colorMap.values()], price,
      attrs: sDefs.map((d) => {
        const w = [...scopeWhere]; const pr = [...scopeParams];
        for (const o of sDefs) if (o.key !== d.key && sSel.has(o.key)) { const c = sCond(o, sSel.get(o.key)); w.push(c.sql); pr.push(...c.params); }
        const rows = q.all(`SELECT j.value AS v, COUNT(DISTINCT p.id) AS n FROM products p, json_each(p.attrs_json, '$.${d.key}') j WHERE ${w.join(' AND ')} AND p.attrs_json IS NOT NULL GROUP BY j.value ORDER BY n DESC LIMIT 30`, pr);
        const byV = new Map(rows.map((r) => [String(r.v), r.n]));
        const options = d.type === 'text' ? rows.map((r) => ({ v: String(r.v), ar: String(r.v), en: String(r.v), n: r.n })) : d.options.map((o) => ({ ...o, n: byV.get(o.v) || 0 })).filter((o) => o.n > 0 || (sSel.get(d.key) || []).includes(o.v));
        return { key: d.key, name: { ar: d.ar, en: d.en }, type: d.type, options, selected: sSel.get(d.key) || [] };
      }).filter((f) => f.options.length),
    },
  });
}));

/** A product link that carries the wrong shop (e.g. opened from another shop's page): tell the page which shop really sells it. */
r.get('/product-owner/:pslug', h((req, res) => {
  const row = q.get("SELECT s.slug AS store FROM products p JOIN stores s ON s.id=p.store_id WHERE p.slug=? AND p.status='active' AND s.status='active' AND s.hidden=0 ORDER BY p.sold_count DESC, p.id DESC LIMIT 1", [req.params.pslug]);
  if (!row) throw notFound('Product');
  res.json({ store: row.store });
}));
r.get('/stores/:slug/products/:pslug', h((req, res) => {
  const s = loadStore(req.params.slug);
  let p = q.get('SELECT * FROM products WHERE store_id=? AND slug=?', [s.id, req.params.pslug]);
  if (!p && /^\d{1,9}$/.test(req.params.pslug)) p = q.get('SELECT * FROM products WHERE store_id=? AND id=?', [s.id, Number(req.params.pslug)]); // links made with the product number
  if (!p) throw notFound('Product');
  if (p.status === 'archived') {
    throw new AppError(410, 'product_archived', 'المنتج ده مش متاح حالياً');
  }
  if (p.status !== 'active') throw notFound('Product');
  q.run('UPDATE products SET views=views+1 WHERE id=?', [p.id]);
  const related = serializeCards(
    q.all(`SELECT * FROM products WHERE store_id=? AND ${ACTIVE} AND id<>? ORDER BY (category_id IS ?) DESC, sold_count DESC LIMIT 8`, [s.id, p.id, p.category_id]),
  );
  const offers = productOffers(s.id, p.id);
  const media = mediaMap(offers.map((o) => o.imageMediaId));
  const product = serializeProductDetail(p);
  // Internal product and variant codes are for store/platform staff only.
  const publicProduct = { ...product, variants: product.variants.map((variant) => {
    const publicVariant = { ...variant };
    delete publicVariant.sku;
    delete publicVariant.barcode;
    return publicVariant;
  }) };
  delete publicProduct.sku;
  delete publicProduct.barcode;
  const chain = p.department ? [p.department, ...deptAncestors(p.department)] : [];
  const chainText = chain.map((x) => { const d = listDepartments().find((k) => k.slug === x); return d ? `${d.slug} ${d.name?.ar || ''} ${d.name?.en || ''}` : x; });
  publicProduct.sizeGroup = sizeGroup(p.name_ar, chainText, product.sizes); // the site and the app remember the shopper's size per group
  res.json({ product: publicProduct, related: withBadges(s.id, related), offers: offers.map(({ imageMediaId, ...o }) => ({ ...o, image: media.get(imageMediaId) || null })) });
}));

/** "Similar to what you looked at": buyable products from the same sections as the given (recently viewed) products, best sellers first. */
r.get('/similar', h((req, res) => {
  const ids = [...new Set(String(req.query.ids || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 10);
  if (!ids.length) return res.json({ items: [] });
  const ph = ids.map(() => '?').join(',');
  const depts = [...new Set(q.all(`SELECT department FROM products WHERE id IN (${ph}) AND department IS NOT NULL`, ids).map((x) => x.department))];
  if (!depts.length) return res.json({ items: [] });
  // ?notStore=<slug>: on a product page, "similar" should come from the OTHER shops (the shopper already sees this shop's own products)
  const notStore = /^[^\s,/%]{1,80}$/.test(String(req.query.notStore || '')) ? String(req.query.notStore) : '';
  const rows = q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en FROM products p JOIN stores s ON s.id=p.store_id
    WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND (p.track_stock=0 OR p.stock>0) AND p.id NOT IN (${ph}) AND p.department IN (${depts.map(() => '?').join(',')})${notStore ? ' AND s.slug<>?' : ''}
    ORDER BY p.featured DESC, p.sold_count DESC, p.id DESC LIMIT 12`, [...ids, ...depts, ...(notStore ? [notStore] : [])]);
  cache(res, 60);
  res.json({ items: serializeCards(rows).map((c, i) => ({ ...c, store: { slug: rows[i].store_slug, name: bi(rows[i], 'store_name') } })) });
}));

/* ---------------------------------------------------------- reviews (verified buyers only, photos allowed) */
const reviewPhotos = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 3 } });

function reviewOut(rows) {
  const media = mediaMap(rows.flatMap((x) => JSON.parse(x.media_ids || '[]')));
  return rows.map((x) => ({ id: x.id, name: x.name, rating: x.rating, comment: x.comment || '', createdAt: x.created_at, verified: !!x.order_id, source: x.source || null, helpful: x.helpful || 0, fit: x.fit || null, reply: x.reply || null, replyAt: x.reply_at || null, photos: JSON.parse(x.media_ids || '[]').map((id) => media.get(id)).filter(Boolean) }));
}

r.get('/stores/:slug/products/:pslug/reviews', h((req, res) => {
  const s = loadStore(req.params.slug);
  const p = q.get("SELECT id FROM products WHERE store_id=? AND slug=? AND status='active'", [s.id, req.params.pslug]);
  if (!p) throw notFound('Product');
  const sortKey = String(req.query.sort || 'helpful');
  const stars = Number(req.query.stars) >= 1 && Number(req.query.stars) <= 5 ? Number(req.query.stars) : 0;
  const ORDER = { helpful: 'helpful DESC, (media_ids <> \'[]\') DESC, length(COALESCE(comment,\'\')) DESC, id DESC', new: 'id DESC', high: 'rating DESC, helpful DESC, id DESC', low: 'rating ASC, helpful DESC, id DESC' };
  const topic = String(req.query.topic || '');
  let rows = q.all(`SELECT * FROM reviews WHERE product_id=? AND status='published'${stars ? ' AND rating=?' : ''} ORDER BY ${ORDER[sortKey] || ORDER.helpful} LIMIT ${topic ? 300 : 40}`, stars ? [p.id, stars] : [p.id]);
  if (topic) rows = rows.filter((x) => mentions(x.comment, topic)).slice(0, 40);
  const topics = topicsOf(q.all("SELECT comment, rating FROM reviews WHERE product_id=? AND status='published' AND comment IS NOT NULL AND comment <> '' LIMIT 500", [p.id]));
  const fit = fitCounts(p.id); // one-tap answers + the ones inside reviews; null while there are too few
  const dist = [0, 0, 0, 0, 0];
  for (const d of q.all("SELECT rating, COUNT(*) AS n FROM reviews WHERE product_id=? AND status='published' GROUP BY rating", [p.id])) dist[d.rating - 1] = d.n;
  const count = dist.reduce((a, b) => a + b, 0);
  const avg = count ? Math.round((dist.reduce((a, n, i) => a + n * (i + 1), 0) / count) * 10) / 10 : 0;
  // Amazon-style «top positive» / «top critical»: the most helpful written review at ≥4★ and at ≤3★, plus a strip of the customers' own photos.
  const pick = (cond) => q.get(`SELECT * FROM reviews WHERE product_id=? AND status='published' AND ${cond} AND length(COALESCE(comment,''))>=15 ORDER BY helpful DESC, length(comment) DESC, id DESC LIMIT 1`, [p.id]);
  const hp = pick('rating>=4'), hc = pick('rating<=3');
  const [outP, outC] = [hp, hc].map((x) => (x ? reviewOut([x])[0] : null));
  const withPhotos = q.all("SELECT * FROM reviews WHERE product_id=? AND status='published' AND media_ids <> '[]' ORDER BY helpful DESC, id DESC LIMIT 8", [p.id]);
  const gallery = reviewOut(withPhotos).flatMap((r) => r.photos.map((ph) => ({ reviewId: r.id, photo: ph }))).slice(0, 8);
  cache(res, 15);
  res.json({ productId: p.id, topics, highlights: { positive: outP, critical: outC && (!outP || outC.id !== outP.id) ? outC : null }, gallery, summary: { avg, count, dist, fit }, items: reviewOut(rows) });
}));

/**
 * «قيّم المنتج» from the product page. Only a customer who really received this product can get the review form:
 *  - signed in → we look at their own delivered orders (account or same phone);
 *  - guest → order number + the phone on that order (same proof as the order-tracking page).
 * Answer = the private order token the existing review form already uses. A wrong guess is a plain 404 and counts against the same rate limit as order tracking.
 */
r.post('/stores/:slug/products/:pslug/review-access', h((req, res) => {
  const recent = trackGuard(req);
  const s = loadStore(req.params.slug);
  const p = q.get("SELECT id FROM products WHERE store_id=? AND slug=? AND status='active'", [s.id, req.params.pslug]);
  if (!p) throw notFound('Product');
  const b = z.object({ number: z.string().trim().max(30).optional(), phone: z.string().trim().max(20).optional(), tokens: z.array(z.string().regex(/^[A-Za-z0-9_-]{10,40}$/)).max(40).optional() }).parse(req.body || {});
  const me = buyerFromReq(req);
  const base = `SELECT o.id, o.number, o.track_token, o.phone, o.buyer_id,
      (SELECT COUNT(*) FROM reviews r WHERE r.order_id=o.id AND r.product_id=?) AS reviewed
    FROM orders o WHERE o.store_id=? AND o.status='delivered' AND o.track_token IS NOT NULL
      AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id=o.id AND oi.product_id=?)`;
  let rows = [];
  // 1) the private order links this device already remembers (no typing, no account)
  if (b.tokens?.length) rows = q.all(`${base} AND o.track_token IN (${b.tokens.map(() => '?').join(',')}) ORDER BY o.id DESC LIMIT 20`, [p.id, s.id, p.id, ...b.tokens]);
  if (!rows.length && b.number && b.phone) {
    rows = q.all(`${base} AND UPPER(o.number)=UPPER(?) ORDER BY o.id DESC LIMIT 1`, [p.id, s.id, p.id, b.number]).filter((o) => normPhone(o.phone) === normPhone(b.phone));
    if (!rows.length) {
      // the order may exist but not be delivered / not contain this product: tell apart only for a correct number+phone pair, never for a wrong guess
      const any = q.get('SELECT phone FROM orders WHERE UPPER(number)=UPPER(?)', [b.number]);
      if (!any || normPhone(any.phone) !== normPhone(b.phone)) trackMiss(req, recent);
      return res.json({ eligible: false, reason: 'not_received' });
    }
  } else if (!rows.length && me) {
    const last10 = (v) => String(v || '').replace(/\D/g, '').slice(-10);
    rows = q.all(`${base} AND (o.buyer_id=? OR o.phone LIKE ?) ORDER BY o.id DESC LIMIT 20`, [p.id, s.id, p.id, me.id, `%${last10(me.phone)}`]).filter((o) => o.buyer_id === me.id || last10(o.phone) === last10(me.phone));
  } else if (!rows.length && !b.tokens?.length) {
    throw new AppError(422, 'validation_failed', 'Order number and phone are required.');
  }
  if (!rows.length) return res.json({ eligible: false, reason: 'not_received' });
  const open = rows.find((o) => !o.reviewed);
  if (!open) return res.json({ eligible: false, reason: 'reviewed' });
  res.json({ eligible: true, token: open.track_token, number: open.number });
}));

/** «مفيد» — one vote per browser per review; pressing again takes it back. */
r.post('/reviews/:id/helpful', h((req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw notFound('Review');
  const b = z.object({ vid: z.string().min(12).max(40).regex(/^[A-Za-z0-9_-]+$/) }).parse(req.body);
  checkRateLimit(`public:review-vote:${req.ip}`, { max: 60, windowMs: 3600e3, code: 'rate_limited', message: 'Too many votes, try again later.' });
  const rv = q.get("SELECT id FROM reviews WHERE id=? AND status='published'", [id]);
  if (!rv) throw notFound('Review');
  const voter = crypto.createHash('sha256').update(`${b.vid}|rv`).digest('hex').slice(0, 20);
  let voted = false;
  tx(() => {
    if (q.get('SELECT 1 AS x FROM review_votes WHERE review_id=? AND voter=?', [id, voter])) q.run('DELETE FROM review_votes WHERE review_id=? AND voter=?', [id, voter]);
    else { q.run('INSERT INTO review_votes (review_id, voter) VALUES (?,?)', [id, voter]); voted = true; }
    q.run('UPDATE reviews SET helpful=(SELECT COUNT(*) FROM review_votes WHERE review_id=?) WHERE id=?', [id, id]);
  });
  res.json({ voted, helpful: q.get('SELECT helpful FROM reviews WHERE id=?', [id])?.helpful || 0 });
}));

r.post('/track/:token/review', reviewPhotos.array('photos', 3), h(async (req, res) => {
  const recent = trackGuard(req);
  const o = /^[A-Za-z0-9_-]{10,40}$/.test(req.params.token) ? q.get('SELECT * FROM orders WHERE track_token=?', [req.params.token]) : null;
  if (!o) trackMiss(req, recent);
  if (o.status !== 'delivered') throw new AppError(409, 'review_not_delivered', 'You can review once the order is delivered.');
  const b = z.object({ productId: z.coerce.number().int().positive(), rating: z.coerce.number().int().min(1).max(5), comment: z.string().trim().max(600).optional().default(''), fit: z.enum(['small', 'true', 'large']).optional() }).parse(req.body);
  if (!q.get('SELECT 1 AS x FROM order_items WHERE order_id=? AND product_id=?', [o.id, b.productId])) throw notFound('Product');
  if (q.get('SELECT 1 AS x FROM reviews WHERE order_id=? AND product_id=?', [o.id, b.productId])) throw new AppError(409, 'review_exists', 'You already reviewed this product.');
  checkRateLimit(`public:review:${req.ip}`, { max: 20, windowMs: 3600e3, code: 'rate_limited', message: 'Too many reviews, try again later.' });
  const ids = [];
  for (const f of req.files || []) {
    const m = await processImage(f.buffer, { storeId: o.store_id, kind: 'review', alt: null });
    q.run('UPDATE media SET attached=1 WHERE id=?', [m.id]);
    ids.push(m.id);
  }
  const name = String(o.customer_name || '').trim().split(/\s+/)[0] || 'عميل';
  tx(() => {
    insert('reviews', { store_id: o.store_id, product_id: b.productId, order_id: o.id, name, rating: b.rating, comment: b.comment || null, fit: b.fit || null, media_ids: JSON.stringify(ids), status: 'published', created_at: nowIso() });
    if (b.fit) saveFit(o.id, b.productId, q.val('SELECT size FROM order_items WHERE order_id=? AND product_id=? ORDER BY id LIMIT 1', [o.id, b.productId]), b.fit); // the newest answer wins
    recomputeRatings(b.productId, o.store_id);
  });
  notifyStore(o.store_id, b.rating <= 2
    ? { title: `تقييم ${b.rating} نجمة محتاج ردّك ⚠️`, body: `${b.comment ? `«${String(b.comment).slice(0, 120)}»` : 'عميل مش راضي عن منتجك'}. ردّك السريع بيغيّر رأيه ويحمي سمعة محلك.`, url: '/dashboard/reviews', tag: `review-${o.id}` }
    : { title: `تقييم جديد ${'★'.repeat(b.rating)}`, body: b.comment || 'عميل قيّم منتجك', url: '/dashboard/reviews' });
  res.status(201).json({ ok: true, reward: rewardReview(o, ids.length) });
}));

/* Site-wide visit beacon (one per browser session). Counts unique visitors per Cairo day without storing any IP or raw id. */
r.post('/site/visit', h((req, res) => {
  const b = z.object({ vid: z.string().min(12).max(40), src: z.string().max(20).optional(), camp: z.string().max(40).optional() }).safeParse(req.body);
  if (b.success) recordSiteVisit({ vid: b.data.vid, src: b.data.src, camp: b.data.camp, ua: req.get('user-agent') });
  res.status(204).end();
}));

/* Visitor journey beacon: pages, searches, cart/checkout steps, errors, leave. Sent in batches by web/src/lib/journey.js (sendBeacon on exit). Never fails the page. */
r.post('/site/journey/push', h((req, res) => {
  checkRateLimit(`public:visitor-push:${req.ip}`, { max: 30, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many requests. Please wait a few minutes.' });
  const b = z.object({ vid: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/), subscription: z.object({ endpoint: z.string().url().max(600), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }) }).parse(req.body);
  subscribeVisitor(b.vid, b.subscription);
  res.status(201).json({ ok: true });
}));
/* The personal card for visitors without notifications. POST keeps the visitor id out of URLs and logs. */
const vidBody = z.string().regex(/^[A-Za-z0-9_-]{12,40}$/);
r.post('/site/journey/message', h((req, res) => {
  checkRateLimit(`public:site-msg:${req.ip}`, { max: 120, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many requests. Please wait a few minutes.' });
  const { vid, has_cart: hasCart } = z.object({ vid: vidBody, has_cart: z.boolean().default(true) }).parse(req.body);
  res.set('Cache-Control', 'no-store'); res.json({ message: messageFor(vid, { buyer: buyerFromReq(req), hasCart }) });
}));
r.post('/site/journey/message/:id', h((req, res) => {
  checkRateLimit(`public:site-msg:${req.ip}`, { max: 120, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many requests. Please wait a few minutes.' });
  const { vid, action } = z.object({ vid: vidBody, action: z.enum(['click', 'close']) }).parse(req.body);
  res.json({ ok: answerMessage(vid, req.params.id, action, { buyer: buyerFromReq(req) }) });
}));
r.post('/site/journey/whatsapp', h((req, res) => {
  checkRateLimit(`public:wa-optin:${req.ip}`, { max: 10, windowMs: 60 * 60e3, code: 'rate_limited', message: 'Too many requests. Please try again later.' });
  const b = z.object({ vid: vidBody, phone: z.string().max(20), name: z.string().trim().max(40).default(''), consent: z.literal(true) }).parse(req.body);
  res.status(201).json(saveWaOptin(b.vid, b));
}));
r.post('/site/journey', h((req, res) => {
  recordJourney(req.body, { ip: req.get('cf-connecting-ip') || req.ip || '', ua: req.get('user-agent') || '', buyerId: buyerFromReq(req)?.id ?? null });
  res.status(204).end();
}));

r.post('/site/conversion', h((req, res) => {
  const b = z.object({ src: z.string().max(20).optional(), camp: z.string().max(40).optional() }).safeParse(req.body);
  if (b.success) recordConversion({ src: b.data.src, camp: b.data.camp, ua: req.get('user-agent') });
  res.status(204).end();
}));

r.post('/site/event', h((req, res) => {
  const b = z.object({ name: z.string().max(30) }).safeParse(req.body);
  if (b.success && !/bot|crawl|spider|headless/i.test(req.get('user-agent') || '')) trackEvent(b.data.name);
  res.status(204).end();
}));

/** Crawlers run the page's scripts too: Google alone used to add thousands of «visits» to the shops while the site-wide counter ignored it. */
const isBot = (req) => BOT.test(String(req.get('user-agent') || ''));

r.post('/stores/:slug/visit', h((req, res) => {
  if (isBot(req)) return res.status(204).end();
  const s = loadStore(req.params.slug);
  const day = cairoDay();
  q.run('INSERT INTO store_visits (store_id, day, visits) VALUES (?,?,1) ON CONFLICT(store_id, day) DO UPDATE SET visits=visits+1', [s.id, day]);
  res.status(204).end();
}));

r.post('/stores/:slug/page-view', h((req, res) => {
  if (isBot(req)) return res.status(204).end();
  const s = loadStore(req.params.slug);
  const body = z.object({ path: z.string().trim().min(1).max(1500) }).parse(req.body); // Arabic product links are percent-encoded (9 chars per letter), so allow long raw paths
  let path = body.path.split(/[?#]/, 1)[0];
  try { path = decodeURIComponent(path); } catch { /* keep raw */ }
  path = path.slice(0, 300);
  // the link may carry an OLD store address (store_slug_aliases): count it as the same shop and record it under the current address
  // (compared case-insensitively too: a shared link typed as /s/Berry is still the same shop)
  const seg = /^\/s\/([^/]+)/.exec(path)?.[1];
  if (seg && seg !== s.slug && [req.params.slug, s.slug].some((x) => String(x).toLowerCase() === seg.toLowerCase())) path = `/s/${s.slug}${path.slice(3 + seg.length)}`;
  const storePath = `/s/${s.slug}`;
  if ((path !== storePath && !path.startsWith(`${storePath}/`)) || path.includes('..')) throw badRequest('invalid_page', 'Invalid store page.');
  const suffix = path.slice(storePath.length) || '/';
  const pageType = suffix === '/' ? 'store' : suffix.startsWith('/p/') ? 'product' : suffix === '/categories' || suffix.startsWith('/categories/') ? 'category' : suffix === '/shop' ? 'catalog' : 'page';
  const day = cairoDay();
  q.run(`INSERT INTO store_page_views (store_id, day, path, page_type, views) VALUES (?,?,?,?,1)
    ON CONFLICT(store_id, day, path) DO UPDATE SET views=views+1`, [s.id, day, path, pageType]);
  res.status(204).end();
}));

const giftChoices = z.record(z.string(), z.coerce.number().int()).optional().nullable();
/** a mobile number however it was typed (Arabic digits, +20, spaces) → 01XXXXXXXXX */
/** Optional phone on a price request: tidied when it is a number, left alone when it is a Google account key («g_…») or missing. */
const anyPhone = (v) => (typeof v === 'string' && !/^g_/i.test(v) ? normPhone(v) : v);
const egMobile = z.string().trim().max(30).transform(normPhone).refine((p) => /^01[0125][0-9]{8}$/.test(p), 'phone_invalid');
const cartItems = z.array(z.object({ productId: z.coerce.number().int(), variantId: z.coerce.number().int().nullable().optional(), qty: z.coerce.number().int().min(1).max(20), color: z.string().trim().max(20).nullable().optional(), size: z.string().trim().max(40).nullable().optional(), tryVariantId: z.coerce.number().int().positive().nullable().optional() })).min(1).max(50);

/** "Send me two sizes": which basket lines can have a second size sent along to try, and which sizes. Public product data only. */
/** Trying at the door is a Banha service: shipping companies elsewhere do not wait for it. The same rule as web/src/lib/tryOn.js. */
const tryOnPlace = ({ governorate = '', city = '' }) => governorate === 'Qalyubia' && (/^(بنها|banha|benha)( |$|،)/i.test(city.trim()) || isBanhaTown(city));
r.post('/marketplace/try-options', h((req, res) => {
  const body = z.object({
    phone: z.string().trim().max(20).optional(),
    items: z.array(z.object({ slug: z.string().trim().min(1).max(80), productId: z.coerce.number().int(), variantId: z.coerce.number().int().nullable().optional(), qty: z.coerce.number().int().min(1).max(20).optional() })).min(1).max(60),
  }).parse(req.body);
  const items = [];
  for (const it of body.items) {
    const st = q.get("SELECT id FROM stores WHERE slug=? AND status='active' AND hidden=0", [it.slug]);
    const r1 = st && it.variantId && (it.qty || 1) === 1 ? tryAlternatives(st.id, it.productId, it.variantId) : { eligible: false, alts: [] };
    items.push({ slug: it.slug, productId: it.productId, variantId: it.variantId ?? null, eligible: r1.eligible, alts: r1.alts, mainSize: r1.mainSize || null });
  }
  const phone = /^01[0125][0-9]{8}$/.test(normPhone(body.phone || '')) ? normPhone(body.phone) : null;
  res.json({ items, blockedUntil: phone ? tryRecord(phone).blockedUntil : null });
}));

/* Pieces in a basket that cannot be exchanged (the piece opted out, or the whole store accepts no exchanges), so the shopper knows before ordering. */
r.post('/marketplace/final-sale', h((req, res) => {
  const body = z.object({ items: z.array(z.object({ slug: z.string().trim().min(1).max(80), productId: z.coerce.number().int() })).min(1).max(60) }).parse(req.body);
  const seen = new Set(); const items = [];
  for (const it of body.items) {
    const key = `${it.slug}:${it.productId}`; if (seen.has(key)) continue; seen.add(key);
    const row = q.get(`SELECT p.id, p.name_ar, p.name_en, p.no_return, s.return_days FROM products p JOIN stores s ON s.id=p.store_id WHERE s.slug=? AND p.id=?`, [it.slug, it.productId]);
    if (row && (row.no_return || (row.return_days ?? 3) <= 0)) items.push({ productId: row.id, slug: it.slug, name: { ar: row.name_ar, en: row.name_en || row.name_ar } });
  }
  res.json({ items });
}));

r.post('/stores/:slug/quote', h((req, res) => {
  const s = loadStore(req.params.slug);
  const body = z.object({ items: cartItems, coupon: z.string().max(40).optional().nullable(), phone: z.string().max(20).optional().nullable(), gifts: giftChoices }).parse(req.body);
  const qt = quote(s, body.items, body.coupon, { phone: anyPhone(body.phone), giftChoices: body.gifts });
  const media = mediaMap(qt.lines.map((l) => l.mediaId));
  res.json({ ...qt, lines: qt.lines.map((l) => ({ ...l, image: media.get(l.mediaId) || null })) });
}));

/* Returning buyer: pre-fill the checkout from the phone number. Only the first name and the area for anyone; the full details need the device token issued at order time. */
r.post('/marketplace/returning', h((req, res) => {
  checkRateLimit(`public:returning:${req.ip}`, { max: 30, windowMs: 600e3, code: 'rate_limited', message: 'Too many requests.' });
  const body = z.object({ phone: z.string().trim().max(20), token: z.string().max(600).optional() }).parse(req.body);
  res.json(returningFor(normPhone(body.phone), body.token));
}));

/** Which stores in a shopper's basket are no longer open (closed, suspended or removed), so the checkout can drop them instead of getting stuck. */
r.post('/marketplace/cart-check', h((req, res) => {
  const { slugs, city } = z.object({ slugs: z.array(z.string().trim().min(1).max(80)).min(1).max(40), city: z.string().trim().max(120).optional() }).parse(req.body);
  const closed = []; const days = {}; const promise = {}; // days: each open store's promised delivery time (not set = 1 day / 24 hours); promise: the same for THIS destination (inside Banha = that time, elsewhere = up to 3 days)
  for (const slug of new Set(slugs)) { try { const s = loadStore(slug); days[slug] = Math.max(1, Number(s.delivery_days) || 1); promise[slug] = deliveryPromise(days[slug], storeNearBanha(s.lat, s.lng, s.delivery_days), city); } catch { closed.push(slug); } }
  res.json({ closed, days, promise });
}));

/**
 * Shipments of one basket. Stores with the same delivery time always travel together. When the basket mixes different times the shopper
 * chooses: ONE shipment (everything arrives with the slowest store, one delivery fee) or SPLIT (a shipment per delivery time: each arrives
 * on its own day with its own delivery fee). entries = [{ slug, storeId, qt, days }]; returns one group per shipment.
 */
const daysOf = (store) => Math.max(1, Number(store.delivery_days) || 1);
function shipmentGroups(entries, governorate, city, mode) {
  const times = [...new Set(entries.map((e) => e.days))].sort((a, b) => a - b);
  const plan = mode === 'split' && times.length > 1 ? times.map((d) => entries.map((e, i) => (e.days === d ? i : -1)).filter((i) => i >= 0)) : [entries.map((_, i) => i)];
  // Like the big marketplaces: the free-delivery threshold is judged on the WHOLE basket, so splitting into shipments never makes the shopper lose it.
  const basketNet = entries.reduce((sum, e) => sum + e.qt.subtotal - e.qt.discount, 0);
  const basketIds = entries.map((e) => e.storeId);
  return plan.map((idxs) => {
    const es = idxs.map((i) => entries[i]);
    const bd = computeBasketDelivery(es.map((e) => e.slug), governorate, city);
    const platformFree = platformFreeApplies(basketNet, basketIds);
    const shipCamp = platformFree ? shippingCampaignOnly(basketNet, basketIds) : null; // delivery made free ONLY by a free-shipping campaign: what the shopper would have paid is Twist's cost
    const needsFee = es.some((e) => e.qt.shipping > 0);
    const pendingFee = needsFee && !platformFree && !bd.matched; // area not on the price list: placed without a fee, customer service calls with the cost
    const split = splitSharedDeliveryFee(bd.fee, es.map((e) => ({ freeShipping: platformFree || e.qt.shipping === 0 })));
    const campaignSplit = shipCamp ? splitSharedDeliveryFee(bd.fee, es.map((e) => ({ freeShipping: e.qt.shipping === 0 && !e.qt.campaignShipping }))) : null;
    return { idxs, slugs: es.map((e) => e.slug), days: Math.max(...es.map((e) => e.days)), bd, platformFree, shipCamp, needsFee, pendingFee, split, campaignSplit };
  });
}

r.post('/marketplace/delivery-fee', h((req, res) => {
  const body = z.object({ governorate: z.string().trim().min(2).max(40), city: z.string().trim().min(2).max(60), phone: z.string().max(20).optional().nullable(), shipments: z.enum(['together', 'split']).optional(), stores: z.array(z.object({ slug: z.string().trim().min(1).max(80), items: cartItems, coupon: z.string().trim().max(40).optional().nullable(), gifts: giftChoices })).min(1).max(20) }).parse(req.body);
  if (new Set(body.stores.map((s) => s.slug)).size !== body.stores.length) throw badRequest('duplicate_store', 'A store can only appear once.');
  const stores = body.stores.map((s) => loadStore(s.slug));
  const storeQuotes = body.stores.map(({ items, coupon, gifts }, i) => quote(stores[i], items, coupon, { phone: anyPhone(body.phone), giftChoices: gifts }));
  const entries = body.stores.map((s, i) => ({ slug: s.slug, storeId: storeQuotes[i].storeId, qt: storeQuotes[i], days: daysOf(stores[i]) }));
  const feeOf = (g) => (g.needsFee && !g.platformFree ? g.split.customerFee : 0);
  const sum = (gs) => ({ fee: gs.reduce((a, g) => a + feeOf(g), 0), pending: gs.some((g) => g.pendingFee) });
  const groups = shipmentGroups(entries, body.governorate, body.city, body.shipments);
  const first = groups[0];
  const storeShares = []; groups.forEach((g) => g.idxs.forEach((i, k) => { storeShares[i] = g.split.storeShares[k]; }));
  const mixed = new Set(entries.map((e) => e.days)).size > 1 ? { // the shopper picks: one shipment with the slowest store, or one shipment per delivery time
    stores: Object.fromEntries(entries.map((e) => [e.slug, e.days])),
    together: { ...sum(shipmentGroups(entries, body.governorate, body.city, 'together')), days: Math.max(...entries.map((e) => e.days)) },
    split: { ...sum(shipmentGroups(entries, body.governorate, body.city, 'split')), groups: shipmentGroups(entries, body.governorate, body.city, 'split').map((g) => ({ slugs: g.slugs, days: g.days })) },
  } : null;
  res.json({
    platformFree: groups.every((g) => g.platformFree),
    fee: groups.reduce((a, g) => a + feeOf(g), 0), feeStatus: groups.some((g) => g.pendingFee) ? 'pending' : 'confirmed', fullRouteFee: groups.reduce((a, g) => a + g.bd.fee, 0), storeShares,
    matched: groups.every((g) => g.bd.matched), reason: groups.find((g) => !g.bd.matched)?.bd.reason ?? first.bd.reason, scope: first.bd.scope, pickupStops: groups.reduce((a, g) => a + g.bd.stopCount, 0), pickupZones: groups.reduce((a, g) => a + g.bd.zones.length, 0),
    breakdown: groups.length === 1 ? { zones: first.bd.zones.map(({ courierCost, ...z }) => z), subtotal: first.bd.subtotal, percent: first.bd.percent, discount: first.bd.discount, total: first.bd.fee } : null,
    shipments: groups.length, mixed,
  });
}));

r.get('/marketplace/free-shipping', h((_req, res) => {
  const s = getPlatformFreeShipping();
  const c = publicSaleCampaigns().shipping; // a live free-shipping campaign overrides the standing setting while it runs (unless the standing one is more generous)
  if (c && !c.scoped && (!s.enabled || c.min < s.over)) return res.json({ enabled: true, over: c.min, campaign: true, endsAt: c.endsAt, name: c.name });
  res.json(s);
}));

/** Live Twist-wide sale campaigns (discount + free shipping) for the countdown, top bar, falling effect and hero banner. */
r.get('/campaigns/active', h((_req, res) => { res.set('Cache-Control', 'public, max-age=10'); res.json(publicSaleCampaigns()); }));

/** Does the area the shopper typed look like a real place? Never blocks by itself: {real: null} = could not tell. */
r.post('/marketplace/check-area', h(async (req, res) => {
  checkRateLimit(`public:check-area:${req.ip}`, { max: 30, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many requests. Please wait a few minutes.' });
  const { city, governorate } = z.object({ city: z.string().trim().min(2).max(60), governorate: z.string().trim().max(40).optional().default('') }).parse(req.body);
  res.json({ real: await areaIsReal(city, governorate) });
}));

r.get('/marketplace/delivery-areas', h((_req, res) => {
  const rows = q.all("SELECT id, governorate, city, fee, distance_km, lat, lng FROM delivery_rates WHERE city <> '*' ORDER BY id");
  res.json({
    areas: rows.map((r) => ({
      id: r.id,
      governorate: r.governorate,
      city: r.city,
      banha: isBanhaTown(r.city), // a neighbourhood inside Banha itself
      fee: r.fee,
      distanceKm: r.distance_km == null ? null : Number(r.distance_km),
      lat: r.lat == null ? null : Number(r.lat),
      lng: r.lng == null ? null : Number(r.lng),
    })),
    governorates: getGovernorateFees(), // a fixed price for the rest of each governorate, when the admin set one
  });
}));

/** Customer instructions: plain text only, max 500 characters. Markup is stripped (and the UI escapes on display anyway). */
export const cleanComment = (v) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E]/g, '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const commentField = z.string().max(500, 'comment_too_long').optional().default('').transform(cleanComment);

const withGift = (b) => ({ ...b, notes: giftNotes(b.gift, b.notes) });
const orderSchema = z.object({
  name: z.string().trim().min(2, 'name_required').max(80),
  phone: egMobile,
  governorate: z.string().trim().min(2, 'governorate_required').max(40),
  city: z.string().trim().min(2, 'city_required').max(60),
  address: z.string().trim().min(6, 'address_required').max(240),
  notes: commentField,                 // general order instructions
  gift: giftField,                     // «ابعتها هدية»: written into the notes (lib/gift.js)
  storeNote: commentField,             // instructions for this store
  coupon: z.string().trim().max(40).optional().nullable(),
  items: cartItems,
  gifts: giftChoices,
  expectedTotal: z.number().int().min(0).max(10000000).optional(),
  idempotencyKey: z.string().trim().min(8).max(80).optional(),
});

function freshTrackToken() {
  let t;
  do t = crypto.randomBytes(12).toString('base64url'); while (q.val('SELECT 1 FROM orders WHERE track_token=?', [t]));
  return t;
}

function nextOrderNumber(storeId, storeCode) {
  const prefix = `${storeCode}-`;
  const maxSeq = Number(
    q.val(
      'SELECT MAX(CAST(SUBSTR(number, ?) AS INTEGER)) FROM orders WHERE store_id=? AND number LIKE ?',
      [prefix.length + 1, storeId, `${prefix}%`],
    ) || 10000,
  );
  const countSeq = Number(q.val('SELECT COUNT(*) FROM orders WHERE store_id=?', [storeId]) || 0) + 10000;
  let seq = Math.max(maxSeq, countSeq) + 1;
  while (q.val('SELECT 1 FROM orders WHERE number=?', [`${prefix}${seq}`])) seq++; // order numbers are unique across all stores: never reuse one
  return `${prefix}${seq}`;
}

function deductOrderLineStock(l) {
  const tracked = l.trackStock ?? Boolean(q.val('SELECT track_stock FROM products WHERE id=?', [l.productId]));
  if (l.variantId && tracked) {
    const ch = q.run('UPDATE variants SET stock=stock-? WHERE id=? AND stock>=?', [l.qty, l.variantId, l.qty]).changes;
    if (!ch) throw new AppError(409, 'cart_changed', 'Some items in your cart are no longer available.');
  }
  if (tracked) {
    const ch = q.run('UPDATE products SET stock=stock-?, sold_count=sold_count+? WHERE id=? AND stock>=?', [l.qty, l.qty, l.productId, l.qty]).changes;
    if (!ch) throw new AppError(409, 'cart_changed', 'Some items in your cart are no longer available.');
  } else {
    q.run('UPDATE products SET sold_count=sold_count+? WHERE id=?', [l.qty, l.productId]);
  }
}

function consumeCouponAtomically(coupon) {
  if (!coupon) return;
  const tbl = coupon.source === 'platform' ? 'platform_coupons' : 'offers';
  const ch = q.run(
    `UPDATE ${tbl} SET usage_count=usage_count+1 WHERE id=? AND (usage_limit IS NULL OR usage_count < usage_limit)`,
    [coupon.id],
  ).changes;
  if (!ch) throw new AppError(409, 'coupon_used_up', 'This coupon can no longer be applied.');
}

r.post('/stores/:slug/orders', h((req, res) => {
  checkRateLimit(`public:order:${req.ip}`, { max: 30, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many orders placed in a short time. Please wait a few minutes.' });
  const s = loadStore(req.params.slug);
  const body = withGift(orderSchema.parse(req.body));
  assertCustomerAllowed(body.phone, req);
  const result = tx(() => {
    if (body.idempotencyKey) {
      const existing = q.get('SELECT id, number, total, track_token FROM orders WHERE store_id=? AND idempotency_key=?', [s.id, body.idempotencyKey]);
      if (existing) return { number: existing.number, total: existing.total, trackToken: existing.track_token, orderId: existing.id, duplicate: true };
    }
    const qt = quote(s, body.items, body.coupon, { phone: anyPhone(body.phone), giftChoices: body.gifts });
    if (body.coupon && qt.couponError) throw new AppError(409, qt.couponError, 'This coupon can no longer be applied.'); // never charge more than the customer was shown
    if (qt.hasErrors) throw new AppError(409, 'cart_changed', 'Some items in your cart are no longer available.', { lines: qt.lines });
    const tryReq = prepareTry(s, body.items, body.phone, tryOnPlace(body)); // a second size to try at the door (shop opted in per product)
    if (body.expectedTotal != null && body.expectedTotal !== qt.total) throw new AppError(409, 'price_changed', 'The offers or prices changed. Please review the updated total.', { total: qt.total });
    const now = nowIso();
    let customer = q.get('SELECT * FROM customers WHERE store_id=? AND phone=?', [s.id, body.phone]);
    if (!customer) {
      const id = insert('customers', { store_id: s.id, name: body.name, phone: body.phone, governorate: body.governorate, city: body.city, address: body.address, created_at: now });
      customer = { id };
    }
    q.run('UPDATE customers SET name=?, governorate=?, city=?, address=?, orders_count=orders_count+1, total_spent=total_spent+?, last_order_at=? WHERE id=?',
      [body.name, body.governorate, body.city, body.address, qt.total, now, customer.id]);
    const number = nextOrderNumber(s.id, s.code);
    const trackToken = freshTrackToken();
    const orderId = insert('orders', {
      store_id: s.id, number, customer_id: customer.id, customer_name: body.name, phone: body.phone,
      governorate: body.governorate, city: body.city, address: body.address, notes: body.notes, store_note: body.storeNote || null,
      status: 'pending', delivery_by: 'platform', subtotal: qt.subtotal, discount: qt.discount, promo_discount: qt.promoDiscount || 0, shipping: qt.shipping, total: qt.total,
      shipping_free: qt.shipping === 0 ? 1 : 0,
      coupon_code: qt.coupon?.code ?? null, platform_discount: qt.platformDiscount || 0, campaign_id: qt.campaignId || null, campaign_discount: qt.campaignDiscount || 0, campaign_ship_id: qt.campaignShipping ? qt.campaignShipId : null, campaign_shipping: qt.campaignShipping || 0, track_token: trackToken, buyer_id: buyerFromReq(req)?.id ?? null, idempotency_key: body.idempotencyKey || null, created_at: now, updated_at: now,
    });
    recordOrderPromotions(orderId, s.id, qt, now);
    for (const l of qt.lines) {
      insert('order_items', { order_id: orderId, product_id: l.productId, variant_id: l.variantId, name_ar: l.name.ar, name_en: l.name.en, media_id: l.mediaId, color: l.color, size: l.size, price: l.price, qty: l.qty, ...promoItemCols(l) });
      deductOrderLineStock(l);
    }
    insert('order_events', { order_id: orderId, status: 'pending', note: null, created_at: now });
    attachTry(orderId, tryReq, now);
    consumeCouponAtomically(qt.coupon);
    return { number, total: qt.total, trackToken, orderId, hasTry: !!tryReq, trySize: tryReq?.altSize };
  });
  if (result.duplicate) {
    delete result.orderId;
    return res.status(200).json({ order: result });
  }
  if (s.auto_whatsapp) {
    sendNewOrderAlert(s, result.orderId)
      .then((r) => { if (r.sent) console.log(`[whatsapp] ${result.number} → ${r.to}`); else console.log(`[whatsapp] ${result.number} skipped: ${r.skipped}`); })
      .catch((e) => console.error(`[whatsapp] ${result.number} failed: ${e.message}`));
  }
  notifyCustomerOrderPlaced({ phone: body.phone, name: body.name, number: result.number, token: result.trackToken, orderId: result.orderId });
  notifyStore(s.id, { title: `طلب جديد 🛍️ ${result.number}`, body: `${body.name} · ${result.total} ج.م${result.hasTry ? ` · تجربة مقاسين (جهّز مقاس ${result.trySize} كمان)` : ''}`, url: `/dashboard/orders/${result.orderId}`, tag: `order-${result.orderId}` });
  notifyAdminFcm({ title: `طلب جديد على ${s.name_ar || 'محل'} 🛍️`, body: `طلب رقم ${result.number} · العميل: ${body.name} · ${result.total} ج.م · مستني تأكيد المحل`, url: `/admin/orders/${result.orderId}`, tag: `a-order-${result.orderId}` });
  notifyPlatformAlert(`طلب جديد من ${s.name_ar} 🛍️ ${result.number} بقيمة ${result.total} ج.م للعميل ${body.name}`, { push: false, wa: !waMuted('platform_new') });
  result.waAuto = Boolean(s.auto_whatsapp && s.whatsapp) && isWhatsAppConfigured(); // the page then skips the manual «send to the store» step
  delete result.orderId;
  res.status(201).json({ order: result });
}));

/* ---------------------------------------------------------- "reserve & try in store"
 * The shopper holds a piece for a few hours (store setting, default 24 h), goes to the shop, tries it on and pays there.
 * Recorded as a normal order with delivery_by='pickup', no delivery fee, payment in the shop; stock is held like any order
 * and comes back automatically if the time runs out (lib/reserve.js). */
const reserveSchema = z.object({
  name: z.string().trim().min(2, 'name_required').max(80),
  phone: egMobile,
  notes: z.string().trim().max(300).optional().default(''),
  branch: z.string().trim().max(60).optional().default(''), // which branch the shopper will come to (only when the store has branches)
  items: z.array(z.object({ productId: z.coerce.number().int(), variantId: z.coerce.number().int().nullable().optional(), qty: z.coerce.number().int().min(1).max(3) })).min(1).max(3),
});

/** A named branch of the store (from stores.branches_json), or null. */
function branchOf(s, name) {
  if (!name) return null;
  try { const list = JSON.parse(s.branches_json || '[]'); return (Array.isArray(list) ? list : []).find((b) => b.name === name) || null; } catch { return null; }
}
/** Where/how to reach the shop for a pickup: the branch's own address, map link and number when it has them, else the store's. */
function pickupInfo(s, br) {
  if (!br) return { address: bi(s, 'address'), phone: s.phone || null, whatsapp: s.whatsapp || null, mapUrl: s.map_url || null, lat: s.lat ?? null, lng: s.lng ?? null };
  const addr = br.address || '';
  return { address: addr ? { ar: addr, en: addr } : bi(s, 'address'), phone: br.phone || s.phone || null, whatsapp: br.phone || s.whatsapp || null,
    mapUrl: br.map_url || (addr ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(/بنها|banha/i.test(addr) ? addr : `${addr} بنها`)}` : null), lat: null, lng: null };
}
r.post('/stores/:slug/reserve', h((req, res) => {
  const s = loadStore(req.params.slug);
  const hours = s.reserve_hours ?? 24;
  if (!hours) throw new AppError(409, 'reserve_off', 'This store does not take reservations.');
  const body = reserveSchema.parse(req.body);
  assertCustomerAllowed(body.phone, req);
  const branch = branchOf(s, body.branch);
  if (branch) body.notes = `الفرع: ${branch.name}${body.notes ? ` — ${body.notes}` : ''}`; // the shop sees it in the order note
  checkRateLimit(`public:reserve:${req.ip}`, { max: 8, windowMs: 3600e3, code: 'rate_limited', message: 'Too many requests, try again later.' });
  // once WhatsApp sign-in is live, a reservation needs a number proved by a code (no fake numbers)
  if (waAuthReady()) {
    const me = buyerFromReq(req);
    if (!me || !me.phone_verified || me.phone !== body.phone) throw new AppError(401, 'verify_phone', 'Confirm your number with the WhatsApp code first.');
  }
  const record = reserveRecord(body.phone);
  if (record.blockedUntil) throw new AppError(403, 'reserve_blocked', 'Reservations are paused for this number for a while.', { until: record.blockedUntil });
  const open = q.val("SELECT COUNT(*) FROM orders WHERE store_id=? AND phone=? AND delivery_by='pickup' AND status IN ('pending','confirmed')", [s.id, body.phone]);
  if (open >= 3) throw new AppError(409, 'too_many_reservations', 'You already have reservations waiting at this store.');
  const result = tx(() => {
    const qt = quote(s, body.items, null, { phone: body.phone });
    if (qt.hasErrors) throw new AppError(409, 'cart_changed', 'This piece is no longer available.', { lines: qt.lines });
    const now = nowIso();
    const until = confirmDeadline(s).toISOString(); // first the shop confirms; the hold time starts then
    let customer = q.get('SELECT * FROM customers WHERE store_id=? AND phone=?', [s.id, body.phone]);
    if (!customer) customer = { id: insert('customers', { store_id: s.id, name: body.name, phone: body.phone, created_at: now }) };
    q.run('UPDATE customers SET name=?, orders_count=orders_count+1, total_spent=total_spent+?, last_order_at=? WHERE id=?', [body.name, qt.subtotal - (qt.promoDiscount || 0), now, customer.id]);
    const number = nextOrderNumber(s.id, s.code);
    const trackToken = freshTrackToken();
    const orderId = insert('orders', {
      store_id: s.id, number, customer_id: customer.id, customer_name: body.name, phone: body.phone, notes: body.notes,
      status: 'pending', delivery_by: 'pickup', payment_method: 'in_store', reserve_until: until,
      subtotal: qt.subtotal, discount: (qt.promoDiscount || 0) + (qt.campaignDiscount || 0), promo_discount: qt.promoDiscount || 0, shipping: 0, total: qt.subtotal - (qt.promoDiscount || 0) - (qt.campaignDiscount || 0), shipping_free: 1,
      platform_discount: qt.campaignDiscount || 0, campaign_id: qt.campaignId || null, campaign_discount: qt.campaignDiscount || 0, // Twist sale campaign: the shopper pays the campaign price at the store, Twist reimburses the store
      track_token: trackToken, buyer_id: buyerFromReq(req)?.id ?? null, created_at: now, updated_at: now,
    });
    for (const l of qt.lines) {
      insert('order_items', { order_id: orderId, product_id: l.productId, variant_id: l.variantId, name_ar: l.name.ar, name_en: l.name.en, media_id: l.mediaId, color: l.color, size: l.size, price: l.price, qty: l.qty, ...promoItemCols(l) });
      deductOrderLineStock(l);
    }
    recordOrderPromotions(orderId, s.id, qt, now);
    insert('order_events', { order_id: orderId, status: 'pending', note: 'reserve', created_at: now });
    return { number, total: qt.subtotal - (qt.promoDiscount || 0) - (qt.campaignDiscount || 0), trackToken, orderId, confirmBy: until, holdHours: hours };
  });
  notifyStore(s.id, { title: `طلب حجز للقياس 🛍️ ${result.number}`, body: `${body.name} عايز يقيس. أكّد إن القطعة موجودة خلال ساعتين`, url: `/dashboard/orders/${result.orderId}`, tag: `order-${result.orderId}` });
  notifyAdminFcm({ title: `حجز للقياس في ${s.name_ar || 'محل'}`, body: `طلب رقم ${result.number} · العميل: ${body.name} · مستني تأكيد المحل إن القطعة موجودة`, url: `/admin/orders/${result.orderId}`, tag: `a-order-${result.orderId}` });
  notifyPlatformAlert(`حجز للقياس في ${s.name_ar} 🛍️ ${result.number} للعميل ${body.name}`, { push: false, wa: !waMuted('platform_new') });
  delete result.orderId;
  res.status(201).json({
    reservation: result,
    store: { name: bi(s, 'name'), ...pickupInfo(s, branch),
      hours: storeHours(s) },
  });
}));

const marketplaceOrderSchema = orderSchema.omit({ coupon: true, items: true, gifts: true, storeNote: true }).extend({
  stores: z.array(z.object({ slug: z.string().trim().min(1).max(80), storeNote: commentField, items: cartItems, coupon: z.string().trim().max(40).optional().nullable(), gifts: giftChoices })).min(1).max(20),
  shipments: z.enum(['together', 'split']).optional(), // only matters when the basket mixes delivery times
  expectedShipping: z.number().int().min(0).max(5000).optional(),
  expectedTotal: z.number().int().min(0).max(10000000).optional(),
});

// A single marketplace checkout is recorded as one independently managed order per store.
r.post('/marketplace/orders', h((req, res) => {
  checkRateLimit(`public:market-order:${req.ip}`, { max: 30, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many orders placed in a short time. Please wait a few minutes.' });
  const body = withGift(marketplaceOrderSchema.parse(req.body));
  assertCustomerAllowed(body.phone, req);
  if (new Set(body.stores.map((s) => s.slug)).size !== body.stores.length) throw badRequest('duplicate_store', 'A store can only appear once.');
  const result = tx(() => {
    const prepared = body.stores.map(({ slug, items, coupon, gifts, storeNote }) => {
      const store = loadStore(slug);
      const qt = quote(store, items, coupon, { phone: body.phone, giftChoices: gifts });
      if (qt.hasErrors) throw new AppError(409, 'cart_changed', 'Some items are no longer available.', { slug, lines: qt.lines });
      if (coupon && qt.couponError) throw new AppError(409, qt.couponError, 'This coupon can no longer be applied.'); // never charge more than the customer was shown
      const tryReq = prepareTry(store, items, body.phone, tryOnPlace(body)); // a second size to try at the door (shop opted in per product)
      return { store, qt, storeNote, tryReq };
    });
    // A fixed-amount or free-delivery Twist code is one gift per basket, not one per store.
    if (prepared.filter(({ qt }) => qt.coupon?.source === 'platform' && qt.coupon.type !== 'percentage').length > 1) throw new AppError(409, 'coupon_one_store', 'This code applies to one store in the basket.');
    // A marketplace checkout is one customer delivery even though each shop still receives and fulfils its own sub-order: one shipment and
    // one platform fee. If the stores' delivery times differ the shopper may split it into a shipment per delivery time (each with its own fee).
    // Store thresholds decide whether the shared destination-based delivery fee applies.
    const groups = shipmentGroups(prepared.map(({ store, qt }) => ({ slug: store.slug, storeId: store.id, qt, days: daysOf(store) })), body.governorate, body.city, body.shipments);
    const slot = [];
    for (const g of groups) {
      const gid = crypto.randomUUID();
      g.idxs.forEach((i, k) => { slot[i] = { group: gid, pendingFee: g.pendingFee, shipCamp: g.shipCamp, campaignShare: g.campaignSplit?.storeShares[k], shipping: g.pendingFee || g.split.storeShares[k]?.freeShipping ? 0 : g.split.storeShares[k]?.share || 0 }; });
    }
    const pendingFee = groups.some((g) => g.pendingFee);
    const marketplaceShipping = groups.reduce((a, g) => a + (g.pendingFee ? 0 : g.split.customerFee), 0);
    const marketplaceTotal = prepared.reduce((sum, { qt }) => sum + qt.subtotal - qt.discount, 0) + marketplaceShipping;
    if ((!pendingFee && body.expectedShipping != null && body.expectedShipping !== marketplaceShipping)
      || (body.expectedTotal != null && body.expectedTotal !== marketplaceTotal)) {
      throw new AppError(409, 'delivery_fee_changed', 'The delivery fee or order total changed. Please review the updated amount.');
    }
    const now = nowIso();
    const orders = prepared.map(({ store, qt, storeNote, tryReq }, storeIndex) => {
      // Keep the one basket fee allocated across the store sub-orders so a
      // split dispatch can see each route's correct cash amount.
      const sl = slot[storeIndex];
      const shipping = sl.shipping;
      let customer = q.get('SELECT * FROM customers WHERE store_id=? AND phone=?', [store.id, body.phone]);
      if (!customer) {
        const id = insert('customers', { store_id: store.id, name: body.name, phone: body.phone, governorate: body.governorate, city: body.city, address: body.address, created_at: now });
        customer = { id };
      }
      const keep = body.gift?.way === 'direct' ? customer : null; // the address belongs to whoever gets the gift, not to this customer
      q.run('UPDATE customers SET name=?, governorate=?, city=?, address=?, orders_count=orders_count+1, total_spent=total_spent+?, last_order_at=? WHERE id=?',
        [body.name, keep?.governorate ?? body.governorate, keep?.city ?? body.city, keep?.address ?? body.address, qt.subtotal, now, customer.id]);
      const number = nextOrderNumber(store.id, store.code);
      const trackToken = freshTrackToken();
      const orderId = insert('orders', {
        store_id: store.id, number, customer_id: customer.id, customer_name: body.name, phone: body.phone,
        governorate: body.governorate, city: body.city, address: body.address, notes: body.notes, store_note: storeNote || null,
        status: 'pending', delivery_fee_status: sl.pendingFee ? 'pending' : 'confirmed', delivery_fee_quote: null, delivery_by: 'platform', delivery_group: sl.group, delivery_route_id: sl.group, delivery_mode: 'pooled', subtotal: qt.subtotal, discount: qt.discount, promo_discount: qt.promoDiscount || 0, shipping, total: qt.subtotal - qt.discount + shipping,
        shipping_free: qt.shipping === 0 ? 1 : 0,
        coupon_code: qt.coupon?.code ?? null, platform_discount: qt.platformDiscount || 0, campaign_id: qt.campaignId || null, campaign_discount: qt.campaignDiscount || 0, campaign_ship_id: sl.shipCamp && !sl.pendingFee && !qt.shipping && sl.campaignShare?.share ? sl.shipCamp.id : null, campaign_shipping: sl.shipCamp && !sl.pendingFee && !qt.shipping ? (sl.campaignShare?.freeShipping ? 0 : sl.campaignShare?.share || 0) : 0, track_token: trackToken, buyer_id: buyerFromReq(req)?.id ?? null, idempotency_key: body.idempotencyKey ? `${body.idempotencyKey}:${store.id}` : null, created_at: now, updated_at: now,
      });
      consumeCouponAtomically(qt.coupon);
      recordOrderPromotions(orderId, store.id, qt, now);
      for (const line of qt.lines) {
        insert('order_items', { order_id: orderId, product_id: line.productId, variant_id: line.variantId, name_ar: line.name.ar, name_en: line.name.en, media_id: line.mediaId, color: line.color, size: line.size, price: line.price, qty: line.qty, ...promoItemCols(line) });
        deductOrderLineStock(line);
      }
      insert('order_events', { order_id: orderId, status: 'pending', note: null, created_at: now });
      attachTry(orderId, tryReq, now);
      return { orderId, number, trackToken, hasTry: !!tryReq, trySize: tryReq?.altSize, total: qt.subtotal - qt.discount + shipping, subtotal: qt.subtotal, discount: qt.discount, shipping, deliveryFeeStatus: sl.pendingFee ? 'pending' : 'confirmed', deliveryGroup: sl.group, storeSlug: store.slug, waAuto: Boolean(store.auto_whatsapp) && isWhatsAppConfigured(), customerWa: customerWaReady(), storeWhatsapp: store.whatsapp || store.phone || null, store: { ar: store.name_ar, en: store.name_en } };
    });
    return orders;
  });
  for (const order of result) {
    const store = loadStore(order.storeSlug);
    // Store notifications are best-effort, after all sub-orders have committed atomically.
    if (store.auto_whatsapp) sendNewOrderAlert(store, order.orderId).catch((e) => console.error(`[whatsapp] ${order.number} failed: ${e.message}`));
    notifyCustomerOrderPlaced({ phone: body.phone, name: body.name, number: order.number, token: order.trackToken, orderId: order.orderId });
    notifyStore(store.id, { title: `طلب جديد 🛍️ ${order.number}`, body: `${body.name} · ${order.total} ج.م${order.hasTry ? ` · تجربة مقاسين (جهّز مقاس ${order.trySize} كمان)` : ''}`, url: `/dashboard/orders/${order.orderId}`, tag: `order-${order.orderId}` });
    notifyAdminFcm({ title: `طلب جديد على ${store.name_ar || 'محل'} 🛍️`, body: `طلب رقم ${order.number} · العميل: ${body.name} · ${order.total} ج.م · مستني تأكيد المحل`, url: `/admin/orders/${order.orderId}`, tag: `a-order-${order.orderId}` });
    notifyPlatformAlert(`طلب تويست جديد 🛍️ ${order.number} من ${store.name_ar} بقيمة ${order.total} ج.م للعميل ${body.name}${order.deliveryFeeStatus === 'pending' ? ` ⚠️ المنطقة (${body.city}) خارج جدول التوصيل: كلّموا العميل ${body.phone} بمصاريف الشحن` : ''}`, { push: false, wa: !waMuted('platform_new') });
    // Marketplace orders are always delivered by Twist, regardless of the
    // store's default delivery preference. Dispatch is notified when ready.
  }
  res.status(201).json({ orders: result.map(({ orderId, ...order }) => order), rememberToken: signReturning(body.phone) });
}));

/** The platform coupon promoted on the marketplace home (if any). */
/** Optional prize wheel (off unless WHEEL=1). Config is public; the spin is a POST so it is never cached or prefetched. */
r.get('/wheel', h((_req, res) => { res.set('Cache-Control', 'no-store'); res.json(wheelConfig()); }));
r.post('/wheel/spin', h((req, res) => {
  let { phone } = z.object({ phone: z.string().trim().max(20).default('') }).parse(req.body || {});
  if (wheelNeedsLogin()) { // signed-in shoppers only: the spin is tied to the account's own number, a number typed in the request is ignored
    const b = buyerFromReq(req);
    if (!b) throw new AppError(401, 'login_required', 'Please sign in to spin the wheel.');
    if (!b.phone) throw new AppError(422, 'phone_required', 'Add a verified mobile number to your account first.');
    phone = b.phone; // Google accounts without a number keep their «g_…» key: signing in with Google is enough, one spin per account
  }
  res.set('Cache-Control', 'no-store');
  res.json(spinWheel(phone, { ip: req.ip }));
}));

r.get('/promo', h((_req, res) => {
  const d = new Date().toISOString().slice(0, 10);
  const c = q.get(`SELECT code, type, value, max_discount, min_subtotal, first_order_only, title_ar, title_en FROM platform_coupons
    WHERE promoted=1 AND active=1 AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>=?) AND (usage_limit IS NULL OR usage_count<usage_limit) ORDER BY id DESC LIMIT 1`, [d, d]);
  res.json({ promo: c ? { code: c.code, type: c.type, value: c.value, maxDiscount: c.max_discount || null, minSubtotal: c.min_subtotal, firstOrderOnly: !!c.first_order_only, title: { ar: c.title_ar, en: c.title_en } } : null });
}));

/* ------------------------------------------------------------ order tracking (no login)
 * A customer can follow an order two ways, both without an account:
 *   - private link   /track/<token>   (token is random, given right after checkout)
 *   - order number + phone (POST /track/lookup) — both must match
 * Only non-sensitive fields are returned (first name, city, masked phone — never the street address).
 */
function trackGuard(req) {
  const bucket = `public:track-fail:${req.ip}`;
  checkRateLimit(bucket, { max: 20, windowMs: 10 * 60e3, record: false, code: 'too_many_attempts', message: 'Too many attempts. Please wait a few minutes.' });
  return bucket;
}
const trackMiss = (_req, bucket) => { recordRateLimitHit(bucket); throw notFound('Order'); };

/** Normal promise: delivered by the next day (Cairo time). Admin can push one order / basket later and say why. */
const cairoDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
function etaFields(o) {
  if (o.status === 'delivered' || o.status === 'cancelled' || o.delivery_by === 'pickup') return { expectedDelivery: null, deliveryDelayed: false, delayNote: null };
  const created = new Date(String(o.created_at || '').includes('T') ? o.created_at : `${String(o.created_at || '').replace(' ', 'T')}Z`);
  const base = Number.isNaN(created.getTime()) ? new Date() : created;
  // the store's promised time (not set = 24 hours); orders that travel in ONE shipment arrive with the slowest store of that shipment
  const baseDays = Math.max(1, Number(o.delivery_group
    ? q.val("SELECT MAX(s.delivery_days) FROM orders x JOIN stores s ON s.id=x.store_id WHERE x.delivery_group=? AND x.status<>'cancelled'", [o.delivery_group])
    : q.val('SELECT delivery_days FROM stores WHERE id=?', [o.store_id])) || 1);
  // «within a day» is a Banha promise: outside Banha (or from a shop far from it) the date uses the top of the range (3 days)
  const shops = o.delivery_group
    ? q.all("SELECT s.lat, s.lng, s.delivery_days FROM orders x JOIN stores s ON s.id=x.store_id WHERE x.delivery_group=? AND x.status<>'cancelled'", [o.delivery_group])
    : q.all('SELECT lat, lng, delivery_days FROM stores WHERE id=?', [o.store_id]);
  const days = deliveryPromise(baseDays, shops.every((x) => storeNearBanha(x.lat, x.lng, x.delivery_days)), o.city).max;
  const normal = cairoDate(new Date(base.getTime() + days * 24 * 3600e3));
  const custom = o.expected_delivery || null;
  const eta = custom && custom > normal ? custom : normal;
  return { expectedDelivery: eta, deliveryDelayed: eta > normal, delayNote: eta > normal ? (o.delay_note || null) : null };
}

export { etaFields as _etaFields }; // for tests

/** The reasons a shopper can pick when cancelling (never «no answer», «fake»...). */
const SHOPPER_REASONS = ['customer_changed', 'shipping_cost', 'late', 'wrong_size', 'found_cheaper', 'duplicate', 'other'];

function trackPayload(o, { full = false } = {}) {
  const s = q.get('SELECT name_ar, name_en, slug, phone, address_ar, address_en, map_url, lat, lng, reserve_hours FROM stores WHERE id=?', [o.store_id]);
  const bsRow = q.get('SELECT branches_json, map_url, lat, lng, phone, whatsapp FROM stores WHERE id=?', [o.store_id]);
  const items = q.all('SELECT * FROM order_items WHERE order_id=?', [o.id]);
  const media = mediaMap(items.map((i) => i.media_id));
  // only the fixed reservation reasons are shown to the shopper, never a store's free-text note
  const events = q.all('SELECT status, note, created_at FROM order_events WHERE order_id=? ORDER BY id', [o.id])
    .map((e) => ({ status: e.status, created_at: e.created_at, ...(['expired', 'unavailable', 'no_show', 'not_confirmed'].includes(e.note) ? { reason: e.note } : {}) }));
  const feeState = o.delivery_group ? q.get("SELECT delivery_fee_status,delivery_fee_quote FROM orders WHERE delivery_group=? AND status<>'cancelled' ORDER BY id LIMIT 1", [o.delivery_group]) : null;
  const basket = o.delivery_group ? q.get("SELECT COUNT(*) AS count, COALESCE(SUM(total),0) AS total, COALESCE(SUM(shipping),0) AS shipping, COALESCE(SUM(subtotal-discount),0) AS items_total FROM orders WHERE delivery_group=? AND status<>'cancelled'", [o.delivery_group]) : null;
  return {
    number: o.number, token: o.track_token, status: o.status, createdAt: o.created_at, updatedAt: o.updated_at, hasTry: !!o.has_try, tryOutcome: o.try_outcome || null,
    notes: o.notes || null, storeNote: o.store_note || null,
    deliveryBy: o.delivery_by, reserveUntil: o.reserve_until || null, firstName: String(o.customer_name || '').split(' ')[0],
    city: o.city, governorate: o.governorate, phone: o.phone.replace(/^(\d{3})\d{5}/, '$1•••••'),
    subtotal: o.subtotal, discount: o.discount, promoDiscount: o.promo_discount || 0, promotions: orderPromotions(o.id), shipping: o.shipping, shippingFree: !!o.shipping_free, total: o.total, payment: o.payment_method,
    deliveryGroup: o.delivery_group || null, canCancel: ['pending', 'confirmed'].includes(o.status), canEdit: ['pending', 'confirmed', 'processing'].includes(o.status),
    buyerConfirmed: !!o.buyer_confirmed_at, canConfirm: !o.buyer_confirmed_at && o.delivery_by !== 'pickup' && ['pending', 'confirmed', 'processing'].includes(o.status),
    swaps: swapsOut(o, { options: full }), // pieces that turned out to be sold out and wait for the shopper's choice
    ...etaFields(o),
    deliveryGroupCount: basket?.count ? basket.count : null, deliveryGroupShipping: basket?.count ? (feeState?.delivery_fee_status === 'rejected' ? 0 : basket.shipping) : null, deliveryGroupTotal: basket?.count ? (feeState?.delivery_fee_status === 'rejected' ? basket.items_total : basket.total) : null,
    deliveryFeeStatus: feeState?.delivery_fee_status || o.delivery_fee_status || 'confirmed', deliveryFeeQuote: feeState?.delivery_fee_quote ?? o.delivery_fee_quote ?? null,
    store: { name: { ar: s?.name_ar, en: s?.name_en }, slug: s?.slug, phone: s?.phone || null, ...(o.delivery_by === 'pickup' ? (() => { const bn = /^الفرع: (.+?)(?: — |$)/.exec(o.notes || '')?.[1]; const br = bn ? branchOf(bsRow, bn) : null; const p = pickupInfo({ ...(bsRow || {}), address_ar: s?.address_ar, address_en: s?.address_en }, br); return { address: br ? p.address : { ar: s?.address_ar || '', en: s?.address_en || '' }, mapUrl: p.mapUrl, lat: p.lat, lng: p.lng, reserveHours: s?.reserve_hours || 24, ...(br && p.phone ? { phone: p.phone } : {}) }; })() : {}) },
    items: items.filter((i) => i.qty > 0 || !i.try_role).map((i) => ({ tryRole: i.try_role || null, tryResult: i.try_result || null, isGift: !!i.is_gift, promoDiscount: i.promo_discount || 0, productId: i.product_id, reviewed: i.product_id ? !!q.get('SELECT 1 AS x FROM reviews WHERE order_id=? AND product_id=?', [o.id, i.product_id]) : true, askFit: o.status === 'delivered' && !!i.size && !!i.product_id && !i.is_gift && i.qty > (i.returned_qty || 0), fit: i.product_id && o.status === 'delivered' ? myFit(o.id, i.product_id) : null, name: bi(i, 'name'), price: i.price, qty: i.qty, color: i.color, size: i.size, image: media.get(i.media_id) || null })),
    events,
  };
}

r.get('/track/:token', h((req, res) => {
  const recent = trackGuard(req);
  // a link copied from WhatsApp / SMS often carries a trailing «.» «)» «،» or the next word: use the token part only
  const tok = (/^[A-Za-z0-9_-]+/.exec(String(req.params.token || '')) || [''])[0];
  const o = /^[A-Za-z0-9_-]{10,40}$/.test(tok) ? q.get('SELECT * FROM orders WHERE track_token=?', [tok]) : null;
  if (!o) trackMiss(req, recent);
  res.json({ order: trackPayload(o, { full: true }) });
}));

r.post('/track/:token/delivery-fee', h((req, res) => {
  const { accepted } = z.object({ accepted: z.boolean() }).parse(req.body);
  const o = /^[A-Za-z0-9_-]{10,40}$/.test(req.params.token) ? q.get('SELECT * FROM orders WHERE track_token=?', [req.params.token]) : null;
  if (!o || !o.delivery_group) throw notFound('Order');
  const basket = q.all("SELECT id,status,delivery_fee_status FROM orders WHERE delivery_group=? AND status<>'cancelled'", [o.delivery_group]);
  if (!basket.length || basket.some((item) => item.delivery_fee_status !== 'offered')) throw new AppError(409, 'fee_not_available', 'There is no pending delivery fee offer.');
  const status = accepted ? 'confirmed' : 'rejected';
  tx(() => { for (const item of basket) q.run('UPDATE orders SET delivery_fee_status=?,updated_at=? WHERE id=?', [status, nowIso(), item.id]); });
  // The team hears the customer's answer to the delivery price right away
  notifyAdminFcm(accepted
    ? { title: 'العميل وافق على سعر الشحن ✅', body: `${o.customer_name || 'العميل'} · طلب ${o.number}${o.delivery_fee_quote ? ` · ${o.delivery_fee_quote} ج.م` : ''}. تقدر تكمّل الطلب.`, url: `/admin/orders/${o.id}`, tag: `a-fee-${o.id}` }
    : { title: 'العميل رفض سعر الشحن ❌', body: `${o.customer_name || 'العميل'} · طلب ${o.number}. كلّمه أو اعرض سعر تاني.`, url: `/admin/orders/${o.id}`, tag: `a-fee-${o.id}` });
  res.json({ ok: true, deliveryFeeStatus: status });
}));

/** My orders on this device: the private tokens remembered in the browser, answered in one call (max 40). A token IS the proof of ownership, same as /track/:token. */
r.get('/track/push/key', h((_req, res) => res.json({ key: vapidPublicKey() })));
r.post('/track/push/subscribe', h((req, res) => {
  checkRateLimit(`public:track-push:${req.ip}`, { max: 60, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many requests. Please wait a few minutes.' });
  const b = z.object({ tokens: z.array(z.string().regex(/^[A-Za-z0-9_-]{10,40}$/)).min(1).max(40), subscription: z.object({ endpoint: z.string().url().max(600), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }) }).parse(req.body);
  const known = knownTokens(b.tokens);
  for (const t of known) q.run('INSERT OR REPLACE INTO order_push (track_token, endpoint, p256dh, auth) VALUES (?,?,?,?)', [t, b.subscription.endpoint, b.subscription.keys.p256dh, b.subscription.keys.auth]);
  res.status(201).json({ ok: true, orders: known.length });
}));
r.post('/track/push/unsubscribe', h((req, res) => {
  const { endpoint } = z.object({ endpoint: z.string().max(600) }).parse(req.body);
  q.run('DELETE FROM order_push WHERE endpoint=?', [endpoint]); res.json({ ok: true });
}));
r.post('/track/batch', h((req, res) => {
  checkRateLimit(`public:track-batch:${req.ip}`, { max: 90, windowMs: 10 * 60e3, code: 'rate_limited', message: 'Too many requests. Please wait a few minutes.' });
  const { tokens } = z.object({ tokens: z.array(z.string().regex(/^[A-Za-z0-9_-]{10,40}$/)).min(1).max(40) }).parse(req.body);
  const rows = q.all(`SELECT * FROM orders WHERE track_token IN (${tokens.map(() => '?').join(',')}) ORDER BY id DESC`, tokens);
  res.json({ orders: rows.map((o) => trackPayload(o)) });
}));

const trackOrderByToken = (req) => (/^[A-Za-z0-9_-]{10,40}$/.test(req.params.token) ? q.get('SELECT * FROM orders WHERE track_token=?', [req.params.token]) : null);

/** «أكّد طلبي»: one tap from the private link. Covers the whole basket. Pressing it twice is harmless. */
r.post('/track/:token/confirm', h((req, res) => {
  const bucket = trackGuard(req);
  const o = trackOrderByToken(req);
  if (!o) trackMiss(req, bucket);
  if (!confirmByBuyer(o)) throw new AppError(409, 'cannot_confirm', 'This order can no longer be confirmed here.');
  res.json({ order: trackPayload(q.get('SELECT * FROM orders WHERE id=?', [o.id]), { full: true }) });
}));

/** A piece of the order is sold out: the shopper takes a replacement from the same shop, or carries on without it. */
r.post('/track/:token/swap', h((req, res) => {
  const bucket = trackGuard(req);
  const o = trackOrderByToken(req);
  if (!o) trackMiss(req, bucket);
  const b = z.discriminatedUnion('action', [
    z.object({ action: z.literal('remove'), swapId: z.number().int().positive() }),
    z.object({ action: z.literal('swap'), swapId: z.number().int().positive(), productId: z.number().int().positive(), variantId: z.number().int().positive().nullable().optional(), expectedTotal: z.number().int().min(0).optional() }),
  ]).parse(req.body);
  const out = answerSwap(o, b, (id) => adminSetStatus(id, 'cancelled', 'القطعة خلصت والعميل ماخدش بديل', 'customer', 'out_of_stock'));
  if (out.cancelled) {
    notifyStore(o.store_id, { title: `الطلب ${o.number} اتلغى ❌`, body: `القطعة خلصت و${o.customer_name || 'العميل'} ماخدش بديل. مفيش حاجة تعملها.`, url: `/dashboard/orders/${o.id}`, tag: `cancel-${o.id}` });
    notifyAdminFcm({ title: `الطلب ${o.number} اتلغى ❌`, body: `القطعة خلصت و${o.customer_name || 'العميل'} ماخدش بديل · ${o.total} ج.م`, url: `/admin/orders/${o.id}`, tag: `a-swap-${o.id}` });
  }
  res.json({ order: trackPayload(q.get('SELECT * FROM orders WHERE id=?', [o.id]), { full: true }) });
}));

/** «المقاس طلع إيه؟» one tap, changeable. Only for a sized piece the shopper really received. */
r.post('/track/:token/fit', h((req, res) => {
  const bucket = trackGuard(req);
  const o = trackOrderByToken(req);
  if (!o) trackMiss(req, bucket);
  const b = z.object({ productId: z.number().int().positive(), fit: z.enum(FITS) }).parse(req.body);
  if (o.status !== 'delivered') throw new AppError(409, 'review_not_delivered', 'You can answer once the order is delivered.');
  const line = q.get('SELECT size FROM order_items WHERE order_id=? AND product_id=? AND size IS NOT NULL ORDER BY id LIMIT 1', [o.id, b.productId]);
  if (!line) throw notFound('Product');
  saveFit(o.id, b.productId, line.size, b.fit);
  res.json({ ok: true, fit: b.fit });
}));

/** The customer cancels their own order, only while the shop has not started preparing it (pending / confirmed). Stock goes back and a basket's delivery fee is recalculated. */
r.post('/track/:token/cancel', h((req, res) => {
  const bucket = trackGuard(req);
  const o = trackOrderByToken(req);
  if (!o) trackMiss(req, bucket);
  if (!['pending', 'confirmed'].includes(o.status)) throw new AppError(409, 'cannot_cancel', 'This order can no longer be cancelled here. Please contact us.');
  const { reason } = z.object({ reason: z.enum(SHOPPER_REASONS).optional() }).parse(req.body || {});
  adminSetStatus(o.id, 'cancelled', 'العميل ألغى الطلب', 'customer', reason || null);
  notifyStore(o.store_id, { title: `العميل ألغى الطلب ${o.number} ❌`, body: `${o.customer_name || 'العميل'} ألغى الطلب قبل التجهيز. مفيش حاجة تعملها، والمخزون رجع.`, url: `/dashboard/orders/${o.id}`, tag: `cancel-${o.id}` });
  notifyAdminFcm({ title: `العميل ألغى الطلب ${o.number} ❌`, body: `${o.customer_name || 'العميل'} · ${o.total} ج.م`, url: `/admin/orders/${o.id}`, tag: `a-cancel-${o.id}` });
  res.json({ order: trackPayload(q.get('SELECT * FROM orders WHERE id=?', [o.id])) });
}));

/** The customer fixes their name / phone / address details / notes before the courier takes the order. The area is not editable (the delivery price depends on it). Applies to the whole basket. */
r.patch('/track/:token/details', h((req, res) => {
  const bucket = trackGuard(req);
  const o = trackOrderByToken(req);
  if (!o) trackMiss(req, bucket);
  if (!['pending', 'confirmed', 'processing'].includes(o.status)) throw new AppError(409, 'cannot_edit', 'This order can no longer be edited. Please contact us.');
  const b = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(20).optional(),
    address: z.string().trim().min(6).max(300).optional(),
    notes: z.string().trim().max(500).optional(),
  }).parse(req.body);
  if (b.phone !== undefined && !/^01[0125][0-9]{8}$/.test(normPhone(b.phone))) throw new AppError(422, 'validation_failed', 'Enter a valid Egyptian mobile number.', { phone: 'phone_invalid' });
  const sets = []; const vals = [];
  if (b.name !== undefined) { sets.push('customer_name=?'); vals.push(b.name); }
  if (b.phone !== undefined) { sets.push('phone=?'); vals.push(normPhone(b.phone)); }
  if (b.address !== undefined) { sets.push('address=?'); vals.push(b.address); }
  if (b.notes !== undefined) { sets.push('notes=?'); vals.push(b.notes); }
  if (!sets.length) throw badRequest('nothing_to_change', 'Nothing to update.');
  const now = nowIso();
  tx(() => {
    const ids = (o.delivery_group ? q.all("SELECT id FROM orders WHERE delivery_group=? AND status IN ('pending','confirmed','processing')", [o.delivery_group]) : [{ id: o.id }]).map((x) => x.id);
    for (const id of ids) {
      q.run(`UPDATE orders SET ${sets.join(', ')}, updated_at=? WHERE id=?`, [...vals, now, id]);
      insert('order_events', { order_id: id, status: q.val('SELECT status FROM orders WHERE id=?', [id]), note: '@customer: عدّل بيانات التوصيل', created_at: now });
    }
  });
  notifyStore(o.store_id, { title: `العميل عدّل بيانات الطلب ${o.number} ✏️`, body: 'راجع الاسم والعنوان والتليفون قبل ما تجهّز.', url: `/dashboard/orders/${o.id}`, tag: `edit-${o.id}` });
  notifyAdminFcm({ title: `العميل عدّل بيانات الطلب ${o.number} ✏️`, body: 'اتغيّر الاسم أو العنوان أو التليفون.', url: `/admin/orders/${o.id}`, tag: `a-edit-${o.id}` });
  res.json({ order: trackPayload(q.get('SELECT * FROM orders WHERE id=?', [o.id])) });
}));

r.post('/track/lookup', h((req, res) => {
  const recent = trackGuard(req);
  const body = z.object({ number: z.string().trim().min(3).max(30), phone: z.string().trim().min(8).max(20) }).parse(req.body);
  const o = q.get('SELECT * FROM orders WHERE UPPER(number)=UPPER(?)', [body.number]);
  if (!o || normPhone(o.phone) !== normPhone(body.phone)) trackMiss(req, recent);
  // the other shops' orders of the same checkout (same phone) come along so the customer's list on this device is complete
  const siblings = o.delivery_group ? q.all('SELECT x.number, x.track_token AS token, s.name_ar, s.name_en FROM orders x JOIN stores s ON s.id=x.store_id WHERE x.delivery_group=? AND x.id<>? AND x.phone=?', [o.delivery_group, o.id, o.phone]).map((x) => ({ number: x.number, token: x.token, store: { ar: x.name_ar, en: x.name_en } })) : [];
  res.json({ order: trackPayload(o), siblings });
}));

/* «مش لاقيها؟ نوفرهالك» lives in routes/sourcing.js */
/* custom clothing requests («تصميم خاص») live in routes/custom-design.js */

export default r;
