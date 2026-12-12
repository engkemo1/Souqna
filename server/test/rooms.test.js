import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// own throw-away database: the test switches rooms on and must never touch the dev data/souqna.db
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-rooms-${randomUUID()}.db`);
process.env.JWT_SECRET = `rooms-${randomUUID()}`;

const ph = (n) => `0112000${String(n).padStart(4, '0')}`;

test('rooms: off by default, nothing can be opened', async () => {
  const g = await import('../src/lib/growth.js');
  assert.equal(g.getConfig().rooms.on, false);
  assert.throws(() => g.createRoom(ph(1), 'Ali', { governorate: 'Qalyubia', city: 'بنها' }), (e) => e.code === 'rooms_off');
  assert.deepEqual(g.saveSection('rooms', { off3: 5, off2: 20 }).errors, { off3: 'not_less_than_previous' });
});

test('rooms: join, tiers, close pays one coupon each, a lone host pays nothing', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  assert.ok(g.saveSection('rooms', { on: true, max: 4, off2: 15, off3: 25, off4: 30, hostBonus: 10, min: 300, days: 2, hours: 2, cooldownDays: 7 }).ok);

  const room = g.createRoom(ph(1), 'Ali Hassan', { governorate: 'Qalyubia', city: 'بنها' });
  assert.equal(room.count, 1); assert.equal(room.off, 0); assert.deepEqual(room.next, { n: 2, off: 15 });
  assert.throws(() => g.createRoom(ph(1), 'Ali', { governorate: 'Qalyubia', city: 'بنها' }), (e) => e.code === 'already_in_room');

  const b = g.joinRoom(room.code.toLowerCase(), ph(2), 'Sara');
  assert.equal(b.count, 2); assert.equal(b.off, 15); assert.equal(b.members[0].name, 'Ali');
  assert.equal(g.joinRoom(room.code, ph(2), 'Sara').count, 2, 'joining twice changes nothing');
  assert.throws(() => g.closeRoomNow(room.code, ph(2)), (e) => e.status === 403, 'only the host closes');

  g.joinRoom(room.code, ph(3), 'Omar'); // 3 → 25
  const done = g.closeRoomNow(room.code, ph(1));
  assert.equal(done.status, 'done'); assert.equal(done.mine.value, 35, 'host: tier 25 + bonus 10');
  const other = g.roomView(room.code, ph(2));
  assert.equal(other.mine.value, 25);
  const cp = q.get('SELECT * FROM platform_coupons WHERE code=?', [other.mine.code]);
  assert.equal(cp.type, 'fixed'); assert.equal(cp.value, 25); assert.equal(cp.min_subtotal, 300); assert.equal(cp.usage_limit, 1);
  assert.equal(q.val("SELECT COUNT(*) FROM platform_coupons WHERE code LIKE 'ROOM%'"), 3);
  assert.throws(() => g.joinRoom(room.code, ph(4), 'Late'), (e) => e.code === 'room_closed');
  assert.throws(() => g.createRoom(ph(1), 'Ali', { governorate: 'Qalyubia', city: 'بنها' }), (e) => e.code === 'room_cooldown');
  assert.equal(g.growthStats().stats.room.minted, 3);

  // a host who waits alone: the room expires and nothing is minted
  const lone = g.createRoom(ph(9), 'Mona', { governorate: 'Qalyubia', city: 'بنها' });
  assert.throws(() => g.closeRoomNow(lone.code, ph(9)), (e) => e.code === 'need_more');
  q.run("UPDATE growth_rooms SET closes_at='2000-01-01T00:00:00.000Z' WHERE code=?", [lone.code]);
  assert.equal(g.sweepRooms(), 1);
  assert.equal(g.roomView(lone.code, ph(9)).status, 'expired');
  assert.equal(q.val("SELECT COUNT(*) FROM platform_coupons WHERE code LIKE 'ROOM%'"), 3, 'no new coupons');
});

test('rooms: a full room pays out at once; one open room per person', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  const room = g.createRoom(ph(20), 'A', { governorate: 'Qalyubia', city: 'بنها' });
  g.joinRoom(room.code, ph(21), 'B'); g.joinRoom(room.code, ph(22), 'C');
  assert.throws(() => g.createRoom(ph(21), 'B', { governorate: 'Qalyubia', city: 'بنها' }), (e) => e.code === 'already_in_room');
  const full = g.joinRoom(room.code, ph(23), 'D'); // max 4 → closes
  assert.equal(full.status, 'done'); assert.equal(full.mine.value, 30);
  assert.equal(g.exposure().roomMax, 4 * 30 + 10);
  assert.equal(q.val("SELECT COUNT(*) FROM platform_coupons WHERE code LIKE 'ROOM%'"), 7);
});
