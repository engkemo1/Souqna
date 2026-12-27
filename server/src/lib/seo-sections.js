/**
 * What search engines read of a section before any script runs: its products, the pages around it, and a page for each of its big kinds.
 *
 * Kind pages: «بيجامات» is a kind inside «بيجامات وملابس بيت ونوم», but people search for «بيجامات», so it has an address of its own: /c/women_underwear/pajama.
 * Only options that carry a page name (`page`) get one; it is indexed when it has enough products and is not nearly the whole section again.
 */
import { config } from '../config.js';
import { q } from '../db/index.js';
import { MIN_SECTION_PRODUCTS, browsableDepartments, deptAttrDefs, deptAttrReader, deptSubtree } from './departments.js';
import { mediaMap } from './media.js';
import { movedSection } from './category-aliases.js';
import { publicSlug } from './seo-slugs.js';

const LIVE = "p.status='active' AND s.status='active' AND s.hidden=0";
const marks = (l) => l.map(() => '?').join(',');
const kindsWith = (slug, defs) => {
  const out = [];
  for (const d of defs) {
    const opts = (d.options || []).filter((o) => o.page); if (!opts.length || !/^[a-z][a-z0-9_]*$/.test(d.key)) continue;
    const n = new Map(q.all(`SELECT json_extract(p.attrs_json, '$.${d.key}') AS v, COUNT(*) AS n FROM products p JOIN stores s ON s.id=p.store_id WHERE ${LIVE} AND p.department=? AND p.attrs_json IS NOT NULL GROUP BY 1`, [slug]).map((r) => [String(r.v), r.n]));
    for (const o of opts) out.push({ key: d.key, v: o.v, name: o.page, n: n.get(o.v) || 0 });
  }
  return out;
};
/** the kinds of one section that have a page: [{ key, v, name, n }] */
export const kindPages = (slug) => kindsWith(slug, deptAttrDefs(slug));
export const kindIndexable = (k, total) => k.n >= MIN_SECTION_PRODUCTS && k.n <= total * 0.8;
/** every kind page worth indexing, for the sitemap */
export function indexableKinds() {
  const attrs = deptAttrReader();
  return browsableDepartments().flatMap((d) => kindsWith(d.slug, attrs(d.slug)).filter((k) => kindIndexable(k, d.product_count)).map((k) => ({ slug: d.slug, ...k })));
}
export const kindPath = (slug, v) => `/c/${encodeURIComponent(publicSlug(slug))}${v ? `/${encodeURIComponent(v)}` : ''}`;
/** Where an old section address leads for good: the page of the kind it became, else the section it was merged into. Null when it was not merged. */
export function movedPath(db, raw) {
  const m = movedSection(db, raw); if (!m) return null;
  const hit = kindPages(m.department).find((k) => m.attrs[k.key] === k.v && k.n > 0);
  return kindPath(m.department, hit?.v);
}

const productRows = (where, params, limit) => q.all(`SELECT p.id, p.name_ar, p.slug, p.price, s.slug AS store FROM products p JOIN stores s ON s.id=p.store_id WHERE ${LIVE} AND s.search_indexable=1 AND ${where}
  ORDER BY (p.track_stock=0 OR p.stock>0) DESC, p.sold_count DESC, p.id DESC LIMIT ${Number(limit)}`, params).map((r) => ({ id: r.id, name: r.name_ar, price: r.price, path: `/s/${encodeURIComponent(r.store)}/p/${encodeURIComponent(r.slug)}` }));
const soft = () => deptSubtree('women_lingerie');
/** The best-selling products of a section (of one kind of it), as links. A main section does not lead with lingerie. */
export function sectionProducts(slug, kind = null, limit = 40) {
  const under = deptSubtree(slug); const skip = under.includes('women_lingerie') && slug !== 'women_lingerie' ? new Set(soft()) : new Set();
  const list = under.filter((s) => !skip.has(s)); if (!list.length) return [];
  return productRows(`p.department IN (${marks(list)})${kind ? ` AND json_extract(p.attrs_json, '$.${kind.key}')=?` : ''}`, [...list, ...(kind ? [kind.v] : [])], limit);
}
export const storeProducts = (storeId, limit = 60) => productRows('p.store_id=?', [storeId], limit);
export const alikeProducts = (id, department, limit = 10) => (department ? productRows('p.department=? AND p.id<>?', [department, id], limit) : []);

/** a real photo of the section for the link preview (WhatsApp, Facebook), or null. Never for lingerie. */
export function sectionPhoto(slug, products) {
  if (soft().includes(slug)) return null;
  for (const p of products.slice(0, 6)) {
    const m = q.get('SELECT media_id FROM product_media WHERE product_id=? ORDER BY is_primary DESC, position LIMIT 1', [p.id]); const base = m && mediaMap([m.media_id]).get(m.media_id)?.base;
    if (base) return `${base.startsWith('http') ? '' : config.siteUrl}${base}/original.jpg`;
  }
  return null;
}
export const itemListLd = (name, origin, products) => ({ '@context': 'https://schema.org', '@type': 'ItemList', name, numberOfItems: products.length, itemListElement: products.slice(0, 20).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}${p.path}`, name: p.name })) });
