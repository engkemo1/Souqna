import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-ss-${randomUUID()}.db`);
process.env.JWT_SECRET = `ss-jwt-secret-${randomUUID()}-0123456789abcdef`;
process.env.ADMIN_KEY = `ss-admin-key-${randomUUID()}`;

const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const { signToken } = await import('../src/lib/auth.js');
const { staffAllowed } = await import('../src/lib/store-staff.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }));

async function req(method, url, token, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, {
    method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, body: json };
}

const owner = insert('users', { name: 'Owner', email: 'owner@ss.test', password_hash: 'x', role: 'owner', token_version: 1 });
const storeId = insert('stores', { owner_id: owner, slug: 'ss-a', code: 'SA', name_ar: 'محل', name_en: 'Store', departments: ',women,' });
const O = signToken({ id: owner, token_version: 1 });
const other = insert('users', { name: 'Other', email: 'other@ss.test', password_hash: 'x', role: 'owner', token_version: 1 });
insert('stores', { owner_id: other, slug: 'ss-b', code: 'SB', name_ar: 'محل ب', name_en: 'Store B', departments: ',men,' });
const X = signToken({ id: other, token_version: 1 });

/** Add a person, sign in with the temporary password, choose a new one; returns { id, token }. */
async function hire(perm) {
  const email = `${perm}-${randomUUID().slice(0, 6)}@ss.test`;
  const add = await req('POST', '/owner/staff', O, { name: `S ${perm}`, email, password: 'temp-pass-1', perm });
  assert.equal(add.status, 201, JSON.stringify(add.body));
  const login = await req('POST', '/auth/login', null, { email, password: 'temp-pass-1' });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  assert.equal(login.body.user.staffPerm, perm);
  assert.equal(login.body.user.mustChangePassword, true);
  assert.equal(login.body.store.slug, 'ss-a');
  const ch = await req('POST', '/auth/change-password', login.body.token, { current: 'temp-pass-1', password: 'own-pass-22' });
  assert.equal(ch.status, 200, JSON.stringify(ch.body));
  return { id: add.body.id, email, token: ch.body.token };
}

test('permission matrix', () => {
  assert.equal(staffAllowed('orders', 'PUT', '/orders/5'), true);
  assert.equal(staffAllowed('orders', 'POST', '/products'), false);
  assert.equal(staffAllowed('catalog', 'POST', '/products'), true);
  assert.equal(staffAllowed('catalog', 'GET', '/orders'), false);
  assert.equal(staffAllowed('orders', 'PUT', '/store'), false);
  assert.equal(staffAllowed('manager', 'PUT', '/store'), true);
  assert.equal(staffAllowed('manager', 'GET', '/staff'), false);
  assert.equal(staffAllowed('nope', 'GET', '/orders'), false);
});

test('each role reaches only its own routes over HTTP', async () => {
  const o = await hire('orders'); const c = await hire('catalog'); const m = await hire('manager');
  const get = async (t, p) => (await req('GET', p, t)).status;
  assert.equal(await get(o.token, '/auth/me'), 200);
  assert.deepEqual([await get(o.token, '/owner/orders'), await get(o.token, '/owner/customers'), await get(o.token, '/owner/reviews'), await get(o.token, '/owner/products'), await get(o.token, '/owner/promotions'), await get(o.token, '/owner/staff')], [200, 200, 200, 403, 403, 403]);
  assert.deepEqual([await get(c.token, '/owner/products'), await get(c.token, '/owner/categories'), await get(c.token, '/owner/orders'), await get(c.token, '/owner/customers'), await get(c.token, '/owner/staff')], [200, 200, 403, 403, 403]);
  assert.deepEqual([await get(m.token, '/owner/orders'), await get(m.token, '/owner/products'), await get(m.token, '/owner/promotions'), await get(m.token, '/owner/staff')], [200, 200, 200, 403]);
  assert.equal((await req('POST', '/owner/staff', m.token, { name: 'Evil', email: 'e@ss.test', password: 'temp-pass-1', perm: 'manager' })).status, 403);
});

test('the cashier (money) is for the owner and managers only', async () => {
  const c = await hire('catalog'); const o = await hire('orders');
  for (const t of [c.token, o.token]) {
    const r = await req('GET', '/pos/bootstrap', t);
    assert.equal(r.status, 403); assert.equal(r.body.error.code, 'staff_forbidden');
  }
});

test('catalog staff never receive customer names, phones or sales figures', async () => {
  insert('orders', { store_id: storeId, number: `SS-${randomUUID().slice(0, 6)}`, track_token: randomUUID(), customer_name: 'سارة السرية', phone: '01012345678', city: 'Banha', address: 'x', subtotal: 777, total: 777, status: 'pending' });
  const c = await hire('catalog');
  assert.equal((await req('GET', '/owner/overview', c.token)).status, 403);
  for (const p of ['/owner/notifications', '/push/inbox']) {
    const r = await req('GET', p, c.token);
    assert.equal(r.status, 200, p);
    const s = JSON.stringify(r.body);
    assert.ok(!s.includes('سارة السرية') && !s.includes('01012345678'), `${p} leaks a customer`);
  }
  const o = await hire('orders');
  assert.ok(JSON.stringify((await req('GET', '/owner/notifications', o.token)).body).includes('سارة السرية'));
});

test('switching off, removing and re-hiring', async () => {
  const s = await hire('orders');
  const device = `device-token-${randomUUID()}`;
  assert.equal((await req('POST', '/push/fcm/owner', s.token, { token: device })).status, 201);
  assert.equal(q.val('SELECT COUNT(*) FROM fcm_devices WHERE token=?', [device]), 1);
  assert.equal((await req('PUT', `/owner/staff/${s.id}`, X, { active: false })).status, 404); // another store's owner
  assert.equal((await req('PUT', `/owner/staff/${s.id}`, O, { active: false })).status, 200);
  assert.equal((await req('GET', '/owner/orders', s.token)).status, 401);
  assert.equal(q.val('SELECT COUNT(*) FROM fcm_devices WHERE token=?', [device]), 0, 'phone must stop receiving order alerts');
  assert.equal((await req('POST', '/auth/login', null, { email: s.email, password: 'own-pass-22' })).status, 403);
  assert.equal((await req('PUT', `/owner/staff/${s.id}`, O, { active: true })).status, 200);
  assert.equal((await req('POST', '/auth/login', null, { email: s.email, password: 'own-pass-22' })).status, 200);
  assert.equal((await req('DELETE', `/owner/staff/${s.id}`, O)).status, 200);
  assert.notEqual((await req('POST', '/auth/login', null, { email: s.email, password: 'own-pass-22' })).status, 200);
  assert.equal((await req('POST', '/owner/staff', O, { name: 'Back', email: s.email, password: 'temp-pass-1', perm: 'orders' })).status, 201, 'a removed person can be hired again');
});

test('at most 10 active, also when switching one back on; duplicate email refused', async () => {
  q.run('DELETE FROM store_staff WHERE store_id=?', [storeId]);
  const ids = [];
  for (let i = 0; i < 10; i++) ids.push((await req('POST', '/owner/staff', O, { name: `N${i}x`, email: `n${i}@ss.test`, password: 'temp-pass-1', perm: 'orders' })).body.id);
  assert.equal((await req('POST', '/owner/staff', O, { name: 'Extra', email: 'extra@ss.test', password: 'temp-pass-1', perm: 'orders' })).status, 422);
  await req('PUT', `/owner/staff/${ids[0]}`, O, { active: false });
  assert.equal((await req('POST', '/owner/staff', O, { name: 'Extra', email: 'n1@ss.test', password: 'temp-pass-1', perm: 'orders' })).status, 409);
  assert.equal((await req('POST', '/owner/staff', O, { name: 'Extra', email: 'extra@ss.test', password: 'temp-pass-1', perm: 'orders' })).status, 201);
  assert.equal((await req('PUT', `/owner/staff/${ids[0]}`, O, { active: true })).status, 422);
});

test('deleting a store closes its staff accounts and frees their emails', async () => {
  const uid = insert('users', { name: 'Gone', email: 'gone@ss.test', password_hash: 'x', role: 'owner', token_version: 1 });
  insert('stores', { owner_id: uid, slug: 'ss-gone', code: 'SG', name_ar: 'محل هيتحذف', name_en: 'Gone', departments: ',women,' });
  const who = { name: 'Left', email: 'left@ss.test', password: 'temp-pass-1', perm: 'orders' };
  assert.equal((await req('POST', '/owner/staff', signToken({ id: uid, token_version: 1 }), who)).status, 201);
  const del = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/stores/ss-gone`, { method: 'DELETE', headers: { 'Content-Type': 'application/json', 'x-admin-key': process.env.ADMIN_KEY }, body: JSON.stringify({ confirm: 'ss-gone' }) });
  assert.equal(del.status, 200);
  assert.notEqual((await req('POST', '/auth/login', null, { email: who.email, password: who.password })).status, 200);
  assert.equal((await req('POST', '/owner/staff', X, who)).status, 201, 'another shop can hire them');
});
