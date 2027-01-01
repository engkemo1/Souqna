import { Router } from 'express';
import { z } from 'zod';
import { q, insert, tx } from '../db/index.js';
import { h, AppError, notFound } from '../lib/errors.js';
import { signBuyer, requireBuyer, buyerFromReq, isPhoneBlocked } from '../lib/buyers.js';
import { hashPassword, verifyPassword } from '../lib/auth.js';
import { checkRateLimit, recordRateLimitHit, clearRateLimit } from '../lib/rate-limit.js';
import { googleReady, verifyGoogleCredential } from '../lib/google.js';
import { vapidPublicKey } from '../lib/push.js';
import { mediaMap } from '../lib/media.js';
import { bi, serializeCards } from '../lib/serialize.js';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { waAuthReady, sendAuthCode } from '../lib/wa.js';
import { saveSnapshot, clearSnapshot } from '../lib/abandoned.js';
import { isOptedOut, setOptOut } from '../lib/optout.js';
import { normPhone, latinDigits } from '../lib/phone.js';

const r = Router();

function throttle(key, max = 10) {
  checkRateLimit(`buyer:${key}`, { max, windowMs: 10 * 60e3 });
}
const blockedErr = () => new AppError(403, 'customer_blocked', 'This account cannot sign in. Please contact Twist support on WhatsApp.');
const phoneSchema = z.string().trim().transform(normPhone).refine((p) => /^01[0-9]{9}$/.test(p), 'phone_invalid');
// Accounts made with Google start without a phone: the phone column holds a placeholder "g_<google id>" until a WhatsApp code proves a real number.
const noPhone = (p) => String(p || '').startsWith('g_');
/** Move everything a Google-made account owns onto the shopper's existing phone account, then drop the empty Google account.
 *  Used when someone signed in with Google and then proved (by WhatsApp code) a number that already has an account. */
function mergeInto(fromId, toId, google) {
  tx(() => {
    q.run('UPDATE orders SET buyer_id=? WHERE buyer_id=?', [toId, fromId]);
    q.run('UPDATE buyer_notifications SET buyer_id=? WHERE buyer_id=?', [toId, fromId]);
    q.run('UPDATE buyer_push SET buyer_id=? WHERE buyer_id=?', [toId, fromId]);
    q.run('UPDATE buyer_stylist_chats SET buyer_id=? WHERE buyer_id=?', [toId, fromId]);
    q.run('UPDATE buyer_addresses SET buyer_id=?, is_default=0 WHERE buyer_id=?', [toId, fromId]);
    q.run('UPDATE OR IGNORE buyer_watches SET buyer_id=? WHERE buyer_id=?', [toId, fromId]); // already watched on both: keep one
    q.run('UPDATE OR IGNORE buyer_follows SET buyer_id=? WHERE buyer_id=?', [toId, fromId]);
    q.run('DELETE FROM buyer_watches WHERE buyer_id=?', [fromId]); // leftovers were duplicates
    q.run('DELETE FROM buyer_follows WHERE buyer_id=?', [fromId]);
    q.run('DELETE FROM buyers WHERE id=?', [fromId]);
    if (google?.sub) q.run('UPDATE buyers SET google_sub=?, email=COALESCE(email, ?) WHERE id=?', [google.sub, google.email || null, toId]);
  });
}
const out = (b) => ({ id: b.id, name: b.name, phone: noPhone(b.phone) ? '' : b.phone, hasPhone: !noPhone(b.phone), phoneVerified: !!b.phone_verified, ...(b.email !== undefined ? { email: b.email || '' } : {}) });
const unread = (id) => q.val('SELECT COUNT(*) FROM buyer_notifications WHERE buyer_id=? AND read=0', [id]);

r.post('/register', h(async (req, res) => {
  const b = z.object({ name: z.string().trim().min(2, 'required').max(60), phone: phoneSchema, password: z.string().min(6, 'password_short').max(100) }).parse(req.body);
  if (isPhoneBlocked(b.phone)) throw blockedErr();
  throttle(`reg:${req.ip}`, 8);
  if (q.get('SELECT 1 AS x FROM buyers WHERE phone=?', [b.phone])) throw new AppError(409, 'phone_taken', 'This number already has an account. Sign in instead.', { phone: 'phone_taken' });
  const passwordHash = await hashPassword(b.password);
  const id = insert('buyers', { phone: b.phone, name: b.name, password_hash: passwordHash, signup_via: 'password', token_version: 1 });
  const buyer = q.get('SELECT * FROM buyers WHERE id=?', [id]);
  res.status(201).json({ token: signBuyer(buyer), buyer: out(buyer), unread: 0 });
}));

