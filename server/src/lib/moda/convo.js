/**
 * ذاكرة المحادثة: بتفتكر «مين اللبس له» (ولد/بنت/رضيع + السن) من أي رسالة فاتت وبتكمّل بيها الرسايل اللي بعدها.
 * من غيرها كل رسالة كانت بتتفهم لوحدها: «عندي ولد عنده 3 سنين» ثم «تيشيرت وبنطلون» كانت بترجع لبس رجالي.
 * مفيش جمل ثابتة لكل حالة: بنستخرج حقائق (من/سن) ونضيفها للرسالة الجاية لو ناقصة.
 */
import { norm } from './text.js';
import { parseMessage } from './parse.js';

const KID_WORDS = [
  ['boys', /(^| )(ولد|ابني|ابنى|ولادي|اولادي|صبي|ولاد)( |$)/],
  ['girls', /(^| )(بنت|بنتي|بنتى|ابنتي|بناتي|بنات)( |$)/],
  ['baby', /(^| )(رضيع|رضيعه|بيبي|بيبى|baby|طفل|طفله|اطفال)( |$)/],
  ['newborn', /(^| )(مولود|مولوده|حديث الولاده|حديثي الولاده|نيو بورن|نيوبورن|newborn)( |$)/],
];
const ADULT_CUES = /(^| )(انا (بنت|ولد|راجل|ست|شاب|واحده|واحد)|ليا|لنفسي|لنفسى|لمراتي|لزوجتي|لجوزي|لخطيبي|لخطيبتي|لماما|لامي|لبابا|لابويا|محجبه|راجل|ست|انا راجل|انا ست)( |$)/;

/** السن بالشهور من نص (سنتين / 3 سنين / شهر / 6 شهور)، أو null. */
export function ageMonthsOf(raw) {
  const n = norm(raw);
  let m = n.match(/(^| )(\d{1,2}) ?(سنه|سنين|سنوات|عام|اعوام)( |$)/); if (m) return Number(m[2]) * 12;
  m = n.match(/(^| )(\d{1,2}) ?(شهر|شهور|اشهر)( |$)/); if (m) return Number(m[2]);
  if (/(^| )(سنتين|عامين)( |$)/.test(n)) return 24;
  if (/(^| )شهرين( |$)/.test(n)) return 2;
  if (/(^| )(عمره|عمرها|عنده|عندها) (شهر|سنه|عام)( |$)/.test(n)) return /شهر/.test(n.match(/(عمره|عمرها|عنده|عندها) (شهر|سنه|عام)/)[2]) ? 1 : 12;
  if (/(^| )(مولود|مولوده|حديث الولاده|حديثي الولاده|نيو بورن|نيوبورن|newborn)( |$)/.test(n)) return 1;
  return null;
}

export function kidSubjectOf(raw) {
  const n = norm(raw).replace(/(^| )انا (بنت|ولد|راجل|ست|شاب)( |$)/g, ' '); // «انا بنت» = المتكلمة نفسها، مش طفل
  const hit = KID_WORDS.find(([, re]) => re.test(n));
  return hit ? hit[0] : null;
}

/** آخر حقائق عن الطفل من رسايل العميل (الأحدث يكسب)، أو null لو العميل اتكلم عن نفسه/كبير بعد كده. */
export function kidFacts(messages) {
  const users = (messages || []).filter((m) => m?.role === 'user' && typeof m.content === 'string').map((m) => m.content);
  let who = null; let months = null;
  for (const t of users) {
    const n = norm(t); const s = kidSubjectOf(t); const a = ageMonthsOf(t);
    if (s) { who = s; if (a != null && a < 192) months = a; else if (s === 'newborn') months = 1; else if (a == null) months = months; }
    else if (ADULT_CUES.test(n)) { who = null; months = null; }
    else if (who && a != null && a < 192 && /(^| )(عمر|سن|عنده|عندها)/.test(n)) months = a; // «بنت عمرها شهر» بعد «ولد/بنت» بتحدّث السن
  }
  return who ? { who, months } : null;
}

const phraseOf = (f) => {
  const who = f.who === 'boys' ? 'لولد' : f.who === 'girls' ? 'لبنت' : f.who === 'newborn' ? 'لمولود جديد' : 'لطفل';
  if (f.months == null || f.who === 'newborn') return who;
  const age = f.months < 24 ? (f.months <= 1 ? 'عمره شهر' : `عمره ${f.months} شهور`) : `عنده ${Math.round(f.months / 12)} سنين`;
  return `${who} ${age}`;
};

