/** The products of «لبس رمضان» and «لبس العيد»: what is in stock now, a few from each shop, good photos first. */
import { q } from '../db/index.js';
import { OCCASIONS, occasionTitle } from '@souqna/shared';
import { bi, serializeCards } from './serialize.js';
import { browsableDepartments, deptSubtree } from './departments.js';
import { publicSlug } from './seo-slugs.js';

const NEVER = /لانجيري|لانجري|قميص نوم|قمصان نوم|كيلوت|بوكسر|سيكسي|متزوجين|بدلة رقص|بدل رقص|صنية شبكة|كوبي|كوبى|copy|رولكس|rolex|ديور|dior|شانيل|chanel|جوتشي|gucci|\blv\b/i; // not on a family page, whatever section the shop chose; and no copies of luxury names on a page made for Google
const WINTER = /شتوي|شتوى|قطيف|صوف|جوخ|ميلتون|ملتون|سويتر|ڤيست|بامب|منفوخ|مبطن|فرو|كابيشو|دفاي|بيدف|بوت|بوط|boot|تريكو|بلوفر|جاكيت|جاكت|فيست|سويت ?شيرت|هودي|هودى|بولار|ووتر|وتر ?بروف|تلج/i;
const PER_SHOP = 3; const ENOUGH = 6;

/** One from each list in turn. */
const turns = (lists) => { const out = []; for (let i = 0; lists.some((l) => i < l.length); i += 1) for (const l of lists) if (i < l.length) out.push(l[i]); return out; };

function pick(row, { max, limit, spring }) {
  const banned = new Set(deptSubtree('women_lingerie')); const seen = new Set();
  const lists = row.depts.map((dept) => { // the sections in the order written: outfits before the rest
    const subs = deptSubtree(dept).filter((d) => !banned.has(d)); if (!subs.length) return [];
    return q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en,
        COALESCE((SELECT m.quality FROM product_media pm JOIN media m ON m.id=pm.media_id WHERE pm.product_id=p.id ORDER BY pm.is_primary DESC, pm.position LIMIT 1), 100) AS photo
      FROM products p JOIN stores s ON s.id=p.store_id
      WHERE p.status='active' AND s.status='active' AND s.hidden=0 AND (p.track_stock=0 OR p.stock>0) AND p.department IN (${subs.map(() => '?').join(',')})
        AND EXISTS (SELECT 1 FROM product_media pm WHERE pm.product_id=p.id) ${max ? 'AND p.price <= ?' : ''}
      ORDER BY (photo < 50) ASC, p.sold_count DESC, p.id DESC LIMIT 200`, max ? [...subs, max] : subs).filter((r) => {
      const key = `${r.store_slug}|${r.name_ar}|${r.price}`;
      if (seen.has(key) || NEVER.test(r.name_ar || '') || (row.only && !row.only.test(r.name_ar || ''))) return false;
      return seen.add(key);
    });
  });
  const all = row.mix ? turns(lists) : lists.flat();
  const fair = (rows) => { const per = new Map(); const first = []; const later = []; for (const r of rows) { const n = (per.get(r.store_slug) || 0) + 1; per.set(r.store_slug, n); (n <= PER_SHOP ? first : later).push(r); } return [...first, ...later]; };
  const light = spring ? all.filter((r) => !WINTER.test(r.name_ar || '')) : all;
  const list = (light.length >= ENOUGH ? fair(light) : [...fair(light), ...fair(all.filter((r) => !light.includes(r)))]).slice(0, limit);
  return serializeCards(list).map((c, k) => ({ ...c, store: { slug: list[k].store_slug, name: bi(list[k], 'store_name') } }));
}

/** A row with fewer than three pieces is not shown. */
export function occasionPage(key, { max = 0, limit = 12 } = {}) {
  const o = OCCASIONS[key]; if (!o) return null;
  const shown = new Set(browsableDepartments().map((d) => d.slug)); // «شوف الكل» opens a section with enough in it
  const rows = o.rows.map((r) => ({ key: r.key, title: r.title, href: `/c/${publicSlug(r.depts.find((d) => shown.has(d)) || r.depts[0])}`, items: pick(r, { max, limit, spring: o.spring }) })).filter((r) => r.items.length >= 3);
  return { key, path: o.path, name: o.name, title: occasionTitle(key), h1: o.h1, intro: o.intro, banner: o.banner, rows };
}
