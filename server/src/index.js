import { customerDepartments, browsableDepartments, isThinDept } from './lib/departments.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { publicSlug, storedSlug } from './lib/seo-slugs.js';
import { resolveAlias } from './lib/category-aliases.js';
import { alikeProducts, indexableKinds, itemListLd, kindIndexable, kindPages, kindPath, movedPath, sectionPhoto, sectionProducts, storeProducts } from './lib/seo-sections.js';
import { sectionPageDescription, sectionPageTitle, sectionTitle } from '@souqna/shared/catalog';
import { SERVICE_PAGES } from '@souqna/shared/services';
import { feedFacts } from './lib/google-feed.js';
import socialRoutes from './routes/social.js';
import { OCCASIONS, occasionAt, productTitle } from '@souqna/shared';
import { occasionPage } from './lib/occasion-pages.js';
import { questionsOf } from './lib/product-questions.js';
import { locatedLinks, locatedStores } from './lib/near-stores.js';
import { shopSeo, shopWords } from './lib/shop-words.js';
import { shareCard } from './lib/friends-share.js';
import { prewarm } from './lib/micro-cache.js';
import compression from 'compression';
import cors from 'cors';
import { config } from './config.js';
import { q, db } from './db/index.js';
import { mediaMap, purgeOrphanMedia } from './lib/media.js';
import { requestObservabilityMiddleware, logger } from './lib/logger.js';
import { stopAllJobs, scheduleManagedInterval } from './lib/job-runner.js';
import publicRoutes, { loadSharedLook } from './routes/public.js';
import ownerRoutes from './routes/owner.js';
import authRoutes from './routes/auth.js';
import customDesignRoutes from './routes/custom-design.js';
import brideRoutes from './routes/bride.js';
import sourcingRoutes from './routes/sourcing.js';
import returnRoutes from './routes/return-requests.js';
import appReleaseRoutes from './routes/app-release.js';
import adminRoutes from './routes/admin.js';
import cashierRoutes from './routes/cashier.js';
import posRoutes from './routes/pos.js';
import posRemoteRoutes from './routes/pos-remote.js';
import { errorHandler } from './lib/errors.js';
import buyerRoutes from './routes/buyer.js';
import growthRoutes from './routes/growth.js';
import { startGrowthJobs, getConfig as getGrowthConfig, roomView } from './lib/growth.js';
import waRoutes from './routes/wa.js';
import fcmRoutes from './routes/fcm.js';
import { loopWatch, startLoopWatch } from './lib/loop-watch.js';
import { prefetchCutoutModel } from './lib/cutout.js';
import { startReservationSweeper } from './lib/reserve.js';
import './lib/wa-products.js'; // registers the WhatsApp → product handler (dormant unless WA_ENABLED=1)
import { startDailySummary } from './lib/daily-summary.js';
import { startJourneyAlerts } from './lib/journey-alerts.js';
import { startAutoRecovery } from './lib/journey-extras.js';
import { startSaleExpiry } from './lib/sale-expiry.js';
import { startLateOrderAlerts } from './lib/insights.js';
import { registerDefaultProviders } from './lib/image-providers.js';
import { startIndexNow, indexNowKey } from './lib/indexnow.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.locals.cspNonce = crypto.randomBytes(16).toString('base64');
  next();
});