r.post('/login', h(async (req, res) => {
  const b = z.object({ phone: phoneSchema, password: z.string().min(1).max(100) }).parse(req.body);
  const bucket = `buyer:login:${req.ip}:${b.phone}`;
  checkRateLimit(bucket, { max: 10, windowMs: 10 * 60e3, record: false });
  const buyer = q.get('SELECT * FROM buyers WHERE phone=?', [b.phone]);
  const { valid, needsRehash, matched } = buyer ? await verifyPassword(b.password, buyer.password_hash) : { valid: false, needsRehash: false, matched: '' };
  if (!valid) {
    recordRateLimitHit(bucket);
    throw new AppError(401, 'invalid_credentials', 'Number or password is incorrect.');
  }
  if (buyer.blocked || isPhoneBlocked(buyer.phone)) throw blockedErr();
  clearRateLimit(bucket);
  if (needsRehash) {
    q.run('UPDATE buyers SET password_hash=? WHERE id=?', [await hashPassword(matched), buyer.id]);
  }
  res.json({ token: signBuyer(buyer), buyer: out(buyer), unread: unread(buyer.id) });
}));

/* ------------------------------------------------ sign in with a WhatsApp code (no password) */
const OTP_TTL = 10 * 60e3, OTP_RESEND = 45e3, OTP_TRIES = 5;
const otpHash = (phone, code) => crypto.createHmac('sha256', config.jwtSecret).update(`${phone}:${code}`).digest('hex');

r.get('/otp/available', (_req, res) => res.json({ whatsapp: waAuthReady(), google: googleReady() ? config.googleClientId : null }));

r.post('/otp/send', h(async (req, res) => {
  const b = z.object({ phone: phoneSchema }).parse(req.body);
  if (!waAuthReady()) throw new AppError(503, 'wa_unavailable', 'WhatsApp sign-in is not available right now.');
  if (isPhoneBlocked(b.phone)) throw blockedErr();
  throttle(`otp-ip:${req.ip}`, 12);
  throttle(`otp-phone:${b.phone}`, 5);
  const prev = q.get('SELECT sent_at FROM wa_otps WHERE phone=?', [b.phone]);
  const now = Date.now();
  if (prev && now - prev.sent_at < OTP_RESEND) throw new AppError(429, 'otp_wait', 'Please wait a little before asking for a new code.', { wait: Math.ceil((OTP_RESEND - (now - prev.sent_at)) / 1000) });
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  try { await sendAuthCode(b.phone, code); } catch (e) {
    console.error(`[wa] sign-in code to ${b.phone} failed: ${e.message}`);
    throw new AppError(502, 'wa_send_failed', 'We could not send the code on WhatsApp. Check the number has WhatsApp.');
  }
  q.run('INSERT INTO wa_otps (phone, code_hash, expires_at, tries, sent_at) VALUES (?,?,?,0,?) ON CONFLICT(phone) DO UPDATE SET code_hash=excluded.code_hash, expires_at=excluded.expires_at, tries=0, sent_at=excluded.sent_at', [b.phone, otpHash(b.phone, code), now + OTP_TTL, now]);
  res.json({ sent: true, isNew: !q.get('SELECT 1 AS x FROM buyers WHERE phone=?', [b.phone]), resendIn: OTP_RESEND / 1000 });
}));

r.post('/otp/verify', h(async (req, res) => {
  const b = z.object({ phone: phoneSchema, code: z.string().trim().transform(latinDigits).refine((c) => /^\d{6}$/.test(c), 'code_invalid'), name: z.string().trim().min(2, 'required').max(60).optional() }).parse(req.body);
  throttle(`otpv:${req.ip}`, 20);
  const row = q.get('SELECT * FROM wa_otps WHERE phone=?', [b.phone]);
  if (!row || row.expires_at < Date.now()) throw new AppError(400, 'otp_expired', 'The code expired. Ask for a new one.', { code: 'otp_expired' });
  if (row.tries >= OTP_TRIES) throw new AppError(429, 'otp_locked', 'Too many wrong codes. Ask for a new one.', { code: 'otp_locked' });
  const ok = crypto.timingSafeEqual(Buffer.from(otpHash(b.phone, b.code)), Buffer.from(row.code_hash));
  if (!ok) { q.run('UPDATE wa_otps SET tries=tries+1 WHERE phone=?', [b.phone]); throw new AppError(400, 'otp_wrong', 'The code is not correct.', { code: 'otp_wrong' }); }
  let buyer = q.get('SELECT * FROM buyers WHERE phone=?', [b.phone]);
  const me = buyerFromReq(req);
  if (me && noPhone(me.phone) && me.id !== buyer?.id) { // signed in with Google and now proved a number
    const g = q.get('SELECT google_sub, email FROM buyers WHERE id=?', [me.id]);
    if (!buyer) { // new number: attach it to the Google account
      q.run('UPDATE buyers SET phone=? WHERE id=?', [b.phone, me.id]);
      buyer = q.get('SELECT * FROM buyers WHERE id=?', [me.id]);
    } else if (buyer.google_sub && buyer.google_sub !== g?.google_sub) {
      throw new AppError(409, 'phone_linked_other_google', 'This number is already linked to another Google account.', { code: 'phone_linked_other_google' });
    } else { // the number already has an account (orders, wardrobe…): one account, both ways in
      mergeInto(me.id, buyer.id, { sub: g?.google_sub, email: g?.email });
      buyer = q.get('SELECT * FROM buyers WHERE id=?', [buyer.id]);
    }
  }
  if (!buyer) {
    if (!b.name) return res.status(200).json({ needName: true }); // code stays valid until the name is sent
    const id = insert('buyers', { phone: b.phone, name: b.name, password_hash: await hashPassword(crypto.randomBytes(24).toString('hex')), signup_via: 'whatsapp', token_version: 1 });
    buyer = q.get('SELECT * FROM buyers WHERE id=?', [id]);
  }
  if (buyer.blocked || isPhoneBlocked(buyer.phone)) throw blockedErr();
  q.run('DELETE FROM wa_otps WHERE phone=?', [b.phone]);
  q.run('UPDATE buyers SET phone_verified=1 WHERE id=?', [buyer.id]); // the code proved this number belongs to them
  buyer = { ...buyer, phone_verified: 1 };
  res.json({ token: signBuyer(buyer), buyer: out(buyer), unread: unread(buyer.id) });
}));

