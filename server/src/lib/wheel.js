/**
 * Spin-the-wheel — an OPTIONAL, honest prize wheel (the opposite of a forced one):
 *  - OFF unless WHEEL=1 (so it can be deployed first and switched on later).
 *  - One spin per mobile number, ever. The visitor chooses to spin; nothing blocks shopping.
 *  - Prizes are real, single-use platform coupons with their conditions printed before the spin (min order, cap, expiry).
 *  - Every prize has a DAILY cap, so the cost can never run away; a capped prize silently drops out of the draw.
 *  - The draw happens on the server (crypto random); the page only animates the result it is given.
 * Coupons are the platform's (platform_coupons), valid at any store, and are charged to the platform like the other platform coupons.
 */
import crypto from 'node:crypto';
import { q, tx, insert, db } from '../db/index.js';
import { AppError } from './errors.js';
import { checkRateLimit } from './rate-limit.js';
import { cairoNow } from './sameDay.js';

db.exec(`CREATE TABLE IF NOT EXISTS wheel_spins (
  id INTEGER PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  prize_key TEXT NOT NULL,
  label TEXT NOT NULL,
  code TEXT,
  day TEXT NOT NULL,
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_wheel_day ON wheel_spins(day, prize_key);`);
try { db.exec('ALTER TABLE wheel_spins ADD COLUMN ip TEXT'); } catch { /* column already there */ }
db.exec('CREATE INDEX IF NOT EXISTS idx_wheel_ip ON wheel_spins(ip, day)');

/** Spins per connection per Cairo day. High on purpose: mobile carriers put many real customers behind one IP. */
const IP_DAILY_MAX = 20;

export const wheelOn = () => process.env.WHEEL === '1';

/** weight = relative chance; daily = max coupons of this kind handed out per Cairo day (null = unlimited, only for «no prize»). */
export const PRIZES = [
  { key: 'p2',   type: 'percentage',    value: 2,  max_discount: 20, min_subtotal: 300, weight: 32, daily: 100, days: 7 },
  { key: 'p5',   type: 'percentage',    value: 5,  max_discount: 40, min_subtotal: 500, weight: 18, daily: 40,  days: 7 },
  { key: 'p10',  type: 'percentage',    value: 10, max_discount: 60, min_subtotal: 800, weight: 4,  daily: 8,   days: 7 },
  { key: 'ship', type: 'free_shipping', value: 0,  max_discount: null, min_subtotal: 500, weight: 22, daily: 40, days: 7 },
  { key: 'none', type: 'none',          value: 0,  max_discount: null, min_subtotal: 0,   weight: 24, daily: null, days: 0 },
];

const AR = (n) => Number(n).toLocaleString('ar-EG');
const EN = (n) => Number(n).toLocaleString('en-US');

/** What the visitor reads about a prize, before and after the spin. */
export function prizeText(p) {
  if (p.type === 'none') return { label: 'حظ أفضل المرة الجاية', conditions: 'مفيش جايزة المرة دي، ولسه تقدر تتسوق وتستفيد من عروض المحلات.' };
  const label = p.type === 'free_shipping' ? 'شحن مجاني' : `خصم ${AR(p.value)}٪`;
  const parts = [];
  if (p.min_subtotal > 0) parts.push(`للطلبات من ${AR(p.min_subtotal)} ج.م`);
  if (p.type === 'percentage' && p.max_discount) parts.push(`بحد أقصى خصم ${AR(p.max_discount)} ج.م`);
  parts.push('استخدام واحد', `صالح ${AR(p.days)} أيام`);
  return { label, conditions: parts.join(' · ') };
}

export function wheelConfig() {
  return { enabled: wheelOn(), prizes: PRIZES.map((p) => ({ key: p.key, ...prizeText(p) })) };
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

/** Weighted pick among the prizes still within today's cap. `rand` (0..1) is injectable for tests. */
export function pickPrize(todayCounts, rand = () => crypto.randomInt(0, 1e9) / 1e9) {
  const pool = PRIZES.filter((p) => p.daily == null || (todayCounts[p.key] || 0) < p.daily);
  const total = pool.reduce((s, p) => s + p.weight, 0);
  let x = rand() * total;
  for (const p of pool) { x -= p.weight; if (x < 0) return p; }
  return pool[pool.length - 1];
}

/**
 * The visitor's one spin. Returns { already: true } if this number spun before (the code is shown only once, on the first spin).
 * Throws 404 wheel_off / 422 phone_invalid / 429 rate_limited.
 */
export function spinWheel(phone, { ip = '', rand } = {}) {
  if (!wheelOn()) throw new AppError(404, 'wheel_off', 'The wheel is not available right now.');
  phone = cleanPhone(phone);
  if (!PHONE.test(phone)) throw new AppError(422, 'phone_invalid', 'Enter a valid Egyptian mobile number.');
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
        code, type: p.type, value: p.type === 'free_shipping' ? 0 : p.value, max_discount: p.max_discount, min_subtotal: p.min_subtotal,
        first_order_only: 0, per_phone_limit: 1, title_ar: `جايزة العجلة: ${text.label}`, title_en: `Wheel prize: ${p.type === 'free_shipping' ? 'Free shipping' : `${EN(p.value)}% off`}`,
        starts_at: null, ends_at: dayStr(p.days), usage_limit: 1, promoted: 0, active: 1,
      });
    }
    insert('wheel_spins', { phone, prize_key: p.key, label: text.label, code, day, ip: ip || null });
    return { already: false, prize: { key: p.key, label: text.label, conditions: text.conditions, code, expires: code ? dayStr(p.days) : null } };
  });
}
