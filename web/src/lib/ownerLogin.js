import { cleanPhone, isEgMobile } from './phone.js';

/*
 * The name a shop signs in with, as people really type it:
 *   store-name            → store-name@twist.com
 *   ٠١٠١٢٣٤٥٦٧٨ / +20 101… → 01012345678@twist.com
 *   Me@Gmail.com          → me@gmail.com
 * Returns { email } or { problem: 'empty' | 'phone' | 'format' }.
 */
export function readLoginName(value) {
  const raw = String(value || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim(); // copied from WhatsApp: invisible direction marks
  if (!raw || raw === '@twist.com') return { problem: 'empty', phone: false };
  const bare = raw.replace(/@twist\.com$/i, '');
  if (/^[+\d٠-٩۰-۹\s()-]{8,}$/.test(bare)) return isEgMobile(bare) ? { email: `${cleanPhone(bare)}@twist.com`, phone: true } : { problem: 'phone', phone: true };
  const name = bare.includes('@') ? bare : raw; // «me@gmail.com@twist.com»
  const email = (name.includes('@') ? name : `${name}@twist.com`).toLowerCase();
  if (/[^\x21-\x7e]/.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { problem: 'format', phone: false };
  return { email, phone: false };
}

/** Where to go after signing in: a page of the shop panel only, never another site or back to the sign-in page. */
export function safeNext(next) {
  const n = String(next || '');
  return /^\/(dashboard|pos)(?=[/?#]|$)/.test(n) ? n : '/dashboard';
}

const LAST = 'souqna.lastLogin';
export const lastLogin = {
  get() { try { return localStorage.getItem(LAST) || ''; } catch { return ''; } },
  set(v) { try { localStorage.setItem(LAST, v.replace(/@twist\.com$/, '')); } catch { /* private mode */ } },
};

/** Password typed with the Arabic keyboard on: the most common reason a correct password is refused. */
export const hasArabic = (v) => /[\u0600-\u06ff]/.test(String(v || ''));
