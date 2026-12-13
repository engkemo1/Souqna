/**
 * Spin-the-wheel — an OPTIONAL, honest prize wheel (the opposite of a forced one):
 *  - Switched on/off from Admin → عجلة الحظ (the WHEEL=1 environment variable is only the starting value until admin decides).
 *  - One spin per mobile number, ever. The visitor chooses to spin; nothing blocks shopping.
 *  - Prizes are real, single-use platform coupons with their conditions printed before the spin (min order, cap, expiry).
 *  - The prizes, their weights and their DAILY caps are edited by admin (table wheel_prizes). A capped prize silently drops out of the draw,
 *    so the cost can never run away; the permanent «no prize» slice guarantees a draw always has an outcome.
 *  - The draw happens on the server (crypto random); the page only animates the result it is given.
 * Coupons are the platform's (platform_coupons), valid at any store, and are charged to the platform like the other platform coupons.
 */
import crypto from 'node:crypto';
import { q, tx, insert, update, db } from '../db/index.js';
import { AppError } from './errors.js';
import { checkRateLimit } from './rate-limit.js';
import { cairoNow } from './sameDay.js';
import { commissionSettings } from './commission.js';

db.exec(`CREATE TABLE IF NOT EXISTS wheel_spins (
  id INTEGER PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  prize_key TEXT NOT NULL,
  label TEXT NOT NULL,
  code TEXT,
  day TEXT NOT NULL,
  ip TEXT,
  voided INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_wheel_day ON wheel_spins(day, prize_key);
CREATE TABLE IF NOT EXISTS wheel_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wheel_blocked (phone TEXT PRIMARY KEY, note TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS wheel_prizes (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  value INTEGER NOT NULL DEFAULT 0,
  max_discount INTEGER,
  min_subtotal INTEGER NOT NULL DEFAULT 0,
  weight INTEGER NOT NULL DEFAULT 1,
  daily INTEGER,
  days INTEGER NOT NULL DEFAULT 7,
  active INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0
);`);
for (const alter of ['ALTER TABLE wheel_spins ADD COLUMN ip TEXT', 'ALTER TABLE wheel_spins ADD COLUMN voided INTEGER NOT NULL DEFAULT 0']) { try { db.exec(alter); } catch { /* column already there */ } }
db.exec('CREATE INDEX IF NOT EXISTS idx_wheel_ip ON wheel_spins(ip, day)');

/** Spins per connection per Cairo day. High on purpose: mobile carriers put many real customers behind one IP. */
const IP_DAILY_MAX = 20;
export const MAX_ACTIVE_PRIZES = 12;

/** The starting set (seeded once into wheel_prizes). weight = relative chance; daily = max coupons of this kind handed out per Cairo day (null = unlimited). */
export const PRIZES = [
  { key: 'p2',   type: 'percentage',    value: 2,  max_discount: 20, min_subtotal: 300, weight: 32, daily: 100, days: 2 },
  { key: 'p5',   type: 'percentage',    value: 5,  max_discount: 40, min_subtotal: 500, weight: 18, daily: 40,  days: 2 },
  { key: 'p10',  type: 'percentage',    value: 10, max_discount: 60, min_subtotal: 800, weight: 4,  daily: 8,   days: 2 },
  { key: 'ship', type: 'free_shipping', value: 0,  max_discount: null, min_subtotal: 600, weight: 7, daily: 40, days: 2 },
  { key: 'none', type: 'none',          value: 0,  max_discount: null, min_subtotal: 0,   weight: 24, daily: null, days: 0 },
];
if (!q.val('SELECT COUNT(*) FROM wheel_prizes')) PRIZES.forEach((p, i) => insert('wheel_prizes', { ...p, active: 1, position: i }));
// «No prize» is permanent: the wheel always has a slice to land on when every real prize has hit its daily cap.
if (!q.get("SELECT id FROM wheel_prizes WHERE key='none'")) insert('wheel_prizes', { key: 'none', type: 'none', value: 0, max_discount: null, min_subtotal: 0, weight: 24, daily: null, days: 0, active: 1, position: 99 });

/* ───────── on / off ───────── */
/** Admin's choice wins; until admin has chosen, the WHEEL=1 environment variable decides. */
export const wheelOn = () => {
  const v = q.val("SELECT v FROM wheel_settings WHERE k='on'");
  return v == null ? process.env.WHEEL === '1' : v === '1';
};
export function setWheelOn(on) {
  q.run("INSERT INTO wheel_settings (k, v) VALUES ('on', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", [on ? '1' : '0']);
  return wheelOn();
}

