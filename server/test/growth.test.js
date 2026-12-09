import test from 'node:test';
import assert from 'node:assert/strict';

const cl = (g, code, phone, o = {}) => g.claimReferral(code, phone, { ...o, vt: g.recordVisit(code, o).vt }); // a friend who really opened the link
const ph = (n) => `0111000${String(n).padStart(4, '0')}`;

test('growth: everything off by default, numbers validated', async () => {
  const g = await import('../src/lib/growth.js');
  const c = g.getConfig();
  assert.ok(Object.values(c).every((s) => s.on === false));
  assert.throws(() => g.joinReferral(ph(1)), (e) => e.code === 'referral_off');
  assert.equal(g.activeHourDeal(), null);
  assert.throws(() => g.startHourDeal(), (e) => e.status === 422);
  assert.deepEqual(g.saveSection('referral', { inviterValue: 5000 }).errors, { inviterValue: 'between_0_500' });
  assert.deepEqual(g.saveSection('hourDeal', { type: 'percentage', value: 95 }).errors, { value: 'between_1_90' });
  assert.ok(g.saveSection('nope', {}).notFound);
  assert.equal(g.getConfig().referral.on, false, 'a failed save changes nothing');
});

test('growth: referral — invitee coupon, reward only after delivery, caps and abuse guards', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  assert.ok(g.saveSection('referral', { on: true, inviteeValue: 40, inviterValue: 60, inviteeMin: 300, inviterMin: 400, maxPerInviter: 2 }).ok);
  const a = g.joinReferral('+2' + ph(1).slice(0), { ip: 'x' }); // +20111…: cleaned
  assert.match(a.code, /^T/);
  assert.equal(g.joinReferral(ph(1), { ip: 'x' }).code, a.code, 'stable per number');
  assert.throws(() => cl(g, 'TZZZZZ', ph(2), { ip: 'y' }), (e) => e.code === 'referral_code_invalid');
  assert.throws(() => cl(g, a.code, ph(1), { ip: 'y' }), (e) => e.code === 'referral_self');
  q.run("INSERT INTO orders (phone,status) VALUES (?, 'delivered')", [ph(3)]);
  assert.throws(() => cl(g, a.code, ph(3), { ip: 'y' }), (e) => e.code === 'referral_not_new');

  const f = cl(g, a.code.toLowerCase(), ph(2), { ip: 'y' });
  const cp = q.get('SELECT * FROM platform_coupons WHERE code=?', [f.code]);
  assert.equal(cp.type, 'fixed'); assert.equal(cp.value, 40); assert.equal(cp.min_subtotal, 300); assert.equal(cp.usage_limit, 1);
  assert.equal(cl(g, a.code, ph(2), { ip: 'y' }).already, true, 'same friend twice: same coupon, no second one');
  assert.equal(q.val('SELECT COUNT(*) FROM platform_coupons'), 1);

  // order placed but not delivered → no reward yet
  q.run("INSERT INTO orders (phone,status,coupon_code,platform_discount) VALUES (?, 'pending', ?, 40)", [ph(2), f.code]);
  assert.equal(g.referralStatus(a.token).rewarded, 0);
  q.run("UPDATE orders SET status='delivered' WHERE coupon_code=?", [f.code]);
  const st = g.referralStatus(a.token);
  assert.equal(st.rewarded, 1);
  assert.equal(st.rewards.length, 1);
  const rw = q.get('SELECT * FROM platform_coupons WHERE code=?', [st.rewards[0]]);
  assert.equal(rw.value, 60); assert.equal(rw.min_subtotal, 400);
  g.processRewards();
  assert.equal(q.val("SELECT COUNT(*) FROM platform_coupons WHERE code LIKE 'THANKS%'"), 1, 'rewarded once');
  assert.throws(() => g.referralStatus('nope'), (e) => e.status === 404);

  const s = g.growthStats();
  assert.equal(s.stats.referral_invitee.used, 1);
  assert.equal(s.stats.referral_invitee.cost, 40);
  assert.equal(g.exposure().referralPerSuccess, 100);

  // voiding a pending invite kills its coupon; a rewarded one can't be voided
  const f2 = cl(g, a.code, ph(4), { ip: 'z' });
  const inv = g.listInvites().find((i) => i.invitee_code === f2.code);
  assert.ok(g.voidInvite(inv.id).ok);
  assert.equal(q.get('SELECT active FROM platform_coupons WHERE code=?', [f2.code]).active, 0);
  assert.ok(g.voidInvite(g.listInvites().find((i) => i.status === 'rewarded').id).errors);
});