/** لو آخر رسالة من غير مين/سن، بنضيف حقائق الطفل من المحادثة. بيرجّع نص جديد أو null (مفيش تغيير). */
export function carryKid(messages) {
  const list = Array.isArray(messages) ? messages : []; const last = list[list.length - 1];
  if (last?.role !== 'user' || typeof last.content !== 'string') return null;
  const n = norm(last.content);
  if (kidSubjectOf(last.content) || ADULT_CUES.test(n) || n.length < 3) return null;
  const f = kidFacts(list.slice(0, -1)); if (!f) return null;
  if (/(^| )(مقاس|سايز)( |$)/.test(n) && !/(^| )(عاوز|عايز|عاوزه|عايزه)/.test(n) && n.split(' ').length <= 3) return null; // إجابة مقاس بس
  return `${last.content.trim()} ${phraseOf(f)}`;
}

/** طلب طفل من غير قطعة ولا مناسبة («عندي مولود جديد عاوزة لبس»): بنسيب الموضوع والسن بس، فمحرك تويلا يسأل ولد ولا بنت بدل «القطعة مش متسجلة». */
export function simplifyKidRequest(text) {
  const s = kidSubjectOf(text); if (!s) return text;
  let p; try { p = parseMessage(String(text), {}); } catch { return text; }
  if (p.garments?.length || p.context || p.budget || p.ownedPieces?.length) return text;
  if (s !== 'newborn') return text;
  const a = ageMonthsOf(text);
  return a != null && s !== 'newborn' ? `عاوز حاجة لطفل ${a < 24 ? `عمره ${a} شهور` : `عنده ${Math.round(a / 12)} سنين`}` : 'عاوز حاجة لمولود جديد';
}

/** «ولد سنتين عاوز طقم» / «ولد عنده سنتين عاوز طقم» / «بنت عمرها 6 شهور»: بنطلّع الطفل والسن ونكتبهم بالصيغة اللي المحلل بيفهمها («لولد عنده 2 سنين») في آخر الجملة. */
export function canonicalKid(text) {
  const n = norm(text); const s = kidSubjectOf(text);
  if (s !== 'boys' && s !== 'girls') return text;
  const a = ageMonthsOf(text); if (a == null || a >= 192) return text;
  if (/(^| )ل(ولد|بنت|طفل)( |$)/.test(n) && /(^| )\d{1,2} ?(سنه|سنين|سنوات|شهر|شهور)( |$)/.test(n)) return text; // already canonical
  let rest = n.replace(/(^| )(عمره|عمرها|عنده|عندها)( |$)/g, ' ').replace(/(^| )(\d{1,2} ?(سنه|سنين|سنوات|شهر|شهور|اشهر)|سنتين|شهرين|عامين)( |$)/g, ' ').replace(/(^| )(عندي|ل?ولد|ل?بنت|ابني|بنتي|ولدي|لابني|لبنتي)( |$)/g, ' ').replace(/\s+/g, ' ').trim();
  const who = s === 'boys' ? 'لولد عنده' : 'لبنت عندها';
  const age = a < 24 ? `${Math.max(1, a)} شهور` : `${Math.round(a / 12)} سنين`;
  return `${rest || 'عاوز حاجة'} ${who} ${age}`.trim();
}

/** «مقاس 38» لوحدها بعد طلب قطعة = مقاس القطعة دي: بنكمّلها بالطلب اللي قبلها بدل ما نبدأ من الأول. */
export function carryTopic(messages) {
  const list = Array.isArray(messages) ? messages : []; const last = list[list.length - 1];
  if (last?.role !== 'user' || typeof last.content !== 'string') return null;
  const n = norm(last.content);
  if (!/^(?:مقاس |سايز |size )?(?:\d{2}|xxs|xs|s|m|l|xl|xxl|xxxl)$/.test(n)) return null;
  const prev = [...list.slice(0, -1)].reverse().find((m) => m?.role === 'user' && typeof m.content === 'string');
  return prev ? `${prev.content.trim()} مقاس ${last.content.replace(/^(?:مقاس|سايز)\s*/i, '').trim()}` : null;
}
