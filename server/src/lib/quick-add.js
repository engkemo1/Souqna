/**
 * «الإضافة السريعة»: one short screen for adding a product, next to the full editor (which is not touched).
 * Nothing is guessed: the shop picks from the sections, sizes and colours IT used before, and the name is put together from its picks.
 * OFF by default. The admin switches it on for chosen shops (or all) from /admin/quick-add; a shop that is not chosen sees no change.
 * Everything is kept in app_settings (no new tables, no change to products):
 *   quick_add       {"mode":"off|some|all","stores":[ids]}
 *   quick_add_log   [{s: store, p: product, t: seconds, n: photos, at}]  the last LOG_MAX, to see how long adding really takes
 *   quick_add_opens {"<store id>": times the screen was opened}
 */
import { q } from '../db/index.js';
import { decodeDepartments } from '@souqna/shared';
import { MIN_SECTION_PRODUCTS, deptAttrReader } from './departments.js';

export const MODES = ['off', 'some', 'all'];
const LOG_MAX = 1000;
const json = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const read = (key, d) => json(q.get('SELECT value FROM app_settings WHERE key=?', [key])?.value, d);
const write = (key, v) => q.run('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, JSON.stringify(v)]);

export function quickAddSettings() {
  const v = read('quick_add', {});
  return { mode: MODES.includes(v?.mode) ? v.mode : 'off', stores: Array.isArray(v?.stores) ? v.stores.map(Number).filter(Number.isInteger) : [] };
}
export function saveQuickAddSettings({ mode, stores }) { write('quick_add', { mode, stores: [...new Set(stores.map(Number))] }); return quickAddSettings(); }
export function quickAddOn(storeId) { const s = quickAddSettings(); return s.mode === 'all' || (s.mode === 'some' && s.stores.includes(Number(storeId))); }

const norm = (s) => String(s || '').replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').trim();
/** one piece of what a section holds: «فساتين» is a section, «فستان» is the product */
const ONE = new Map(Object.entries({
  فساتين: 'فستان', عبايات: 'عباية', عبايه: 'عباية', اسدالات: 'إسدال', بلوزات: 'بلوزة', بلايز: 'بلوزة', قمصان: 'قميص', تيشيرتات: 'تيشيرت', بناطيل: 'بنطلون', بنطلونات: 'بنطلون', جيبات: 'جيبة', جيب: 'جيبة', تنانير: 'جيبة',
  جواكت: 'جاكيت', جاكيتات: 'جاكيت', جواكيت: 'جاكيت', بلوفرات: 'بلوفر', كارديجانات: 'كارديجان', هوديز: 'هودي', شنط: 'شنطة', محافظ: 'محفظة', كوتشيات: 'كوتشي', احذيه: 'حذاء', احذية: 'حذاء', جزم: 'جزمة', صنادل: 'صندل', شباشب: 'شبشب', بوتات: 'بوت',
  طرح: 'طرحة', بيجامات: 'بيجامة', ترنجات: 'ترنج', اطقم: 'طقم', بدل: 'بدلة', عطور: 'عطر', ساعات: 'ساعة', نظارات: 'نظارة', احزمه: 'حزام', احزمة: 'حزام', كرافتات: 'كرافتة', جلاليب: 'جلابية', سالوبيتات: 'سالوبيت', شرابات: 'شراب', كابات: 'كاب',
  دريس: 'فستان', دريسات: 'فستان', عباءات: 'عباية', لانجيريهات: 'لانجيري', بليزرات: 'بليزر', بوديهات: 'بودي', كروس: 'كروس', باكبات: 'باك باج', خواتم: 'خاتم', سلاسل: 'سلسلة', حلقان: 'حلق', اساور: 'أسورة', تيشرتات: 'تيشيرت', سويتشيرتات: 'سويت شيرت', شورتات: 'شورت', ليجنات: 'ليجن', كيمونوهات: 'كيمونو', كيمونات: 'كيمونو',
}));
export function nounOf(sectionName, names = []) {
  // the shop's own word wins when it already names most of this section's products the same way («سوت …», «ترنج …»)
  const first = new Map();
  for (const n of names) { const w = norm(n).split(/\s+/)[0]; if (w && w.length > 1 && !/\d/.test(w)) { const c = first.get(w) || { n: 0, w: String(n).trim().split(/\s+/)[0] }; c.n += 1; first.set(w, c); } }
  const best = [...first.values()].sort((a, b) => b.n - a.n)[0];
  if (best && best.n >= 3 && best.n / names.length >= 0.5) return best.w;
  const words = String(sectionName || '').trim().split(/\s+/).filter((w, i) => i === 0 || !/^و./.test(w));
  if (!words.length) return '';
  return [ONE.get(norm(words[0])) || words[0], ...words.slice(1)].join(' ');
}

/**
 * What the screen must ask depends on what is being sold: clothes and shoes have sizes; a bag, a necklace or a scarf has none; a perfume or a cream has a
 * volume and a brand instead, and make-up has shades. Decided from where the section sits in the tree, so new sections get it right too.
 */
const SHOES_RE = /احذيه|حذاء|كوتش|جزم|صندل|صنادل|شبشب|شباشب|بوت|كعب|فلات|كلوجز/;
const sectionKind = (root, name, path) => {
  const text = norm(`${path} ${name}`).replace(/ة/g, 'ه');
  if (root === 'beauty') return /عطور|عطر|بودي سبراي|بودي ميست/.test(text) ? 'perfume' : 'beauty';
  if (['accessories', 'bags', 'games_gifts', 'ready_designs'].includes(root) || /طرح|ايشارب|مستلزمات/.test(text)) return 'one';
  if (SHOES_RE.test(text)) return root === 'kids' ? 'kids_shoes' : 'shoes';
  if (root === 'kids') return 'kids';
  return /عباي|جلاليب|اسدال/.test(text) ? 'abaya' : 'clothes';
};
const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => String(a + i * step));
/** every size one tap away, per kind (the shop can still type its own) */
export const SIZE_LISTS = {
  clothes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', 'Free size', ...range(28, 58, 2)],
  abaya: ['Free size', 'S', 'M', 'L', 'XL', 'XXL', ...range(50, 62, 2)],
  kids: ['0-3M', '3-6M', '6-9M', '9-12M', '12-18M', '18-24M', ...range(1, 16).map((n) => `${n}Y`)],
  shoes: range(35, 47), kids_shoes: range(18, 38),
  perfume: ['30 مل', '50 مل', '75 مل', '100 مل', '150 مل', '200 مل', '250 مل'],
  beauty: ['15 مل', '30 مل', '50 مل', '100 مل', '200 مل', '250 مل', '400 مل', '500 مل', '50 جم', '100 جم', '200 جم'],
  one: ['Free size', 'صغير', 'وسط', 'كبير'],
};

