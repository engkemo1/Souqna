#!/usr/bin/env node
/**
 * Puts back product photos that were unlinked from a product after a given database backup (e.g. by a bad dedupe run).
 * It only ADDS links (product_media rows) whose photo still exists in the live `media` table. It never deletes anything.
 *
 *   node src/scripts/restore-product-media.js --backup /path/to/souqna-2026-12-17.db            (look only)
 *   node src/scripts/restore-product-media.js --backup /path/to/souqna-2026-12-17.db --go       (restore)
 *   optional:  --ids 1739,1879,2001   (only these products)
 *
 * Run it ON THE SERVER (it opens the live database file directly), in the server folder.
 */
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const go = args.includes('--go');
const backupFile = opt('backup');
const only = opt('ids') ? new Set(opt('ids').split(',').map((x) => Number(x.trim())).filter(Boolean)) : null;
if (!backupFile || !fs.existsSync(backupFile)) { console.error('Use: --backup <path to a souqna-YYYY-MM-DD.db backup file>'); process.exit(1); }
if (!fs.existsSync(config.dbFile)) { console.error('Live database not found: ' + config.dbFile); process.exit(1); }

const old = new DatabaseSync(backupFile, { readOnly: true });
const live = new DatabaseSync(config.dbFile);
live.exec('PRAGMA busy_timeout = 15000');
const cols = (d) => d.prepare('PRAGMA table_info(product_media)').all().map((c) => c.name);
const oldCols = cols(old), liveCols = cols(live);
const hasColor = oldCols.includes('color_hex') && liveCols.includes('color_hex');

const mediaExists = live.prepare('SELECT 1 FROM media WHERE id=?');
const liveRows = live.prepare(`SELECT media_id, position, is_primary${liveCols.includes('color_hex') ? ', color_hex' : ''} FROM product_media WHERE product_id=? ORDER BY position, media_id`);
const oldRows = old.prepare(`SELECT media_id, position, is_primary${oldCols.includes('color_hex') ? ', color_hex' : ''} FROM product_media WHERE product_id=? ORDER BY position, media_id`);
const ins = live.prepare(`INSERT OR IGNORE INTO product_media (product_id, media_id, position, is_primary${liveCols.includes('color_hex') ? ', color_hex' : ''}) VALUES (?,?,?,?${liveCols.includes('color_hex') ? ',?' : ''})`);
const setPos = live.prepare('UPDATE product_media SET position=? WHERE product_id=? AND media_id=?');

const products = old.prepare('SELECT DISTINCT product_id FROM product_media ORDER BY product_id').all().map((r) => r.product_id);
let touched = 0, restoredTotal = 0, missing = 0;
for (const pid of products) {
  if (only && !only.has(pid)) continue;
  if (!live.prepare('SELECT 1 FROM products WHERE id=?').get(pid)) continue; // product no longer exists
  const had = oldRows.all(pid), now = liveRows.all(pid);
  const nowIds = new Set(now.map((r) => r.media_id));
  const lost = had.filter((r) => !nowIds.has(r.media_id));
  if (!lost.length) continue;
  const back = lost.filter((r) => mediaExists.get(r.media_id));
  missing += lost.length - back.length;
  if (!back.length) continue;
  touched++; restoredTotal += back.length;
  console.log(`${go ? 'restore' : '[dry]'} #${pid}: ${now.length} -> ${now.length + back.length} photos (back: media ${back.map((r) => r.media_id).join(', ')})`);
  if (!go) continue;
  live.exec('BEGIN');
  try {
    for (const r of back) ins.run(...[pid, r.media_id, r.position, 0, ...(liveCols.includes('color_hex') ? [hasColor ? (r.color_hex || null) : null] : [])]);
    // original order from the backup first, then anything added after the backup
    const order = [...had.map((r) => r.media_id), ...now.map((r) => r.media_id)].filter((v, i, a) => a.indexOf(v) === i);
    const final = new Set([...nowIds, ...back.map((r) => r.media_id)]);
    order.filter((m) => final.has(m)).forEach((m, i) => setPos.run(i, pid, m));
    live.exec('COMMIT');
  } catch (e) { live.exec('ROLLBACK'); console.error(`FAIL #${pid}: ${e.message}`); }
}
console.log(`\n${go ? 'Restored' : 'Would restore'}: ${restoredTotal} photo links in ${touched} products.${missing ? ` (${missing} photos can't be restored: the picture itself is gone from the media table.)` : ''}`);
if (!go && touched) console.log('Run again with --go to apply. Afterwards run the (fixed) dedupe-photos.js dry run to remove only the TRUE duplicates.');
