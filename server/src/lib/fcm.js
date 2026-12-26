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
try { q.run('ALTER TABLE fcm_devices ADD COLUMN buyer_id INTEGER'); } catch { /* already there */ }
try { q.run('ALTER TABLE fcm_devices ADD COLUMN user_id INTEGER'); } catch { /* already there */ } // who signed in on an owner-app phone (owner or staff)
q.run(`CREATE TABLE IF NOT EXISTS fcm_order_links (
  track_token TEXT NOT NULL,
  token TEXT NOT NULL,
  PRIMARY KEY (track_token, token)
)`);

q.run(`CREATE TABLE IF NOT EXISTS app_inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  audience TEXT NOT NULL,
  store_id INTEGER,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
q.run('CREATE INDEX IF NOT EXISTS idx_app_inbox ON app_inbox(audience, store_id, id)');

/** The notification list inside the owner / admin app: kept even when the phone push never arrives. Never throws. */
function inboxAdd(audience, storeId, { title, body = '', url = '' }) {
  try {
    q.run('INSERT INTO app_inbox (audience, store_id, title, body, url) VALUES (?,?,?,?,?)', [audience, storeId ?? null, String(title || '').slice(0, 160), String(body || '').slice(0, 500), String(url || '').slice(0, 300)]);
    q.run('DELETE FROM app_inbox WHERE audience=? AND COALESCE(store_id,0)=COALESCE(?,0) AND id NOT IN (SELECT id FROM app_inbox WHERE audience=? AND COALESCE(store_id,0)=COALESCE(?,0) ORDER BY id DESC LIMIT 200)', [audience, storeId ?? null, audience, storeId ?? null]);
  } catch (e) { console.error(`[inbox] ${e.message}`); }
}
export function inboxList(audience, storeId) {
  const items = q.all('SELECT id, title, body, url, read, created_at AS createdAt FROM app_inbox WHERE audience=? AND COALESCE(store_id,0)=COALESCE(?,0) ORDER BY id DESC LIMIT 100', [audience, storeId ?? null]);
  const unread = q.val('SELECT COUNT(*) FROM app_inbox WHERE audience=? AND COALESCE(store_id,0)=COALESCE(?,0) AND read=0', [audience, storeId ?? null]) || 0;
  return { items, unread };
}
export function inboxMarkRead(audience, storeId) {
  q.run('UPDATE app_inbox SET read=1 WHERE audience=? AND COALESCE(store_id,0)=COALESCE(?,0)', [audience, storeId ?? null]);
}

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

/** Two sounds: a calm one for shoppers, a clearer ding-dong for shops and the Twist team (files live in the apps: res/raw, ios). */
const SOUND = {
  customer: { channelId: 'twist_soft_v1', sound: 'twist_soft', file: 'twist_soft.wav', vibrate: [0, 120, 80, 120] },
  team: { channelId: 'twist_team_v2', sound: 'twist_alert', file: 'twist_alert.wav', vibrate: [0, 160, 90, 160] },
};

async function sendTo(tokens, { title, body = '', url = '/', tag = '' }, kind = 'team', app = '') {
  const snd = SOUND[kind] || SOUND.team;
  const m = fcm();
  if (!m || !tokens.length) return;
  for (let i = 0; i < tokens.length; i += 500) { // FCM takes up to 500 tokens per call
    const chunk = tokens.slice(i, i + 500);
    try {
      const res = await m.sendEachForMulticast({
        tokens: chunk,
        notification: { title, body },
        data: { url: String(url), tag: String(tag), app: String(app) }, // `app` tells a phone which of our apps this alert is for
        android: { priority: 'high', notification: { channelId: snd.channelId, sound: snd.sound, defaultVibrateTimings: false, vibrateTimingsMillis: snd.vibrate } },
        apns: { payload: { aps: { sound: snd.file } } }, // the file ships inside the iOS app; without it iOS plays its default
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
export function registerOwnerDevice(token, storeId, userId = null) {
  q.run(`INSERT INTO fcm_devices (token, audience, store_id, user_id, updated_at) VALUES (?,?,?,?,datetime('now'))
    ON CONFLICT(token) DO UPDATE SET audience=excluded.audience, store_id=excluded.store_id, user_id=excluded.user_id, updated_at=excluded.updated_at`, [token, 'owner', storeId, userId]);
}

/** The person signed out of the shop app: this phone stops getting the shop's alerts. */
export function removeOwnerDevice(token, userId) {
  q.run("DELETE FROM fcm_devices WHERE token=? AND audience='owner' AND user_id=?", [token, userId]);
}

/** Shopper's device, linked to the orders placed on it. Returns how many orders were linked. */
export function registerShopperDevice(token, trackTokens, buyerId = null) {
  q.run(`INSERT INTO fcm_devices (token, audience, store_id, buyer_id, updated_at) VALUES (?,?,NULL,?,datetime('now'))
    ON CONFLICT(token) DO UPDATE SET audience=excluded.audience, store_id=NULL, user_id=NULL, buyer_id=excluded.buyer_id, updated_at=excluded.updated_at`, [token, 'shopper', buyerId]);
  q.run('DELETE FROM fcm_order_links WHERE token=?', [token]);
  const known = trackTokens.length
    ? q.all(`SELECT track_token FROM orders WHERE track_token IN (${trackTokens.map(() => '?').join(',')})`, trackTokens).map((r) => r.track_token)
    : [];
  for (const t of known) q.run('INSERT OR IGNORE INTO fcm_order_links (track_token, token) VALUES (?,?)', [t, token]);
  return known.length;
}

/** Every owner device of a store. Fire-and-forget: never throws into the caller. */
export function notifyStoreFcm(storeId, payload) {
  inboxAdd('owner', storeId, payload);
  try {
    const tokens = q.all("SELECT token FROM fcm_devices WHERE audience='owner' AND store_id=?", [storeId]).map((r) => r.token);
    sendTo(tokens, { ...payload, title: `محلك · ${payload.title}` }, 'team', 'owner').catch(() => {}); // prefixed so it is never mistaken for the platform admin's copy of the same order
  } catch (e) { console.error(`[fcm] ${e.message}`); }
}

/** The devices that placed this order (guest or account). Fire-and-forget. */
export function notifyOrderFcm(trackToken, payload, buyerId = null) {
  try {
    if (!trackToken) return;
    const tokens = [...new Set([
      ...q.all('SELECT token FROM fcm_order_links WHERE track_token=?', [trackToken]).map((r) => r.token),
      ...(buyerId ? q.all("SELECT token FROM fcm_devices WHERE audience='shopper' AND buyer_id=?", [buyerId]).map((r) => r.token) : []),
    ])];
    sendTo(tokens, payload, 'customer').catch(() => {});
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
  inboxAdd('admin', null, payload);
  try {
    const tokens = q.all("SELECT token FROM fcm_devices WHERE audience='admin'").map((r) => r.token);
    sendTo(tokens, { ...payload, title: `أدمن تويست · ${payload.title}` }, 'team', 'admin').catch(() => {});
  } catch (e) { console.error(`[fcm] ${e.message}`); }
}

/** A signed-in shopper's phones: the devices that placed any of the shopper's orders. Fire-and-forget. */
export function notifyBuyerFcm(buyerId, payload) {
  try {
    const tokens = [...new Set([
      ...q.all("SELECT token FROM fcm_devices WHERE audience='shopper' AND buyer_id=?", [buyerId]).map((r) => r.token), // phones signed in to the account
      ...q.all('SELECT DISTINCT l.token FROM fcm_order_links l JOIN orders o ON o.track_token=l.track_token WHERE o.buyer_id=?', [buyerId]).map((r) => r.token), // phones that placed its orders
    ])];
    sendTo(tokens, payload, 'customer').catch(() => {});
  } catch (e) { console.error(`[fcm] ${e.message}`); }
}

/** For the admin broadcast centre: send to an explicit list of phones. kind = 'customer' | 'team'. */
export function fcmSend(tokens, payload, kind = 'customer') {
  const list = [...new Set(tokens)].filter(Boolean);
  if (list.length) sendTo(list, payload, kind).catch(() => {});
  return list.length;
}
/** Every shopper phone that has the app (signed in or not). */
export function fcmAllShopperTokens() {
  return q.all("SELECT token FROM fcm_devices WHERE audience='shopper'").map((r) => r.token);
}
/** The phones of these accounts (signed in on them, or they placed the account's orders). */
export function fcmTokensForBuyers(ids) {
  const out = new Set();
  for (const id of ids) {
    for (const r of q.all("SELECT token FROM fcm_devices WHERE audience='shopper' AND buyer_id=?", [id])) out.add(r.token);
    for (const r of q.all('SELECT DISTINCT l.token FROM fcm_order_links l JOIN orders o ON o.track_token=l.track_token WHERE o.buyer_id=?', [id])) out.add(r.token);
  }
  return [...out];
}
/** Phones of a store's owners (for the estimate only). */
export const fcmStoreDeviceCount = (storeIds) => storeIds.length ? q.val(`SELECT COUNT(*) FROM fcm_devices WHERE audience='owner' AND store_id IN (${storeIds.map(() => '?').join(',')})`, storeIds) || 0 : 0;