test('growth: cashback only for new delivered orders, capped, once', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  q.run("INSERT INTO orders (phone,status,subtotal,created_at) VALUES (?, 'delivered', 1000, datetime('now','-1 day'))", [ph(10)]); // before it was on → never earns
  assert.ok(g.saveSection('cashback', { on: true, pct: 5, cap: 30, min: 300 }).ok);
  q.run("UPDATE app_settings SET value=value"); // no-op
  const since = g.getConfig().cashback.since;
  assert.ok(since);
  const mk = (sub, status = 'delivered', pd = 0) => q.run("INSERT INTO orders (phone,status,subtotal,platform_discount,created_at) VALUES (?,?,?,?,datetime('now','+1 minute'))", [ph(11), status, sub, pd]).lastInsertRowid;
  mk(1000); mk(200); mk(1000, 'pending'); mk(1000, 'delivered', 50);
  g.processRewards(); g.processRewards();
  const cps = q.all("SELECT * FROM platform_coupons WHERE code LIKE 'TWCASH%'");
  assert.equal(cps.length, 1);
  assert.equal(cps[0].value, 30, '5% of 1000 = 50, capped at 30');
  assert.equal(g.growthStats().stats.cashback.minted, 1);
});

test('growth: hour deal is time-boxed and capped; win-back sends once per window', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  assert.ok(g.saveSection('hourDeal', { on: true, type: 'percentage', value: 10, max_discount: 40, min_subtotal: 300, minutes: 60, maxUses: 2 }).ok);
  const d = g.startHourDeal();
  assert.ok(d.code.startsWith('HOUR')); assert.equal(d.left, 2);
  const cp = q.get('SELECT * FROM platform_coupons WHERE code=?', [d.code]);
  assert.equal(cp.usage_limit, 2); assert.equal(cp.max_discount, 40);
  assert.equal(g.exposure().hourDealMax, 80);
  const d2 = g.startHourDeal();
  assert.equal(q.get('SELECT active FROM platform_coupons WHERE code=?', [d.code]).active, 0, 'a new deal replaces the old one');
  q.run('UPDATE growth_deals SET ends_ms=? WHERE active=1', [Date.now() - 1]);
  assert.equal(g.activeHourDeal(), null, 'expired deals disappear');
  assert.equal(q.get('SELECT active FROM platform_coupons WHERE code=?', [d2.code]).active, 0, '…and the coupon stops working');

  q.run("INSERT INTO buyers (phone) VALUES (?)", [ph(20)]);
  q.run("INSERT INTO orders (phone,status,subtotal,created_at) VALUES (?, 'delivered', 500, datetime('now','-100 days'))", [ph(20)]);
  q.run("INSERT INTO buyers (phone) VALUES (?)", [ph(21)]);
  q.run("INSERT INTO orders (phone,status,subtotal,created_at) VALUES (?, 'delivered', 500, datetime('now','-10 days'))", [ph(21)]);
  assert.equal(g.sweepDormant(), 0, 'off by default');
  assert.ok(g.saveSection('dormant', { on: true, days: 90, value: 50, perDay: 5 }).ok);
  assert.equal(g.sweepDormant(), 1, 'only the shopper silent for 90+ days');
  assert.equal(g.sweepDormant(), 0, 'never twice in the same window');
  assert.equal(q.val("SELECT COUNT(*) FROM platform_coupons WHERE code LIKE 'MISSU%'"), 1);
});

test('growth: referral for the inviter only (friend gets no coupon, matched by phone)', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  assert.equal(g.DEFAULTS.referral.inviteeValue, 50, 'default: the friend gets a gift');
  assert.ok(g.saveSection('referral', { inviteeValue: 0, inviterValue: 30, inviteeMin: 300, inviterMin: 300, maxPerInviter: 5, on: true }).ok);
  const a = g.joinReferral(ph(40), { ip: 'p' });
  const before = q.val("SELECT COUNT(*) FROM platform_coupons");
  const f = cl(g, a.code, ph(41), { ip: 'p' });
  assert.equal(f.code, ''); assert.equal(q.val("SELECT COUNT(*) FROM platform_coupons"), before, 'no coupon for the friend');
  assert.equal(cl(g, a.code, ph(41), { ip: 'p' }).already, true);
  q.run("INSERT INTO orders (phone,status,subtotal,created_at) VALUES (?, 'delivered', 100, datetime('now','+1 minute'))", [ph(41)]);
  assert.equal(g.referralStatus(a.token).rewarded, 0, 'order under the minimum does not count');
  q.run("INSERT INTO orders (phone,status,subtotal,created_at) VALUES (?, 'pending', 500, datetime('now','+1 minute'))", [ph(41)]);
  assert.equal(g.referralStatus(a.token).rewarded, 0, 'not delivered yet');
  q.run("UPDATE orders SET status='delivered' WHERE phone=? AND subtotal=500", [ph(41)]);
  const st = g.referralStatus(a.token);
  assert.equal(st.rewarded, 1);
  assert.equal(q.get('SELECT value FROM platform_coupons WHERE code=?', [st.rewards[0]]).value, 30);
  assert.equal(g.exposure().referralPerSuccess, 30);
});

