/**
 * «تصميم خاص»: a customer asks for clothes to be made. What used to be one text box and a phone call is now a request with pictures, a design,
 * offers the customer accepts in one tap, messages, and (for groups) a link where every member writes his own size.
 * The customer needs no account: the private link of the request is the key, like an order's tracking link.
 */
import crypto from 'node:crypto';
import sharp from 'sharp';
import { q, db, insert, tx } from '../db/index.js';
import { AppError } from './errors.js';
import { notifyPrivate } from './private-push.js';

export const CUSTOM_KINDS = ['graduation', 'company', 'restaurant', 'team', 'baby', 'dress', 'suit', 'event', 'other'];
export const CUSTOM_STATUSES = ['new', 'contacted', 'quoted', 'agreed', 'in_progress', 'done', 'cancelled'];
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];
export const MAX_PEOPLE = 500;

const has = new Set(q.all('PRAGMA table_info(custom_requests)').map((c) => c.name));
for (const [col, type] of [['track_token', 'TEXT'], ['sizes_token', 'TEXT'], ['design_json', 'TEXT'], ['buyer_id', 'INTEGER'], ['seen_at', 'TEXT']]) if (!has.has(col)) db.exec(`ALTER TABLE custom_requests ADD COLUMN ${col} ${type}`);
if (!has.has('seen_at')) q.run("UPDATE custom_requests SET seen_at=updated_at WHERE status<>'new'"); // what the team already handled is not «unread»
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_custom_track ON custom_requests(track_token)');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_custom_sizes_token ON custom_requests(sizes_token)');
db.exec(`CREATE TABLE IF NOT EXISTS custom_files (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, kind TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_custom_files ON custom_files(request_id);
CREATE TABLE IF NOT EXISTS custom_offers (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, price INTEGER NOT NULL, deposit INTEGER, days INTEGER, note TEXT, file_id INTEGER, status TEXT NOT NULL DEFAULT 'sent', created_at TEXT NOT NULL, answered_at TEXT);
CREATE INDEX IF NOT EXISTS idx_custom_offers ON custom_offers(request_id);
CREATE TABLE IF NOT EXISTS custom_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, who TEXT NOT NULL, body TEXT, file_id INTEGER, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_custom_messages ON custom_messages(request_id);
CREATE TABLE IF NOT EXISTS custom_people (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, edit_key TEXT NOT NULL, name TEXT NOT NULL, size TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_custom_people ON custom_people(request_id);`);

export const newToken = () => crypto.randomBytes(12).toString('base64url');
for (const { id } of q.all('SELECT id FROM custom_requests WHERE track_token IS NULL')) q.run('UPDATE custom_requests SET track_token=? WHERE id=?', [newToken(), id]); // requests from before the link existed

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const touch = (id, extra = {}) => { const set = { ...extra, updated_at: now() }; q.run(`UPDATE custom_requests SET ${Object.keys(set).map((k) => `${k}=?`).join(', ')} WHERE id=?`, [...Object.values(set), id]); };
const json = (v) => { try { return JSON.parse(v || 'null'); } catch { return null; } };

/** Any picture the phone sends → a webp the pages can show quickly. Transparency is kept: a logo stays a logo. */
export async function toWebp(buffer, max = 1400) {
  try { return await sharp(buffer).rotate().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(); }
  catch { throw new AppError(400, 'invalid_image', 'This file is not a supported image.'); }
}
export const addFile = (requestId, kind, data) => insert('custom_files', { request_id: requestId, kind, data, created_at: now() });
export const fileOf = (requestId, id) => q.get('SELECT data FROM custom_files WHERE id=? AND request_id=?', [id, requestId])?.data || null;

export function createRequest(fields, files) {
  return tx(() => {
    const id = insert('custom_requests', { ...fields, track_token: newToken(), created_at: now(), updated_at: now() });
    for (const f of files) addFile(id, f.kind, f.data);
    return q.get('SELECT * FROM custom_requests WHERE id=?', [id]);
  });
}

