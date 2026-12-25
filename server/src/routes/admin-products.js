import { changeColors, looksOf, mergeColors } from '../lib/product-colors.js';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { encodeDepartments, decodeDepartments } from '@souqna/shared';
import { q, tx, update, json } from '../db/index.js';
import { h, AppError, badRequest } from '../lib/errors.js';
import { ensureDeptCategories } from '../lib/departments.js';
import { AUDIENCES, AUDIENCE_KEYS } from '../lib/product-types.js';
import { loadKnowledge } from '../lib/moda/knowledge.js';
import { invalidateModaCatalogue } from '../lib/stylist.js';
import { triggerReindex } from '../lib/visual.js';
import { notifyPriceDrop, notifyBackInStock } from '../lib/buyers.js';
import { notifyStore } from '../lib/push.js';
import { serializeMedia, mediaMap, getMedia, deleteMedia, readMediaFile, processImage, purgeMediaFiles, CANVAS_VERSION } from '../lib/media.js';
import sharp from 'sharp';
import { stockStatus } from '../lib/serialize.js';
import { nowIso, clampInt } from '../lib/util.js';
import { ISSUE_TYPES, ISSUE_CODES, buildModerationContext, analyzeProduct } from '../lib/product-moderation.js';

const r = Router();

const normSearch = (s) => String(s || '')
  .toLowerCase()
  .replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .trim();

function loadAllProductsForAdmin() {
  return q.all(`
    SELECT p.*,
      s.slug AS store_slug, s.name_ar AS store_name, s.phone AS store_phone, s.whatsapp AS store_whatsapp, s.status AS store_status, s.departments AS store_departments,
      u.name AS owner_name,
      c.name_ar AS category_name_ar, c.name_en AS category_name_en,
      (SELECT COUNT(*) FROM product_media pm WHERE pm.product_id = p.id) AS photo_count,
      (SELECT pm.media_id FROM product_media pm WHERE pm.product_id = p.id ORDER BY pm.is_primary DESC, pm.position ASC LIMIT 1) AS primary_media_id,
      (SELECT m.quality FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.is_primary DESC, pm.position ASC LIMIT 1) AS primary_quality,
      (SELECT MIN(m.quality) FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND m.quality IS NOT NULL) AS min_quality,
      (SELECT COUNT(*) FROM variants v WHERE v.product_id = p.id) AS variant_count
    FROM products p
    JOIN stores s ON s.id = p.store_id
    LEFT JOIN users u ON u.id = s.owner_id
    LEFT JOIN categories c ON c.id = p.category_id
    ORDER BY p.created_at DESC, p.id DESC
  `);
}

function serializeAdminProductRow(p, ctx, mod, mediaLookup, look = looksOf([p]).get(p.id)) {
  const modaItem = p.moda_key ? ctx.K.items.get(p.moda_key) : null;
  return {
    id: p.id,
    slug: p.slug,
    name_ar: p.name_ar,
    name_en: p.name_en,
    description_ar: p.description_ar || '',
    price: p.price,
    compare_at_price: p.compare_at_price,
    sku: p.sku || '',
    barcode: p.barcode || '',
    status: p.status,
    featured: Boolean(p.featured),
    track_stock: Boolean(p.track_stock),
    stock: p.stock,
    stock_status: stockStatus(p),
    sold_count: p.sold_count || 0,
    views: p.views || 0,
    variant_count: p.variant_count || 0,
    sizes: json(p.sizes_json, []),
    colors: look.colors, // [{ hex, name_ar, name_en }]
    photos: look.photos, // the first ones, main photo first, each with the colour it shows
    department: p.department || '',
    department_label: p.department ? ctx.labelOf(p.department) : '',
    category_id: p.category_id || null,
    category_name: p.category_name_ar || p.category_name_en || '',
    audience: p.audience || '',
    moda_key: p.moda_key || '',
    moda_label: modaItem?.ar || '',
    created_at: p.created_at,
    updated_at: p.updated_at,
    photo_count: p.photo_count || 0,
    primary_quality: p.primary_quality,
    min_quality: p.min_quality,
    image: p.primary_media_id ? (mediaLookup.get(p.primary_media_id) || null) : null,
    store: {
      id: p.store_id,
      slug: p.store_slug,
      name_ar: p.store_name,
      owner_name: p.owner_name || '',
      phone: p.store_phone || '',
      whatsapp: p.store_whatsapp || p.store_phone || '',
      status: p.store_status,
    },
    moderation: {
      reviewStatus: mod.reviewStatus,
      reviewNote: p.admin_review_note || '',
      reviewedAt: p.admin_reviewed_at || null,
      manualFlags: json(p.admin_flags_json, []),
      needsReview: mod.needsReview,
      hasIssues: mod.hasIssues,
      hasMajorIssues: mod.hasMajorIssues,
      majorIssueCount: mod.majorIssueCount,
      issues: mod.issues,
      suggestedDepartment: mod.suggestedDepartment,
      suggestedModa: mod.suggestedModa,
      suggestedAudience: mod.suggestedAudience,
      smartFix: mod.smartFix,
    },
  };
}

/**
 * Helper used by /api/admin/notifications to show the badge count of products with major issues / needing attention.
 */
export function countProductsWithIssues() {
  try {
    const ctx = buildModerationContext();
    const rows = q.all(`
      SELECT p.id, p.name_ar, p.name_en, p.description_ar, p.description_en, p.department, p.category_id, p.audience, p.moda_key,
        p.sizes_json, p.admin_review_status, p.admin_flags_json, s.departments AS store_departments,
        (SELECT COUNT(*) FROM product_media pm WHERE pm.product_id = p.id) AS photo_count,
        (SELECT m.quality FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.is_primary DESC, pm.position ASC LIMIT 1) AS primary_quality,
        (SELECT MIN(m.quality) FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND m.quality IS NOT NULL) AS min_quality,
        (SELECT COUNT(*) FROM variants v WHERE v.product_id = p.id) AS variant_count
      FROM products p
      JOIN stores s ON s.id = p.store_id
      WHERE p.status <> 'archived' AND s.status = 'active'
    `);
    let count = 0;
    for (const r2 of rows) {
      const mod = analyzeProduct(r2, ctx);
      if (mod.reviewStatus !== 'approved' && (mod.hasMajorIssues || mod.reviewStatus === 'flagged')) count++;
    }
    return count;
  } catch {
    return 0;
  }
}

