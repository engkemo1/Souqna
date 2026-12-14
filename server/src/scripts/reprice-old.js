// Lower the first 33 Kajual imports (ids 1730..1762, ana-store) from channel+340 to channel+200 (price - 140).
// Dry run by default; --go applies. Safe to re-run: ids already done are recorded in reprice-old.done.json.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2); const go = args.includes('--go');
const key = process.env.ADMIN_KEY; const base = 'https://twistegy.com'; const store = 'ana-store';
if (!key) { console.error('Set ADMIN_KEY first'); process.exit(1); }
const headers = { 'x-admin-key': key };
const doneFile = path.join(__dirname, 'reprice-old.done.json');
const done = fs.existsSync(doneFile) ? JSON.parse(fs.readFileSync(doneFile, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(url, o = {}) { for (let i = 0; i < 4; i++) { const r = await fetch(url, { ...o, signal: AbortSignal.timeout(30000) }); if (r.status !== 502 && r.status !== 429) return r; await sleep(1500 * (i + 1)); } return fetch(url, o); }
(async () => {
  let ok = 0, bad = 0, skip = 0;
  for (let id = 1730; id <= 1762; id++) {
    if (done[id]) { skip++; continue; }
    try {
      const gr = await call(`${base}/api/admin/products/${id}`, { headers });
      if (gr.status !== 200) throw new Error(`get ${gr.status}`);
      const cur = (await gr.json()).product;
      const np = cur.price - 140;
      if (np <= 0) throw new Error('bad price');
      console.log(`${go ? '' : '[dry] '}#${id} ${cur.name_ar}: ${cur.price} -> ${np}`);
      if (!go) { ok++; continue; }
      const media = (cur.media || []).map((m) => (typeof m === 'object' ? m.id : m));
      if (!media.length || media.some((m) => !Number.isInteger(m))) throw new Error('could not read photo ids - skipped');
      const body = {
        name_ar: cur.name_ar, name_en: cur.name_en, description_ar: cur.description_ar, description_en: cur.description_en || '',
        price: np, sku: cur.sku, barcode: cur.barcode || null, department: cur.department, category_id: cur.category_id || null,
        audience: cur.audience || null, moda_key: cur.moda_key || null, status: cur.status || 'draft', featured: !!cur.featured, cost: cur.cost ?? null,
        compare_at_price: cur.compare_at_price || null, material: cur.material_ar || null, care: cur.care_ar || null,
        seo_title: cur.seo_title || null, seo_description: cur.seo_description || null,
        colors: cur.colors || [], sizes: (cur.sizes && cur.sizes.length) ? cur.sizes : ['One size'], variants: [], track_stock: false, stock: 0,
        media, primary_media_id: (cur.media.find((m) => m.is_primary) || cur.media[0]).id,
      };
      const pr = await call(`${base}/api/admin/stores/${store}/as/products/${id}`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (pr.status !== 200) throw new Error(`put ${pr.status} ${(await pr.text()).slice(0, 200)}`);
      await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ department: cur.department }) });
      const after = (await (await call(`${base}/api/admin/products/${id}`, { headers })).json()).product;
      if ((after.media || []).length !== media.length) console.error(`  !! PHOTOS CHANGED for #${id}`);
      done[id] = np; fs.writeFileSync(doneFile, JSON.stringify(done)); ok++; await sleep(250);
    } catch (e) { bad++; console.error(`FAIL #${id}: ${e.message}`); }
  }
  console.log(`\n${go ? 'Repriced' : 'Would reprice'}: ${ok}   already done: ${skip}   failed: ${bad}`);
})();
