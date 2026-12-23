/**
 * One-time fix: products whose colour is named gold / silver / champagne / bronze / copper / rose gold (any spelling:
 * ذهبي، دهبي، سيلفر، سلفر، فضي...) or هافان / موف / فوشيا / عنابي... but whose stored colour code is a random tint
 * (older editors picked a colour from the name's letters). Metals are fixed whenever the code is far from the right tone;
 * the other names are fixed only when the code is exactly one of those auto-generated tints (so a colour the shop picked by hand is never touched).
 *
 *   node src/scripts/fix-metal-colors.js            → only LISTS what would change (nothing is written)
 *   node src/scripts/fix-metal-colors.js --apply    → writes it (inside one transaction)
 *
 * Changes, per product: colors_json, variants.color and product_media.color_hex (always the same old → new code, so photos, stock and
 * the colour picker keep matching). A colour whose code is already close to the right metal tone is left alone, and two colours of
 * one product never end up with the same code. Old orders keep what the customer ordered.
 */
const METALS = {
  gold: { hex: '#C9A227', names: ['ذهبي', 'دهبي', 'دهب', 'ذهب', 'جولد', 'جولدن', 'gold', 'golden'] },
  champagne: { hex: '#E0CFA0', names: ['شامبين', 'شامبانيا', 'champagne'] },
  silver: { hex: '#B8BCC2', names: ['فضي', 'سيلفر', 'سيلڤر', 'سلفر', 'سيلفير', 'فضه', 'فضى', 'silver'] },
  bronze: { hex: '#A9743B', names: ['برونزي', 'bronze'] },
  copper: { hex: '#B87333', names: ['نحاسي', 'copper'] },
  rosegold: { hex: '#D9A08C', names: ['روز جولد', 'رزجولد', 'rose gold', 'rosegold'] },
};

export const norm = (v) => String(v || '').toLowerCase().replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
const TABLE = new Map();
for (const m of Object.values(METALS)) for (const n of m.names) TABLE.set(norm(n), m.hex);

// other names the editor knows (same list as the product editor); fixed only when the stored code is an auto-generated tint
const NAMED = {
  'وردي': '#F2A6B8', 'فوشيا': '#C2185B', 'تركواز': '#1AA6A6', 'فيروزي': '#1AA6A6', 'سماوي': '#7EC8E3', 'لبني': '#7EC8E3', 'لافندر': '#B39DDB', 'موف': '#9B68B0', 'موفي': '#9B68B0', 'موڤ': '#9B68B0',
  'هافان': '#8B5A3C', 'هفان': '#8B5A3C', 'هافانا': '#8B5A3C', 'هافاني': '#8B5A3C', 'هافن': '#8B5A3C', 'havana': '#8B5A3C', 'عنابي': '#7B1E3A', 'خمري': '#7B1E3A', 'كاكي': '#A39A6B', 'جملي': '#B5793D',
  'رصاصي': '#5E636B', 'كريمي': '#F1E6C8', 'سمني': '#F1E6C8', 'كافيه': '#8B6B4A', 'قهوه': '#5C3A21', 'قهوة': '#5C3A21', 'شوكولاته': '#4B2E1E', 'شوكولاتة': '#4B2E1E', 'عسلي': '#B0762E', 'رملي': '#C8B28A',
  'كراميل': '#B07A3E', 'كشمير': '#C8B6A6', 'بترولي': '#1F5F6B', 'جينز': '#4A6FA5', 'خردلي': '#C9A227', 'نيلي': '#2E3A8C', 'ماروني': '#6E1F2A', 'نبيذي': '#6E2433', 'خوخي': '#F4B183', 'مشمشي': '#F4B183',
  'سلموني': '#F29A8A', 'طوبي': '#A8512F', 'ليموني': '#D6E34F', 'مينت': '#A8D8C0', 'نعناعي': '#A8D8C0',
};
const NAMED_TABLE = new Map(Object.entries(NAMED).map(([k, v]) => [norm(k), v]));
// every code the old editor could generate from a name: HSL(hue, 38%, 55%) for a whole-number hue
const AUTO_TINTS = (() => {
  const set = new Set();
  for (let hue = 0; hue < 360; hue++) {
    const a = 0.38 * Math.min(0.55, 1 - 0.55);
    const f = (n) => { const k = (n + hue / 30) % 12; return Math.round(255 * (0.55 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    set.add(`#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase());
  }
  return set;
})();

const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const dist = (a, b) => { const x = rgb(a); const y = rgb(b); return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) : 1e9; };
const toHex = (n) => `#${(n & 0xFFFFFF).toString(16).padStart(6, '0').toUpperCase()}`;

/** The changes for one product's colour list: [{ from, to, name }]. */
export function planColors(colors) {
  const taken = new Set(colors.map((c) => String(c.hex || '').toUpperCase()));
  const plan = [];
  for (const c of colors) {
    const old = String(c.hex || '').toUpperCase();
    const metal = TABLE.get(norm(c.name_ar)) || TABLE.get(norm(c.name_en));
    const named = NAMED_TABLE.get(norm(c.name_ar)) || NAMED_TABLE.get(norm(c.name_en));
    const target = metal || named;
    if (!target || !rgb(old) || dist(old, target) < 60) continue;
    if (!metal && !AUTO_TINTS.has(old)) continue; // not an auto-generated tint: the shop chose it, leave it
    let n = parseInt(target.slice(1), 16);
    while (taken.has(toHex(n))) n += 3;
    const to = toHex(n);
    taken.delete(old); taken.add(to);
    plan.push({ from: old, to, name: c.name_ar || c.name_en });
  }
  return plan;
}

export function fixMetalColors(q, tx, { apply = false } = {}) {
  const rows = q.all("SELECT id, name_ar, colors_json FROM products WHERE colors_json IS NOT NULL AND colors_json<>'[]'");
  const report = [];
  const work = () => {
    for (const p of rows) {
      let colors; try { colors = JSON.parse(p.colors_json); } catch { continue; }
      if (!Array.isArray(colors)) continue;
      const plan = planColors(colors);
      if (!plan.length) continue;
      report.push({ id: p.id, product: p.name_ar, changes: plan });
      if (!apply) continue;
      const map = new Map(plan.map((x) => [x.from, x.to]));
      const next = colors.map((c) => { const t = map.get(String(c.hex || '').toUpperCase()); return t ? { ...c, hex: t } : c; });
      q.run('UPDATE products SET colors_json=? WHERE id=?', [JSON.stringify(next), p.id]);
      for (const { from, to } of plan) {
        q.run('UPDATE variants SET color=? WHERE product_id=? AND upper(color)=?', [to, p.id, from]);
        q.run('UPDATE product_media SET color_hex=? WHERE product_id=? AND upper(color_hex)=?', [to, p.id, from]);
      }
    }
  };
  if (apply) tx(work); else work();
  return report;
}

if (process.argv[1] && process.argv[1].endsWith('fix-metal-colors.js')) {
  const { q, tx } = await import('../db/index.js');
  const apply = process.argv.includes('--apply');
  const report = fixMetalColors(q, tx, { apply });
  for (const r of report) console.log(`#${r.id} ${r.product}: ${r.changes.map((c) => `${c.name} ${c.from} -> ${c.to}`).join(' | ')}`);
  console.log(apply ? `Done: fixed ${report.length} product(s).` : `Dry run: ${report.length} product(s) would change. Run again with --apply to write.`);
}
