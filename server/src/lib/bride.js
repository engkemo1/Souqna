/**
 * «جهاز العروسة»: a bride writes everything she needs and her budget; the team finds choices for each thing within her budget or close to it,
 * publishes them on her own page, and she picks. No account is needed: the page's private link is the key.
 * What the team pays and where a thing comes from (cost, supplier, the shop's page) never leaves the admin.
 */
import crypto from 'node:crypto';
import { q, db, insert, tx } from '../db/index.js';
import { AppError } from './errors.js';
import { serializeCards } from './serialize.js';
import { notifyPrivate } from './private-push.js';
import { toWebp } from './custom-design.js';

export const BRIDE_STATUSES = ['new', 'preparing', 'ready', 'confirmed', 'buying', 'delivered', 'cancelled'];
export const BRIDE_GROUPS = ['home', 'out', 'linen', 'kitchen', 'care', 'other'];
export const MAX_ITEMS = 120;
/** She can change the list and her picks until she confirms. */
const OPEN = ['new', 'preparing', 'ready'];

db.exec(`CREATE TABLE IF NOT EXISTS bride_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL, track_token TEXT NOT NULL UNIQUE, buyer_id INTEGER, name TEXT NOT NULL, phone TEXT NOT NULL,
  wedding_date TEXT, budget INTEGER, sizes TEXT, notes TEXT, contact_pref TEXT NOT NULL DEFAULT 'whatsapp', status TEXT NOT NULL DEFAULT 'new', deposit INTEGER, admin_note TEXT,
  published_at TEXT, confirmed_at TEXT, seen_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bride_items (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, grp TEXT NOT NULL DEFAULT 'other', name TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 1, note TEXT, more_note TEXT, bought INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_bride_items ON bride_items(request_id);
CREATE TABLE IF NOT EXISTS bride_options (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, item_id INTEGER NOT NULL, title TEXT NOT NULL, price INTEGER NOT NULL, note TEXT, product_id INTEGER,
  cost INTEGER, supplier TEXT, supplier_phone TEXT, live INTEGER NOT NULL DEFAULT 0, picked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_bride_options ON bride_options(request_id);
CREATE INDEX IF NOT EXISTS idx_bride_options_item ON bride_options(item_id);
CREATE TABLE IF NOT EXISTS bride_files (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, option_id INTEGER, kind TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_bride_files ON bride_files(request_id);
CREATE INDEX IF NOT EXISTS idx_bride_files_option ON bride_files(option_id);
CREATE TABLE IF NOT EXISTS bride_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, who TEXT NOT NULL, body TEXT, file_id INTEGER, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_bride_messages ON bride_messages(request_id);`);

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const setRow = (table, id, set) => { const k = Object.keys(set); if (k.length) q.run(`UPDATE ${table} SET ${k.map((x) => `${x}=?`).join(', ')} WHERE id=?`, [...Object.values(set), id]); };
const touch = (id, extra = {}) => setRow('bride_requests', id, { ...extra, updated_at: now() });
const gone = (what = 'Not found.') => new AppError(404, 'not_found', what);
const closed = () => new AppError(409, 'bride_closed', 'The choices are confirmed. Send us a message to change something.');
const addFile = (requestId, optionId, kind, data) => insert('bride_files', { request_id: requestId, option_id: optionId, kind, data, created_at: now() });
const tell = (x, title, body) => notifyPrivate({ token: x.track_token, buyerId: x.buyer_id, kind: 'bride', title, body, url: `/bride/${x.track_token}` });

export const byId = (id) => { const x = q.get('SELECT * FROM bride_requests WHERE id=?', [id]); if (!x) throw gone('Request not found.'); return x; };
export const byToken = (t) => (/^[A-Za-z0-9_-]{10,40}$/.test(String(t)) ? q.get('SELECT * FROM bride_requests WHERE track_token=?', [t]) : null);
export const fileOf = (requestId, id) => q.get('SELECT data FROM bride_files WHERE id=? AND request_id=?', [id, requestId])?.data || null;
export const requestsOfBuyer = (buyerId) => q.all('SELECT number, track_token AS token, status, created_at AS createdAt FROM bride_requests WHERE buyer_id=? ORDER BY id DESC LIMIT 10', [buyerId]);

