/**
 * Last look at Twyla's reply before the shopper sees it (QA on the live chat, Dec 2026). No model, no guessing: it only uses the shops' real
 * products and the real delivery price list.
 *  - «التوصيل بكام لبنها؟» gets the price, not a paragraph about how prices work
 *  - one asked piece («هودي رجالي») gets a few choices, not a single card
 *  - an evening dress is never answered with a winter tracksuit: she says there is none at that price and shows the nearest dresses
 *  - «غيرلي البنطلون» never brings the same trousers again
 *  - no dead end after three questions: single pieces when a full outfit does not pass the quality bar
 */
import { norm } from './text.js';
import { matchFaq } from './faq.js';
import { INTIMATE_KEYS } from './intent.js';

const MAX = 6;
const nf = (n) => Number(n || 0).toLocaleString('en-US');
const tabsOf = (r) => r?.blocks?.tabs || [];
const picksOf = (r) => tabsOf(r).flatMap((t) => t.items || []);
const nameOf = (K, key) => String(K.items.get(key)?.ar || '').replace(/\s*\(.*?\)\s*/g, '').split(' / ')[0].trim();
const usable = (p) => p && !p.typeConflict && !p.colorConflict && !p.sizeConflict && !p.audienceConflict && !p.notFashion && Number(p.photo_mismatch) !== 1 && p.inStock !== false;
const colorsOf = (p) => new Set(p.colorKeys || []);

const asItem = (K, p) => ({ id: p.id, key: p.key, label: nameOf(K, p.key) || 'منتج', name: p.name_ar || p.name_en, price: p.price, store: p.store_slug || null, image: p.image || p.image_url || p.thumb || null, alts: [] });
const listing = (result, K, products, say) => {
  const items = products.map((p) => asItem(K, p));
  return { ...result, state: 'full', intent: 'shop', say, tips: [], styleTips: [], questions: [], missing: [], relaxed: [],
    blocks: { tabs: [{ id: 'search', label: 'النتايج', look: null, items, subtotal: items.reduce((t, i) => t + (Number(i.price) || 0), 0), missing: [] }], total: 0, budget: null, over: 0, palette: [], couple: false },
    session: { ...(result.session || {}), pending: false, pendingQuestion: null, shown: [...new Set([...(result.session?.shown || []), ...products.map((p) => p.id)])] } };
};

