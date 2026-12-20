/**
 * Firebase Cloud Messaging for the two Twist apps (store owner + shopper).
 * Needs the service account key: env FIREBASE_SERVICE_ACCOUNT_JSON (the JSON as one string), or the file named in
 * FIREBASE_SERVICE_ACCOUNT_FILE, or server/secrets/firebase-service-account.json (git-ignored).
 * Without it nothing is sent and nothing breaks: the rest of the server keeps working.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeApp, cert, getApps, getApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { q } from '../db/index.js';

q.run(`CREATE TABLE IF NOT EXISTS fcm_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  audience TEXT NOT NULL,
  store_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
q.run(`CREATE TABLE IF NOT EXISTS fcm_order_links (
  track_token TEXT NOT NULL,
  token TEXT NOT NULL,
  PRIMARY KEY (track_token, token)
)`);

let messaging = null;
let warned = false;
function fcm() {
  if (messaging) return messaging;
  let raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    const file = process.env.FIREBASE_SERVICE_ACCOUNT_FILE || fileURLToPath(new URL('../../secrets/firebase-service-account.json', import.meta.url));
    try { if (existsSync(file)) raw = readFileSync(file, 'utf8'); } catch (e) { console.error(`[fcm] cannot read ${file}: ${e.message}`); }
  }
  if (!raw) {
    if (!warned) { console.warn('[fcm] no Firebase service account key found: app notifications are off'); warned = true; }
    return null;
  }
  try {
    const app = getApps().length ? getApp() : initializeApp({ credential: cert(JSON.parse(raw)) });
    messaging = getMessaging(app);
    return messaging;
  } catch (e) {
    console.error(`[fcm] ${e.message}`);
    return null;
  }
}

/** Tokens FCM says are dead (app uninstalled, token rotated): drop them so we stop sending to them. */
const DEAD = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

async function sendTo(tokens, { title, body = '', url = '/', tag = '' }) {
  const m = fcm();
  if (!m || !tokens.length) return;
  for (let i = 0; i < tokens.length; i += 500) { // FCM takes up to 500 tokens per call
    const chunk = tokens.slice(i, i + 500);
    try {
      const res = await m.sendEachForMulticast({
        tokens: chunk,
        notification: { title, body },
        data: { url: String(url), tag: String(tag) },
        android: { priority: 'high' },
        apns: { payload: { aps: { sound: 'default' } } },
      });
      res.responses.forEach((r, idx) => {
        if (!r.success && DEAD.has(r.error?.code)) q.run('DELETE FROM fcm_devices WHERE token=?', [chunk[idx]]);
      });
    } catch (e) {
      console.error(`[fcm] ${e.message}`);
    }
  }
}

/** Store owner's device: new orders and reservations for that store. */
export function registerOwnerDevice(token, storeId) {
  q.run(`INSERT INTO fcm_devices (token, audience, store_id, updated_at) VALUES (?,?,?,datetime('now'))
    ON CONFLICT(token) DO UPDATE SET audience=excluded.audience, store_id=excluded.store_id, updated_at=excluded.updated_at`, [token, 'owner', storeId]);
}

/** Shopper's device, linked to the orders placed on it. Returns how many orders were linked. */
export function registerShopperDevice(token, trackTokens) {
  q.run(`INSERT INTO fcm_devices (token, audience, store_id, updated_at) VALUES (?,?,NULL,datetime('now'))
    ON CONFLICT(token) DO UPDATE SET audience=excluded.audience, store_id=NULL, updated_at=excluded.updated_at`, [token, 'shopper']);
  q.run('DELETE FROM fcm_order_links WHERE token=?', [token]);
  const known = trackTokens.length
    ? q.all(`SELECT track_token FROM orders WHERE track_token IN (${trackTokens.map(() => '?').join(',')})`, trackTokens).map((r) => r.track_token)
    : [];
  for (const t of known) q.run('INSERT OR IGNORE INTO fcm_order_links (track_token, token) VALUES (?,?)', [t, token]);
  return known.length;
}

/** Every owner device of a store. Fire-and-forget: never throws into the caller. */
export function notifyStoreFcm(storeId, payload) {
  try {
    const tokens = q.all("SELECT token FROM fcm_devices WHERE audience='owner' AND store_id=?", [storeId]).map((r) => r.token);
    sendTo(tokens, payload).catch(() => {});
  } catch (e) { console.error(`[fcm] ${e.message}`); }
}

/** The devices that placed this order (guest or account). Fire-and-forget. */
export function notifyOrderFcm(trackToken, payload) {
  try {
    if (!trackToken) return;
    const tokens = q.all('SELECT token FROM fcm_order_links WHERE track_token=?', [trackToken]).map((r) => r.token);
    sendTo(tokens, payload).catch(() => {});
  } catch (e) { console.error(`[fcm] ${e.message}`); }
}

/** Platform admin's phone: team alerts (new orders, late orders, new stores, server health). */
export function registerAdminDevice(token) {
  q.run(`INSERT INTO fcm_devices (token, audience, store_id, updated_at) VALUES (?,?,NULL,datetime('now'))
    ON CONFLICT(token) DO UPDATE SET audience=excluded.audience, store_id=NULL, updated_at=excluded.updated_at`, [token, 'admin']);
}

/** Signed out of the admin app: stop alerts to that phone. */
export function removeAdminDevice(token) {
  q.run("DELETE FROM fcm_devices WHERE token=? AND audience='admin'", [token]);
}

/** Every admin device. Fire-and-forget: never throws into the caller. */
export function notifyAdminFcm(payload) {
  try {
    const tokens = q.all("SELECT token FROM fcm_devices WHERE audience='admin'").map((r) => r.token);
    sendTo(tokens, payload).catch(() => {});
  } catch (e) { console.error(`[fcm] ${e.message}`); }
}
