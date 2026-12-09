/**
 * Growth tools — referral, Twist cashback, hour deal, 90-day win-back. All OFF until admin turns each one on (Admin → النمو).
 * Everything is paid out as single-use PLATFORM coupons (platform_coupons), so the discount reaches the order through the normal quote
 * and is charged to Twist (platform_discount) like the wheel and the other platform coupons. Nothing here touches prices or the cart.
 * Every coupon that is minted is logged in growth_rewards, which is how the admin sees minted / used / real cost per tool.
 */
import crypto from 'node:crypto';
import { q, tx, insert, update, db } from '../db/index.js';
import { AppError } from './errors.js';
import { checkRateLimit } from './rate-limit.js';
import { cleanPhone } from './wheel.js';

db.exec(`CREATE TABLE IF NOT EXISTS growth_referrals (
  id INTEGER PRIMARY KEY, phone TEXT NOT NULL UNIQUE, code TEXT NOT NULL UNIQUE, token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS growth_invites (
  id INTEGER PRIMARY KEY, inviter_phone TEXT NOT NULL, invitee_phone TEXT NOT NULL UNIQUE, invitee_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', reward_code TEXT, ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), rewarded_at TEXT
);
CREATE TABLE IF NOT EXISTS growth_visits (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL, vt TEXT NOT NULL UNIQUE, ip TEXT, claimed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_growth_visits_code ON growth_visits(code);
CREATE TABLE IF NOT EXISTS growth_rewards (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, phone TEXT, code TEXT, order_id INTEGER, value INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_growth_rewards_kind ON growth_rewards(kind, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_growth_rewards_order ON growth_rewards(kind, order_id) WHERE order_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS growth_deals (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL, ends_ms INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);`);

