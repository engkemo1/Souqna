#!/usr/bin/env node
// Imports the Fatima-bags products (manifest.json + photo folders) into a Twist store as DRAFTS.
//
//   $env:ADMIN_KEY = "<your admin key>"
//   node server/src/scripts/import-fatima.js C:\Users\kemoe\Downloads\fatima-bags            # dry run (default)
//   node server/src/scripts/import-fatima.js C:\Users\kemoe\Downloads\fatima-bags --go       # really create
//
// Options: --store ana-store  --base https://twistegy.com  --limit 5  --markup 150 (EGP added to the channel price, default 150)
// Safe to re-run: finished products are remembered in <dir>/imported.json and skipped.
// Products are created as status "draft" - nothing is visible to shoppers until you publish them.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const go = args.includes('--go');
const store = opt('store', 'ana-store');
const base = opt('base', 'https://twistegy.com').replace(/\/$/, '');
const limit = Number(opt('limit', 0)) || Infinity;
const markup = Number(opt('markup', 150));
const fixColors = args.includes('--fix-colors'); // products created by older runs: make each variant's colour the swatch HEX (what the storefront matches on)
const polish = args.includes('--polish'); // give every imported product a real descriptive name + description (colours, sizes) built from the manifest
const sync = args.includes('--sync'); // re-read each product's ORIGINAL telegram caption (--captions file) and fix name, description, type/department, colours, sizes
const rename = args.includes('--rename'); // rename already-created products: no supplier code in name/description
const resumeArg = opt('resume', ''); // e.g. --resume H592=1596 : the product already exists without (all) photos, only upload them
const key = process.env.ADMIN_KEY;

const manifestFile = opt('manifest', dir ? path.join(dir, 'manifest.json') : '');
if (!dir || !fs.existsSync(manifestFile)) { console.error('Usage: node import-fatima.js <folder with manifest.json> [--go]'); process.exit(1); }
if ((go || args.includes('--sync')) && !key) { console.error('Set ADMIN_KEY first:  $env:ADMIN_KEY = "..."'); process.exit(1); }

const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const doneFile = path.join(dir, 'imported.json');
const done = fs.existsSync(doneFile) ? JSON.parse(fs.readFileSync(doneFile, 'utf8')) : {};
const save = () => fs.writeFileSync(doneFile, JSON.stringify(done, null, 1));
if (resumeArg) {
  const [rc, rid] = resumeArg.split('=');
  const mp = manifest.find((m) => m.code === rc);
  if (!mp || !Number(rid)) { console.error('Use: --resume CODE=PRODUCT_ID'); process.exit(1); }
  done[rc] = { id: Number(rid), price: mp.channelPrice + markup, photosDone: 0, complete: false }; save();
}
const mapArg = opt('map', ''); // e.g. --map 000102=1503 : an OLDER product that is not in imported.json; only the mapped codes are processed (in memory, nothing saved)
if (mapArg) {
  const only = [];
  for (const pair of mapArg.split(',')) { const [mc, mid] = pair.split('='); if (!Number(mid)) { console.error('Use: --map CODE=ID[,CODE=ID]'); process.exit(1); } done[mc] = { id: Number(mid), complete: true }; only.push(mc); }
  for (let i = manifest.length - 1; i >= 0; i--) if (!only.includes(manifest[i].code)) manifest.splice(i, 1);
}
const headers = { 'x-admin-key': key || '' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// every request has a timeout (a stuck connection used to freeze the whole run) and is retried a few times
async function call(url, init, tries = 3) {
  await sleep(350);
  let last, rl = 0;
  for (let a = 1; a <= tries; a++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) });
      if (r.status === 429 && rl++ < 6) { console.error(`  (rate limited, waiting ${5 * a}s)`); await sleep(5000 * a); tries = Math.max(tries, a + 1); continue; }
      return r;
    }
    catch (e) { last = e; console.error(`  (network problem: ${e.cause?.code || e.message}, retry ${a}/${tries})`); await sleep(2000 * a); }
  }
  throw last;
}

