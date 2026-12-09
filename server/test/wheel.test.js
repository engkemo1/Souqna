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

const ph2 = (n) => `0111111${String(n).padStart(4, '0')}`;

test('wheel admin: on/off, editable prizes with guards, odds and cost, support tools', async () => {
  const { q } = await import('../src/db/index.js');
  const W = await import('../src/lib/wheel.js');
  const { spinWheel, wheelConfig, wheelOn, setWheelOn, listPrizes, addPrize, savePrize, deletePrize, oddsAndCost, pickPrize, recentSpins, voidSpin, resetSpin, blockPhone, unblockPhone, wheelStats, MAX_ACTIVE_PRIZES } = W;

  // admin's switch beats the environment variable
  q.run('DELETE FROM wheel_settings');
  process.env.WHEEL = '1';
  assert.equal(wheelOn(), true, 'before admin decides, WHEEL=1 decides');
  setWheelOn(false);
  assert.equal(wheelOn(), false);
  assert.throws(() => spinWheel(ph2(1), { ip: 'a1' }), (e) => e.code === 'wheel_off');
  setWheelOn(true);
  assert.equal(wheelOn(), true);
  assert.equal(wheelConfig().enabled, true);

  // the seeded prizes + the permanent «no prize» slice
  const seeded = listPrizes();
  assert.equal(seeded.length, 5);
  const none = seeded.find((p) => p.type === 'none');
  assert.ok(none);

  // odds and worst-case cost: 100×20 + 40×40 + 8×60 = 4080 EGP and 40 free-shipping coupons
  const odds = oddsAndCost();
  assert.equal(odds.discountMax, 4080); assert.equal(odds.shippingCoupons, 40); assert.equal(odds.unbounded, false);
  assert.ok(Math.abs(Object.values(odds.chances).reduce((a, b) => a + b, 0) - 100) < 0.6);

  // validation
  assert.deepEqual(addPrize({ type: 'percentage', value: 0, daily: 10, weight: 5 }).errors, { value: 'percent_range' });
  assert.ok(addPrize({ type: 'percentage', value: 7, weight: 5 }).errors.daily, 'a real prize must have a daily cap');
  assert.ok(addPrize({ type: 'nope', value: 7, daily: 5, weight: 5 }).errors.type);
  assert.ok(addPrize({ type: 'fixed', value: 99999, daily: 5, weight: 5 }).errors.value);
  assert.ok(addPrize({ type: 'free_shipping', daily: 5, weight: 5000 }).errors.weight);

  // a new fixed-amount prize: stored, shown on the wheel, drawn, and minted as a fixed coupon
  const added = addPrize({ type: 'fixed', value: 30, min_subtotal: 400, days: 5, daily: 3, weight: 10 });
  assert.ok(added.id);
  assert.ok(wheelConfig().prizes.some((p) => p.label.includes('٣٠') && p.conditions.includes('٥')));
  const fixedKey = q.val('SELECT key FROM wheel_prizes WHERE id=?', [added.id]);
  const all = listPrizes({ activeOnly: true });
  const onlyFixed = all.map((p) => ({ ...p, weight: p.key === fixedKey ? 1 : 0 }));
  assert.equal(pickPrize({}, () => 0, onlyFixed).key, fixedKey);
  // a live draw where only the fixed prize has weight mints a real fixed-amount coupon with the printed conditions
  q.run('UPDATE wheel_prizes SET weight=0 WHERE id<>?', [added.id]);
  const fx = spinWheel(ph2(3), { ip: 'a3' });
  assert.equal(fx.prize.key, fixedKey);
  const fc = q.get('SELECT * FROM platform_coupons WHERE code=?', [fx.prize.code]);
  assert.equal(fc.type, 'fixed'); assert.equal(fc.value, 30); assert.equal(fc.min_subtotal, 400); assert.equal(fc.max_discount, null); assert.equal(fc.usage_limit, 1);

  // editing + toggling
  assert.ok(savePrize(added.id, { type: 'fixed', value: 35, min_subtotal: 400, days: 5, daily: 3, weight: 10, active: true }).ok);
  assert.equal(q.val('SELECT value FROM wheel_prizes WHERE id=?', [added.id]), 35);
  assert.ok(savePrize(added.id, { type: 'fixed', value: 35, daily: 3, weight: 10, active: false }).ok);
  assert.ok(!wheelConfig().prizes.some((p) => p.key === fixedKey), 'an inactive prize leaves the wheel');
  assert.equal(savePrize(99999, {}).notFound, true);

  // guards: the «no prize» slice is permanent, and the wheel keeps at least one real prize
  assert.equal(deletePrize(none.id).errors.type, 'none_permanent');
  assert.ok(savePrize(none.id, { type: 'percentage', weight: 40, active: false }).ok, 'its weight can change but it stays on and stays «none»');
  assert.equal(q.get('SELECT type, active, weight FROM wheel_prizes WHERE id=?', [none.id]).type, 'none');
  assert.equal(q.val('SELECT active FROM wheel_prizes WHERE id=?', [none.id]), 1);
  const reals = listPrizes().filter((p) => p.type !== 'none' && p.active);
  for (const p of reals.slice(0, -1)) assert.ok(deletePrize(p.id).ok);
  const lastReal = reals[reals.length - 1];
  assert.equal(deletePrize(lastReal.id).errors.active, 'last_prize');
  assert.equal(savePrize(lastReal.id, { type: lastReal.type, value: lastReal.value, daily: lastReal.daily, weight: lastReal.weight, active: false }).errors.active, 'last_prize');

  // the 12-slice limit
  for (let i = 0; q.val('SELECT COUNT(*) FROM wheel_prizes WHERE active=1') < MAX_ACTIVE_PRIZES; i++) assert.ok(addPrize({ type: 'free_shipping', daily: 2, weight: 1 }).id);
  assert.equal(addPrize({ type: 'free_shipping', daily: 2, weight: 1 }).errors.active, 'too_many');

  // when nothing can be drawn (everything capped or weight 0) the answer is «no prize», never a crash
  const capped = Object.fromEntries(listPrizes({ activeOnly: true }).map((p) => [p.key, 1e6]));
  assert.equal(pickPrize(capped, () => 0.5).type, 'none');

  // support tools: history, void an unused coupon, a used one is protected, reset lets the number spin again, block
  const fresh = ph2(50);
  q.run('UPDATE wheel_prizes SET weight=0 WHERE type<>? ', ['none']);
  q.run("UPDATE wheel_prizes SET weight=1, active=1, daily=50 WHERE id=?", [lastReal.id]);
  const win = spinWheel(fresh, { ip: 'a4', rand: () => 0 });
  assert.ok(win.prize.code, 'forced real prize');
  const spin = recentSpins({ phone: fresh })[0];
  assert.equal(spin.phone, fresh); assert.equal(spin.code, win.prize.code); assert.equal(spin.coupon_active, true);
  assert.ok(voidSpin(spin.id).ok);
  assert.equal(q.val('SELECT active FROM platform_coupons WHERE code=?', [win.prize.code]), 0, 'a voided coupon stops working');
  assert.equal(recentSpins({ phone: fresh })[0].voided, true);

  const win2 = spinWheel(ph2(51), { ip: 'a5', rand: () => 0 });
  const spin2 = recentSpins({ phone: ph2(51) })[0];
  q.run('UPDATE platform_coupons SET usage_count=1 WHERE code=?', [win2.prize.code]);
  assert.equal(voidSpin(spin2.id).errors.code, 'already_used');
  assert.equal(resetSpin(spin2.id).errors.code, 'already_used', 'a coupon already on an order can’t be reset away');

  const win3 = spinWheel(ph2(52), { ip: 'a6', rand: () => 0 });
  assert.ok(resetSpin(recentSpins({ phone: ph2(52) })[0].id).ok);
  assert.equal(spinWheel(ph2(52), { ip: 'a6', rand: () => 0 }).already, false, 'after a reset the same number can spin once more');
  assert.notEqual(win3.prize.code, undefined);

  assert.ok(blockPhone(ph2(60), 'abuse').ok);
  assert.throws(() => spinWheel(ph2(60), { ip: 'a7' }), (e) => e.status === 403 && e.code === 'wheel_blocked');
  assert.equal(blockPhone('12', '').errors.phone, 'phone_invalid');
  assert.ok(wheelStats().blocked.some((b) => b.phone === ph2(60)));
  unblockPhone(ph2(60));
  assert.equal(spinWheel(ph2(60), { ip: 'a7', rand: () => 0 }).already, false);

  const st = wheelStats();
  assert.ok(st.total >= 5 && st.today >= 5 && st.coupons >= 3);
  assert.equal(typeof st.cost, 'number');
});


test('sign-in requirement: on by default, admin can turn it off, and the public config says so', async () => {
  const w = await import('../src/lib/wheel.js');
  assert.equal(w.wheelNeedsLogin(), true);
  assert.equal(w.wheelConfig().needsLogin, true);
  assert.equal(w.setWheelNeedsLogin(false), false);
  assert.equal(w.wheelConfig().needsLogin, false);
  assert.equal(w.setWheelNeedsLogin(true), true);
});
