/**
 * «مش لاقيها؟ نوفرهالك»: a customer asks for something no shop here has.
 * To bring it, the team must first know exactly WHAT it is. So the request holds what identifies a product, the team can ask for whatever is missing,
 * and the customer completes it on his own page. Then: which shops were asked and what they said, the cost, and the price he accepts.
 * The customer needs no account: the private link of the request is the key, like an order's tracking link.
 */
import crypto from 'node:crypto';
import sharp from 'sharp';
import { q, db, insert, tx } from '../db/index.js';
import { AppError } from './errors.js';
import { notifyPrivate } from './private-push.js';

export const SRC_STATUSES = ['new', 'info', 'quoted', 'approved', 'ordered', 'arrived', 'delivered', 'cancelled']; // info = waiting for the customer to complete the details
export const SRC_KINDS = ['clothes', 'shoes', 'bags', 'beauty', 'accessories', 'other'];
export const SRC_AUDIENCES = ['women', 'men', 'girls', 'boys', 'baby'];
export const MAX_PHOTOS = 6;
/** What the team can ask for, in the words the customer reads. */
export const ASKS = { photo: 'صورة أوضح للمنتج', link: 'لينك المنتج لو شفته أونلاين', details: 'وصف أكتر: الخامة أو الموديل', brand: 'الماركة', size: 'المقاس', color: 'اللون', audience: 'لمين: حريمي أو رجالي أو أطفال', qty: 'عاوز كام قطعة', budget: 'ميزانيتك' };

const has = new Set(q.all('PRAGMA table_info(sourcing_requests)').map((c) => c.name));
for (const [col, type] of [['kind', 'TEXT'], ['audience', 'TEXT'], ['brand', 'TEXT'], ['qty', 'INTEGER'], ['photo_key', 'TEXT'], ['asks_json', 'TEXT'], ['quote_days', 'INTEGER'], ['cost_price', 'INTEGER'], ['supplier', 'TEXT'], ['team_note', 'TEXT'], ['buyer_id', 'INTEGER'], ['unread', 'INTEGER NOT NULL DEFAULT 0']]) {
  if (!has.has(col)) db.exec(`ALTER TABLE sourcing_requests ADD COLUMN ${col} ${type}`);
}
db.exec(`CREATE TABLE IF NOT EXISTS sourcing_files (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, kind TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sourcing_files ON sourcing_files(request_id);
CREATE TABLE IF NOT EXISTS sourcing_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, who TEXT NOT NULL, body TEXT, file_id INTEGER, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sourcing_messages ON sourcing_messages(request_id);`);
/** The photo is shown to shops and to Google. Its address has its own key: the request's token would open the customer's page (and could accept the price). */
const newKey = () => crypto.randomBytes(12).toString('base64url');
for (const { id } of q.all('SELECT id FROM sourcing_requests WHERE photo_key IS NULL')) q.run('UPDATE sourcing_requests SET photo_key=? WHERE id=?', [newKey(), id]);

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const json = (v, or) => { try { return JSON.parse(v || '') ?? or; } catch { return or; } };
const touch = (id, set = {}) => { const all = { ...set, updated_at: now() }; q.run(`UPDATE sourcing_requests SET ${Object.keys(all).map((k) => `${k}=?`).join(', ')} WHERE id=?`, [...Object.values(all), id]); };
const TOKEN = /^[A-Za-z0-9_-]{10,40}$/;
export const byToken = (t) => (TOKEN.test(String(t)) ? q.get('SELECT * FROM sourcing_requests WHERE track_token=?', [t]) : null);
export const byKey = (k) => (TOKEN.test(String(k)) ? q.get('SELECT * FROM sourcing_requests WHERE photo_key=?', [k]) : null);
export const byId = (id) => q.get('SELECT * FROM sourcing_requests WHERE id=?', [Number(id)]);
const url = (x) => `/request/${x.track_token}`;
const tell = (x, title, body) => { try { notifyPrivate({ token: x.track_token, buyerId: x.buyer_id, kind: 'sourcing', title, body, url: url(x) }); } catch { /* an alert never breaks the action */ } };

export async function toJpeg(buffer, max = 1400) {
  try { return await sharp(buffer).rotate().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 80, mozjpeg: true }).toBuffer(); }
  catch { throw new AppError(400, 'invalid_image', 'This file is not a supported image.'); }
}
const addFile = (id, kind, data) => insert('sourcing_files', { request_id: id, kind, data, created_at: now() });
const photoIds = (id) => q.all("SELECT id FROM sourcing_files WHERE request_id=? AND kind='photo' ORDER BY id", [id]).map((f) => f.id);

/** Requests from before kept their one photo inside the row, as text. It is photo «0». */
function firstPhoto(x) { const m = x?.photo ? /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(x.photo) : null; return m ? { type: m[1], data: Buffer.from(m[2], 'base64') } : null; }
export function fileOf(x, id, onlyPhotos = false) {
  if (Number(id) === 0) return firstPhoto(x);
  const f = q.get(`SELECT data FROM sourcing_files WHERE id=? AND request_id=?${onlyPhotos ? " AND kind='photo'" : ''}`, [Number(id), x.id]);
  return f ? { type: 'image/jpeg', data: Buffer.from(f.data) } : null;
}
export const mainPhoto = (x) => firstPhoto(x) || (photoIds(x.id)[0] ? fileOf(x, photoIds(x.id)[0]) : null);
const photoList = (x) => [...(x.photo ? [0] : []), ...photoIds(x.id)];