// stop at once if the admin key is not accepted (hammering the server with a wrong key gets this computer rate-limited)
if (key && (go || sync)) {
  const k = key.trim();
  const hint = (/^["']|["']$/.test(key) ? ' The key seems to contain quote marks: in CMD write  set ADMIN_KEY=abc  (no quotes).' : '') + (key !== k ? ' The key has a space at its start/end.' : '');
  try {
    const pr = await fetch(`${base}/api/admin/stores/${store}/me`, { headers: { 'x-admin-key': key }, signal: AbortSignal.timeout(30_000) });
    if (pr.status === 401 || pr.status === 403) { console.error(`\nThe admin key was NOT accepted (${pr.status}).${hint}\nSet it again in this window, then re-run. Nothing was changed.`); process.exit(1); }
    if (pr.status === 429) { console.error('\nThe server is rate-limiting this computer right now (429). Wait 10-15 minutes and run again. Nothing was changed.'); process.exit(1); }
    if (pr.status !== 200) console.error(`(key check answered ${pr.status})`);
  } catch (e) { console.error(`(key check failed: ${e.cause?.code || e.message})`); }
}

if (rename) {
  // PATCH /api/admin/products/:id  (admin): neutral name + description (size only), supplier code stays only in the SKU
  let ok = 0, bad = 0;
  for (const p of manifest) {
    const d = done[p.code];
    const id = typeof d === 'object' ? d?.id : d;
    if (!id || (typeof d === 'object' && d.complete === false)) { console.log(`- ${p.code}: not imported yet, skipped`); continue; }
    const body = { name_ar: p.name_ar || 'شنطة حريمي', name_en: p.name_en || "Women's bag", description_ar: p.description_ar ?? `المقاس ${p.size} سم.`, description_en: p.description_en ?? `Size ${p.size} cm.` };
    if (!go) { console.log(`[dry] ${p.code} (product ${id}) -> ${body.name_ar} | ${body.description_ar}`); ok++; continue; }
    try {
      const r = await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (r.status !== 200) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      ok++; console.log(`renamed ${p.code} (product ${id})`); await sleep(250);
    } catch (e) { bad++; console.error(`FAIL rename ${p.code}: ${e.message}`); }
  }
  console.log(`\n${go ? 'Renamed' : 'Would rename'}: ${ok}   failed: ${bad}`);
  process.exit(0);
}


// ---- colours + sizes: read "لبنى 38 39 40" style lines from the description and turn them into real colours/sizes/variants ----
const COLORS = {
  'بيج': ['Beige', '#D8C3A5'], 'اسود': ['Black', '#111111'], 'أسود': ['Black', '#111111'], 'ابيض': ['White', '#FFFFFF'], 'أبيض': ['White', '#FFFFFF'],
  'رمادي': ['Gray', '#808080'], 'جراي': ['Gray', '#808080'], 'لبني': ['Light blue', '#A7C7E7'], 'لبنى': ['Light blue', '#A7C7E7'], 'سماوي': ['Sky blue', '#87CEEB'],
  'جملي': ['Camel', '#C19A6B'], 'بني': ['Brown', '#6B4423'], 'كحلي': ['Navy', '#1F2A44'], 'احمر': ['Red', '#C0392B'], 'أحمر': ['Red', '#C0392B'],
  'بينك': ['Pink', '#F4A6C0'], 'وردي': ['Pink', '#F4A6C0'], 'اخضر': ['Green', '#2E7D32'], 'أخضر': ['Green', '#2E7D32'], 'زيتي': ['Olive', '#556B2F'],
  'اوف وايت': ['Off white', '#F5F5DC'], 'ذهبي': ['Gold', '#D4AF37'], 'فضي': ['Silver', '#C0C0C0'], 'موف': ['Purple', '#8E6BBF'], 'بنفسجي': ['Purple', '#8E6BBF'], 'اصفر': ['Yellow', '#F1C40F'], 'أصفر': ['Yellow', '#F1C40F'],
  'برتقالي': ['Orange', '#E67E22'], 'كافيه': ['Cafe', '#8B6B4A'], 'هافان': ['Havana', '#A0714F'], 'كموني': ['Cumin', '#8F7348'], 'روز': ['Rose', '#E8A0BF'], 'كشمير': ['Cashmere', '#C8B6A6'],
  'بترولي': ['Petrol', '#1F5F6B'], 'مينت': ['Mint', '#A8D8C0'], 'ليوبارد': ['Leopard', '#B8860B'], 'ليموني': ['Lime', '#BFD630'],
  'جينز': ['Denim', '#4A6FA5'], 'اكسداي': ['Oxide', '#6B6B6B'], 'نبيتي': ['Burgundy', '#6D1A36'], 'عنابي': ['Burgundy', '#6D1A36'], 'ازرق': ['Blue', '#2980B9'], 'أزرق': ['Blue', '#2980B9'],
};
const CANON = { 'كحلى': 'كحلي', 'بنى': 'بني', 'سيلفر': 'فضي', 'جولد': 'ذهبي', 'دهبي': 'ذهبي', 'بلو': 'أزرق', 'اكسدى': 'اكسداي', 'اسود': 'أسود', 'ابيض': 'أبيض', 'احمر': 'أحمر', 'اخضر': 'أخضر', 'ازرق': 'أزرق', 'اصفر': 'أصفر', 'بنفسجي': 'بنفسجي', 'موف': 'بنفسجي', 'جراي': 'رمادي', 'وردي': 'بينك', 'عنابي': 'نبيتي', 'لبنى': 'لبني' }; // match the palette names in the product editor
const canonColor = (n) => { n = String(n).trim().replace(/^و(?=\S{3})/, ''); return CANON[n] || CANON[n.replace(/ى$/, 'ي')] || n.replace(/ى$/, 'ي'); };
function parseVariants(desc) {
  const colors = [], variants = [], sizes = new Set();
  for (const raw of String(desc || '').split('\n')) {
    const line = raw.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
    const m = line.match(/^([^\d]+?)\s*((?:\d{2}[\s,،/-]*)+)$/);
    if (!m || /^(من|المقاسات|الألوان)/.test(m[1].trim())) continue;
    const rawName = m[1].trim().replace(/\s+/g, ' ');
    const canon = (n) => { n = n.trim().replace(/^و(?=\S{3})/, ''); return CANON[n] || CANON[n.replace(/ى$/, 'ي')] || n.replace(/ى$/, 'ي'); };
    // two-tone names ("اسود * ابيض", "ابيض في اسود"): one colour entry named after both, swatch = the first colour
    const parts = rawName.split(/\s*\*\s*|\s+في\s+/).map(canon).filter(Boolean);
    const name = parts.join(' / ').slice(0, 30);
    if (name.length > 25) continue;
    const sz = [...new Set(m[2].match(/\d{2}/g))];
    if (!sz.length || sz.some((x) => +x < 20 || +x > 50)) continue;
    if (!colors.find((c) => c.name_ar === name)) { const [en0, hex] = COLORS[parts[0]] || [parts[0], '#999999']; const en = parts.length > 1 ? parts.map((x) => (COLORS[x] || [x])[0]).join(' / ') : en0; colors.push({ name_ar: name, name_en: en, hex }); }
    // the storefront matches a variant to its colour swatch by the HEX value, not by the name
    const hex = colors.find((c) => c.name_ar === name).hex;
    for (const x of sz) if (!variants.find((v) => v.color === hex && v.size === x)) { variants.push({ color: hex, size: x, stock: 5 }); sizes.add(x); }
  }
  return { colors: colors.slice(0, 12), sizes: [...sizes].sort(), variants: variants.slice(0, 200) };
}

if (polish) {
  // PATCH /api/admin/products/:id : descriptive name (type + colours / size) and a proper description. Supplier code stays only in the SKU.
  const list = (a, and) => a.length < 2 ? a.join('') : a.slice(0, -1).join('، ') + ` ${and}` + a[a.length - 1];
  const norm = (s) => String(s || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const build = (p) => {
    const isBag = !p.name_ar || /شنط/.test(p.name_ar);
    if (isBag) {
      const sz = String(p.size || '').replace('*', '×');
      return {
        name_ar: sz ? `شنطة حريمي عملية مقاس ${sz} سم` : 'شنطة حريمي عملية',
        name_en: sz ? `Women's bag ${sz} cm` : "Women's bag",
        description_ar: `شنطة حريمي بتصميم عملي وأنيق تناسب الخروج واليوم العادي.${sz ? `\nالمقاس: ${sz} سم.` : ''}`,
        description_en: `A practical, stylish women's bag.${sz ? ` Size: ${sz} cm.` : ''}`,
      };
    }
    const kids = /أطفال/.test(p.name_ar);
    const who = kids ? 'أطفال' : 'حريمي', whoEn = kids ? "Kids'" : "Women's";
    const v = parseVariants(p.description_ar || '');
    const cn = v.colors.map((c) => c.name_ar), ce = v.colors.map((c) => c.name_en);
    const sz = v.sizes.length ? (v.sizes.length > 1 ? `من ${v.sizes[0]} إلى ${v.sizes[v.sizes.length - 1]}` : v.sizes[0]) : '';
    const top = cn.slice(0, 3);
    return {
      name_ar: `كوتشي ${who} سبور${top.length ? ' ' + list(top, 'و') : ''}`.slice(0, 80),
      name_en: `${whoEn} sneakers${ce.length ? ' - ' + ce.slice(0, 3).join(' / ') : ''}`.slice(0, 80),
      description_ar: `كوتشي ${who} سبور بتصميم عصري ومريح في المشي والاستخدام اليومي.${cn.length ? `\nالألوان المتاحة: ${list(cn, 'و')}.` : ''}${sz ? `\nالمقاسات المتاحة: ${sz}.` : ''}\nاختار اللون والمقاس وتابع التوفر من صفحة المنتج.`,
      description_en: `Comfortable, modern ${whoEn.toLowerCase().replace("'", '')} sports sneakers for everyday wear.${ce.length ? ` Colours: ${ce.join(', ')}.` : ''}${v.sizes.length ? ` Sizes: ${v.sizes[0]}-${v.sizes[v.sizes.length - 1]}.` : ''}`,
    };
  };
  let ok = 0, bad = 0;
  for (const p of manifest) {
    const d = done[p.code];
    const id = typeof d === 'object' ? d?.id : d;
    if (!id || (typeof d === 'object' && d.complete === false)) continue;
    const body = build(p);
    if (!go) { console.log(`[dry] ${p.code} (product ${id}) -> ${body.name_ar}\n      ${body.description_ar.replace(/\n/g, ' | ')}`); ok++; continue; }
    try {
      const r = await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (r.status !== 200) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      ok++; console.log(`polished ${p.code} (product ${id}): ${body.name_ar}`); await sleep(250);
    } catch (e) { bad++; console.error(`FAIL polish ${p.code}: ${e.message}`); }
  }
  console.log(`\n${go ? 'Polished' : 'Would polish'}: ${ok}   failed: ${bad}`);
  process.exit(0);
}

const hideArg = opt('hide', ''); // --hide 1503[,1504] : turn these products into drafts (hidden from the shop, nothing deleted)
if (hideArg) {
  for (const id of hideArg.split(',').map(Number).filter(Boolean)) {
    try {
      const r = await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'draft' }) });
      if (r.status !== 200) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      console.log(`hidden (draft): product ${id}`);
    } catch (e) { console.error(`FAIL hide ${id}: ${e.message}`); }
  }
  process.exit(0);
}