/* Sign in with Google: the browser sends the ID token; we verify it and open (or create) the shopper account. */
r.post('/google', h(async (req, res) => {
  const b = z.object({ credential: z.string().min(20).max(4000) }).parse(req.body);
  throttle(`google:${req.ip}`, 20);
  const g = await verifyGoogleCredential(b.credential);
  let buyer = q.get('SELECT * FROM buyers WHERE google_sub=?', [g.sub]);
  if (buyer && (buyer.blocked || isPhoneBlocked(buyer.phone))) throw blockedErr();
  if (!buyer) {
    const name = (g.name || (g.email || '').split('@')[0] || '').slice(0, 60);
    const id = insert('buyers', { phone: `g_${g.sub}`, name: name.length >= 2 ? name : 'عميل', password_hash: await hashPassword(crypto.randomBytes(24).toString('hex')), google_sub: g.sub, email: g.email, signup_via: 'google', token_version: 1 });
    buyer = q.get('SELECT * FROM buyers WHERE id=?', [id]);
  }
  res.json({ token: signBuyer(buyer), buyer: out(buyer), unread: unread(buyer.id) });
}));

r.use(requireBuyer);

r.get('/me', h((req, res) => res.json({ buyer: out({ ...req.buyer, email: q.val('SELECT email FROM buyers WHERE id=?', [req.buyer.id]) || '' }), unread: unread(req.buyer.id) })));

