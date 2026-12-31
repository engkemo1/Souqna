import { q, update } from '../db/index.js';
import { AppError } from './errors.js';
import { hoursColumns } from './hours.js';
import { applicationOf, pageColumns } from './store-applications.js';

/** «كمّل محلك»: the few things a new shop is asked for after it is approved, not while it signs up. null = nothing to show: all done, or a shop that has been here a while. */
const GOAL = 5; const FRESH_DAYS = 45;
export function shopSetup(storeId) {
  const s = q.get('SELECT * FROM stores WHERE id=?', [storeId]); const a = applicationOf(s);
  const products = q.val("SELECT COUNT(*) FROM products WHERE store_id=? AND status='active'", [storeId]) || 0;
  const items = [
    { key: 'products', done: products >= GOAL, count: Math.min(products, GOAL), goal: GOAL },
    { key: 'logo', done: !!s.logo_media_id },
    { key: 'cover', done: !!s.cover_media_id },
    ...(a.sellsFrom === 'home' || a.sellsFrom === 'online' ? [] : [{ key: 'hours', done: !!(s.hours_json || (s.opens_at && s.closes_at)) }]),
    { key: 'page', done: !!(s.instagram || s.facebook || s.tiktok) },
  ];
  const since = Date.parse(a.reviewedAt || s.created_at || ''); const fresh = products < GOAL || (Number.isFinite(since) && Date.now() - since < FRESH_DAYS * 864e5);
  return fresh && items.some((i) => !i.done) ? { items } : null;
}

/** Saves one answer straight from the list. A bare page name needs its site; a link says it by itself. */
export function saveSetup(storeId, { page, site, hours }) {
  const set = {};
  if (page) {
    let found = Object.entries(pageColumns(page)).filter(([, v]) => v);
    if (!found.length && site && /^@?[\w.-]{2,60}$/.test(page)) found = [[site, page.replace(/^@/, '')]];
    if (!found.length) throw new AppError(422, 'validation_failed', 'اكتب اسم الصفحة بالإنجليزي زي ما هو في اللينك، أو الصق اللينك.', { page: 'page_unclear' });
    Object.assign(set, Object.fromEntries(found));
  }
  if (hours) Object.assign(set, hoursColumns(hours));
  if (Object.keys(set).length) update('stores', storeId, set);
  return shopSetup(storeId);
}
