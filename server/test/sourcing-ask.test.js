// «ابعت الطلب لمحلات»: the platform sends the sourcing request to the chosen shops by itself (WhatsApp template, image header),
// without the customer's budget or contact details, and remembers who was asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const ADMIN_KEY = 'test-admin-key-0123456789';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-srcask-${randomUUID()}.db`);
process.env.JWT_SECRET = `sa-${randomUUID()}-min32charslong-xxxxxxxx`;
process.env.ADMIN_KEY = ADMIN_KEY; process.env.NODE_ENV = 'test';
process.env.WA_TOKEN = 'tok'; process.env.WA_PHONE_ID = '12345'; process.env.WA_API_BASE = 'https://graph.test/v21.0';
const { default: adminRoutes } = await import('../src/routes/admin.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q } = await import('../src/db/index.js');
const { config } = await import('../src/config.js');
const app = express(); app.use(express.json()); app.use('/api/admin', adminRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
const realFetch = globalThis.fetch; const sent = [];
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith('https://graph.test')) { const body = JSON.parse(opts.body); sent.push({ url: String(url), body }); return new Response(JSON.stringify({ ok: true }), { status: body.to === '201000000099' ? 400 : 200 }); }
  return realFetch(url, opts);
};
test.after(() => { globalThis.fetch = realFetch; return new Promise((r) => server.close(r)); });
const call = async (method, url, body) => { const res = await realFetch(`http://127.0.0.1:${server.address().port}/api/admin${url}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY }, body: body ? JSON.stringify(body) : undefined }); return { status: res.status, json: await res.json().catch(() => ({})) }; };

const owner = insert('users', { name: 'O', email: 'o@sa.test', password_hash: 'x' });
const mk = (n, wa) => insert('stores', { owner_id: owner, slug: `sa-${n}`, code: `SA${n}`, name_ar: 'محل' + n, name_en: 'S' + n, status: 'active', whatsapp: wa, phone: wa });
const s1 = mk(1, '01011112222'); const s2 = mk(2, '01099999999'); const bad = mk(3, '01000000099');
const reqId = insert('sourcing_requests', { number: 'RQ-1', track_token: 'tok1234567890abc', title: 'بيجامة قطيفة', details: 'زي الصورة', size: 'L', budget: 250, photo: 'data:image/jpeg;base64,AAAA', name: 'حنان السرية', phone: '01275293935', address: 'عنوان العميل الخاص', status: 'new' });

test('not configured -> refuses (no template name yet)', async () => {
  config.wa.sourcingTemplate = '';
  const r = await call('POST', `/sourcing/${reqId}/ask-stores`, { storeIds: [s1] });
  assert.equal(r.status, 409); assert.equal(sent.length, 0);
});

test('sends to the chosen shops with the image header, never the budget or customer data; remembers who was asked', async () => {
  config.wa.sourcingTemplate = 'sourcing_ask'; config.wa.lang = 'ar';
  const list = await call('GET', '/sourcing');
  assert.equal(list.json.askReady, true);
  const r = await call('POST', `/sourcing/${reqId}/ask-stores`, { storeIds: [s1, s2, bad] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.results.map((x) => x.ok), [true, true, false]); // the failing shop is reported, the others still go out
  assert.equal(sent.length, 3);
  const m = sent[0].body;
  assert.equal(m.template.name, 'sourcing_ask'); assert.equal(m.to, '201011112222');
  const header = m.template.components.find((c) => c.type === 'header');
  assert.match(header.parameters[0].image.link, /\/api\/sourcing\/tok1234567890abc\/photo$/);
  const text = JSON.stringify(m);
  assert.ok(text.includes('بيجامة قطيفة') && text.includes('محل1'));
  assert.ok(!text.includes('250') && !text.includes('حنان') && !text.includes('01275293935') && !text.includes('عنوان العميل'), 'no budget / customer data in the message');
  const row = q.get('SELECT asked_json FROM sourcing_requests WHERE id=?', [reqId]);
  assert.deepEqual(JSON.parse(row.asked_json).map((a) => a.id).sort(), [s1, s2].sort());
  const again = await call('GET', '/sourcing');
  assert.equal(again.json.items[0].asked.length, 2);
});
