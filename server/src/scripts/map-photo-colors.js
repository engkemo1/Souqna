// Tells the storefront which colour each photo shows, so picking a colour swaps the photos (and the swatch becomes that colour's photo).
// Needs the new server code deployed first (product_media.color_hex + PUT /api/admin/products/:id/media-colors).
// Usage (server folder, ADMIN_KEY set):  node src/scripts/map-photo-colors.js [--from 1] [--to 2100] [--go]
// Data: src/scripts/photo-colors.json  =  { "<SKU>": ["colour name or null per photo, in the product's photo order", ...] }
import fs from 'node:fs';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const go = args.includes('--go');
const from = Number(opt('from', 1)), to = Number(opt('to', 3000));
const base = opt('base', 'https://twistegy.com');
const key = process.env.ADMIN_KEY;
if (!key) { console.error('Set ADMIN_KEY first'); process.exit(1); }
const headers = { 'x-admin-key': key, 'content-type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(url, init) { for (let i = 0; i < 5; i++) { const r = await fetch(url, init); if (r.status !== 502 && r.status !== 429) return r; await sleep(1500 * (i + 1)); } return fetch(url, init); }
const HEX = {"بيج": "#D8C3A5", "اسود": "#111111", "أسود": "#111111", "ابيض": "#FFFFFF", "أبيض": "#FFFFFF", "رمادي": "#808080", "جراي": "#808080", "لبني": "#A7C7E7", "لبنى": "#A7C7E7", "سماوي": "#87CEEB", "جملي": "#C19A6B", "بني": "#6B4423", "كحلي": "#1F2A44", "احمر": "#C0392B", "أحمر": "#C0392B", "بينك": "#F4A6C0", "وردي": "#F4A6C0", "اخضر": "#2E7D32", "أخضر": "#2E7D32", "زيتي": "#556B2F", "اوف وايت": "#F5F5DC", "ذهبي": "#D4AF37", "فضي": "#C0C0C0", "موف": "#8E6BBF", "بنفسجي": "#8E6BBF", "اصفر": "#F1C40F", "أصفر": "#F1C40F", "برتقالي": "#E67E22", "كافيه": "#8B6B4A", "هافان": "#A0714F", "روز": "#E8A0BF", "كشمير": "#C8B6A6", "بترولي": "#1F5F6B", "مينت": "#A8D8C0", "ليوبارد": "#B8860B", "ليموني": "#BFD630", "جينز": "#4A6FA5", "اكسداي": "#6B6B6B", "نبيتي": "#6D1A36", "عنابي": "#6D1A36", "ازرق": "#2980B9", "أزرق": "#2980B9"};
const norm = (s) => String(s || '').trim().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');
const hexOf = (name) => { const n = norm(name); for (const [k, v] of Object.entries(HEX)) if (norm(k) === n) return v; return null; };
const map = JSON.parse(fs.readFileSync(new URL(opt('map', './photo-colors.json'), import.meta.url), 'utf8'));
const doneFile = new URL('./map-photo-colors.done.json', import.meta.url);
let done = {}; try { done = JSON.parse(fs.readFileSync(doneFile, 'utf8')); } catch {}
let ok = 0, skipped = 0, failed = 0; const seen = new Set();
for (let id = from; id <= to; id++) {
  try {
    const gr = await call(`${base}/api/admin/products/${id}`, { headers });
    if (gr.status === 404) continue;
    if (gr.status !== 200) throw new Error('get ' + gr.status);
    const p = (await gr.json()).product;
    const byId = map['#' + id];
    const labels = byId || map[p.sku] || map['T' + p.sku] || map[String(p.sku || '').replace(/^T/, '')]; // some products were stored with/without the T prefix
    if (!labels) continue;
    const lk = byId ? '#' + id : map[p.sku] ? p.sku : (map['T' + p.sku] ? 'T' + p.sku : String(p.sku || '').replace(/^T/, ''));
    if (seen.has(lk)) continue;
    seen.add(lk);
    if (done[lk] === id) { skipped++; continue; }
    const media = [...(p.media || [])].sort(byId ? ((a, b) => (Number(b.is_primary) - Number(a.is_primary)) || (a.position - b.position) || (a.id - b.id)) : ((a, b) => (a.position - b.position) || (a.id - b.id)));
    if (media.length !== labels.length) { console.log(`[skip] #${id} ${p.sku}: ${media.length} photos in the shop vs ${labels.length} in the list (photos were added/removed) - tell Claude`); skipped++; continue; }
    const own = new Set((p.colors || []).map((c) => String(c.hex).toUpperCase()));
    const colors = {}; let named = 0; const bad = [];
    labels.forEach((name, i) => {
      if (!name) { colors[media[i].id] = null; return; }
      const byName = (p.colors || []).find((c) => norm(c.name_ar).replace(/[ڤ]/g, 'ف') === norm(name).replace(/[ڤ]/g, 'ف')); // the product's own swatch with that name (older products use other hex values)
      const hex = byName ? String(byName.hex).toUpperCase() : hexOf(name);
      if (hex && own.has(hex)) { colors[media[i].id] = hex; named++; } else { colors[media[i].id] = null; bad.push(name); }
    });
    if (bad.length) console.log(`[warn] #${id} ${p.sku}: colour not on the product: ${[...new Set(bad)].join(', ')}`);
    if (!named) { skipped++; continue; }
    if (!go) { console.log(`[dry] #${id} ${p.sku} ${p.name_ar}: ${named} of ${media.length} photos get a colour`); ok++; continue; }
    const r = await call(`${base}/api/admin/products/${id}/media-colors`, { method: 'PUT', headers, body: JSON.stringify({ colors }) });
    if (r.status !== 200) throw new Error('put ' + r.status + ' ' + (await r.text()).slice(0, 120));
    done[lk] = id; fs.writeFileSync(doneFile, JSON.stringify(done)); ok++;
    console.log(`ok #${id} ${p.sku} (${named}/${media.length})`);
  } catch (e) { failed++; console.log(`FAIL #${id}: ${e.message}`); }
}
const missing = Object.keys(map).filter((s) => !seen.has(s));
console.log(`\n${go ? 'Mapped' : 'Would map'}: ${ok}  skipped: ${skipped}  failed: ${failed}${missing.length ? '  not found in range: ' + missing.join(' ') : ''}`);