/* ------------------------------------------------ Twila chat history (signed-in buyers only; photos are never persisted) */
const chatMessagesSchema = z.array(z.record(z.string(), z.any())).min(2).max(40);
function cleanChatMessages(messages) {
  return messages.map((message) => {
    if (message.role === 'user') return { role: 'user', content: String(message.content || '').slice(0, 700) };
    if (message.role !== 'assistant') return null;
    return {
      role: 'assistant', say: String(message.say || '').slice(0, 1400),
      ...(message.tips ? { tips: message.tips } : {}),
      ...(message.styleTips ? { styleTips: message.styleTips } : {}),
      ...(['intent', 'state', 'total', 'budget', 'overBudget', 'weatherSource', 'feedbackQuestion', 'isSearch'].reduce((out, key) => (message[key] !== undefined ? { ...out, [key]: message[key] } : out), {})),
      ...(Array.isArray(message.looks) ? { looks: message.looks.slice(0, 4) } : {}),
      ...(Array.isArray(message.questions) ? { questions: message.questions.slice(0, 4) } : {}),
      ...(Array.isArray(message.missingItems) ? { missingItems: message.missingItems.slice(0, 12) } : {}),
      ...(Array.isArray(message.missing) ? { missing: message.missing.slice(0, 12) } : {}),
      ...(Array.isArray(message.tabs) ? { tabs: message.tabs.slice(0, 4) } : {}),
      ...(Array.isArray(message.palette) ? { palette: message.palette.slice(0, 8) } : {}),
    };
  }).filter(Boolean);
}
const chatTitle = (messages) => String(messages.find((m) => m.role === 'user')?.content || 'محادثة تويلا').replace(/[\r\n]+/g, ' ').trim().slice(0, 64) || 'محادثة تويلا';
const chatSession = (value) => {
  if (value == null) return null;
  const encoded = JSON.stringify(value);
  if (encoded.length > 20000) throw new AppError(422, 'validation_failed', 'Chat session is too large.');
  return encoded;
};
r.get('/chats', h((req, res) => {
  const items = q.all('SELECT id, title, updated_at AS updatedAt, created_at AS createdAt FROM buyer_stylist_chats WHERE buyer_id=? ORDER BY updated_at DESC, id DESC LIMIT 20', [req.buyer.id]);
  res.json({ items });
}));
r.get('/chats/:id', h((req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const row = q.get('SELECT id, title, messages_json, session_json, updated_at AS updatedAt FROM buyer_stylist_chats WHERE id=? AND buyer_id=?', [id, req.buyer.id]);
  if (!row) throw notFound('Chat');
  let messages = []; let session = null;
  try { messages = JSON.parse(row.messages_json); session = row.session_json ? JSON.parse(row.session_json) : null; } catch { throw new AppError(500, 'server_error', 'Saved chat could not be read.'); }
  res.json({ chat: { id: row.id, title: row.title, updatedAt: row.updatedAt, messages, session } });
}));
const saveChat = (req, res, create) => {
  const body = z.object({ id: z.number().int().positive().optional(), messages: chatMessagesSchema, session: z.record(z.string(), z.any()).optional().nullable() }).parse(req.body);
  const messages = cleanChatMessages(body.messages);
  if (messages.length < 2 || !messages.some((message) => message.role === 'user') || !messages.some((message) => message.role === 'assistant')) throw new AppError(422, 'validation_failed', 'A saved chat needs a shopper message and a Twila reply.');
  const encoded = JSON.stringify(messages);
  if (encoded.length > 300000) throw new AppError(413, 'payload_too_large', 'This conversation is too long to save.');
  const session = chatSession(body.session);
  const title = chatTitle(messages);
  let id = create ? body.id : z.coerce.number().int().positive().parse(req.params.id);
  if (create) {
    id = insert('buyer_stylist_chats', { buyer_id: req.buyer.id, title, messages_json: encoded, session_json: session, updated_at: new Date().toISOString() });
    q.run('DELETE FROM buyer_stylist_chats WHERE buyer_id=? AND id NOT IN (SELECT id FROM buyer_stylist_chats WHERE buyer_id=? ORDER BY updated_at DESC, id DESC LIMIT 20)', [req.buyer.id, req.buyer.id]);
    return res.status(201).json({ id });
  }
  const owned = q.get('SELECT id FROM buyer_stylist_chats WHERE id=? AND buyer_id=?', [id, req.buyer.id]);
  if (!owned) throw notFound('Chat');
  q.run('UPDATE buyer_stylist_chats SET title=?, messages_json=?, session_json=?, updated_at=? WHERE id=? AND buyer_id=?', [title, encoded, session, new Date().toISOString(), id, req.buyer.id]);
  res.json({ id });
};
r.post('/chats', h((req, res) => saveChat(req, res, true)));
r.put('/chats/:id', h((req, res) => saveChat(req, res, false)));
r.delete('/chats/:id', h((req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  q.run('DELETE FROM buyer_stylist_chats WHERE id=? AND buyer_id=?', [id, req.buyer.id]);
  res.json({ ok: true });
}));

r.put('/me', h(async (req, res) => {
  const b = z.object({ name: z.string().trim().min(2).max(60).optional(), password: z.string().min(6).max(100).optional(), current: z.string().max(100).optional() }).parse(req.body);
  let newToken;
  if (b.password) {
    const row = q.get('SELECT password_hash, token_version FROM buyers WHERE id=?', [req.buyer.id]);
    const { valid } = row ? await verifyPassword(b.current || '', row.password_hash) : { valid: false };
    if (!valid) throw new AppError(401, 'invalid_credentials', 'Current password is incorrect.');
    const nextTv = Number(row.token_version ?? 1) + 1;
    q.run('UPDATE buyers SET password_hash=?, token_version=? WHERE id=?', [await hashPassword(b.password), nextTv, req.buyer.id]);
    newToken = signBuyer({ id: req.buyer.id, token_version: nextTv });
  }
  if (b.name) q.run('UPDATE buyers SET name=? WHERE id=?', [b.name, req.buyer.id]);
  const updated = q.get('SELECT id, name, phone, phone_verified, email FROM buyers WHERE id=?', [req.buyer.id]);
  res.json({ buyer: out(updated), ...(newToken ? { token: newToken } : {}) });
}));

r.post('/logout-all', h((req, res) => {
  q.run('UPDATE buyers SET token_version = COALESCE(token_version, 1) + 1 WHERE id=?', [req.buyer.id]);
  res.json({ ok: true });
}));