/** What we still do not know about the product (never the budget: it helps, but it does not identify anything). */
export function missingOf(x, photos = photoList(x)) {
  const wears = !x.kind || ['clothes', 'shoes'].includes(x.kind);
  return [!photos.length && !x.link && 'photo', !x.details && !x.link && 'details', wears && !x.size && 'size', !x.color && 'color', !x.audience && x.kind !== 'beauty' && 'audience'].filter(Boolean);
}

export function createRequest(fields, files) {
  return tx(() => {
    const id = insert('sourcing_requests', { ...fields, track_token: newKey(), photo_key: newKey(), created_at: now(), updated_at: now() });
    for (const data of files) addFile(id, 'photo', data);
    return byId(id);
  });
}

/** What the customer sees on his page: never the cost, the supplier, the shops we asked or the team's own notes. */
export function requestView(x) {
  const file = (id) => `/api/sourcing/${x.track_token}/file/${id}`;
  const photos = photoList(x).map(file);
  return {
    number: x.number, token: x.track_token, title: x.title, details: x.details, link: x.link, kind: x.kind, audience: x.audience, brand: x.brand, size: x.size, color: x.color, qty: x.qty, budget: x.budget,
    status: x.status, quotePrice: x.quote_price, quoteDays: x.quote_days, note: x.admin_note, createdAt: x.created_at, updatedAt: x.updated_at, firstName: String(x.name).split(' ')[0], needsAddress: !x.address,
    photos, photo: photos[0] || null, asks: json(x.asks_json, []).filter((k) => ASKS[k]).map((key) => ({ key, label: ASKS[key] })), canComplete: ['new', 'info', 'quoted'].includes(x.status),
    messages: q.all('SELECT * FROM sourcing_messages WHERE request_id=? ORDER BY id', [x.id]).map((m) => ({ id: m.id, who: m.who, body: m.body, image: m.file_id ? file(m.file_id) : null, createdAt: m.created_at })),
  };
}
export function adminView(x) {
  if (!x.photo_key) { x.photo_key = newKey(); q.run('UPDATE sourcing_requests SET photo_key=? WHERE id=?', [x.photo_key, x.id]); }
  const v = requestView(x); const list = photoList(x);
  return { ...x, asked_json: undefined, asks_json: undefined, asked: json(x.asked_json, []), asks: v.asks, photos: v.photos, photo: v.photo, sharePhotos: list.map((id) => `/api/sourcing/photo/${x.photo_key}/${id}`), missing: missingOf(x, list), messages: v.messages, unread: !!x.unread };
}

export async function addMessage(x, who, body, buffer) {
  const data = buffer ? await toJpeg(buffer) : null;
  tx(() => {
    const file = data ? addFile(x.id, 'message', data) : null;
    insert('sourcing_messages', { request_id: x.id, who, body: body || null, file_id: file, created_at: now() });
    touch(x.id, { unread: who === 'customer' ? 1 : 0 });
  });
  if (who === 'team') tell(x, 'رسالة من Twist', (body || 'بعتنالك صورة').slice(0, 140));
}

/** The team asks for what is missing; the customer finds the questions on his page. Returns the WhatsApp text, for the team to send by hand. */
export async function askCustomer(x, keys, note) {
  if (!['new', 'info', 'quoted'].includes(x.status)) throw new AppError(409, 'sourcing_closed', 'الطلب ده عدّى مرحلة التفاصيل.');
  const body = [keys.length ? `عشان نجيبلك «${x.title}» بالظبط محتاجين نعرف:\n${keys.map((k) => `• ${ASKS[k]}`).join('\n')}` : '', note].filter(Boolean).join('\n');
  await addMessage(x, 'team', body);
  touch(x.id, { status: 'info', asks_json: JSON.stringify([...new Set([...json(x.asks_json, []), ...keys])]) });
}

