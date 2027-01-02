/** «جهاز العروسة»: what her pages share. */
export const GROUPS = [
  { key: 'home', label: 'لبس البيت', items: [['بيجامات', 6], ['قمصان نوم', 6], ['روب', 2], ['عبايات استقبال', 3], ['جلاليب بيت', 3], ['لبس داخلي', 12], ['شرابات', 12], ['شباشب بيت', 3]] },
  { key: 'out', label: 'لبس الخروج', items: [['فساتين خروج', 3], ['فستان سهرة', 1], ['بلوزات', 6], ['بناطيل', 4], ['جيبات', 3], ['عبايات خروج', 2], ['طرح', 10], ['جاكيت أو بالطو', 2], ['شنط', 3], ['أحذية', 4]] },
  { key: 'linen', label: 'مفارش وفوط', items: [['أطقم ملايات', 6], ['لحاف', 2], ['بطاطين', 2], ['كوفرتة', 2], ['مخدات', 4], ['فوط', 12], ['برانس حمام', 2], ['مفارش سفرة', 2], ['ستاير', 2]] },
  { key: 'kitchen', label: 'المطبخ', items: [['طقم حلل', 1], ['طقم صيني', 1], ['أطقم كوبايات', 2], ['طقم معالق وشوك', 1], ['طقم توابل', 1], ['فوط مطبخ', 6]] },
  { key: 'care', label: 'عناية وزينة', items: [['مكياج', 1], ['برفانات', 3], ['كريمات وعناية', 1], ['أدوات شعر', 1], ['إكسسوارات', 3]] },
];
export const GROUP_AR = { ...Object.fromEntries(GROUPS.map((g) => [g.key, g.label])), other: 'حاجات تانية' };
export const GROUP_ORDER = [...GROUPS.map((g) => g.key), 'other'];
/** One tap for who does not know where to begin; every line can be changed. */
export const STARTER = [['home', 'بيجامات', 6], ['home', 'قمصان نوم', 6], ['home', 'روب', 2], ['home', 'لبس داخلي', 12], ['out', 'فساتين خروج', 3], ['out', 'بلوزات', 6], ['out', 'أحذية', 4], ['linen', 'أطقم ملايات', 6], ['linen', 'فوط', 12], ['linen', 'لحاف', 2]];

const GROUP_OF = new Map(GROUPS.flatMap((g) => g.items.map(([name]) => [name, g.key])));
/**
 * What she wrote, as a list: a line (or a comma) for each thing, with its number first if she gave one («6 بيجامات», «لحاف», «- 12 فوطة»).
 * Only a number at the start is a count: «لبس مقاس 40» is one thing. The app reads it the same way (models/bride.dart).
 */
export function readList(text) {
  const out = [];
  for (const raw of String(text || '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660).split(/[\n،,]+/)) {
    const line = raw.trim().replace(/^(?:[-•*–]+|\d{1,2}\s*[.)-])\s*/, '');
    const m = /^(\d{1,3})\s*[x×]?\s+(.{2,})$/.exec(line); const name = (m ? m[2] : line).trim();
    if (name.length < 2) continue;
    const qty = m ? Math.min(500, Math.max(1, Number(m[1]))) : 1; const short = name.slice(0, 80).trim(); const same = out.find((i) => i.name === short);
    if (same) same.qty = Math.min(500, same.qty + qty); else out.push({ name: short, qty, group: GROUP_OF.get(short) || 'other', note: name.slice(80, 280).trim() });
  }
  return out.slice(0, 120);
}
export const writeList = (items) => items.map((i) => `${i.qty > 1 ? `${i.qty} ` : ''}${i.name}${i.note ? ` ${i.note}` : ''}`).join('\n');

export const BRIDE_STATUS_AR = { new: 'وصلنا طلبك', preparing: 'بنجهّزلك الاختيارات', ready: 'الاختيارات جاهزة، اختاري', confirmed: 'وصلتنا اختياراتك', buying: 'بنجهّز جهازك', delivered: 'جهازك وصل', cancelled: 'ملغي' };
export const BRIDE_STEPS = ['الطلب وصل', 'الاختيارات', 'اخترتي', 'بيتجهّز', 'وصل'];
export const brideStep = (s) => ({ new: 0, preparing: 0, ready: 1, confirmed: 2, buying: 3, delivered: 4 })[s] ?? 0;

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthLabel = (v) => { const [y, m] = String(v || '').split('-'); return y && m ? `${MONTHS[Number(m) - 1]} ${y}` : ''; };
export const nextMonths = (n = 24) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });

const KEY = 'bo.bride.mine'; const DRAFT = 'bo.bride.draft';
const read = (k, empty) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? empty; } catch { return empty; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
export const myBrides = () => { const l = read(KEY, []); return Array.isArray(l) ? l.filter((x) => x?.token) : []; };
export const rememberBride = (x) => write(KEY, [x, ...myBrides().filter((y) => y.token !== x.token)].slice(0, 10));
export const forgetBride = (token) => write(KEY, myBrides().filter((y) => y.token !== token));
/** A list like this is written over days: what she typed waits for her on this phone. */
export const readDraft = () => read(DRAFT, null);
export const saveDraft = (v) => write(DRAFT, v);
