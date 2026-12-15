// Gives every imported product real colour x size variants (stock tracking stays off = always available).
// Why: the storefront greys out ("pale") a colour swatch and strikes a size when the product has no variant for it.
// Usage (from the server folder, ADMIN_KEY set):  node src/scripts/fix-variants.js [--from 1730] [--to 2100] [--go]
import fs from 'node:fs';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const go = args.includes('--go');
const from = Number(opt('from', 1730)), to = Number(opt('to', 2100));
const base = opt('base', 'https://twistegy.com');
const key = process.env.ADMIN_KEY;
if (!key) { console.error('Set ADMIN_KEY first'); process.exit(1); }
const headers = { 'x-admin-key': key };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(url, init) { for (let i = 0; i < 5; i++) { const r = await fetch(url, init); if (r.status !== 502 && r.status !== 429) return r; await sleep(1500 * (i + 1)); } return fetch(url, init); }
const doneFile = new URL('./fix-variants.done.json', import.meta.url);
let done = {}; try { done = JSON.parse(fs.readFileSync(doneFile, 'utf8')); } catch {}
let fixed = 0, skipped = 0, failed = 0;
for (let id = from; id <= to; id++) {
  if (done[id]) continue;
  try {
    const gr = await call(`${base}/api/admin/products/${id}`, { headers });
    if (gr.status === 404) continue;
    if (gr.status !== 200) throw new Error('get ' + gr.status);
    const cur = (await gr.json()).product;
    const colors = cur.colors || []; const sizes = (cur.sizes && cur.sizes.length) ? cur.sizes : ['One size'];
    const have = new Set((cur.variants || []).map((v) => `${String(v.color || '').toUpperCase()}/${v.size || ''}`));
    const want = [];
    if (colors.length) for (const c of colors) for (const z of sizes) want.push({ color: c.hex, size: z, stock: 5 });
    else if (sizes.length > 1) for (const z of sizes) want.push({ color: null, size: z, stock: 5 });
    if (!want.length || want.every((v) => have.has(`${String(v.color || '').toUpperCase()}/${v.size || ''}`))) { skipped++; continue; }
    if (!go) { console.log(`[dry] #${id} ${cur.name_ar}: ${(cur.variants || []).length} -> ${want.length} variants`); fixed++; continue; }
    const media = (cur.media || []).map((m) => (typeof m === 'object' ? m.id : m));
    if (!media.length || media.some((m) => !Number.isInteger(m))) throw new Error('photo ids unreadable - skipped');
    const body = {
      name_ar: cur.name_ar, name_en: cur.name_en, description_ar: cur.description_ar, description_en: cur.description_en || '',
      price: cur.price, sku: cur.sku, barcode: cur.barcode || null, department: cur.department, category_id: cur.category_id || null,
      audience: cur.audience || null, moda_key: cur.moda_key || null, status: cur.status || 'draft', featured: !!cur.featured, cost: cur.cost ?? null,
      compare_at_price: cur.compare_at_price || null, material: cur.material_ar || null, care: cur.care_ar || null,
      seo_title: cur.seo_title || null, seo_description: cur.seo_description || null,
      colors, sizes, variants: want, track_stock: false, stock: 0,
      media, primary_media_id: (cur.media.find((m) => m.is_primary) || cur.media[0]).id,
    };
    let ok = false;
    for (const slug of ['ana-store', 'nerval']) {
      const pr = await call(`${base}/api/admin/stores/${slug}/as/products/${id}`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (pr.status === 200) { ok = true; break; }
      if (pr.status !== 404 && pr.status !== 403) throw new Error(`put ${slug} ${pr.status} ${(await pr.text()).slice(0, 200)}`);
    }
    if (!ok) throw new Error('no store accepted it');
    await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ department: cur.department }) });
    const after = (await (await call(`${base}/api/admin/products/${id}`, { headers })).json()).product;
    if ((after.media || []).length !== media.length) console.error(`  !! PHOTOS CHANGED ${media.length} -> ${(after.media || []).length} for #${id}`);
    done[id] = 1; fs.writeFileSync(doneFile, JSON.stringify(done));
    console.log(`ok #${id} ${cur.name_ar}: ${want.length} variants`); fixed++; await sleep(250);
  } catch (e) { failed++; console.error(`FAIL #${id}: ${e.message}`); }
}
console.log(`\n${go ? 'Fixed' : 'Would fix'}: ${fixed}   already fine: ${skipped}   failed: ${failed}`);
