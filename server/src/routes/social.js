/** What shoppers say to each other and to the shops: questions under a product, a friends' vote, a shared list, the shops nearby, customers' photos. */
import { Router } from 'express';
import { BUDGETS } from '@souqna/shared';
import { occasionPage } from '../lib/occasion-pages.js';
import { z } from 'zod';
import { q } from '../db/index.js';
import { h, notFound } from '../lib/errors.js';
import { buyerFromReq } from '../lib/buyers.js';
import { checkRateLimit } from '../lib/rate-limit.js';
import { adminQuestions, answerQuestion, askQuestion, questionsOf, shopQuestions } from '../lib/product-questions.js';
import { createList, createPoll, listView, pollView, updateList, votePoll } from '../lib/friends-share.js';
import { followShortLinks, locatedStores, nearStores, wornWall } from '../lib/near-stores.js';

const r = Router();
const limit = (req, what, max) => checkRateLimit(`public:${what}:${req.ip}`, { max, windowMs: 10 * 60e3, code: 'rate_limited', message: 'محاولات كتير. استنى شوية وجرّب تاني.' });
const mine = (res) => res.set('Cache-Control', 'private, no-store');

function productOf(req) {
  const p = q.get("SELECT p.*, s.name_ar AS s_name FROM products p JOIN stores s ON s.id=p.store_id WHERE s.slug=? AND (p.slug=? OR CAST(p.id AS TEXT)=?) AND p.status='active' AND s.status='active'", [req.params.slug, req.params.pslug, req.params.pslug]);
  if (!p) throw notFound('Product');
  return p;
}
r.get('/stores/:slug/products/:pslug/questions', h((req, res) => {
  const p = productOf(req);
  mine(res).json(questionsOf(p.id, { buyerId: buyerFromReq(req)?.id, keys: String(req.query.mine || '').split(',') }));
}));
r.post('/stores/:slug/products/:pslug/questions', h((req, res) => {
  limit(req, 'question', 8);
  const p = productOf(req); const b = z.object({ text: z.string().max(1000), name: z.string().max(80).optional(), key: z.string().max(40).optional() }).parse(req.body); const buyer = buyerFromReq(req);
  const made = askQuestion({ product: p, store: { id: p.store_id, name_ar: p.s_name }, text: b.text, name: b.name, key: b.key, buyer });
  mine(res).status(201).json({ ...made, ...questionsOf(p.id, { buyerId: buyer?.id, keys: [made.key] }) });
}));

const pieces = z.array(z.number().int().positive());
r.post('/polls', h((req, res) => { limit(req, 'poll', 20); res.status(201).json(createPoll({ ...z.object({ productIds: pieces.min(2).max(4), name: z.string().max(60).optional(), question: z.string().max(200).optional() }).parse(req.body), buyer: buyerFromReq(req) })); }));
r.get('/polls/:token', h((req, res) => mine(res).json(pollView(req.params.token, { voter: String(req.query.voter || ''), key: String(req.get('x-owner-key') || '') }))));
r.post('/polls/:token/vote', h((req, res) => { limit(req, 'vote', 60); mine(res).json(votePoll(req.params.token, z.object({ voter: z.string().regex(/^[A-Za-z0-9]{12,40}$/), productId: z.number().int().positive(), name: z.string().max(60).optional() }).parse(req.body))); }));
r.post('/lists', h((req, res) => { limit(req, 'list', 20); res.status(201).json(createList({ ...z.object({ productIds: pieces.min(1).max(100), title: z.string().max(100).optional(), name: z.string().max(60).optional() }).parse(req.body), buyer: buyerFromReq(req) })); }));
r.get('/lists/:token', h((req, res) => mine(res).json(listView(req.params.token))));
r.put('/lists/:token', h((req, res) => { limit(req, 'list', 40); res.json(updateList(req.params.token, { ...z.object({ productIds: pieces.max(100).optional(), title: z.string().max(100).optional() }).parse(req.body), key: String(req.get('x-owner-key') || '') })); }));

let lastLook = 0;
r.get('/near-stores', h((req, res) => {
  if (process.env.NODE_ENV !== 'test' && Date.now() - lastLook > 10 * 60e3) { lastLook = Date.now(); followShortLinks().catch(() => {}); } // shops that gave a short map link
  const pt = z.object({ lat: z.coerce.number().min(21).max(32.5), lng: z.coerce.number().min(24).max(37.5) }).safeParse(req.query);
  res.set('Cache-Control', 'private, max-age=60').json({ located: locatedStores(), items: pt.success ? nearStores(pt.data.lat, pt.data.lng) : [] });
}));
const kept = new Map(); // the same answer for everybody, kept two minutes
r.get('/occasions/:key', h((req, res) => {
  const max = BUDGETS.includes(Number(req.query.max)) ? Number(req.query.max) : 0; const id = `${req.params.key}|${max}`; let hit = kept.get(id);
  if (!hit || Date.now() - hit.at > 120e3) { const page = occasionPage(req.params.key, { max }); if (!page) throw notFound('Page'); hit = { at: process.env.NODE_ENV === 'test' ? 0 : Date.now(), page }; kept.set(id, hit); }
  res.set('Cache-Control', 'public, max-age=120').json({ ...hit.page, budgets: BUDGETS, max });
}));
r.get('/worn', h((_req, res) => res.set('Cache-Control', 'public, max-age=300').json({ items: wornWall() })));
export default r;

/** Inside the owner router (its sign-in and staff roles already apply) and the admin router (the «reviews» permission). */
export function mountOwnerQuestions(owner) {
  owner.get('/questions', h((req, res) => res.json(shopQuestions(req.store.id, String(req.query.status || '')))));
  owner.put('/questions/:id', h((req, res) => res.json({ item: answerQuestion(req.params.id, { storeId: req.store.id, by: 'shop', answer: z.object({ answer: z.string().max(1200) }).parse(req.body).answer }) })));
}
export function mountAdminQuestions(admin) {
  admin.get('/questions', h((req, res) => res.json(adminQuestions(String(req.query.status || '')))));
  admin.put('/questions/:id', h((req, res) => res.json({ item: answerQuestion(req.params.id, { by: 'twist', ...z.object({ answer: z.string().max(1200).optional(), hidden: z.boolean().optional() }).parse(req.body) }) })));
}
