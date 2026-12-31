/**
 * «نسيت الباسورد» for a shop: a code goes to the shop owner's own WhatsApp, and with it a new password is set. Nobody at Twist has to send a link.
 * The code never goes to a number typed on the page:
 *   - a shop that signed up with its mobile (0101…@twist.com) → that same mobile;
 *   - any other shop → the number the shop is registered with, and not for 3 days after that number was changed, so whoever changed it from an
 *     open panel cannot take the account with it.
 * Staff accounts have no number: the shop owner gives them a new password from «الموظفين».
 */
import crypto from 'node:crypto';
import { q, db } from '../db/index.js';
import { config } from '../config.js';
import { AppError } from './errors.js';
import { normPhone } from './phone.js';
import { sendAuthCode, waAuthReady } from './wa.js';

db.exec(`CREATE TABLE IF NOT EXISTS owner_resets (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, sent_at INTEGER NOT NULL
)`);
try { db.exec('ALTER TABLE stores ADD COLUMN phone_changed_at TEXT'); } catch { /* already there */ }

const TTL = 10 * 60e3; const RESEND = 60e3; const TRIES = 5; const HOLD_DAYS = 3;
const mobile = (v) => { const p = normPhone(v); return /^01[0125]\d{8}$/.test(p) ? p : null; };
const hash = (userId, code) => crypto.createHmac('sha256', config.jwtSecret).update(`owner-reset:${userId}:${code}`).digest('hex');
/** The team has to help with this one: the apps show «كلّمنا واتساب». */
const askTwist = (message) => new AppError(409, 'reset_ask_twist', message);

/** What was typed: the sign-in email, or the shop's mobile (also when the account itself was made with an email). */
export function findOwner(login) {
  const user = q.get('SELECT * FROM users WHERE lower(email)=?', [login]);
  if (user) return user;
  const phone = /^(01[0125]\d{8})@twist\.com$/.exec(login)?.[1]; if (!phone) return null;
  const rows = q.all("SELECT DISTINCT u.* FROM stores s JOIN users u ON u.id=s.owner_id WHERE s.phone=? OR s.whatsapp=?", [phone, phone]);
  return rows.length === 1 ? rows[0] : null; // the same number on two shops: we cannot know which one
}

function numberOf(user) {
  if (user.role === 'disabled') throw new AppError(403, 'account_disabled', 'This account is disabled. Contact Twist.');
  if (user.role === 'demo') throw new AppError(403, 'demo_readonly', 'This is a demo store — changes are disabled.');
  const store = q.get('SELECT phone, whatsapp, phone_changed_at FROM stores WHERE owner_id=? ORDER BY id LIMIT 1', [user.id]);
  if (!store) {
    if (q.get('SELECT 1 AS x FROM store_staff WHERE user_id=?', [user.id])) throw new AppError(409, 'reset_ask_owner', 'Ask the shop owner for a new password.');
    throw new AppError(404, 'no_account', 'No shop with this email or number.');
  }
  const own = mobile(String(user.email).replace(/@twist\.com$/i, '')); if (own) return own;
  if (store.phone_changed_at && Date.now() - Date.parse(store.phone_changed_at) < HOLD_DAYS * 864e5) throw askTwist('The shop number was changed a short while ago.');
  const p = mobile(store.phone) || mobile(store.whatsapp); if (!p) throw askTwist('No mobile number is saved for this shop.');
  return p;
}

export async function sendResetCode(login) {
  const user = findOwner(login); if (!user) throw new AppError(404, 'no_account', 'No shop with this email or number.');
  const phone = numberOf(user);
  if (!waAuthReady()) throw askTwist('WhatsApp codes are not available right now.');
  const now = Date.now(); const prev = q.get('SELECT sent_at FROM owner_resets WHERE user_id=?', [user.id]);
  if (prev && now - prev.sent_at < RESEND) throw new AppError(429, 'otp_wait', 'Please wait a little before asking for a new code.', { wait: Math.ceil((RESEND - (now - prev.sent_at)) / 1000) });
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  try { await sendAuthCode(phone, code); } catch (e) { console.error(`[owner reset] code for user ${user.id} failed: ${e.message}`); throw askTwist('We could not send the code on WhatsApp.'); }
  q.run('INSERT INTO owner_resets (user_id, code_hash, expires_at, tries, sent_at) VALUES (?,?,?,0,?) ON CONFLICT(user_id) DO UPDATE SET code_hash=excluded.code_hash, expires_at=excluded.expires_at, tries=0, sent_at=excluded.sent_at', [user.id, hash(user.id, code), now + TTL, now]);
  return { sent: true, to: phone.slice(-3), resendIn: RESEND / 1000 };
}

/** The account the code belongs to. A right code works once; five wrong ones end it. */
export function takeResetCode(login, code) {
  const user = findOwner(login); const row = user && q.get('SELECT * FROM owner_resets WHERE user_id=?', [user.id]);
  if (!row || row.expires_at < Date.now()) throw new AppError(400, 'otp_expired', 'The code expired. Ask for a new one.');
  numberOf(user); // switched off, or its number changed, since the code was sent
  if (row.tries >= TRIES) throw new AppError(429, 'otp_locked', 'Too many wrong codes. Ask for a new one.');
  if (!crypto.timingSafeEqual(Buffer.from(hash(user.id, code)), Buffer.from(row.code_hash))) {
    q.run('UPDATE owner_resets SET tries=tries+1 WHERE user_id=?', [user.id]);
    throw new AppError(400, 'otp_wrong', 'The code is not correct.');
  }
  q.run('DELETE FROM owner_resets WHERE user_id=?', [user.id]);
  return user;
}