/* ───────── settings ───────── */
export const DEFAULTS = {
  referral: { on: false, inviteeValue: 50, inviteeMin: 300, inviterValue: 30, inviterMin: 300, days: 30, maxPerInviter: 10, milestoneCount: 0, milestoneValue: 0 },
  cashback: { on: false, pct: 2, cap: 30, min: 300, days: 30, since: null },
  hourDeal: { on: false, type: 'percentage', value: 10, max_discount: 50, min_subtotal: 300, minutes: 60, maxUses: 50 },
  dormant: { on: false, days: 90, value: 50, min: 300, validDays: 14, perDay: 30 },
};
const RULES = {
  referral: { inviteeValue: [0, 500], inviteeMin: [0, 5000], inviterValue: [0, 500], inviterMin: [0, 5000], days: [1, 90], maxPerInviter: [1, 100], milestoneCount: [0, 50], milestoneValue: [0, 1000] },
  cashback: { pct: [1, 10], cap: [5, 200], min: [0, 5000], days: [1, 90] },
  hourDeal: { value: [1, 500], max_discount: [0, 1000], min_subtotal: [0, 5000], minutes: [15, 360], maxUses: [1, 500] },
  dormant: { days: [30, 365], value: [5, 300], min: [0, 5000], validDays: [3, 60], perDay: [1, 200] },
};
const kv = (k) => q.get('SELECT value FROM app_settings WHERE key=?', [k])?.value;
const kvSet = (k, v) => q.run('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, v]);

export function getConfig() {
  let saved = {};
  try { saved = JSON.parse(kv('growth_cfg') || '{}'); } catch { saved = {}; }
  const out = {};
  for (const k of Object.keys(DEFAULTS)) out[k] = { ...DEFAULTS[k], ...(saved[k] || {}) };
  return out;
}

/** Validates and saves one section. Returns { errors } or { ok }. A tool never turns on with out-of-range numbers. */
export function saveSection(name, body = {}) {
  if (!DEFAULTS[name]) return { notFound: true };
  const cur = getConfig();
  const next = { ...cur[name] };
  const errors = {};
  for (const [f, [lo, hi]] of Object.entries(RULES[name])) {
    if (body[f] === undefined) continue;
    const n = Number(body[f]);
    if (!Number.isFinite(n) || n < lo || n > hi) errors[f] = `between_${lo}_${hi}`; else next[f] = Math.round(n);
  }
  if (name === 'hourDeal' && body.type !== undefined) { if (!['percentage', 'fixed'].includes(body.type)) errors.type = 'invalid'; else next.type = body.type; }
  if (name === 'hourDeal' && (body.type === 'percentage' || (body.type === undefined && next.type === 'percentage')) && Number(next.value) > 90) errors.value = 'between_1_90';
  if (Object.keys(errors).length) return { errors };
  if (body.on !== undefined) {
    next.on = Boolean(body.on);
    if (name === 'cashback' && next.on && !cur.cashback.on) next.since = new Date().toISOString().slice(0, 19).replace('T', ' '); // only orders from now on earn cashback
  }
  kvSet('growth_cfg', JSON.stringify({ ...cur, [name]: next }));
  return { ok: true };
}

/* ───────── coupon minting ───────── */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const dayStr = (d) => new Date(Date.now() + d * 864e5 + 2 * 3600e3).toISOString().slice(0, 10);
const rand = (n) => Array.from(crypto.randomBytes(n), (b) => ALPHA[b % ALPHA.length]).join('');

function mint({ prefix, kind, phone = null, orderId = null, type = 'fixed', value, max = null, min = 0, days, uses = 1, titleAr, titleEn }) {
  let code;
  do { code = prefix + rand(5); } while (q.val('SELECT id FROM platform_coupons WHERE UPPER(code)=?', [code]));
  insert('platform_coupons', {
    code, type, value, max_discount: type === 'percentage' ? max : null, min_subtotal: min, first_order_only: 0, per_phone_limit: 1,
    title_ar: titleAr, title_en: titleEn, starts_at: null, ends_at: dayStr(days), usage_limit: uses, promoted: 0, active: 1,
  });
  insert('growth_rewards', { kind, phone, code, order_id: orderId, value: type === 'fixed' ? value : (max || 0) });
  return code;
}

/** Tell the shopper (in-app + push) when the number belongs to an account. Fire-and-forget; never throws. */
function tell(phone, { title, body, url = '/account' }) {
  try {
    const b = q.get('SELECT id FROM buyers WHERE phone=?', [phone]);
    if (!b) return;
    import('./buyers.js').then((m) => m.notifyBuyer(b.id, { kind: 'offer', title, body, url })).catch(() => {});
  } catch { /* never block */ }
}

/* ───────── referral ───────── */
const refOn = () => getConfig().referral.on;

/** The inviter gets a code to share (stable per number) and a private token to see their rewards. */
export function joinReferral(rawPhone, { ip } = {}) {
  if (!refOn()) throw new AppError(404, 'referral_off', 'Referral is not available.');
  const phone = cleanPhone(rawPhone);
  if (!/^01[0125][0-9]{8}$/.test(phone)) throw new AppError(422, 'phone_invalid', 'Invalid phone', { phone: 'invalid' });
  checkRateLimit(`ref:join:${ip || 'x'}`, { max: 10, windowMs: 3600e3, code: 'rate_limited', message: 'Too many tries. Try again later.' });
  let r = q.get('SELECT code, token FROM growth_referrals WHERE phone=?', [phone]);
  if (!r) {
    let code; do { code = 'T' + rand(5); } while (q.val('SELECT id FROM growth_referrals WHERE code=?', [code]));
    r = { code, token: crypto.randomBytes(16).toString('hex') };
    insert('growth_referrals', { phone, ...r });
  }
  return { ...r, inviteeValue: getConfig().referral.inviteeValue, inviteeMin: getConfig().referral.inviteeMin };
}

/**
 * The friend really opened the invite link: the page calls this when it loads and keeps the returned token.
 * A claim without a token from this visit is refused, so nobody can register invites by typing numbers into the API.
 */
export function recordVisit(rawCode, { ip, vt } = {}) {
  if (!refOn()) throw new AppError(404, 'referral_off', 'Referral is not available.');
  const code = String(rawCode || '').trim().toUpperCase();
  if (!q.get('SELECT 1 FROM growth_referrals WHERE code=?', [code])) throw new AppError(404, 'referral_code_invalid', 'Invalid invite code.');
  if (vt) { const old = q.get('SELECT vt FROM growth_visits WHERE vt=? AND code=?', [String(vt), code]); if (old) return { vt: old.vt }; }
  checkRateLimit(`ref:visit:${ip || 'x'}`, { max: 30, windowMs: 3600e3, code: 'rate_limited', message: 'Too many tries. Try again later.' });
  const token = crypto.randomBytes(12).toString('hex');
  insert('growth_visits', { code, vt: token, ip: ip || null });
  return { vt: token };
}

/** A friend opens the link and gets a welcome coupon. Needs a NEW number (never ordered, never invited) that isn't the inviter's. */
export function claimReferral(rawCode, rawPhone, { ip, vt } = {}) {
  const cfg = getConfig().referral;
  if (!cfg.on) throw new AppError(404, 'referral_off', 'Referral is not available.');
  const phone = cleanPhone(rawPhone);
  if (!/^01[0125][0-9]{8}$/.test(phone)) throw new AppError(422, 'phone_invalid', 'Invalid phone', { phone: 'invalid' });
  checkRateLimit(`ref:claim:${ip || 'x'}`, { max: 5, windowMs: 3600e3, code: 'rate_limited', message: 'Too many tries. Try again later.' });
  return tx(() => {
    const code0 = String(rawCode || '').trim().toUpperCase();
    const ref = q.get('SELECT phone FROM growth_referrals WHERE code=?', [code0]);
    if (!ref) throw new AppError(404, 'referral_code_invalid', 'Invalid invite code.');
    const visit = vt ? q.get('SELECT id FROM growth_visits WHERE vt=? AND code=? AND claimed=0', [String(vt), code0]) : null;
    if (ref.phone === phone) throw new AppError(422, 'referral_self', 'You can’t invite yourself.');
    const prev = q.get('SELECT invitee_code FROM growth_invites WHERE invitee_phone=?', [phone]);
    if (!prev && !visit) throw new AppError(422, 'visit_required', 'Open the invite link first.');
    if (prev) return { code: prev.invitee_code, already: true, value: cfg.inviteeValue, min: cfg.inviteeMin };
    if (q.get('SELECT 1 FROM orders WHERE phone=? AND status<>\'cancelled\' LIMIT 1', [phone])) throw new AppError(422, 'referral_not_new', 'The invite is for new customers.');
    // inviteeValue 0 = the reward is for the inviter only: no coupon for the friend, the invite is matched to the friend's first delivered order by phone
    const code = cfg.inviteeValue > 0 ? mint({
      prefix: 'FRIEND', kind: 'referral_invitee', phone, value: cfg.inviteeValue, min: cfg.inviteeMin, days: cfg.days,
      titleAr: `هدية صاحبك: ${cfg.inviteeValue} جنيه خصم`, titleEn: `Friend gift: ${cfg.inviteeValue} EGP off`,
    }) : '';
    insert('growth_invites', { inviter_phone: ref.phone, invitee_phone: phone, invitee_code: code, ip: ip || null });
    q.run('UPDATE growth_visits SET claimed=1 WHERE id=?', [visit.id]);
    return { code, already: false, value: cfg.inviteeValue, min: cfg.inviteeMin };
  });
}

/** What the inviter sees with their private token: friends who joined and the reward coupons they earned. */
export function referralStatus(token) {
  const r = q.get('SELECT phone, code FROM growth_referrals WHERE token=?', [String(token || '')]);
  if (!r) throw new AppError(404, 'not_found', 'Not found.');
  processRewards();
  const cfg = getConfig().referral;
  const invites = q.all('SELECT status, reward_code, created_at FROM growth_invites WHERE inviter_phone=? ORDER BY id DESC LIMIT 50', [r.phone]);
  return { on: cfg.on, code: r.code, inviterValue: cfg.inviterValue, inviterMin: cfg.inviterMin, opened: q.val('SELECT COUNT(*) FROM growth_visits WHERE code=?', [r.code]), joined: invites.length, rewarded: invites.filter((i) => i.status === 'rewarded').length, milestoneCount: cfg.milestoneCount, milestoneValue: cfg.milestoneValue, rewards: [...invites.filter((i) => i.reward_code).map((i) => i.reward_code), ...q.all("SELECT code FROM growth_rewards WHERE kind='referral_milestone' AND phone=? ORDER BY id", [r.phone]).map((x) => x.code)], invites: invites.map((i) => ({ status: i.status, at: i.created_at })) };
}

/* ───────── payouts that wait for a delivered order ───────── */
export function processRewards() {
  const cfg = getConfig();
  let made = 0;
  if (cfg.referral.on) {
    for (const inv of q.all("SELECT * FROM growth_invites WHERE status='pending' LIMIT 100")) {
      // with a friend coupon the order is found by that code; without one, by the friend's phone (first delivered order made after the invite, worth at least the minimum)
      const o = inv.invitee_code
        ? q.get("SELECT id, status FROM orders WHERE UPPER(coupon_code)=UPPER(?) AND status='delivered' ORDER BY id LIMIT 1", [inv.invitee_code])
        : q.get("SELECT id, status FROM orders WHERE phone=? AND status='delivered' AND subtotal >= ? AND created_at >= ? ORDER BY id LIMIT 1", [inv.invitee_phone, cfg.referral.inviteeMin, inv.created_at]);
      if (!o) continue; // a cancelled order leaves the invite pending: the friend can still order
      tx(() => {
        const done = q.val("SELECT COUNT(*) FROM growth_invites WHERE inviter_phone=? AND status='rewarded'", [inv.inviter_phone]);
        if (done >= cfg.referral.maxPerInviter) { q.run("UPDATE growth_invites SET status='capped' WHERE id=?", [inv.id]); return; }
        const R = cfg.referral;
        const code = R.inviterValue > 0 ? mint({
          prefix: 'THANKS', kind: 'referral_inviter', phone: inv.inviter_phone, orderId: o.id, value: R.inviterValue, min: R.inviterMin, days: R.days,
          titleAr: `شكرًا إنك دعيت صاحبك: ${R.inviterValue} جنيه خصم`, titleEn: `Thanks for inviting a friend: ${R.inviterValue} EGP off`,
        }) : null;
        q.run("UPDATE growth_invites SET status='rewarded', reward_code=?, rewarded_at=datetime('now') WHERE id=?", [code, inv.id]);
        made++;
        if (code) tell(inv.inviter_phone, { title: 'صاحبك استلم طلبه 🎁', body: `كوبونك ${code}: خصم ${R.inviterValue} جنيه على طلبك الجاي`, url: '/account' });
        // bonus every Nth successful invite (e.g. every 5 friends): its own coupon on top
        const n = done + 1;
        if (R.milestoneCount > 0 && R.milestoneValue > 0 && n % R.milestoneCount === 0) {
          const bonus = mint({
            prefix: 'BONUS', kind: 'referral_milestone', phone: inv.inviter_phone, orderId: o.id, value: R.milestoneValue, min: R.inviterMin, days: R.days,
            titleAr: `مكافأة ${n} دعوات ناجحة: ${R.milestoneValue} جنيه خصم`, titleEn: `${n} successful invites bonus: ${R.milestoneValue} EGP off`,
          });
          tell(inv.inviter_phone, { title: `كملت ${n} دعوات! 🎉`, body: `كوبون مكافأة ${R.milestoneValue} جنيه: ${bonus}`, url: '/account' });
        }
      });
    }
  }
  if (cfg.cashback.on && cfg.cashback.since) {
    const c = cfg.cashback;
    const rows = q.all(`SELECT o.id, o.phone, o.subtotal, o.discount FROM orders o
      WHERE o.status='delivered' AND o.created_at >= ? AND o.platform_discount = 0
        AND NOT EXISTS (SELECT 1 FROM growth_rewards r WHERE r.kind='cashback' AND r.order_id=o.id) ORDER BY o.id LIMIT 200`, [c.since]);
    for (const o of rows) {
      const base = Math.max(0, o.subtotal - (o.discount || 0));
      const value = Math.min(c.cap, Math.round((base * c.pct) / 100));
      if (base < c.min || value < 5) { insert('growth_rewards', { kind: 'cashback', phone: o.phone, code: null, order_id: o.id, value: 0 }); continue; } // looked at, nothing to give
      const code = mint({
        prefix: 'TWCASH', kind: 'cashback', phone: o.phone, orderId: o.id, value, min: c.min, days: c.days,
        titleAr: `رصيد تويست: ${value} جنيه خصم`, titleEn: `Twist credit: ${value} EGP off`,
      });
      made++;
      tell(o.phone, { title: 'رصيد تويست وصلك 💰', body: `${value} جنيه على طلبك الجاي بالكود ${code} (لحد ${dayStr(c.days)})`, url: '/account' });
    }
  }
  return made;
}

/* ───────── hour deal ───────── */
export function sweepDeals() {
  for (const d of q.all('SELECT id, code FROM growth_deals WHERE active=1 AND ends_ms <= ?', [Date.now()])) {
    q.run('UPDATE growth_deals SET active=0 WHERE id=?', [d.id]);
    q.run('UPDATE platform_coupons SET active=0 WHERE code=?', [d.code]);
  }
}

export function activeHourDeal() {
  if (!getConfig().hourDeal.on) return null;
  sweepDeals();
  const d = q.get('SELECT d.code, d.ends_ms, c.type, c.value, c.max_discount, c.min_subtotal, c.usage_limit, c.usage_count FROM growth_deals d JOIN platform_coupons c ON c.code=d.code WHERE d.active=1 ORDER BY d.id DESC LIMIT 1');
  if (!d || (d.usage_limit && d.usage_count >= d.usage_limit)) return null;
  return { code: d.code, endsAt: d.ends_ms, type: d.type, value: d.value, maxDiscount: d.max_discount, minSubtotal: d.min_subtotal, left: d.usage_limit ? d.usage_limit - d.usage_count : null };
}

export function startHourDeal() {
  const cfg = getConfig().hourDeal;
  if (!cfg.on) throw new AppError(422, 'validation_failed', 'Turn the hour deal on first.', { on: 'off' });
  sweepDeals();
  for (const d of q.all('SELECT code FROM growth_deals WHERE active=1')) q.run('UPDATE platform_coupons SET active=0 WHERE code=?', [d.code]);
  q.run('UPDATE growth_deals SET active=0');
  const code = mint({
    prefix: 'HOUR', kind: 'hour_deal', type: cfg.type, value: cfg.value, max: cfg.max_discount || null, min: cfg.min_subtotal, days: 1, uses: cfg.maxUses,
    titleAr: `عرض الساعة: ${cfg.type === 'fixed' ? `${cfg.value} جنيه` : `${cfg.value}٪`} خصم`, titleEn: `Hour deal: ${cfg.type === 'fixed' ? `${cfg.value} EGP` : `${cfg.value}%`} off`,
  });
  insert('growth_deals', { code, ends_ms: Date.now() + cfg.minutes * 60e3 });
  return activeHourDeal();
}

export function stopHourDeal() {
  for (const d of q.all('SELECT code FROM growth_deals WHERE active=1')) q.run('UPDATE platform_coupons SET active=0 WHERE code=?', [d.code]);
  q.run('UPDATE growth_deals SET active=0');
  return { ok: true };
}

/* ───────── 90-day win-back ───────── */
export function sweepDormant() {
  const cfg = getConfig().dormant;
  if (!cfg.on) return 0;
  const doneToday = q.val("SELECT COUNT(*) FROM growth_rewards WHERE kind='dormant' AND created_at >= date('now')");
  let room = cfg.perDay - doneToday;
  if (room <= 0) return 0;
  const rows = q.all(`SELECT b.phone, MAX(o.created_at) AS last FROM buyers b JOIN orders o ON o.phone=b.phone
    WHERE o.status NOT IN ('cancelled') GROUP BY b.id HAVING last <= datetime('now', ?) ORDER BY last DESC LIMIT 400`, [`-${cfg.days} days`]);
  let sent = 0;
  for (const r of rows) {
    if (room <= 0) break;
    if (q.get("SELECT 1 FROM growth_rewards WHERE kind='dormant' AND phone=? AND created_at >= datetime('now', ?)", [r.phone, `-${cfg.days} days`])) continue;
    const code = mint({
      prefix: 'MISSU', kind: 'dormant', phone: r.phone, value: cfg.value, min: cfg.min, days: cfg.validDays,
      titleAr: `وحشتنا: ${cfg.value} جنيه خصم`, titleEn: `We miss you: ${cfg.value} EGP off`,
    });
    tell(r.phone, { title: 'وحشتنا على Twist 💛', body: `خصم ${cfg.value} جنيه بالكود ${code} لحد ${dayStr(cfg.validDays)}`, url: '/' });
    sent++; room--;
  }
  return sent;
}

export function startGrowthJobs() {
  if (process.env.GROWTH_JOBS === '0') return;
  const run = () => {
    try { processRewards(); } catch (e) { console.error(`[growth rewards] ${e.message}`); }
    try { sweepDormant(); } catch (e) { console.error(`[growth dormant] ${e.message}`); }
  };
  setTimeout(run, 120e3).unref?.();
  setInterval(run, 30 * 60e3).unref?.();
  setInterval(() => { try { sweepDeals(); } catch (e) { console.error(`[growth deals] ${e.message}`); } }, 60e3).unref?.();
}

/* ───────── admin numbers ───────── */
export function growthStats() {
  const day = new Date().toISOString().slice(0, 10);
  const by = Object.fromEntries(q.all(`SELECT r.kind, COUNT(r.id) AS minted, SUM(CASE WHEN r.code IS NULL THEN 0 ELSE 1 END) AS coupons,
      COALESCE(SUM(r.value),0) AS face FROM growth_rewards r GROUP BY r.kind`).map((x) => [x.kind, x]));
  const used = Object.fromEntries(q.all(`SELECT r.kind, COUNT(o.id) AS n, COALESCE(SUM(o.platform_discount),0) AS cost
      FROM growth_rewards r JOIN orders o ON UPPER(o.coupon_code)=UPPER(r.code) AND o.status<>'cancelled' WHERE r.code IS NOT NULL GROUP BY r.kind`).map((x) => [x.kind, x]));
  const open = Object.fromEntries(q.all(`SELECT r.kind, COALESCE(SUM(r.value),0) AS v FROM growth_rewards r JOIN platform_coupons c ON c.code=r.code
      WHERE c.active=1 AND c.usage_count=0 AND (c.ends_at IS NULL OR c.ends_at >= ?) GROUP BY r.kind`, [day]).map((x) => [x.kind, x.v]));
  const kinds = ['referral_invitee', 'referral_inviter', 'referral_milestone', 'cashback', 'hour_deal', 'dormant'];
  const stats = Object.fromEntries(kinds.map((k) => [k, { minted: by[k]?.coupons || 0, used: used[k]?.n || 0, cost: used[k]?.cost || 0, open: open[k] || 0 }]));
  return {
    stats,
    referral: { opened: q.val('SELECT COUNT(*) FROM growth_visits'), joined: q.val('SELECT COUNT(*) FROM growth_referrals'), invites: q.val('SELECT COUNT(*) FROM growth_invites'), rewarded: q.val("SELECT COUNT(*) FROM growth_invites WHERE status='rewarded'") },
  };
}

/** The most Twist can be asked to pay out (per success / per day), from the saved numbers. Used for the admin's «worst case» line. */
export function exposure(cfg = getConfig()) {
  const h = cfg.hourDeal;
  const hourPer = h.type === 'fixed' ? h.value : (h.max_discount || Math.round((h.min_subtotal || 600) * h.value / 100));
  return {
    referralPerSuccess: cfg.referral.inviteeValue + cfg.referral.inviterValue,
    referralMilestoneEvery: cfg.referral.milestoneCount > 0 ? cfg.referral.milestoneValue : 0,
    cashbackPerOrderMax: cfg.cashback.cap,
    hourDealMax: hourPer * h.maxUses,
    dormantPerDayMax: cfg.dormant.value * cfg.dormant.perDay,
  };
}

export function listInvites(limit = 60) {
  return q.all('SELECT id, inviter_phone, invitee_phone, invitee_code, status, reward_code, created_at, rewarded_at FROM growth_invites ORDER BY id DESC LIMIT ?', [limit]);
}

export function voidInvite(id) {
  const inv = q.get('SELECT * FROM growth_invites WHERE id=?', [id]);
  if (!inv) return { notFound: true };
  if (inv.status === 'rewarded') return { errors: { status: 'already_rewarded' } };
  update('growth_invites', id, { status: 'void' });
  if (inv.invitee_code) q.run('UPDATE platform_coupons SET active=0 WHERE code=? AND usage_count=0', [inv.invitee_code]);
  return { ok: true };
}

/** The shopper's own unused, still valid coupons from the growth tools (cashback, referral rewards, win-back…): shown in their account. */
export function myCredits(phone) {
  const today = new Date().toISOString().slice(0, 10);
  return q.all(`SELECT r.kind, c.code, c.type, c.value, c.max_discount, c.min_subtotal, c.ends_at
      FROM growth_rewards r JOIN platform_coupons c ON c.code=r.code
      WHERE r.phone=? AND r.code IS NOT NULL AND c.active=1 AND c.usage_count=0 AND (c.ends_at IS NULL OR c.ends_at >= ?)
      ORDER BY c.ends_at LIMIT 20`, [phone, today]);
}