/* ---- delivery price ---- */
const GOVS = { 'القاهره': 'Cairo', 'الجيزه': 'Giza', 'الاسكندريه': 'Alexandria', 'اسكندريه': 'Alexandria', 'الشرقيه': 'Sharqia', 'المنوفيه': 'Monufia', 'الغربيه': 'Gharbia', 'الدقهليه': 'Dakahlia', 'البحيره': 'Beheira', 'كفر الشيخ': 'KafrElSheikh', 'دمياط': 'Damietta', 'بورسعيد': 'PortSaid', 'الاسماعيليه': 'Ismailia', 'السويس': 'Suez', 'الفيوم': 'Faiyum', 'بني سويف': 'BeniSuef', 'المنيا': 'Minya', 'اسيوط': 'Asyut', 'سوهاج': 'Sohag', 'قنا': 'Qena', 'الاقصر': 'Luxor', 'اسوان': 'Aswan' };
const GOV_SHOWN = { 'القاهره': 'القاهرة', 'الجيزه': 'الجيزة', 'الاسكندريه': 'الإسكندرية', 'اسكندريه': 'الإسكندرية', 'الشرقيه': 'الشرقية', 'المنوفيه': 'المنوفية', 'الغربيه': 'الغربية', 'الدقهليه': 'الدقهلية', 'البحيره': 'البحيرة', 'الاسماعيليه': 'الإسماعيلية', 'اسيوط': 'أسيوط', 'الاقصر': 'الأقصر', 'اسوان': 'أسوان' };
/** the same rule as the checkout: only a price for this area (or its governorate) is a promise, never the general fallback */
const priced = (r) => Boolean(r?.matched) && ['city', 'governorate_fee'].includes(r.scope);
/** «للقاهره» → «القاهره», «لبنها» → «بنها»: every way the place may be glued to «ل / في» */
const placeForms = (text) => {
  const words = norm(text).replace(/[؟?!.,،]/g, ' ').split(/\s+/).filter(Boolean);
  const un = (w) => [w, ...(w.startsWith('لل') ? [`ال${w.slice(2)}`] : []), ...(/^[لفب]/.test(w) && w.length > 3 ? [w.slice(1)] : [])];
  const out = new Set();
  words.forEach((w, i) => { for (const a of un(w)) { out.add(a); if (words[i + 1]) { out.add(`${a} ${words[i + 1]}`); if (words[i + 2]) out.add(`${a} ${words[i + 1]} ${words[i + 2]}`); } } });
  return out;
};
/** cities: names on the price list. rate(gov, city) → { matched, fee }. Returns the sentence, or null when no known place was named. */
export function deliveryAnswer(text, { cities = [], rate }) {
  if (!['shipping_cost', 'shipping_where'].includes(matchFaq(text))) return null;
  const forms = placeForms(text);
  const city = cities.filter((c) => c && c !== '*' && forms.has(norm(c))).sort((a, b) => b.length - a.length)[0];
  const govAr = Object.keys(GOVS).filter((g) => forms.has(g)).sort((a, b) => b.length - a.length)[0];
  const tail = 'والدفع كاش عند الاستلام.';
  if (city) {
    const r = rate('Qalyubia', city);
    if (priced(r)) return Number(r.fee) > 0 ? `التوصيل لـ${city} ${nf(r.fee)} جنيه لطلب من محل واحد، ${tail} لو طلبت من كذا محل، الإجمالي بيظهرلك قبل ما تأكد.` : `التوصيل لـ${city} مجاني، ${tail}`;
  }
  if (govAr) {
    const r = rate(GOVS[govAr], ''); const shown = GOV_SHOWN[govAr] || govAr;
    if (priced(r)) return `التوصيل لـ${shown} ${nf(r.fee)} جنيه لطلب من محل واحد، ${tail}`;
    return `بنستقبل طلبات من ${shown}. سعر التوصيل ليها بيتحدد حسب المكان، وفريق Twist بيبلغك بيه وتوافق عليه قبل ما نبعت المندوب. اعمل الطلب عادي، مش هتدفع حاجة دلوقتي.`;
  }
  return null;
}

/* ---- things the shops do not sell ---- */
const NOT_SOLD = /(^| )(ايفون|iphone|موبايل|موبيل|تليفون|لابتوب|لاب توب|laptop|تلفزيون|شاشه|بلايستيشن|playstation|تابلت|ايباد|ipad|سماعات|ثلاجه|غساله|بوتاجاز|عربيه للبيع|شقه)( |$)/;

/**
 * result: what the engine answered. text: the shopper's last message. products: the enriched catalogue. shownBefore: ids on screen before this turn.
 */
