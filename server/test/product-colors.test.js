import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-colors-${randomUUID()}.db`);
process.env.JWT_SECRET = `colors-jwt-secret-${randomUUID()}-0123456789abcdef`;
process.env.ADMIN_KEY = `colors-admin-key-${randomUUID()}`;
delete process.env.ADMIN_TOTP_SECRET;

const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const { signToken } = await import('../src/lib/auth.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }));
const u = insert('users', { name: 'o', email: 'o@c.test', password_hash: 'x', role: 'owner', token_version: 1 });
const st = insert('stores', { owner_id: u, slug: 'col-a', code: 'CA', name_ar: 'محل', name_en: 'S', departments: ',women,' });
const T = signToken({ id: u, token_version: 1 });
async function req(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(url.startsWith('/admin') ? { 'x-admin-key': process.env.ADMIN_KEY } : { Authorization: `Bearer ${T}` }) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
}
let n = 0;
const NAVY = { hex: '#1B2A4A', name_ar: 'كحلي', name_en: 'Navy' }; const RED = { hex: '#C0392B', name_ar: 'أحمر', name_en: 'Red' };
function product({ colors = [NAVY, RED], sizes = ['M', 'L'] } = {}) {
  const id = insert('products', { store_id: st, slug: `c${++n}`, name_ar: 'فستان سهرة', name_en: 'Dress', price: 500, stock: 8, colors_json: JSON.stringify(colors), sizes_json: JSON.stringify(sizes) });
  for (const c of colors.length ? colors : [null]) for (const s of sizes.length ? sizes : [null]) insert('variants', { product_id: id, color: c?.hex || null, size: s, stock: 2 });
  const media = [0, 1, 2].map((i) => { const m = insert('media', { store_id: st, kind: 'product', key: `k${n}-${i}`, width: 600, height: 750, sizes: '["sm","md"]', original_ext: 'jpg' }); insert('product_media', { product_id: id, media_id: m, position: i, is_primary: i === 0 ? 1 : 0, color_hex: i === 0 ? NAVY.hex : i === 1 ? RED.hex : null }); return m; });
  return { id, media };
}
const variants = (id) => q.all('SELECT color, size, stock FROM variants WHERE product_id=? ORDER BY id', [id]).map((v) => ({ ...v }));
const hexes = (id) => q.all('SELECT color_hex FROM product_media WHERE product_id=? ORDER BY position', [id]).map((m) => m.color_hex);

test('every list and detail carries the colours and photos', async () => {
  const { id } = product();
  const bare = product({ colors: [] }).id; // the colour is only on a stock row
  q.run("INSERT INTO variants(product_id, color, size, stock) VALUES(?,?,?,1)", [bare, '#6E2433', 'S']);
  for (const [url, pick] of [['/owner/products', (b) => b.items], ['/admin/products', (b) => b.items]]) {
    const items = pick((await req('GET', url)).body);
    const a = items.find((x) => x.id === id); const b = items.find((x) => x.id === bare);
    assert.deepEqual(a.colors.map((c) => c.name_ar), ['كحلي', 'أحمر'], url); assert.equal(a.photos.length, 3); assert.equal(a.photos[1].colorHex, RED.hex);
    assert.deepEqual(b.colors.map((c) => c.name_ar), ['نبيتي'], url);
  }
  assert.deepEqual((await req('GET', `/owner/products/${bare}`)).body.product.colors.map((c) => c.hex), ['#6E2433'], 'the shop editor opens with it, so saving does not lose it');
  const d = (await req('GET', `/admin/products/${bare}`)).body.product;
  assert.equal(d.colors[0].name_ar, 'نبيتي'); assert.equal(d.media[0].colorHex, NAVY.hex);
});

test('admin: rename / recolour follows into stock and photos', async () => {
  const { id } = product();
  const r = await req('PATCH', `/admin/products/${id}`, { colors: [{ ...NAVY, was: NAVY.hex, hex: '#1F2A44', name_ar: 'كحلي غامق' }, RED] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.product.colors[0].name_ar, 'كحلي غامق');
  assert.deepEqual(variants(id).map((v) => v.color), ['#1F2A44', '#1F2A44', RED.hex, RED.hex]); assert.deepEqual(hexes(id), ['#1F2A44', RED.hex, null]);
  // swapping two codes does not mix them
  await req('PATCH', `/admin/products/${id}`, { colors: [{ hex: RED.hex, was: '#1F2A44', name_ar: 'أ' }, { hex: '#1F2A44', was: RED.hex, name_ar: 'ب' }] });
  assert.deepEqual(variants(id).map((v) => v.color), [RED.hex, RED.hex, '#1F2A44', '#1F2A44']);
});

test('admin: take a colour off, add one, link photos', async () => {
  const { id, media } = product();
  await req('PATCH', `/admin/products/${id}`, { colors: [NAVY] });
  assert.equal(variants(id).length, 2); assert.equal(q.val('SELECT stock FROM products WHERE id=?', [id]), 4); assert.deepEqual(hexes(id), [NAVY.hex, null, null]);
  const GREEN = { hex: '#2E7D32', name_ar: 'أخضر' };
  const r = await req('PATCH', `/admin/products/${id}`, { colors: [NAVY, GREEN], variants_edit: { add: [{ size: 'M', color: GREEN.hex, stock: 3 }] }, media_colors: { [media[1]]: GREEN.hex, [media[2]]: '#ABCDEF' } });
  assert.equal(r.status, 200); assert.deepEqual(hexes(id), [NAVY.hex, GREEN.hex, null], 'a photo can only take one of the product\'s colours');
  assert.equal(q.val('SELECT stock FROM products WHERE id=?', [id]), 7);
});

test('admin: the last colour goes, the sizes and their stock stay', async () => {
  const { id } = product();
  await req('PATCH', `/admin/products/${id}`, { colors: [] });
  assert.deepEqual(variants(id), [{ color: null, size: 'M', stock: 4 }, { color: null, size: 'L', stock: 4 }]); assert.equal(q.val('SELECT stock FROM products WHERE id=?', [id]), 8);
  const only = product({ sizes: [] }).id;
  await req('PATCH', `/admin/products/${only}`, { colors: [] });
  assert.equal(variants(only).length, 0); assert.equal(q.val('SELECT stock FROM products WHERE id=?', [only]), 4);
});

test('admin: other edits leave colours alone', async () => {
  const { id } = product();
  await req('PATCH', `/admin/products/${id}`, { price: 600 });
  assert.equal(variants(id).length, 4); assert.deepEqual(JSON.parse(q.val('SELECT colors_json FROM products WHERE id=?', [id])), [NAVY, RED]);
});

test('names are of the right family, and an old switched-off section does not block saving', async () => {
  const { nameOfColor } = await import('../src/lib/product-colors.js');
  assert.equal(nameOfColor('#0F5132').name_ar, 'أخضر غامق'); assert.equal(nameOfColor('#1B2A4A').name_ar, 'كحلي'); assert.equal(nameOfColor('هافان').name_ar, 'هافان');
  const { id } = product(); q.run("UPDATE products SET department='gone_section' WHERE id=?", [id]);
  assert.equal((await req('PATCH', `/admin/products/${id}`, { department: 'gone_section', price: 510 })).status, 200);
  assert.equal((await req('PATCH', `/admin/products/${id}`, { department: 'other_gone' })).status, 400);
});