/* ---- the platform's sections, as a shop should see them when it picks one ---- */
const one = (w) => { const n = norm(w); return norm(ONE.get(n) || n).replace(/ة/g, 'ه'); };
const FORWHO = { women: ['حريمي', 'نسائي'], men: ['رجالي'], kids: ['اطفال'] };
const twinKey = (d, root) => `${root}|${String(d.name_ar || '').split(/\s+/).map(one).filter((w) => w && !(FORWHO[root] || []).includes(w)).join(' ')}`;

/** The section's own «النوع» (قميص / تيشيرت / بلوزة…), when it has one: { key, options: [{ v, ar, one? }] }. `one` = the word a product of that kind starts with. */
export const sectionType = (defs) => defs.find((x) => x.key === 'kind') || defs.find((x) => x.ar === 'النوع') || null;
const typeOf = (defs) => { const d = sectionType(defs); return d?.options?.length > 1 ? { key: d.key, options: d.options.map(({ v, ar, one: w }) => ({ v, ar, ...(w ? { one: w } : {}) })) } : null; };

/**
 * Every section a product can be filed in, best first. `n` = products in it now (all shops).
 *  - leaves, as in the full editor;
 *  - plus a section that has sub-sections but is still where nearly all of its products live («لانجيري»: 96 products of its own, and one sub-section
 *    «بدلة رقص» with 17). Adding one sub-section must not push every other product out of it. Never a main section (حريمي، رجالي…).
 *  - minus an EMPTY section that repeats another one («جاكيت بناتى» next to «جاكيتات بناتي»): offering both is how products get scattered.
 */
