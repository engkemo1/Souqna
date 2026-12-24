/**
 * «إيقاف الرسايل»: a shopper (by account or by phone) who asked not to get marketing messages (offers, cart reminders).
 * Order updates are never blocked. Set from the account page, the phone app, or by replying «إيقاف» / STOP on WhatsApp.
 */
import { q, db } from '../db/index.js';

db.exec(`CREATE TABLE IF NOT EXISTS marketing_optout (k TEXT PRIMARY KEY, at TEXT NOT NULL DEFAULT (datetime('now')));`);

const last10 = (p) => String(p || '').replace(/\D/g, '').slice(-10);
const keys = ({ phone, buyerId } = {}) => [last10(phone).length === 10 ? `p:${last10(phone)}` : null, buyerId ? `b:${buyerId}` : null].filter(Boolean);

/** True when this phone and/or account asked to stop marketing messages. */
export function isOptedOut(who) {
  const ks = keys(who);
  if (!ks.length) return false;
  return !!q.get(`SELECT 1 AS x FROM marketing_optout WHERE k IN (${ks.map(() => '?').join(',')})`, ks);
}
export function setOptOut(who, off = true) {
  for (const k of keys(who)) {
    if (off) db.prepare('INSERT OR IGNORE INTO marketing_optout (k) VALUES (?)').run(k);
    else db.prepare('DELETE FROM marketing_optout WHERE k=?').run(k);
  }
}
const STOP = /^\s*(stop|unsubscribe|إيقاف|ايقاف|وقف|وقّف|الغاء|إلغاء|الغاء الاشتراك|إلغاء الاشتراك|مش عايز|بلاش رسايل)\s*[.!؟?]*\s*$/i;
/** Matches a WhatsApp reply that is only a stop word. */
export const isStopText = (t) => STOP.test(String(t || ''));
