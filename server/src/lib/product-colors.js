/** A product's colours and the photos of each one, in one place: the shop's lists, the Twist team's lists and the editors all read them from here. */
import { q, json } from '../db/index.js';
import { mediaMap } from './media.js';

// the same table as web/src/lib/colorName.js and mobile/lib/util/color_name.dart
const TABLE = [
  ['أسود', 'Black', '#111111'], ['أسود', 'Black', '#1C1C1E'], ['أبيض', 'White', '#FFFFFF'], ['أبيض', 'White', '#F4F3EF'], ['رمادي', 'Grey', '#808080'], ['رمادي', 'Grey', '#8E9096'], ['كحلي', 'Navy', '#1F2A44'], ['كحلي', 'Navy', '#1F2B4D'],
  ['أزرق', 'Blue', '#2980B9'], ['أزرق', 'Blue', '#30558F'], ['لبني', 'Light blue', '#A7C7E7'], ['سماوي', 'Sky', '#87CEEB'], ['أحمر', 'Red', '#C0392B'], ['أحمر', 'Red', '#B3343A'], ['نبيتي', 'Burgundy', '#6D1A36'], ['نبيتي', 'Burgundy', '#6E2433'],
  ['أخضر', 'Green', '#2E7D32'], ['أخضر', 'Green', '#3F7A55'], ['زيتي', 'Olive', '#556B2F'], ['زيتي', 'Olive', '#4E5A3A'], ['بيج', 'Beige', '#D8C3A5'], ['بيج', 'Beige', '#D9C6A5'], ['بني', 'Brown', '#6B4423'], ['بني', 'Brown', '#7A5634'],
  ['جملي', 'Camel', '#C19A6B'], ['أصفر', 'Yellow', '#F1C40F'], ['أصفر', 'Yellow', '#E2C044'], ['برتقالي', 'Orange', '#E67E22'], ['برتقالي', 'Orange', '#E07A3A'], ['بنفسجي', 'Purple', '#8E6BBF'], ['بنفسجي', 'Purple', '#6C4E8C'],
  ['بينك', 'Pink', '#F4A6C0'], ['بينك', 'Pink', '#E8A5B5'], ['روز', 'Rose', '#E8A0BF'], ['أوف وايت', 'Off-white', '#F5F5DC'], ['ذهبي', 'Gold', '#D4AF37'], ['فضي', 'Silver', '#C0C0C0'], ['كافيه', 'Coffee', '#8B6B4A'], ['هافان', 'Havana', '#A0714F'],
  ['كشمير', 'Cashmere', '#C8B6A6'], ['بترولي', 'Petrol', '#1F5F6B'], ['مينت', 'Mint', '#A8D8C0'], ['ليموني', 'Lime', '#BFD630'], ['جينز', 'Denim', '#4A6FA5'],
];
const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hsl = ([r, g, b]) => {
  const [R, G, B] = [r / 255, g / 255, b / 255]; const hi = Math.max(R, G, B); const lo = Math.min(R, G, B); const l = (hi + lo) / 2; const d = hi - lo;
  if (d < 0.04) return { h: 0, s: 0, l };
  const h = hi === R ? ((G - B) / d + 6) % 6 : hi === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s: d / (1 - Math.abs(2 * l - 1)), l };
};
const FAMILY = [[15, 'أحمر', 'Red'], [42, 'برتقالي', 'Orange'], [68, 'أصفر', 'Yellow'], [165, 'أخضر', 'Green'], [198, 'تركواز', 'Turquoise'], [255, 'أزرق', 'Blue'], [292, 'بنفسجي', 'Purple'], [345, 'بينك', 'Pink'], [361, 'أحمر', 'Red']];
/** The closest known colour OF THE SAME FAMILY (a dark green is never called navy); otherwise the family's own name with فاتح / غامق. A value that is a word («هافان») is its own name. */
export function nameOfColor(value) {
  const t = rgb(value);
  if (!t) return { name_ar: String(value), name_en: String(value) };
  const a = hsl(t);
  let best = null; let bd = 61;
  for (const [ar, en, h] of TABLE) {
    const c = rgb(h); const b = hsl(c); const gap = Math.abs(a.h - b.h);
    if ((a.s >= 0.2) !== (b.s >= 0.2) || (a.s >= 0.2 && Math.min(gap, 360 - gap) > 28)) continue;
    const d = Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2]); if (d < bd) { bd = d; best = { name_ar: ar, name_en: en }; }
  }
  if (best) return best;
  if (a.s < 0.2) return a.l < 0.2 ? { name_ar: 'أسود', name_en: 'Black' } : a.l > 0.9 ? { name_ar: 'أبيض', name_en: 'White' } : { name_ar: 'رمادي', name_en: 'Grey' };
  if (a.l < 0.4 && a.h >= 15 && a.h < 50) return { name_ar: 'بني', name_en: 'Brown' };
  const [, ar, en] = FAMILY.find(([to]) => a.h < to);
  return a.l < 0.3 ? { name_ar: `${ar} غامق`, name_en: `Dark ${en.toLowerCase()}` } : a.l > 0.75 ? { name_ar: `${ar} فاتح`, name_en: `Light ${en.toLowerCase()}` } : { name_ar: ar, name_en: en };
}

