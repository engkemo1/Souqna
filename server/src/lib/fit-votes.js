/**
 * «المقاس طلع إيه؟»: one tap after delivery, no review needed. Together with the answers inside reviews it tells the next shopper what real buyers found.
 */
import { q, db } from '../db/index.js';
import { nowIso } from './util.js';
import './reviews.js'; // adds reviews.fit, which is read here

db.exec(`CREATE TABLE IF NOT EXISTS fit_votes (
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size TEXT, fit TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY (order_id, product_id)
);`);
db.exec('CREATE INDEX IF NOT EXISTS idx_fit_votes_product ON fit_votes(product_id)');

export const FITS = ['small', 'true', 'large'];
const MIN = 3; // below this it is only a few opinions: say nothing

export function saveFit(orderId, productId, size, fit) {
  q.run('INSERT INTO fit_votes (order_id, product_id, size, fit, created_at) VALUES (?,?,?,?,?) ON CONFLICT(order_id, product_id) DO UPDATE SET fit=excluded.fit, size=excluded.size', [orderId, productId, size || null, fit, nowIso()]);
}
/** The answer this order already gave for this product (one tap or inside the review), else null. */
export const myFit = (orderId, productId) => q.val('SELECT fit FROM fit_votes WHERE order_id=? AND product_id=?', [orderId, productId]) || q.val('SELECT fit FROM reviews WHERE order_id=? AND product_id=?', [orderId, productId]) || null;

/** { small, true, large } from both sources, each buyer counted once; null under the minimum. */
export function fitCounts(productId) {
  const out = { small: 0, true: 0, large: 0 };
  const rows = q.all(`SELECT fit, COUNT(*) AS n FROM (
      SELECT fit FROM fit_votes WHERE product_id=?
      UNION ALL SELECT r.fit FROM reviews r WHERE r.product_id=? AND r.status='published' AND r.fit IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM fit_votes f WHERE f.order_id=r.order_id AND f.product_id=r.product_id)
    ) GROUP BY fit`, [productId, productId]);
  for (const r of rows) if (r.fit in out) out[r.fit] = r.n;
  return out.small + out.true + out.large >= MIN ? out : null;
}
/** What to tell the next shopper: only when a clear majority (60%+) agrees. */
export function buyersFit(productId) {
  const c = fitCounts(productId); if (!c) return null;
  const total = c.small + c.true + c.large;
  const fit = FITS.reduce((a, b) => (c[b] > c[a] ? b : a), 'true');
  const pct = Math.round((c[fit] / total) * 100);
  return pct >= 60 ? { fit, pct, total } : null;
}
