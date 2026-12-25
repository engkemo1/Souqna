import crypto from 'node:crypto';
import { db, q } from '../db/index.js';

/**
 * Remembers, per product, the answers to the expensive "what kind of product is this?" questions (shabka tray, bouquet, lingerie, casual type…).
 *
 * Why: each question is a long chain of text comparisons on the name. The home page and every listing asked all of them again for every product on
 * every request, and the database is synchronous, so the whole site waited (over 3 seconds for the home page with ~1,800 products).
 *
 * Always right: the stored answer is dropped by a trigger the moment a name, type, section or category changes (whoever changes it, also the scripts),
 * and a product without a stored answer is simply computed on the spot. When the questions themselves change in the code, everything is computed again.
 */
const KEY = 'product_ranks_sig';
const TRIGGERS = ['product_ranks_upd', 'product_ranks_del', 'product_ranks_cat'];
let columns = {};
let last = 0;

/** @param {Record<string,string>} exprs column → SQL about `p` (a products row). Returns column → SQL that reads the stored answer first. */
export function rankedColumns(exprs) {
  columns = exprs;
  const names = Object.keys(exprs);
  const sig = crypto.createHash('sha1').update(JSON.stringify(exprs)).digest('hex');
  try {
    const same = q.val('SELECT value FROM app_settings WHERE key=?', [KEY]) === sig && q.val("SELECT COUNT(*) FROM sqlite_master WHERE name IN ('product_ranks', ?, ?, ?)", TRIGGERS) === 4;
    if (!same) {
      db.exec(`BEGIN IMMEDIATE;
        ${TRIGGERS.map((t) => `DROP TRIGGER IF EXISTS ${t};`).join(' ')}
        DROP TABLE IF EXISTS product_ranks;
        CREATE TABLE product_ranks (id INTEGER PRIMARY KEY, ${names.join(', ')});
        CREATE TRIGGER product_ranks_upd AFTER UPDATE OF name_ar, name_en, category_id, department, moda_key ON products BEGIN DELETE FROM product_ranks WHERE id=NEW.id; END;
        CREATE TRIGGER product_ranks_del AFTER DELETE ON products BEGIN DELETE FROM product_ranks WHERE id=OLD.id; END;
        CREATE TRIGGER product_ranks_cat AFTER UPDATE OF name_ar ON categories BEGIN DELETE FROM product_ranks WHERE id IN (SELECT id FROM products WHERE category_id=NEW.id); END;
        INSERT INTO app_settings (key, value) VALUES ('${KEY}', '${sig}') ON CONFLICT(key) DO UPDATE SET value=excluded.value;
        COMMIT;`);
    }
    fillRanks(1e6);
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* nothing open */ }
    console.warn('[ranks] not available, listings compute on the spot:', e.message);
    return exprs;
  }
  return Object.fromEntries(names.map((c) => [c, `COALESCE((SELECT pr.${c} FROM product_ranks pr WHERE pr.id=p.id), ${exprs[c]})`]));
}

/** Stores the answers of new and edited products, a few at a time. Best effort: without it they are computed on the spot. */
export function fillRanks(limit = 300) {
  const now = Date.now();
  if (limit <= 300 && now - last < 3000) return;
  last = now;
  try {
    q.run(`INSERT OR REPLACE INTO product_ranks (id, ${Object.keys(columns).join(', ')})
      SELECT p.id, ${Object.values(columns).map((e) => `COALESCE(${e}, 0)`).join(', ')} FROM products p
      WHERE p.status='active' AND NOT EXISTS (SELECT 1 FROM product_ranks r WHERE r.id=p.id) LIMIT ${Number(limit)}`);
  } catch { /* the database is busy: next time */ }
}