export async function createBride(fields, items, photos) {
  const files = []; for (const p of photos) files.push(await toWebp(p));
  return tx(() => {
    const id = insert('bride_requests', { ...fields, number: `BR-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomInt(1000, 9999)}`, track_token: crypto.randomBytes(12).toString('base64url'), created_at: now(), updated_at: now() });
    for (const it of items) insert('bride_items', { request_id: id, grp: it.group, name: it.name, qty: it.qty, note: it.note || null, created_at: now() });
    for (const f of files) addFile(id, null, 'photo', f);
    return byId(id);
  });
}

/** The site's own product behind a choice: its photos, its page, and whether it can still be bought. */
function productCards(ids) {
  if (!ids.length) return new Map();
  const rows = q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name, s.whatsapp AS store_whatsapp, (p.status='active' AND s.status='active') AS sellable FROM products p JOIN stores s ON s.id=p.store_id WHERE p.id IN (${ids.map(() => '?').join(',')})`, ids);
  const cards = serializeCards(rows);
  return new Map(rows.map((r, i) => [r.id, { row: r, card: cards[i], images: [cards[i].image, cards[i].hoverImage].filter(Boolean).map((m) => `${m.base}/${(m.sizes.find((s) => s.width >= 700) || m.sizes.at(-1)).name}.webp`), link: `/s/${r.store_slug}/p/${r.slug}`, available: !!r.sellable && !(r.track_stock && r.stock <= 0) }]));
}
export const productFor = (id) => productCards([id]).get(id) || null;

/** The whole request. `admin` adds the choices that are not published yet, and the private cost and supplier. */
export function brideView(x, { admin = false } = {}) {
  const url = (id) => (id ? `/api/bride/${x.track_token}/file/${id}` : null);
  const files = q.all('SELECT id, option_id, kind FROM bride_files WHERE request_id=? ORDER BY id', [x.id]);
  const options = q.all(`SELECT * FROM bride_options WHERE request_id=? ${admin ? '' : 'AND live=1'} ORDER BY id`, [x.id]);
  const products = productCards([...new Set(options.map((o) => o.product_id).filter(Boolean))]);
  const byItem = new Map();
  for (const o of options) {
    const p = o.product_id ? products.get(o.product_id) : null;
    const view = { id: o.id, title: o.title, price: o.price, note: o.note, picked: o.picked, images: [...files.filter((f) => f.option_id === o.id).map((f) => url(f.id)), ...(p?.images || [])]};
    // where a thing comes from (a supplier, a shop, even the site's own page) is the team's business: she only sees the thing and its price
    if (admin) Object.assign(view, { link: p?.link || null, live: !!o.live, cost: o.cost, supplier: o.supplier || p?.row.store_name || null, supplierPhone: o.supplier_phone || p?.row.store_whatsapp || null, productId: o.product_id, available: o.product_id ? !!p?.available : true });
    byItem.set(o.item_id, [...(byItem.get(o.item_id) || []), view]);
  }
  const items = q.all('SELECT * FROM bride_items WHERE request_id=? ORDER BY id', [x.id]).map((it) => ({ id: it.id, group: it.grp, name: it.name, qty: it.qty, note: it.note, moreNote: it.more_note, bought: !!it.bought, options: byItem.get(it.id) || [] }));
  const picks = items.flatMap((it) => it.options.filter((o) => o.picked > 0));
  const total = picks.reduce((s, o) => s + o.picked * o.price, 0);
  const view = {
    number: x.number, token: x.track_token, status: x.status, open: OPEN.includes(x.status), firstName: String(x.name).split(' ')[0], weddingDate: x.wedding_date, budget: x.budget, sizes: x.sizes, notes: x.notes, deposit: x.deposit,
    createdAt: x.created_at, publishedAt: x.published_at, confirmedAt: x.confirmed_at, photos: files.filter((f) => f.kind === 'photo').map((f) => url(f.id)), items,
    total, chosen: items.filter((it) => it.options.some((o) => o.picked > 0)).length, withOptions: items.filter((it) => it.options.length).length, bought: items.filter((it) => it.bought).length,
    messages: q.all('SELECT * FROM bride_messages WHERE request_id=? ORDER BY id', [x.id]).map((m) => ({ id: m.id, who: m.who, body: m.body, image: url(m.file_id), createdAt: m.created_at })),
  };
  if (!admin) return view;
  const costed = picks.filter((o) => o.cost != null);
  return { ...view, id: x.id, name: x.name, phone: x.phone, contactPref: x.contact_pref, adminNote: x.admin_note, unread: !x.seen_at, drafts: options.filter((o) => !o.live).length, cost: costed.reduce((s, o) => s + o.picked * o.cost, 0), profit: costed.reduce((s, o) => s + o.picked * (o.price - o.cost), 0), uncosted: picks.length - costed.length };
}

const itemOf = (x, id) => { const it = q.get('SELECT * FROM bride_items WHERE id=? AND request_id=?', [id, x.id]); if (!it) throw gone('Item not found.'); return it; };
const optionOf = (x, id) => { const o = q.get('SELECT * FROM bride_options WHERE id=? AND request_id=?', [id, x.id]); if (!o) throw gone('Choice not found.'); return o; };
const mustBeOpen = (x) => { if (!OPEN.includes(x.status)) throw closed(); };

/* ---------------------------------------------------------------- the bride */
export function addItem(x, it, { byBride = true } = {}) {
  if (byBride) mustBeOpen(x);
  if (q.val('SELECT COUNT(*) FROM bride_items WHERE request_id=?', [x.id]) >= MAX_ITEMS) throw new AppError(409, 'limit_reached', 'The list is full.');
  const id = insert('bride_items', { request_id: x.id, grp: it.group, name: it.name, qty: it.qty, note: it.note || null, created_at: now() });
  touch(x.id, byBride ? { seen_at: null } : {}); return id;
}
export function editItem(x, id, body, { byBride = true } = {}) {
  if (byBride) mustBeOpen(x);
  itemOf(x, id); const { group, ...rest } = body;
  setRow('bride_items', id, { ...rest, ...(group ? { grp: group } : {}) }); touch(x.id, byBride ? { seen_at: null } : {});
}
export function removeItem(x, id, { byBride = true } = {}) {
  mustBeOpen(x); itemOf(x, id);
  tx(() => { q.run('DELETE FROM bride_files WHERE option_id IN (SELECT id FROM bride_options WHERE item_id=?)', [id]); q.run('DELETE FROM bride_options WHERE item_id=?', [id]); q.run('DELETE FROM bride_items WHERE id=?', [id]); touch(x.id, byBride ? { seen_at: null } : {}); });
}
/** picked = how many she wants of this choice (0 = not this one). She may split a thing between two choices. */
export function pick(x, optionId, picked) {
  mustBeOpen(x); const o = optionOf(x, optionId);
  if (!o.live) throw gone('Choice not found.');
  tx(() => { q.run('UPDATE bride_options SET picked=? WHERE id=?', [picked, o.id]); if (picked) q.run('UPDATE bride_items SET more_note=NULL WHERE id=?', [o.item_id]); touch(x.id); });
}
/** «مش عاجبني، عاوزة غيرهم» */
export function askMore(x, itemId, note) { mustBeOpen(x); const it = itemOf(x, itemId); q.run('UPDATE bride_items SET more_note=? WHERE id=?', [note || 'عاوزة اختيارات تانية', it.id]); touch(x.id, { seen_at: null }); return it; }
export function confirm(x) {
  if (x.status !== 'ready') throw closed();
  if (!q.get('SELECT 1 AS y FROM bride_options WHERE request_id=? AND picked>0 LIMIT 1', [x.id])) throw new AppError(422, 'bride_empty', 'Pick at least one thing first.');
  touch(x.id, { status: 'confirmed', confirmed_at: now(), seen_at: null });
}

export async function addMessage(x, who, body, file) {
  const data = file ? await toWebp(file) : null;
  tx(() => { const fileId = data ? addFile(x.id, null, 'message', data) : null; insert('bride_messages', { request_id: x.id, who, body: body || null, file_id: fileId, created_at: now() }); touch(x.id, { seen_at: who === 'customer' ? null : now() }); });
  if (who === 'team') tell(x, 'رسالة جديدة عن جهازك', body || 'بعتنالك صورة. افتحي صفحتك وشوفيها.');
}

/* ---------------------------------------------------------------- the team */
/** A choice for one thing: with photos from the phone, from one of the site's products, or copied from a choice made for another bride. */
export async function addOption(x, itemId, body, photos) {
  itemOf(x, itemId);
  if (['delivered', 'cancelled'].includes(x.status)) throw new AppError(409, 'bride_closed', 'الطلب ده مقفول. غيّر حالته الأول.');
  let from = null; let product = null;
  if (body.copy_from) { from = q.get('SELECT * FROM bride_options WHERE id=?', [body.copy_from]); if (!from) throw gone('Choice not found.'); }
  const productId = body.product_id ?? from?.product_id ?? null;
  if (productId) { product = productFor(productId); if (!product && body.product_id) throw gone('Product not found.'); }
  const price = body.price ?? from?.price ?? product?.card.price;
  const title = body.title || from?.title || product?.card.name.ar;
  if (!title) throw new AppError(422, 'validation_failed', 'اكتب اسم الاختيار.', { title: 'required' });
  if (price == null) throw new AppError(422, 'validation_failed', 'اكتب السعر.', { price: 'required' });
  const files = []; for (const p of photos) files.push(await toWebp(p));
  return tx(() => {
    const id = insert('bride_options', { request_id: x.id, item_id: itemId, title, price, note: body.note ?? from?.note ?? null, product_id: product ? productId : null, cost: body.cost ?? from?.cost ?? null, supplier: body.supplier || from?.supplier || null, supplier_phone: body.supplier_phone || from?.supplier_phone || null, created_at: now() });
    if (from && !files.length) for (const f of q.all('SELECT data FROM bride_files WHERE option_id=? ORDER BY id', [from.id])) addFile(x.id, id, 'option', f.data);
    for (const f of files) addFile(x.id, id, 'option', f);
    touch(x.id, x.status === 'new' ? { status: 'preparing' } : {}); return id;
  });
}
export async function editOption(x, id, body, photos) {
  const o = optionOf(x, id);
  if (body.price != null && body.price !== o.price && o.picked && !OPEN.includes(x.status)) throw new AppError(409, 'bride_confirmed', 'العروسة أكدت على السعر ده. رجّع الطلب لـ«بتختار» الأول.');
  const files = []; for (const p of photos) files.push(await toWebp(p));
  tx(() => { setRow('bride_options', id, body); if (files.length) { q.run('DELETE FROM bride_files WHERE option_id=?', [id]); for (const f of files) addFile(x.id, id, 'option', f); } touch(x.id); });
}
export function removeOption(x, id) {
  const o = optionOf(x, id);
  if (o.picked && !OPEN.includes(x.status)) throw new AppError(409, 'bride_confirmed', 'العروسة اختارت ده وأكدت. رجّع الطلب لـ«بتختار» الأول.');
  tx(() => { q.run('DELETE FROM bride_files WHERE option_id=?', [id]); q.run('DELETE FROM bride_options WHERE id=?', [id]); touch(x.id); });
}
/** Shows her everything prepared so far, in one go, and tells her once. */
export function publish(x) {
  if (!OPEN.includes(x.status)) throw new AppError(409, 'bride_closed', 'العروسة أكدت اختياراتها. رجّع الطلب لـ«بتختار» الأول.');
  const n = q.val('SELECT COUNT(*) FROM bride_options WHERE request_id=? AND live=0', [x.id]);
  if (!n) throw new AppError(422, 'nothing_new', 'مفيش اختيارات جديدة تتنشر.');
  tx(() => {
    q.run('UPDATE bride_items SET more_note=NULL WHERE id IN (SELECT item_id FROM bride_options WHERE request_id=? AND live=0)', [x.id]);
    q.run('UPDATE bride_options SET live=1 WHERE request_id=?', [x.id]); touch(x.id, { status: 'ready', published_at: now(), seen_at: now() });
  });
  tell(x, x.published_at ? 'اختيارات جديدة في جهازك' : 'اختيارات جهازك جاهزة', `${n} ${n > 10 ? 'اختيار' : 'اختيارات'} بالصور والأسعار مستنية رأيك. افتحي واختاري اللي يعجبك.`);
  return n;
}
const NEWS = { buying: ['بنجهّز جهازك دلوقتي', 'بنجيب اللي اخترتيه، وهتشوفي كل حاجة وهي بتتجاب.'], delivered: ['جهازك وصل', 'ألف مبروك! قوليلنا رأيك.'] };
export function patchBride(x, body) {
  // back to choosing: the old confirmation no longer counts
  touch(x.id, { ...body, ...(OPEN.includes(body.status) ? { confirmed_at: null } : {}), seen_at: now() });
  if (body.status && body.status !== x.status && NEWS[body.status]) tell(x, ...NEWS[body.status]);
}
export const markSeen = (id) => q.run('UPDATE bride_requests SET seen_at=? WHERE id=? AND seen_at IS NULL', [now(), id]);
export const deleteBride = (id) => tx(() => { for (const t of ['bride_files', 'bride_messages', 'bride_options', 'bride_items']) q.run(`DELETE FROM ${t} WHERE request_id=?`, [id]); q.run('DELETE FROM bride_requests WHERE id=?', [id]); });

export function listBrides(status) {
  return q.all(`SELECT b.*, (SELECT COUNT(*) FROM bride_items i WHERE i.request_id=b.id) AS items, (SELECT COUNT(*) FROM bride_items i WHERE i.request_id=b.id AND i.bought=1) AS bought,
      (SELECT COUNT(DISTINCT item_id) FROM bride_options o WHERE o.request_id=b.id) AS covered, (SELECT COUNT(DISTINCT item_id) FROM bride_options o WHERE o.request_id=b.id AND o.picked>0) AS chosen,
      (SELECT COALESCE(SUM(picked*price),0) FROM bride_options o WHERE o.request_id=b.id) AS total, (SELECT COUNT(*) FROM bride_items i WHERE i.request_id=b.id AND i.more_note IS NOT NULL) AS more
    FROM bride_requests b ${status ? 'WHERE b.status=?' : ''} ORDER BY (b.status='new') DESC, (b.status IN ('delivered','cancelled')) ASC, b.updated_at DESC LIMIT 200`, status ? [status] : [])
    .map((b) => ({ id: b.id, number: b.number, name: b.name, phone: b.phone, status: b.status, weddingDate: b.wedding_date, budget: b.budget, items: b.items, covered: b.covered, chosen: b.chosen, bought: b.bought, more: b.more, total: b.total, unread: !b.seen_at, createdAt: b.created_at }));
}
/** Choices made before, for any bride, to use again: the newest one of each title and supplier. */
export function library(term) {
  const like = `%${String(term || '').trim().slice(0, 60)}%`;
  return q.all(`SELECT o.id, o.title, o.price, o.cost, o.supplier, o.note, i.name AS item, b.track_token AS token, (SELECT id FROM bride_files f WHERE f.option_id=o.id ORDER BY f.id LIMIT 1) AS file_id
    FROM bride_options o JOIN bride_items i ON i.id=o.item_id JOIN bride_requests b ON b.id=o.request_id
    WHERE o.product_id IS NULL AND (o.title LIKE ? OR i.name LIKE ? OR o.supplier LIKE ?) AND o.id IN (SELECT MAX(id) FROM bride_options GROUP BY title, COALESCE(supplier,'')) ORDER BY o.id DESC LIMIT 40`, [like, like, like])
    .map(({ token, file_id: f, ...o }) => ({ ...o, image: f ? `/api/bride/${token}/file/${f}` : null }));
}
export const suppliers = () => q.all("SELECT supplier AS name, MAX(supplier_phone) AS phone FROM bride_options WHERE supplier IS NOT NULL AND supplier<>'' GROUP BY supplier ORDER BY MAX(id) DESC LIMIT 60");
