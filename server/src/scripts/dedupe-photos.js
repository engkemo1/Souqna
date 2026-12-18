// Finds photos that are repeated inside the same product and removes the extra copies (keeps the first one, or the one that already has a colour).
// Dry run unless --go.   node src/scripts/dedupe-photos.js            (look)
//                        node src/scripts/dedupe-photos.js --go       (remove)
// Needs ADMIN_KEY in the same CMD window. Photos that repeat in OTHER products are only listed, never removed.
import fs from 'node:fs';
import crypto from 'node:crypto';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const go = args.includes('--go');
const from = Number(opt('from', 1400)), to = Number(opt('to', 2100));
const base = opt('base', 'https://twistegy.com');
const key = process.env.ADMIN_KEY;
if (!key) { console.error('Set ADMIN_KEY first'); process.exit(1); }
const headers = { 'x-admin-key': key, 'content-type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let _slugs = null;
async function storeSlugs(cur) { // the product's own store first, then every public store (jewellery / watches live in other shops)
  if (!_slugs) { _slugs = ['ana-store', 'nerval']; try { const j = await (await fetch(`${base}/api/stores`)).json(); const arr = Array.isArray(j) ? j : (j.stores || j.items || j.data || []); for (const st of arr) if (st && st.slug && !_slugs.includes(st.slug)) _slugs.push(st.slug); } catch { /* the two known shops still work */ } }
  const own = [cur.store_slug, cur.store?.slug, cur.storeSlug].filter(Boolean);
  return [...new Set([...own, ..._slugs])];
}
async function call(url, init) { for (let i = 0; i < 5; i++) { const r = await fetch(url, init); if (r.status !== 502 && r.status !== 429 && r.status !== 503) return r; await sleep(1500 * (i + 1)); } return fetch(url, init); }
let sharp = null; try { sharp = (await import('sharp')).default; } catch { console.error('(sharp not found: only byte-identical photos will be caught)'); }
async function fingerprint(m) {
  const r = await fetch(`${m.base}/sm.webp`); if (!r.ok) throw new Error('image ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  const md5 = crypto.createHash('md5').update(buf).digest('hex');
  let bits = null;
  if (sharp) { // 9x8 grey thumbnail -> 64 "is the next pixel brighter" bits: survives resizing / recompression
    const { data } = await sharp(buf).greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
    bits = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += data[y * 9 + x] < data[y * 9 + x + 1] ? '1' : '0';
  }
  let avg = null;
  if (sharp) { const st = await sharp(buf).resize(16, 16, { fit: 'fill' }).removeAlpha().raw().toBuffer(); avg = [0, 0, 0]; for (let i = 0; i < st.length; i += 3) { avg[0] += st[i]; avg[1] += st[i + 1]; avg[2] += st[i + 2]; } avg = avg.map((v) => v / (st.length / 3)); }
  return { md5, bits, avg };
}
const ham = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
const seenAcross = new Map(); let removedTotal = 0, productsTouched = 0;
for (let id = from; id <= to; id++) {
  try {
    const gr = await call(`${base}/api/admin/products/${id}`, { headers });
    if (gr.status === 404) continue;
    if (gr.status !== 200) throw new Error('get ' + gr.status);
    const cur = (await gr.json()).product;
    const media = cur.media || [];
    if (media.length < 2) continue;
    const fps = []; for (const m of media) fps.push(m.base ? await fingerprint(m) : null);
    const drop = new Set(); const why = {};
    for (let i = 0; i < media.length; i++) {
      if (!fps[i] || drop.has(media[i].id)) continue;
      for (let j = i + 1; j < media.length; j++) {
        if (!fps[j] || drop.has(media[j].id)) continue;
        // same pose in ANOTHER colour looks alike in grey, so a look-alike must also have the same average colour (otherwise it is a colour variant, never removed)
        const cd = fps[i].avg && fps[j].avg ? Math.hypot(fps[i].avg[0] - fps[j].avg[0], fps[i].avg[1] - fps[j].avg[1], fps[i].avg[2] - fps[j].avg[2]) : 999;
        const same = fps[i].md5 === fps[j].md5 || (fps[i].bits && fps[j].bits && ham(fps[i].bits, fps[j].bits) <= 2 && cd <= 10);
        if (!same) continue;
        // keep the one that already has a colour (else the earlier one)
        const keepJ = !media[i].color_hex && media[j].color_hex;
        const d = keepJ ? i : j, k = keepJ ? j : i;
        drop.add(media[d].id); why[media[d].id] = `same as photo ${k + 1}`;
        if (keepJ) break;
      }
    }
    for (let i = 0; i < media.length; i++) if (fps[i] && !drop.has(media[i].id)) { const k = fps[i].md5; if (seenAcross.has(k) && seenAcross.get(k) !== id) console.log(`  (info) #${id} photo ${i + 1} also appears in #${seenAcross.get(k)} - left alone`); else seenAcross.set(k, id); }
    if (!drop.size) continue;
    console.log(`${go ? 'remove' : '[dry]'} #${id} ${cur.sku || ''} ${cur.name_ar}: ${media.length} -> ${media.length - drop.size} photos (${media.filter((m) => drop.has(m.id)).map((m) => `#${media.indexOf(m) + 1} ${why[m.id]}`).join(', ')})`);
    removedTotal += drop.size; productsTouched++;
    if (!go) continue;
    fs.appendFileSync(new URL('dedupe-photos.removed.log', import.meta.url), JSON.stringify({ at: new Date().toISOString(), product: id, removed: media.filter((m) => drop.has(m.id)).map((m) => ({ id: m.id, base: m.base, color_hex: m.color_hex || null })) }) + '\n'); // so a removal can always be undone
    const keep = media.filter((m) => !drop.has(m.id));
    const prim = keep.find((m) => m.is_primary) || keep[0];
    const body = {
      name_ar: cur.name_ar, name_en: cur.name_en, description_ar: cur.description_ar, description_en: cur.description_en || '',
      price: cur.price, sku: cur.sku, barcode: cur.barcode || null, department: cur.department, category_id: cur.category_id || null,
      audience: cur.audience || null, moda_key: cur.moda_key || null, status: cur.status || 'draft', featured: !!cur.featured, cost: cur.cost ?? null,
      compare_at_price: cur.compare_at_price || null, material: cur.material_ar || null, care: cur.care_ar || null,
      seo_title: cur.seo_title || null, seo_description: cur.seo_description || null,
      colors: cur.colors, sizes: cur.sizes, variants: (cur.variants || []).map((v) => ({ id: v.id, color: v.color, size: v.size, stock: v.stock })), track_stock: false, stock: 0,
      media: keep.map((m) => m.id), primary_media_id: prim.id,
      media_colors: Object.fromEntries(keep.map((m) => [String(m.id), m.color_hex || null])),
    };
    let ok = false;
    for (const slug of await storeSlugs(cur)) {
      const pr = await call(`${base}/api/admin/stores/${slug}/as/products/${id}`, { method: 'PUT', headers, body: JSON.stringify(body) });
      if (pr.status === 200) { ok = true; break; }
      if (pr.status !== 404 && pr.status !== 403) throw new Error(`put ${slug} ${pr.status} ${(await pr.text()).slice(0, 200)}`);
    }
    if (!ok) throw new Error('no store accepted it');
    await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ department: cur.department }) });
    console.log('  ok'); await sleep(250);
  } catch (e) { console.error(`FAIL #${id}: ${e.message}`); }
}
console.log(`${go ? 'Removed' : 'Would remove'}: ${removedTotal} photos in ${productsTouched} products`);
