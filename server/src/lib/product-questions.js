/**
 * «اسأل عن القطعة»: a shopper asks under the product, the shop or the Twist team answers, and the answer stays there for everybody.
 *   - Only answered questions are public; the one who asked sees his own right away (an account, or the private key his phone keeps).
 *   - The shop and the team are told about every question; whoever is first answers. Phone numbers and links are taken out of both sides.
 */
import crypto from 'node:crypto';
import { q, db, insert } from '../db/index.js';
import { AppError } from './errors.js';
import { bi } from './serialize.js';
import { mediaMap } from './media.js';
import { notifyBuyer } from './buyers.js';
import { notifyStore } from './push.js';
import { notifyPlatformAlert } from './whatsapp.js';

db.exec(`CREATE TABLE IF NOT EXISTS product_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL,
  buyer_id INTEGER, ask_key TEXT NOT NULL,
  name TEXT, body TEXT NOT NULL,
  answer TEXT, answered_by TEXT,            -- shop | twist
  status TEXT NOT NULL DEFAULT 'new',       -- new | answered | hidden
  created_at TEXT NOT NULL, answered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pq_product ON product_questions(product_id, status, id);
CREATE INDEX IF NOT EXISTS idx_pq_store ON product_questions(store_id, status, id);
CREATE INDEX IF NOT EXISTS idx_pq_status ON product_questions(status, id);`);

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
/** Plain text, without numbers to call and links to follow. */
export const cleanTalk = (v, max) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/[<>\u0000-\u0008\u000B-\u001F\u007F\u200E\u200F\u202A-\u202E]/g, ' ')
  .replace(/(https?:\/\/|www\.)\S+/gi, '').replace(/[+٠-٩۰-۹\d][٠-٩۰-۹\d\s-]{7,}[٠-٩۰-۹\d]/g, ' ').replace(/[ \t]{2,}/g, ' ').trim().slice(0, max);

const firstName = (v) => String(v || '').trim().split(/\s+/)[0].slice(0, 20);
const publicRow = (r, mine = false) => ({ id: r.id, name: firstName(r.name) || null, text: r.body, answer: r.answer || null, by: r.answered_by || null, at: r.created_at, answeredAt: r.answered_at || null, ...(mine ? { mine: true, waiting: r.status === 'new' } : {}) });

export function questionsOf(productId, { buyerId = null, keys = [] } = {}) {
  const own = keys.filter((k) => /^[a-z0-9]{16,40}$/i.test(k)).slice(0, 20);
  const mine = (r) => (buyerId && r.buyer_id === buyerId) || own.includes(r.ask_key);
  const rows = q.all("SELECT * FROM product_questions WHERE product_id=? AND status IN ('answered','new') ORDER BY (status='new') DESC, id DESC LIMIT 200", [productId]).filter((r) => r.status === 'answered' || mine(r));
  return { items: rows.slice(0, 50).map((r) => publicRow(r, mine(r))), total: rows.filter((r) => r.status === 'answered').length };
}

export function askQuestion({ product, store, text, name, buyer, key }) {
  const body = cleanTalk(text, 400);
  if (body.length < 4) throw new AppError(422, 'validation_failed', 'اكتب سؤالك (من غير أرقام ولا لينكات).', { text: 'too_short' });
  const askKey = /^[a-z0-9]{16,40}$/i.test(key || '') ? key : crypto.randomBytes(12).toString('hex');
  const same = q.get("SELECT * FROM product_questions WHERE product_id=? AND ask_key=? AND body=? AND status<>'hidden'", [product.id, askKey, body]);
  const id = same?.id || insert('product_questions', { product_id: product.id, store_id: store.id, buyer_id: buyer?.id || null, ask_key: askKey, name: cleanTalk(name || buyer?.name || '', 40) || null, body, created_at: now() });
  if (!same) {
    const line = `«${body.slice(0, 140)}»\n${product.name_ar}`;
    try { notifyStore(store.id, { title: 'سؤال جديد من عميل 💬', body: line, url: '/dashboard/questions', tag: `question-${id}` }); } catch { /* best effort */ }
    try { notifyPlatformAlert(`سؤال جديد على منتج من ${store.name_ar} 💬\n${line}`, { url: '/admin/questions', wa: false }); } catch { /* best effort */ }
  }
  return { id, key: askKey };
}