// OpenStreetMap tiles are refused without a Referer, so send the origin (helmet's default is no-referrer)
// Content-Security-Policy: locks framing, base URI, plugins and form targets; resources stay open to https so maps, fonts and media keep working
const r2Origin = config.r2?.publicUrl ? [config.r2.publicUrl] : [];
const siteOrigin = config.siteUrl ? [config.siteUrl] : [];
let hashedPage = { mtime: -1, value: "'self'" };
/** CSP hashes of the inline scripts in the built index.html (read again after a new web build). */
function inlineScriptHashes() {
  try {
    const file = path.join(config.webDist, 'index.html');
    const mtime = fs.statSync(file).mtimeMs;
    if (mtime !== hashedPage.mtime) {
      const scripts = [...fs.readFileSync(file, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)];
      hashedPage = { mtime, value: scripts.map((m) => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`).join(' ') || "'self'" };
    }
  } catch { /* no web build next to the server (development) */ }
  return hashedPage.value;
}
const CSP = {
  useDefaults: false,
  reportOnly: Boolean(config.cspReportOnly),
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: [
      "'self'",
      "'unsafe-inline'",
      "'wasm-unsafe-eval'",
      'blob:',
      'https://accounts.google.com',
      'https://apis.google.com',
      'https://connect.facebook.net',
      (_req, res) => `'nonce-${res.locals.cspNonce}'`,
      () => inlineScriptHashes(), // our own small script in index.html: the nonce above makes browsers ignore 'unsafe-inline', so it was being blocked
    ],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
    imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org', 'https://*.googleusercontent.com', 'https://www.facebook.com', 'https://*.r2.dev', ...siteOrigin, ...r2Origin],
    fontSrc: ["'self'", 'data:'],
    mediaSrc: ["'self'", 'data:', 'blob:', ...r2Origin],
    connectSrc: ["'self'", 'blob:', 'https://accounts.google.com', 'https://nominatim.openstreetmap.org', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org', 'https://www.facebook.com', 'https://connect.facebook.net', ...siteOrigin, ...r2Origin],
    workerSrc: ["'self'", 'blob:'],
    manifestSrc: ["'self'"],
    frameSrc: ["'self'", 'https://www.facebook.com', 'https://accounts.google.com', 'https://www.google.com', 'https://maps.google.com'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'", 'https://www.facebook.com'],
    frameAncestors: ["'self'"],
    reportUri: ['/api/csp-report'],
    upgradeInsecureRequests: [],
  },
};
// Google sign-in opens a popup that hands the token back to this page: helmet's default COOP (same-origin) cuts that link and the popup stays blank.
app.use(helmet({ contentSecurityPolicy: CSP, crossOriginResourcePolicy: { policy: 'cross-origin' }, crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, referrerPolicy: { policy: 'strict-origin-when-cross-origin' } }));
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self), payment=()');
  next();
});
// Caddy (in front) already gzips/zstds on its own cores; doing it here too would burn the single Node thread. Only compress direct (non-proxied) requests.
app.use(compression({ filter: (req, res) => (req.headers['x-forwarded-for'] ? false : compression.filter(req, res)) }));
const ALLOWED_ORIGINS = new Set([
  config.siteUrl,
  'https://twistegy.com',
  'https://www.twistegy.com',
  ...(process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
]);
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    const clean = origin.replace(/\/+$/, '');
    if (ALLOWED_ORIGINS.has(clean)) return cb(null, true);
    if (config.env !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(clean)) return cb(null, true);
    return cb(null, false);
  },
}));
app.use(requestObservabilityMiddleware);
app.use(loopWatch); // names what was being asked when the server froze
app.use(express.json({ limit: '1mb', type: ['application/json', 'application/csp-report', 'application/reports+json'], verify: (req, _res, buf) => { if (req.originalUrl.startsWith('/api/wa/')) req.rawBody = buf; } }));

app.post('/api/csp-report', (req, res) => {
  const report = req.body?.['csp-report'] || req.body;
  if (report && typeof report === 'object') {
    const blocked = String(report['blocked-uri'] || report.blockedURL || '').slice(0, 200);
    const directive = String(report['violated-directive'] || report.effectiveDirective || '').slice(0, 80);
    if (blocked || directive) console.warn(`[csp-report] directive=${directive} blocked=${blocked}`);
  }
  res.status(204).end();
});

const SITE_ORIGIN = config.siteUrl;
// the picture a link shows in Facebook / WhatsApp: each service has its own (web/public/brand/share). A new picture needs a new file name, those apps remember the old one.
const cover = (name) => `${SITE_ORIGIN}/brand/share/${name}.jpg`;
const PAGE_COVERS = { '/ramadan': 'ramadan', '/eid': 'eid', '/near': 'near', '/categories': 'categories', '/services': 'services', '/visual': 'visual', '/track': 'track', '/request': 'request', '/custom-design': 'design', '/jihaz': 'bride' };
/** What a shared link says under its picture names no city: Twist is growing beyond Banha. (The page's own title, which Google reads, keeps it.) */
const shareText = (t) => String(t || '').replace(/كل محلات بنها/g, 'كل المحلات').replace(/من محلات بنها/g, 'من المحلات').replace(/محلات بنها/g, 'المحلات').replace(/(تويست(?: \(Twist\))?|Twist) بنها/g, '$1').replace(/ في بنها/g, '').replace(/\s+/g, ' ').trim();
const coverOf = (p) => cover(PAGE_COVERS[`/${String(p).split('/')[1] || ''}`] || 'home');
const xml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send([
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /dashboard',
    'Disallow: /account',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /market-cart',
    'Disallow: /market-checkout',
    'Disallow: /market-order-success',
    'Disallow: /track',
    'Disallow: /favorites',
    'Disallow: /visual',
    'Disallow: /s/*/cart',
    'Disallow: /s/*/checkout',
    'Disallow: /s/*/order/',
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    '',
  ].join('\n'));
});

// IndexNow ownership proof: the key file Bing fetches to confirm this site owns the key
if (indexNowKey()) app.get(`/${indexNowKey()}.txt`, (_req, res) => res.type('text/plain').send(indexNowKey()));

// pages to announce to search engines: the fixed pages on the first run, then only stores/products created since `since`
function newUrlsSince(since) {
  const urls = since ? [] : [`${SITE_ORIGIN}/`, `${SITE_ORIGIN}/join`, `${SITE_ORIGIN}/stores`, ...SITEMAP_PAGES.map((k) => `${SITE_ORIGIN}/${k}`), ...indexableDepartments().map((d) => `${SITE_ORIGIN}/c/${encodeURIComponent(publicSlug(d.slug))}`), ...indexableKinds().map((k) => `${SITE_ORIGIN}${kindPath(k.slug, k.v)}`)];
  const cond = since ? 'AND s.created_at > ?' : '';
  urls.push(...q.all(`SELECT s.slug FROM stores s WHERE s.status='active' AND s.hidden=0 AND s.search_indexable=1 ${cond}
    AND EXISTS (SELECT 1 FROM products p WHERE p.store_id=s.id AND p.status='active') ORDER BY s.id LIMIT 5000`, since ? [since] : []).map(({ slug }) => `${SITE_ORIGIN}/s/${encodeURIComponent(slug)}`));
  urls.push(...q.all(`SELECT s.slug AS store_slug, p.slug AS product_slug FROM products p JOIN stores s ON s.id=p.store_id
    WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND s.search_indexable=1 ${since ? 'AND p.created_at > ?' : ''} ORDER BY p.id LIMIT 20000`, since ? [since] : [])
    .map(({ store_slug, product_slug }) => `${SITE_ORIGIN}/s/${encodeURIComponent(store_slug)}/p/${encodeURIComponent(product_slug)}`));
  return urls;
}

const isoDate = (d) => (d ? `${String(d).replace(' ', 'T').replace(/Z$/, '')}Z` : null); // sqlite datetime('now') is UTC
/* Public policy pages (server-rendered, no JS needed): Google Merchant Center and shoppers read these. */
const CONTACT_PHONE = '+20 12 06928670';
const CONTACT_WA = 'https://wa.me/201206928670';
const POLICY_PAGES = {
  returns: { title: 'سياسة الاستبدال والاسترجاع', desc: 'إزاي تستبدل أو ترجّع طلبك من تويست بنها: المنتج التالف أو غير المطلوب، تغيير المقاس أو اللون، وإلغاء الطلب قبل خروجه للتوصيل.', body: `
    <p>تويست منصة تجمع محلات الملابس في بنها، وكل طلب بيتجهّز ويتسلّم من المحل اللي اشتريت منه. عشان كده الاستبدال والاسترجاع بيتم حسب سياسة المحل، وبنساعدك في التواصل معاه.</p>
    <h2>لو المنتج وصلك تالف أو غير المطلوب</h2>
    <p>كلّمنا فورًا بعد الاستلام على واتساب أو التليفون، وابعتلنا رقم الطلب وصورة للمنتج، وهنتابع مع المحل لاستبداله أو إرجاع قيمته.</p>
    <h2>الاستبدال (مقاس أو لون)</h2>
    <p>افتح طلبك من «طلباتي» واضغط «اطلب استبدال أو استرجاع». المدة مكتوبة في صفحة كل منتج حسب سياسة المحل، ولو العيب من المحل الشحن علينا. لازم يكون المنتج بحالته الأصلية ومن غير استخدام.</p>
    <h2>قبل الاستلام</h2>
    <p>تقدر تلغي الطلب قبل ما يخرج للتوصيل بالتواصل معنا.</p>
    <p>رقم التواصل: <a href="tel:+201206928670" dir="ltr">${CONTACT_PHONE}</a></p>` },
  shipping: { title: 'سياسة الشحن والتوصيل', desc: 'مدة ومصاريف التوصيل على تويست بنها: عادة من يوم لـ ٣ أيام عمل، والمصاريف حسب منطقتك وبتعرفها قبل ما طلبك يتحرك.', body: `
    <p>بنوصّل لبنها والقرى والمدن القريبة في القليوبية، وللمحافظات المتاحة وقت الطلب.</p>
    <h2>مدة التوصيل</h2>
    <p>التجهيز من اليوم نفسه لحد يوم، والتوصيل من يوم لـ يومين، يعني عادة من ١ لـ ٣ أيام عمل.</p>
    <h2>مصاريف الشحن</h2>
    <p>مصاريف الشحن بتختلف حسب منطقتك. اختار مكانك في السلة أو في صفحة إتمام الطلب وشوف السعر قبل ما تأكد. ولو مكانك لسه ملوش سعر محدد، بنتفق معاك على الشحن على الموبايل قبل ما الطلب يتحرك.</p>
    <h2>تتبّع الطلب</h2>
    <p>بعد الطلب بتوصلك حالة طلبك، وتقدر تتابعه من صفحة تتبع الطلب.</p>
    <p>للاستفسار: <a href="tel:+201206928670" dir="ltr">${CONTACT_PHONE}</a></p>` },
  privacy: { title: 'سياسة الخصوصية', desc: 'البيانات اللي تويست بنها بيجمعها عند الطلب والتصفح، بنستخدمها في إيه، بنشاركها مع مين، وإزاي تطلب تعديلها أو حذفها.', body: `
    <p>خصوصيتك مهمة عندنا. دي البيانات اللي بنتعامل معاها وليه.</p>
    <h2>اللي بنجمعه</h2>
    <p>اسمك ورقم تليفونك وعنوانك لما تعمل طلب، عشان نوصّله ونتواصل معاك بخصوصه. لو كتبت اسمك أو رقمك في صفحة إتمام الطلب ومكمّلتش، ممكن نحتفظ بيهم عشان نتواصل معاك لو احتجت مساعدة في إكمال طلبك.</p>
    <p>بنسجّل كمان بيانات استخدام عامة للموقع والأبلكيشن (الصفحات اللي فتحتها، البحث، نوع الجهاز، المنطقة التقريبية) عشان نحسّن الموقع. بنخفي أرقام التليفونات في نصوص البحث ومبنسجّلش الروابط الخاصة بتتبع الطلبات كاملة، وبنمسح بيانات الزيارات بعد ٤٥ يوم.</p>
    <h2>الإشعارات</h2>
    <p>مبنبعتلك إشعارات إلا لو وافقت عليها من المتصفح، وتقدر توقفها في أي وقت.</p>
    <h2>مشاركة البيانات</h2>
    <p>مبنبيعش بياناتك. بنشاركها بس مع المحل اللي طلبت منه ومع شركة التوصيل بالقدر اللازم لتنفيذ طلبك.</p>
    <h2>حقوقك</h2>
    <p>تقدر تطلب حذف أو تعديل بياناتك بالتواصل معنا على <a href="tel:+201206928670" dir="ltr">${CONTACT_PHONE}</a>.</p>` },
  contact: { title: 'تواصل معنا', desc: 'كلّم تويست بنها على التليفون أو واتساب لأي استفسار عن طلبك أو التوصيل أو الاستبدال. منصة محلات الملابس في بنها، القليوبية.', body: `
    <p>تويست بنها: منصة محلات الملابس في بنها، القليوبية.</p>
    <p>التليفون وواتساب: <a href="tel:+201206928670" dir="ltr">${CONTACT_PHONE}</a></p>
    <p><a href="${CONTACT_WA}">كلّمنا على واتساب</a></p>
    <p>العنوان: بنها، القليوبية، مصر.</p>` },
};
for (const [slug, pg] of Object.entries(POLICY_PAGES)) {
  app.get(`/${slug}`, (_req, res) => {
    const url = `${SITE_ORIGIN}/${slug}`;
    const links = Object.entries(POLICY_PAGES).map(([k, v]) => `<a href="/${k}">${v.title}</a>`).join(' · ');
    res.set('Cache-Control', 'public, max-age=3600').type('html').send(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${pg.title} | Twist بنها</title><meta name="description" content="${pg.desc}"><link rel="canonical" href="${url}"><meta property="og:type" content="website"><meta property="og:locale" content="ar_EG"><meta property="og:site_name" content="Twist"><meta property="og:title" content="${pg.title} | Twist بنها"><meta property="og:description" content="${pg.desc}"><meta property="og:url" content="${url}"><meta property="og:image" content="${cover('home')}"><meta name="twitter:card" content="summary_large_image"><style>body{font-family:system-ui,Segoe UI,Tahoma,sans-serif;max-width:720px;margin:0 auto;padding:24px 16px;line-height:1.9;color:#222}h1{font-size:1.5rem}h2{font-size:1.1rem;margin-top:1.5rem}a{color:#0b5fd8}nav{margin-top:2rem;font-size:.9rem}</style></head><body><p><a href="/">← تويست بنها</a></p><h1>${pg.title}</h1>${pg.body}<nav>${links}</nav></body></html>`);
  });
}

/* Google Merchant Center product feed (free listings: Google Shopping tab + image search). Add https://twistegy.com/feed/google.xml in Merchant Center → Products → Feeds. */
app.get('/feed/google.xml', (_req, res) => {
  const esc = (x) => String(x ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rows = q.all(`SELECT p.id, p.slug, p.name_ar, p.description_ar, p.price, p.compare_at_price, p.colors_json, p.stock, p.track_stock, p.sku, p.department, p.audience, s.slug AS store_slug, s.name_ar AS store_name,
      (SELECT media_id FROM product_media pm WHERE pm.product_id=p.id ORDER BY pm.is_primary DESC, pm.position LIMIT 1) AS media_id
    FROM products p JOIN stores s ON s.id=p.store_id
    WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND s.search_indexable=1 AND p.price > 0 ORDER BY p.id LIMIT 20000`);
  // the other photos and the colours of each product: Google matches «هودي اسود» with them and shows more than one picture
  const live = "p.status='active' AND s.status='active' AND s.hidden=0 AND s.search_indexable=1";
  const more = new Map(); for (const x of q.all(`SELECT pm.product_id AS id, pm.media_id AS m FROM product_media pm JOIN products p ON p.id=pm.product_id JOIN stores s ON s.id=p.store_id WHERE ${live} ORDER BY pm.is_primary DESC, pm.position`)) { const l = more.get(x.id) || []; if (l.length < 6) l.push(x.m); more.set(x.id, l); }
  const colorsOf = (r) => { try { return [...new Set(JSON.parse(r.colors_json || '[]').map((c) => String(c?.name_ar || '').replace(/[/،,]+/g, ' ').trim().slice(0, 40)).filter(Boolean))]; } catch { return []; } };
  const sizesOf = new Map(); for (const x of q.all(`SELECT DISTINCT v.product_id AS id, TRIM(v.size) AS z FROM variants v JOIN products p ON p.id=v.product_id JOIN stores s ON s.id=p.store_id WHERE ${live} AND TRIM(COALESCE(v.size,''))<>'' AND (p.track_stock=0 OR v.stock>0) ORDER BY v.id`)) sizesOf.set(x.id, [...(sizesOf.get(x.id) || []), x.z]);
  const media = mediaMap([...new Set(rows.flatMap((r) => [r.media_id, ...(more.get(r.id) || [])]).filter(Boolean))]);
  const photo = (id) => { const b = media.get(id)?.base; return b ? `${b.startsWith('http') ? '' : SITE_ORIGIN}${b}/original.jpg` : null; };
  const deptOf = new Map(); try { for (const d of customerDepartments()) deptOf.set(d.slug, d); } catch { /* the feed still works without section names */ }
  const sectionsOf = (slug) => { const out = []; for (let d = deptOf.get(slug), i = 0; d && i < 8; d = deptOf.get(d.parent), i++) if (d.name?.ar) out.push(d.name.ar); return out; }; // its own section, then the ones above it
  // Google product category by section (Google's own text names, so no ids to get wrong); anything unsure stays plain «Clothing»
  const gCat = (dept) => {
    const d = String(dept || '');
    if (/footwear|shoes|sneaker|slipper|sandal/.test(d)) return 'Apparel & Accessories > Shoes';
    if (/bag/.test(d)) return 'Apparel & Accessories > Handbags, Wallets & Cases > Handbags';
    if (/sunglasses/.test(d)) return 'Apparel & Accessories > Clothing Accessories > Sunglasses';
    if (/jewelry|necklace|(^|_)rings?($|_)|bracelet|earring/.test(d)) return 'Apparel & Accessories > Jewelry';
    if (/perfume/.test(d)) return 'Health & Beauty > Personal Care > Cosmetics > Perfume & Cologne';
    if (/makeup/.test(d)) return 'Health & Beauty > Personal Care > Cosmetics';
    return 'Apparel & Accessories > Clothing';
  };
  const items = [];
  for (const r of rows) {
    const base = media.get(r.media_id)?.base;
    if (!base) continue; // Google rejects products without a picture
    const img = `${base.startsWith('http') ? '' : SITE_ORIGIN}${base}/original.jpg`;
    const link = `${SITE_ORIGIN}/s/${encodeURIComponent(r.store_slug)}/p/${encodeURIComponent(r.slug)}`;
    const onSale = Number(r.compare_at_price) > Number(r.price);
    const inStock = !r.track_stock || r.stock > 0;
    const sections = sectionsOf(r.department);
    const g = feedFacts({ name: r.name_ar, text: r.description_ar, audience: r.audience, slug: r.department || '', sections, store: r.store_name, colors: colorsOf(r), sizes: sizesOf.get(r.id) || [], fallbackCategory: gCat(r.department) });
    items.push(`<item><g:id>${r.id}</g:id><g:title>${esc(g.title)}</g:title><g:description>${esc(g.description)}</g:description><g:link>${esc(link)}</g:link><g:image_link>${esc(img)}</g:image_link>${(more.get(r.id) || []).filter((m) => m !== r.media_id).map(photo).filter(Boolean).map((u) => `<g:additional_image_link>${esc(u)}</g:additional_image_link>`).join('')}`
      + `<g:availability>${inStock ? 'in_stock' : 'out_of_stock'}</g:availability><g:price>${Number(onSale ? r.compare_at_price : r.price).toFixed(2)} EGP</g:price>${onSale ? `<g:sale_price>${Number(r.price).toFixed(2)} EGP</g:sale_price>` : ''}`
      + `<g:brand>${esc(r.store_name)}</g:brand><g:condition>new</g:condition>${g.color ? `<g:color>${esc(g.color)}</g:color>` : ''}${g.size ? `<g:size>${esc(g.size)}</g:size>` : ''}<g:google_product_category>${esc(g.category)}</g:google_product_category>${sections.length ? `<g:product_type>${esc([...sections].reverse().join(' > '))}</g:product_type>` : ''}${g.gender ? `<g:gender>${g.gender}</g:gender>` : ''}${g.ageGroup ? `<g:age_group>${g.ageGroup}</g:age_group>` : ''}<g:identifier_exists>no</g:identifier_exists>${r.sku ? `<g:mpn>${esc(r.sku)}</g:mpn>` : ''}</item>`);
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Twist بنها</title><link>${SITE_ORIGIN}/</link><description>منتجات محلات الملابس في بنها</description>\n${items.join('\n')}\n</channel></rss>`;
  res.type('application/xml').set('Cache-Control', 'public, max-age=1800, stale-while-revalidate=3600').send(body);
});

// category pages worth indexing: only sections that really contain products (empty ones stay reachable for shoppers but are noindex + out of the sitemap)
const indexableDepartments = () => browsableDepartments().filter((d) => d.product_count > 0);
// app pages with their own title and text (APP_PAGE_SEO below); the legal ones repeat the policy pages, so they stay out
const SITEMAP_PAGES = ['categories', 'about', 'services', ...Object.values(OCCASIONS).map((o) => o.path.slice(1)), ...Object.keys(SERVICE_PAGES).map((p) => p.slice(1))];
app.get('/sitemap.xml', (_req, res) => {
  const entries = [{ loc: `${SITE_ORIGIN}/` }, { loc: `${SITE_ORIGIN}/join` }, { loc: `${SITE_ORIGIN}/stores` }, ...[...SITEMAP_PAGES, ...Object.keys(POLICY_PAGES)].map((k) => ({ loc: `${SITE_ORIGIN}/${k}` }))];
  if (locatedStores() >= 3) entries.push({ loc: `${SITE_ORIGIN}/near` }); // «قريب منك» is worth a visit once a few shops have a place
  entries.push(...indexableDepartments().map((d) => ({ loc: `${SITE_ORIGIN}/c/${encodeURIComponent(publicSlug(d.slug))}` })));
  entries.push(...indexableKinds().map((k) => ({ loc: `${SITE_ORIGIN}${kindPath(k.slug, k.v)}` })));
  const stores = q.all(`SELECT s.slug, (SELECT MAX(p.updated_at) FROM products p WHERE p.store_id=s.id AND p.status='active') AS lastmod FROM stores s
    WHERE s.status='active' AND s.hidden=0 AND s.search_indexable=1
    AND EXISTS (SELECT 1 FROM products p WHERE p.store_id=s.id AND p.status='active') ORDER BY s.id LIMIT 49990`);
  entries.push(...stores.map(({ slug, lastmod }) => ({ loc: `${SITE_ORIGIN}/s/${encodeURIComponent(slug)}`, lastmod: isoDate(lastmod) })));
  const remaining = 50000 - entries.length;
  if (remaining > 0) {
    const rows = q.all(`SELECT s.slug AS store_slug, p.slug AS product_slug, p.updated_at AS lastmod,
      (SELECT media_id FROM product_media pm WHERE pm.product_id=p.id ORDER BY pm.is_primary DESC, pm.position LIMIT 1) AS media_id FROM products p
      JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND s.search_indexable=1
      ORDER BY p.id LIMIT ?`, [remaining]);
    const media = mediaMap(rows.map((r) => r.media_id).filter(Boolean)); // the photo of each product, so Google Images finds it
    entries.push(...rows.map(({ store_slug, product_slug, lastmod, media_id }) => { const base = media.get(media_id)?.base;
      return { loc: `${SITE_ORIGIN}/s/${encodeURIComponent(store_slug)}/p/${encodeURIComponent(product_slug)}`, lastmod: isoDate(lastmod), image: base ? `${base.startsWith('http') ? '' : SITE_ORIGIN}${base}/original.jpg` : null }; }));
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.map((e) => `  <url><loc>${xml(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}${e.image ? `<image:image><image:loc>${xml(e.image)}</image:loc></image:image>` : ''}</url>`).join('\n')}\n</urlset>`;
  res.type('application/xml').set('Cache-Control', 'public, max-age=900, stale-while-revalidate=3600').send(body);
});

// Do not index the demo catalogue or checkout flows. Real stores become indexable
// automatically when they are created; only public, active products enter the sitemap.
app.use((req, res, next) => {
  // internal search results, request forms and store "shop" filter/sort pages are for shoppers, not for Google (they were showing up as thin duplicate pages)
  // private / transactional app screens (also disallowed in robots.txt): never index them if a crawler ignores robots
  if (/^\/(account|market-cart|favorites|market-checkout|market-order-success|login|register|visual|track|admin|dashboard|pos|compare|room|vote|list|look|scan|setup|invite|custom|sizes|bride|request\/[^/]+)(\/|$)/.test(req.path)) res.set('X-Robots-Tag', 'noindex');
  if (req.path === '/search' || req.path.startsWith('/request/') || /^\/s\/[^/]+\/(shop|search|categories|favorites)\/?$/.test(req.path)) res.set('X-Robots-Tag', 'noindex, follow');
  if (req.path.startsWith('/s/')) {
    const [, , slug, ...tail] = req.path.split('/');
    let decodedSlug = '';
    try { decodedSlug = decodeURIComponent(slug || ''); } catch { /* malformed path: keep it out of search */ }
    const store = decodedSlug ? q.get("SELECT search_indexable FROM stores WHERE slug=? AND status='active' AND hidden=0", [decodedSlug]) : null;
    if (!store?.search_indexable || tail[0] === 'cart' || tail[0] === 'checkout' || tail[0] === 'order') res.set('X-Robots-Tag', 'noindex, follow');
  }
  next();
});

// Media renditions are content-addressed → cache forever (CDN friendly).
// photos moved to the media domain: links shared or indexed before the move (/media/…) are sent to the photo's new address
const movedMedia = [config.r2?.publicUrl, config.mediaBaseUrl].find((u) => /^https?:\/\//.test(u || ''))?.replace(/\/+$/, '') || '';
app.use('/media', express.static(config.mediaDir, { immutable: true, maxAge: '365d', fallthrough: true }), (req, res) => {
  if (movedMedia && ['GET', 'HEAD'].includes(req.method) && /^\/[\w-]+(\/[\w-]+)*\.\w{2,5}$/.test(req.path)) return res.redirect(301, movedMedia + req.path);
  return res.status(404).json({ error: { code: 'not_found', message: 'File not found.' } });
});

// Lets the shopper app open twistegy.com cart / tracking links (Android App Links). ANDROID_CERT_SHA256 = the signing key's SHA-256 (comma separated for several).
app.get('/.well-known/assetlinks.json', (_req, res) => {
  const DEBUG_KEY = 'A7:2F:21:8D:CA:A0:3F:44:0A:1D:21:C1:70:F2:6F:6D:F0:5C:1B:1E:4C:79:54:67:3A:DF:03:F3:2B:25:FE:55'; // the key the app is signed with today (debug); add the Play App Signing key in ANDROID_CERT_SHA256 when you publish
  const fp = `${DEBUG_KEY},${process.env.ANDROID_CERT_SHA256 || ''}`.split(',').map((x) => x.trim().toUpperCase()).filter((x) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x));
  res.type('application/json').set('Cache-Control', 'public, max-age=3600').send(JSON.stringify(fp.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'com.twist.souqna', sha256_cert_fingerprints: fp } }] : []));
});
app.get('/api/health', (_req, res) => res.json({ ok: true, status: 'alive', uptimeSec: Math.round(process.uptime()) }));
app.get('/api/ready', (req, res) => {
  try {
    const dbCheck = q.val('SELECT 1');
    if (dbCheck !== 1) throw new Error('db check failed');
    const isAdmin = Boolean(req.headers['x-admin-key'] && req.headers['x-admin-key'] === config.adminKey);
    if (isAdmin) {
      const migrationsCount = q.val('SELECT COUNT(*) FROM schema_migrations');
      return res.json({
        ok: true,
        status: 'ready',
        db: true,
        migrations: Number(migrationsCount || 0),
        workerRole: config.workerRole,
        r2Configured: Boolean(config.r2?.bucket && config.r2?.accessKeyId),
      });
    }
    res.json({ ok: true, status: 'ready' });
  } catch (err) {
    res.status(503).json({ ok: false, status: 'not_ready' });
  }
});
app.get('/api/version', (req, res) => {
  const isAdmin = Boolean(req.headers['x-admin-key'] && req.headers['x-admin-key'] === config.adminKey);
  const base = {
    name: 'twist-store',
    version: process.env.APP_VERSION || '1.0.0',
    commit: process.env.GIT_SHA || 'dev',
  };
  if (isAdmin) {
    base.env = config.env;
    base.node = process.version;
  }
  res.json(base);
});
app.use('/api/auth', authRoutes);
app.use('/api', customDesignRoutes);
app.use('/api', brideRoutes);
app.use('/api', sourcingRoutes);
app.use('/api', appReleaseRoutes);
app.use('/api', socialRoutes); // questions under a product, friends' votes, shared lists, shops nearby
app.use('/api', returnRoutes); // «عايز أبدّل أو أرجّع» on the private order page
app.use('/api/admin', adminRoutes);
app.use('/api/cashier/v1', cashierRoutes);
app.use('/api/pos-remote', posRemoteRoutes); // phone used as a barcode scanner for the cashier on a computer
app.use('/api/pos', posRoutes);
prefetchCutoutModel(); // background-removal model, fetched once per container
startSaleExpiry(); // ends timed discounts on time (price goes back to the old price)
startReservationSweeper(); // releases in-store reservations nobody collected
app.use('/api/wa', waRoutes);
app.use('/api/buyer', buyerRoutes);
app.use('/api/growth', growthRoutes); // referral, cashback, hour deal, win-back (all off until admin turns them on)
app.use('/api/owner', ownerRoutes);
app.use('/api/push', fcmRoutes); // mobile apps: FCM device registration
app.use('/api', publicRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Not found' } }));

// Serve the built web app (single-origin deployment).
if (fs.existsSync(config.webDist)) {
  const indexHtmlPath = path.join(config.webDist, 'index.html');
  let cachedIndexHtml = null;
  let cachedIndexMtime = 0;
  let cachedIndexWithBoot = null;
  // The instant-first-paint outline (<!--boot-->…<!--/boot-->) belongs to the home page only: every other page gets the HTML without it.
  const readIndexHtml = (keepBoot = false) => {
    try {
      const stat = fs.statSync(indexHtmlPath);
      if (!cachedIndexHtml || stat.mtimeMs !== cachedIndexMtime) {
        cachedIndexWithBoot = fs.readFileSync(indexHtmlPath, 'utf8');
        cachedIndexHtml = cachedIndexWithBoot.replace(/<!--boot-->[\s\S]*?<!--\/boot-->/, '');
        cachedIndexMtime = stat.mtimeMs;
      }
      return keepBoot ? cachedIndexWithBoot : cachedIndexHtml;
    } catch {
      return (keepBoot ? cachedIndexWithBoot : cachedIndexHtml) || '';
    }
  };
  app.use(express.static(config.webDist, { index: false, maxAge: '1h', setHeaders: (res, p) => { if (p.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); if (/\/(sw\.js|offline\.html)$|\.webmanifest$/.test(p)) res.setHeader('Cache-Control', 'no-cache'); } }));
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  // plain links to the pages around this one: a crawler that does not run scripts still finds every section and product
  const linkList = (links) => (links?.length ? `<ul>${links.map(([href, text]) => `<li><a href="${esc(href)}">${esc(text)}</a></li>`).join('')}</ul>` : '');
  const SERVICE_LINKS = [...Object.entries(SERVICE_PAGES), ...Object.values(OCCASIONS).map((o) => [o.path, o])].map(([href, p]) => `<a href="${href}">${esc(p.h1)}</a>`).join(' ') + ' <a href="/near">محلات قريبة منك</a> <a href="/services">خدمات تويست</a> <a href="/about">عن تويست</a> <a href="/join">افتح محلك على تويست</a>';
  const productLinks = (list) => list.map((p) => [p.path, `${p.name} - ${p.price} ج.م`]);
  const sectionLinks = () => [...browsableDepartments().map((d) => [kindPath(d.slug), d.name.ar]), ...indexableKinds().map((k) => [kindPath(k.slug, k.v), k.name])];
  const withSeo = (html, { title, description, url, image, h1, intro, links }) => { const [t, d] = String(image).includes('/brand/') && !/\/(s|a)\//.test(url) ? [shareText(title), shareText(description)] : [title, description]; return html
    .replace('<div id="root"></div>', h1 ? `<div id="root"><div style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap"><h1>${esc(h1)}</h1>${intro ? `<p>${esc(intro)}</p>` : ''}<nav><a href="/">تويست بنها</a> <a href="/stores">محلات الملابس في بنها</a> <a href="/categories">كل الأقسام</a> ${SERVICE_LINKS}${linkList(links)}</nav></div></div>` : '<div id="root"></div>')
    .replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${esc(description)}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${esc(url)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${esc(t)}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${esc(d)}" />`)
    .replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${esc(url)}" />`)
    .replace(/<meta property="og:image" content="[^"]*"\s*\/>/, `<meta property="og:image" content="${esc(image)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${esc(t)}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${esc(d)}" />`)
    .replace(/<meta name="twitter:image" content="[^"]*"\s*\/>/, `<meta name="twitter:image" content="${esc(image)}" />`); };
  // A URL that does not exist must answer 404 (not 200) so search engines drop it; the page body is still the app so shoppers see the friendly "not found" screen.
  const logNotFound = (req) => {
    try {
      const p = req.originalUrl || req.url || req.path;
      const ref = req.get('referrer') || req.get('referer') || null;
      const ua = req.get('user-agent') || null;
      const ip = req.ip || null;
      q.run('INSERT INTO not_found_logs (path, referrer, user_agent, ip) VALUES (?, ?, ?, ?)', [p, ref, ua, ip]);
    } catch { /* ignore */ }
  };
  const notFoundPage = (res) => res.status(404).set('X-Robots-Tag', 'noindex').set('Cache-Control', 'no-cache').type('html').send(readIndexHtml());
  /** Closed/suspended store: 410 Gone so Google drops its pages quickly (a plain 404 is retried for weeks). */
  const goneStorePage = (res) => res.status(410).set('X-Robots-Tag', 'noindex, noarchive').set('Cache-Control', 'no-cache').type('html').send(readIndexHtml());
  const ldTag = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
  const withLd = (html, objs) => html.replace('</head>', `${objs.map(ldTag).join('')}</head>`);
  const trunc = (x, n = 155) => { const t = String(x || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
  /** A permanent move of a shop / product page. The old address is not an active shop, so it was marked noindex above: sent along with the redirect, that mark made Google drop the page instead of passing it on to the new address. */
  const movedTo = (res, to, code = 301) => { res.removeHeader('X-Robots-Tag'); return res.redirect(code, to); };
  /** The shop's current address when the link carries an old one (the shop was renamed), else null. Google keeps the old links for months. */
  const movedStore = (slug) => {
    try { return q.get("SELECT s.slug AS slug FROM store_slug_aliases a JOIN stores s ON s.id=a.store_id WHERE a.old_slug=? AND s.slug<>a.old_slug AND s.status='active'", [slug])?.slug || gluedStore(slug); } catch { return null; }
  };
  /** A link pasted with a word stuck to it (/s/bebo-sportلينك): shop addresses are plain English letters, so what comes before the first other character is the real one. */
  const gluedStore = (slug) => {
    const clean = /^[a-z0-9]+(?:-[a-z0-9]+)*/i.exec(String(slug))?.[0]?.toLowerCase();
    if (!clean || clean === slug) return null;
    return q.get("SELECT slug FROM stores WHERE slug=? AND status='active'", [clean])?.slug || null;
  };
  app.get('/s/:slug/p/:pslug', (req, res, next) => {
    try {
      const red = q.get('SELECT target_path, status_code FROM slug_redirects WHERE source_path=?', [`/s/${req.params.slug}/p/${req.params.pslug}`]);
      if (red) return movedTo(res, red.target_path, red.status_code || 301);
    } catch { /* ignore */ }

    const item = q.get(`SELECT p.id, p.status, p.name_ar, p.seo_title, p.seo_description, p.description_ar, p.price, p.stock, p.track_stock, p.rating, p.rating_count, p.sku, p.department, s.name_ar AS store_name_ar, s.status AS store_status, p.no_return, s.return_days
      FROM products p JOIN stores s ON s.id=p.store_id
      WHERE s.slug=? AND p.slug=?`, [req.params.slug, req.params.pslug]);

    if (!item) {
      const moved = movedStore(req.params.slug);
      if (moved) return movedTo(res, `/s/${moved}/p/${encodeURIComponent(req.params.pslug)}`);
      logNotFound(req);
      return notFoundPage(res);
    }
    if (item.store_status !== 'active') return goneStorePage(res);

    if (item.status === 'archived') {
      logNotFound(req);
      return res.status(410).set('X-Robots-Tag', 'noindex').set('Cache-Control', 'no-cache').type('html').send(readIndexHtml());
    }

    if (item.status !== 'active') {
      logNotFound(req);
      return notFoundPage(res);
    }
    const mediaIds = [...new Set(q.all('SELECT media_id FROM product_media WHERE product_id=? ORDER BY is_primary DESC, position LIMIT 6', [item.id]).map((m) => m.media_id))];
    const mediaOf = mediaMap(mediaIds); const imageBase = mediaOf.get(mediaIds[0])?.base;
    const url = `${SITE_ORIGIN}${req.path}`;
    const sameName = q.get("SELECT COUNT(*) AS n FROM products p JOIN stores s ON s.id=p.store_id WHERE s.slug=? AND p.name_ar=? AND p.status='active'", [req.params.slug, item.name_ar])?.n || 1;
    // same name AND price in the same store (e.g. 3 listings of one dress): number the 2nd, 3rd... so titles/descriptions stay unique
    const twin = sameName > 1 && !item.seo_title ? (q.get("SELECT COUNT(*) AS n FROM products p JOIN stores s ON s.id=p.store_id WHERE s.slug=? AND p.name_ar=? AND p.price=? AND p.status='active' AND p.id<?", [req.params.slug, item.name_ar, item.price, item.id])?.n || 0) : 0;
    const model = twin > 0 ? ` (موديل ${twin + 1})` : '';
    const title = productTitle({ name: item.name_ar, seoTitle: item.seo_title, price: item.price, store: item.store_name_ar, model }); // the price in the title lifts the click rate in search results
    const baseDesc = String(item.seo_description || item.description_ar || '').replace(/\s+/g, ' ').trim();
    const autoDesc = `${item.name_ar}${model} من ${item.store_name_ar} في بنها بسعر ${item.price} ج.م. توصيل خلال ١-٣ أيام. اطلب أونلاين من Twist.`;
    // the same text pasted on several products of the store: start with this product's name and price so every page has its own description
    const opening = (x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const sharedDesc = baseDesc.length >= 70 && q.all("SELECT substr(COALESCE(NULLIF(p.seo_description,''), p.description_ar), 1, 200) AS d FROM products p JOIN stores s ON s.id=p.store_id WHERE s.slug=? AND p.status='active'", [req.params.slug]).filter((x) => opening(x.d) === opening(baseDesc)).length > 1;
    const description = trunc(sharedDesc ? `${trunc(item.name_ar, 60)}${model} بسعر ${item.price} ج.م. ${baseDesc}` : baseDesc.length >= 70 ? baseDesc : (baseDesc ? `${baseDesc.replace(/[.،]+$/, '')}. ${autoDesc}` : autoDesc));
    const image = imageBase ? `${imageBase.startsWith('http') ? '' : SITE_ORIGIN}${imageBase}/original.jpg` : cover('home');
    const photos = mediaIds.map((id) => mediaOf.get(id)?.base).filter(Boolean).map((b) => `${b.startsWith('http') ? '' : SITE_ORIGIN}${b}/original.jpg`);
    // the sections above the product (حريمي > فساتين): the way back in the search result, and a link that strengthens the section page
    const depts = new Map(browsableDepartments().map((d) => [d.slug, d])); const trail = [];
    for (let d = depts.get(item.department), i = 0; d && i < 10; d = depts.get(d.parent), i++) trail.unshift({ name: d.name.ar, path: kindPath(d.slug) });
    const html = readIndexHtml();
    const inStock = !item.track_stock || item.stock > 0;
    let realAgg = null; // Google only gets the average of REAL published reviews (the products.rating column can hold a starting value)
    try { realAgg = q.get("SELECT COUNT(*) AS n, AVG(rating) AS a FROM reviews WHERE product_id=? AND status='published'", [item.id]); } catch { realAgg = null; }
    let reviewLd = []; // real reviews of verified buyers (never the seeded star values): up to 5, newest first
    try {
      reviewLd = q.all("SELECT name, rating, comment, created_at FROM reviews WHERE product_id=? AND status='published' AND comment IS NOT NULL AND comment <> '' ORDER BY id DESC LIMIT 5", [item.id]).map((x) => ({
        '@type': 'Review', author: { '@type': 'Person', name: x.name || 'عميل' }, reviewRating: { '@type': 'Rating', ratingValue: x.rating, bestRating: 5, worstRating: 1 },
        reviewBody: String(x.comment).slice(0, 400), datePublished: String(x.created_at).slice(0, 10) }));
    } catch { reviewLd = []; }
    const product = {
      '@context': 'https://schema.org', '@type': 'Product', name: item.name_ar, image: photos.length ? photos : [image], description,
      brand: { '@type': 'Brand', name: item.store_name_ar },
      ...(item.sku ? { sku: item.sku } : {}),
      offers: { '@type': 'Offer', url, priceCurrency: 'EGP', price: item.price, priceValidUntil: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), itemCondition: 'https://schema.org/NewCondition',
        availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', seller: { '@type': 'Organization', name: item.store_name_ar },
        // what the page itself says: the shop's own number of days (3 when it did not choose), or no return for this piece
        hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', applicableCountry: 'EG', ...(item.no_return || (item.return_days ?? 3) <= 0
          ? { returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted' }
          : { returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: item.return_days ?? 3 }) },
        shippingDetails: { '@type': 'OfferShippingDetails', shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'EG' },
          deliveryTime: { '@type': 'ShippingDeliveryTime', handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' }, transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 2, unitCode: 'DAY' } } } },
      ...(realAgg?.n > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: Math.round(realAgg.a * 10) / 10, reviewCount: realAgg.n, bestRating: 5, worstRating: 1 } } : {}),
      ...(reviewLd.length ? { review: reviewLd } : {}),
    };
    const answers = questionsOf(item.id).items.slice(0, 10); // «اسأل عن القطعة»: what shoppers asked and the answer, in the page's own HTML
    const asked = answers.length ? `<h2>أسئلة عن ${esc(item.name_ar)}</h2>${answers.map((x) => `<h3>${esc(x.text)}</h3><p>${esc(x.answer)}</p>`).join('')}` : '';
    const above = trail.length ? trail : [{ name: item.store_name_ar, path: `/s/${encodeURIComponent(req.params.slug)}` }];
    const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: 'الرئيسية', item: `${SITE_ORIGIN}/` }, ...above.map((c) => ({ name: c.name, item: `${SITE_ORIGIN}${c.path}` })), { name: item.name_ar, item: url }]
      .map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.item })) };
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(withLd(withSeo(html, { title, description, url, image, h1: item.name_ar, intro: description, links: [[`/s/${encodeURIComponent(req.params.slug)}`, item.store_name_ar], ...trail.map((c) => [c.path, c.name]), ...productLinks(alikeProducts(item.id, item.department))] }).replace(`<p>${esc(description)}</p><nav>`, () => `<p>${esc(description)}</p>${asked}<nav>`), [product, crumbs]));
  });
  app.get('/c/:slug/:kind?', (req, res) => {
    const pub = publicSlug(req.params.slug);
    if (pub !== req.params.slug && !resolveAlias(db, pub)) return res.redirect(301, `/c/${encodeURIComponent(pub)}${req.params.kind ? `/${encodeURIComponent(req.params.kind)}` : ''}`); // an old opaque URL (/c/c18_mvtnfs0s) moves permanently to its readable one
    const all = customerDepartments(); const by = new Map(all.map((d) => [d.slug, d]));
    const d = by.get(storedSlug(req.params.slug));
    const moved = d ? null : resolveAlias(db, req.params.slug); // a section that was merged into another: its old address moves there for good
    if (moved && by.has(moved)) return res.redirect(301, movedPath(db, req.params.slug) || kindPath(moved));
    const kinds = d ? kindPages(d.slug) : [];
    const kind = req.params.kind ? kinds.find((k) => k.v === req.params.kind) : null;
    if (d && req.params.kind && !kind) { logNotFound(req); return notFoundPage(res); }
    if (kind && !kind.n) return res.redirect(302, kindPath(d.slug)); // sold out for now: the section, until it is back
    const html = readIndexHtml();
    if (!d) return res.status(404).set('X-Robots-Tag', 'noindex').type('html').send(html);
    const trail = []; for (let c = d, i = 0; c && i < 10; c = by.get(c.parent), i++) trail.unshift(c);
    const url = `${SITE_ORIGIN}${kindPath(d.slug, kind?.v)}`;
    const dn = kind ? kind.name : trail.length > 1 ? sectionTitle(d.name.ar, trail[0].slug) : d.name.ar; // same name under two parents (جاكيتات حريمي / رجالي) must not give two identical titles
    const title = (!kind && d.seo?.title?.ar) || sectionPageTitle(dn);
    const description = (!kind && (d.seo?.description?.ar || d.description?.ar)) || sectionPageDescription(dn, kind ? kind.n : d.product_count);
    const products = sectionProducts(d.slug, kind);
    const image = d.images?.hero ? `${d.images.hero.startsWith('http') ? '' : SITE_ORIGIN}${d.images.hero}` : sectionPhoto(d.slug, products) || cover('home');
    const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: 'الرئيسية', item: `${SITE_ORIGIN}/` }, ...trail.map((c) => ({ name: c.name.ar, item: `${SITE_ORIGIN}${kindPath(c.slug)}` })), ...(kind ? [{ name: kind.name, item: url }] : [])].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.item })) };
    if (kind ? !kindIndexable(kind, d.product_count) : !(d.product_count > 0) || isThinDept(d)) res.set('X-Robots-Tag', 'noindex, follow'); // thin sections stay reachable but out of search engines
    const near = [...all.filter((x) => (x.parent === d.slug || (d.parent && x.parent === d.parent && x.slug !== d.slug)) && !isThinDept(x)).map((x) => [kindPath(x.slug), x.name.ar]), ...kinds.filter((k) => kindIndexable(k, d.product_count) && k.v !== kind?.v).map((k) => [kindPath(d.slug, k.v), k.name]), ...(kind ? [[kindPath(d.slug), d.name.ar]] : [])];
    const page = withSeo(html, { title, description, url, image, h1: kind ? kind.name : d.name.ar, intro: description, links: [...near, ...productLinks(products)] });
    const out = (products.length ? withLd(page, [itemListLd(dn, SITE_ORIGIN, products)]) : page).replace('</head>', `<script type="application/ld+json" data-twist-breadcrumb="1">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script></head>`);
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(out);
  });
  // every other page of a closed shop (/s/x/shop, /s/x/about…) is gone too, not just its front page and products
  app.get('/s/:slug/*', (req, res, next) => {
    const st = q.get('SELECT status FROM stores WHERE slug=?', [req.params.slug]);
    return st && st.status !== 'active' ? goneStorePage(res) : next();
  });
  app.get('/s/:slug', (req, res, next) => {
    const store = q.get("SELECT id, name_ar, description_ar, city, logo_media_id, cover_media_id FROM stores WHERE slug=? AND status='active' AND hidden=0 AND search_indexable=1", [req.params.slug]);
    if (!store) {
      const any = q.get('SELECT status FROM stores WHERE slug=?', [req.params.slug]);
      const moved = any ? null : movedStore(req.params.slug);
      if (moved) return movedTo(res, `/s/${moved}`);
      if (!any) return notFoundPage(res);
      return any.status === 'active' ? next() : goneStorePage(res);
    }
    const images = mediaMap([store.cover_media_id, store.logo_media_id]);
    const imageBase = images.get(store.cover_media_id)?.base || images.get(store.logo_media_id)?.base;
    const url = `${SITE_ORIGIN}${req.path}`;
    const sells = shopWords(store.id); const { title, description: auto } = shopSeo(store.name_ar, sells);
    const own = String(store.description_ar || '').replace(/\s+/g, ' ').trim();
    const description = trunc(!own ? auto : own.length < 70 ? `${own.replace(/[.،]+$/, '')}. ${auto}` : own); // a few words alone say nothing in the search result
    const image = imageBase ? `${imageBase.startsWith('http') ? '' : SITE_ORIGIN}${imageBase}/original.jpg` : cover('home');
    const html = readIndexHtml();
    const storeLd = { '@context': 'https://schema.org', '@type': !sells.words.length || sells.words.some((w) => /^(ملابس|بدل|عبايات|فساتين|بيجامات|لانجيري|طرح)/.test(w)) ? 'ClothingStore' : sells.words.every((w) => w.startsWith('أحذية')) ? 'ShoeStore' : 'Store', name: store.name_ar, url, image, description,
      address: { '@type': 'PostalAddress', addressLocality: store.city || 'Banha', addressRegion: 'Qalyubia', addressCountry: 'EG' } };
    const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${SITE_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: store.name_ar, item: url }] };
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(withLd(withSeo(html, { title, description, url, image, h1: store.name_ar, intro: description, links: productLinks(storeProducts(store.id, 300)) }), [storeLd, crumbs]));
  });
  app.get('/look-of-day/:index', async (req, res, next) => {
    try {
      const { lookOfDay } = await import('./lib/stylist.js');
      const entries = (await lookOfDay()).entries || [];
      const e = entries[Number(req.params.index) - 1] ?? entries[Number(req.params.index)];
      if (!e) return next();
      const name = e.title || e.occasion || 'لوك اليوم';
      const title = `${name} | لوك كامل من محلات بنها | Twist`;
      const description = trunc(e.description || e.say || `${name}: لوك متكامل من المحلات، شوف كل قطعة وسعرها وضيف اللوك كله للسلة على Twist.`);
      const photo = e.coverImage || e.images?.[0];
      const image = photo ? `${String(photo).startsWith('http') ? '' : SITE_ORIGIN}${photo}` : cover('home');
      const html = readIndexHtml();
      res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html')
        .send(withSeo(html, { title, description, url: `${SITE_ORIGIN}${req.path}`, image, h1: name, intro: description }));
    } catch { next(); }
  });
  app.get('/stores', (_req, res) => {
    const title = 'كل محلات الملابس في بنها | Twist';
    const description = 'تصفّح كل محلات الملابس والأزياء في بنها على Twist: رجالي وحريمي وأطفال ورياضي. اختار محلك واطلب أونلاين.';
    const html = readIndexHtml();
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(withSeo(html, { title, description, url: `${SITE_ORIGIN}/stores`, image: cover('stores'), h1: 'كل محلات الملابس في بنها', intro: description,
      links: q.all("SELECT s.slug, s.name_ar FROM stores s WHERE s.status='active' AND s.hidden=0 AND s.search_indexable=1 AND EXISTS (SELECT 1 FROM products p WHERE p.store_id=s.id AND p.status='active') ORDER BY s.id").map((s) => [`/s/${encodeURIComponent(s.slug)}`, s.name_ar]) }));
  });
  app.get('/join', (_req, res) => {
    const title = 'افتح محلك أونلاين مجانًا | Twist بنها';
    const description = 'بتبيع لبس أو شنط أو جزم أو ميك أب؟ صفحة باسم محلك بالأسعار والمقاسات، والأوردر يوصلك على موبايلك. سجّل مجانًا ونرد عليك خلال ساعات.';
    const html = readIndexHtml();
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(withSeo(html, {
      title, description, url: `${SITE_ORIGIN}/join`, image: `${SITE_ORIGIN}/brand/join-share.jpg`, h1: 'افتح محلك أونلاين على Twist', intro: description,
    }));
  });
  /** index.html without the home page's own card: a link with its own picture and words must carry one card, or Facebook and WhatsApp show the home page's (they read the first one). */
  const cardPage = () => readIndexHtml().replace(/\s*<meta (?:property="og:|name="twitter:|name="description")[^>]*>/g, '').replace(/\s*<link rel="canonical"[^>]*>/, '');
  // an invite link opens with a card that makes the friend want to tap it (WhatsApp / Facebook read these tags, not the SPA)
  app.get('/invite', (req, res, next) => {
    try {
      const ref = String(req.query.ref || '').trim();
      const c = getGrowthConfig().referral;
      if (!ref || !c.on) return next();
      const gift = Number(c.inviteeValue) || 0;
      const title = gift > 0 ? `🎁 صاحبك باعتلك ${gift} جنيه هدية من Twist` : '🎁 صاحبك دعاك لـ Twist';
      const desc = gift > 0 ? `خد ${gift} ج.م خصم على أول طلب ليك${c.inviteeMin ? ` (للطلبات من ${c.inviteeMin} ج.م)` : ''}. كل المحلات اللي حواليك في مكان واحد، والدفع عند الاستلام. الهدية بتستنّاك، افتح الرابط.` : 'كل المحلات اللي حواليك في مكان واحد، والدفع عند الاستلام. افتح الرابط وجرّب.';
      const img = cover(gift > 0 ? 'invite' : 'home');
      const tags = `<meta property="og:type" content="website" /><meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(desc)}" /><meta property="og:image" content="${esc(img)}" /><meta property="og:url" content="${esc(`${SITE_ORIGIN}/invite`)}" /><meta name="twitter:card" content="summary_large_image" /><meta name="robots" content="noindex" />`;
      const html = cardPage().replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>${tags}`);
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (e) { next(); }
  });
  // a friends-room link opens with a card (host, area, the discount ladder) so the friend wants to tap it in WhatsApp
  app.get('/room/:code', (req, res, next) => {
    try {
      if (!/^[A-Za-z0-9]{4,10}$/.test(req.params.code) || !getGrowthConfig().rooms.on) return next();
      const room = roomView(req.params.code);
      const top = room.tiers[room.tiers.length - 1]?.off || 0;
      const title = room.status === 'open' ? `👯 ${room.hostName} عزمك على غرفة طلب جماعي في ${room.city}` : '👯 غرفة الصحاب من Twist';
      const desc = `ادخل الغرفة ووفّروا سوا في التوصيل${top ? `: الخصم بيكبر مع كل صاحب لحد ${top} ج.م لكل واحد` : ''}. كل المحلات اللي حواليك في مكان واحد، والدفع عند الاستلام.`;
      const img = `${SITE_ORIGIN}/brand/room-og.jpg`;
      const tags = `<meta property="og:type" content="website" /><meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(desc)}" /><meta property="og:image" content="${esc(img)}" /><meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" /><meta property="og:url" content="${esc(`${SITE_ORIGIN}/room/${room.code}`)}" /><meta name="twitter:card" content="summary_large_image" /><meta name="robots" content="noindex" />`;
      const html = cardPage().replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>${tags}`);
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (e) { next(); }
  });
  // «رأي صحابي» and «قايمتي»: the first piece and a short line, so the friend knows what he is opening
  app.get('/:kind(vote|list)/:token', (req, res, next) => {
    try {
      const card = shareCard(req.params.kind, req.params.token); if (!card) return next();
      const img = card.image ? `${String(card.image.base).startsWith('http') ? '' : SITE_ORIGIN}${card.image.base}/original.jpg` : cover('home');
      const tags = `<meta property="og:type" content="website" /><meta property="og:title" content="${esc(card.title)}" /><meta property="og:description" content="${esc(card.desc)}" /><meta property="og:image" content="${esc(img)}" /><meta property="og:url" content="${esc(`${SITE_ORIGIN}/${req.params.kind}/${req.params.token}`)}" /><meta name="twitter:card" content="summary_large_image" /><meta name="robots" content="noindex" />`;
      const html = cardPage().replace(/<title>.*?<\/title>/, `<title>${esc(card.title)}</title>${tags}`);
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (e) { next(); }
  });
  // shared looks get their own preview card (WhatsApp / Facebook read the OG tags, not the SPA)
  app.get('/look/:token', (req, res, next) => {
    try {
      const look = loadSharedLook(req.params.token);
      if (!look || !look.pieces.length) return next();
      const origin = `${req.protocol}://${req.get('host')}`;
      const m = look.pieces[0].image;
      const sz = m ? ([...m.sizes].sort((a, b) => a.width - b.width).find((x) => x.width >= 600) || m.sizes[m.sizes.length - 1]) : null;
      const img = m && sz ? `${m.base.startsWith('http') ? '' : origin}${m.base}/original.jpg` : cover('home');
      const visual = look.kind === 'visual';
      const title = visual ? (look.title || 'لقيت دول على تويست') : `${look.title || 'لوك من Twist'} · ${look.pieces.length} قطع`;
      const desc = visual ? `${look.pieces.slice(0, 4).map((p) => `${p.name.ar || p.name.en || p.name} — ${p.price} ج.م`).join(' | ')}` : `${look.pieces.map((p) => p.name.ar || p.name.en || p.name).join(' + ')} — ${look.total} ج.م`;
      const tags = `<meta property="og:type" content="website" /><meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(desc)}" /><meta property="og:image" content="${esc(img)}" /><meta property="og:url" content="${esc(origin + req.originalUrl)}" /><meta name="twitter:card" content="summary_large_image" />`;
      const html = cardPage().replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>${tags}`);
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (e) { next(); }
  });
  // The owner's and the admin's screens install as their own apps. The right manifest is written into the page by the server,
  // so "Add to home screen" opens the dashboard / admin even before any script has run.
  const APP_SHELLS = [
    [/^\/(login|dashboard)(\/|$)/, '/store-app.webmanifest', 'لوحة المحل'],
    [/^\/admin(\/|$)/, '/admin-app.webmanifest', 'إدارة Twist'],
  ];
  // A build file that does not exist (an old name after a deploy) is a 404, never the HTML page: otherwise a browser or
  // the offline cache would keep the page as if it were the script and the screen would break until a reload.
  app.get(/^\/assets\//, (_req, res) => res.status(404).type('text/plain').send('Not found'));
  // first path segment of every page the web app really has (App.jsx); anything else is a 404
  const KNOWN_APP_ROUTES = /^\/(stores|search|c|market-cart|market-checkout|market-order-success|favorites|visual|login|register|setup|track|join|account|look|look-of-day|a|legal|about|categories|compare|custom-design|custom|sizes|bride|jihaz|invite|room|vote|list|near|services|request|play|pos|scan|s|dashboard|admin)(\/|$)/;
  // public pages without their own route above: each needs its own title/description, otherwise they all repeat the home page's
  const APP_PAGE_SEO = {
    '/near': ['محلات ملابس قريبة منك ومفتوحة دلوقتي | تويست', 'اختار منطقتك وشوف أقرب محلات الملابس ليك، مين فاتح دلوقتي، والطريق لحد المحل. أو اطلب أونلاين وادفع عند الاستلام.', 'محلات قريبة منك'],
    '/visual': ['ابحث بصورة: صوّرها ونلاقيهالك | تويست', 'ارفع صورة أي لبس عجبك، ونطلّعلك أقرب حاجة ليه من محلات بنها بالسعر والمقاسات.', 'ابحث بصورة'],
    '/track': ['تتبّع طلبك | تويست', 'شوف طلبك وصل لحد فين خطوة بخطوة، من المحل لحد باب بيتك.', 'تتبّع طلبك'],
    '/about': ['عن تويست | سوق الملابس أونلاين', 'تويست سوق أونلاين بيجمع محلات الملابس في مكان واحد. اطلب من بيتك، ادفع عند الاستلام، وإحنا نوصّلك.', 'عن تويست'],
    '/categories': ['كل أقسام الملابس والأزياء في بنها | Twist', 'تصفّح كل أقسام تويست: حريمي ورجالي وأطفال وأحذية وشنط وإكسسوارات من محلات بنها، واطلب أونلاين بسهولة.', 'كل الأقسام'],
    '/services': ['خدمات تويست: بحث بصورة وتصميم خاص | Twist بنها', 'خدمات تويست غير التسوّق العادي: مساعدة الستايل تويلا، البحث بصورة، طلب منتج مش لاقيه، تصميم خاص وتتبّع الطلب.', 'خدمات تويست'],
    '/legal/privacy': ['الخصوصية وحماية البيانات | Twist بنها', 'تفاصيل الخصوصية وحماية بياناتك على منصة تويست بنها، وإزاي تتواصل معانا بخصوصها.', 'الخصوصية وحماية البيانات'],
    '/legal/terms': ['الشروط والأحكام | Twist بنها', 'شروط وأحكام استخدام منصة تويست بنها للتسوق من محلات الملابس أونلاين.', 'الشروط والأحكام'],
  };
  /** «تصميم خاص», «جهاز العروسة», «مش لاقيها»: the page's own guide is in the first HTML too, word for word what the visitor reads at the bottom of the page. */
  const servicePage = (s) => {
    const path = Object.keys(SERVICE_PAGES).find((k) => SERVICE_PAGES[k] === s); const url = `${SITE_ORIGIN}${path}`;
    const guide = s.sections.map((x) => `<h2>${esc(x.h)}</h2>${x.p ? `<p>${esc(x.p)}</p>` : ''}<ul>${x.list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`).join('') + s.faq.map(([ask, answer]) => `<h3>${esc(ask)}</h3><p>${esc(answer)}</p>`).join('');
    const html = withSeo(readIndexHtml(), { title: s.title, description: s.description, url, image: coverOf(path), h1: s.h1, intro: s.description }).replace(`<p>${esc(s.description)}</p><nav>`, `<p>${esc(s.description)}</p>${guide}<nav>`);
    return withLd(html, [
      { '@context': 'https://schema.org', '@type': 'Service', name: s.h1, description: s.description, url, areaServed: { '@type': 'Country', name: 'Egypt' }, provider: { '@id': `${SITE_ORIGIN}/#organization` } },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: s.faq.map(([ask, answer]) => ({ '@type': 'Question', name: ask, acceptedAnswer: { '@type': 'Answer', text: answer } })) },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['الرئيسية', `${SITE_ORIGIN}/`], ['خدمات تويست', `${SITE_ORIGIN}/services`], [s.name, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    ]);
  };
  // «لبس رمضان» and «لبس العيد»: the guide, the questions and today's products are in the first HTML
  app.get(Object.values(OCCASIONS).map((o) => o.path), (req, res) => {
    const key = occasionAt(req.path); const o = OCCASIONS[key]; const page = occasionPage(key); const url = `${SITE_ORIGIN}${o.path}`; const items = page.rows.flatMap((r) => r.items);
    const words = o.sections.map((x) => `<h2>${esc(x.h)}</h2><ul>${x.list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`).join('') + o.faq.map(([a, b]) => `<h3>${esc(a)}</h3><p>${esc(b)}</p>`).join('');
    const links = [...page.rows.map((r) => [r.href, r.title]), ...items.map((p) => [`/s/${encodeURIComponent(p.store.slug)}/p/${encodeURIComponent(p.slug)}`, `${p.name.ar} - ${p.price} ج.م`])];
    const html = withSeo(readIndexHtml(), { title: page.title, description: o.description, url, image: coverOf(o.path), h1: o.h1, intro: o.description, links }).replace(`<p>${esc(o.description)}</p><nav>`, () => `<p>${esc(o.description)}</p>${words}<nav>`);
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(withLd(html, [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: o.h1, description: o.description, url, mainEntity: { '@type': 'ItemList', itemListElement: items.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_ORIGIN}/s/${encodeURIComponent(p.store.slug)}/p/${encodeURIComponent(p.slug)}`, name: p.name.ar })) } },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: o.faq.map(([a, b]) => ({ '@type': 'Question', name: a, acceptedAnswer: { '@type': 'Answer', text: b } })) },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['الرئيسية', `${SITE_ORIGIN}/`], [o.name, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    ]));
  });
  app.get('*', (req, res) => {
    const hit = APP_SHELLS.find(([re]) => re.test(req.path));
    if (/\.[a-z0-9]{2,5}$/i.test(req.path) && !/^\/(s|c|a|look|track)\//.test(req.path)) return res.status(404).type('text/plain').send('Not found'); // a missing file (image, script...) is not an HTML page
    if (!hit && req.path !== '/' && !KNOWN_APP_ROUTES.test(req.path)) return notFoundPage(res); // unknown URL: real 404 + noindex
    if (!hit && req.path === '/') {
      const homeHtml = readIndexHtml(true).replace('<div id="root"></div>', '<div id="root"><div style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap"><h1>كل محلات الملابس في بنها في مكان واحد</h1><p>تويست (Twist) بنها: اكتشف الموضة، قارن الأسعار واطلب أونلاين من محلات الملابس.</p><nav><a href="/stores">محلات الملابس في بنها</a> <a href="/categories">كل الأقسام</a> ' + SERVICE_LINKS + linkList(sectionLinks()) + '</nav></div></div>');
      return res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(homeHtml);
    }
    if (!hit) {
      // any other app page must not claim the home page as its canonical (index.html's default): point it at itself, query stripped
      const self = `${SITE_ORIGIN}${req.path === '/' ? '/' : req.path.replace(/\/+$/, '')}`;
      const generic = readIndexHtml().replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${esc(self)}" />`).replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${esc(self)}" />`);
      const service = SERVICE_PAGES[req.path.replace(/\/+$/, '').replace(/^\/custom-design\/new$/, '/custom-design')]; // the drawing screen is the same page with the designer open
      if (service) return res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(servicePage(service));
      const own = APP_PAGE_SEO[/^\/track\//.test(req.path) ? '/track' : req.path.replace(/\/+$/, '')];
      const near = own && /^\/near\/?$/.test(req.path) ? locatedLinks() : null;
      if (near && near.length < 3) res.set('X-Robots-Tag', 'noindex'); // nothing on it yet
      if (own) return res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800').type('html').send(withSeo(readIndexHtml(), { title: own[0], description: own[1], url: self, image: coverOf(req.path), h1: own[2], intro: own[1], links: near || (req.path.startsWith('/categories') ? sectionLinks() : undefined) }));
      return res.set('Cache-Control', 'no-cache').type('html').send(generic);
    }
    const html = readIndexHtml()
      .replace('<link rel="manifest" href="/manifest.webmanifest" />', `<link rel="manifest" href="${hit[1]}" />`)
      .replace('<meta name="apple-mobile-web-app-title" content="Twist Store" />', `<meta name="apple-mobile-web-app-title" content="${hit[2]}" />`);
    res.set('Cache-Control', 'no-cache').type('html').send(html);
  });
}

app.use(errorHandler);

if (config.workerRole !== 'web') {
  import('./db/index.js').then(({ q: qDb }) => qDb.run("UPDATE users SET role='demo' WHERE email=? AND role='owner'", [config.demoEmail]));
  import('./lib/backup.js').then((m) => m.startBackupSchedule());
  import('./lib/departments.js').then(async (m) => { const n = m.backfillDepartments(); if (n) console.log(`[departments] filled ${n} product(s) without a department`); const t = await m.backfillProductTypes(); if (t) console.log(`[types] inferred type/audience for ${t} product(s)`); });
  import('./lib/visual.js').then((m) => m.startVisualIndexer());
}
export { app };

let activeHttpServer = null;
let shuttingDown = false;

export async function gracefulShutdown(signal = 'SIGTERM', { exitProcess = false } = {}) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('graceful_shutdown_start', { signal });
  stopAllJobs();
  if (activeHttpServer) {
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 5000);
      t.unref?.();
      activeHttpServer.close(() => {
        clearTimeout(t);
        resolve();
      });
    });
    activeHttpServer = null;
  }
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } catch (err) {
    logger.warn('wal_checkpoint_failed', { error: err.message });
  }
  shuttingDown = false;
  if (exitProcess) process.exit(0);
}

