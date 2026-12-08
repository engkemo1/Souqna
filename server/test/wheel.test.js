import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-wheel-${randomUUID()}.db`);
process.env.JWT_SECRET = `wheel-${randomUUID()}-0123456789`;
process.env.ADMIN_KEY = 'wheel-admin-key-0123456789';

const phone = (n) => `0100000${String(n).padStart(4, '0')}`;

test('wheel: off by default, then validates, spins once per phone, caps and coupon rules', async () => {
  const { q } = await import('../src/db/index.js');
  const { spinWheel, wheelConfig, pickPrize, PRIZES } = await import('../src/lib/wheel.js');

  delete process.env.WHEEL;
  assert.equal(wheelConfig().enabled, false);
  assert.throws(() => spinWheel(phone(1), { ip: 'a' }), (e) => e.status === 404 && e.code === 'wheel_off');

  process.env.WHEEL = '1';
  assert.equal(wheelConfig().enabled, true);
  assert.ok(wheelConfig().prizes.every((p) => p.label && p.conditions), 'every prize shows its conditions before the spin');
  assert.throws(() => spinWheel('123', { ip: 'a' }), (e) => e.status === 422 && e.code === 'phone_invalid');

  // forced draw of the 5% prize: a real single-use platform coupon with the printed conditions
  const first = spinWheel(phone(2), { ip: 'b', rand: () => (32 + 1) / 76 }); // lands in the 2nd slice (p5)
  assert.equal(first.already, false);
  assert.equal(first.prize.key, 'p5');
  const c = q.get('SELECT * FROM platform_coupons WHERE code=?', [first.prize.code]);
  assert.equal(c.type, 'percentage'); assert.equal(c.value, 5); assert.equal(c.max_discount, 40); assert.equal(c.min_subtotal, 500);
  assert.equal(c.usage_limit, 1); assert.equal(c.per_phone_limit, 1); assert.equal(c.active, 1); assert.ok(c.ends_at);

  // the same number cannot spin again, and the code is not shown a second time
  const again = spinWheel(phone(2), { ip: 'b' });
  assert.equal(again.already, true); assert.equal(again.prize.code, undefined);
  assert.equal(q.val('SELECT COUNT(*) FROM wheel_spins WHERE phone=?', [phone(2)]), 1);

  // free shipping prize and the no-prize slice
  const ship = spinWheel(phone(3), { ip: 'c', rand: () => (32 + 18 + 4 + 1) / 100 });
  assert.equal(ship.prize.key, 'ship');
  assert.equal(q.get('SELECT type, value FROM platform_coupons WHERE code=?', [ship.prize.code]).type, 'free_shipping');
  const none = spinWheel(phone(4), { ip: 'd', rand: () => 0.999 });
  assert.equal(none.prize.key, 'none'); assert.equal(none.prize.code, null);
  assert.equal(q.val("SELECT COUNT(*) FROM platform_coupons WHERE title_ar LIKE 'جايزة العجلة%'"), 2, 'no coupon is created for «no prize»');

  // daily cap: once a prize is used up it leaves the draw (it can never be won again that day)
  const full = { p2: 100, p5: 40, p10: 8, ship: 40 };
  for (let i = 0; i < 200; i++) assert.equal(pickPrize(full, () => Math.random()).key, 'none');
  const noTen = { p10: 8 };
  for (let i = 0; i < 300; i++) assert.notEqual(pickPrize(noTen, () => Math.random()).key, 'p10');
  assert.ok(PRIZES.every((p) => p.type === 'none' || p.daily > 0), 'every real prize has a daily cap');

  // the rate limit stops one connection from trying many numbers
  let blocked = false;
  for (let i = 10; i < 30; i++) { try { spinWheel(phone(i), { ip: 'spammer', rand: () => 0.999 }); } catch (e) { if (e.code === 'rate_limited') { blocked = true; break; } else throw e; } }
  assert.ok(blocked, 'too many tries from one connection are refused');

  // the per-day cap is counted from the table (the shared limiter forgets after an hour and on restart)
  const { db } = await import('../src/db/index.js');
  for (let i = 0; i < 20; i++) db.prepare("INSERT INTO wheel_spins (phone, prize_key, label, day, ip) VALUES (?,?,?,?,?)").run(`0155${String(i).padStart(7, '0')}`, 'none', 'x', (await import('../src/lib/sameDay.js')).cairoNow().date, 'heavy');
  assert.throws(() => spinWheel(phone(900), { ip: 'heavy' }), (e) => e.status === 429 && e.code === 'rate_limited');
  assert.equal(q.val('SELECT COUNT(*) FROM wheel_spins WHERE phone=?', [phone(900)]), 0, 'a refused spin leaves nothing behind');

  // Arabic digits and a +20 prefix are accepted and stored as 01XXXXXXXXX
  const { cleanPhone } = await import('../src/lib/wheel.js');
  assert.equal(cleanPhone('٠١٠٠٠٠٠٠٠٠٠'), '01000000000');
  assert.equal(cleanPhone('+20 100 000 0000'), '01000000000');
  assert.equal(cleanPhone('0100-000-0000'), '01000000000');
});
