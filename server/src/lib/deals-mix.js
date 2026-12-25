/**
 * The home «عروض وتخفيضات» shelf. Sorted by discount alone it opened with 10-pound razors and rings. This keeps the biggest discounts but
 * takes them in turns: a women's piece, a men's piece, a kids' piece, shoes, a bag… Small things (accessories, beauty, toys) close the shelf.
 */
const SHOES = /shoe|slipper|sneaker|أحذية|احذية|جزم|شباشب/i;
const BAGS = /(^|_)bags?(_|\s|$)|شنط|حقائب/i;
const BEAUTY = /beauty|makeup|perfume|cosmetic|skincare|hair_care|تجميل|مكياج|عطور|عناية/i;
const SMALL = /(^|_)acc(_|essor|\s|$)|jewel|games|gift|إكسسوار|اكسسوار|ألعاب|هدايا/i;
// some products sit in the wrong section or in none: the start of the name settles it
const SHOE_NAME = /^(كوتش|جزم|حذا|صندل|شبشب|سابو|صابو|هاف بوت|بوت|هيلز|بلارينا|اسنيكرز|سنيكرز)/;
const BAG_NAME = /^(شنط|محفظ)/;
const BEAUTY_NAME = /^(شفر|كريم|ماسك|سيروم|عطر|برفان|بيرفيوم|شامبو|روج|ايشادو|لوشن|بودي|فوج|بينك اب|ميك|مكياج|كونسيلر|فونديشن)/;
const SMALL_NAME = /^(حزام|خاتم|سلسل|حلق|انسيال|اسور|ساعه|ساعة|نضار|نظار|توك|ببيون|كرافت|دبل|hair|طقم (ضهر|عقد|سلسل|حلق))/i;
const TURNS = ['women', 'men', 'kids', 'shoes', 'bags'];

const plain = (s) => String(s || '').trim().replace(/[أإآ]/g, 'ا');

/** Which turn a product belongs to; `path` = its section and the parents above it, as text ("slug name"). */
export function dealGroup(name, path) {
  const n = plain(name);
  if (BEAUTY_NAME.test(n)) return 'beauty';
  if (SMALL_NAME.test(n)) return 'small';
  if (SHOE_NAME.test(n)) return 'shoes';
  if (BAG_NAME.test(n)) return 'bags';
  const has = (re) => path.some((x) => re.test(x));
  if (has(BEAUTY)) return 'beauty';
  if (has(SMALL)) return 'small';
  if (has(SHOES)) return 'shoes';
  if (has(BAGS)) return 'bags';
  for (const g of ['kids', 'men', 'women']) if (has(new RegExp(`^${g}(_|\\s|$)`))) return g;
  return 'small';
}

/**
 * rows: products on sale, best discount first ({ name_ar, department, store_slug }). pathOf(department) → the texts for `dealGroup`.
 * Returns up to `cap` rows. The last places (one per kind) go to the small things and beauty, in that order; they fill more only when there is not enough else.
 */
export function mixDeals(rows, pathOf, cap = 12) {
  const pools = new Map();
  for (const r of rows) { const g = dealGroup(r.name_ar, pathOf(r.department)); if (!pools.has(g)) pools.set(g, []); pools.get(g).push(r); }
  const used = new Map(); // how often each kind of piece / shop already appears
  const kind = (r) => plain(r.name_ar).split(/\s+/)[0].replace(/[ةه]$/, '');
  const count = (k) => used.get(k) || 0;
  const take = (g) => {
    const pool = pools.get(g); if (!pool?.length) return null;
    let best = 0; let score = Infinity;
    pool.forEach((r, i) => { const s = count(`k:${kind(r)}`) * 100 + count(`s:${r.store_slug}`) * 10 + i / pool.length; if (s < score) { score = s; best = i; } }); // a new kind first, then another shop, then the bigger discount
    const [r] = pool.splice(best, 1);
    for (const k of [`k:${kind(r)}`, `s:${r.store_slug}`]) used.set(k, count(k) + 1);
    return r;
  };
  const tail = ['small', 'beauty'];
  const fashion = TURNS.reduce((n, g) => n + (pools.get(g)?.length || 0), 0);
  const reserved = fashion >= 6 ? tail.filter((g) => pools.get(g)?.length).length : 0;
  const out = [];
  let moved = true;
  while (moved && out.length < cap - reserved) {
    moved = false;
    for (const g of TURNS) { if (out.length >= cap - reserved) break; const r = take(g); if (r) { out.push(r); moved = true; } }
  }
  if (reserved) { for (const g of tail) { const r = out.length < cap && take(g); if (r) out.push(r); } } else { for (const g of tail) while (out.length < cap) { const r = take(g); if (!r) break; out.push(r); } }
  return out;
}
