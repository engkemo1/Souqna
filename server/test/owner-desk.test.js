import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-desk-${randomUUID()}.db`);
process.env.JWT_SECRET = `desk-jwt-secret-${randomUUID()}-0123456789abcdef`;
process.env.ADMIN_KEY = `desk-admin-key-${randomUUID()}`;

const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const { signToken } = await import('../src/lib/auth.js');
const { markShopPaid } = await import('../src/lib/commission.js');
const { staffAllowed } = await import('../src/lib/store-staff.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }));

async function req(method, url, token, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/owner${url}`, {
    method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const shop = (n) => {
  const u = insert('users', { name: n, email: `${n}@desk.test`, password_hash: 'x', role: 'owner', token_version: 1 });
  const id = insert('stores', { owner_id: u, slug: `desk-${n}`, code: n.toUpperCase(), name_ar: n, name_en: n, departments: ',women,' });
  return { id, token: signToken({ id: u, token_version: 1 }) };
};
const A = shop('aa'); const B = shop('bb');
const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString().replace('T', ' ').slice(0, 19);
let n = 1000;
const order = (o = {}) => insert('orders', { store_id: A.id, number: `D${n++}`, customer_name: 'منى', phone: '01000000001', subtotal: 1000, total: 1000, status: 'pending', created_at: ago(0), ...o });
const product = (o = {}) => insert('products', { store_id: A.id, slug: `p${n++}`, name_ar: 'فستان ورد', name_en: 'Dress', price: 1000, stock: 10, low_stock_at: 3, created_at: ago(24 * 60), ...o });

test('late orders: only what the shop itself is holding', async () => {
  const oldNew = order({ created_at: ago(3) });
  const fresh = order({ created_at: ago(1) });
  const oldAccepted = order({ status: 'confirmed', created_at: ago(30) });
  const twistHas = order({ status: 'processing', delivery_by: 'platform', created_at: ago(30) });
  const held = order({ status: 'confirmed', delivery_by: 'pickup', created_at: ago(30) });
  const { body } = await req('GET', '/orders?late=1', A.token);
  assert.deepEqual(body.items.map((x) => x.id).sort(), [oldNew, oldAccepted].sort());
  assert.equal(body.counts.late, 2);
  const all = (await req('GET', '/orders', A.token)).body.items;
  const by = (id) => all.find((x) => x.id === id);
  assert.equal(by(fresh).late, false); assert.equal(by(twistHas).late, false); assert.equal(by(held).late, false); assert.equal(by(oldNew).late, true);
  assert.equal(by(fresh).next, 'confirmed'); assert.equal(by(twistHas).next, null, 'pickup and delivery are Twist\'s');
  const desk = (await req('GET', '/desk', A.token)).body;
  assert.equal(desk.todo.find((x) => x.key === 'late').count, 2);
  assert.equal(desk.todo[0].key, 'late');
});

test('bulk status: moves what can move, names what cannot, never touches another shop', async () => {
  const a = order(); const b = order({ status: 'delivered' });
  const foreign = insert('orders', { store_id: B.id, number: `F${n++}`, customer_name: 'x', phone: '01000000002', subtotal: 10, total: 10, status: 'pending' });
  const { status, body } = await req('POST', '/orders/bulk-status', A.token, { ids: [a, b, foreign], status: 'confirmed' });
  assert.equal(status, 200); assert.deepEqual(body.ids, [a]);
  assert.deepEqual(body.skipped.map((x) => x.reason), ['invalid_transition', 'not_found']);
  assert.equal(body.skipped[1].number, null);
  assert.equal(q.val('SELECT status FROM orders WHERE id=?', [foreign]), 'pending');
  assert.equal(q.val("SELECT COUNT(*) FROM order_events WHERE order_id=? AND status='confirmed'", [a]), 1);
  assert.equal((await req('POST', '/orders/bulk-status', A.token, { ids: [a], status: 'cancelled' })).status, 422, 'no bulk cancel');
});

test('private notes stay in the shop', async () => {
  const id = order();
  assert.equal((await req('PUT', `/orders/${id}/note`, A.token, { note: ' يتصل بعد العصر ' })).body.note, 'يتصل بعد العصر');
  assert.equal((await req('GET', `/orders/${id}`, A.token)).body.order.privateNote, 'يتصل بعد العصر');
  assert.equal((await req('PUT', `/orders/${id}/note`, B.token, { note: 'x' })).status, 404);
  await req('PUT', `/orders/${id}/note`, A.token, { note: '' });
  assert.equal((await req('GET', `/orders/${id}`, A.token)).body.order.privateNote, '');
});

test('customers: groups, notes, export', async () => {
  const c = (o) => insert('customers', { store_id: A.id, name: 'سارة', phone: `0101${n++}`, orders_count: 1, total_spent: 500, last_order_at: ago(1), created_at: ago(24 * 90), ...o });
  const vip = c({ total_spent: 9000 }); const quiet = c({ last_order_at: ago(24 * 60), orders_count: 2 }); const fresh = c({ created_at: ago(5) }); const evil = c({ name: '=HYPERLINK("x")' });
  const ids = async (s) => (await req('GET', `/customers?segment=${s}`, A.token)).body.items.map((x) => x.id);
  assert.deepEqual(await ids('vip'), [vip]); assert.deepEqual(await ids('quiet'), [quiet]); assert.deepEqual(await ids('new'), [fresh]); assert.deepEqual(await ids('noted'), []);
  await req('PUT', `/customers/${vip}/note`, A.token, { note: 'بتحب المقاس الواسع' });
  assert.deepEqual(await ids('noted'), [vip]);
  const list = (await req('GET', '/customers', A.token)).body;
  assert.equal(list.items.length, 4); assert.equal(list.segments.vip, 1); assert.equal((await req('GET', '/customers?segment=constructor', A.token)).body.items.length, 4, 'unknown group = everyone');
  const o = order({ customer_id: vip }); insert('order_items', { order_id: o, name_ar: 'ف', name_en: 'd', size: 'XL', price: 10, qty: 2 });
  assert.deepEqual((await req('GET', `/customers/${vip}`, A.token)).body.customer.sizes, ['XL']);
  const ex = (await req('GET', '/customers/export', A.token)).body;
  assert.equal(ex.rows, 4); assert.match(ex.csv, /"'=HYPERLINK/, 'no formula runs'); assert.ok(evil);
});

test('stock: slow, restock, price moves', async () => {
  const slow = product(); const fresh = product({ created_at: ago(24) }); const moving = product({ stock: 2 }); const lostSize = product({ stock: 9 });
  const o = order({ created_at: ago(48) }); insert('order_items', { order_id: o, product_id: moving, name_ar: 'ف', name_en: 'd', price: 10, qty: 7 });
  insert('variants', { product_id: lostSize, size: 'L', stock: 0 }); insert('variants', { product_id: lostSize, size: 'M', stock: 9 });
  const r = (await req('GET', '/products?stock=slow', A.token)).body;
  assert.ok(r.items.some((x) => x.id === slow)); assert.ok(!r.items.some((x) => [fresh, moving].includes(x.id))); assert.equal(r.counts.slow, r.items.length);
  const rs = (await req('GET', '/products/restock', A.token)).body.items;
  assert.equal(rs[0].id, moving, 'best seller first'); assert.equal(rs[0].sold30, 7); assert.equal(rs[0].suggest, 5); assert.equal(rs.find((x) => x.id === lostSize).state, 'sizes'); assert.ok(!rs.some((x) => x.id === slow));
  const sale = product({ price: 800, compare_at_price: 1000 });
  const up = (await req('POST', '/products/bulk', A.token, { ids: [slow, sale], action: 'price', percent: 7 })).body;
  assert.equal(up.done, 2);
  assert.deepEqual({ ...q.get('SELECT price, compare_at_price AS c FROM products WHERE id=?', [slow]) }, { price: 1070, c: null });
  assert.deepEqual({ ...q.get('SELECT price, compare_at_price AS c FROM products WHERE id=?', [sale]) }, { price: 855, c: 1070 });
  assert.equal((await req('POST', '/products/bulk', A.token, { ids: [slow], action: 'discount', percent: -5 })).status, 422);
});

test('goal and ready messages', async () => {
  const g = (await req('PUT', '/desk/goal', A.token, { target: 50000 })).body;
  assert.equal(g.target, 50000); assert.ok(g.perDay > 0); assert.equal((await req('GET', '/desk', B.token)).body.goal.target, 0);
  const own = [{ title: 'خاصة', text: 'أهلا {name}' }];
  assert.deepEqual((await req('PUT', '/quick-messages', A.token, { order: own })).body.order, own);
  assert.ok((await req('GET', '/quick-messages', A.token)).body.review.length > 1);
  assert.ok((await req('PUT', '/quick-messages', A.token, { order: null })).body.order.length > 1);
});

test('money: net per order, recorded payments, the shop\'s own deliveries apart', async () => {
  const month = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 7);
  const done = (o) => { const id = insert('orders', { store_id: B.id, number: `M${n++}`, customer_name: 'هدى', phone: '01000000003', status: 'delivered', subtotal: 1000, discount: 100, total: 950, shipping: 50, delivery_by: 'platform', created_at: ago(0), updated_at: ago(0), ...o }); insert('order_events', { order_id: id, status: 'delivered', created_at: ago(0) }); return id; };
  const paid = done({}); done({}); done({ delivery_by: 'store' });
  markShopPaid(paid, true);
  const { body } = await req('GET', `/money?month=${month}`, B.token);
  assert.equal(body.twist.orders, 2); assert.equal(body.twist.sales, 1800); assert.equal(body.twist.commission, 144); assert.equal(body.twist.net, 1656);
  assert.equal(body.twist.paid, 828); assert.equal(body.twist.unrecorded, 828); assert.deepEqual(body.own, { orders: 1, sales: 950 });
  assert.equal((await req('GET', '/money?month=2999-01', B.token)).status, 400);
  assert.equal((await req('GET', '/money/export', B.token)).body.rows, 2);
  assert.match((await req('GET', '/orders/export', B.token)).body.csv, /هدى/);
});

test('staff: money and the desk are the owner\'s; order staff keep notes and messages', () => {
  for (const p of ['/money', '/desk', '/desk/goal']) { assert.equal(staffAllowed('orders', 'GET', p), false); assert.equal(staffAllowed('catalog', 'GET', p), false); assert.equal(staffAllowed('manager', 'GET', p), true); }
  assert.equal(staffAllowed('orders', 'GET', '/quick-messages'), true); assert.equal(staffAllowed('catalog', 'GET', '/quick-messages'), false);
});