/* GDPR/Compliance: Data export and Account deletion for shoppers */
r.get('/export-data', h((req, res) => {
  const buyer = q.get('SELECT id, name, phone, email, google_sub, created_at, phone_verified FROM buyers WHERE id=?', [req.buyer.id]);
  const chats = q.all('SELECT id, title, updated_at, messages_json FROM buyer_stylist_chats WHERE buyer_id=?', [req.buyer.id]).map((c) => ({
    ...c,
    messages: JSON.parse(c.messages_json || '[]'),
  }));
  const orders = q.all('SELECT id, number, store_id, total, status, created_at, address, city FROM orders WHERE buyer_id=?', [req.buyer.id]);
  const watches = q.all('SELECT product_id FROM buyer_watches WHERE buyer_id=?', [req.buyer.id]);
  const follows = q.all('SELECT store_id FROM buyer_follows WHERE buyer_id=?', [req.buyer.id]);
  const addresses = q.all('SELECT label, name, phone, governorate, city, address, is_default FROM buyer_addresses WHERE buyer_id=?', [req.buyer.id]);
  res.json({
    exportDate: new Date().toISOString(),
    account: buyer,
    orders,
    savedChats: chats,
    watches,
    follows,
    addresses,
  });
}));

r.post('/delete-account', h((req, res) => {
  tx(() => {
    // Unlink orders rather than deleting them for financial & legal retention
    q.run('UPDATE orders SET buyer_id=NULL WHERE buyer_id=?', [req.buyer.id]);
    q.run('DELETE FROM buyer_notifications WHERE buyer_id=?', [req.buyer.id]);
    q.run('DELETE FROM buyer_push WHERE buyer_id=?', [req.buyer.id]);
    q.run('DELETE FROM buyer_stylist_chats WHERE buyer_id=?', [req.buyer.id]);
    q.run('DELETE FROM buyer_addresses WHERE buyer_id=?', [req.buyer.id]);
    q.run('DELETE FROM buyer_watches WHERE buyer_id=?', [req.buyer.id]);
    q.run('DELETE FROM buyer_follows WHERE buyer_id=?', [req.buyer.id]);
    q.run('UPDATE product_questions SET buyer_id=NULL, name=NULL WHERE buyer_id=?', [req.buyer.id]); // the answer stays useful, the name goes
    q.run('DELETE FROM friend_polls WHERE buyer_id=?', [req.buyer.id]);
    q.run('DELETE FROM wish_lists WHERE buyer_id=?', [req.buyer.id]);
    q.run('DELETE FROM buyers WHERE id=?', [req.buyer.id]);
  });
  res.json({ ok: true, message: 'Account and associated data deleted.' });
}));

/* ------------------------------------------------ saved delivery addresses (max 5, one default) */
const MAX_ADDRESSES = 5;
const addrSchema = z.object({
  label: z.string().trim().max(30).optional().default(''),
  name: z.string().trim().max(60).optional().default(''),
  phone: z.string().trim().max(20).optional().default('').transform((v) => normPhone(v)).refine((p) => p === '' || /^01[0-9]{9}$/.test(p), 'phone_invalid'),
  governorate: z.string().trim().max(40).optional().default(''),
  city: z.string().trim().min(2).max(60),
  address: z.string().trim().min(6).max(300),
  isDefault: z.boolean().optional().default(false),
});
const addrOut = (a) => ({ id: a.id, label: a.label || '', name: a.name || '', phone: a.phone || '', governorate: a.governorate || '', city: a.city, address: a.address, isDefault: !!a.is_default });
const addrRows = (buyerId) => q.all('SELECT * FROM buyer_addresses WHERE buyer_id=? ORDER BY is_default DESC, id DESC', [buyerId]).map(addrOut);
const ensureOneDefault = (buyerId) => {
  if (q.val('SELECT COUNT(*) FROM buyer_addresses WHERE buyer_id=? AND is_default=1', [buyerId]) > 0) return;
  const first = q.get('SELECT id FROM buyer_addresses WHERE buyer_id=? ORDER BY id DESC LIMIT 1', [buyerId]);
  if (first) q.run('UPDATE buyer_addresses SET is_default=1 WHERE id=?', [first.id]);
};
r.get('/addresses', h((req, res) => res.json({ items: addrRows(req.buyer.id), max: MAX_ADDRESSES })));
r.post('/addresses', h((req, res) => {
  const b = addrSchema.parse(req.body);
  throttle(`addr:${req.buyer.id}`, 60);
  if (q.val('SELECT COUNT(*) FROM buyer_addresses WHERE buyer_id=?', [req.buyer.id]) >= MAX_ADDRESSES) throw new AppError(422, 'limit_reached', 'You can save up to 5 addresses.');
  tx(() => {
    const first = q.val('SELECT COUNT(*) FROM buyer_addresses WHERE buyer_id=?', [req.buyer.id]) === 0;
    const makeDefault = first || b.isDefault;
    if (makeDefault) q.run('UPDATE buyer_addresses SET is_default=0 WHERE buyer_id=?', [req.buyer.id]);
    insert('buyer_addresses', { buyer_id: req.buyer.id, label: b.label, name: b.name, phone: b.phone, governorate: b.governorate, city: b.city, address: b.address, is_default: makeDefault ? 1 : 0 });
  });
  res.status(201).json({ items: addrRows(req.buyer.id), max: MAX_ADDRESSES });
}));
r.put('/addresses/:id', h((req, res) => {
  const id = Number(req.params.id);
  if (!q.get('SELECT 1 AS x FROM buyer_addresses WHERE id=? AND buyer_id=?', [id, req.buyer.id])) throw notFound('Address');
  const b = addrSchema.parse(req.body);
  tx(() => {
    if (b.isDefault) q.run('UPDATE buyer_addresses SET is_default=0 WHERE buyer_id=?', [req.buyer.id]);
    q.run('UPDATE buyer_addresses SET label=?, name=?, phone=?, governorate=?, city=?, address=?, is_default=CASE WHEN ? THEN 1 ELSE is_default END WHERE id=? AND buyer_id=?', [b.label, b.name, b.phone, b.governorate, b.city, b.address, b.isDefault ? 1 : 0, id, req.buyer.id]);
    ensureOneDefault(req.buyer.id);
  });
  res.json({ items: addrRows(req.buyer.id), max: MAX_ADDRESSES });
}));
r.delete('/addresses/:id', h((req, res) => {
  tx(() => { q.run('DELETE FROM buyer_addresses WHERE id=? AND buyer_id=?', [Number(req.params.id), req.buyer.id]); ensureOneDefault(req.buyer.id); });
  res.json({ items: addrRows(req.buyer.id), max: MAX_ADDRESSES });
}));