const up = (h) => String(h || '').toUpperCase();
/** The product's own colours, plus any colour that only its sizes/stock rows mention (added from the cashier or by the Twist team), so none is ever hidden. */
export function mergeColors(own, variantColors) {
  const out = (Array.isArray(own) ? own : []).filter((c) => c?.hex);
  const seen = new Set(out.map((c) => up(c.hex)));
  for (const v of variantColors) if (v && !seen.has(up(v))) { seen.add(up(v)); out.push({ hex: v, ...nameOfColor(v) }); }
  return out;
}

const marks = (ids) => ids.map(() => '?').join(',');
/** For a list of product rows: id → { colors, photos (first `max`, main one first, each with the colour it shows), photoCount }. */
export function looksOf(rows, max = 6) {
  const ids = rows.map((p) => p.id);
  if (!ids.length) return new Map();
  const vc = new Map(); const pm = new Map();
  for (const v of q.all(`SELECT DISTINCT product_id, color FROM variants WHERE color IS NOT NULL AND color<>'' AND product_id IN (${marks(ids)})`, ids)) vc.set(v.product_id, [...(vc.get(v.product_id) || []), v.color]);
  for (const m of q.all(`SELECT product_id, media_id, color_hex FROM product_media WHERE product_id IN (${marks(ids)}) ORDER BY product_id, is_primary DESC, position`, ids)) pm.set(m.product_id, [...(pm.get(m.product_id) || []), m]);
  const media = mediaMap([...pm.values()].flatMap((l) => l.slice(0, max).map((m) => m.media_id)));
  return new Map(rows.map((p) => {
    const list = pm.get(p.id) || [];
    return [p.id, {
      colors: mergeColors(json(p.colors_json, []), vc.get(p.id) || []),
      photos: list.slice(0, max).map((m) => (media.get(m.media_id) ? { ...media.get(m.media_id), colorHex: m.color_hex || null } : null)).filter(Boolean),
      photoCount: list.length,
    }];
  }));
}

/**
 * The Twist team changes a product's colours: [{ hex, name_ar, name_en?, was? }] is the whole new list; `was` = the code it had before.
 * A changed code follows into the sizes/stock rows and the photos. A colour taken off leaves with its own stock rows; when the LAST one goes the sizes stay and their stock is added up.
 * Call inside a transaction. Returns { colors, stock? } (stock only when the product is left with no size/colour rows).
 */
export function changeColors(productId, before, next) {
  const list = [];
  for (const c of next) if (!list.some((x) => up(x.hex) === up(c.hex))) list.push(c);
  // two steps, so swapping the codes of two colours does not mix them
  const moved = list.filter((c) => c.was && up(c.was) !== up(c.hex));
  moved.forEach((c, i) => { q.run('UPDATE variants SET color=? WHERE product_id=? AND UPPER(color)=?', [`~${i}`, productId, up(c.was)]); q.run('UPDATE product_media SET color_hex=? WHERE product_id=? AND UPPER(color_hex)=?', [`~${i}`, productId, up(c.was)]); });
  moved.forEach((c, i) => { q.run('UPDATE variants SET color=? WHERE product_id=? AND color=?', [c.hex, productId, `~${i}`]); q.run('UPDATE product_media SET color_hex=? WHERE product_id=? AND color_hex=?', [up(c.hex), productId, `~${i}`]); });
  const kept = new Set(list.map((c) => up(c.hex)));
  let stock;
  if (!list.length && before.length) {
    const rows = q.all('SELECT * FROM variants WHERE product_id=? ORDER BY id', [productId]);
    const bySize = new Map();
    for (const v of rows) {
      const first = bySize.get(v.size || '');
      if (first) { q.run('UPDATE variants SET stock=stock+? WHERE id=?', [v.stock, first]); q.run('DELETE FROM variants WHERE id=?', [v.id]); } else { bySize.set(v.size || '', v.id); q.run('UPDATE variants SET color=NULL WHERE id=?', [v.id]); }
    }
    if (rows.length && !rows.some((v) => v.size)) { stock = rows.reduce((a, v) => a + v.stock, 0); q.run('DELETE FROM variants WHERE product_id=?', [productId]); }
  } else {
    for (const v of q.all("SELECT id, color FROM variants WHERE product_id=? AND color IS NOT NULL AND color<>''", [productId])) if (!kept.has(up(v.color))) q.run('DELETE FROM variants WHERE id=?', [v.id]);
  }
  for (const m of q.all('SELECT media_id, color_hex FROM product_media WHERE product_id=? AND color_hex IS NOT NULL', [productId])) if (!kept.has(up(m.color_hex))) q.run('UPDATE product_media SET color_hex=NULL WHERE product_id=? AND media_id=?', [productId, m.media_id]);
  return { colors: list.map(({ hex, name_ar, name_en }) => ({ hex, name_ar, name_en: name_en || name_ar })), stock };
}
