/**
 * شبكة إنقاذ عامة: لما محرك القواعد يفشل («ملقتش» / «مش لاقية» / «مفهمتش») بنرجع للكتالوج نفسه ونبحث فيه.
 *  - بتتعلم كلمات المنتجات من الكتالوج (كروكس، جلوجز، سويت…): كلمة مش في القاموس بتظهر في ≥2 منتج بنفس النوع → اتعلّمت.
 *  - بتفتكر مين اللبس له (ولد/بنت/رضيع + السن) من المحادثة، وبتشيل أي قطعة مش مناسبة لسنه (سن مجهول = مرفوض، مفيش تخمين).
 *  - بتعرض قطع (مش طقم) بصراحة: «دي قطع مناسبة لسن…».
 * مفيش جمل ثابتة لكل حالة: كله بيتحسب من الكتالوج والمحادثة.
 */
import { norm } from './text.js';
import { loadKnowledge } from './knowledge.js';
import { enrichAll } from './products.js';
import { parseMessage } from './parse.js';
import { SEARCH_NOISE, INTIMATE_KEYS, explicitIntimate } from './intent.js';
import { kidFacts, kidSubjectOf, ageMonthsOf } from './convo.js';
import { isKidsPiece, bandsFromProduct, SHOE_KEYS, ageLabel } from './childfit.js';
import { dice } from './learn.js';

const NOISE = new Set(['عاوز', 'عايز', 'عاوزه', 'عايزه', 'محتاج', 'محتاجه', 'ممكن', 'لو', 'سمحت', 'انا', 'ليا', 'لي', 'عندي', 'عنده', 'عندها', 'ولد', 'بنت', 'ولادي', 'بناتي', 'اطفال', 'طفل', 'طفله', 'لولد', 'لبنت', 'لطفل', 'سنه', 'سنين', 'سنوات', 'شهر', 'شهور', 'عمره', 'عمرها', 'حاجه', 'حاجات', 'لبس', 'هدوم', 'ملابس', 'مقاس', 'سايز', 'ميزانيتي', 'تحت', 'اقل', 'من', 'في', 'على', 'علي', 'مع', 'و', 'او', 'ده', 'دي', 'ايه', 'اي', 'فيه', 'عندكم', 'عندك', 'بس', 'كمان', 'تاني', 'تانيه', 'غيره', 'جنيه', 'رجالي', 'حريمي', 'نسائي', 'رجالى', 'حريمى', 'لمولود', 'مولود', 'جديد', 'رضيع', 'بيبي', 'جديده', 'سنتين', 'شهرين', 'عامين', 'عام', 'اشهر', 'بنتي', 'ابني', 'ولدي', 'لبنتي', 'لابني', 'للبنت', 'للولد', 'عيد', 'للعيد', 'مدرسه', 'للمدرسه']);
const stem = (w) => { let x = String(w).replace(/^(ال|لل|بال|وال)/, ''); if (x.length > 4 && /ات$/.test(x)) x = x.replace(/ات$/, 'ه'); return x.replace(/[ةه]$/, 'ه'); };
export const contentTokens = (text) => norm(text).split(' ').filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !NOISE.has(w) && !SEARCH_NOISE.has(w) && !SEARCH_NOISE.has(w.replace(/^(ال|لل|بال)/, ''))).map(stem);

const aliasCache = new WeakMap();
/** كلمات اتعلّمت من الكتالوج: token → key (لو ظهرت في ≥2 منتج و≥80% منهم بنفس النوع) */
export function learnedAliases(enriched, K = loadKnowledge()) {
  if (aliasCache.has(enriched)) return aliasCache.get(enriched);
  const known = new Set(); for (const phrase of K.index.exact.keys()) for (const w of phrase.split(' ')) known.add(stem(w));
  const by = new Map();
  for (const p of enriched) { if (!p.key) continue; for (const t of new Set(contentTokens(`${p.name_ar || ''} ${p.name_en || ''}`))) { if (known.has(t) || !/[؀-ۿ]/.test(t)) continue; const e = by.get(t) || { n: 0, keys: new Map() }; e.n += 1; e.keys.set(p.key, (e.keys.get(p.key) || 0) + 1); by.set(t, e); } }
  const out = new Map();
  for (const [t, e] of by) { if (e.n < 3) continue; const [k, c] = [...e.keys.entries()].sort((a, b) => b[1] - a[1])[0]; if (c / e.n >= 0.9) out.set(t, k); }
  aliasCache.set(enriched, out); return out;
}

