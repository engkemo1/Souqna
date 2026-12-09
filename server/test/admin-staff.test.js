import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-staff-${randomUUID()}.db`);
process.env.JWT_SECRET = `staff-${randomUUID()}-0123456789abcdef`;
import express from 'express';
test('staff accounts: login, permissions matrix, owner-only management', async () => {
  const { errorHandler, AppError } = await import('../src/lib/errors.js');
  const S = await import('../src/lib/admin-staff.js');
  const { default: routes, staffLogin } = await import('../src/routes/admin-staff.js');
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { // same shape as the admin auth middleware
    if (req.method === 'POST' && req.path === '/staff/login') return next();
    const k = req.headers['x-admin-key'];
    if (S.isStaffToken(k)) { const u = S.verifyStaffToken(k); if (!u) return next(new AppError(401, 'unauthorized', 'x')); const why = S.denyReason(u, req.method, req.path); if (why) return next(new AppError(403, 'forbidden', why)); req.adminUser = u; return next(); }
    if (k === 'owner-key') return next();
    return next(new AppError(401, 'unauthorized', 'no'));
  });
  app.post('/staff/login', staffLogin); app.use(routes);
  app.get('/orders', (_q, r) => r.json({ ok: 1 })); app.patch('/orders/5', (_q, r) => r.json({ ok: 1 })); app.get('/deliveries/owed', (_q, r) => r.json({ ok: 1 })); app.get('/mystery', (_q, r) => r.json({ ok: 1 }));
  app.use(errorHandler);
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  const call = async (m, p, b, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(key ? { 'x-admin-key': key } : {}) }, body: b ? JSON.stringify(b) : undefined }); return [r.status, await r.json().catch(() => ({}))]; };

  assert.equal((await call('GET', '/staff'))[0], 401, 'no key, no entry');
  let [s, d] = await call('POST', '/staff', { username: 'sara', password: 'short' }, 'owner-key'); assert.equal(s, 422);
  [s, d] = await call('POST', '/staff', { username: 'sara', password: 'longenough1', name: 'سارة', perms: { orders: 'edit', deliveries: 'view', bogus: 'edit' } }, 'owner-key'); assert.equal(s, 201);
  assert.deepEqual(d.user.perms, { orders: 'edit', deliveries: 'view' }, 'unknown sections are dropped');
  assert.equal((await call('POST', '/staff', { username: 'SARA', password: 'longenough1' }, 'owner-key'))[0], 409, 'usernames are unique, any case');
  [s, d] = await call('POST', '/staff', { username: 'boss', password: 'longenough2', role: 'owner' }, 'owner-key'); assert.equal(s, 201);
  [s, d] = await call('POST', '/staff', { username: 'all', password: 'longenough3', perms: { '*': 'edit' } }, 'owner-key'); assert.equal(s, 201);

  assert.equal((await call('POST', '/staff/login', { username: 'sara', password: 'wrongwrong' }))[1].error.code, 'bad_credentials');
  assert.equal((await call('POST', '/staff/login', { username: 'nobody', password: 'wrongwrong' }))[1].error.code, 'bad_credentials');
  const login = async (u, p) => (await call('POST', '/staff/login', { username: u, password: p }))[1].token;
  const sara = await login('sara', 'longenough1'); assert.ok(sara.startsWith('staff.'));
  [s, d] = await call('GET', '/me', null, sara); assert.equal(d.perms.orders, 'edit'); assert.equal(d.perms.finance, 'none'); assert.equal(d.canManageStaff, false);
  assert.equal((await call('GET', '/orders', null, sara))[0], 200);
  assert.equal((await call('PATCH', '/orders/5', {}, sara))[0], 200, 'edit allows writes');
  assert.equal((await call('GET', '/deliveries/owed', null, sara))[0], 403, 'courier money is finance, not deliveries');
  assert.equal((await call('GET', '/mystery', null, sara))[0], 403, 'unlisted paths are refused for staff');
  assert.equal((await call('GET', '/staff', null, sara))[0], 403, 'staff cannot manage staff');
  const all = await login('all', 'longenough3');
  assert.equal((await call('GET', '/deliveries/owed', null, all))[0], 200, 'full access reaches finance');
  assert.equal((await call('GET', '/staff', null, all))[0], 403, 'full-access staff is still not an owner');
  const boss = await login('boss', 'longenough2');
  assert.equal((await call('GET', '/staff', null, boss))[0], 200, 'owner-role accounts manage staff');

  // view-only: reads pass, writes are refused with a clear message
  const sid = (await call('GET', '/staff', null, 'owner-key'))[1].users.find((u) => u.username === 'sara').id;
  await call('PATCH', `/staff/${sid}`, { perms: { orders: 'view' } }, 'owner-key');
  assert.equal((await call('GET', '/orders', null, sara))[0], 200, 'perm change applies to the live token');
  [s, d] = await call('PATCH', '/orders/5', {}, sara); assert.equal(s, 403); assert.match(d.error.message, /عرض بس/);
  // disable + password reset kill existing sessions
  await call('PATCH', `/staff/${sid}`, { active: false }, 'owner-key');
  assert.equal((await call('GET', '/orders', null, sara))[0], 401, 'disabled accounts lose their token at once');
  assert.equal((await call('POST', '/staff/login', { username: 'sara', password: 'longenough1' }))[0], 401);
  await call('PATCH', `/staff/${sid}`, { active: true, password: 'brandnewpass1' }, 'owner-key');
  assert.equal((await call('GET', '/orders', null, sara))[0], 401, 'old token dies when the password changes');
  assert.ok(await login('sara', 'brandnewpass1'));
  assert.equal((await call('DELETE', `/staff/${sid}`, null, 'owner-key'))[0], 200);
  // lock after repeated wrong passwords
  for (let i = 0; i < 8; i++) await call('POST', '/staff/login', { username: 'all', password: 'nope-nope' });
  [s, d] = await call('POST', '/staff/login', { username: 'all', password: 'longenough3' }); assert.equal(d.error.code, 'locked');
  // every first segment used by the admin API is classified
  for (const seg of ['ai-usage','alerts','audit','backup','broken-links','buyers','campaigns','cashier-sync','category-aliases','category-migrations','category-requests','category-review','commission','coupons','couriers','custom-requests','customers','deliveries','delivery-people','delivery-rates','delivery-runs','delivery-zones','departments','economics','export','featured','free-shipping','growth','growth-tools','homepage-ads','image-library','insights','look-of-day','look-review','metrics','moda-prompts','notifications','orders','overview','photos','products','reports','resources','reviews','sale-campaigns','services','slug-redirects','sourcing','status','stores','stories','stylist','stylist-log','subscriptions','today','traffic','visitors','visual','visual-tags','whatsapp','wheel']) assert.ok(S.sectionOf('/' + seg), seg);
  srv.close();
});
