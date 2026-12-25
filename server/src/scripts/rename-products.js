// Clearer product names, written from the photos (rename-products.json: product id → new name). Only the name changes: price, photos, sizes and link stay.
//   node src/scripts/rename-products.js                     review: makes rename-review.html (photo, old name, new name). Changes nothing, needs no key.
//   node src/scripts/rename-products.js --go                rename (needs ADMIN_KEY). A product whose name changed since the review is left alone.
//   node src/scripts/rename-products.js --go --undo         put the old names back
// Options: --only ana-store,karma (these shops only)   --skip 12,45 (leave these products)
import fs from 'node:fs';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? String(args[i + 1] || '') : ''; };
const list = (n) => new Set(opt(n).split(',').map((x) => x.trim()).filter(Boolean));
const go = args.includes('--go'); const undo = args.includes('--undo');
const only = list('only'); const skip = list('skip');
const base = opt('base') || 'https://twistegy.com';
const file = (n) => new URL(n, import.meta.url);
const REVIEW = file('rename-review.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(url, init) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, init);
    if (![429, 502, 503].includes(r.status) || i >= 5) return r;
    await sleep(1500 * (i + 1));
  }
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const wanted = (r) => !skip.has(String(r.id)) && (!only.size || only.has(r.store));

async function review() {
  const names = JSON.parse(fs.readFileSync(file('rename-products.json'), 'utf8'));
  const ids = Object.keys(names); const rows = [];
  for (let i = 0; i < ids.length; i += 40) {
    const part = ids.slice(i, i + 40);
    const r = await call(`${base}/api/search?limit=48&ids=${part.join(',')}`);
    if (!r.ok) throw new Error(`search ${r.status}`);
    for (const p of (await r.json()).items || []) if (names[p.id]) rows.push({ id: p.id, store: p.store?.slug || '', shop: p.store?.name?.ar || '', old: p.name.ar, new: names[p.id], img: p.image?.base ? `${p.image.base}/sm.webp` : '' });
  }
  const todo = rows.filter((r) => r.old !== r.new && wanted(r));
  // names already renamed keep their first old name, so --undo still works after a second review
  const before = fs.existsSync(REVIEW) ? JSON.parse(fs.readFileSync(REVIEW, 'utf8')) : [];
  const done = before.filter((b) => rows.some((r) => r.id === b.id && r.old === b.new));
  fs.writeFileSync(REVIEW, JSON.stringify([...done, ...todo.filter((t) => !done.some((d) => d.id === t.id))], null, 1));
  todo.sort((a, b) => a.shop.localeCompare(b.shop, 'ar') || a.old.localeCompare(b.old, 'ar') || a.id - b.id);
  fs.writeFileSync(file('rename-review.html'), `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>مراجعة أسامي المنتجات</title>
<style>body{font:16px/1.5 system-ui,Tahoma;margin:0 auto;max-width:1200px;padding:16px;color:#03244D}h2{margin:32px 0 12px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}.c{border:1px solid #dfe5ee;border-radius:14px;overflow:hidden}.c img{width:100%;aspect-ratio:1;object-fit:contain;background:#f4f6fa}.c div{padding:10px 12px}.o{color:#6b7585;font-size:14px}.n{font-weight:700}.i{direction:ltr;text-align:right;color:#6b7585;font-size:14px}</style>
<h1>${todo.length} اسم جديد للمراجعة</h1><p>لو اسم مش عاجبك، خد رقمه واكتبه بعد ‎<code dir="ltr">--skip</code>.</p>
${[...new Set(todo.map((r) => r.shop))].map((s) => { const t = todo.filter((r) => r.shop === s); return `<h2>${esc(s)} (${t.length})</h2><div class="g">${t.map((r) => `<div class="c"><img loading="lazy" src="${esc(r.img)}" alt=""><div><p class="o" style="margin:0">${esc(r.old)}</p><p class="n" style="margin:2px 0">${esc(r.new)}</p><p class="i" style="margin:0">#${r.id}</p></div></div>`).join('')}</div>`; }).join('')}</html>`);
  console.log(`${todo.length} names to review (${rows.length} of ${ids.length} products found on the site).`);
  console.log('Open:  src\\scripts\\rename-review.html');
}

async function apply() {
  const key = process.env.ADMIN_KEY;
  if (!key) throw new Error('Set ADMIN_KEY first');
  if (!fs.existsSync(REVIEW)) throw new Error('Run it once without --go first');
  const headers = { 'x-admin-key': key, 'content-type': 'application/json' };
  const rows = JSON.parse(fs.readFileSync(REVIEW, 'utf8')).filter(wanted);
  let ok = 0; let already = 0; const changed = []; const failed = [];
  for (const r of rows) {
    const [from, to] = undo ? [r.new, r.old] : [r.old, r.new];
    try {
      const g = await call(`${base}/api/admin/products/${r.id}`, { headers });
      if (g.status === 401 || g.status === 403) throw Object.assign(new Error('The admin key was refused'), { stop: true });
      if (!g.ok) throw new Error(`read ${g.status}`);
      const now = (await g.json()).product.name_ar;
      if (now === to) { already++; continue; }
      if (now.trim() !== from.trim()) { changed.push(r.id); continue; }
      const p = await call(`${base}/api/admin/products/${r.id}`, { method: 'PATCH', headers, body: JSON.stringify({ name_ar: to }) });
      if (!p.ok) throw new Error(`save ${p.status} ${(await p.text()).slice(0, 120)}`);
      ok++; if (ok % 25 === 0) console.log(`${ok} / ${rows.length}`);
      await sleep(200);
    } catch (e) { if (e.stop) throw e; failed.push(r.id); console.error(`FAIL #${r.id}: ${e.message}`); }
  }
  console.log(`\nDone. Renamed ${ok}, already right ${already}, left alone (name was edited) ${changed.length}${changed.length ? `: ${changed.join(' ')}` : ''}, failed ${failed.length}.`);
  if (failed.length) console.log('Run the same command again to retry the failed ones.');
}

(go ? apply() : review()).catch((e) => { console.error(e.message); process.exitCode = 1; });