/**
 * GET /api/admin/products
 * Lists all products across all stores with rich filtering, search, store owner stats, and quality moderation flags.
 */
// once a department is set, the admin's old «no department» / «department doesn't fit» notes no longer apply
const withoutDeptFlags = (raw) => { const left = json(raw, []).filter((c) => c !== 'no_department' && c !== 'dept_mismatch'); return left.length ? JSON.stringify(left) : null; };

r.get('/products', h((req, res) => {
  const {
    tab = 'all',
    issue = '',
    store = '',
    department = '',
    status = 'all',
    days = '',
    q: searchTerm = '',
    sort = 'newest',
  } = req.query;

  const ctx = buildModerationContext();
  const allRows = loadAllProductsForAdmin();
  const allStores = q.all(`
    SELECT s.id, s.slug, s.name_ar, s.phone, s.whatsapp, s.status, u.name AS owner_name
    FROM stores s LEFT JOIN users u ON u.id = s.owner_id
    ORDER BY s.name_ar
  `);

  const storeStats = new Map(allStores.map((s) => [s.slug, {
    id: s.id,
    slug: s.slug,
    name_ar: s.name_ar,
    owner_name: s.owner_name || '',
    phone: s.phone || '',
    whatsapp: s.whatsapp || s.phone || '',
    status: s.status,
    total_products: 0,
    issue_products: 0,
    needs_review_count: 0,
  }]));

  const analyzed = allRows.map((row) => {
    const mod = analyzeProduct(row, ctx);
    const st = storeStats.get(row.store_slug);
    if (st && row.status !== 'archived') {
      st.total_products++;
      if (mod.hasMajorIssues || mod.reviewStatus === 'flagged') st.issue_products++;
      if (mod.needsReview) st.needs_review_count++;
    }
    return { row, mod };
  });

  // Apply store, department, status, days, and search filters first so tab & issue counts reflect the active filter context
  const term = normSearch(searchTerm);
  const daysNum = [1, 3, 7, 14, 30, 90].includes(Number(days)) ? Number(days) : 0;
  const sinceIso = daysNum ? new Date(Date.now() - daysNum * 864e5).toISOString().slice(0, 19).replace('T', ' ') : null;

  const baseFiltered = analyzed.filter(({ row }) => {
    if (status === 'all') {
      if (row.status === 'archived') return false;
    } else if (status === 'out_of_stock') {
      if (row.status === 'archived' || !row.track_stock || row.stock > 0) return false;
    } else if (['active', 'draft', 'archived'].includes(String(status))) {
      if (row.status !== status) return false;
    }
    if (store && row.store_slug !== store) return false;
    if (department) {
      if (department === '__none__') {
        if (row.department && ctx.deptsBySlug.get(row.department)?.active) return false;
      } else {
        const chain = row.department ? ctx.chainOf(row.department) : [];
        if (!chain.includes(String(department))) return false;
      }
    }
    if (sinceIso && String(row.created_at || '') < sinceIso) return false;
    if (term) {
      const idMatch = term.replace(/^#/, '') === String(row.id);
      const hay = normSearch(`${row.name_ar} ${row.name_en} ${row.sku || ''} ${row.barcode || ''} ${row.store_name} ${row.owner_name || ''} ${row.department || ''}`);
      if (!idMatch && !hay.includes(term)) return false;
    }
    return true;
  });

  // Compute tab counts and issue counts on baseFiltered
  const counts = {
    all: baseFiltered.length,
    needs_review: 0,
    issues: 0,
    unreviewed: 0,
    approved: 0,
    flagged: 0,
  };
  const issueCounts = Object.fromEntries(ISSUE_CODES.map((c) => [c, 0]));
  const inTab = ({ row, mod }) => !(
    (tab === 'needs_review' && !mod.needsReview)
    || (tab === 'issues' && !(mod.hasMajorIssues || mod.reviewStatus === 'flagged'))
    || (tab === 'unreviewed' && mod.reviewStatus !== 'pending')
    || (tab === 'approved' && mod.reviewStatus !== 'approved')
    || (tab === 'flagged' && !(mod.reviewStatus === 'flagged' || row.status === 'draft')));

  for (const { row, mod } of baseFiltered) {
    if (mod.needsReview) counts.needs_review++;
    if (mod.hasMajorIssues || mod.reviewStatus === 'flagged') counts.issues++;
    if (mod.reviewStatus === 'pending') counts.unreviewed++;
    if (mod.reviewStatus === 'approved') counts.approved++;
    if (mod.reviewStatus === 'flagged' || row.status === 'draft') counts.flagged++;
    if (inTab({ row, mod })) for (const ic of mod.issueCodes) { // the chips count what the open tab can show, so a chip never says 26 over an empty list
      if (issueCounts[ic] !== undefined) issueCounts[ic]++;
    }
  }

  // Filter by tab and specific issue
  const finalFiltered = baseFiltered.filter(({ row, mod }) => {
    if (tab === 'needs_review' && !mod.needsReview) return false;
    if (tab === 'issues' && !(mod.hasMajorIssues || mod.reviewStatus === 'flagged')) return false;
    if (tab === 'unreviewed' && mod.reviewStatus !== 'pending') return false;
    if (tab === 'approved' && mod.reviewStatus !== 'approved') return false;
    if (tab === 'flagged' && !(mod.reviewStatus === 'flagged' || row.status === 'draft')) return false;
    if (issue && ISSUE_CODES.includes(String(issue)) && !mod.issueCodes.includes(String(issue))) return false;
    return true;
  });

  // Sort
  finalFiltered.sort((a, b) => {
    if (sort === 'oldest') return String(a.row.created_at).localeCompare(String(b.row.created_at)) || (a.row.id - b.row.id);
    if (sort === 'issues_desc') {
      const diff = (b.mod.majorIssueCount * 10 + b.mod.issues.length) - (a.mod.majorIssueCount * 10 + a.mod.issues.length);
      if (diff !== 0) return diff;
    }
    if (sort === 'quality_asc') {
      const qa = a.row.photo_count === 0 ? -1 : (a.row.primary_quality ?? 100);
      const qb = b.row.photo_count === 0 ? -1 : (b.row.primary_quality ?? 100);
      if (qa !== qb) return qa - qb;
    }
    if (sort === 'price_asc') return (a.row.price - b.row.price) || (b.row.id - a.row.id);
    if (sort === 'price_desc') return (b.row.price - a.row.price) || (b.row.id - a.row.id);
    return String(b.row.created_at).localeCompare(String(a.row.created_at)) || (b.row.id - a.row.id);
  });

  // «select every result»: the ids of everything the current filter matches (not just this page), so a bulk action can run on all of it
  if (req.query.ids_only) return res.json({ total: finalFiltered.length, ids: finalFiltered.slice(0, 5000).map((x) => x.row.id) });

  const limit = clampInt(req.query.limit, 1, 100, 30);
  const page = clampInt(req.query.page, 1, 1000, 1);
  const total = finalFiltered.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const slice = finalFiltered.slice((page - 1) * limit, page * limit);

  const mediaLookup = mediaMap(slice.map((x) => x.row.primary_media_id).filter(Boolean));
  const looks = looksOf(slice.map((x) => x.row));
  const items = slice.map(({ row, mod }) => serializeAdminProductRow(row, ctx, mod, mediaLookup, looks.get(row.id)));

  const modaTypes = [...ctx.K.items.entries()]
    .filter(([, item]) => !item.virtual)
    .map(([key, item]) => ({ key, label: item.ar, family: item.family }));

  res.json({
    items,
    total,
    page,
    pages,
    counts,
    issueCounts,
    issueTypes: ISSUE_TYPES,
    stores: [...storeStats.values()],
    audiences: AUDIENCES,
    modaTypes,
  });
}));

/**
 * GET /api/admin/products/:id
 * Detailed product view for the Admin Edit & Moderation drawer.
 */
r.get('/products/:id', h((req, res) => {
  const pid = Number(req.params.id);
  const row = q.get(`
    SELECT p.*,
      s.slug AS store_slug, s.name_ar AS store_name, s.phone AS store_phone, s.whatsapp AS store_whatsapp, s.status AS store_status, s.departments AS store_departments,
      u.name AS owner_name,
      c.name_ar AS category_name_ar, c.name_en AS category_name_en,
      (SELECT COUNT(*) FROM product_media pm WHERE pm.product_id = p.id) AS photo_count,
      (SELECT pm.media_id FROM product_media pm WHERE pm.product_id = p.id ORDER BY pm.is_primary DESC, pm.position ASC LIMIT 1) AS primary_media_id,
      (SELECT m.quality FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.is_primary DESC, pm.position ASC LIMIT 1) AS primary_quality,
      (SELECT MIN(m.quality) FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND m.quality IS NOT NULL) AS min_quality,
      (SELECT COUNT(*) FROM variants v WHERE v.product_id = p.id) AS variant_count
    FROM products p
    JOIN stores s ON s.id = p.store_id
    LEFT JOIN users u ON u.id = s.owner_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.id = ?
  `, [pid]);
  if (!row) throw new AppError(404, 'not_found', 'المنتج غير موجود.');

  const ctx = buildModerationContext();
  const mod = analyzeProduct(row, ctx);

  const mediaRows = q.all(`
    SELECT m.*, pm.is_primary, pm.position, pm.color_hex
    FROM product_media pm
    JOIN media m ON m.id = pm.media_id
    WHERE pm.product_id = ?
    ORDER BY pm.is_primary DESC, pm.position ASC
  `, [pid]);

  const variants = q.all('SELECT id, color, size, sku, barcode, stock FROM variants WHERE product_id = ? ORDER BY id', [pid]);
  const storeCategories = q.all('SELECT id, slug, name_ar, name_en, parent_id, system FROM categories WHERE store_id = ? ORDER BY sort, id', [row.store_id]);
  const mediaLookup = mediaMap(row.primary_media_id ? [row.primary_media_id] : []);

  res.json({
    product: {
      ...serializeAdminProductRow(row, ctx, mod, mediaLookup),
      description_en: row.description_en || '',
      cost: row.cost,
      material_ar: row.material_ar || '',
      care_ar: row.care_ar || '',
      seo_title: row.seo_title || '',
      seo_description: row.seo_description || '',
      media: mediaRows.map((m) => ({
        ...serializeMedia(m),
        quality: m.quality,
        is_primary: Boolean(m.is_primary),
        position: m.position,
        color_hex: m.color_hex || null,
        colorHex: m.color_hex || null,
      })),
      variants,
      store_categories: storeCategories,
      store_departments: decodeDepartments(row.store_departments),
    },
  });
}));

/**
 * PUT /api/admin/products/:id/media-colors   { colors: { "<mediaId>": "#RRGGBB" | null, ... } }
 * Tells the storefront which colour each photo shows (null = a general photo: flat-lay, detail, size chart ...).
 * The hex must be one of the product's own colours. Photos that are not in the map keep what they had.
 */
r.put('/products/:id/media-colors', h(async (req, res) => {
  const pid = Number(req.params.id);
  const p = q.get('SELECT id, colors_json FROM products WHERE id = ?', [pid]);
  if (!p) throw new AppError(404, 'not_found', 'المنتج غير موجود.');
  const body = z.object({ colors: z.record(z.string().regex(/^\d+$/), z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable()) }).parse(req.body || {});
  const own = new Set(looksOf([p]).get(pid).colors.map((c) => String(c.hex).toUpperCase()));
  const mine = new Set(q.all('SELECT media_id FROM product_media WHERE product_id = ?', [pid]).map((m) => m.media_id));
  let changed = 0;
  for (const [mid, hex] of Object.entries(body.colors)) {
    if (!mine.has(Number(mid))) throw new AppError(422, 'validation_failed', `الصورة ${mid} مش تابعة للمنتج ده.`);
    if (hex && !own.has(hex.toUpperCase())) throw new AppError(422, 'validation_failed', `اللون ${hex} مش من ألوان المنتج.`);
    q.run('UPDATE product_media SET color_hex = ? WHERE product_id = ? AND media_id = ?', [hex ? hex.toUpperCase() : null, pid, Number(mid)]);
    changed++;
  }
  res.json({ ok: true, changed });
}));

const adminPatchSchema = z.object({
  name_ar: z.string().trim().min(2).max(120).optional(),
  name_en: z.string().trim().max(120).optional(),
  description_ar: z.string().trim().max(4000).optional(),
  description_en: z.string().trim().max(4000).optional(),
  price: z.coerce.number().int().min(1).max(1_000_000).optional(),
  compare_at_price: z.union([z.coerce.number().int().min(0).max(1_000_000), z.null()]).optional(),
  stock: z.coerce.number().int().min(0).max(100000).optional(),
  track_stock: z.boolean().optional(),
  status: z.enum(['active', 'draft', 'archived']).optional(),
  featured: z.boolean().optional(),
  department: z.string().trim().max(80).nullable().optional(),
  category_id: z.union([z.coerce.number().int().positive(), z.null()]).optional(),
  audience: z.string().trim().max(20).nullable().optional(),
  moda_key: z.string().trim().max(80).nullable().optional(),
  sizes: z.array(z.string().trim().min(1).max(30)).max(30).optional(),
  variants_stock: z.array(z.object({ id: z.coerce.number().int().positive(), stock: z.coerce.number().int().min(0).max(100000) })).max(200).optional(),
  // تحكم كامل في المقاسات/الألوان: حذف وتعديل وإضافة (الأدمن بس)
  variants_edit: z.object({
    remove: z.array(z.coerce.number().int().positive()).max(200).optional(),
    rename: z.array(z.object({ id: z.coerce.number().int().positive(), size: z.string().trim().max(30).optional(), color: z.string().trim().max(20).nullable().optional() })).max(200).optional(),
    add: z.array(z.object({ size: z.string().trim().max(30).optional(), color: z.string().trim().max(20).nullable().optional(), stock: z.coerce.number().int().min(0).max(100000).default(0) }).refine((v) => v.size || v.color, { message: 'size_or_color_required' })).max(100).optional(),
  }).optional(),
  // the whole colour list (lib/product-colors.js) and which colour each photo shows (null = a general photo)
  colors: z.array(z.object({ hex: z.string().trim().regex(/^(#[0-9a-fA-F]{6}|[^#<>"'`;(){}]{1,30})$/), name_ar: z.string().trim().min(1).max(40), name_en: z.string().trim().max(40).optional(), was: z.string().trim().max(40).optional() })).max(12).optional(),
  media_colors: z.record(z.string().regex(/^\d+$/), z.string().trim().regex(/^(#[0-9a-fA-F]{6}|[^#<>"'`;(){}]{1,30})$/).nullable()).optional(),
  remove_media_ids: z.array(z.coerce.number().int().positive()).max(30).optional(),
  primary_media_id: z.coerce.number().int().positive().nullable().optional(),
  review_status: z.enum(['approved', 'flagged', 'pending']).optional(),
  review_note: z.string().trim().max(500).nullable().optional(),
  admin_flags: z.array(z.enum(ISSUE_CODES)).max(10).optional(),
});

function assignStoreDepartmentAndCategory(storeId, deptSlug, currentCategoryId) {
  if (!deptSlug) return { department: null, category_id: currentCategoryId };
  const dep = q.get('SELECT slug, active FROM departments WHERE slug = ?', [deptSlug]);
  if (!dep || !dep.active) throw badRequest('invalid_department', 'اختار قسم مفعّل على المنصة.');
  const currentStoreDepts = decodeDepartments(q.val('SELECT departments FROM stores WHERE id = ?', [storeId]));
  if (!currentStoreDepts.includes(deptSlug)) {
    const nextDepts = [...currentStoreDepts, deptSlug];
    q.run('UPDATE stores SET departments = ? WHERE id = ?', [encodeDepartments(nextDepts), storeId]);
  }
  ensureDeptCategories(storeId, [deptSlug]);
  const catSlug = deptSlug.replace(/_/g, '-');
  const matchingCat = q.get('SELECT id FROM categories WHERE store_id = ? AND slug = ?', [storeId, catSlug]);
  return {
    department: deptSlug,
    category_id: matchingCat ? matchingCat.id : currentCategoryId,
  };
}

/**
 * PATCH /api/admin/products/:id
 * Edit product details, photos, taxonomy, and moderation state directly from Twist Admin.
 */
r.patch('/products/:id', h(async (req, res) => {
  const pid = Number(req.params.id);
  const p = q.get('SELECT * FROM products WHERE id = ?', [pid]);
  if (!p) throw new AppError(404, 'not_found', 'المنتج غير موجود.');

  const body = adminPatchSchema.parse(req.body || {});
  const nextPrice = body.price ?? p.price;
  const nextCompare = body.compare_at_price === undefined ? p.compare_at_price : (body.compare_at_price || null);
  if (nextCompare && nextCompare <= nextPrice) {
    throw new AppError(422, 'validation_failed', 'السعر قبل الخصم لازم يكون أكبر من السعر الحالي.', { compare_at_price: 'compare_gt_price' });
  }

  if (body.moda_key) {
    const item = loadKnowledge().items.get(body.moda_key);
    if (!item || item.virtual) throw badRequest('invalid_moda_type', 'نوع القطعة غير صالح في قاموس تويلا.');
  }

  const now = nowIso();
  const unattachedMediaToDelete = [];

  tx(() => {
    const patch = { updated_at: now };
    if (body.name_ar !== undefined) {
      patch.name_ar = body.name_ar;
      if (!p.name_en || p.name_en === p.name_ar) patch.name_en = body.name_en || body.name_ar;
    }
    if (body.name_en !== undefined) patch.name_en = body.name_en || body.name_ar || p.name_ar;
    if (body.description_ar !== undefined) patch.description_ar = body.description_ar;
    if (body.description_en !== undefined) patch.description_en = body.description_en;
    if (body.price !== undefined) patch.price = body.price;
    if (body.compare_at_price !== undefined) patch.compare_at_price = body.compare_at_price || null;
    if (body.track_stock !== undefined) patch.track_stock = body.track_stock ? 1 : 0;
    if (body.status !== undefined) patch.status = body.status;
    if (body.featured !== undefined) patch.featured = body.featured ? 1 : 0;
    if (body.audience !== undefined) patch.audience = body.audience && AUDIENCE_KEYS.has(body.audience) ? body.audience : null;
    if (body.moda_key !== undefined) patch.moda_key = body.moda_key || null;
    if (body.sizes !== undefined) patch.sizes_json = JSON.stringify(body.sizes);

    // the section it already has is not checked again: an old, switched-off section must not block saving the photos, colours or price
    if (body.department !== undefined && (body.department || null) !== (p.department || null)) {
      if (body.department) {
        const assigned = assignStoreDepartmentAndCategory(p.store_id, body.department, p.category_id);
        patch.department = assigned.department;
        if (body.admin_flags === undefined) patch.admin_flags_json = withoutDeptFlags(p.admin_flags_json);
        if (body.category_id === undefined && assigned.category_id) patch.category_id = assigned.category_id;
      } else {
        patch.department = null;
      }
    }
    if (body.category_id !== undefined) {
      if (body.category_id && !q.val('SELECT id FROM categories WHERE id = ? AND store_id = ?', [body.category_id, p.store_id])) {
        throw badRequest('invalid_category', 'القسم الداخلي غير موجود في هذا المحل.');
      }
      patch.category_id = body.category_id || null;
    }

    // تعديل المقاسات/الألوان (حذف / تغيير / إضافة) قبل تحديث المخزون
    let variantsEdited = false;
    const colorsBefore = looksOf([p]).get(pid).colors;
    let colors = colorsBefore;
    let stockLeft;
    if (body.colors) {
      const r = changeColors(pid, colorsBefore, body.colors);
      colors = r.colors; stockLeft = r.stock; variantsEdited = true;
    }
    if (body.variants_edit) {
      const ve = body.variants_edit;
      for (const id of ve.remove || []) q.run('DELETE FROM variants WHERE id = ? AND product_id = ?', [id, pid]);
      for (const r of ve.rename || []) {
        const cur = q.get('SELECT id, size, color FROM variants WHERE id = ? AND product_id = ?', [r.id, pid]); if (!cur) continue;
        q.run('UPDATE variants SET size = ?, color = ? WHERE id = ?', [r.size !== undefined ? r.size : cur.size, r.color !== undefined ? r.color : cur.color, r.id]);
      }
      for (const a of ve.add || []) {
        const dup = q.get('SELECT id FROM variants WHERE product_id = ? AND COALESCE(size, \'\') = ? AND COALESCE(color, \'\') = ?', [pid, a.size || '', a.color || '']);
        if (dup) q.run('UPDATE variants SET stock = ? WHERE id = ?', [a.stock, dup.id]);
        else q.run('INSERT INTO variants (product_id, color, size, stock) VALUES (?,?,?,?)', [pid, a.color || null, a.size || null, a.stock]);
      }
      variantsEdited = true;
      const sizes = [...new Set(q.all('SELECT size FROM variants WHERE product_id = ? ORDER BY id', [pid]).map((x) => x.size).filter(Boolean))];
      patch.sizes_json = JSON.stringify(sizes); // قايمة مقاسات المنتج بتتبع الفعلي دايمًا
      if (!q.val('SELECT COUNT(*) FROM variants WHERE product_id = ?', [pid])) patch.stock = body.stock !== undefined ? body.stock : 0;
    }
    if (stockLeft !== undefined && body.stock === undefined) patch.stock = stockLeft;
    // a colour written on a size/stock row is one of the product's colours
    colors = mergeColors(colors, q.all("SELECT DISTINCT color FROM variants WHERE product_id = ? AND color IS NOT NULL AND color <> ''", [pid]).map((x) => x.color));
    if (body.colors || body.variants_edit) patch.colors_json = JSON.stringify(colors);
    if (body.media_colors) {
      const own = new Set(colors.map((c) => String(c.hex).toUpperCase()));
      for (const [mid, hex] of Object.entries(body.media_colors)) q.run('UPDATE product_media SET color_hex = ? WHERE product_id = ? AND media_id = ?', [hex && own.has(hex.toUpperCase()) ? hex.toUpperCase() : null, pid, Number(mid)]);
    }
    // Handle variant stocks or single stock
    const hasVariants = q.val('SELECT COUNT(*) FROM variants WHERE product_id = ?', [pid]) > 0;
    if ((body.variants_stock?.length || variantsEdited) && hasVariants) {
      for (const vs of body.variants_stock || []) {
        q.run('UPDATE variants SET stock = ? WHERE id = ? AND product_id = ?', [vs.stock, vs.id, pid]);
      }
      patch.stock = q.val('SELECT COALESCE(SUM(stock), 0) FROM variants WHERE product_id = ?', [pid]) || 0;
    } else if (body.stock !== undefined && !hasVariants) {
      patch.stock = body.stock;
    }

    // Handle removing bad/irrelevant photos
    if (body.remove_media_ids?.length) {
      for (const mid of body.remove_media_ids) {
        q.run('DELETE FROM product_media WHERE product_id = ? AND media_id = ?', [pid, mid]);
        const stillUsed = q.val('SELECT COUNT(*) FROM product_media WHERE media_id = ?', [mid]);
        if (!stillUsed) {
          const m = getMedia(mid);
          if (m) unattachedMediaToDelete.push(m);
        }
      }
    }

    // Ensure a primary photo is set if photos remain
    const remainingMedia = q.all('SELECT media_id, is_primary FROM product_media WHERE product_id = ? ORDER BY is_primary DESC, position ASC', [pid]);
    if (remainingMedia.length) {
      const targetPrimary = (body.primary_media_id && remainingMedia.some((m) => m.media_id === body.primary_media_id))
        ? body.primary_media_id
        : (remainingMedia.find((m) => m.is_primary)?.media_id || remainingMedia[0].media_id);
      q.run('UPDATE product_media SET is_primary = CASE WHEN media_id = ? THEN 1 ELSE 0 END WHERE product_id = ?', [targetPrimary, pid]);
    }

    // Moderation fields
    if (body.review_status !== undefined) {
      patch.admin_review_status = body.review_status === 'pending' ? null : body.review_status;
      patch.admin_reviewed_at = body.review_status === 'pending' ? null : now;
      if (body.review_status === 'approved') {
        if (body.admin_flags === undefined) patch.admin_flags_json = null;
        if (body.review_note === undefined) patch.admin_review_note = null;
      }
    }
    if (body.review_note !== undefined) {
      patch.admin_review_note = body.review_note || null;
    }
    if (body.admin_flags !== undefined) {
      patch.admin_flags_json = body.admin_flags.length ? JSON.stringify([...new Set(body.admin_flags)]) : null;
    }

    update('products', pid, patch);
  });

  for (const m of unattachedMediaToDelete) {
    try { await deleteMedia(m); } catch { /* ignore */ }
  }

  if (body.price !== undefined && body.price < p.price) notifyPriceDrop(pid, p.price, body.price);
  const updatedRow = q.get('SELECT * FROM products WHERE id = ?', [pid]);
  if (p.track_stock && p.stock <= 0 && updatedRow.stock > 0) notifyBackInStock(pid);
  if ((body.review_note && body.review_note !== p.admin_review_note) || (body.review_status === 'flagged' && p.admin_review_status !== 'flagged')) {
    notifyStore(p.store_id, {
      title: `ملاحظة من إدارة Twist على «${updatedRow.name_ar}» 💬`,
      body: updatedRow.admin_review_note || 'يرجى مراجعة وتعديل بيانات أو صور هذا المنتج من لوحة التحكم.',
      url: `/dashboard/products/${pid}`,
      tag: `mod-${pid}`,
    });
  }
  invalidateModaCatalogue();
  triggerReindex();

  const ctx = buildModerationContext();
  const fullRow = loadSingleAdminProductRow(pid);
  const mod = analyzeProduct(fullRow, ctx);
  const mediaLookup = mediaMap(fullRow.primary_media_id ? [fullRow.primary_media_id] : []);

  res.json({ product: serializeAdminProductRow(fullRow, ctx, mod, mediaLookup) });
}));

function loadSingleAdminProductRow(pid) {
  return q.get(`
    SELECT p.*,
      s.slug AS store_slug, s.name_ar AS store_name, s.phone AS store_phone, s.whatsapp AS store_whatsapp, s.status AS store_status, s.departments AS store_departments,
      u.name AS owner_name,
      c.name_ar AS category_name_ar, c.name_en AS category_name_en,
      (SELECT COUNT(*) FROM product_media pm WHERE pm.product_id = p.id) AS photo_count,
      (SELECT pm.media_id FROM product_media pm WHERE pm.product_id = p.id ORDER BY pm.is_primary DESC, pm.position ASC LIMIT 1) AS primary_media_id,
      (SELECT m.quality FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.is_primary DESC, pm.position ASC LIMIT 1) AS primary_quality,
      (SELECT MIN(m.quality) FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND m.quality IS NOT NULL) AS min_quality,
      (SELECT COUNT(*) FROM variants v WHERE v.product_id = p.id) AS variant_count
    FROM products p
    JOIN stores s ON s.id = p.store_id
    LEFT JOIN users u ON u.id = s.owner_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.id = ?
  `, [pid]);
}

/**
 * Applies deterministic Smart Fix proposals to a product row inside a transaction.
 */
function applySmartFixToProduct(pid, ctx, { selectedKeys = null, customFields = null, approve = true } = {}) {
  const row = loadSingleAdminProductRow(pid);
  if (!row) return false;
  const mod = analyzeProduct(row, ctx);
  const proposed = { ...(mod.smartFix?.fields || {}), ...(customFields || {}) };
  const allow = selectedKeys ? new Set(selectedKeys) : null;
  const shouldApply = (k) => proposed[k] !== undefined && (!allow || allow.has(k));

  const now = nowIso();
  const patch = { updated_at: now };
  let changed = false;

  if (shouldApply('name_ar') && proposed.name_ar && proposed.name_ar !== row.name_ar) {
    patch.name_ar = proposed.name_ar;
    if (!row.name_en || row.name_en === row.name_ar) patch.name_en = proposed.name_en || proposed.name_ar;
    changed = true;
  }
  if (shouldApply('name_en') && proposed.name_en && proposed.name_en !== row.name_en) {
    patch.name_en = proposed.name_en;
    changed = true;
  }
  if (shouldApply('description_ar') && proposed.description_ar && proposed.description_ar !== row.description_ar) {
    patch.description_ar = proposed.description_ar;
    changed = true;
  }
  if (shouldApply('department') && proposed.department && proposed.department !== row.department) {
    const assigned = assignStoreDepartmentAndCategory(row.store_id, proposed.department, row.category_id);
    patch.department = assigned.department;
    patch.admin_flags_json = withoutDeptFlags(row.admin_flags_json);
    if (assigned.category_id) patch.category_id = assigned.category_id;
    changed = true;
  }
  if (shouldApply('moda_key') && proposed.moda_key && proposed.moda_key !== row.moda_key) {
    const item = ctx.K.items.get(proposed.moda_key);
    if (item && !item.virtual) {
      patch.moda_key = proposed.moda_key;
      changed = true;
    }
  }
  if (shouldApply('audience') && proposed.audience && AUDIENCE_KEYS.has(proposed.audience) && proposed.audience !== row.audience) {
    patch.audience = proposed.audience;
    changed = true;
  }
  if (shouldApply('sizes') && allow && allow.has('sizes') /* only when the admin explicitly picked them */ && Array.isArray(proposed.sizes) && proposed.sizes.length > 0 && Number(row.variant_count || 0) === 0) {
    patch.sizes_json = JSON.stringify(proposed.sizes);
    changed = true;
  }

  // Promote the highest-quality photo to primary if current primary photo is weak
  const mediaList = q.all(`
    SELECT pm.media_id, pm.is_primary, m.quality
    FROM product_media pm JOIN media m ON m.id = pm.media_id
    WHERE pm.product_id = ?
    ORDER BY pm.is_primary DESC, pm.position ASC
  `, [pid]);
  if (mediaList.length > 1) {
    const curPrim = mediaList[0];
    const bestPhoto = [...mediaList].sort((a, b) => (b.quality || 0) - (a.quality || 0))[0];
    if (bestPhoto && bestPhoto.media_id !== curPrim.media_id && (curPrim.quality || 0) < 60 && (bestPhoto.quality || 0) > (curPrim.quality || 0) + 10) {
      q.run('UPDATE product_media SET is_primary = CASE WHEN media_id = ? THEN 1 ELSE 0 END WHERE product_id = ?', [bestPhoto.media_id, pid]);
      changed = true;
    }
  }

  if (approve) {
    patch.admin_review_status = 'approved';
    patch.admin_reviewed_at = now;
    patch.admin_flags_json = null;
    patch.admin_review_note = null;
    changed = true;
  }

  if (changed) {
    update('products', pid, patch);
  }
  return changed;
}

/**
 * Enhances low-quality photos of a product using sharp (exposure, contrast, clarity) and updates quality score.
 */
async function enhanceProductPhotos(pid) {
  const rows = q.all(`
    SELECT m.* FROM product_media pm
    JOIN media m ON m.id = pm.media_id
    WHERE pm.product_id = ?
    ORDER BY pm.is_primary DESC, pm.position ASC
  `, [pid]);
  let enhancedCount = 0;
  for (const m of rows) {
    if (m.quality != null && m.quality >= 75) continue;
    let srcBuf = null;
    try {
      srcBuf = await readMediaFile(m, 'source.jpg');
    } catch {
      try { srcBuf = await readMediaFile(m, 'original.jpg'); } catch { srcBuf = null; }
    }
    if (srcBuf) {
      try {
        const boosted = await sharp(srcBuf)
          .rotate()
          .modulate({ brightness: 1.06, saturation: 1.05 })
          .sharpen({ sigma: 0.85, m1: 0.4, m2: 1.2 })
          .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
          .toBuffer();
        const fresh = await processImage(boosted, { storeId: m.store_id, kind: 'product', noCut: true });
        const newQuality = fresh.quality ?? m.quality; // the measured score of the new file, never an invented one
        tx(() => {
          q.run(
            'UPDATE media SET key=?, width=?, height=?, sizes=?, original_ext=?, bytes=?, color=?, lqip=?, remote=?, quality=?, canvas_v=? WHERE id=?',
            [fresh.key, fresh.width, fresh.height, fresh.sizes, fresh.original_ext, fresh.bytes, fresh.color, fresh.lqip, fresh.remote, newQuality, CANVAS_VERSION, m.id],
          );
          q.run('DELETE FROM media WHERE id=?', [fresh.id]);
        });
        // the previous files are deliberately NOT purged: if the enhanced photo looks worse, the original is still in storage
        console.log(`[enhance-photos] media ${m.id}: previous key ${m.key} kept in storage`);
        enhancedCount++;
        continue;
      } catch {
        // Fallback if file processing fails in restricted/synthetic environments
      }
    }
    // no file or processing failed: the photo is left exactly as it was (its quality score is never raised without a real change)
  }
  return enhancedCount;
}

/**
 * POST /api/admin/products/:id/smart-fix
 * Applies deterministic Smart Fix (department, description, name cleanup, sizes, moda_key, audience, photo enhancement) to a single product.
 */
r.post('/products/:id/smart-fix', h(async (req, res) => {
  const pid = Number(req.params.id);
  const exists = q.get('SELECT id FROM products WHERE id = ?', [pid]);
  if (!exists) throw new AppError(404, 'not_found', 'المنتج غير موجود.');

  const body = z.object({
    selected_keys: z.array(z.string()).optional(),
    custom_fields: z.object({
      name_ar: z.string().trim().min(2).max(120).optional(),
      name_en: z.string().trim().max(120).optional(),
      description_ar: z.string().trim().max(4000).optional(),
      department: z.string().trim().max(80).optional(),
      moda_key: z.string().trim().max(80).optional(),
      audience: z.string().trim().max(20).optional(),
      sizes: z.array(z.string().trim().min(1).max(30)).max(30).optional(),
    }).optional(),
    enhance_photos: z.boolean().optional(),
    approve: z.boolean().optional(),
  }).parse(req.body || {});

  if (body.enhance_photos) {
    await enhanceProductPhotos(pid);
  }

  const ctx = buildModerationContext();
  tx(() => {
    applySmartFixToProduct(pid, ctx, {
      selectedKeys: body.selected_keys || null,
      customFields: body.custom_fields || null,
      approve: body.approve !== false,
    });
  });

  invalidateModaCatalogue();
  triggerReindex();

  const fullRow = loadSingleAdminProductRow(pid);
  const mod = analyzeProduct(fullRow, ctx);
  const mediaLookup = mediaMap(fullRow.primary_media_id ? [fullRow.primary_media_id] : []);
  res.json({ product: serializeAdminProductRow(fullRow, ctx, mod, mediaLookup) });
}));

/**
 * POST /api/admin/products/:id/enhance-photos
 * Enhances low-quality photos of a product and returns the updated product.
 */
r.post('/products/:id/enhance-photos', h(async (req, res) => {
  const pid = Number(req.params.id);
  const exists = q.get('SELECT id FROM products WHERE id = ?', [pid]);
  if (!exists) throw new AppError(404, 'not_found', 'المنتج غير موجود.');

  const enhanced = await enhanceProductPhotos(pid);
  const ctx = buildModerationContext();
  const fullRow = loadSingleAdminProductRow(pid);
  const mod = analyzeProduct(fullRow, ctx);
  const mediaLookup = mediaMap(fullRow.primary_media_id ? [fullRow.primary_media_id] : []);
  res.json({ enhanced, product: serializeAdminProductRow(fullRow, ctx, mod, mediaLookup) });
}));

const photoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 6 } });

/**
 * POST /api/admin/products/:id/photos  (multipart: files[], optional replace=<mediaId>, style=asis|white|cream|original)
 * Adds photos to a product, or swaps one photo for a new one (same place, same primary flag), straight from the admin drawer.
 * Default style is "asis": the admin already prepared the picture, so it is kept as uploaded.
 */
r.post('/products/:id/photos', photoUpload.array('files', 6), h(async (req, res) => {
  const pid = Number(req.params.id);
  const p = q.get('SELECT id, store_id FROM products WHERE id = ?', [pid]);
  if (!p) throw new AppError(404, 'not_found', 'المنتج غير موجود.');
  const files = req.files || [];
  if (!files.length) throw badRequest('no_file', 'اختار صورة واحدة على الأقل.');
  const style = ['asis', 'white', 'cream', 'original'].includes(req.body?.style) ? req.body.style : 'asis';
  const replaceId = Number(req.body?.replace) || 0;
  const oldRow = replaceId ? q.get('SELECT * FROM product_media WHERE product_id = ? AND media_id = ?', [pid, replaceId]) : null;
  if (replaceId && !oldRow) throw new AppError(404, 'not_found', 'الصورة اللي عاوز تبدّلها مش موجودة على المنتج.');

  const made = [];
  for (const f of files) made.push(await processImage(f.buffer, { storeId: p.store_id, kind: 'product', style, ownerSees: true }));

  const orphan = [];
  tx(() => {
    let list = made.slice();
    if (oldRow) {
      const first = list.shift();
      q.run('UPDATE product_media SET media_id = ? WHERE product_id = ? AND media_id = ?', [first.id, pid, replaceId]);
      q.run('UPDATE media SET attached = 1 WHERE id = ?', [first.id]);
      if (!q.val('SELECT COUNT(*) FROM product_media WHERE media_id = ?', [replaceId])) { const m = getMedia(replaceId); if (m) orphan.push(m); }
    }
    let pos = (q.val('SELECT COALESCE(MAX(position), -1) FROM product_media WHERE product_id = ?', [pid]) ?? -1) + 1;
    const hadAny = q.val('SELECT COUNT(*) FROM product_media WHERE product_id = ?', [pid]) > 0;
    list.forEach((m, i) => {
      q.run('INSERT INTO product_media(product_id, media_id, position, is_primary) VALUES (?,?,?,?)', [pid, m.id, pos++, !hadAny && i === 0 ? 1 : 0]);
      q.run('UPDATE media SET attached = 1 WHERE id = ?', [m.id]);
    });
    q.run('UPDATE products SET updated_at = ? WHERE id = ?', [nowIso(), pid]);
  });
  for (const m of orphan) { try { await deleteMedia(m); } catch { /* the old file stays in storage: harmless */ } }
  invalidateModaCatalogue();
  triggerReindex();

  const ctx = buildModerationContext();
  const fullRow = loadSingleAdminProductRow(pid);
  const mod = analyzeProduct(fullRow, ctx);
  const mediaLookup = mediaMap(fullRow.primary_media_id ? [fullRow.primary_media_id] : []);
  res.status(201).json({ added: made.length, product: serializeAdminProductRow(fullRow, ctx, mod, mediaLookup) });
}));

/**
 * POST /api/admin/products/bulk
 * Bulk moderation / department assignment / status updates / smart-fix across selected products.
 */
r.post('/products/bulk', h(async (req, res) => {
  const body = z.object({
    ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
    action: z.enum(['approve', 'flag', 'set_status', 'set_department', 'apply_suggested_department', 'smart_fix', 'draft_no_photo']),
    status: z.enum(['active', 'draft', 'archived']).optional(),
    department: z.string().trim().max(80).optional(),
    flag: z.enum(ISSUE_CODES).optional(),
    note: z.string().trim().max(500).optional(),
    approve: z.boolean().optional(),
  }).parse(req.body || {});

  if (body.action === 'smart_fix' && body.ids.length > 20) throw new AppError(422, 'too_many', 'الإصلاح الذكي بيشتغل على ٢٠ منتج كحد أقصى في المرة، عشان تقدر تراجع النتيجة.');
  const ctx = buildModerationContext();
  const now = nowIso();
  let updated = 0;

  tx(() => {
    for (const id of body.ids) {
      const p = q.get('SELECT p.*, s.departments AS store_departments FROM products p JOIN stores s ON s.id = p.store_id WHERE p.id = ?', [id]);
      if (!p) continue;
      if (body.action === 'approve') {
        update('products', id, { admin_review_status: 'approved', admin_reviewed_at: now, admin_flags_json: null, admin_review_note: null, updated_at: now });
        updated++;
      } else if (body.action === 'flag') {
        const curFlags = new Set(json(p.admin_flags_json, []));
        if (body.flag) curFlags.add(body.flag);
        update('products', id, {
          admin_review_status: 'flagged',
          admin_reviewed_at: now,
          admin_flags_json: curFlags.size ? JSON.stringify([...curFlags]) : p.admin_flags_json,
          ...(body.note ? { admin_review_note: body.note } : {}),
          ...(body.status ? { status: body.status } : {}),
          updated_at: now,
        });
        updated++;
      } else if (body.action === 'set_status' && body.status) {
        update('products', id, { status: body.status, updated_at: now });
        updated++;
      } else if (body.action === 'set_department' && body.department) {
        const assigned = assignStoreDepartmentAndCategory(p.store_id, body.department, p.category_id);
        update('products', id, { department: assigned.department, category_id: assigned.category_id, admin_flags_json: withoutDeptFlags(p.admin_flags_json), updated_at: now });
        updated++;
      } else if (body.action === 'apply_suggested_department') {
        const mod = analyzeProduct(p, ctx);
        if (mod.suggestedDepartment?.slug) {
          const assigned = assignStoreDepartmentAndCategory(p.store_id, mod.suggestedDepartment.slug, p.category_id);
          update('products', id, {
            department: assigned.department,
            category_id: assigned.category_id,
            admin_flags_json: withoutDeptFlags(p.admin_flags_json),
            ...(mod.suggestedModa?.key && !p.moda_key ? { moda_key: mod.suggestedModa.key } : {}),
            ...(mod.suggestedAudience && !p.audience ? { audience: mod.suggestedAudience } : {}),
            updated_at: now,
          });
          updated++;
        }
      } else if (body.action === 'draft_no_photo') {
        // hide (draft) products that have no photo at all — nobody wants to buy a blank card
        // count the photos straight from the table (the row loaded above does not carry photo_count)
        const photos = q.get('SELECT COUNT(*) AS n FROM product_media WHERE product_id = ?', [id]).n;
        if (photos === 0 && p.status !== 'draft') {
          update('products', id, { status: 'draft', updated_at: now });
          updated++;
        }
      } else if (body.action === 'smart_fix') {
        if (applySmartFixToProduct(id, ctx, { approve: body.approve === true })) {
          updated++;
        }
      }
    }
  });

  if (updated > 0) {
    invalidateModaCatalogue();
    triggerReindex();
  }
  res.json({ ok: true, updated });
}));

/**
 * DELETE /api/admin/products/:id
 * Deletes a product (or soft-archives it if it has past order items).
 */
r.delete('/products/:id', h(async (req, res) => {
  const pid = Number(req.params.id);
  const p = q.get('SELECT * FROM products WHERE id = ?', [pid]);
  if (!p) throw new AppError(404, 'not_found', 'المنتج غير موجود.');
  q.run("UPDATE products SET status = 'archived', updated_at = ? WHERE id = ?", [nowIso(), pid]);
  invalidateModaCatalogue();
  return res.json({ archived: true, deleted: false });
}));

export default r;