const DETAIL_LABEL = { details: 'الوصف', link: 'اللينك', brand: 'الماركة', size: 'المقاس', color: 'اللون', audience: 'لمين', qty: 'الكمية', budget: 'الميزانية', kind: 'النوع' };
const AUDIENCE_AR = { women: 'حريمي', men: 'رجالي', girls: 'بناتي', boys: 'ولادي', baby: 'بيبي' };
/** The customer completes the details: the product itself is updated, not just another message to read and copy by hand. */
export function completeDetails(x, fields, photos) {
  if (!['new', 'info', 'quoted'].includes(x.status)) throw new AppError(409, 'sourcing_closed', 'الطلب ده بيتجهّز. لو محتاج تغيّر حاجة ابعتلنا رسالة.');
  const set = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== ''));
  if (photoList(x).length + photos.length > MAX_PHOTOS) throw new AppError(422, 'validation_failed', `أقصى عدد ${MAX_PHOTOS} صور.`, { photos: 'too_many' });
  const said = [...Object.entries(set).filter(([k, v]) => String(x[k] ?? '') !== String(v)).map(([k, v]) => `${DETAIL_LABEL[k]}: ${k === 'audience' ? AUDIENCE_AR[v] : v}`), photos.length ? `ضاف ${photos.length === 1 ? 'صورة' : `${photos.length} صور`}` : ''].filter(Boolean);
  if (!said.length) return false;
  tx(() => {
    for (const data of photos) addFile(x.id, 'photo', data);
    const left = json(x.asks_json, []).filter((k) => !(k in set) && !(k === 'photo' && photos.length));
    insert('sourcing_messages', { request_id: x.id, who: 'customer', body: `كمّل التفاصيل:\n${said.join('\n')}`, created_at: now() });
    touch(x.id, { ...set, asks_json: JSON.stringify(left), unread: 1, ...(x.status === 'info' ? { status: 'new' } : {}) });
  });
  return true;
}

export function sendQuote(x, { price, days, note, cost, supplier }) {
  if (['ordered', 'arrived', 'delivered'].includes(x.status)) throw new AppError(409, 'sourcing_closed', 'المنتج اتطلب خلاص، السعر ما ينفعش يتغيّر من هنا.');
  touch(x.id, { quote_price: price, quote_days: days ?? null, status: 'quoted', unread: 0, ...(note !== undefined ? { admin_note: note } : {}), ...(cost !== undefined ? { cost_price: cost } : {}), ...(supplier !== undefined ? { supplier } : {}) });
  tell(x, 'السعر جاهز', `«${x.title}» بـ ${price} ج.م${days ? `، يوصلك خلال ${days} يوم` : ''}. شوفه ورد علينا.`);
}

/** accept → we order it · changes → not this price / not this one, keep looking · decline → he no longer wants it. */
export function answerQuote(x, answer, note) {
  if (x.status !== 'quoted') throw new AppError(409, 'sourcing_not_quoted', 'There is no price to answer yet.');
  tx(() => {
    insert('sourcing_messages', { request_id: x.id, who: 'customer', body: [answer === 'accept' ? `وافق على السعر ${x.quote_price ?? ''} ج.م` : answer === 'changes' ? 'طلب تعديل على العرض' : 'مش عاوز يكمّل', note].filter(Boolean).join('\n'), created_at: now() });
    touch(x.id, { status: answer === 'accept' ? 'approved' : answer === 'changes' ? 'new' : 'cancelled', unread: 1 });
  });
}

const NEWS = { approved: ['تمام، بنجهّزه', 'سجّلنا موافقتك وبدأنا نجيبه.'], ordered: ['طلبنا المنتج', 'المنتج اتطلب وفي الطريق لينا.'], arrived: ['المنتج وصل عندنا', 'هنكلمك نحدد ميعاد تعاينه وتستلمه.'], delivered: ['اتسلّم', 'مبروك عليك، ونورتنا.'], cancelled: ['الطلب اتلغى', 'لو لسه محتاجه ابعتلنا رسالة من صفحة طلبك.'] };
export function patchRequest(x, b) {
  const set = Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined));
  if (!Object.keys(set).length) return;
  touch(x.id, { ...set, unread: 0 });
  if (set.status && set.status !== x.status) {
    if (set.status === 'quoted' && (set.quote_price ?? x.quote_price) != null) tell(x, 'السعر جاهز', `«${x.title}» بـ ${set.quote_price ?? x.quote_price} ج.م. شوفه ورد علينا.`);
    else if (NEWS[set.status]) tell(x, NEWS[set.status][0], `${x.title}: ${NEWS[set.status][1]}`);
  }
}
export const markSeen = (id) => q.run('UPDATE sourcing_requests SET unread=0 WHERE id=?', [id]);

/** The shops that were asked, and what each one said. One entry per shop; asking again keeps its answer. */
export function markAsked(x, stores, via) {
  const list = json(byId(x.id).asked_json, []);
  for (const s of stores) { const old = list.find((a) => a.id === s.id); if (old) Object.assign(old, { at: new Date().toISOString(), via }); else list.push({ id: s.id, name: s.name, at: new Date().toISOString(), via, answer: null, price: null, note: '' }); }
  touch(x.id, { asked_json: JSON.stringify(list) });
  return list;
}
export function storeAnswer(x, storeId, { answer, price, note }) {
  const list = json(x.asked_json, []); const a = list.find((s) => s.id === storeId);
  if (!a) throw new AppError(404, 'not_found', 'المحل ده ما اتسألش.');
  Object.assign(a, { answer, price: answer === 'yes' ? price ?? null : null, note: note || '', answeredAt: answer ? new Date().toISOString() : null });
  touch(x.id, { asked_json: JSON.stringify(list) });
}
export function deleteRequest(id) { tx(() => { for (const t of ['sourcing_files', 'sourcing_messages']) q.run(`DELETE FROM ${t} WHERE request_id=?`, [id]); q.run('DELETE FROM sourcing_requests WHERE id=?', [id]); }); }
