import { q, db } from '../db/index.js';

// Amazon-style extras: «مفيد» votes, the shop's public reply, and how the size fitted (small / true / large)
try {
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='reviews'").get()) {
    for (const [col, def] of [['helpful', 'INTEGER NOT NULL DEFAULT 0'], ['reply', 'TEXT'], ['reply_at', 'TEXT'], ['fit', 'TEXT'], ['edited_at', 'TEXT'], ['source', 'TEXT']]) {
      if (!db.prepare('PRAGMA table_info(reviews)').all().some((c) => c.name === col)) db.exec(`ALTER TABLE reviews ADD COLUMN ${col} ${def}`);
    }
    db.exec('CREATE TABLE IF NOT EXISTS review_votes (review_id INTEGER NOT NULL, voter TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')), PRIMARY KEY (review_id, voter))');

  // a product shows stars only when it has real published reviews: starting/demo values (random ratings from the seed) are cleared, and counts are re-derived for the rest
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='products'").get()) {
    db.exec("UPDATE products SET rating=0, rating_count=0 WHERE (rating<>0 OR rating_count<>0) AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.product_id=products.id AND r.status='published')");
    db.exec(`UPDATE products SET
      rating=(SELECT ROUND(AVG(r.rating),1) FROM reviews r WHERE r.product_id=products.id AND r.status='published'),
      rating_count=(SELECT COUNT(*) FROM reviews r WHERE r.product_id=products.id AND r.status='published')
      WHERE EXISTS (SELECT 1 FROM reviews r WHERE r.product_id=products.id AND r.status='published')
        AND rating_count<>(SELECT COUNT(*) FROM reviews r WHERE r.product_id=products.id AND r.status='published')`);
  }
  }
} catch (e) { console.error('[reviews migrate]', e?.message || e); }

/** Re-derive the product (and store) rating from published reviews. A product without published reviews shows no rating (0); a store keeps its stored value until it has one. */
export function recomputeRatings(productId, storeId) {
  const p = q.get("SELECT COUNT(*) AS n, AVG(rating) AS a FROM reviews WHERE product_id=? AND status='published'", [productId]);
  if (p.n) q.run('UPDATE products SET rating=?, rating_count=? WHERE id=?', [Math.round(p.a * 10) / 10, p.n, productId]);
  else q.run('UPDATE products SET rating=0, rating_count=0 WHERE id=?', [productId]);
  const s = q.get("SELECT COUNT(*) AS n, AVG(rating) AS a FROM reviews WHERE store_id=? AND status='published'", [storeId]);
  if (s.n) q.run('UPDATE stores SET rating=?, rating_count=? WHERE id=?', [Math.round(s.a * 10) / 10, s.n, storeId]);
}