/** «Sign in to spin» (like Temu): on by default. Guests then cannot spin, so one account = one identity and typed fake numbers stop. Admin can turn it off. */
export const wheelNeedsLogin = () => q.val("SELECT v FROM wheel_settings WHERE k='login'") !== '0';
export function setWheelNeedsLogin(on) {
  q.run("INSERT INTO wheel_settings (k, v) VALUES ('login', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", [on ? '1' : '0']);
  return wheelNeedsLogin();
}

/* ───────── prizes ───────── */
const row = (r) => ({ ...r, active: !!r.active });
export const listPrizes = ({ activeOnly = false } = {}) => q.all(`SELECT * FROM wheel_prizes ${activeOnly ? 'WHERE active=1' : ''} ORDER BY position, id`).map(row);

const AR = (n) => Number(n).toLocaleString('ar-EG');
const EN = (n) => Number(n).toLocaleString('en-US');

/** What the visitor reads about a prize, before and after the spin. */
export function prizeText(p) {
  if (p.type === 'none') return { label: 'حظ أفضل المرة الجاية', conditions: 'مفيش جايزة المرة دي، ولسه تقدر تتسوق وتستفيد من عروض المحلات.' };
  const label = p.type === 'free_shipping' ? 'شحن مجاني' : p.type === 'fixed' ? `خصم ${AR(p.value)} ج.م` : `خصم ${AR(p.value)}٪`;
  const parts = [];
  if (p.min_subtotal > 0) parts.push(`للطلبات من ${AR(p.min_subtotal)} ج.م`);
  if (p.type === 'percentage' && p.max_discount) parts.push(`بحد أقصى خصم ${AR(p.max_discount)} ج.م`);
  parts.push('استخدام واحد', `صالح ${AR(p.days)} أيام`);
  return { label, conditions: parts.join(' · ') };
}

export function wheelConfig() {
  return { enabled: wheelOn(), needsLogin: wheelNeedsLogin(), prizes: listPrizes({ activeOnly: true }).map((p) => ({ key: p.key, ...prizeText(p) })) };
}

/** Admin's view of the odds: each prize's real chance among the prizes that can still be drawn, and the worst-case daily cost. */
export function oddsAndCost(prizes = listPrizes({ activeOnly: true })) {
  const total = prizes.reduce((s, p) => s + (p.weight > 0 ? p.weight : 0), 0);
  let discountMax = 0; let shippingCoupons = 0; let unbounded = false;
  for (const p of prizes) {
    if (p.type === 'none' || p.weight <= 0) continue;
    const n = p.daily == null ? null : p.daily;
    if (p.type === 'free_shipping') { if (n == null) unbounded = true; else shippingCoupons += n; continue; }
    const each = p.type === 'fixed' ? p.value : p.max_discount; // a percentage without a cap can't be bounded
    if (n == null || each == null) { unbounded = true; continue; }
    discountMax += n * each;
  }
  return { chances: Object.fromEntries(prizes.map((p) => [p.key, total > 0 && p.weight > 0 ? Math.round((p.weight / total) * 1000) / 10 : 0])), discountMax, shippingCoupons, unbounded };
}

const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : null; };
/** Validates one prize from the admin form. Returns { row } or { errors } (field → code). */
export function cleanPrize(b = {}, current = null) {
  const errors = {};
  const type = current?.type === 'none' ? 'none' : ['percentage', 'fixed', 'free_shipping'].includes(b.type) ? b.type : null;
  if (!type) errors.type = 'type_invalid';
  const out = { type, value: 0, max_discount: null, min_subtotal: 0, weight: 1, daily: null, days: 2 };
  if (type === 'percentage') { out.value = num(b.value, 1, 100); if (out.value == null) { errors.value = 'percent_range'; out.value = 0; } }
  if (type === 'fixed') { out.value = num(b.value, 1, 5000); if (out.value == null) { errors.value = 'value_required'; out.value = 0; } }
  if (type === 'percentage' && b.max_discount !== '' && b.max_discount != null) { out.max_discount = num(b.max_discount, 1, 100000); if (out.max_discount == null) errors.max_discount = 'value_required'; }
  if (type !== 'none' && type) {
    const ms = b.min_subtotal === '' || b.min_subtotal == null ? 0 : num(b.min_subtotal, 0, 1_000_000); if (ms == null) errors.min_subtotal = 'value_required'; else out.min_subtotal = ms;
    const dy = b.days === '' || b.days == null ? 7 : num(b.days, 1, 60); if (dy == null) errors.days = 'days_range'; else out.days = dy;
    // a real prize must always have a daily cap — that is what keeps the cost bounded
    out.daily = b.daily === '' || b.daily == null ? null : num(b.daily, 1, 100000);
    if (out.daily == null) errors.daily = 'daily_required';
  } else { out.days = 0; }
  const w = num(b.weight, 0, 1000); if (w == null) errors.weight = 'weight_range'; else out.weight = w;
  out.active = b.active === false ? 0 : 1;
  return Object.keys(errors).length ? { errors } : { row: out };
}

