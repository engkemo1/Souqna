/**
 * Creates the section «تصميمات جاهزة» (ready designs) and moves the wedding-book packages («باكدج كتب كتاب»…) into it.
 * Nothing is lost: only p.department changes; the ids + old department are saved to a JSON backup first.
 * The section shows in search / its own page, never on the home page rails.
 *
 *   node --no-warnings server/src/scripts/ready-designs.js           -> plan only
 *   APPLY=1 node --no-warnings server/src/scripts/ready-designs.js   -> applies
 * Then: docker compose restart app
 */
import fs from 'node:fs';
import path from 'node:path';
import { q, insert } from '../db/index.js';
import { config } from '../config.js';

const APPLY = !!process.env.APPLY;
const SLUG = 'ready_designs';
const WORDS = ['باكدج', 'باكج', 'كتب كتاب', 'كتب الكتاب', 'مروحة يد دانتيل', 'مروحه يد دانتيل'];
const norm = (t) => String(t || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const hit = (p) => WORDS.some((w) => norm(`${p.name_ar} ${p.name_en}`).includes(norm(w)));

const rows = q.all("SELECT id, name_ar, name_en, department FROM products WHERE status='active'").filter(hit);
console.log(`matching products: ${rows.length}`);
for (const p of rows) console.log(`  #${p.id} ${p.name_ar} [${p.department || '-'}]`);
if (!APPLY) { console.log('plan only — run with APPLY=1 to apply'); process.exit(0); }

const dir = path.dirname(config.dbFile);
const file = path.join(dir, `ready-designs-${Date.now()}.json`);
fs.writeFileSync(file, JSON.stringify(rows, null, 2)); console.log('backup:', file);

if (!q.get('SELECT id FROM departments WHERE slug=?', [SLUG])) {
  insert('departments', { slug: SLUG, name_ar: 'تصميمات جاهزة', name_en: 'Ready designs', sizes_json: '[]', sort: q.val('SELECT COALESCE(MAX(sort),0)+1 FROM departments'), active: 1, parent_slug: null, visibility: 'visible' });
  console.log('created section', SLUG);
}
for (const p of rows) q.run('UPDATE products SET department=? WHERE id=?', [SLUG, p.id]);
console.log(`moved ${rows.length} products`);
