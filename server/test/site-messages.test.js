import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-sitemsg-${randomUUID()}.db`);
process.env.JWT_SECRET = `sitemsg-${randomUUID()}-0123456789`;
process.env.ADMIN_KEY = 'sitemsg-admin-key-0123456789';

const { q, insert } = await import('../src/db/index.js');
const { hashVid } = await import('../src/lib/journeys.js');
const { sendOffer } = await import('../src/lib/journey-offers.js');
const { setOptOut } = await import('../src/lib/optout.js');
const M = await import('../src/lib/site-messages.js');

let n = 0;
const ago = (min) => new Date(Date.now() - min * 60e3).toISOString();
function visit(raw, { min = 60, cart = 0, orders = 0, phone = null, views = 1, buyer = null } = {}) {
  const id = `sidsid${String(++n).padStart(6, '0')}`;
  const at = ago(min);
  q.run(`INSERT INTO visit_sessions (id, vid, started_at, last_seen, day, pages, product_views, carts, cart_value, orders, contact_phone, buyer_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, [id, hashVid(raw), at, at, at.slice(0, 10), 3, views, cart ? 1 : 0, cart, orders, phone, buyer]);
  if (cart) q.run("INSERT INTO visit_events (sid, ts, type, path, label, n) VALUES (?,?,'cart','/x','فستان ستان',?)", [id, at, cart]);
  return id;
}
const V = (s) => `visitor-${s}-0001`;

test('someone back to a left cart sees one plain card, once, and never after buying', () => {
  visit(V('auto'), { cart: 750 });
  const m = M.messageFor(V('auto'));
  assert.equal(m.kind, 'cart'); assert.match(m.body, /فستان ستان/); assert.equal(m.code, null);
  assert.equal(M.messageFor(V('auto')).id, m.id); // the same card until answered
  assert.equal(M.answerMessage(V('other'), m.id, 'close'), false); // not theirs
  assert.equal(M.answerMessage(V('auto'), m.id, 'close'), true);
  assert.equal(M.messageFor(V('auto')), null); // not again for three days
  visit(V('fresh'), { cart: 300, min: 5 });
  assert.equal(M.messageFor(V('fresh')), null); // still in the same visit
  visit(V('buyer'), { cart: 300, min: 300 }); visit(V('buyer'), { orders: 1, min: 100 });
  assert.equal(M.messageFor(V('buyer')), null);
  M.setSilentOn(false); visit(V('off'), { cart: 300 });
  assert.equal(M.messageFor(V('off')), null); M.setSilentOn(true);
  assert.equal(M.messageFor(V('nobody')), null);
  assert.throws(() => M.messageFor('x'));
});

test('an offer from the admin waits on the site for a visitor without notifications', () => {
  const sid = visit(V('offer'), { cart: 900 });
  const r = sendOffer(sid, { kind: 'percentage', value: 10, days: 3, message: 'خصم {discount} كود {code}' });
  assert.equal(r.pushed, false); assert.equal(r.on_site, true);
  const m = M.messageFor(V('offer'));
  assert.equal(m.code, r.code); assert.match(m.url, new RegExp(`coupon=${r.code}`));
  M.answerMessage(V('offer'), m.id, 'click');
  assert.equal(M.messageFor(V('offer')), null);
  const out = visit(V('stop'), { cart: 900, phone: '01099988877' }); setOptOut({ phone: '01099988877' });
  assert.equal(sendOffer(out, { kind: 'none', message: 'تذكير' }).on_site, false);
  assert.equal(M.messageFor(V('stop')), null);
});

test('the no-notifications group: who is in it, the best channel, the consent number, and a message to all of them', () => {
  const pushed = visit(V('push'), { cart: 500 });
  q.run("INSERT INTO visitor_push (vid, endpoint, p256dh, auth, created_at) VALUES (?,?,?,?,?)", [hashVid(V('push')), 'https://fcm.googleapis.com/x', 'a', 'b', ago(1)]);
  visit(V('group'), { cart: 640 }); visit(V('looker'), { views: 4 });
  assert.throws(() => M.saveWaOptin(V('group'), { phone: '0123' }));
  M.saveWaOptin(V('group'), { phone: '+20 101 111 2222', name: 'منى' });
  const s = M.silentVisitors({ range: '7d', segment: 'cart' });
  assert.ok(!s.items.some((x) => x.id === pushed));
  const g = s.items.find((x) => x.vid === hashVid(V('group')));
  assert.equal(g.channel, 'whatsapp'); assert.equal(g.phone, '01011112222'); assert.equal(g.wa_asked, true); assert.equal(g.name, 'منى');
  assert.ok(s.segments.viewed >= s.segments.cart && s.people.push === 1);
  const dry = M.messageSilent({ segment: 'cart', title: 'x', body: '', dry_run: true });
  const sent = M.messageSilent({ segment: 'cart', kind: 'fixed', value: 30, days: 2, title: '{discount} على سلتك', body: '{items} بكود {code}' });
  assert.equal(sent.count, dry.count); assert.ok(!s.items.some((x) => x.opted_out) || sent.count < s.total);
  const m = M.messageFor(V('group'));
  assert.equal(m.title, 'خصم 30 ج.م على سلتك'); assert.match(m.body, new RegExp(sent.code)); assert.equal(m.kind, 'group');
  const c = q.get('SELECT * FROM platform_coupons WHERE code=?', [sent.code]);
  assert.equal(c.usage_limit, sent.count); assert.equal(c.per_phone_limit, 1);
  assert.equal(M.silentVisitors({ segment: 'cart' }).items.find((x) => x.vid === g.vid).message.state, 'seen');
  assert.ok(insert);
});

test('an empty cart hides the cart reminder and does not count as seen', () => {
  visit(V('empty'), { cart: 200 });
  assert.equal(M.messageFor(V('empty'), { hasCart: false }), null);
  assert.equal(q.val('SELECT COUNT(*) FROM visitor_messages WHERE vid=?', [hashVid(V('empty'))]), 0);
  assert.equal(M.messageFor(V('empty'), { hasCart: true }).kind, 'cart');
});
