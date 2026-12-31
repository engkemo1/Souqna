/** Visual search — pure helpers for related garment families (no DB, no model). */
/**
 * Families that shoppers treat as interchangeable when they photograph an outfit: a velvet tracksuit may be listed under
 * "sport", "suiting" (سوت) or only by its name, and a matching set is never a single garment family.
 * Searching one family only (the old behaviour) hid products that were really there.
 */
export const RELATED_FAMILIES = {
  sport: ['suiting', 'dresses', 'tops', 'bottoms'],
  suiting: ['sport', 'dresses', 'outerwear'],
  dresses: ['suiting', 'sport'],
  tops: ['sport', 'outerwear', 'underwear_sleep'],
  bottoms: ['sport'],
  outerwear: ['tops', 'sport', 'suiting'],
  underwear_sleep: ['sport', 'tops'],
  modest: ['outerwear', 'dresses'],
};
/** score taken off a candidate that is only a related family / has no recorded type, so exact-family products still win ties */
export const RELATED_PENALTY = 0.03;
export const UNTYPED_PENALTY = 0.045;
/** a product of an UNRELATED family stays searchable (the detected family is a guess), with a bigger penalty and `soft: true` (never used for the «closest» lists) */
export const OTHER_PENALTY = 0.07;

/**
 * What do the most similar products in the shops call it? A photo classifier that only knows general words reads a folded white shirt as
 * «accessories»; its nearest neighbours in the catalogue are shirts. near: [{ id, score }] best first, familyOf: id → family | null.
 * → { family, share } or null when the neighbours disagree (then the classifier's guess stands).
 */
export function neighbourFamily(near, familyOf, { minScore = 0.7, window = 0.08, max = 8, minShare = 0.6 } = {}) {
  const top = near[0]?.score;
  if (!(top >= minScore)) return null;
  const votes = new Map(); let total = 0;
  for (const x of near.filter((n) => n.score >= top - window).slice(0, max)) {
    const f = familyOf(x.id); if (!f) continue;
    const w = 1 + (x.score - (top - window)) / window; // the closest neighbour counts twice as much as the farthest
    votes.set(f, (votes.get(f) || 0) + w); total += w;
  }
  if (!total) return null;
  const [family, w] = [...votes].sort((a, b) => b[1] - a[1])[0];
  return w / total >= minShare ? { family, share: w / total } : null;
}

/** names that say "this is a matching set" (ترنج / طقم / سوت / سلوبيت / بدلة …) */
const SET_NAME = /(طقم|ترنج|ترينج|تريننج|سوت|بدل[ةه]|سلوبيت|تراك\s?سوت|تراك|مجموع[ةه]|two[\s-]?piece|track\s?suit|jogging\s?suit|\bset\b|\bsuit\b|co-?ord)/i;
export const isSetName = (row) => SET_NAME.test(`${row?.name_ar || ''} ${row?.name_en || ''}`);

/**
 * Candidate pool for one detected piece. Exact family first, but also related families (a tracksuit may be filed as
 * sport / suiting / tops) and products whose type could not be inferred (family null) — both with a small score penalty so
 * exact-family products still win ties. `set` = a matching outfit: products named طقم/ترنج/سوت… or filed under sport/suiting.
 * pool rows: { id, vec, hist, family, isSet }
 */
export function candidatesFor(pool, family, { strict = false } = {}) {
  if (!family) return pool;
  if (family === 'set') {
    return pool.filter((r) => r.isSet || r.family === 'suiting' || r.family === 'sport')
      .map((r) => (r.isSet ? r : { ...r, penalty: RELATED_PENALTY }));
  }
  const related = new Set(RELATED_FAMILIES[family] || []);
  const out = [];
  for (const r of pool) {
    if (r.family === family) out.push(r);
    else if (related.has(r.family)) out.push({ ...r, penalty: RELATED_PENALTY });
    else if (!r.family) out.push({ ...r, penalty: UNTYPED_PENALTY });
    // The family was GUESSED from the photo (a flat-lay jacket may read as "bottoms"). Unless the shopper chose the type themselves
    // (strict), keep the other families searchable too: a genuinely similar photo still wins, the penalty keeps the guess meaningful.
    else if (!strict) out.push({ ...r, penalty: OTHER_PENALTY, soft: true });
  }
  return out;
}