export const byToken = (t) => (/^[A-Za-z0-9_-]{10,40}$/.test(String(t)) ? q.get('SELECT * FROM custom_requests WHERE track_token=?', [t]) : null);
export const bySizesToken = (t) => (/^[A-Za-z0-9_-]{10,40}$/.test(String(t)) ? q.get('SELECT * FROM custom_requests WHERE sizes_token=?', [t]) : null);

const people = (id) => q.all('SELECT id, name, size, note FROM custom_people WHERE request_id=? ORDER BY id', [id]);
export function sizeTotals(list) {
  const m = new Map(); for (const p of list) m.set(p.size, (m.get(p.size) || 0) + 1);
  const at = (s) => { const i = SIZES.indexOf(s); return i < 0 ? 99 : i; };
  return [...m].map(([size, n]) => ({ size, n })).sort((a, b) => at(a.size) - at(b.size) || String(a.size).localeCompare(String(b.size), 'ar', { numeric: true }));
}

/** Everything about one request except private team notes. The admin gets the same shape plus the raw row. */
export function requestView(x) {
  const url = (id) => (id ? `/api/custom/${x.track_token}/file/${id}` : null);
  const files = q.all('SELECT id, kind FROM custom_files WHERE request_id=? ORDER BY id', [x.id]);
  const pick = (kind) => files.filter((f) => f.kind === kind).map((f) => url(f.id));
  const list = people(x.id);
  return {
    number: x.number, token: x.track_token, kind: x.kind, item: x.item, qty: x.qty, details: x.details, budget: x.budget, neededBy: x.needed_by, link: x.link,
    status: x.status, price: x.agreed_price, deposit: x.deposit, createdAt: x.created_at, updatedAt: x.updated_at, firstName: String(x.name).split(' ')[0],
    design: json(x.design_json), photos: pick('photo'), previews: { front: pick('preview_front')[0] || null, back: pick('preview_back')[0] || null }, logos: { front: pick('logo_front')[0] || null, back: pick('logo_back')[0] || null },
    offers: q.all('SELECT * FROM custom_offers WHERE request_id=? ORDER BY id DESC', [x.id]).map((o) => ({ id: o.id, price: o.price, deposit: o.deposit, days: o.days, note: o.note, image: url(o.file_id), status: o.status, createdAt: o.created_at, answeredAt: o.answered_at })),
    messages: q.all('SELECT * FROM custom_messages WHERE request_id=? ORDER BY id', [x.id]).map((m) => ({ id: m.id, who: m.who, body: m.body, image: url(m.file_id), createdAt: m.created_at })),
    sizes: { token: x.sizes_token, open: sizesOpen(x), people: list, totals: sizeTotals(list) },
  };
}

/** Sizes can change until the workshop starts cutting. */
export const sizesOpen = (x) => !!x.sizes_token && !['in_progress', 'done', 'cancelled'].includes(x.status);

const tell = (x, title, body) => notifyPrivate({ token: x.track_token, buyerId: x.buyer_id, kind: 'custom', title, body, url: `/custom/${x.track_token}` });

export async function sendOffer(x, { price, deposit, days, note }, file) {
  if (['done', 'cancelled'].includes(x.status)) throw new AppError(409, 'custom_closed', 'الطلب ده مقفول. غيّر حالته الأول.');
  const data = file ? await toWebp(file) : null;
  const id = tx(() => {
    q.run("UPDATE custom_offers SET status='replaced' WHERE request_id=? AND status='sent'", [x.id]); // only the newest offer can be accepted
    const fileId = data ? addFile(x.id, 'offer', data) : null;
    touch(x.id, { status: 'quoted' });
    return insert('custom_offers', { request_id: x.id, price, deposit: deposit ?? null, days: days ?? null, note: note || null, file_id: fileId, created_at: now() });
  });
  tell(x, 'عرض السعر لتصميمك وصل', `${price} ج.م${days ? ` · يخلص في ${days} يوم` : ''}. افتح الطلب ووافق أو اطلب تعديل.`);
  return id;
}

