/**
 * Live alerts from visitor journeys (shown at the top of admin → رحلة الزوار, and on the team's WhatsApp when the alert channel is set up):
 *  1. a payment / order request failed for a visitor (every new kind of failure), louder when two or more visitors hit the same one;
 *  2. a visitor has been sitting on the checkout page for 2+ minutes with something in the cart.
 * Each alert fires once. WhatsApp is capped (6 an hour, none from 23:00 to 09:00 Cairo) and uses the existing team-alert template.
 * JOURNEY_ALERTS=0 turns everything off · JOURNEY_ALERTS_WA=0 keeps only the in-app list.
 */
import { q, db } from '../db/index.js';
import { cairoNow } from './sameDay.js';

db.exec(`
CREATE TABLE IF NOT EXISTS visit_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, kind TEXT NOT NULL, sid TEXT, text TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_va_ts ON visit_alerts(ts);
`);

const STUCK_MS = 120e3;
const WA_PER_HOUR = 6;
const waSent = [];
let waSender = null; // set lazily; tests can replace it
export const _setWaSender = (fn) => { waSender = fn; waSent.length = 0; lastAlert.clear(); lastWa.clear(); };

async function sendWa(text) {
  try {
    if (process.env.JOURNEY_ALERTS_WA === '0') return false;
    const hour = Number(cairoNow().hm.slice(0, 2));
    if (!waSender && (hour < 9 || hour >= 23)) return false; // night: in-app only (tests inject a sender)
    const now = Date.now();
    while (waSent.length && now - waSent[0] > 3600e3) waSent.shift();
    if (waSent.length >= WA_PER_HOUR) return false;
    if (!waSender) { const m = await import('./whatsapp.js'); waSender = (t) => m.notifyPlatformAlert(t); }
    waSent.push(now);
    waSender(text);
    return true;
  } catch (e) { console.error(`[journey-alert] ${e.message}`); return false; }
}

const short = (sid) => String(q.val('SELECT vid FROM visit_sessions WHERE id=?', [sid]) || sid).slice(0, 4).toUpperCase();
const where = (sid) => { const s = q.get('SELECT declared_place, city, region FROM visit_sessions WHERE id=?', [sid]); return s?.declared_place || [s?.city, s?.region].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join('، ') || 'مكان مجهول'; };

export function addAlert({ kind, sid = null, text, wa = false }) {
  const id = Number(q.run('INSERT INTO visit_alerts (ts, kind, sid, text) VALUES (?,?,?,?)', [new Date().toISOString(), kind, sid, String(text).slice(0, 400)]).lastInsertRowid);
  if (wa) sendWa(`🛎️ ${text}`);
  return id;
}

const lastAlert = new Map(); // payment-failure label → when we last raised it
const lastWa = new Map();
/** Side requests that never block an order (a 502 during a restart must not read as a payment failure). */
const QUIET_ERR = /(final-sale|returning|free-shipping|delivery-areas|cart-check|try-sizes|campaigns)/;
const PAY_ERR = /\/(marketplace\/orders|orders|market\/orders)\b|\/stores\/[^/ ]+\/orders\b|delivery-fee/;

/** Called after every stored beacon. Cheap: only looks at failed requests on the checkout. */
export function afterJourney(sid, events) {
  try {
    if (process.env.JOURNEY_ALERTS === '0') return;
    for (const e of events) {
      if (e.type !== 'api_error' || !e.label) continue;
      if (QUIET_ERR.test(e.label)) continue;
      if (!(PAY_ERR.test(e.label) || /checkout/.test(e.path || ''))) continue;
      const key = e.label.replace(/\d{3,}/g, '#').slice(0, 120);
      const now = Date.now();
      const visitors = q.val("SELECT COUNT(DISTINCT sid) FROM visit_events WHERE type='api_error' AND label=? AND ts >= ?", [e.label, new Date(now - 15 * 60e3).toISOString()]) || 1;
      const fresh = now - (lastAlert.get(key) || 0) > 30 * 60e3;
      if (fresh) {
        lastAlert.set(key, now);
        addAlert({ kind: 'error', sid, text: `فشل في الدفع عند زائر #${short(sid)} (${where(sid)}): ${e.label}` });
      }
      if (visitors >= 2 && now - (lastWa.get(key) || 0) > 30 * 60e3) {
        lastWa.set(key, now);
        addAlert({ kind: 'error_many', sid, text: `${visitors} زوار واجهوا نفس فشل الدفع في آخر ١٥ دقيقة: ${e.label}`, wa: true });
      }
      if (lastAlert.size > 500) lastAlert.clear();
      if (lastWa.size > 500) lastWa.clear();
    }
  } catch (e) { console.error(`[journey-alert] ${e.message}`); }
}

/** Visitors waiting on the checkout page (still active, cart not empty, not ordered) for 2+ minutes. */
export function sweepStuck(nowMs = Date.now()) {
  if (process.env.JOURNEY_ALERTS === '0') return 0;
  const rows = q.all(`SELECT id, vid, cart_value, checkout_at, last_seen FROM visit_sessions
    WHERE checkouts > 0 AND orders = 0 AND checkout_at <= ? AND last_seen >= ? AND last_path LIKE '%checkout%'
      AND COALESCE(alerted,'') NOT LIKE '%stuck%' LIMIT 20`, [new Date(nowMs - STUCK_MS).toISOString(), new Date(nowMs - 10 * 60e3).toISOString()]);
  for (const r of rows) {
    q.run("UPDATE visit_sessions SET alerted = COALESCE(alerted,'') || 'stuck,' WHERE id=?", [r.id]);
    const mins = Math.max(2, Math.round((nowMs - Date.parse(r.checkout_at)) / 60000));
    const val = r.cart_value > 0 ? ` — سلته حوالي ${new Intl.NumberFormat('en-US').format(r.cart_value)} ج.م` : '';
    addAlert({ kind: 'stuck', sid: r.id, text: `زائر #${r.vid.slice(0, 4).toUpperCase()} (${where(r.id)}) واقف في صفحة الدفع من ${mins} دقيقة${val}. ممكن تحتاج تساعده.`, wa: r.cart_value > 0 });
  }
  return rows.length;
}

export function startJourneyAlerts() {
  if (process.env.JOURNEY_ALERTS === '0') return;
  setInterval(() => { try { sweepStuck(); } catch (e) { console.error(`[journey-alert] ${e.message}`); } }, 60e3).unref?.();
}

export function alertsView() {
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const items = q.all('SELECT id, ts, kind, sid, text, seen FROM visit_alerts WHERE ts >= ? ORDER BY id DESC LIMIT 15', [since]);
  return { items, unseen: q.val('SELECT COUNT(*) FROM visit_alerts WHERE ts >= ? AND seen = 0', [since]) || 0 };
}
export const markAlertsSeen = () => q.run('UPDATE visit_alerts SET seen = 1 WHERE seen = 0');