const realActiveOthers = (id) => q.val("SELECT COUNT(*) FROM wheel_prizes WHERE active=1 AND type<>'none' AND id IS NOT ?", [id]) || 0;
const activeOthers = (id) => q.val('SELECT COUNT(*) FROM wheel_prizes WHERE active=1 AND id IS NOT ?', [id]) || 0;

export function addPrize(b) {
  const c = cleanPrize(b);
  if (c.errors) return { errors: c.errors };
  if (c.row.active && activeOthers(null) + 1 > MAX_ACTIVE_PRIZES) return { errors: { active: 'too_many' } };
  const key = `c${crypto.randomBytes(4).toString('hex')}`;
  const position = (q.val("SELECT COALESCE(MAX(position),0)+1 FROM wheel_prizes WHERE key<>'none'") || 1);
  return { id: insert('wheel_prizes', { key, ...c.row, position }) };
}

export function savePrize(id, b) {
  const cur = q.get('SELECT * FROM wheel_prizes WHERE id=?', [id]);
  if (!cur) return { notFound: true };
  const c = cleanPrize(b, cur);
  if (c.errors) return { errors: c.errors };
  if (cur.type === 'none') c.row.active = 1; // the «no prize» slice can't be switched off
  if (c.row.active && !cur.active && activeOthers(id) + 1 > MAX_ACTIVE_PRIZES) return { errors: { active: 'too_many' } };
  if (!c.row.active && cur.active && realActiveOthers(id) < 1) return { errors: { active: 'last_prize' } };
  update('wheel_prizes', id, c.row);
  return { ok: true };
}

export function deletePrize(id) {
  const cur = q.get('SELECT * FROM wheel_prizes WHERE id=?', [id]);
  if (!cur) return { notFound: true };
  if (cur.type === 'none') return { errors: { type: 'none_permanent' } };
  if (cur.active && realActiveOthers(id) < 1) return { errors: { active: 'last_prize' } };
  q.run('DELETE FROM wheel_prizes WHERE id=?', [id]); // past spins keep their own label and code
  return { ok: true };
}

const dayStr = (d) => new Date(Date.now() + d * 864e5 + 2 * 3600e3).toISOString().slice(0, 10); // valid through that Cairo day
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randCode = () => 'WHEEL' + Array.from(crypto.randomBytes(5), (b) => ALPHA[b % ALPHA.length]).join('');
const PHONE = /^01[0125][0-9]{8}$/;
/** «٠١٠٠…» (Arabic digits), spaces, dashes and a +20 / 0020 prefix all end up as 01XXXXXXXXX. */
export const cleanPhone = (v) => String(v || '')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[^\d+]/g, '')
  .replace(/^(\+?20|0020)(?=1\d{9}$)/, '0');

/** Weighted pick among the prizes still within today's cap. `rand` (0..1) is injectable for tests. Always returns a prize (falls back to «no prize»). */
export function pickPrize(todayCounts, rand = () => crypto.randomInt(0, 1e9) / 1e9, prizes = listPrizes({ activeOnly: true })) {
  const pool = prizes.filter((p) => p.weight > 0 && (p.daily == null || (todayCounts[p.key] || 0) < p.daily));
  const total = pool.reduce((s, p) => s + p.weight, 0);
  if (!pool.length || total <= 0) return prizes.find((p) => p.type === 'none') || { key: 'none', type: 'none', value: 0, max_discount: null, min_subtotal: 0, days: 0 };
  let x = rand() * total;
  for (const p of pool) { x -= p.weight; if (x < 0) return p; }
  return pool[pool.length - 1];
}