export function answerOffer(x, offerId, answer, note) {
  const o = q.get('SELECT * FROM custom_offers WHERE id=? AND request_id=?', [offerId, x.id]);
  if (!o || o.status !== 'sent' || x.status !== 'quoted') throw new AppError(409, 'custom_offer_gone', 'This offer was already answered or replaced.');
  tx(() => {
    q.run('UPDATE custom_offers SET status=?, answered_at=? WHERE id=?', [answer === 'accept' ? 'accepted' : 'changes', now(), o.id]);
    if (note) insert('custom_messages', { request_id: x.id, who: 'customer', body: note, created_at: now() });
    if (answer === 'accept') touch(x.id, { status: 'agreed', agreed_price: o.price, deposit: o.deposit, seen_at: null });
    else touch(x.id, { status: 'contacted', seen_at: null });
  });
  return o;
}

export async function addMessage(x, who, body, file) {
  const data = file ? await toWebp(file) : null;
  tx(() => {
    const fileId = data ? addFile(x.id, 'message', data) : null;
    insert('custom_messages', { request_id: x.id, who, body: body || null, file_id: fileId, created_at: now() });
    touch(x.id, who === 'customer' ? { seen_at: null } : { seen_at: now(), ...(x.status === 'new' ? { status: 'contacted' } : {}) });
  });
  if (who === 'team') tell(x, 'رسالة جديدة عن تصميمك', body || 'بعتنالك صورة. افتح الطلب وشوفها.');
}

export function openSizes(x) {
  if (['in_progress', 'done', 'cancelled'].includes(x.status)) throw new AppError(409, 'custom_closed', 'The sizes are closed.');
  if (!x.sizes_token) touch(x.id, { sizes_token: newToken() });
  return q.val('SELECT sizes_token FROM custom_requests WHERE id=?', [x.id]);
}

/** One member writes (or corrects, with the key his phone kept) his own size. */
export function savePerson(x, { name, size, note, id, key }) {
  if (!sizesOpen(x)) throw new AppError(409, 'custom_closed', 'The sizes are closed.');
  const mine = id && key ? q.get('SELECT id, edit_key FROM custom_people WHERE id=? AND request_id=? AND edit_key=?', [id, x.id, key]) : null;
  if (mine) { q.run('UPDATE custom_people SET name=?, size=?, note=? WHERE id=?', [name, size, note || null, mine.id]); return { id: mine.id, key: mine.edit_key }; }
  if (q.val('SELECT COUNT(*) FROM custom_people WHERE request_id=?', [x.id]) >= MAX_PEOPLE) throw new AppError(409, 'limit_reached', 'The list is full.');
  const k = newToken();
  return { id: insert('custom_people', { request_id: x.id, edit_key: k, name, size, note: note || null, created_at: now() }), key: k };
}
export const removePerson = (x, id) => { if (!sizesOpen(x)) throw new AppError(409, 'custom_closed', 'The sizes are closed.'); q.run('DELETE FROM custom_people WHERE id=? AND request_id=?', [id, x.id]); };

const STATUS_NEWS = { agreed: ['اتفقنا على تصميمك', 'هنبدأ التنفيذ ونبلّغك.'], in_progress: ['تصميمك بيتنفّذ دلوقتي', 'هنبلّغك أول ما يخلص.'], done: ['تصميمك جاهز', 'هنتواصل معاك على التسليم.'] };
export function patchRequest(x, body) {
  touch(x.id, { ...body, seen_at: now() });
  if (body.status && body.status !== x.status && STATUS_NEWS[body.status]) tell(x, ...STATUS_NEWS[body.status]);
}
export const deleteRequest = (id) => tx(() => { for (const t of ['custom_files', 'custom_offers', 'custom_messages', 'custom_people']) q.run(`DELETE FROM ${t} WHERE request_id=?`, [id]); q.run('DELETE FROM custom_requests WHERE id=?', [id]); });
export const markSeen = (id) => q.run('UPDATE custom_requests SET seen_at=? WHERE id=? AND seen_at IS NULL', [now(), id]);
export const requestsOfBuyer = (buyerId) => q.all('SELECT number, track_token AS token, kind, item, status, created_at AS createdAt FROM custom_requests WHERE buyer_id=? ORDER BY id DESC LIMIT 20', [buyerId]);
