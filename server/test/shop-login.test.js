import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-shop-login-${randomUUID()}.db`);
process.env.JWT_SECRET = `shop-login-secret-${randomUUID()}-long-enough`;
process.env.ADMIN_KEY = `shop-login-admin-${randomUUID()}`;
process.env.BCRYPT_ROUNDS = '10';
delete process.env.JWT_EXPIRES_IN;

const { app } = await import('../src/index.js');
const { q, insert } = await import('../src/db/index.js');
const { hashPassword } = await import('../src/lib/auth.js');
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const call = async (method, url, body, token, extra = {}) => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const days = (t) => { const p = jwt.decode(t); return (p.exp - p.iat) / 86400; };
const PHONE = '01012345678';
let token = '';

test('a shop signs up with its mobile and signs in with it, typed any way', async () => {
  const made = await call('POST', '/auth/register', { name: 'منى', store_name: 'محل منى', phone: PHONE, password: 'secret-123' });
  assert.equal(made.status, 201);
  for (const email of [`${PHONE}@twist.com`, '٠١٠١٢٣٤٥٦٧٨@twist.com', '+20 101 234 5678@twist.com', `${PHONE}@TWIST.com`]) {
    const r = await call('POST', '/auth/login', { email, password: 'secret-123' });
    assert.equal(r.status, 200, email);
    token = r.body.token;
  }
  assert.equal((await call('POST', '/auth/login', { email: `${PHONE}@twist.com`, password: ' secret-123 ' })).status, 200, 'a pasted space does not matter');
  const bad = await call('POST', '/auth/login', { email: `${PHONE}@twist.com`, password: 'nope' });
  assert.equal(bad.status, 401); assert.equal(bad.body.error.code, 'invalid_credentials');
});

test('the session lasts 30 days and is renewed on every visit', async () => {
  assert.equal(days(token), 30);
  const me = await call('GET', '/auth/me', null, token);
  assert.equal(me.status, 200); assert.equal(days(me.body.token), 30);
});

test('a session opened by the admin stays short, even when it is renewed', async () => {
  const slug = q.val('SELECT slug FROM stores WHERE phone=?', [PHONE]);
  const r = await call('POST', `/admin/stores/${slug}/login-as`, {}, null, { 'x-admin-key': process.env.ADMIN_KEY });
  assert.equal(r.status, 200); assert.ok(days(r.body.token) < 0.05);
  const me = await call('GET', '/auth/me', null, r.body.token);
  assert.equal(me.status, 200); assert.ok(days(me.body.token) < 0.05);
});

test('changing the password: not the same one, the old session ends, the new one works', async () => {
  const same = await call('POST', '/auth/change-password', { current: 'secret-123', password: 'secret-123' }, token);
  assert.equal(same.status, 422); assert.equal(same.body.error.fields.password, 'password_same');
  const r = await call('POST', '/auth/change-password', { current: 'secret-123', password: 'better-456' }, token);
  assert.equal(r.status, 200);
  assert.equal((await call('GET', '/auth/me', null, token)).status, 401);
  assert.equal((await call('GET', '/auth/me', null, r.body.token)).status, 200);
  token = r.body.token;
});

test('signing out of the app stops the alerts on that phone only for its own account', async () => {
  const phone = `device-${'x'.repeat(30)}`;
  assert.equal((await call('POST', '/push/fcm/owner', { token: phone }, token)).status, 201);
  assert.equal(q.val('SELECT COUNT(*) FROM fcm_devices WHERE token=?', [phone]), 1);
  assert.equal((await call('POST', '/push/fcm/owner/remove', { token: phone })).status, 401);
  assert.equal((await call('POST', '/push/fcm/owner/remove', { token: phone }, token)).status, 200);
  assert.equal(q.val('SELECT COUNT(*) FROM fcm_devices WHERE token=?', [phone]), 0);
});

test('sign out of every device, a disabled account, and an account without a shop', async () => {
  assert.equal((await call('POST', '/auth/logout-all', {}, token)).status, 200);
  assert.equal((await call('GET', '/auth/me', null, token)).status, 401);
  const lone = insert('users', { name: 'x', email: 'lone@twist.com', password_hash: await hashPassword('secret-123'), role: 'owner' });
  assert.equal((await call('POST', '/auth/login', { email: 'lone@twist.com', password: 'secret-123' })).body.error.code, 'no_store');
  q.run("UPDATE users SET role='disabled' WHERE id=?", [lone]);
  assert.equal((await call('POST', '/auth/login', { email: 'lone@twist.com', password: 'secret-123' })).body.error.code, 'account_disabled');
});

test('ten wrong passwords lock that account for a while, not the others', async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await call('POST', '/auth/login', { email: 'someone@twist.com', password: `bad${i}` });
  assert.equal(last.status, 429); assert.equal(last.body.error.code, 'too_many_attempts');
  assert.equal((await call('POST', '/auth/login', { email: `${PHONE}@twist.com`, password: 'better-456' })).status, 200);
});
