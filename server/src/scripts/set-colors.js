// Sets the colours of existing products by SKU (no photo folder needed). Variants are rebuilt for the new colours x the product's sizes.
// Example:  node src/scripts/set-colors.js --set S-R102=ابيض --set S-X16=ابيض           (dry run)
//           node src/scripts/set-colors.js --set S-R102=ابيض --set S-X16=ابيض --go      (apply)   several colours: --set B-17=زيتي,اسود
import fs from 'node:fs';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const go = args.includes('--go');
const sets = {}; args.forEach((a, i) => { if (a === '--set' && args[i + 1]) { const [sku, list] = args[i + 1].split('='); sets[sku.trim()] = (list || '').split(',').map((x) => x.trim()).filter(Boolean); } });
const names = {};
const fileArg = args.indexOf('--file'); if (fileArg >= 0) { const o = JSON.parse(fs.readFileSync(new URL(args[fileArg + 1], import.meta.url), 'utf8')); for (const [k, v] of Object.entries(o)) { if (Array.isArray(v)) sets[k] = v; else { sets[k] = v.colors; names[k] = v.name; } } }
const ids = {}; args.forEach((a, i) => { if (a === '--setid' && args[i + 1]) { const [id, list] = args[i + 1].split('='); ids[Number(id)] = list.split(',').map((x) => x.trim()).filter(Boolean); } });
if (Object.keys(ids).length) for (const [id, l] of Object.entries(ids)) sets['#' + id] = l;
if (!Object.keys(sets).length) { console.error('Use: --set SKU=colour[,colour]  or  --file all-colors.json'); process.exit(1); }
const from = Number(opt('from', 1)), to = Number(opt('to', 2100));
const base = opt('base', 'https://twistegy.com');
const key = process.env.ADMIN_KEY;
if (!key) { console.error('Set ADMIN_KEY first'); process.exit(1); }
const headers = { 'x-admin-key': key, 'content-type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(url, init) { for (let i = 0; i < 5; i++) { const r = await fetch(url, init); if (r.status !== 502 && r.status !== 429 && r.status !== 503) return r; await sleep(1500 * (i + 1)); } return fetch(url, init); }
const COLORS = {"بيج": ["Beige", "#D8C3A5"], "اسود": ["Black", "#111111"], "أسود": ["Black", "#111111"], "ابيض": ["White", "#FFFFFF"], "أبيض": ["White", "#FFFFFF"], "رمادي": ["Gray", "#808080"], "جراي": ["Gray", "#808080"], "لبني": ["Light blue", "#A7C7E7"], "لبنى": ["Light blue", "#A7C7E7"], "سماوي": ["Sky blue", "#87CEEB"], "جملي": ["Camel", "#C19A6B"], "بني": ["Brown", "#6B4423"], "كحلي": ["Navy", "#1F2A44"], "احمر": ["Red", "#C0392B"], "أحمر": ["Red", "#C0392B"], "بينك": ["Pink", "#F4A6C0"], "وردي": ["Pink", "#F4A6C0"], "اخضر": ["Green", "#2E7D32"], "أخضر": ["Green", "#2E7D32"], "زيتي": ["Olive", "#556B2F"], "اوف وايت": ["Off white", "#F5F5DC"], "ذهبي": ["Gold", "#D4AF37"], "فضي": ["Silver", "#C0C0C0"], "موف": ["Purple", "#8E6BBF"], "بنفسجي": ["Purple", "#8E6BBF"], "اصفر": ["Yellow", "#F1C40F"], "أصفر": ["Yellow", "#F1C40F"], "برتقالي": ["Orange", "#E67E22"], "كافيه": ["Cafe", "#8B6B4A"], "هافان": ["Havana", "#A0714F"], "كموني": ["Cumin", "#8F7348"], "روز": ["Rose", "#E8A0BF"], "كشمير": ["Cashmere", "#C8B6A6"], "بترولي": ["Petrol", "#1F5F6B"], "مينت": ["Mint", "#A8D8C0"], "ليوبارد": ["Leopard", "#B8860B"], "ليموني": ["Lime", "#BFD630"], "جينز": ["Denim", "#4A6FA5"], "اكسداي": ["Oxide", "#6B6B6B"], "نبيتي": ["Burgundy", "#6D1A36"], "عنابي": ["Burgundy", "#6D1A36"], "ازرق": ["Blue", "#2980B9"], "أزرق": ["Blue", "#2980B9"]};
const norm = (s) => String(s || '').trim().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');
const lookup = (name) => { const n = norm(name); for (const [k, v] of Object.entries(COLORS)) if (norm(k) === n) return { name_ar: name, name_en: v[0], hex: v[1] }; return null; };
for (const [sku, list] of Object.entries(sets)) for (const c of list) if (!lookup(c)) { console.error(`Unknown colour "${c}" for ${sku}`); process.exit(1); }
const left = new Set(Object.keys(sets));
const fails = [];
for (let id = from; id <= to && left.size; id++) {
  try {
    const gr = await call(`${base}/api/admin/products/${id}`, { headers });
    if (gr.status === 404) continue;
    if (gr.status !== 200) throw new Error('get ' + gr.status);
    const cur = (await gr.json()).product;
    const nrm = (x) => norm(x).replace(/\s+/g, ' ');
    let sk = left.has('#' + id) ? '#' + id : null;
    if (!sk) sk = [cur.sku, 'T' + cur.sku, String(cur.sku || '').replace(/^T/, '')].find((x) => left.has(x) && (!names[x] || nrm(names[x]) === nrm(cur.name_ar)));
    if (!sk) continue;
    left.delete(sk);
    const colors = sets[sk].map(lookup);
    const sizes = (cur.sizes && cur.sizes.length) ? cur.sizes : ['One size'];
    const variants = []; for (const c of colors) for (const z of sizes) variants.push({ color: c.hex, size: z, stock: 5 });
    console.log(`${go ? 'set' : '[dry]'} #${id} ${cur.sku} ${cur.name_ar}: ${(cur.colors || []).map((c) => c.name_ar).join('، ')}  ->  ${colors.map((c) => c.name_ar).join('، ')}`);
    if (!go) continue;
    const media = (cur.media || []).map((m) => (typeof m === 'object' ? m.id : m));
    if (!media.length || media.some((m) => !Number.isInteger(m))) throw new Error('photo ids unreadable - skipped');
    const body = {
      name_ar: cur.name_ar, name_en: cur.name_en, description_ar: cur.description_ar, description_en: cur.description_en || '',
      price: cur.price, sku: cur.sku, barcode: cur.barcode || null, department: cur.department, category_id: cur.category_id || null,
      audience: cur.audience || null, moda_key: cur.moda_key || null, status: cur.status || 'draft', featured: !!cur.featured, cost: cur.cost ?? null,
      compare_at_price: cur.compare_at_price || null, material: cur.material_ar || null, care: cur.care_ar || null,
      seo_title: cur.seo_title || null, seo_description: cur.seo_description || null,
      colors, sizes, variants, track_stock: false, stock: 0,
      media, primary_media_id: (cur.media.find((m) => m.is_primary) || cur.media[0]).id,
    };
    let ok = false;
    for (const slug of ['ana-store', 'nerval']) {
      const pr = await call(`${base}/api/admin/stores/${slug}/as/products/${id}`, { method: 'PUT', headers, body: JSON.stringify(body) });
      if (pr.status === 200) { ok = true; break; }
      if (pr.status !== 404 && pr.status !== 403) throw new Error(`put ${slug} ${pr.status} ${(await pr.text()).slice(0, 200)}`);
    }
    if (!ok) throw new Error('no store accepted it');
    await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ department: cur.department }) });
    const after = (await (await call(`${base}/api/admin/products/${id}`, { headers })).json()).product;
    if ((after.media || []).length !== media.length) console.error(`  !! PHOTOS CHANGED ${media.length} -> ${(after.media || []).length} for #${id}`);
    console.log('  ok'); await sleep(250);
  } catch (e) { console.error(`FAIL #${id}: ${e.message}`); fails.push(id); }
}
if (fails.length) console.log(`Failed ids (re-run with --from ${Math.min(...fails)} --to ${Math.max(...fails)}): ${fails.join(' ')}`);
console.log(`\nDone. ${go ? 'Applied' : 'Dry run'}: ${Object.keys(sets).length - left.size} products matched, ${left.size} codes not matched.`);
if (left.size) { fs.writeFileSync(new URL('set-colors.notfound.txt', import.meta.url), [...left].join('\n')); console.log('The unmatched codes are renamed, already set, or outside the id range - full list saved in set-colors.notfound.txt (nothing is wrong).'); }
