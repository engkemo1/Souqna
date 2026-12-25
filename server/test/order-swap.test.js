import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-swap-${randomUUID()}.db`);
process.env.JWT_SECRET = `swap-jwt-secret-${randomUUID()}-0123456789`;
process.env.ADMIN_KEY = `swap-admin-key-${randomUUID()}`;

const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const { signToken } = await import('../src/lib/auth.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }));

async function req(method, url, body, who = null) {
  const auth = who === 'admin' ? { 'x-admin-key': process.env.ADMIN_KEY } : who ? { Authorization: `Bearer ${who}` } : {};
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...auth }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, body: json };
}
const mkStore = (s) => { const u = insert('users', { name: 'O', email: `${s}@swap.test`, password_hash: 'x', role: 'owner', token_version: 1 }); return { id: insert('stores', { owner_id: u, slug: s, code: s.toUpperCase(), name_ar: `محل ${s}`, name_en: s, departments: ',women,' }), token: signToken({ id: u, token_version: 1 }) }; };
const A = mkStore('swa'); const B = mkStore('swb');
let n = 0;
/** variants: [[color, size, stock], ...] */
function product(store, price, variants, extra = {}) {
  n += 1;
  const id = insert('products', { store_id: store.id, slug: `p-${n}`, name_ar: `قطعة ${n}`, name_en: `Piece ${n}`, price, status: 'active', track_stock: 1, department: 'dresses', stock: variants.reduce((s, v) => s + v[2], 0), ...extra });
  return { id, price, v: variants.map(([color, size, stock]) => insert('variants', { product_id: id, color, size, stock })) };
}
/** lines: [[product, variantIndex, qty], ...]; stock is taken like a real order. */
function order(store, lines, extra = {}) {
  n += 1;
  const subtotal = lines.reduce((s, [p, , qty]) => s + p.price * qty, 0); const discount = extra.discount || 0; const shipping = extra.shipping ?? 50;
  const id = insert('orders', { store_id: store.id, number: `S-${n}`, track_token: randomUUID().replace(/-/g, '').slice(0, 20), customer_name: 'منى', phone: '01000000001', city: 'بنها', subtotal, shipping, total: subtotal - discount + shipping, status: 'pending', ...extra });
  const items = lines.map(([p, vi, qty]) => {
    const v = q.get('SELECT * FROM variants WHERE id=?', [p.v[vi]]);
    q.run('UPDATE variants SET stock=stock-? WHERE id=?', [qty, v.id]); q.run('UPDATE products SET stock=stock-?, sold_count=sold_count+? WHERE id=?', [qty, qty, p.id]);
    return insert('order_items', { order_id: id, product_id: p.id, variant_id: v.id, name_ar: `قطعة ${p.id}`, name_en: 'x', color: v.color, size: v.size, price: p.price, qty });
  });
  return { id, items, token: q.val('SELECT track_token FROM orders WHERE id=?', [id]) };
}
const vStock = (id) => q.val('SELECT stock FROM variants WHERE id=?', [id]);
const pStock = (id) => q.val('SELECT stock FROM products WHERE id=?', [id]);
const row = (o) => q.get('SELECT * FROM orders WHERE id=?', [o.id]);
const missing = (o, i = 0, who = A.token) => req('POST', `/owner/orders/${o.id}/items/${o.items[i]}/missing`, {}, who);
const page = async (o) => (await req('GET', `/track/${o.token}`)).body.order;

test('the shopper gets same-size pieces of the same shop: other colours first, near prices only', async () => {
  const p = product(A, 500, [['#111111', 'L', 3], ['#ff0000', 'L', 2], ['#0000ff', 'M', 5]]);
  const near = product(A, 550, [['#00ff00', 'l ', 1], ['#111111', 'L', 4]]); // spelling of the size does not matter
  product(A, 5000, [['#111111', 'L', 4]]); product(A, 500, [['#111111', 'XL', 4]]); product(A, 500, [['#111111', 'L', 0]]);
  product(A, 500, [['#111111', 'L', 4]], { department: 'shoes' }); product(A, 500, [['#111111', 'L', 4]], { status: 'draft' }); product(B, 500, [['#111111', 'L', 4]]);
  const o = order(A, [[p, 0, 1]]);
  assert.equal((await missing(o, 0, B.token)).status, 404, 'another shop cannot touch it');
  assert.equal((await missing(o)).status, 200);
  assert.equal((await missing(o)).body.already, true);
  assert.equal(vStock(p.v[0]), 0, 'nobody else can buy the missing piece'); assert.equal(pStock(p.id), 7);
  const [s] = (await page(o)).swaps;
  assert.deepEqual(s.options.map((x) => [x.productId, x.variantId, x.diff]), [[p.id, p.v[1], 0], [near.id, near.v[1], 50]]);
  assert.equal(s.only, true); assert.equal(s.removeTotal, null);
  const list = (await req('POST', '/track/batch', { tokens: [o.token] })).body.orders[0].swaps;
  assert.equal(list.length, 1); assert.equal(list[0].options, undefined);
});

test('taking a replacement moves stock, totals and the photo of the order; the missing piece never comes back', async () => {
  const p = product(A, 400, [['#111111', 'S', 2]], { department: 'bags' }); const alt = product(A, 450, [['#222222', 'S', 3]], { department: 'bags' });
  const other = product(A, 100, [['#111111', 'S', 9]], { department: 'hats' });
  const c = insert('customers', { store_id: A.id, name: 'منى', phone: '01000000001', orders_count: 1, total_spent: 950 });
  const o = order(A, [[p, 0, 2], [other, 0, 1]], { customer_id: c });
  assert.equal((await missing(o)).status, 200);
  assert.equal((await req('PATCH', `/owner/orders/${o.id}/status`, { status: 'confirmed' }, A.token)).status, 200);
  assert.equal((await req('PATCH', `/owner/orders/${o.id}/status`, { status: 'processing' }, A.token)).body.error.code, 'swap_open');
  assert.equal((await req('PATCH', `/admin/orders/${o.id}/admin-status`, { status: 'shipped' }, 'admin')).body.error.code, 'swap_open');
  assert.equal((await req('PATCH', `/owner/orders/${o.id}/items`, { items: [{ id: o.items[0], qty: 0 }] }, A.token)).body.error.code, 'swap_open');
  const [s] = (await page(o)).swaps; const opt = s.options[0];
  assert.equal(opt.productId, alt.id); assert.equal(opt.total, 1050); assert.equal(s.removeTotal, 150);
  const pick = { action: 'swap', swapId: s.id, productId: alt.id, variantId: opt.variantId };
  assert.equal((await req('POST', `/track/${o.token}/swap`, { ...pick, productId: other.id, variantId: other.v[0] })).body.error.code, 'option_gone', 'only what was offered');
  assert.equal((await req('POST', `/track/${o.token}/swap`, { ...pick, expectedTotal: 1 })).body.error.code, 'total_changed');
  const done = await req('POST', `/track/${o.token}/swap`, { ...pick, expectedTotal: 1050 });
  assert.equal(done.status, 200); assert.equal(done.body.order.swaps.length, 0); assert.equal(done.body.order.total, 1050); assert.equal(done.body.order.buyerConfirmed, true);
  assert.equal(row(o).subtotal, 1000); assert.equal(vStock(alt.v[0]), 1); assert.equal(pStock(alt.id), 1); assert.equal(vStock(p.v[0]), 0); assert.equal(pStock(p.id), 0);
  assert.equal(q.val('SELECT total_spent FROM customers WHERE id=?', [c]), 1050);
  assert.equal((await req('POST', `/track/${o.token}/swap`, pick)).body.error.code, 'swap_closed', 'twice is refused');
  assert.equal((await req('PATCH', `/owner/orders/${o.id}/status`, { status: 'processing' }, A.token)).status, 200);
  await req('PATCH', `/admin/orders/${o.id}/admin-status`, { status: 'cancelled', reason: 'customer_changed' }, 'admin');
  assert.equal(vStock(alt.v[0]), 3, 'a later cancel returns the replacement'); assert.equal(vStock(p.v[0]), 0);
});

test('carrying on without the piece: the coupon shrinks with the goods, delivery stays', async () => {
  const p = product(A, 300, [['#1', 'M', 1]], { department: 'x1' }); const k = product(A, 700, [['#1', 'M', 1]], { department: 'x2' });
  const o = order(A, [[p, 0, 1], [k, 0, 1]], { discount: 100, coupon_code: 'TEN' });
  await missing(o);
  const [s] = (await page(o)).swaps; assert.equal(s.options.length, 0); assert.equal(s.removeTotal, 680);
  const r = await req('POST', `/track/${o.token}/swap`, { action: 'remove', swapId: s.id });
  assert.equal(r.body.order.total, 680); assert.equal(r.body.order.discount, 70); assert.equal(r.body.order.items.length, 1); assert.equal(pStock(p.id), 0);
});

test('dropping the only piece cancels the order, is never held against the customer, and leaves no ghost stock', async () => {
  const g = randomUUID();
  const p = product(A, 300, [['#1', 'M', 3]], { department: 'y1' }); const k = product(B, 200, [['#1', 'M', 1]], { department: 'y1' });
  const o = order(A, [[p, 0, 1]], { delivery_group: g, delivery_by: 'platform', shipping: 40 }); const sib = order(B, [[k, 0, 1]], { delivery_group: g, delivery_by: 'platform', shipping: 0 });
  await missing(o);
  const [s] = (await page(o)).swaps;
  const r = await req('POST', `/track/${o.token}/swap`, { action: 'remove', swapId: s.id });
  assert.equal(r.body.order.status, 'cancelled'); assert.equal(vStock(p.v[0]), 0); assert.equal(pStock(p.id), 0);
  assert.equal(q.val("SELECT reason FROM order_reasons WHERE order_id=? AND kind='cancel'", [o.id]), 'out_of_stock');
  assert.equal(row(sib).shipping, 40, 'the basket keeps its delivery fee');
  // the shop or the team cancelling an unanswered one leaves no ghost stock either
  for (const by of ['shop', 'admin']) {
    const x = product(A, 300, [['#1', 'M', 5]], { department: 'y2' }); const y = order(A, [[x, 0, 2]]); await missing(y);
    const c = by === 'shop' ? await req('PATCH', `/owner/orders/${y.id}/status`, { status: 'cancelled', reason: 'out_of_stock' }, A.token) : await req('PATCH', `/admin/orders/${y.id}/admin-status`, { status: 'cancelled' }, 'admin');
    assert.equal(c.status, 200); assert.equal(vStock(x.v[0]), 0, by); assert.equal(pStock(x.id), 0, by);
    assert.equal((await page(y)).swaps.length, 0);
  }
});

test('«لقيتها» puts everything back as it was; offers, reservations and closed orders are refused', async () => {
  const p = product(A, 300, [['#1', 'M', 5]], { department: 'z1' });
  const o = order(A, [[p, 0, 2]]);
  await missing(o); assert.equal(vStock(p.v[0]), 0);
  assert.equal((await req('GET', `/owner/orders/${o.id}`, null, A.token)).body.order.items[0].missing, true);
  assert.equal((await req('GET', '/admin/orders/swaps', null, 'admin')).body.items.some((x) => x.order_id === o.id), true);
  assert.equal((await req('DELETE', `/owner/orders/${o.id}/items/${o.items[0]}/missing`, null, A.token)).status, 200);
  assert.equal(vStock(p.v[0]), 3); assert.equal(pStock(p.id), 3); assert.equal(row(o).total, 650);
  assert.equal((await req('POST', `/admin/orders/${o.id}/items/${o.items[0]}/missing`, {}, 'admin')).status, 200);
  assert.equal((await req('DELETE', `/admin/orders/${o.id}/items/${o.items[0]}/missing`, null, 'admin')).status, 200);
  for (const [extra, code] of [[{ promo_discount: 20, discount: 20 }, 'order_has_offer'], [{ delivery_by: 'pickup' }, 'pickup_order'], [{ status: 'shipped' }, 'order_locked'], [{ has_try: 1 }, 'try_order']]) {
    const x = product(A, 300, [['#1', 'M', 5]], { department: 'z2' });
    assert.equal((await missing(order(A, [[x, 0, 1]], extra))).body.error.code, code);
  }
  const st = (await req('GET', '/admin/orders/swaps', null, 'admin')).body.stats;
  assert.equal(st.removed >= 1, true); assert.equal(st.savedOrders, 1); assert.equal(st.savedValue, 680);
});

test('size answers: only after delivery, changeable, one per buyer, shown once most buyers agree', async () => {
  const p = product(A, 300, [['#1', 'M', 50]], { department: 'fit' });
  const slug = q.val('SELECT slug FROM products WHERE id=?', [p.id]);
  const detail = async () => (await req('GET', `/stores/swa/products/${slug}?x=${randomUUID()}`)).body;
  const open = order(A, [[p, 0, 1]]);
  assert.equal((await req('POST', `/track/${open.token}/fit`, { productId: p.id, fit: 'small' })).status, 409);
  const done = [0, 1, 2].map(() => order(A, [[p, 0, 1]], { status: 'delivered' }));
  assert.equal((await page(done[0])).items[0].askFit, true);
  await req('POST', `/track/${done[0].token}/fit`, { productId: p.id, fit: 'large' });
  await req('POST', `/track/${done[0].token}/fit`, { productId: p.id, fit: 'small' });
  assert.equal((await page(done[0])).items[0].fit, 'small');
  await req('POST', `/track/${done[1].token}/fit`, { productId: p.id, fit: 'small' });
  assert.equal(JSON.stringify(await detail()).includes('"buyersFit":null'), true, 'two opinions are not enough');
  insert('reviews', { store_id: A.id, product_id: p.id, order_id: done[2].id, name: 'م', rating: 5, fit: 'true' }); // an answer inside a review counts too
  insert('reviews', { store_id: A.id, product_id: p.id, order_id: done[1].id, name: 'م', rating: 5, fit: 'large' }); // same buyer: not twice
  assert.match(JSON.stringify(await detail()), /"buyersFit":\{"fit":"small","pct":67,"total":3\}/);
  assert.equal((await req('POST', `/track/${done[0].token}/fit`, { productId: 999999, fit: 'small' })).status, 404);
});
