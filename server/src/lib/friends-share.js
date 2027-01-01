/**
 * Links a shopper sends to friends, none of which needs an account:
 *   «رأي صحابي»: 2 to 4 pieces, every friend taps one (one vote per phone, it can be changed), open for a week.
 *   «قايمتي»: the pieces someone wants («هدومي للعيد»), always as its owner last left it.
 * The owner's key stays on the phone that made the link; the link itself only shows.
 */
import crypto from 'node:crypto';
import { q, db, insert } from '../db/index.js';
import { AppError } from './errors.js';
import { bi, serializeCards } from './serialize.js';
import { notifyBuyer } from './buyers.js';
import { cleanTalk } from './product-questions.js';

db.exec(`CREATE TABLE IF NOT EXISTS friend_polls (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL UNIQUE, owner_key TEXT NOT NULL, buyer_id INTEGER,
  name TEXT, question TEXT, products_json TEXT NOT NULL, created_at INTEGER NOT NULL, closes_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS friend_votes (
  poll_id INTEGER NOT NULL REFERENCES friend_polls(id) ON DELETE CASCADE, voter TEXT NOT NULL, product_id INTEGER NOT NULL, name TEXT, at INTEGER NOT NULL,
  PRIMARY KEY (poll_id, voter)
);
CREATE TABLE IF NOT EXISTS wish_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL UNIQUE, owner_key TEXT NOT NULL, buyer_id INTEGER,
  title TEXT NOT NULL, name TEXT, products_json TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);`);

const WEEK = 7 * 864e5;
const token = (n = 9) => crypto.randomBytes(n).toString('base64url').replace(/[-_]/g, 'x');
const ids = (json) => { try { return JSON.parse(json).map(Number).filter(Boolean); } catch { return []; } };
const safe = (a, b) => typeof a === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Cards in the given order; a piece that left the site is simply not there. */
export function cardsOf(list) {
  if (!list.length) return [];
  const rows = q.all(`SELECT p.*, s.slug AS store_slug, s.name_ar AS store_name_ar, s.name_en AS store_name_en FROM products p JOIN stores s ON s.id=p.store_id
    WHERE p.id IN (${list.map(() => '?').join(',')}) AND p.status='active' AND s.status='active' AND s.hidden=0`, list);
  const cards = new Map(serializeCards(rows).map((c, i) => [c.id, { ...c, store: { slug: rows[i].store_slug, name: bi(rows[i], 'store_name') } }]));
  return list.map((id) => cards.get(id)).filter(Boolean);
}

export function createPoll({ productIds, name, question, buyer }) {
  const list = [...new Set(productIds)]; const cards = cardsOf(list);
  if (cards.length < 2 || list.length > 4) throw new AppError(422, 'poll_size', 'اختار من 2 لـ 4 قطع متاحة.');
  const t = token(); const key = token(18); const now = Date.now();
  insert('friend_polls', { token: t, owner_key: key, buyer_id: buyer?.id || null, name: cleanTalk(name || buyer?.name || '', 30) || null, question: cleanTalk(question, 90) || null, products_json: JSON.stringify(cards.map((c) => c.id)), created_at: now, closes_at: now + WEEK });
  return { token: t, key };
}
const loadPoll = (t) => { const p = /^[A-Za-z0-9]{8,20}$/.test(t || '') ? q.get('SELECT * FROM friend_polls WHERE token=?', [t]) : null; if (!p) throw new AppError(404, 'not_found', 'Poll not found.'); return p; };