export function pickableSections() {
  const rows = q.all("SELECT slug, name_ar, name_en, parent_slug FROM departments WHERE active=1 AND visibility<>'hidden' ORDER BY sort, id");
  const by = new Map(rows.map((d) => [d.slug, d])); const kids = new Map();
  for (const d of rows) if (by.has(d.parent_slug)) kids.set(d.parent_slug, [...(kids.get(d.parent_slug) || []), d.slug]);
  const own = new Map(q.all("SELECT p.department AS s, COUNT(*) AS n FROM products p JOIN stores st ON st.id=p.store_id WHERE p.status='active' AND st.status='active' AND p.department IS NOT NULL GROUP BY p.department").map((r) => [r.s, r.n]));
  const below = (s, i = 0) => (i > 8 ? 0 : (kids.get(s) || []).reduce((a, k) => a + (own.get(k) || 0) + below(k, i + 1), 0));
  const up = (d) => { const out = []; for (let c = by.get(d.parent_slug), i = 0; c && i < 8; c = by.get(c.parent_slug), i++) out.unshift(c); return out; };
  const attrs = deptAttrReader();
  const list = [];
  for (const d of rows) {
    const n = own.get(d.slug) || 0; const parents = up(d); const root = parents[0]?.slug || d.slug;
    if (kids.has(d.slug) && !(parents.length && n >= MIN_SECTION_PRODUCTS && n > below(d.slug))) continue;
    list.push({ slug: d.slug, name: d.name_ar, name_en: d.name_en || d.name_ar, root, rootName: parents[0]?.name_ar || d.name_ar, path: parents.map((x) => x.name_ar).join(' › '), kind: sectionKind(root, d.name_ar, parents.map((x) => x.name_ar).join(' ')), n, noun: nounOf(d.name_ar), types: typeOf(attrs(d.slug)), key: twinKey(d, root) });
  }
  const filled = new Set(rows.filter((d) => (own.get(d.slug) || 0) + below(d.slug) > 0).map((d) => twinKey(d, up(d)[0]?.slug || d.slug)));
  return list.filter((x) => x.n > 0 || !filled.has(x.key)).sort((a, b) => b.n - a.n).map(({ key: _k, ...x }) => x);
}
/** May a product be filed straight in this section although it has sub-sections? (used by productDepartment in routes/owner.js) */
export const sectionTakesProducts = (slug) => pickableSections().some((s) => s.slug === slug);

/** another product of this shop already carries exactly this name (a shopper cannot tell them apart) */
export const nameTaken = (storeId, name) => { const k = norm(name).replace(/\s+/g, ' '); return k.length > 1 && q.all("SELECT name_ar FROM products WHERE store_id=? AND status<>'archived'", [storeId]).some((r) => norm(r.name_ar).replace(/\s+/g, ' ') === k); };
/** The name the owner typed says one thing and the section another («فستان …» in جاكيتات): the better section, or null. Only ever a question, never a change. */
export function sectionForName(storeId, name, department) {
  const words = String(name || '').trim().split(/\s+/).slice(0, 4).map(one).filter((w) => w.length > 1);
  if (!words.length) return null;
  const all = pickableSections(); const cur = all.find((s) => s.slug === department) || null;
  const wordsOf = (s) => `${s.name} ${s.path}`.split(/\s+/).flatMap((w) => [one(w), one(w.replace(/^و/, ''))]);
  if (cur && words.some((w) => wordsOf(cur).includes(w))) return null; // it already fits
  const noun = words[0];
  const mine = new Set(q.all("SELECT DISTINCT department AS s FROM products WHERE store_id=? AND status<>'archived'", [storeId]).map((r) => r.s));
  const hit = all.filter((s) => s.n >= MIN_SECTION_PRODUCTS && (!cur || s.root === cur.root) && s.name.split(/\s+/).some((w) => one(w) === noun))
    .map((s) => ({ s, score: (mine.has(s.slug) ? 1000 : 0) + words.filter((w) => wordsOf(s).includes(w)).length * 100 + Math.min(s.n, 99) })).sort((a, b) => b.score - a.score)[0]?.s;
  return hit && hit.slug !== department ? { slug: hit.slug, name: hit.name, path: hit.path } : null;
}