/* ------------------------------------------------ orders (placed while signed in, or claimed with number + phone) */
const orderRows = (buyerId) => {
  const rows = q.all(`SELECT o.*, s.name_ar AS s_ar, s.name_en AS s_en, s.slug AS s_slug,
      (SELECT COUNT(*) FROM orders g WHERE g.delivery_group=o.delivery_group AND g.status<>'cancelled') AS delivery_group_count,
      (SELECT g.delivery_fee_status FROM orders g WHERE g.delivery_group=o.delivery_group AND g.status<>'cancelled' ORDER BY g.id LIMIT 1) AS delivery_group_fee_status,
      (SELECT g.delivery_fee_quote FROM orders g WHERE g.delivery_group=o.delivery_group AND g.status<>'cancelled' ORDER BY g.id LIMIT 1) AS delivery_group_fee_quote,
      CASE WHEN EXISTS(SELECT 1 FROM orders g WHERE g.delivery_group=o.delivery_group AND g.delivery_fee_status='rejected' AND g.status<>'cancelled')
        THEN (SELECT COALESCE(SUM(g.subtotal-g.discount),0) FROM orders g WHERE g.delivery_group=o.delivery_group AND g.status<>'cancelled')
        ELSE (SELECT COALESCE(SUM(g.total),0) FROM orders g WHERE g.delivery_group=o.delivery_group AND g.status<>'cancelled') END AS delivery_group_total
    FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.buyer_id=? ORDER BY o.id DESC LIMIT 50`, [buyerId]);
  const items = rows.length ? q.all(`SELECT * FROM order_items WHERE order_id IN (${rows.map(() => '?').join(',')})`, rows.map((x) => x.id)) : [];
  const media = mediaMap(items.map((i) => i.media_id));
  return rows.map((o) => ({
    notes: o.notes || null, storeNote: o.store_note || null,
    number: o.number, token: o.track_token, status: o.status, total: o.delivery_fee_status === 'rejected' ? o.subtotal - o.discount : o.total, createdAt: o.created_at,
    deliveryGroup: o.delivery_group, deliveryGroupCount: o.delivery_group && o.delivery_group_count ? o.delivery_group_count : null, deliveryGroupTotal: o.delivery_group && o.delivery_group_count ? o.delivery_group_total : null,
    deliveryFeeStatus: o.delivery_group_fee_status || o.delivery_fee_status, deliveryFeeQuote: o.delivery_group_fee_quote ?? o.delivery_fee_quote,
    store: { slug: o.s_slug, name: { ar: o.s_ar, en: o.s_en } },
    items: items.filter((i) => i.order_id === o.id).map((i) => ({ name: bi(i, 'name'), qty: i.qty, image: media.get(i.media_id) || null })),
  }));
};
r.get('/orders', h((req, res) => res.json({ items: orderRows(req.buyer.id) })));