// Allow boot.js to hand us an already-listening server (so the health-check
// listener stays alive during the slow first-boot DB setup).
export function startServer(existingServer) {
  startLoopWatch();
  if (config.workerRole !== 'web') {
    startDailySummary();
    startJourneyAlerts(); // live alerts from visitor journeys (stuck at checkout, payment failures); JOURNEY_ALERTS=0 turns it off
    startGrowthJobs();
    startAutoRecovery(); // optional automatic cart reminders (off until the admin turns it on); JOURNEY_AUTO=0 turns it off for good
    startLateOrderAlerts(); // nudges stores (push) and the admin (WhatsApp) about orders nobody answered; LATE_ALERTS=0 turns it off
    startIndexNow(SITE_ORIGIN, newUrlsSince);
    scheduleManagedInterval('orphan_media_cleanup', () => purgeOrphanMedia({ maxAgeHours: 7 * 24 }) /* a half-filled «إضافة منتج» comes back for 3 days: its photos must still be there */, 6 * 3600_000, { ttlMs: 300_000 });
  }
  registerDefaultProviders(); // registration only — no provider call is made at startup
  if (existingServer) {
    // Reuse the existing bound socket — no new port needed.
    // the warm-up handler answers {status:'starting'} to every request — drop it, or it would keep answering first
    existingServer.removeAllListeners('request');
    existingServer.on('request', app);
    const waited = existingServer.releaseHeld?.(app); // visitors who arrived while the app was starting
    if (waited) console.log(`[boot] answered ${waited} request(s) that waited for startup`);
    activeHttpServer = existingServer;
    console.log(`Twist API ready on http://localhost:${config.port}`);
  } else {
    activeHttpServer = app.listen(config.port, () => console.log(`Twist API ready on http://localhost:${config.port}`));
  }

  prewarm(config.port, ['/marketplace?q=&category=all&sort=featured', '/departments', '/departments?all=1', '/homepage-ads', '/stylist/prompts', '/look-of-day', '/marketplace/free-shipping']);

  const onSignal = (sig) => {
    gracefulShutdown(sig, { exitProcess: true }).catch(() => process.exit(1));
  };
  process.once('SIGTERM', onSignal);
  process.once('SIGINT', onSignal);
  return activeHttpServer;
}

// When executed directly (not imported by boot.js) start normally.
if (process.argv[1] && (await import('node:url')).fileURLToPath(import.meta.url) === process.argv[1]) {
  startServer();
}
