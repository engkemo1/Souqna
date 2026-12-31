// «نسيت الباسورد» with a WhatsApp code, and the «كمّل محلك» list of a new shop.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path'; import { randomUUID } from 'node:crypto'; import { createServer } from 'node:http';
const sent = []; let down = false;
const meta = createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { if (down) { res.statusCode = 400; res.end('{"error":{}}'); return; } const m = JSON.parse(b); sent.push({ to: m.to, code: m.template?.components?.[0]?.parameters?.[0]?.text }); res.setHeader('Content-Type', 'application/json'); res.end('{"messages":[{"id":"x"}]}'); }); });
await new Promise((r) => meta.listen(0, '127.0.0.1', r));
Object.assign(process.env, { DB_FILE: path.join(os.tmpdir(), `souqna-reset-${randomUUID()}.db`), JWT_SECRET: `reset-secret-${randomUUID()}-long-enough`, ADMIN_KEY: `reset-admin-${randomUUID()}`, BCRYPT_ROUNDS: '10', NODE_ENV: 'test', WA_ENABLED: '1', WA_TOKEN: 't', WA_PHONE_ID: '1', WA_APP_SECRET: 's', WA_AUTH_TEMPLATE: 'login_code', WA_API_BASE: `http://127.0.0.1:${meta.address().port}` });
const { app } = await import('../src/index.js'); const { q, insert } = await import('../src/db/index.js'); const { hashPassword } = await import('../src/lib/auth.js');
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => { server.closeAllConnections?.(); server.close(); meta.closeAllConnections?.(); meta.close(); });
const call = async (method, url, body, token) => { const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: res.status, body: await res.json().catch(() => null) }; };
const pw = await hashPassword('old-pass-1'); let n = 0;
const shop = (email, extra = {}) => { n += 1; const u = insert('users', { name: 'O', email, password_hash: pw, role: 'owner', token_version: 1 }); const s = insert('stores', { owner_id: u, slug: `s${n}`, code: `S${n}`, name_ar: `محل ${n}`, name_en: `s${n}`, status: 'active', ...extra }); return { u, s }; };
const code = (r) => r.body.error?.code; const login = (email, password) => call('POST', '/auth/login', { email, password });
const free = () => q.run('DELETE FROM rate_limits');

