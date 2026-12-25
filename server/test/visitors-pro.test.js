import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-vpro-${randomUUID()}.db`);
process.env.JWT_SECRET = `vpro-${randomUUID()}-0123456789`;
process.env.ADMIN_KEY = 'vpro-admin-key-0123456789abcdef';

const { app } = await import('../src/index.js');
const { q } = await import('../src/db/index.js');
const J = await import('../src/lib/journeys.js');
const { scoreOf } = await import('../src/lib/journey-score.js');
const srv = app.listen(0); await new Promise((r) => srv.once('listening', r));
const base = `http://127.0.0.1:${srv.address().port}/api/admin`;
const call = async (method, p, body) => { const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', 'x-admin-key': process.env.ADMIN_KEY }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, text: await r.text() }; };
test.after(() => srv.close());

let n = 0;
function visit(vid, o = {}) {
  const id = `prosess${String(++n).padStart(5, '0')}`; const at = new Date(Date.now() - (o.min ?? 10) * 60e3).toISOString();
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(at));
  q.run('INSERT INTO visit_sessions (id, vid, started_at, last_seen, day, pages, product_views, searches, carts, checkouts, cart_value, orders, contact_phone, contact_name, source, device) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [id, vid, at, at, day, o.pages ?? 3, o.views ?? 1, o.searches ?? 0, o.cart ? 1 : 0, o.checkout ? 1 : 0, o.cart ?? 0, o.orders ?? 0, o.phone ?? null, o.name ?? null, o.source ?? 'facebook', o.device ?? 'mobile']);
  return id;
}
visit('aaaa1', { min: 3000, pages: 1 }); const hot = visit('aaaa1', { min: 5, views: 5, cart: 1500, checkout: 1, phone: '01011112222', name: '=منى', pages: 9 });
visit('bbbb2', { min: 90, cart: 400 }); visit('cccc3', { min: 50, source: 'google', device: 'desktop', searches: 1 }); visit('dddd4', { min: 60, orders: 1, cart: 300 });
const L = (o) => J.visitorsList({ range: '7d', ...o });

test('sorting and filters: interest in SQL equals the JS score, and each filter narrows the list', () => {
  for (const r of L({ limit: 50 }).sessions) assert.deepEqual({ score: r.score, heat: r.heat }, scoreOf(r));
  const top = L({ sort: 'score' }); assert.equal(top.sessions[0].id, hot);
  assert.equal(L({ sort: 'cart' }).sessions[0].id, hot);
  assert.equal(L({ heat: 'hot' }).total, 1);
  assert.equal(L({ source: 'google' }).total, 1); assert.equal(L({ device: 'desktop' }).total, 1);
  assert.equal(L({ contact: 'phone' }).total, 1); assert.equal(L({ contact: 'none' }).total, 4);
  assert.equal(L({ kind: 'back' }).total, 1); assert.equal(L({ minCart: 1000 }).total, 1);
  assert.equal(L({}).total, 5); assert.equal(L({ people: true }).total, 4);
  assert.equal(L({ people: true, term: '0101111' }).total, 1);
  assert.equal(L({ filter: 'checkout' }).total, 1); assert.equal(L({ push: 'yes' }).total, 0);
  assert.equal(L({ source: "x' OR 1=1", sort: 'DROP' }).total, 5);
});

test('follow-up: status, note, star and date stay with the person and drive the filters', async () => {
  const r = await call('PUT', `/visitors/${hot}/crm`, { status: 'waiting', note: 'هيرد بكرة', starred: true, follow_at: '2020-01-01' });
  assert.equal(r.status, 200, r.text);
  assert.equal(L({ crm: 'waiting' }).total, 2); // both visits of the same person
  assert.equal(L({ crm: 'due', people: true }).total, 1); assert.equal(L({ crm: 'starred', people: true }).total, 1); assert.equal(L({ crm: 'none' }).total, 3);
  const d = JSON.parse((await call('GET', `/visitors/${hot}`)).text);
  assert.equal(d.crm.note, 'هيرد بكرة'); assert.equal(d.person.visits, 2); assert.equal(d.session.heat, 'hot');
  const list = JSON.parse((await call('GET', '/visitors?range=7d&crm=due&people=1&sort=follow')).text);
  assert.equal(list.total, 1); assert.equal(list.stats.cards.due, 1); assert.equal(list.stats.series.points.length, 7); assert.ok('sessions' in list.stats.prev);
  assert.equal((await call('PUT', `/visitors/${hot}/crm`, { status: 'x' })).status, 422);
  await call('PUT', `/visitors/${hot}/crm`, { status: '', note: '', starred: false, follow_at: null });
  assert.equal(q.val('SELECT COUNT(*) FROM visitor_crm'), 0);
});

test('export is safe to open in Excel, and a message reaches only the picked people', async () => {
  const csv = await call('GET', '/visitors/export?range=7d&contact=phone');
  assert.equal(csv.status, 200); assert.match(csv.text, /"'=منى"/); assert.equal(csv.text.trim().split('\r\n').length, 2);
  const m = JSON.parse((await call('POST', '/visitors/silent/message', { sids: [hot], title: 'أهلاً', body: 'رسالة' })).text);
  assert.equal(m.count, 1); assert.equal(q.val('SELECT COUNT(*) FROM visitor_messages'), 1);
  assert.equal(JSON.parse((await call('GET', '/visitors?range=today')).text).stats.series.points.length, 24);
});
