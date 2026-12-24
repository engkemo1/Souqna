/**
 * WhatsApp Cloud API webhook.
 *  GET  /api/wa/webhook  Meta's one-time verification (hub.challenge echo).
 *  POST /api/wa/webhook  Incoming messages / delivery statuses. Answers 200 at once, then handles each message.
 */
import { Router } from 'express';
import { config } from '../config.js';
import { q } from '../db/index.js';
import { validSignature } from '../lib/wa.js';
import { recordWaStatus } from '../lib/wa-cost.js';
import { setOptOut, isStopText } from '../lib/optout.js';

const r = Router();
const handlers = [];
// Everything here is dormant until WA_ENABLED=1.
r.use((_req, res, next) => (config.wa.enabled ? next() : res.sendStatus(404)));
/** Features plug in here: fn(message, contact) — runs once per new inbound message. */
export const onWhatsAppMessage = (fn) => handlers.push(fn);
// A reply that is only «إيقاف» / STOP: no more marketing messages to that number (order updates keep coming).
handlers.push((m) => { if (m.type === 'text' && isStopText(m.text?.body)) setOptOut({ phone: m.from }); });

r.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  if (mode === 'subscribe' && config.wa.verifyToken && token === config.wa.verifyToken) return res.type('text/plain').send(String(req.query['hub.challenge'] || ''));
  return res.sendStatus(403);
});

r.post('/webhook', (req, res) => {
  if (!validSignature(req.rawBody, req.get('x-hub-signature-256'))) {
    console.warn('[wa] webhook rejected: bad/missing x-hub-signature-256 (WA_APP_SECRET must equal the Meta App Secret)');
    return res.sendStatus(401);
  }
  console.log(`[wa] webhook in: ${(Array.isArray(req.body?.entry) ? req.body.entry : []).flatMap((e) => (e.changes || []).map((c) => c.field)).join(',') || 'empty'}`);
  res.sendStatus(200);
  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
  for (const entry of entries) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      if (v.metadata?.phone_number_id && config.wa.phoneId && v.metadata.phone_number_id !== config.wa.phoneId) continue;
      for (const st of v.statuses || []) recordWaStatus(st); // delivery receipts carry the pricing category (cost tracking)
      for (const m of v.messages || []) {
        const contact = (v.contacts || []).find((c) => c.wa_id === m.from) || null;
        const body = m.text?.body || m.image?.caption || m.button?.text || m.interactive?.button_reply?.title || null;
        // Meta retries deliveries: handle each message id once.
        const fresh = q.run('INSERT OR IGNORE INTO wa_inbound (id, from_wa, type, body) VALUES (?,?,?,?)', [m.id, m.from, m.type, body ? String(body).slice(0, 1000) : null]);
        if (!fresh.changes) continue;
        for (const fn of handlers) Promise.resolve().then(() => fn(m, contact)).catch((e) => console.error(`[wa] handler failed: ${e.message}`));
      }
    }
  }
});

export default r;