/**
 * The visitor's one spin. Returns { already: true } if this number spun before (the code is shown only once, on the first spin).
 * Throws 404 wheel_off / 422 phone_invalid / 403 wheel_blocked / 429 rate_limited.
 */
export function spinWheel(phone, { ip = '', rand } = {}) {
  if (!wheelOn()) throw new AppError(404, 'wheel_off', 'The wheel is not available right now.');
  // a Google account without a number is identified by its own «g_…» key (set by the server from the signed-in account, never from the request body): one spin per account
  phone = /^g_[A-Za-z0-9_-]{4,64}$/.test(String(phone || '')) ? String(phone) : cleanPhone(phone);
  if (!PHONE.test(phone) && !phone.startsWith('g_')) throw new AppError(422, 'phone_invalid', 'Enter a valid Egyptian mobile number.');
  if (q.get('SELECT 1 FROM wheel_blocked WHERE phone=?', [phone])) throw new AppError(403, 'wheel_blocked', 'This number can’t use the wheel.');
  // short burst guard (the shared limiter keeps at most one hour of history) + a real per-day cap counted from the table
  checkRateLimit(`wheel:ip:${ip || 'x'}`, { max: 10, windowMs: 3600e3, code: 'rate_limited', message: 'Too many tries from this connection. Try again later.' });
  return tx(() => {
    const prev = q.get('SELECT prize_key, label FROM wheel_spins WHERE phone=?', [phone]);
    if (prev) return { already: true, prize: { key: prev.prize_key, label: prev.label } };
    const day = cairoNow().date;
    if (ip && q.val('SELECT COUNT(*) FROM wheel_spins WHERE ip=? AND day=?', [ip, day]) >= IP_DAILY_MAX) throw new AppError(429, 'rate_limited', 'Too many spins from this connection today. Try again tomorrow.');
    const counts = Object.fromEntries(q.all('SELECT prize_key, COUNT(*) AS n FROM wheel_spins WHERE day=? GROUP BY prize_key', [day]).map((r) => [r.prize_key, r.n]));
    const p = pickPrize(counts, rand);
    const text = prizeText(p);
    let code = null;
    if (p.type !== 'none') {
      do { code = randCode(); } while (q.val('SELECT id FROM platform_coupons WHERE UPPER(code)=?', [code]));
      insert('platform_coupons', {
        code, type: p.type, value: p.type === 'free_shipping' ? 0 : p.value, max_discount: p.type === 'percentage' ? p.max_discount : null, min_subtotal: p.min_subtotal,
        first_order_only: 0, per_phone_limit: 1, title_ar: `جايزة العجلة: ${text.label}`, title_en: `Wheel prize: ${p.type === 'free_shipping' ? 'Free shipping' : p.type === 'fixed' ? `${EN(p.value)} EGP off` : `${EN(p.value)}% off`}`,
        starts_at: null, ends_at: dayStr(p.days), usage_limit: 1, promoted: 0, active: 1,
      });
    }
    insert('wheel_spins', { phone, prize_key: p.key, label: text.label, code, day, ip: ip || null });
    return { already: false, prize: { key: p.key, label: text.label, conditions: text.conditions, code, expires: code ? dayStr(p.days) : null } };
  });
}

/* ───────── admin: numbers, history, support tools ───────── */
export function wheelStats() {
  const day = cairoNow().date;
  // one pass over the orders that used a wheel code (a per-spin sub-query would scan the whole orders table for every spin)
  const orders = new Map(q.all("SELECT UPPER(coupon_code) AS code, COUNT(*) AS n, COALESCE(SUM(platform_discount),0) AS cost FROM orders WHERE coupon_code LIKE 'WHEEL%' AND status<>'cancelled' GROUP BY UPPER(coupon_code)").map((o) => [o.code, o]));
  const rows = q.all('SELECT prize_key, day, voided, code FROM wheel_spins');
  const by = {};
  let today = 0; let coupons = 0; let used = 0; let cost = 0;
  for (const r of rows) {
    const b = (by[r.prize_key] ||= { total: 0, today: 0, used: 0, cost: 0 });
    b.total++; if (r.day === day) { b.today++; today++; }
    if (r.code && !r.voided) coupons++;
    const o = r.code ? orders.get(String(r.code).toUpperCase()) : null;
    if (o && o.n > 0) { b.used++; used++; b.cost += o.cost; cost += o.cost; }
  }
  return { total: rows.length, today, coupons, used, cost, byPrize: by, blocked: q.all('SELECT phone, note, created_at FROM wheel_blocked ORDER BY created_at DESC') };
}

