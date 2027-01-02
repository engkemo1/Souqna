/** What a shop really sells, in the words people search with: «N Shoes | أحذية حريمي ورجالي في بنها» instead of the same «ملابس وأزياء» for every shop. */
import { q } from '../db/index.js';
import { listDepartments } from './departments.js';

// the nearest of these above a product's own section names it
const WORDS = {
  women_lingerie: 'لانجيري', women_underwear: 'بيجامات وملابس بيت', women_abaya: 'عبايات', women_hijab: 'طرح وإيشاربات', women_wedding_dresses: 'فساتين سواريه وزفاف', modest: 'ملابس محجبات', custom_mvtog9ka: 'أحذية حريمي', women: 'ملابس حريمي',
  men_suits: 'بدل رجالي', shoes: 'أحذية رجالي', men: 'ملابس رجالي', shoes_kids: 'أحذية أطفال', kids_baby_acc: 'مستلزمات أطفال', kids: 'ملابس أطفال',
  women_bags: 'شنط حريمي', bags: 'شنط', accessories: 'إكسسوارات', perfumes: 'عطور', makeup: 'مكياج', beauty: 'مستحضرات تجميل', games_gifts: 'ألعاب وهدايا',
};
const SHARE = 0.15; // a handful of scarves does not make a scarf shop

/** «ملابس حريمي» + «ملابس أطفال» → «ملابس حريمي وأطفال» */
export function joinWords(words) {
  const out = [];
  for (const head of ['ملابس', 'أحذية']) {
    const of = words.filter((w) => new RegExp(`^${head} (حريمي|رجالي|أطفال)$`).test(w));
    if (of.length > 1) out.push([of[0], `${of[0]} ${of.slice(1).map((w) => `و${w.slice(head.length + 1)}`).join(' ')}`, of]);
  }
  let list = words;
  for (const [first, joined, all] of out) list = list.filter((w) => w === first || !all.includes(w)).map((w) => (w === first ? joined : w));
  return list.length > 1 ? `${list.slice(0, -1).join('، ')} و${list.at(-1)}` : list[0] || '';
}

/** { words: most sold first (at most `max`), count, min, max } of the shop's live products. */
export function shopWords(storeId, max = 3) {
  const rows = q.all("SELECT department AS d, COUNT(*) AS n, MIN(price) AS lo, MAX(price) AS hi FROM products WHERE store_id=? AND status='active' AND price > 0 GROUP BY department", [storeId]);
  const parent = new Map(listDepartments().map((d) => [d.slug, d.parent])); const by = new Map(); let count = 0;
  for (const r of rows) {
    count += r.n; let s = r.d;
    for (let i = 0; s && !WORDS[s] && i < 6; i += 1) s = parent.get(s);
    if (WORDS[s]) by.set(WORDS[s], (by.get(WORDS[s]) || 0) + r.n);
  }
  const words = [...by].filter(([, n]) => n / count >= SHARE).sort((a, b) => b[1] - a[1]).slice(0, max).map(([w]) => w);
  return { words, count, min: Math.min(...rows.map((r) => r.lo)), max: Math.max(...rows.map((r) => r.hi)) };
}

const TITLE = 70;
export function shopSeo(name, { words, count, min, max }) {
  const clean = String(name || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ').replace(/\s*\|\s*/g, ' - ').replace(/\s+/g, ' ').trim();
  let title = '';
  for (let n = words.length; n > 0 && !title; n -= 1) { const t = `${clean} | ${joinWords(words.slice(0, n))} في بنها | Twist`; if (t.length <= TITLE) title = t; }
  const sells = joinWords(words) || 'ملابس وأزياء';
  const price = !count ? '' : min === max ? ` بسعر ${min} ج.م` : ` بأسعار من ${min} لـ ${max} ج.م`;
  const line = `${clean} في بنها: ${count >= 11 ? `${count} منتج ` : ''}${sells}${price}.`;
  return { title: title || `${clean.slice(0, 40).trim()} | محل في بنها على Twist`, description: [' شوف الصور والمقاسات، واطلب أونلاين وادفع عند الاستلام.', ' اطلب أونلاين وادفع عند الاستلام.', ''].map((x) => line + x).find((x) => x.length <= 155) || line };
}