// --replace-photos <hq folder with RNxxxx_NN.jpg>  : swap each product's photos for the high-resolution copies (same order, NN = the old photo number).
// A photo that has no high-resolution copy keeps its old file. Logo cards (tiny files) are dropped. The same picture is never used twice in the shop:
// if two products share an identical old photo it stays only in the product with the smaller code. Dry run unless --go. Safe to re-run (state in <dir>/hq-state.json).
const hqDir = opt('replace-photos', '');
if (hqDir) {
  const crypto = await import('node:crypto');
  const md5 = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
  const only = (opt('only', '') || '').split(',').filter(Boolean);
  const stateFile = path.join(dir, 'hq-state.json');
  const st = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
  const saveSt = () => fs.writeFileSync(stateFile, JSON.stringify(st, null, 1));
  // which product keeps a shared old photo: the smallest code
  const owner = {};
  for (const p of [...manifest].sort((a, b) => a.code.localeCompare(b.code))) for (const f of p.photos) { const fp = path.join(dir, f); if (fs.existsSync(fp) && fs.statSync(fp).size >= 20000) { const h = md5(fp); if (!owner[h]) owner[h] = p.code; } }
  let ok = 0, bad = 0;
  for (const p of manifest) {
    if (only.length && !only.includes(p.code)) continue;
    const d = done[p.code]; const id = typeof d === 'object' ? d?.id : d;
    if (!id) { console.error(`- ${p.code}: not created yet, skipped`); continue; }
    const plan = []; let hq = 0, old = 0, dropped = 0;
    for (const f of p.photos) {
      const fp = path.join(dir, f); if (!fs.existsSync(fp)) continue;
      if (fs.statSync(fp).size < 20000) { dropped++; continue; }                     // logo card
      if (owner[md5(fp)] !== p.code) { dropped++; continue; }                          // identical picture belongs to another product
      const n = path.basename(f, '.jpg');
      const hf = path.join(hqDir, `${p.code}_${n}.jpg`);
      if (fs.existsSync(hf)) { plan.push(hf); hq++; } else { plan.push(fp); old++; }
    }
    // never use the very same file twice inside a product
    const seen = new Set(); const files = plan.filter((f) => { const h = md5(f); if (seen.has(h)) { dropped++; return false; } seen.add(h); return true; }).slice(0, 30);
    console.log(`${go ? '' : '[dry] '}${p.code} (#${id}): ${files.length} photos = ${hq} high-res + ${old} old-only, dropped ${dropped} (logo/duplicates)`);
    if (!go) { ok++; continue; }
    try {
      const gr = await call(`${base}/api/admin/products/${id}`, { headers });
      if (gr.status !== 200) throw new Error(`get ${gr.status}`);
      const cur = (await gr.json()).product;
      const curIds = (cur.media || []).map((m) => (typeof m === 'object' ? m.id : m));
      if (!st[p.code]) { st[p.code] = { oldIds: curIds, uploaded: 0 }; saveSt(); }
      const oldIds = st[p.code].oldIds;
      for (let i = st[p.code].uploaded; i < files.length; i += 6) {
        const fd = new FormData();
        for (const f of files.slice(i, i + 6)) fd.append('files', new Blob([fs.readFileSync(f)], { type: 'image/jpeg' }), path.basename(f));
        fd.append('style', 'asis');
        const pr = await call(`${base}/api/admin/products/${id}/photos`, { method: 'POST', headers, body: fd });
        if (pr.status !== 201) throw new Error(`photos ${pr.status} ${(await pr.text()).slice(0, 200)} (run again to resume)`);
        st[p.code].uploaded = Math.min(i + 6, files.length); saveSt();
      }
      const mid = (await (await call(`${base}/api/admin/products/${id}`, { headers })).json()).product;
      const allIds = (mid.media || []).map((m) => (typeof m === 'object' ? m.id : m));
      const newIds = allIds.filter((x) => !oldIds.includes(x));
      if (newIds.length !== files.length) throw new Error(`expected ${files.length} new photos, found ${newIds.length} - nothing removed, check the product`);
      const body = {
        name_ar: cur.name_ar, name_en: cur.name_en, description_ar: cur.description_ar, description_en: cur.description_en || '',
        price: cur.price, sku: cur.sku, barcode: cur.barcode || null, department: cur.department, category_id: cur.category_id || null,
        audience: cur.audience || null, moda_key: cur.moda_key || null, status: cur.status || 'draft', featured: !!cur.featured, cost: cur.cost ?? null,
        compare_at_price: cur.compare_at_price || null, material: cur.material_ar || null, care: cur.care_ar || null,
        seo_title: cur.seo_title || null, seo_description: cur.seo_description || null,
        colors: cur.colors || [], sizes: (cur.sizes && cur.sizes.length) ? cur.sizes : ['One size'], variants: cur.variants || [], track_stock: false, stock: 0,
        media: newIds, primary_media_id: newIds[0],
      };
      const put = await call(`${base}/api/admin/stores/${store}/as/products/${id}`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (put.status !== 200) throw new Error(`put ${put.status} ${(await put.text()).slice(0, 300)}`);
      const after = (await (await call(`${base}/api/admin/products/${id}`, { headers })).json()).product;
      const n = (after.media || []).length;
      if (n !== files.length) console.error(`  !! ${p.code}: ${n} photos on the product, expected ${files.length}`);
      await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ department: cur.department }) });
      console.log(`ok ${p.code} (#${id}): ${n} photos`); ok++;
    } catch (e) { bad++; console.error(`FAIL ${p.code}: ${e.message}`); }
  }
  console.log(`\n${go ? 'Replaced' : 'Would replace'}: ${ok}   failed: ${bad}`);
  process.exit(0);
}

