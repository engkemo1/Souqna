import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-guard-${randomUUID()}.db`);
process.env.JWT_SECRET = `guard-jwt-secret-${randomUUID()}-0123456789`;
process.env.ADMIN_KEY = `guard-admin-key-${randomUUID()}`;

const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const { signToken } = await import('../src/lib/auth.js');
const G = await import('../src/lib/order-guard.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }));

async function req(method, url, body, who = 'admin') {
  const auth = who === 'admin' ? { 'x-admin-key': process.env.ADMIN_KEY } : who ? { Authorization: `Bearer ${who}` } : {};
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...auth }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, body: json };
}
const uid = insert('users', { name: 'Owner', email: 'o@guard.test', password_hash: 'x', role: 'owner', token_version: 1 });
const store = insert('stores', { owner_id: uid, slug: 'guard-a', code: 'GA', name_ar: 'محل', name_en: 'Store', departments: ',women,' });
const OWNER = signToken({ id: uid, token_version: 1 });
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
let n = 0;
const order = (o = {}) => { n += 1; return insert('orders', { store_id: store, number: `G-${n}-${randomUUID().slice(0, 4)}`, track_token: randomUUID().replace(/-/g, '').slice(0, 20), customer_name: 'منى', phone: '01000000001', city: 'Banha', address: 'x', subtotal: 100, total: 100, status: 'pending', created_at: ago(3), ...o }); };
const get = (id) => q.get('SELECT * FROM orders WHERE id=?', [id]);

test('trust: new, reliable and risky customers; the shop\'s own fault never counts', () => {
  assert.deepEqual([G.trustFor('01011111111').level, G.trustFor('01011111111').isNew], ['yellow', true]);
  order({ phone: '01022222222', status: 'delivered' });
  assert.equal(G.trustFor('+20 102 222 2222').level, 'green'); // any spelling of the number
  for (let i = 0; i < 3; i++) G.recordReason(order({ phone: '01033333333', status: 'cancelled' }), 'cancel', 'out_of_stock', 'shop');
  assert.equal(G.trustFor('01033333333').level, 'yellow');
  G.recordReason(order({ phone: '01044444444', status: 'cancelled' }), 'cancel', 'refused');
  assert.equal(G.trustFor('01044444444').level, 'red');
  assert.equal(G.trustFor('01044444444').refused, 1);
  for (let i = 0; i < 4; i++) order({ phone: '01044444444', status: 'delivered' }); // earned back
  assert.equal(G.trustFor('01044444444').level, 'green');
  // a refused basket from three shops is one refusal, and the basket being looked at is not counted
  const g = randomUUID();
  for (let i = 0; i < 3; i++) G.recordReason(order({ phone: '01055555555', status: 'cancelled', delivery_group: g }), 'cancel', 'no_answer');
  assert.equal(G.trustFor('01055555555').level, 'yellow');
  assert.equal(G.trustFor('01055555555', { exceptGroup: g }).isNew, true);
});

test('failed attempts: reason codes, the text older apps send, and courier problems do not blame the customer', async () => {
  const a = order({ phone: '01066666666', status: 'shipped', delivery_by: 'platform' });
  assert.equal((await req('POST', `/admin/orders/${a}/attempt-failed`, { code: 'courier_issue' })).status, 200);
  assert.equal(G.trustFor('01066666666').level, 'yellow'); assert.equal(G.trustFor('01066666666').failed, 0);
  for (const body of [{ code: 'no_answer' }, { reason: 'العميل مش موجود' }]) { q.run("UPDATE orders SET status='shipped' WHERE id=?", [a]); assert.equal((await req('POST', `/admin/orders/${a}/attempt-failed`, body)).status, 200); }
  assert.deepEqual(q.all('SELECT reason FROM order_reasons WHERE order_id=? ORDER BY id', [a]).map((x) => x.reason), ['courier_issue', 'no_answer', 'not_home']);
  assert.equal(G.trustFor('01066666666').level, 'red');
});

test('the shopper confirms once for the whole basket; closed orders cannot be confirmed', async () => {
  const g = randomUUID(); const a = order({ phone: '01077777777', delivery_group: g }); const b = order({ phone: '01077777777', delivery_group: g });
  const t = get(a).track_token;
  const before = await req('GET', `/track/${t}`, null, null);
  assert.equal(before.body.order.canConfirm, true);
  const r = await req('POST', `/track/${t}/confirm`, {}, null);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.order.buyerConfirmed, true); assert.equal(r.body.order.canConfirm, false);
  assert.ok(get(b).buyer_confirmed_at); assert.equal(get(b).status, 'pending'); // the status is the shop's business
  assert.equal((await req('POST', `/track/${t}/confirm`, {}, null)).status, 200);
  assert.equal(q.val("SELECT COUNT(*) FROM order_events WHERE order_id=? AND note LIKE '@customer%'", [a]), 1);
  const done = order({ status: 'delivered' });
  assert.equal((await req('POST', `/track/${get(done).track_token}/confirm`, {}, null)).status, 409);
});

test('call list: red first, trusted and confirmed left out; the admin can confirm by phone', async () => {
  q.run("UPDATE orders SET status='delivered' WHERE status IN ('pending','confirmed','processing')");
  const fresh = order({ phone: '01081000001', created_at: ago(0.2) }); // new customer, just ordered: not yet
  const waiting = order({ phone: '01081000002' });
  G.recordReason(order({ phone: '01081000003', status: 'cancelled' }), 'cancel', 'refused');
  const red = order({ phone: '01081000003', created_at: ago(0.1) });
  order({ phone: '01081000004', status: 'delivered' }); const trusted = order({ phone: '01081000004' });
  let r = await req('GET', '/admin/orders/to-confirm');
  assert.equal(r.status, 200); assert.deepEqual(r.body.items.map((x) => x.id), [red, waiting]); assert.equal(r.body.red, 1);
  assert.equal((await req('POST', `/admin/orders/${waiting}/buyer-confirm`, {})).status, 200);
  r = await req('GET', '/admin/orders/to-confirm'); assert.deepEqual(r.body.items.map((x) => x.id), [red]);
  assert.ok(fresh && trusted);
  const list = await req('GET', '/admin/orders'); const row = list.body.items.find((x) => x.id === red);
  assert.equal(row.trust.level, 'red'); assert.equal(row.buyer_confirmed, false);
  assert.equal((await req('GET', `/admin/orders/${red}`)).body.trust.level, 'red');
  const own = (await req('GET', `/owner/orders/${red}`, null, OWNER)).body.order.guard;
  assert.deepEqual(own, { level: 'red', label: 'خطر عدم استلام', buyerConfirmed: false }); // a shop never sees the history itself
});

test('push: once per basket, only by day, not to trusted customers', () => {
  q.run("UPDATE orders SET confirm_asked_at='x'");
  const g = randomUUID(); const a = order({ phone: '01082000001', delivery_group: g }); order({ phone: '01082000001', delivery_group: g });
  order({ phone: '01082000002', status: 'delivered' }); order({ phone: '01082000002' });
  assert.equal(G.sweepConfirm({ hour: 3 }), 0);
  assert.equal(G.sweepConfirm({ hour: 12 }), 1);
  assert.equal(G.sweepConfirm({ hour: 12 }), 0);
  assert.ok(get(a).confirm_asked_at);
});

test('cancel reasons from the shopper, the shop and the admin feed the report; old apps without a reason still work', async () => {
  const base = G.reasonsReport({ days: 30 });
  const a = order({ total: 300 }); const b = order(); const c = order(); const d = order();
  assert.equal((await req('POST', `/track/${get(a).track_token}/cancel`, { reason: 'shipping_cost' }, null)).status, 200);
  assert.equal((await req('POST', `/track/${get(b).track_token}/cancel`, { reason: 'fake' }, null)).status, 422); // not theirs to say
  assert.equal((await req('PATCH', `/owner/orders/${b}/status`, { status: 'cancelled', reason: 'out_of_stock', note: 'خلصت' }, OWNER)).status, 200);
  assert.equal((await req('PATCH', `/admin/orders/${c}/admin-status`, { status: 'cancelled', reason: 'refused' })).status, 200);
  assert.equal((await req('PATCH', `/admin/orders/${d}/admin-status`, { status: 'cancelled', note: 'قديم' })).status, 200);
  assert.ok(q.val("SELECT note FROM order_events WHERE order_id=? AND status='cancelled'", [b]).startsWith('القطعة مش متوفرة'));
  const r = (await req('GET', '/admin/orders/reasons-report?days=30')).body;
  assert.equal(r.cancelled - base.cancelled, 4); assert.equal(r.unspecified - base.unspecified, 1);
  assert.equal(r.reasons.find((x) => x.key === 'shipping_cost').value, 300);
  assert.equal(r.stores[0].label, 'محل');
});