test('growth: bonus every Nth successful invite, and a bonus-only setup (per-invite reward 0)', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  assert.ok(g.saveSection('referral', { on: true, inviteeValue: 0, inviterValue: 0, inviteeMin: 100, maxPerInviter: 10, milestoneCount: 3, milestoneValue: 100 }).ok);
  const a = g.joinReferral(ph(60), { ip: 'm' });
  for (let i = 0; i < 3; i++) {
    cl(g, a.code, ph(61 + i), { ip: 'm' + i });
    q.run("INSERT INTO orders (phone,status,subtotal,created_at) VALUES (?, 'delivered', 400, datetime('now','+1 minute'))", [ph(61 + i)]);
    const st = g.referralStatus(a.token);
    assert.equal(st.rewarded, i + 1);
    assert.equal(st.rewards.length, i < 2 ? 0 : 1, 'nothing per invite, the bonus only on the 3rd');
  }
  const bonus = q.get("SELECT * FROM platform_coupons WHERE code LIKE 'BONUS%'");
  assert.equal(bonus.value, 100);
  g.processRewards();
  assert.equal(q.val("SELECT COUNT(*) FROM platform_coupons WHERE code LIKE 'BONUS%'"), 1, 'once');
  assert.equal(g.exposure().referralMilestoneEvery, 100);
});

test('growth: a claim needs a real visit of the invite link', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  assert.ok(g.saveSection('referral', { on: true, inviteeValue: 0, inviterValue: 30, inviteeMin: 100, maxPerInviter: 10, milestoneCount: 0, milestoneValue: 0 }).ok);
  const a = g.joinReferral(ph(80), { ip: 'v' });
  assert.throws(() => g.claimReferral(a.code, ph(81), { ip: 'v' }), (e) => e.code === 'visit_required', 'typing a number without opening the link is refused');
  assert.throws(() => g.claimReferral(a.code, ph(81), { ip: 'v', vt: 'made-up' }), (e) => e.code === 'visit_required');
  assert.throws(() => g.recordVisit('TNOPE1', { ip: 'v' }), (e) => e.code === 'referral_code_invalid');
  const v = g.recordVisit(a.code, { ip: 'v' });
  assert.equal(g.recordVisit(a.code, { ip: 'v', vt: v.vt }).vt, v.vt, 'the same device keeps its visit');
  assert.equal(g.referralStatus(a.token).opened, 1);
  g.claimReferral(a.code, ph(81), { ip: 'v', vt: v.vt });
  assert.throws(() => g.claimReferral(a.code, ph(82), { ip: 'v', vt: v.vt }), (e) => e.code === 'visit_required', 'a visit can register only one friend');
  assert.equal(g.growthStats().referral.opened >= 1, true);
});

test('growth: my credits lists only the shopper’s own unused, valid coupons', async () => {
  const { q } = await import('../src/db/index.js');
  const g = await import('../src/lib/growth.js');
  assert.ok(g.saveSection('cashback', { on: true, pct: 5, cap: 50, min: 100 }).ok);
  q.run("INSERT INTO orders (phone,status,subtotal,created_at) VALUES (?, 'delivered', 800, datetime('now','+1 minute'))", [ph(90)]);
  g.processRewards();
  const mine = g.myCredits(ph(90));
  assert.equal(mine.length, 1); assert.equal(mine[0].kind, 'cashback'); assert.equal(mine[0].value, 40);
  assert.equal(g.myCredits(ph(91)).length, 0, 'nobody else sees it');
  q.run('UPDATE platform_coupons SET usage_count=1 WHERE code=?', [mine[0].code]);
  assert.equal(g.myCredits(ph(90)).length, 0, 'a used coupon disappears');
});