export function recentSpins({ limit = 60, phone = '' } = {}) {
  const ph = cleanPhone(phone).replace(/[^\d]/g, '');
  const lim = Math.min(200, Math.max(1, Number(limit) || 60));
  const items = q.all(`SELECT s.id, s.phone, s.prize_key, s.label, s.code, s.day, s.ip, s.voided, s.created_at,
      (SELECT active FROM platform_coupons c WHERE c.code=s.code) AS coupon_active,
      (SELECT usage_count FROM platform_coupons c WHERE c.code=s.code) AS usage_count,
      (SELECT ends_at FROM platform_coupons c WHERE c.code=s.code) AS ends_at
    FROM wheel_spins s ${ph ? 'WHERE s.phone LIKE ?' : ''} ORDER BY s.id DESC LIMIT ?`, ph ? [`%${ph}%`, lim] : [lim]);
  return items.map((s) => ({ ...s, voided: !!s.voided, coupon_active: s.coupon_active == null ? null : !!s.coupon_active }));
}

/** Cancel a prize coupon that has not been used yet (a used one stays — it is already on an order). */
export function voidSpin(id) {
  const s = q.get('SELECT * FROM wheel_spins WHERE id=?', [id]);
  if (!s) return { notFound: true };
  if (!s.code) return { errors: { code: 'no_coupon' } };
  const c = q.get('SELECT id, usage_count FROM platform_coupons WHERE code=?', [s.code]);
  if (c && c.usage_count > 0) return { errors: { code: 'already_used' } };
  if (c) update('platform_coupons', c.id, { active: 0 });
  q.run('UPDATE wheel_spins SET voided=1 WHERE id=?', [id]);
  return { ok: true };
}

/** Let this number spin again (support): voids an unused coupon, removes the spin. A used coupon blocks the reset. */
export function resetSpin(id) {
  const s = q.get('SELECT * FROM wheel_spins WHERE id=?', [id]);
  if (!s) return { notFound: true };
  if (s.code) { const v = voidSpin(id); if (v.errors) return v; }
  q.run('DELETE FROM wheel_spins WHERE id=?', [id]);
  return { ok: true };
}

export function blockPhone(phone, note = '') {
  const ph = cleanPhone(phone);
  if (!PHONE.test(ph)) return { errors: { phone: 'phone_invalid' } };
  q.run('INSERT INTO wheel_blocked (phone, note) VALUES (?, ?) ON CONFLICT(phone) DO UPDATE SET note=excluded.note', [ph, String(note || '').slice(0, 120)]);
  return { ok: true, phone: ph };
}
export const unblockPhone = (phone) => { q.run('DELETE FROM wheel_blocked WHERE phone=?', [cleanPhone(phone)]); return { ok: true }; };

/** Real numbers for the admin's cost calculator: Twist's commission rates (a platform coupon is paid by Twist out of this commission) and last-30-days averages. */
export function wheelEconomics() {
  let defaultRate = 8; let subscribedRate = null;
  try { ({ defaultRate, subscribedRate } = commissionSettings()); } catch { /* keep the defaults */ }
  const o = q.get("SELECT COUNT(*) AS n, AVG(subtotal) AS a FROM orders WHERE status<>'cancelled' AND created_at >= datetime('now','-30 day')") || {};
  const sh = q.val("SELECT AVG(shipping) FROM orders WHERE status<>'cancelled' AND shipping>0 AND created_at >= datetime('now','-30 day')");
  let overrides = []; // shops with their own rate (set per shop by admin): they win over the default and the subscribed rate
  try { overrides = q.all('SELECT commission_rate_override AS rate, COUNT(*) AS n FROM stores WHERE commission_rate_override IS NOT NULL GROUP BY commission_rate_override ORDER BY rate'); } catch { /* no stores table */ }
  return { rates: { defaultRate, subscribedRate }, overrides, avgOrder: o.n >= 5 && o.a ? Math.round(o.a) : null, avgShipping: sh ? Math.round(sh) : null, orders30: o.n || 0 };
}