/** The result is kept from a friend until he votes, so he says what he thinks. */
export function pollView(t, { voter = '', key = '' } = {}) {
  const p = loadPoll(t); const owner = safe(key, p.owner_key); const open = Date.now() < p.closes_at;
  const votes = q.all('SELECT * FROM friend_votes WHERE poll_id=? ORDER BY at', [p.id]); const mine = votes.find((v) => v.voter === voter)?.product_id || null;
  const show = owner || !!mine || !open; const products = cardsOf(ids(p.products_json));
  return {
    token: p.token, name: p.name, question: p.question, open, closesAt: p.closes_at, owner, mine, total: votes.length,
    products: products.map((c) => ({ ...c, ...(show ? { votes: votes.filter((v) => v.product_id === c.id).length } : {}), ...(owner ? { voters: votes.filter((v) => v.product_id === c.id && v.name).map((v) => v.name) } : {}) })),
  };
}
export function votePoll(t, { voter, productId, name }) {
  const p = loadPoll(t);
  if (Date.now() >= p.closes_at) throw new AppError(409, 'poll_closed', 'التصويت خلص.');
  if (!ids(p.products_json).includes(productId)) throw new AppError(422, 'validation_failed', 'Choose one of the pieces.');
  const first = !q.get('SELECT 1 AS x FROM friend_votes WHERE poll_id=? AND voter=?', [p.id, voter]);
  if (first && (q.val('SELECT COUNT(*) FROM friend_votes WHERE poll_id=?', [p.id]) || 0) >= 500) throw new AppError(409, 'poll_closed', 'التصويت خلص.');
  const who = cleanTalk(name, 30) || null;
  q.run('INSERT INTO friend_votes (poll_id, voter, product_id, name, at) VALUES (?,?,?,?,?) ON CONFLICT(poll_id, voter) DO UPDATE SET product_id=excluded.product_id, name=COALESCE(excluded.name, name)', [p.id, voter, productId, who, Date.now()]);
  const n = q.val('SELECT COUNT(*) FROM friend_votes WHERE poll_id=?', [p.id]);
  if (first && p.buyer_id && (n === 1 || n === 3 || n % 10 === 0)) notifyBuyer(p.buyer_id, { kind: 'poll', title: n === 1 ? 'أول واحد قال رأيه 🗳️' : `${n} من صحابك صوّتوا 🗳️`, body: 'افتح وشوف اختاروا إيه.', url: `/vote/${p.token}` });
  return pollView(t, { voter });
}

export function createList({ productIds, title, name, buyer }) {
  const list = cardsOf([...new Set(productIds)].slice(0, 100)).map((c) => c.id); const label = cleanTalk(title, 50);
  if (!list.length) throw new AppError(422, 'list_empty', 'ضيف قطعة واحدة على الأقل.');
  const t = token(); const key = token(18); const now = Date.now();
  insert('wish_lists', { token: t, owner_key: key, buyer_id: buyer?.id || null, title: label || 'قايمتي', name: cleanTalk(name || buyer?.name || '', 30) || null, products_json: JSON.stringify(list), created_at: now, updated_at: now });
  return { token: t, key };
}
const loadList = (t) => { const l = /^[A-Za-z0-9]{8,20}$/.test(t || '') ? q.get('SELECT * FROM wish_lists WHERE token=?', [t]) : null; if (!l) throw new AppError(404, 'not_found', 'List not found.'); return l; };
export function updateList(t, { key, productIds, title }) {
  const l = loadList(t); if (!safe(key, l.owner_key)) throw new AppError(403, 'not_yours', 'This list belongs to someone else.');
  const list = productIds ? cardsOf([...new Set(productIds)].slice(0, 100)).map((c) => c.id) : ids(l.products_json);
  q.run('UPDATE wish_lists SET products_json=?, title=?, updated_at=? WHERE id=?', [JSON.stringify(list), cleanTalk(title, 50) || l.title, Date.now(), l.id]);
  return listView(t);
}
export function listView(t) { const l = loadList(t); return { token: l.token, title: l.title, name: l.name, updatedAt: l.updated_at, products: cardsOf(ids(l.products_json)) }; }

/** The card WhatsApp shows for the link: { title, desc, media } or null. */
export function shareCard(kind, t) {
  try {
    const v = kind === 'vote' ? pollView(t) : listView(t); const first = v.products[0]; if (!first) return null;
    const who = v.name ? `${v.name}` : '';
    return kind === 'vote'
      ? { title: `🗳️ ${v.question || (who ? `رأيك يهم ${who}: أنهي أحلى؟` : 'قول رأيك: أنهي أحلى؟')}`, desc: `${v.products.map((p, i) => `${i + 1}. ${p.name.ar}`).join(' · ')}. اختار بدوسة واحدة، من غير تسجيل.`, image: first.image }
      : { title: `💝 ${v.title}${who ? ` · ${who}` : ''}`, desc: `${v.products.length} قطعة من محلات بنها على تويست. افتح القايمة واطلب منها على طول.`, image: first.image };
  } catch { return null; }
}
