import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-addr-${randomUUID()}.db`);
process.env.JWT_SECRET = `addr-${randomUUID()}-0123456789`;
process.env.ADMIN_KEY = 'addr-admin-key-0123456789';

test('saved addresses: max 5, one default, own addresses only, email in /me', async () => {
  const { default: buyerRoutes } = await import('../src/routes/buyer.js');
  const { errorHandler } = await import('../src/lib/errors.js');
  const { signBuyer } = await import('../src/lib/buyers.js');
  const { insert } = await import('../src/db/index.js');
  const me = insert('buyers', { name: 'Me', phone: '01011111111', password_hash: 'x', email: 'me@example.test' });
  const other = insert('buyers', { name: 'Other', phone: '01022222222', password_hash: 'x' });
  const app = express(); app.use(express.json()); app.use('/api/buyer', buyerRoutes); app.use(errorHandler);
  const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const call = (tok, method, url, body) => fetch(`http://127.0.0.1:${server.address().port}/api/buyer${url}`, {
    method, headers: { 'content-type': 'application/json', ...(tok ? { 'x-buyer-token': tok } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  try {
    const t = signBuyer({ id: me }); const t2 = signBuyer({ id: other });
    assert.equal((await call(null, 'GET', '/addresses')).status, 401);
    assert.equal((await call(t, 'GET', '/me')).body.buyer.email, 'me@example.test');
    const a = { governorate: 'Qalyubia', city: 'بنها', address: 'شارع الجلاء عمارة 5 الدور 2' };
    let r = await call(t, 'POST', '/addresses', { ...a, label: 'البيت' });
    assert.equal(r.status, 201);
    assert.equal(r.body.items.length, 1);
    assert.equal(r.body.items[0].isDefault, true); // the first one becomes the default
    r = await call(t, 'POST', '/addresses', { ...a, label: 'الشغل', isDefault: true });
    assert.equal(r.body.items.filter((x) => x.isDefault).length, 1);
    assert.equal(r.body.items[0].label, 'الشغل'); // default first
    assert.equal((await call(t, 'POST', '/addresses', { ...a, address: 'abc' })).status >= 400, true); // too short
    assert.equal((await call(t, 'POST', '/addresses', { ...a, phone: '123' })).status >= 400, true); // bad phone
    for (let i = 0; i < 3; i += 1) assert.equal((await call(t, 'POST', '/addresses', a)).status, 201);
    assert.equal((await call(t, 'POST', '/addresses', a)).status, 422); // sixth: over the limit
    const list = (await call(t, 'GET', '/addresses')).body.items;
    assert.equal(list.length, 5);
    assert.equal((await call(t2, 'GET', '/addresses')).body.items.length, 0); // not visible to other shoppers
    assert.equal((await call(t2, 'PUT', `/addresses/${list[0].id}`, a)).status, 404);
    await call(t2, 'DELETE', `/addresses/${list[0].id}`);
    assert.equal((await call(t, 'GET', '/addresses')).body.items.length, 5); // other shopper's delete changed nothing
    r = await call(t, 'DELETE', `/addresses/${list[0].id}`); // delete the default
    assert.equal(r.body.items.length, 4);
    assert.equal(r.body.items.filter((x) => x.isDefault).length, 1); // another one was promoted
  } finally { server.close(); }
});
