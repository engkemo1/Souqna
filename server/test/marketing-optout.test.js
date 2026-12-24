import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-optout-${randomUUID()}.db`);
process.env.JWT_SECRET = `optout-${randomUUID()}-0123456789`;
process.env.ADMIN_KEY = 'optout-admin-key-0123456789';

test('marketing opt-out: stop words, phone/account keys, offers skipped, order updates untouched', async () => {
  const { isStopText, isOptedOut, setOptOut } = await import('../src/lib/optout.js');
  const { notifyBuyer } = await import('../src/lib/buyers.js');
  const { q, insert } = await import('../src/db/index.js');
  await import('../src/lib/journeys.js'); // creates visit_sessions
  const { recoveryStats } = await import('../src/lib/journey-insights.js');

  for (const t of ['إيقاف', 'STOP', 'stop!', 'وقف', 'ايقاف ']) assert.equal(isStopText(t), true, t);
  for (const t of ['عايز اطلب', 'مين ده', '']) assert.equal(isStopText(t), false, t);

  const bid = insert('buyers', { name: 'Opt', phone: '01012345678', password_hash: 'x' });
  const count = (kind) => q.val('SELECT COUNT(*) FROM buyer_notifications WHERE buyer_id=? AND kind=?', [bid, kind]);
  assert.equal(isOptedOut({ phone: '01012345678', buyerId: bid }), false);
  notifyBuyer(bid, { kind: 'offer', title: 't', body: 'b' });
  assert.equal(count('offer'), 1);

  setOptOut({ phone: '+20 101 234 5678' }); // any spelling of the same number
  assert.equal(isOptedOut({ phone: '01012345678' }), true);
  assert.equal(isOptedOut({ buyerId: bid }), false); // phone key only: the account is checked by its own key
  setOptOut({ buyerId: bid });
  notifyBuyer(bid, { kind: 'offer', title: 't', body: 'b' });
  notifyBuyer(bid, { kind: 'cart', title: 't', body: 'b' });
  assert.equal(count('offer'), 1); // skipped
  assert.equal(count('cart'), 0);
  notifyBuyer(bid, { kind: 'order', title: 'طلبك اتأكد', body: 'b' });
  assert.equal(count('order'), 1); // order updates always go through

  setOptOut({ buyerId: bid }, false);
  setOptOut({ phone: '01012345678' }, false);
  assert.equal(isOptedOut({ phone: '01012345678', buyerId: bid }), false);

  const s = recoveryStats({ days: 30 });
  assert.equal(s.sent, 0); assert.equal(s.used, 0); assert.equal(s.rate, null);
});
