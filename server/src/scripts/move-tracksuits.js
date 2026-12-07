/**
 * Creates the men's section «سوت وترنجات» (men_tracksuits, under رجالي) and moves tracksuits into it:
 *  - the two Bazooka Store tracksuits that were filed under «بدل» (formal suits): #629 «سوت سوبريم», #633 «سوت واتر برووف اميري»
 *  - #1415 «سوت رجالى» (Volt) and any other men's product (outside «بدل») whose name says ترنج / tracksuit or has a bare «سوت»
 * Only p.department changes; the ids + old department are written to a JSON backup first.
 *
 *   node --no-warnings server/src/scripts/move-tracksuits.js           -> plan only
 *   APPLY=1 node --no-warnings server/src/scripts/move-tracksuits.js   -> applies
 * Then restart the app.
 */
import fs from 'node:fs';
import path from 'node:path';
import { q, insert } from '../db/index.js';
import { config } from '../config.js';
import { deptSubtree } from '../lib/departments.js';

const APPLY = !!process.env.APPLY;
const SLUG = 'men_tracksuits';
const IDS = [629, 633, 1415];
const WORDS = ['ترنج', 'tracksuit', 'track suit'];
const SUIT_WORD = /(^|\s)سوت(\s|$)/; // a bare «سوت» in a sports/casual men's section is a tracksuit (never «سوت شيرت» = sweatshirt)
const norm = (t) => String(t || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const menDepts = new Set(deptSubtree('men'));
const rows = q.all("SELECT id, name_ar, name_en, department FROM products WHERE status='active'")
  .filter((p) => p.department !== SLUG && (IDS.includes(p.id) || (menDepts.has(p.department) && p.department !== 'men_suits' && (WORDS.some((w) => norm(`${p.name_ar} ${p.name_en}`).includes(norm(w))) || SUIT_WORD.test(norm(p.name_ar))))));
console.log(`to move: ${rows.length}`);
for (const p of rows) console.log(`  #${p.id} ${p.name_ar} [${p.department || '-'}] -> ${SLUG}`);
if (!APPLY) { console.log('plan only — run with APPLY=1 to apply'); process.exit(0); }

const file = path.join(path.dirname(config.dbFile), `move-tracksuits-${Date.now()}.json`);
fs.writeFileSync(file, JSON.stringify(rows, null, 2)); console.log('backup:', file);
if (!q.get('SELECT id FROM departments WHERE slug=?', [SLUG])) {
  insert('departments', { slug: SLUG, name_ar: 'سوت وترنجات', name_en: 'Tracksuits', sizes_json: '[]', sort: q.val("SELECT COALESCE(sort,0)+1 FROM departments WHERE slug='men_sports'") || q.val('SELECT COALESCE(MAX(sort),0)+1 FROM departments'), active: 1, parent_slug: 'men', visibility: 'visible' });
  console.log('created section', SLUG);
}
for (const p of rows) q.run('UPDATE products SET department=? WHERE id=?', [SLUG, p.id]);
console.log(`moved ${rows.length} products`);