/** القطعة تنفع للطفل ده؟ (قطعة أطفال، للجنس ده، وسنها بيشمل سن الطفل؛ سن مجهول = لا) */
export function fitsKid(p, facts) {
  if (!p || !isKidsPiece(p) || !(KID_ALLOWED[facts.who] || KID_ALLOWED.baby).includes(p.gender)) return false;
  if (facts.months == null) return true;
  return bandsFromProduct(p, SHOE_KEYS.has(p.key)).some((b) => b.min <= facts.months && facts.months <= b.max);
}
const KID_ALLOWED = { boys: ['boys', 'kids'], girls: ['girls', 'kids'], baby: ['boys', 'girls', 'kids'], newborn: ['boys', 'girls', 'kids'] };

/** نص فشل من المحرك: مفيش لوكات ومفيش سؤال مفيد */
export const isFailure = (res) => !!res && !(res.blocks?.tabs?.length) && (res.state === 'none' || (res.state === 'chat' && /(ملقتش|مش لاقية|مش متسجلة|مفهمتش|مش لاقيه)/.test(res.say || '')));

/**
 * hits مرتبة لطلب العميل، أو [] لو مفيش حاجة مؤكدة.
 * messages: كل المحادثة (آخر رسالة = الطلب)؛ rows: صفوف الكتالوج الخام.
 */
export function rescueSearch(messages, rows, { K = loadKnowledge(), limit = 3 } = {}) {
  const list = Array.isArray(messages) ? messages : []; const last = [...list].reverse().find((m) => m?.role === 'user' && typeof m.content === 'string'); if (!last) return null;
  const userTexts = list.filter((m) => m?.role === 'user' && typeof m.content === 'string').map((m) => m.content);
  const text = userTexts.slice(-3).join(' '); const enriched = (Array.isArray(rows) && rows.length && rows[0].formality !== undefined && 'inStock' in rows[0]) ? rows : enrichAll(rows || [], K);
  let parsed; try { parsed = parseMessage(text, {}); } catch { parsed = { persons: [], garments: [] }; }
  const facts = kidFacts(list) || (kidSubjectOf(text) ? { who: kidSubjectOf(text), months: ageMonthsOf(text) } : null);
  const aliases = learnedAliases(enriched, K);
  const toks = contentTokens(text);
  const wantKeys = new Set((parsed.garments || []).map((g) => g.key));
  for (const t of toks) if (aliases.has(t)) wantKeys.add(aliases.get(t));
  const shoeAsk = [...wantKeys].some((k) => SHOE_KEYS.has(k));
  const adult = !facts && (parsed.persons || []).find((x) => ['men', 'women', 'women_hijab'].includes(x));
  const okGender = adult ? (adult === 'men' ? ['men', 'unisex'] : ['women', 'unisex']) : null;
  const intimateOk = explicitIntimate(text);
  const budget = parsed.budget?.value && parsed.budget.kind !== 'total' ? Number(parsed.budget.value) : (parsed.budget?.value ? Number(parsed.budget.value) : null);
  const scored = [];
  for (const p of enriched) {
    if (!p || p.typeConflict || p.colorConflict || p.sizeConflict || p.audienceConflict || p.notFashion || Number(p.photo_mismatch) === 1 || p.inStock === false) continue;
    if (!intimateOk && INTIMATE_KEYS.has(p.key)) continue;
    if (facts) {
      if (!fitsKid(p, facts)) continue;
    } else if (okGender && !okGender.includes(p.gender)) continue;
    const hay = norm(`${p.name_ar || ''} ${p.name_en || ''} ${p.cat_text || ''}`); const hs = hay.split(' ').map(stem);
    const keyHit = wantKeys.has(p.key) ? 1 : 0;
    const hits = toks.filter((t) => !aliases.has(t) && hs.some((h) => h === t || (t.length >= 4 && (h.startsWith(t) || t.startsWith(h) && h.length >= 4)) || dice(h, t) >= 0.82)).length;
    const wanted = toks.filter((t) => !aliases.has(t)).length;
    const audienceOnly = !toks.length && !wantKeys.size && !!facts;
    if (!audienceOnly && !keyHit && !(wanted && hits >= (wanted >= 2 ? 1 : wanted))) continue;
    scored.push({ p, s: keyHit * 5 + hits * 3 - (budget && Number(p.price) > budget ? 100 : 0) - (Number(p.price) || 0) / 1e6 });
  }
  scored.sort((a, b) => b.s - a.s);
  const seen = new Set(); const out = [];
  for (const { p, s } of scored) { if (s < -50) continue; const sig = `${p.key}|${p.name_ar}`; if (seen.has(sig)) continue; seen.add(sig); out.push(p); if (out.length >= limit) break; }
  return out.length ? { hits: out, facts } : null;
}