/** For the admin: what is wrong with the tree right now. Read only. */
export function sectionHealth() {
  const rows = q.all("SELECT slug, name_ar, parent_slug FROM departments WHERE active=1 AND visibility<>'hidden'");
  const by = new Map(rows.map((d) => [d.slug, d])); const hasKids = new Set(rows.map((d) => d.parent_slug).filter(Boolean));
  const pathOf = (d) => { const out = []; for (let c = d, i = 0; c && i < 8; c = by.get(c.parent_slug), i++) out.unshift(c); return out; };
  const n = new Map(q.all("SELECT department AS s, COUNT(*) AS n FROM products WHERE status='active' AND department IS NOT NULL GROUP BY department").map((r) => [r.s, r.n]));
  const item = (d) => ({ slug: d.slug, name: d.name_ar, path: pathOf(d).slice(0, -1).map((x) => x.name_ar).join(' › '), n: n.get(d.slug) || 0 });
  const leaves = rows.filter((d) => !hasKids.has(d.slug));
  const groups = new Map();
  for (const d of rows) { const k = twinKey(d, pathOf(d)[0].slug); groups.set(k, [...(groups.get(k) || []), item(d)]); }
  const pick = new Set(pickableSections().map((s) => s.slug));
  return {
    total: rows.length, leaves: leaves.length, min: MIN_SECTION_PRODUCTS,
    empty: leaves.filter((d) => !n.get(d.slug)).map(item), thin: leaves.filter((d) => n.get(d.slug) > 0 && n.get(d.slug) < MIN_SECTION_PRODUCTS).length,
    twins: [...groups.values()].filter((g) => g.length > 1).map((g) => g.sort((a, b) => b.n - a.n)),
    blocked: rows.filter((d) => hasKids.has(d.slug) && d.parent_slug && pick.has(d.slug)).map(item).sort((a, b) => b.n - a.n),
  };
}

const sizeKey = (l) => [...l].map((x) => String(x).trim().toUpperCase()).sort().join('|');
/** the most used first; the last used one is always among them */
function ranked(list, keyOf, max) {
  const m = new Map();
  list.forEach((v, i) => { const k = keyOf(v); const c = m.get(k) || { v, n: 0, last: i }; c.n += 1; m.set(k, c); }); // list is newest first, so `last` 0 = used last
  const all = [...m.values()].sort((a, b) => b.n - a.n || a.last - b.last);
  const top = all.slice(0, max);
  const newest = all.find((x) => x.last === 0);
  if (newest && !top.includes(newest)) top[top.length - 1] = newest;
  return top;
}

