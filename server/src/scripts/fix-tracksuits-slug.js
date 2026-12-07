/**
 * Fixes three things after move-tracksuits.js:
 *  1) «men_tracksuits» is already the readable URL of the stored section c31_mvzsvc0s (lib/seo-slugs.js), so the section the first script
 *     created is unreachable (404). Its products go to c31_mvzsvc0s (created under رجالي if missing, made visible); the duplicate is removed.
 *  2) Tracksuits spelled «ترينج» (and «ترنجات») were missed: any men's product (outside «بدل») with ترنج / ترينج / a bare «سوت» goes to the section.
 *  3) Kids products filed under رجالي (names with ولادي / أولادي / بناتي / أطفال …) go to the matching kids section
 *     (tracksuit → ترنج أولادى, hoodie/pullover → بلوفر وسويت شيرت أولادي, jacket → جاكيتات أولادي, else ملابس أولادي / بناتي).
 * Only p.department changes; a JSON backup (id + old department) is written first.
 *
 *   node --no-warnings server/src/scripts/fix-tracksuits-slug.js           -> plan only
 *   APPLY=1 node --no-warnings server/src/scripts/fix-tracksuits-slug.js   -> applies
 * Then restart the app.
 */
import fs from 'node:fs';
import path from 'node:path';
import { q, insert } from '../db/index.js';
import { config } from '../config.js';
import { deptSubtree } from '../lib/departments.js';

const APPLY = !!process.env.APPLY;
const DUP = 'men_tracksuits';
const TO = 'c31_mvzsvc0s'; // public URL /c/men_tracksuits
const norm = (t) => String(t || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const KID = /(اولادي|ولادي|اولاد|بناتي|بنات|اطفال|طفل|كيدز|kids)/;
const TRACK = /(ترنج|ترينج|tracksuit|track suit)/;
const BARE_SUIT = /(^|\s)سوت(\s|$)/;
const HOODIE = /(هودي|بلوفر|سويت\s?شيرت|كرونيك|hoodie)/;
const JACKET = /(جاكت|جاكيت|jacket)/;
const kidsTarget = (n) => {
  const girls = /(بناتي|بنات)/.test(n);
  if (TRACK.test(n) || BARE_SUIT.test(n)) return girls ? 'c91_mx401jvz' : 'c86_mx59pjop';
  if (HOODIE.test(n)) return girls ? 'kids_girls_knit' : 'c55_mwdxo1jx';
  if (JACKET.test(n)) return girls ? 'kids_girls_jackets' : 'c24_mvy0dp3z';
  return girls ? 'kids_girls' : 'kids_boys';
};

const menDepts = new Set([...deptSubtree('men'), DUP]);
const rows = q.all("SELECT id, name_ar, name_en, department FROM products WHERE status='active'");
const plan = [];
for (const p of rows) {
  const n = norm(`${p.name_ar} ${p.name_en}`);
  if (menDepts.has(p.department) && KID.test(n)) { plan.push({ ...p, to: kidsTarget(n) }); continue; }       // 3) kids under رجالي
  if (p.department === DUP) { plan.push({ ...p, to: TO }); continue; }                                       // 1) products of the unreachable duplicate
  if (menDepts.has(p.department) && p.department !== 'men_suits' && p.department !== TO && (TRACK.test(n) || BARE_SUIT.test(norm(p.name_ar)))) plan.push({ ...p, to: TO }); // 2) missed spellings
}
const target = q.get('SELECT * FROM departments WHERE slug=?', [TO]);
console.log(target ? `target section: ${target.name_ar} (parent ${target.parent_slug || '-'}, active ${target.active}, visibility ${target.visibility || '-'})` : `target ${TO} does not exist: will be created under men`);
for (const t of new Set(plan.map((x) => x.to))) if (t !== TO && !q.get('SELECT 1 FROM departments WHERE slug=?', [t])) console.log(`WARNING: kids section ${t} not found`);
console.log(`to move: ${plan.length}`);
for (const p of plan) console.log(`  #${p.id} ${p.name_ar} [${p.department || '-'}] -> ${p.to}`);
if (!APPLY) { console.log('plan only — run with APPLY=1 to apply'); process.exit(0); }

const file = path.join(path.dirname(config.dbFile), `fix-tracksuits-slug-${Date.now()}.json`);
fs.writeFileSync(file, JSON.stringify(plan, null, 2)); console.log('backup:', file);
if (!target) insert('departments', { slug: TO, name_ar: 'سوت وترنجات', name_en: 'Tracksuits', sizes_json: '[]', sort: q.val("SELECT COALESCE(sort,0)+1 FROM departments WHERE slug='men_sports'") || q.val('SELECT COALESCE(MAX(sort),0)+1 FROM departments'), active: 1, parent_slug: 'men', visibility: 'visible' });
else q.run("UPDATE departments SET active=1, visibility='visible', parent_slug=COALESCE(parent_slug,'men') WHERE slug=?", [TO]);
let moved = 0;
for (const p of plan) { if (!q.get('SELECT 1 FROM departments WHERE slug=?', [p.to])) continue; q.run('UPDATE products SET department=? WHERE id=?', [p.to, p.id]); moved++; }
q.run('DELETE FROM departments WHERE slug=?', [DUP]);
console.log(`moved ${moved} products; removed duplicate section ${DUP}`);