r.post('/orders/claim', h((req, res) => {
  throttle(`claim:${req.ip}`, 15);
  const b = z.object({ number: z.string().trim().min(3).max(30), phone: z.string().trim().min(8).max(20) }).parse(req.body);
  const o = q.get('SELECT * FROM orders WHERE UPPER(number)=UPPER(?)', [b.number]);
  if (!o || normPhone(o.phone) !== normPhone(b.phone)) throw notFound('Order');
  if (o.buyer_id && o.buyer_id !== req.buyer.id) throw new AppError(409, 'order_claimed', 'This order belongs to another account.');
  if (o.delivery_group) q.run('UPDATE orders SET buyer_id=? WHERE delivery_group=? AND buyer_id IS NULL AND phone=?', [req.buyer.id, o.delivery_group, o.phone]);
  else q.run('UPDATE orders SET buyer_id=? WHERE id=?', [req.buyer.id, o.id]);
  res.json({ items: orderRows(req.buyer.id) });
}));

/** "Order again": the lines of an old order, re-priced and re-checked against today's stock. Out-of-stock pieces are listed in `skipped`. */
r.post('/orders/:number/reorder', h((req, res) => {
  const o = q.get('SELECT o.id, s.slug AS s_slug, s.name_ar AS s_ar, s.name_en AS s_en FROM orders o JOIN stores s ON s.id=o.store_id WHERE UPPER(o.number)=UPPER(?) AND o.buyer_id=?', [req.params.number, req.buyer.id]);
  if (!o) throw notFound('Order');
  const items = q.all('SELECT * FROM order_items WHERE order_id=?', [o.id]);
  const lines = [];
  const skipped = [];
  for (const it of items) {
    const p = it.product_id ? q.get("SELECT * FROM products WHERE id=? AND status='active'", [it.product_id]) : null;
    const v = p && it.variant_id ? q.get('SELECT * FROM variants WHERE id=? AND product_id=?', [it.variant_id, p.id]) : null;
    const available = !p ? 0 : it.variant_id && !v ? 0 : p.track_stock ? (v ? v.stock : p.stock) : 99;
    if (available <= 0) { skipped.push({ ar: it.name_ar, en: it.name_en }); continue; }
    const mediaId = q.val('SELECT media_id FROM product_media WHERE product_id=? ORDER BY is_primary DESC, position LIMIT 1', [p.id]) || it.media_id;
    lines.push({ productId: p.id, variantId: v?.id ?? null, slug: p.slug, name: { ar: p.name_ar, en: p.name_en }, price: p.price, compareAt: p.compare_at_price || null,
      mediaId, color: it.color || null, size: it.size || null, qty: Math.min(it.qty, available, 20) });
  }
  const media = mediaMap(lines.map((l) => l.mediaId));
  res.json({ store: { slug: o.s_slug, name: { ar: o.s_ar, en: o.s_en } }, lines: lines.map(({ mediaId, ...l }) => ({ ...l, image: media.get(mediaId) || null })), skipped });
}));

/* ------------------------------------------------ wardrobe: what this shopper actually bought (delivered orders) */
r.get('/wardrobe', h((req, res) => {
  const rows = q.all(`SELECT oi.product_id, oi.name_ar, oi.name_en, oi.color, oi.size, oi.media_id, o.created_at, p.slug AS pslug, p.department, s.slug AS sslug, s.name_ar AS s_ar, s.name_en AS s_en
    FROM order_items oi JOIN orders o ON o.id=oi.order_id JOIN stores s ON s.id=o.store_id LEFT JOIN products p ON p.id=oi.product_id
    WHERE o.buyer_id=? AND o.status='delivered' ORDER BY o.id DESC LIMIT 120`, [req.buyer.id]);
  const media = mediaMap(rows.map((x) => x.media_id));
  res.json({ items: rows.map((x) => ({ productId: x.product_id, name: bi(x, 'name'), color: x.color, size: x.size, department: x.department, boughtAt: x.created_at, image: media.get(x.media_id) || null, store: { slug: x.sslug, name: { ar: x.s_ar, en: x.s_en } }, slug: x.pslug })) });
}));

/* ------------------------------------------------ notifications, watches, follows, push */
r.get('/notifications', h((req, res) => {
  res.json({ items: q.all('SELECT id, kind, title, body, url, read, created_at AS createdAt FROM buyer_notifications WHERE buyer_id=? ORDER BY id DESC LIMIT 60', [req.buyer.id]).map((n) => ({ ...n, read: !!n.read })), unread: unread(req.buyer.id) });
}));
r.post('/notifications/read', h((req, res) => { q.run('UPDATE buyer_notifications SET read=1 WHERE buyer_id=?', [req.buyer.id]); res.json({ unread: 0 }); }));