export function quickAddInfo(store) {
  const sid = store.id;
  const rows = q.all("SELECT id, name_ar, department, sizes_json, colors_json, track_stock, stock, no_return FROM products WHERE store_id=? AND status<>'archived' ORDER BY id DESC LIMIT 400", [sid])
    .map((r) => ({ ...r, sizes: json(r.sizes_json, []), colors: json(r.colors_json, []) }));
  const all = pickableSections(); const byS = new Map(all.map((s) => [s.slug, s]));
  const usable = (slug) => byS.has(slug);
  const filed = rows.filter((r) => usable(r.department));
  const used = ranked(filed, (r) => r.department, 8).map((x) => x.v.department);
  for (const s of decodeDepartments(store.departments)) if (used.length < 8 && usable(s) && !used.includes(s)) used.push(s);
  // two sections can have the same name («كوتشيات» under men and women): say which one
  const same = (slug) => used.filter((x) => byS.get(x).name === byS.get(slug).name).length > 1;
  const withSizes = rows.filter((r) => r.sizes.length);
  const sections = used.map((slug) => {
    const d = byS.get(slug); const mine = filed.filter((r) => r.department === slug);
    return { ...d, note: same(slug) ? d.rootName : '', noun: nounOf(d.name, mine.slice(0, 40).map((r) => r.name_ar)), sizeSets: ranked(mine.filter((r) => r.sizes.length), (r) => sizeKey(r.sizes), 4).map((x) => x.v.sizes) };
  });
  const color = new Map();
  for (const r of rows) for (const c of r.colors) { const k = String(c?.hex || '').toUpperCase(); if (!/^#[0-9A-F]{6}$/.test(k) || !c.name_ar) continue; const x = color.get(k) || { hex: k, name_ar: c.name_ar, name_en: c.name_en || c.name_ar, n: 0 }; x.n += 1; color.set(k, x); }
  const names = new Set();
  const last = rows[0];
  return {
    enabled: quickAddOn(sid), store: sid,
    sections,
    all, // every section, most used first: what «قسم تاني» searches
    sizeSets: ranked(withSizes, (r) => sizeKey(r.sizes), 4).map((x) => x.v.sizes),
    sizeLists: SIZE_LISTS,
    colors: [...color.values()].sort((a, b) => b.n - a.n).filter((c) => !names.has(norm(c.name_ar)) && names.add(norm(c.name_ar))).slice(0, 8).map(({ n: _n, ...c }) => c),
    // only the shop's own habits, never another shop's
    last: last ? { trackStock: !!last.track_stock && last.stock > 0, // «خلص» on a product sold without a count is not counting
      noReturn: !!last.no_return } : { trackStock: false, noReturn: false },
  };
}

export function quickAddOpened(storeId) { const m = read('quick_add_opens', {}); m[storeId] = (Number(m[storeId]) || 0) + 1; write('quick_add_opens', m); }
export function quickAddDone(storeId, { productId, seconds, photos, admin = false }) {
  const log = read('quick_add_log', []);
  if (log.some((x) => x.p === productId)) return;
  log.push({ s: storeId, p: productId, t: seconds, n: photos, at: new Date().toISOString().slice(0, 16), ...(admin ? { a: 1 } : {}) });
  write('quick_add_log', log.slice(-LOG_MAX));
}
export const quickAddIds = (storeId, limit = 12) => read('quick_add_log', []).filter((x) => x.s === storeId).slice(-limit).reverse().map((x) => x.p);

const median = (l) => { const a = [...l].sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
export function quickAddReport() {
  const set = quickAddSettings(); const log = read('quick_add_log', []).filter((x) => !x.a); /* what the shops added, not what our team added for them */ const opens = read('quick_add_opens', {});
  const stores = q.all("SELECT s.id, s.slug, s.name_ar, (SELECT COUNT(*) FROM products p WHERE p.store_id=s.id AND p.status<>'archived') AS products FROM stores s WHERE s.status='active' ORDER BY s.name_ar");
  const of = (l) => ({ added: l.length, seconds: median(l.map((x) => x.t).filter((t) => t > 0)) });
  return {
    ...set, ...of(log), sections: sectionHealth(), opens: Object.values(opens).reduce((a, b) => a + Number(b || 0), 0),
    items: stores.map((s) => ({ id: s.id, slug: s.slug, name: s.name_ar, products: s.products, on: set.mode === 'all' || (set.mode === 'some' && set.stores.includes(s.id)), picked: set.stores.includes(s.id), opens: Number(opens[s.id]) || 0, ...of(log.filter((x) => x.s === s.id)) })),
  };
}