export function careForReply(result, { text = '', products = [], K, delivery = null, shownBefore = [], soldOut = null } = {}) {
  if (!result || !K) return result;
  const n = ` ${norm(text)} `; const parsed = result.parsed || {}; const garments = parsed.garments || [];
  const chat = (say) => ({ ...result, state: 'chat', intent: 'faq', say, blocks: null, questions: [], tips: [], styleTips: [], missing: [], relaxed: [] });

  if (!garments.length && delivery) { const say = deliveryAnswer(text, delivery); if (say) return chat(say); }
  if (!garments.length && !picksOf(result).length && NOT_SOLD.test(n)) return chat('مابنبيعش أجهزة. Twist بيجمع محلات اللبس والجزم والشنط والإكسسوارات والتجميل اللي حواليك. قولي عايز تلبس إيه أو لأنهي مناسبة وأنا أدورلك.');

  const familyOf = (key) => K.items.get(key)?.family || null;
  const asked = parsed.persons?.length ? parsed.persons : parsed.genderHint === 'female' ? ['women'] : parsed.genderHint === 'male' ? ['men'] : [];
  const hijab = asked.includes('women_hijab');
  const persons = [...new Set(asked.map((p) => (p === 'women_hijab' ? 'women' : p)))];
  if (persons.some((p) => !['men', 'women'].includes(p)) || persons.length > 1) return result; // children have their own age rules in the engine
  const forPerson = (p) => (persons.length ? !p.gender || p.gender === 'unisex' || p.gender === persons[0] : !['boys', 'girls', 'kids', 'baby'].includes(p.gender));
  const budget = Number(parsed.budget?.value) || null;
  const asksIntimate = garments.some((g) => INTIMATE_KEYS.has(g.key));
  const pool = products.filter((p) => usable(p) && p.key && forPerson(p) && (asksIntimate || !INTIMATE_KEYS.has(p.key)) && !(hijab && (p.sleeveless || /(حمالات|كت|اوف شولدر|قصير)/.test(norm(p.name_ar)))));
  const buyable = (list) => { if (!soldOut || !list.length) return list; const out = soldOut(list.map((p) => p.id)); return list.filter((p) => !out.has(p.id)); }; // variants all at zero = not offered
  const inBudget = (p) => !budget || Number(p.price) <= budget;
  const picks = picksOf(result);
  const evening = ['wedding', 'evening_out', 'engagement', 'katb_ketab', 'party'].includes(parsed.contextEffective || parsed.context) || /(سواريه|سهر)/.test(n);

  // «غيرلي البنطلون»: something else, never the one already on screen
  if (garments.length === 1 && shownBefore.length && /(غير|بدل|تاني|تانيه)/.test(n) && picks.every((x) => shownBefore.includes(x.id))) {
    const fam = familyOf(garments[0].key); const old = products.find((p) => shownBefore.includes(p.id) && familyOf(p.key) === fam);
    const others = pool.filter((p) => familyOf(p.key) === fam && !shownBefore.includes(p.id) && (!garments[0].color || colorsOf(p).has(garments[0].color)))
      .sort((a, b) => Math.abs(a.price - (old?.price || a.price)) - Math.abs(b.price - (old?.price || b.price)));
    const free = buyable(others.slice(0, 30));
    if (free.length) return listing(result, K, free.slice(0, MAX), `دي اختيارات تانية بدل ${old ? `«${old.name_ar}»` : 'القطعة دي'}. اختار اللي يعجبك:`);
    return old ? chat(`«${old.name_ar}» هو الوحيد المناسب المتاح دلوقتي. قولي لون أو نوع تاني وأدورلك عليه.`) : result;
  }

  if (garments.length === 1 && !(parsed.ownedPieces || []).length) {
    const g = garments[0]; const fam = familyOf(g.key); const label = nameOf(K, g.key) || 'القطعة';
    const sameFamily = buyable(pool.filter((p) => familyOf(p.key) === fam));
    const wrongType = picks.length > 0 && !picks.some((x) => familyOf(x.key) === fam);
    // a bag or a watch does not need «لمين؟» before showing anything
    const needless = result.state === 'clarify' && ['bags', 'accessories'].includes(fam);
    const single = picks.length === 1 && ['full', 'alternatives'].includes(result.state) && !result.brainReply;
    if (wrongType || (evening && fam === 'dresses' && picks.length <= 1)) {
      // «فستان» means a dress: the same family also holds two-piece sets and jumpsuits
      const dressAsked = fam === 'dresses' && String(g.key).startsWith('dress');
      const right = sameFamily.filter((p) => (!dressAsked || String(p.key).startsWith('dress')) && (!(evening && dressAsked) || (p.key !== 'dress_casual' && !/(كاجوال|بيتي|صيفي|لانجيري|لانجري|رقص)/.test(norm(p.name_ar)))));
      const exact = right.filter((p) => inBudget(p) && (!g.color || colorsOf(p).has(g.color)));
      if (exact.length) return listing(result, K, exact.slice(0, MAX), `لقيتلك ${exact.length === 1 ? 'ده' : 'دول'} من اللي طلبته بالظبط:`);
      const near = [...right].sort((a, b) => (inBudget(b) - inBudget(a)) || ((g.color ? colorsOf(b).has(g.color) : 0) - (g.color ? colorsOf(a).has(g.color) : 0)) || a.price - b.price);
      const what = String(g.text || label).trim();
      if (near.length) return listing(result, K, near.slice(0, MAX), `مفيش «${what}»${g.color ? ' باللون ده' : ''}${budget ? ` في حدود ${nf(budget)} جنيه` : ''} دلوقتي. دي أقرب حاجات من نفس النوع:`);
      if (wrongType) return { ...result, say: `مفيش «${what}» في المحلات دلوقتي، بس ده أقرب بديل لقيته. لو مش مناسب قولي وأدورلك على حاجة تانية.` };
      return result;
    }
    if (needless || single) {
      const first = needless ? null : products.find((p) => p.id === picks[0].id);
      const key = first?.key || g.key;
      const fits = (p) => p.key === key && inBudget(p) && (!g.color || colorsOf(p).has(g.color)) && (!parsed.size || !p.size_list || String(p.size_list).toUpperCase().split(',').map((s) => s.trim()).includes(String(parsed.size).toUpperCase()));
      const more = sameFamily.filter((p) => p.id !== first?.id && fits(p));
      const all = [first, ...more].filter(Boolean).slice(0, MAX);
      if (all.length > 1 || (needless && all.length)) return listing(result, K, all, `لقيتلك ${all.length === 1 ? 'اختيار مناسب' : all.length === 2 ? 'اختيارين' : `${all.length} اختيارات`} لطلبك. افتح اللي يعجبك وشوف المقاسات والألوان:`);
    }
  }

  // a full outfit did not pass the quality bar: real pieces for the occasion instead of a closed door
  if (!picks.length && result.state === 'chat' && /مش لاقيه دلوقتي طقم/.test(norm(result.say || '')) && persons.length === 1 && evening) {
    const fams = persons[0] === 'women' ? ['dresses'] : ['suiting', 'tops'];
    const list = buyable(pool.filter((p) => fams.includes(familyOf(p.key)) && !/(لانجيري|لانجري|رقص|بيتي)/.test(norm(p.name_ar)) && (persons[0] === 'men' || (String(p.key).startsWith('dress') && (!evening || p.key !== 'dress_casual'))))).sort((a, b) => (inBudget(b) - inBudget(a)) || (evening ? b.price - a.price : a.price - b.price));
    const ok = list.filter(inBudget); const show = (ok.length ? ok : [...list].sort((a, b) => a.price - b.price)).slice(0, MAX);
    if (show.length) return listing(result, K, show, `ملقيتش طقم كامل متناسق${budget ? ` بـ${nf(budget)} جنيه` : ''}، بس دي ${persons[0] === 'women' ? 'فساتين' : 'قطع'} ${ok.length && budget ? 'في ميزانيتك' : 'قريبة من طلبك'}. اختار واحدة وأكملّك عليها:`);
  }
  return result;
}

/** One time budget for all the language-model steps of a reply: when it is used up the engine carries on with its own rules (replies used to take 14–17 s). */
export function withinBudget(fn, deadline) {
  if (typeof fn !== 'function') return fn;
  return async (a) => {
    const left = deadline - Date.now(); if (left < 400) return null;
    let t; const stop = new Promise((ok) => { t = setTimeout(() => ok(null), left); });
    try { return await Promise.race([fn(a), stop]); } finally { clearTimeout(t); }
  };
}
