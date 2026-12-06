/**
 * «الناس بتقول»: what customers talk about in a product's reviews (like Amazon's «Customers say» chips), without any AI guessing.
 * A fixed Egyptian-Arabic word list per topic; a review counts as positive / negative about a topic from its own star rating (4-5 / 1-2).
 */
export const TOPICS = [
  { key: 'quality', label: 'الخامة والجودة', words: ['خامة', 'خامه', 'جودة', 'جوده', 'قماش', 'مريح', 'ناعم', 'متين', 'مصنع', 'تقيل', 'خفيف'] },
  { key: 'size', label: 'المقاس', words: ['مقاس', 'ضيق', 'واسع', 'مضبوط', 'قياس', 'اتظبط', 'جه على'] },
  { key: 'look', label: 'الشكل واللون', words: ['شكل', 'لون', 'ألوان', 'الوان', 'تصميم', 'موديل', 'شيك', 'ستايل'] },
  { key: 'photos', label: 'زي الصور', words: ['زي الصور', 'زي الصورة', 'مطابق', 'نفس الصور', 'نفس الصورة', 'زي ما في'] },
  { key: 'price', label: 'السعر', words: ['سعر', 'غالي', 'رخيص', 'يستاهل', 'قيمته', 'فلوس'] },
  { key: 'delivery', label: 'التوصيل', words: ['توصيل', 'وصل', 'مندوب', 'ميعاد', 'تأخير', 'اتأخر', 'سريع'] },
];

const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const WORDS = new Map(TOPICS.map((t) => [t.key, t.words.map(norm)]));

export const mentions = (comment, key) => {
  const w = WORDS.get(key);
  if (!w) return false;
  const t = norm(comment);
  const tokens = t.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // a single word must START a word in the review (so «شكل» matches «شكله» but not «مشكلة»); a phrase is matched as written
  return w.some((x) => (x.includes(' ') ? t.includes(x) : tokens.some((k) => k.startsWith(x) || (k.startsWith('ال') && k.slice(2).startsWith(x)))));
};

/** rows: [{ comment, rating }] → topics mentioned by at least 2 reviews, biggest first */
export function topicsOf(rows) {
  const out = [];
  for (const t of TOPICS) {
    let count = 0, positive = 0, negative = 0;
    for (const r of rows) {
      if (!r.comment || !mentions(r.comment, t.key)) continue;
      count++;
      if (r.rating >= 4) positive++; else if (r.rating <= 2) negative++;
    }
    if (count >= 2) out.push({ key: t.key, label: t.label, count, positive, negative });
  }
  return out.sort((a, b) => b.count - a.count);
}