/** «استلم عروض ورسايل تسويقية»: off = no offers / cart reminders (order updates always continue). */
r.get('/prefs', h((req, res) => res.json({ marketing: !isOptedOut({ buyerId: req.buyer.id, phone: req.buyer.phone }) })));
r.put('/prefs', h((req, res) => {
  const { marketing } = z.object({ marketing: z.boolean() }).parse(req.body);
  setOptOut({ buyerId: req.buyer.id, phone: req.buyer.phone }, !marketing);
  res.json({ marketing });
}));

r.get('/watches', h((req, res) => res.json({ productIds: q.all('SELECT product_id FROM buyer_watches WHERE buyer_id=?', [req.buyer.id]).map((x) => x.product_id) })));
r.post('/watches', h((req, res) => {
  const { productId } = z.object({ productId: z.coerce.number().int().positive() }).parse(req.body);
  if (!q.get("SELECT 1 AS x FROM products WHERE id=? AND status='active'", [productId])) throw notFound('Product');
  q.run('INSERT OR IGNORE INTO buyer_watches (buyer_id, product_id) VALUES (?,?)', [req.buyer.id, productId]);
  res.status(201).json({ ok: true });
}));
r.delete('/watches/:id', h((req, res) => { q.run('DELETE FROM buyer_watches WHERE buyer_id=? AND product_id=?', [req.buyer.id, Number(req.params.id)]); res.json({ ok: true }); }));

r.get('/follows', h((req, res) => res.json({ stores: q.all('SELECT s.slug, s.name_ar, s.name_en FROM buyer_follows f JOIN stores s ON s.id=f.store_id WHERE f.buyer_id=?', [req.buyer.id]).map((s) => ({ slug: s.slug, name: { ar: s.name_ar, en: s.name_en } })) })));
r.post('/follows', h((req, res) => {
  const { slug } = z.object({ slug: z.string().max(60) }).parse(req.body);
  const s = q.get("SELECT id FROM stores WHERE slug=? AND status='active'", [slug]);
  if (!s) throw notFound('Store');
  q.run('INSERT OR IGNORE INTO buyer_follows (buyer_id, store_id) VALUES (?,?)', [req.buyer.id, s.id]);
  res.status(201).json({ ok: true });
}));
r.delete('/follows/:slug', h((req, res) => { q.run('DELETE FROM buyer_follows WHERE buyer_id=? AND store_id=(SELECT id FROM stores WHERE slug=?)', [req.buyer.id, req.params.slug]); res.json({ ok: true }); }));

r.get('/push/key', h((_req, res) => res.json({ key: vapidPublicKey() })));
r.post('/push/subscribe', h((req, res) => {
  const b = z.object({ endpoint: z.string().url().max(600), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }).parse(req.body);
  q.run('INSERT OR REPLACE INTO buyer_push (buyer_id, endpoint, p256dh, auth) VALUES (?,?,?,?)', [req.buyer.id, b.endpoint, b.keys.p256dh, b.keys.auth]);
  res.status(201).json({ ok: true });
}));
r.post('/push/unsubscribe', h((req, res) => {
  const { endpoint } = z.object({ endpoint: z.string().max(600) }).parse(req.body);
  q.run('DELETE FROM buyer_push WHERE buyer_id=? AND endpoint=?', [req.buyer.id, endpoint]); res.json({ ok: true });
}));

/* abandoned-cart reminder: the app reports a summary of the cart; an empty cart (or an order) cancels it */
r.put('/cart-snapshot', requireBuyer, h((req, res) => {
  throttle(`cart:${req.buyer.id}`, 120);
  res.json({ ok: true, saved: !!saveSnapshot(req.buyer, req.body?.lines) });
}));
r.delete('/cart-snapshot', requireBuyer, h((req, res) => { clearSnapshot(req.buyer.id); res.json({ ok: true }); }));

/* "Buy again": products from this shopper's delivered orders that can still be bought, most recent first */
r.get('/buy-again', requireBuyer, h((req, res) => {
  const tail = noPhone(req.buyer.phone) ? '' : String(req.buyer.phone || '').replace(/\D/g, '').slice(-10);
  const rows = q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en
    FROM order_items oi JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id JOIN stores s ON s.id=p.store_id
    WHERE o.status='delivered' AND (o.buyer_id=? OR (? <> '' AND substr(o.phone,-10)=?))
      AND p.status='active' AND s.status='active' AND s.hidden=0 AND (p.track_stock=0 OR p.stock>0)
    GROUP BY p.id ORDER BY MAX(o.id) DESC LIMIT 12`, [req.buyer.id, tail, tail]);
  res.json({ items: serializeCards(rows).map((c, i) => ({ ...c, store: { slug: rows[i].store_slug, name: bi(rows[i], 'store_name') } })) });
}));

export default r;