const colorsFile = opt('colors', ''); // --colors clothes-colors.json : set swatch colours (looked at in the telegram photos) on the clothes products, nothing else changes
if (colorsFile) {
  const map = JSON.parse(fs.readFileSync(colorsFile, 'utf8'));
  let ok = 0, bad = 0;
  const byId = args.includes('--by-id'); // keys are product ids (the bags), the manifest folder is not used
  const items = byId ? Object.keys(map).map((k) => ({ code: '#' + k, forceId: Number(k), key: k })) : manifest.map((p) => ({ code: p.code, key: p.code }));
  for (const p of items) {
    const d = done[p.code]; const id = p.forceId || (typeof d === 'object' ? d?.id : d);
    const entry = map[p.key]; const names = Array.isArray(entry) ? entry : entry?.colors; const ov = Array.isArray(entry) ? {} : (entry || {});
    if (!id || !names) { if (!names) console.error(`- ${p.code}: no colours listed, skipped`); continue; }
    try {
      const colors = []; const used = new Set();
      for (const n of names) { const c = COLORS[n]; if (!c || used.has(c[1])) { console.error(`  ${p.code}: unknown/duplicate colour "${n}"`); continue; } used.add(c[1]); colors.push({ name_ar: n === 'اسود' ? 'أسود' : n, name_en: c[0], hex: c[1].toUpperCase() }); }
      const gr = await call(`${base}/api/admin/products/${id}`, { headers });
      if (gr.status !== 200) throw new Error(`get ${gr.status}`);
      const cur = (await gr.json()).product;
      if (!go) { console.log(`[dry] ${p.code} (#${id}) ${cur.name_ar}: ${(cur.colors || []).length} -> ${colors.map((c) => c.name_ar).join('، ')}`); ok++; continue; }
      const media = (cur.media || []).map((m) => (typeof m === 'object' ? m.id : m));
      if (!media.length || media.some((m) => !Number.isInteger(m))) throw new Error('could not read the photo ids - skipped to protect the photos');
      const body = {
        name_ar: ov.name_ar || cur.name_ar, name_en: cur.name_en, description_ar: ov.description_ar || cur.description_ar, description_en: cur.description_en || '',
        price: ov.price != null ? ov.price : cur.price, sku: cur.sku, barcode: cur.barcode || null, department: cur.department, category_id: cur.category_id || null,
        audience: cur.audience || null, moda_key: cur.moda_key || null, status: cur.status || 'draft', featured: !!cur.featured, cost: cur.cost ?? null,
        compare_at_price: cur.compare_at_price || null, material: cur.material_ar || null, care: cur.care_ar || null,
        seo_title: cur.seo_title || null, seo_description: cur.seo_description || null,
        colors, sizes: (ov.sizes && ov.sizes.length) ? ov.sizes : ((cur.sizes && cur.sizes.length) ? cur.sizes : ['One size']), variants: (() => { const szs = (ov.sizes && ov.sizes.length) ? ov.sizes : ((cur.sizes && cur.sizes.length) ? cur.sizes : ['One size']); const out = []; for (const c of colors) for (const z of szs) out.push({ color: c.hex, size: z, stock: 5 }); return out; })(), track_stock: false, stock: 0,
        media, primary_media_id: (cur.media.find((m) => m.is_primary) || cur.media[0]).id,
      };
      const pr = await call(`${base}/api/admin/stores/${store}/as/products/${id}`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (pr.status !== 200) throw new Error(`put ${pr.status} ${(await pr.text()).slice(0, 300)}`);
      const dr = await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ department: cur.department }) });
      const after = (await (await call(`${base}/api/admin/products/${id}`, { headers })).json()).product;
      if ((after.media || []).length !== media.length) console.error(`  !! PHOTOS CHANGED ${media.length} -> ${(after.media || []).length} for ${p.code}`);
      console.log(`ok ${p.code} (#${id}): ${colors.length} colours`); ok++; await sleep(250);
    } catch (err) { bad++; console.error(`FAIL colours ${p.code}: ${err.message}`); }
  }
  console.log(`\n${go ? 'Coloured' : 'Would colour'}: ${ok}   failed: ${bad}`);
  process.exit(0);
}