test('the code goes to the shop number, sets a new password once, and signs every other device out', async () => {
  const { u } = shop('rose@twist.com', { phone: '01011112222' }); const old = (await login('rose@twist.com', 'old-pass-1')).body.token;
  const r = await call('POST', '/auth/reset/send', { email: 'rose@twist.com' }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.to, '222'); assert.equal(sent.at(-1).to, '201011112222');
  assert.equal(code(await call('POST', '/auth/reset/send', { email: 'rose@twist.com' })), 'otp_wait');
  const good = sent.at(-1).code; const bad = good === '000000' ? '111111' : '000000'; const put = (c, password = 'new-pass-1') => call('POST', '/auth/reset', { email: 'rose@twist.com', code: c, password });
  assert.equal(code(await put(bad)), 'otp_wrong'); assert.equal((await put(good, 'short')).status, 422);
  const ok = await put(good); assert.equal(ok.status, 200); assert.equal(ok.body.user.id, u); assert.equal((await call('GET', '/auth/me', null, ok.body.token)).status, 200);
  assert.equal((await call('GET', '/auth/me', null, old)).status, 401); assert.equal(code(await put(good)), 'otp_expired', 'once only');
  assert.equal((await login('rose@twist.com', 'old-pass-1')).status, 401); assert.equal((await login('rose@twist.com', 'new-pass-1')).status, 200);
});
test('the shop mobile finds an account made with an email; the same number on two shops does not', async () => {
  free();
  assert.equal((await call('POST', '/auth/reset/send', { email: '٠١٠١١١١٢٢٢٢@twist.com' })).status, 200);
  shop('two@twist.com', { phone: '01011112222' }); assert.equal(code(await call('POST', '/auth/reset/send', { email: '01011112222@twist.com' })), 'no_account');
  assert.equal(code(await call('POST', '/auth/reset/send', { email: 'nobody@twist.com' })), 'no_account');
});
test('five wrong codes end it', async () => {
  free(); shop('five@twist.com', { phone: '01033334444' }); await call('POST', '/auth/reset/send', { email: 'five@twist.com' }); const good = sent.at(-1).code; const bad = good === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal(code(await call('POST', '/auth/reset', { email: 'five@twist.com', code: bad, password: 'new-pass-1' })), 'otp_wrong');
  assert.equal(code(await call('POST', '/auth/reset', { email: 'five@twist.com', code: good, password: 'new-pass-1' })), 'otp_locked');
});
test('a changed number does not take the account: staff cannot change it, and a new one waits', async () => {
  free(); const { s } = shop('hold@twist.com', { phone: '01055556666' }); const owner = (await login('hold@twist.com', 'old-pass-1')).body.token;
  const m = insert('users', { name: 'M', email: 'mgr@twist.com', password_hash: pw, role: 'staff', token_version: 1 }); insert('store_staff', { store_id: s, user_id: m, perm: 'manager', active: 1 }); const mgr = (await login('mgr@twist.com', 'old-pass-1')).body.token;
  const save = (phone, tk) => call('PUT', '/owner/store', { name_ar: 'محل الورد', name_en: 'rose', phone }, tk);
  assert.equal(code(await save('01099998888', mgr)), 'staff_phone'); assert.equal((await save('+20 105 555 6666', mgr)).status, 200, 'the same number, written differently');
  assert.equal(code(await call('POST', '/auth/reset/send', { email: 'mgr@twist.com' })), 'reset_ask_owner');
  assert.equal((await save('01099998888', owner)).status, 200); assert.equal(code(await call('POST', '/auth/reset/send', { email: 'hold@twist.com' })), 'reset_ask_twist');
  q.run('UPDATE stores SET phone_changed_at=? WHERE id=?', [new Date(Date.now() - 4 * 864e5).toISOString(), s]); assert.equal((await call('POST', '/auth/reset/send', { email: 'hold@twist.com' })).status, 200); assert.equal(sent.at(-1).to, '201099998888');
});
test('an account made with the mobile uses that mobile; no number, WhatsApp down or a closed account ask the team', async () => {
  free(); shop('01077778888@twist.com', { phone: '01000000009' }); await call('POST', '/auth/reset/send', { email: '01077778888@twist.com' }); assert.equal(sent.at(-1).to, '201077778888');
  shop('none@twist.com', { phone: '0133221100' }); assert.equal(code(await call('POST', '/auth/reset/send', { email: 'none@twist.com' })), 'reset_ask_twist');
  const { u } = shop('down@twist.com', { phone: '01012121212' }); down = true; assert.equal(code(await call('POST', '/auth/reset/send', { email: 'down@twist.com' })), 'reset_ask_twist'); down = false;
  q.run("UPDATE users SET role='disabled' WHERE id=?", [u]); assert.equal(code(await call('POST', '/auth/reset/send', { email: 'down@twist.com' })), 'account_disabled');
});
test('the list of a new shop: what is left, and nothing once it is done or the shop is old', async () => {
  free(); const { s } = shop('new@twist.com', { phone: '01044445555', application_json: JSON.stringify({ sellsFrom: 'home', reviewedAt: new Date().toISOString() }) }); const tk = (await login('new@twist.com', 'old-pass-1')).body.token; const list = async () => (await call('GET', '/owner/setup-list', null, tk)).body.setup;
  assert.deepEqual((await list()).items.map((i) => [i.key, i.done]), [['products', false], ['logo', false], ['cover', false], ['page', false]]);
  const put = (b) => call('PUT', '/owner/setup-list', b, tk); assert.equal((await put({ page: 'محل الورد', site: 'facebook' })).body.error.fields.page, 'page_unclear');
  assert.equal((await put({ page: 'rose.shop', site: 'facebook' })).status, 200); assert.equal(q.val('SELECT facebook FROM stores WHERE id=?', [s]), 'rose.shop'); await put({ page: 'https://instagram.com/rose_s/?x=1' }); assert.equal(q.val('SELECT instagram FROM stores WHERE id=?', [s]), 'rose_s'); assert.equal(q.val('SELECT facebook FROM stores WHERE id=?', [s]), 'rose.shop', 'the other one stays');
  await put({ hours: { open: '11:00', close: '23:00', off: 5 } }); assert.equal(q.val('SELECT day_off FROM stores WHERE id=?', [s]), 5);
  for (let i = 0; i < 5; i++) insert('products', { store_id: s, slug: `np${i}`, name_ar: 'x', name_en: 'x', price: 1, status: 'active' });
  assert.equal((await list()).items[0].done, true); q.run('UPDATE stores SET application_json=? WHERE id=?', [JSON.stringify({ reviewedAt: '2025-01-01T00:00:00Z' }), s]); assert.equal(await list(), null);
});
