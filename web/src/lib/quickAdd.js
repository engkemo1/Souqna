/** The rules of the quick-add screen that need no page: which questions a section asks, the name it puts together, and what is sent to the server. */
const SIZED = ['clothes', 'abaya', 'kids', 'shoes', 'kids_shoes'];
export const asksSizes = (kind) => SIZED.includes(kind);
export const asksVolume = (kind) => kind === 'perfume' || kind === 'beauty';
/** a perfume or a cream is found by its brand and name: nothing sensible can be put together for it */
export const autoNames = (kind) => !asksVolume(kind);

export const DETAILS = {
  clothes: ['سادة', 'مشجر', 'مطرز', 'مخطط', 'قطيفة', 'تريكو', 'جينز', 'ستان', 'مبطن فرو', 'واسع', 'شتوي', 'صيفي'],
  abaya: ['سادة', 'مطرزة', 'مشجرة', 'قطيفة', 'كريب', 'استقبال', 'خليجي', 'مفتوحة', 'مقفولة'],
  kids: ['سادة', 'برسمة', 'قطيفة', 'تريكو', 'ميلتون', 'مبطن فرو', 'قطعتين', '3 قطع', 'شتوي', 'صيفي'],
  shoes: ['جلد', 'شمواه', 'رياضي', 'برباط', 'بسوستة', 'بكعب', 'فلات', 'ببطانة فرو'],
  kids_shoes: ['جلد', 'رياضي', 'برباط', 'بلزق', 'بإضاءة'],
  one: ['سادة', 'منقوش', 'جلد', 'ستان', 'بفصوص', 'صغير', 'كبير', 'ستانلس'],
  perfume: [], beauty: [],
};
const WHO = { women: 'حريمي', men: 'رجالي' };
/** «جاكيت حريمي مشجر أسود»: the section's word, who it is for, what sets it apart, and the colour when there is only one */
export function composeName(section, { details = [], colors = [], type = '' } = {}) {
  if (!section || !autoNames(section.kind)) return '';
  // a section of several kinds («بلوزات وتيشيرتات وقمصان») cannot name the product until its kind is picked
  const picked = section.types?.options.find((o) => o.v === type);
  if (section.types?.options.some((o) => o.one) && !picked) return '';
  const noun = String(picked?.one || section.noun || '').trim(); const who = WHO[section.root];
  const parts = [noun];
  // some words are only ever for women: «فستان حريمي» says nothing more than «فستان»
  if (who && !noun.includes(who) && !(section.root === 'women' && /فستان|عباي|إسدال|اسدال|طرح|لانجيري|جيب|بلوز/.test(noun))) parts.push(who);
  parts.push(...details);
  if (colors.length === 1) parts.push(colors[0].name_ar);
  return parts.filter(Boolean).join(' ').slice(0, 120);
}

const EN = '0123456789';
export const digits = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => EN['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]).replace(/[^\d]/g, '').slice(0, 7);
export const vkey = (hex, size) => `${hex || ''}|${size || ''}`;

/** what is still missing before it can be published: { field: what to do } in the order of the screen */
export function missing(f, section) {
  const e = {}; const price = Number(f.price); const was = Number(f.was);
  if (!f.media.length) e.media = 'ضيف صورة واحدة على الأقل';
  if (!section) e.section = 'اختار القسم';
  if (!price) e.price = 'اكتب السعر';
  if (f.was && was <= price) e.was = 'السعر قبل الخصم لازم يكون أكبر من سعر البيع';
  if (f.count && total(f) === 0) e.qty = 'اكتب عندك كام قطعة، أو اختار «متوفر»';
  if (String(f.name).trim().length < 2) e.name = 'اكتب اسم المنتج';
  return e;
}
export function total(f) {
  if (!f.colors.length && !f.sizes.length) return Number(f.qty || 0);
  return pairs(f).reduce((n, [c, s]) => n + Number(f.grid[vkey(c, s)] || 0), 0);
}
export const pairs = (f) => (f.colors.length ? f.colors : [null]).flatMap((c) => (f.sizes.length ? f.sizes : [null]).map((s) => [c?.hex || null, s]));

export function toProduct(f, section, status) {
  const hexes = new Set(f.colors.map((c) => c.hex));
  const variants = f.colors.length || f.sizes.length ? pairs(f).map(([color, size]) => ({ color, size, stock: f.count ? Number(f.grid[vkey(color, size)] || 0) : 0 })) : [];
  return {
    name_ar: f.name.trim(), description_ar: f.desc.trim(), price: Number(f.price), compare_at_price: f.was ? Number(f.was) : null,
    ...(section ? { department: section.slug } : {}), ...(section && ['women', 'men'].includes(section.root) ? { audience: section.root } : {}),
    ...(section ? { attrs: { ...(f.brand.trim() && asksVolume(section.kind) ? { brand: f.brand.trim() } : {}), ...(f.type && section.types?.options.some((o) => o.v === f.type) ? { [section.types.key]: f.type } : {}) } } : {}),
    colors: f.colors, sizes: f.sizes, variants, track_stock: f.count, stock: f.count && !variants.length ? Number(f.qty || 0) : 0, no_return: f.noReturn,
    media: f.media.map((m) => m.id), primary_media_id: f.media[0]?.id ?? null, media_colors: Object.fromEntries(f.media.map((m) => [String(m.id), hexes.has(m.colorHex) ? m.colorHex : f.colors.length === 1 ? f.colors[0].hex : null])), status,
  };
}