const fullRows = (where, params, limit = 100) => {
  const rows = q.all(`SELECT x.*, p.name_ar AS p_name_ar, p.name_en AS p_name_en, p.slug AS p_slug, p.price AS p_price, s.slug AS s_slug, s.name_ar AS s_name_ar, s.name_en AS s_name_en,
      (SELECT pm.media_id FROM product_media pm WHERE pm.product_id=p.id ORDER BY pm.is_primary DESC, pm.position LIMIT 1) AS media_id
    FROM product_questions x JOIN products p ON p.id=x.product_id JOIN stores s ON s.id=x.store_id ${where} ORDER BY (x.status='new') DESC, x.id DESC LIMIT ${limit}`, params);
  const media = mediaMap(rows.map((r) => r.media_id));
  return rows.map((r) => ({ ...publicRow(r), status: r.status, product: { id: r.product_id, slug: r.p_slug, name: bi(r, 'p_name'), price: r.p_price, image: media.get(r.media_id) || null }, store: { slug: r.s_slug, name: bi(r, 's_name') } }));
};
const STATUS = ['new', 'answered', 'hidden'];
const counts = (storeId) => { const c = Object.fromEntries(q.all(`SELECT status, COUNT(*) AS n FROM product_questions ${storeId ? 'WHERE store_id=?' : ''} GROUP BY status`, storeId ? [storeId] : []).map((r) => [r.status, r.n])); return { new: c.new || 0, answered: c.answered || 0, hidden: c.hidden || 0 }; };
export const shopQuestions = (storeId, status) => ({ counts: counts(storeId), items: fullRows(`WHERE x.store_id=? AND x.status ${STATUS.includes(status) && status !== 'hidden' ? '=?' : "<>'hidden'"}`, STATUS.includes(status) && status !== 'hidden' ? [storeId, status] : [storeId]) });
export const adminQuestions = (status) => ({ counts: counts(), items: fullRows(STATUS.includes(status) ? 'WHERE x.status=?' : '', STATUS.includes(status) ? [status] : []) });
export const newQuestions = () => q.val("SELECT COUNT(*) FROM product_questions WHERE status='new'") || 0;
export const questionsSince = (since) => q.all("SELECT x.id, x.body, s.name_ar AS store_name, x.created_at AS at FROM product_questions x JOIN stores s ON s.id=x.store_id WHERE x.created_at > ? AND x.status<>'hidden' ORDER BY x.id DESC LIMIT 10", [since]);

/** [storeId] = a shop answers only its own. The team may also hide a question, or bring it back. */
export function answerQuestion(id, { storeId = null, answer, hidden, by }) {
  const r = q.get('SELECT * FROM product_questions WHERE id=?', [Number(id) || 0]);
  if (!r || (storeId && (r.store_id !== storeId || r.status === 'hidden'))) throw new AppError(404, 'not_found', 'Question not found.');
  if (hidden !== undefined && !storeId) q.run('UPDATE product_questions SET status=? WHERE id=?', [hidden ? 'hidden' : r.answer ? 'answered' : 'new', r.id]);
  if (answer !== undefined) {
    const text = cleanTalk(answer, 600);
    if (text.length < 2) throw new AppError(422, 'validation_failed', 'اكتب الرد (من غير أرقام ولا لينكات).', { answer: 'too_short' });
    q.run("UPDATE product_questions SET answer=?, answered_by=?, answered_at=?, status='answered' WHERE id=?", [text, by, now(), r.id]);
    if (r.buyer_id && !r.answer) {
      const p = q.get('SELECT p.slug, p.name_ar, s.slug AS store FROM products p JOIN stores s ON s.id=p.store_id WHERE p.id=?', [r.product_id]);
      if (p) notifyBuyer(r.buyer_id, { kind: 'question', title: 'جالك رد على سؤالك 💬', body: `${text.slice(0, 120)} · ${p.name_ar}`, url: `/s/${p.store}/p/${p.slug}` });
    }
  }
  return fullRows('WHERE x.id=?', [r.id])[0];
}