if (sync) {
  const capFile = opt('captions', '');
  if (!capFile || !fs.existsSync(capFile)) { console.error('Use: --sync --captions C:\\path\\sneaker-captions.json'); process.exit(1); }
  const caps = {}; for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(capFile, 'utf8')))) caps[k.toLowerCase()] = v;
  const AR = (t) => String(t).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\u200e\u200f\u202a-\u202e]/g, '');
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const rgbHex = (a) => '#' + a.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
  const KNOWN = new Set(Object.keys(COLORS));
  const parseCaption = (raw) => {
    const lines = AR(raw).split('\n').map((l) => l.trim()).filter(Boolean);
    const kids = /اطفال|أطفال|for baby|baby/i.test(raw);
    const lo = kids ? 20 : 34, hi = kids ? 38 : 46;
    const rows = [], keep = [], unknown = [];
    let price = null, range = null;
    for (const l of lines) {
      const pm = l.match(/^(?:السعر|price)\s*:?\s*(\d{2,5})/i);
      if (pm) { if (price == null) price = Number(pm[1]); continue; }
      if (/^code\b/i.test(l) || /^size\s*:/i.test(l) || /^edited$/i.test(l) || /^\d{1,4}$/.test(l) || /^\d{1,2}:\d{2}$/.test(l)) continue;
      const rg = l.match(/^(?:من\s*)?(\d{2})\s*(?:الي|إلى|الى|ل)\s*(\d{2})$/);
      if (rg) { range = [rg[1], rg[2]]; continue; }
      const m = l.match(/^و?([^\d]+?)\s*((?:\d{2}[\s,،/-]*)+)$/);
      if (m && !/^(من|المقاسات|الألوان)/.test(m[1].trim())) {
        const rawName = m[1].trim().replace(/\s+/g, ' ');
        const parts = rawName.split(/\s*\*\s*|\s+في\s+/).map(canonColor).filter(Boolean);
        const szs = m[2].match(/\d{2}/g) || [];
        if (parts.length && szs.every((x) => +x >= lo && +x <= hi) && parts.every((x) => KNOWN.has(x))) {
          const qty = {}; for (const z of szs) qty[z] = (qty[z] || 0) + 1;
          rows.push({ parts, qty }); continue;
        }
        if (szs.length && /^[\u0600-\u06FF\s*]+$/.test(rawName) && rawName.length < 22) unknown.push(l);
      }
      if (/[\p{L}\p{N}]/u.test(l)) keep.push(l);
    }
    return { kids, rows, keep, unknown, price, range, lines };
  };
  const TYPES = [
    ['kids', (t) => /اطفال|أطفال|for baby|baby/i.test(t), 'c55_mwnvcpcz', 'كوتشي أطفال', "Kids' sneakers"],
    ['heels', (t) => /هيلز/.test(t), 'women_shoes_heels', 'هيلز حريمي', "Women's heels"],
    ['clog', (t) => /صابو|سابو/.test(t), 'women_shoes_clogs', 'صابو حريمي', "Women's clogs"],
    ['slipper', (t) => /سيلبر|سليبر|شبشب/.test(t), 'women_shoes_slippers', 'سليبر حريمي', "Women's slippers"],
    ['sneaker', (t) => /كوتش|اسنيكرز|سنيكرز|راننج|running|سامبا|فانس|اسكتشر|سكيتشر/i.test(t), 'women_shoes_sneakers', 'كوتشي حريمي', "Women's sneakers"],
    ['ballerina', (t) => /بلارينا|بالرينا|باليرينا/.test(t), 'women_shoes_flats', 'باليرينا حريمي', "Women's ballerina flats"],
    ['heels', (t) => /كعب\s*(?!داخلي)/.test(t), 'women_shoes_heels', 'حذاء حريمي بكعب', "Women's heeled shoes"],
    ['flat', () => true, 'women_shoes_flats', 'حذاء حريمي', "Women's shoes"],
  ];
  const FEATS = [[/تريكو/, 'تريكو', 'knit'], [/running|راننج/i, 'راننج', 'running'], [/فلات/, 'فلات', 'flat'], [/شراب/, 'شراب', 'sock'], [/فيونكه/, 'بفيونكة', 'bow'], [/جلد/, 'جلد', 'leather']];
  const build = (p, cap) => {
    const c = parseCaption(cap.raw);
    const typ = /^(kh|gk)\d/i.test(p.code) ? TYPES.find((t) => t[0] === 'sneaker') : TYPES.find((t) => t[1](cap.raw)); // kh* (Vans-style) and Gk123 (lace-up) are sneakers
    const [, , dept, wordAr, wordEn] = typ;
    // colours: swatch hex per colour (two-tone = blend of both, so it never clashes with a plain colour)
    const colors = [], variants = [], sizes = new Set(), usedHex = new Set();
    for (const r of c.rows) {
      const name_ar = r.parts.join(' / ');
      if (colors.find((x) => x.name_ar === name_ar)) { /* same colour twice: merge sizes */ }
      let col = colors.find((x) => x.name_ar === name_ar);
      if (!col) {
        const base = r.parts.map((x) => hexRgb(COLORS[x][1]));
        let hex = r.parts.length > 1 ? rgbHex(base[0].map((v, i) => v * 0.6 + base[1][i] * 0.4)) : COLORS[r.parts[0]][1].toUpperCase();
        while (usedHex.has(hex)) hex = rgbHex(hexRgb(hex).map((v) => v + 3));
        usedHex.add(hex);
        col = { name_ar, name_en: r.parts.map((x) => COLORS[x][0]).join(' / '), hex };
        colors.push(col);
      }
      for (const [z, n] of Object.entries(r.qty)) { if (!variants.find((v) => v.color === col.hex && v.size === z)) { variants.push({ color: col.hex, size: z, stock: n }); sizes.add(z); } }
    }
    const feat = FEATS.filter((f) => f[0].test(cap.raw)).slice(0, 1);
    const heelNote = (cap.raw.match(/كعب\s*(?:جولف\s*)?([0-9٠-٩]+)\s*سم/) || [])[1];
    const heelTxt = heelNote && typ[0] === 'heels' ? ` ${AR(heelNote)} سم` : '';
    const top = colors.slice(0, 3).map((x) => x.name_ar);
    const joinAr = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join('، ') + ' و' + a[a.length - 1]);
    const name_ar = `${wordAr}${heelTxt}${feat.length ? ' ' + feat[0][1] : ''}${top.length ? ' ' + joinAr(top) : ''}`.slice(0, 100);
    const name_en = `${wordEn}${feat.length ? ' ' + feat[0][2] : ''}${colors.length ? ' - ' + colors.slice(0, 3).map((x) => x.name_en).join(' / ') : ''}`.slice(0, 100);
    const sorted = [...sizes].sort((a, b) => a - b);
    const block = colors.length ? 'الألوان والمقاسات المتاحة:\n' + c.rows.reduce((acc, r) => { const nm = r.parts.join(' / '); const line = `• ${nm}: ${Object.keys(r.qty).sort((a, b) => a - b).join('، ')}`; if (!acc.includes(line)) acc.push(line); return acc; }, []).join('\n') : '';
    const rangeLine = c.range ? `المقاسات من ${c.range[0]} إلى ${c.range[1]}` : '';
    const description_ar = [c.keep.join('\n'), rangeLine, block].filter(Boolean).join('\n\n').replace(/\n\s*\n(?:\s*\n)+/g, '\n\n').slice(0, 3900);
    const description_en = `${wordEn}.${colors.length ? ' Colours: ' + colors.map((x) => x.name_en).join(', ') + '.' : ''}${sorted.length ? ` Sizes: ${sorted[0]}-${sorted[sorted.length - 1]}.` : ''}`;
    return { c, dept, kind: typ[0], name_ar, name_en, description_ar, description_en, colors, variants, sizes: sorted, price: c.price == null ? null : c.price + markup };
  };
  const cmpSet = (a) => [...a].sort().join(',');
  let ok = 0, bad = 0, changed = 0;
  for (const p of manifest) {
    const d = done[p.code];
    const id = typeof d === 'object' ? d?.id : d;
    if (!id || (typeof d === 'object' && d.complete === false)) continue;
    if (ok + bad >= limit) break;
    const cap = caps[p.code.toLowerCase()];
    if (!cap) { console.error(`- ${p.code}: no telegram caption in the file, skipped`); bad++; continue; }
    try {
      const e = build(p, cap);
      const gr = await call(`${base}/api/admin/products/${id}`, { headers });
      if (gr.status !== 200) throw new Error(`get ${gr.status}`);
      const cur = (await gr.json()).product;
      const curVar = (cur.variants || []).map((v) => `${v.color}/${v.size}`);
      const newVar = e.variants.map((v) => `${v.color}/${v.size}`);
      const diffs = [];
      if (cmpSet(curVar) !== cmpSet(newVar)) diffs.push(`variants ${curVar.length}->${newVar.length}`);
      if (!mapArg && (cur.sku || '') !== p.code) diffs.push(`sku ${cur.sku}->${p.code}`);
      if ((cur.department || '') !== e.dept) diffs.push(`dept ${cur.department}->${e.dept}`);
      if (e.price != null && Number(cur.price) !== e.price) diffs.push(`price ${cur.price}->${e.price}`);
      if (cur.name_ar !== e.name_ar) diffs.push('name');
      const ws = (t) => String(t || '').replace(/\s+/g, ' ').trim();
      if (ws(cur.description_ar) !== ws(e.description_ar)) diffs.push('description');
      if (cmpSet((cur.colors || []).map((c) => `${c.name_ar}${String(c.hex).toUpperCase()}`)) !== cmpSet(e.colors.map((c) => `${c.name_ar}${c.hex.toUpperCase()}`))) diffs.push('colours');
      if (e.c.unknown.length) diffs.push(`UNPARSED colour lines: ${e.c.unknown.join(' | ')}`);
      if (!e.colors.length) diffs.push('NO COLOURS FOUND');
      console.log(`${p.code} (#${id}) [${e.kind}] ${e.name_ar}${diffs.length ? '\n     fix: ' + diffs.join('; ') : ''}`);
      if (!go) { ok++; continue; }
      if (!diffs.length) { ok++; console.log('     (already correct, skipped)'); continue; }
      const media = (cur.media || []).map((m) => (typeof m === 'object' ? m.id : m));
      if (!media.length || media.some((m) => !Number.isInteger(m))) throw new Error('could not read the photo ids - skipped to protect the photos');
      const body = {
        name_ar: e.name_ar, name_en: e.name_en, description_ar: e.description_ar, description_en: e.description_en,
        price: e.price ?? cur.price, sku: mapArg ? (cur.sku || null) : p.code, // the exact telegram code, so it can be searched in telegram
         barcode: cur.barcode || null, department: e.dept, category_id: cur.category_id || null,
        audience: cur.audience || null, moda_key: cur.moda_key || null,
        status: cur.status || 'draft', featured: !!cur.featured, cost: cur.cost ?? null,
        compare_at_price: cur.compare_at_price || null,
        material: cur.material_ar || null, care: cur.care_ar || null,
        seo_title: cur.seo_title || null, seo_description: cur.seo_description || null,
        colors: e.colors, sizes: e.sizes, variants: e.variants, track_stock: false, stock: 0,
        media, primary_media_id: (cur.media.find((m) => m.is_primary) || cur.media[0]).id,
      };
      const pr = await call(`${base}/api/admin/stores/${store}/as/products/${id}`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (pr.status !== 200) throw new Error(`put ${pr.status} ${(await pr.text()).slice(0, 300)}`);
      // the store's own section follows the department
      const dr = await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ department: e.dept }) });
      if (dr.status !== 200) console.error(`  (section not moved: ${dr.status})`);
      const vr = await call(`${base}/api/admin/products/${id}`, { headers });
      const after = (await vr.json()).product;
      if ((after.media || []).length !== media.length) console.error(`  !! PHOTOS CHANGED ${media.length} -> ${(after.media || []).length} for ${p.code}`);
      ok++; if (diffs.length) changed++; await sleep(250);
    } catch (err) { bad++; console.error(`FAIL sync ${p.code}: ${err.message}`); }
  }
  console.log(`\n${go ? 'Synced' : 'Checked'}: ${ok}   with differences: ${go ? changed : '(see "fix:" lines)'}   failed/skipped: ${bad}`);
  process.exit(0);
}