export function rescueReply(found, K = loadKnowledge(), base = {}) {
  const { hits, facts } = found;
  const items = hits.map((p) => ({ id: p.id, key: p.key, label: String(K.items.get(p.key)?.ar || '').replace(/\s*\(.*?\)\s*/g, '').split(' / ')[0].trim() || (p.cat_text || '').split(' ')[0] || p.dept_name || 'منتج', name: p.name_ar || p.name_en, price: p.price, store: p.store_slug || null, image: p.image || p.image_url || p.thumb || null, colors: p.colorKeys || [], alts: [] }));
  const age = facts?.months == null ? null : facts.months <= 1 || facts.who === 'newborn' ? 'حديثي الولادة' : facts.months < 24 ? `${facts.months} شهور` : `${Math.round(facts.months / 12)} سنين`;
  const say = facts ? `دي قطع من المتاح مناسبة${age ? (facts.months <= 1 || facts.who === 'newborn' ? ' لحديثي الولادة' : ` لسن ${age}`) : ' للأطفال'}، لقيتها بالبحث في المحلات (مش طقم كامل):` : 'دي أقرب القطع اللي لقيتها لطلبك في المحلات:';
  return { ...base, state: 'full', intent: 'shop', say, tips: [], styleTips: [], questions: [], missing: [], relaxed: [], rescued: true,
    blocks: { tabs: [{ id: 'search', label: 'النتايج', look: null, items, subtotal: items.reduce((t, i) => t + (Number(i.price) || 0), 0), missing: [] }], total: 0, budget: null, over: 0, palette: [], couple: false } };
}

/** كلمة اتعلّمناها من الكتالوج (كروكس → شبشب) بتتبدّل بالكلمة اللي المحرك بيفهمها، لو الجملة مفيهاش قطعة معروفة. */
export function learnedRewrite(text, enriched, K = loadKnowledge()) {
  if (!Array.isArray(enriched) || !enriched.length) return text;
  const aliases = learnedAliases(enriched, K); if (!aliases.size) return text;
  let parsed; try { parsed = parseMessage(text, {}); } catch { return text; }
  if (parsed.garments?.length) return text;
  let out = text;
  for (const w of String(text).split(/\s+/)) {
    const key = aliases.get(stem(norm(w).replace(/[^؀-ۿ]/g, ''))); if (!key) continue;
    const canon = String(K.items.get(key)?.ar || '').replace(/\s*\(.*?\)\s*/g, '').split(' / ')[0].trim(); if (!canon) continue;
    out = out.replace(w, canon);
  }
  return out;
}

/** حارس عام: لو المحادثة عن طفل، أي قطعة مش مناسبة لسنه/جنسه بتتشال من الرد (حتى لو المحرك اختارها). لو ماتبقاش حاجة الرد بيبقى فاشل فيتجرّب الإنقاذ. */
export function kidGuard(result, messages, enriched) {
  const facts = kidFacts(messages); const tabs = result?.blocks?.tabs;
  if (!facts || !Array.isArray(tabs) || !tabs.length) return result;
  const byId = new Map(enriched.map((p) => [p.id, p])); let changed = false;
  const kept = [];
  for (const t of tabs) {
    const ok = (t.items || []).filter((it) => fitsKid(byId.get(it.id), facts));
    if (t.id === 'search') { if (ok.length !== (t.items || []).length) changed = true; if (ok.length) kept.push({ ...t, items: ok, subtotal: ok.reduce((n, i) => n + (Number(i.price) || 0), 0) }); }
    else if (ok.length === (t.items || []).length) kept.push(t); else changed = true;
  }
  if (!changed) return result;
  if (kept.length) return { ...result, blocks: { ...result.blocks, tabs: kept } };
  return { ...result, state: 'none', blocks: null, say: 'ملقتش قطعة مناسبة للسن ده.' };
}