if (fixColors) {
  let ok = 0, same = 0, bad = 0;
  for (const p of manifest) {
    const d = done[p.code];
    const id = typeof d === 'object' ? d?.id : d;
    if (!id) continue;
    try {
      const gr = await call(`${base}/api/admin/products/${id}`, { headers });
      if (gr.status !== 200) throw new Error(`get ${gr.status}`);
      const prod = (await gr.json()).product;
      const sw = prod.colors || [];
      const want = parseVariants(p.description_ar || '');
      const toHex = (n) => (sw.find((c) => c.name_ar === n) || want.colors.find((c) => c.name_ar === n) || sw.find((c) => c.name_ar === canonColor(n)) || want.colors.find((c) => c.name_ar === canonColor(n)) || {}).hex;
      const rename = [];
      for (const v of prod.variants || []) {
        if (!v.color || /^#[0-9a-fA-F]{6}$/.test(v.color)) continue;
        const hex = toHex(v.color);
        if (hex) rename.push({ id: v.id, color: hex });
      }
      if (!rename.length) { same++; continue; }
      if (!go) { console.log(`[dry] ${p.code} (product ${id}): ${rename.length} variants -> hex`); ok++; continue; }
      const r = await call(`${base}/api/admin/products/${id}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ variants_edit: { rename } }) });
      if (r.status !== 200) throw new Error(`patch ${r.status} ${(await r.text()).slice(0, 200)}`);
      ok++; console.log(`fixed colours ${p.code} (product ${id}): ${rename.length} variants`); await sleep(250);
    } catch (e) { bad++; console.error(`FAIL colours ${p.code}: ${e.message}`); }
  }
  console.log(`\n${go ? 'Fixed' : 'Would fix'}: ${ok}   already fine: ${same}   failed: ${bad}`);
  process.exit(0);
}

let created = 0, skipped = 0, failed = 0;
for (const p of manifest) {
  if (created >= limit) break;
  const price = p.channelPrice + markup;
  const prev = done[p.code];
  if (prev && prev.photosDone === undefined || (prev && prev.complete !== false)) {
    // already created earlier: only fix its price if the markup changed (older runs stored just the id)
    const prevId = typeof prev === 'object' ? prev.id : prev;
    const prevPrice = typeof prev === 'object' ? prev.price : null;
    if (prevPrice === price) { skipped++; continue; }
    if (!go) { console.log(`[dry] ${p.code}: price ${prevPrice ?? '?'} -> ${price}`); skipped++; continue; }
    try {
      const r = await call(`${base}/api/admin/stores/${store}/as/products/${prevId}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ price }) });
      if (r.status !== 200) throw new Error(`patch ${r.status} ${(await r.text()).slice(0, 200)}`);
      done[p.code] = { id: prevId, price }; save(); skipped++;
      console.log(`price fixed ${p.code} (product ${prevId}) -> ${price} EGP`);
    } catch (e) { failed++; console.error(`FAIL price ${p.code}: ${e.message}`); }
    continue;
  }
  const files = p.photos.map((f) => path.join(dir, f)).filter((f) => fs.existsSync(f));
  if (!files.length) { console.log(`- ${p.code}: no photos on disk, skipped`); failed++; continue; }
  const body = {
    // manifests may carry their own neutral name/description/sku (e.g. the sneakers); bags fall back to the defaults
    name_ar: p.name_ar || `شنطة ${p.code}`,
    name_en: p.name_en || `Bag ${p.code}`,
    description_ar: p.description_ar ?? `شنطة موديل ${p.code} - المقاس ${p.size} سم.`,
    description_en: p.description_en ?? `Bag model ${p.code} - size ${p.size} cm.`,
    price,
    sku: p.sku || p.code,
    status: 'draft',
    track_stock: false,
    stock: 0,
    ...(p.department ? { department: p.department, sizes: p.sizes || ['One size'], ...(p.material_ar ? { material_ar: p.material_ar } : {}) } : (p.description_ar ? parseVariants(p.description_ar) : {})),
  };
  if (!go) { console.log(`[dry] ${p.code}  size ${p.size || '-'}  channel ${p.channelPrice} -> ${price} EGP  photos ${files.length}  colours ${(body.colors || []).length} variants ${(body.variants || []).length}`); created++; continue; }
  try {
    const all = files.slice(0, 30);
    let id, from = 0;
    if (prev && prev.complete === false) { id = prev.id; from = prev.photosDone; console.log(`resuming ${p.code} (product ${id}) from photo ${from + 1}`); }
    else {
      const r = await call(`${base}/api/admin/stores/${store}/as/products`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.status !== 201) throw new Error(`create ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
      id = j.product?.id ?? j.product?.productId ?? j.id;
      if (!id) throw new Error(`no product id in response (keys: ${Object.keys(j.product || j).join(',')})`);
      done[p.code] = { id, price, photosDone: 0, complete: false }; save();
    }
    // the photo endpoint takes at most 6 files per request: send them in chunks (up to 30 per product)
    for (let i = from; i < all.length; i += 6) {
      const fd = new FormData();
      for (const f of all.slice(i, i + 6)) fd.append('files', new Blob([fs.readFileSync(f)], { type: 'image/jpeg' }), path.basename(f));
      fd.append('style', 'asis');
      const pr = await call(`${base}/api/admin/products/${id}/photos`, { method: 'POST', headers, body: fd });
      if (pr.status !== 201) throw new Error(`photos ${pr.status} ${(await pr.text()).slice(0, 200)} (product ${id}; run again to resume from photo ${i + 1})`);
      done[p.code].photosDone = Math.min(i + 6, all.length); save();
    }
    done[p.code] = { id, price }; save(); created++;
    console.log(`ok ${p.code} -> product ${id}, ${all.length} photos, ${price} EGP (draft)`);
    await sleep(400);
  } catch (e) { failed++; console.error(`FAIL ${p.code}: ${e.message}`); }
}
console.log(`\n${go ? 'Created' : 'Would create'}: ${created}   already done: ${skipped}   failed: ${failed}`);
if (!go) console.log('Dry run only. Add --go to create the drafts.');
