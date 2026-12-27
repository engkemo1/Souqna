// Merging sections: nothing is lost, old links still work, shops keep selling, and it can all be undone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-merge-${randomUUID()}.db`);
process.env.JWT_SECRET = `mg-${randomUUID()}-min32charslong-xxxxxxxx`; process.env.ADMIN_KEY = 'test-admin-key-0123456789'; process.env.NODE_ENV = 'test';
const { db, insert, q } = await import('../src/db/index.js');
const { runCleanup, rollback } = await import('../src/lib/catalog-cleanup.js');
const { movedSection, resolveAlias } = await import('../src/lib/category-aliases.js');

const dep = (slug, name, parent) => insert('departments', { slug, name_ar: name, name_en: slug, sizes_json: '[]', sort: 900, active: 1, parent_slug: parent });
dep('mg_top', 'قسم أ', 'women'); dep('mg_a', 'فرع ١', 'mg_top'); dep('mg_b', 'فرع ٢', 'mg_top');
const u = insert('users', { name: 'O', email: 'o@mg.test', password_hash: 'x' });
const s = insert('stores', { owner_id: u, slug: 'mg', code: 'MG', name_ar: 'mg', name_en: 'mg', shipping_fee: 0, status: 'active', phone: '01011112222', whatsapp: '01011112222', departments: ',women,mg_a,mg_b,' });
const cat = (slug, name, system) => insert('categories', { store_id: s, slug, name_ar: name, name_en: name, system, sort: 1 });
const ca = cat('mg-a', 'فرع ١', 1); const own = cat('my-own', 'قسمي', 0);
let n = 0; const prod = (department, category_id) => { n += 1; return insert('products', { store_id: s, slug: `mg${n}`, name_ar: `م${n}`, name_en: `m${n}`, price: 10, status: 'active', department, category_id }); };
const p1 = prod('mg_a', ca), p2 = prod('mg_a', own), p3 = prod('mg_b', null);
const snap = () => JSON.stringify([q.all('SELECT * FROM departments ORDER BY id'), q.all('SELECT id, department, category_id, attrs_json, audience FROM products ORDER BY id'), q.all('SELECT department_slug, key, options_json, active FROM category_attributes ORDER BY department_slug, key'), q.all('SELECT id, departments FROM stores'), q.all('SELECT * FROM categories ORDER BY id'), q.all('SELECT alias, department_id FROM category_aliases')]);
const plan = { run_key: 'mg-1', operations: [{ op: 'merge', from: 'mg_a', to: 'mg_top' }, { op: 'merge', from: 'mg_b', to: 'mg_top' }, { op: 'merge', from: 'not_there', to: 'mg_top' }] };

test('a report changes nothing', () => { const b = snap(); assert.equal(runCleanup(db, plan).ok, true); assert.equal(snap(), b); });
test('a target that shops could not pick is refused, and nothing is written', () => {
  const b = snap(); const r = runCleanup(db, { run_key: 'mg-0', operations: [plan.operations[0]] }, { apply: true, backupVerified: true });
  assert.equal(r.ok, false); assert.equal(snap(), b);
});
test('products that lost their section before are listed and left alone; they do not block the plan', () => {
  const gone = prod('mg_deleted_long_ago', null); const b = snap(); const r = runCleanup(db, plan, { apply: true, backupVerified: true });
  assert.deepEqual(r.errors, []); assert.equal(r.applied, true); assert.equal(r.already_lost.length, 1); assert.match(r.already_lost[0], /^mg_deleted_long_ago \| /);
  assert.equal(q.get('SELECT department AS d FROM products WHERE id=?', [gone]).d, 'mg_deleted_long_ago');
  assert.deepEqual(rollback(db, JSON.parse(JSON.stringify(r.rollback))), { ok: true }); assert.equal(snap(), b); q.run('DELETE FROM products WHERE id=?', [gone]);
});
test('merge, then undo', () => {
  const b = snap(); const r = runCleanup(db, plan, { apply: true, backupVerified: true });
  assert.deepEqual(r.errors, []);
  assert.deepEqual([p1, p2, p3].map((id) => q.get('SELECT department FROM products WHERE id=?', [id]).department), ['mg_top', 'mg_top', 'mg_top']);
  assert.equal(q.get('SELECT c.slug FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=?', [p1]).slug, 'mg-top');
  assert.equal(q.get('SELECT category_id AS c FROM products WHERE id=?', [p2]).c, own); // the shop's own section is respected
  assert.equal(q.get('SELECT departments AS d FROM stores WHERE id=?', [s]).d, ',women,mg_top,');
  assert.equal(resolveAlias(db, 'mg_a'), 'mg_top'); // an old link leads to the new section
  assert.equal(runCleanup(db, plan).ok, true); // running it again is harmless
  assert.deepEqual(rollback(db, JSON.parse(JSON.stringify(r.rollback))), { ok: true });
  assert.equal(snap(), b);
});
test('a closed sub-section stays as a filter: the name decides first, then where it was, and what the shop chose is never replaced', async () => {
  const { deptAttrDefs } = await import('../src/lib/departments.js');
  const had = deptAttrDefs('mg_top').map((d) => d.key);
  const name = (id, n, attrs = null) => q.run('UPDATE products SET name_ar=?, attrs_json=? WHERE id=?', [n, attrs, id]);
  name(p1, 'القميص الأبيض'); name(p2, 'حاجة من غير نوع'); name(p3, 'قميص', '{"kind":"tee"}'); const p4 = prod('mg_top', null); name(p4, 'جاكيت بجيبين');
  const b = snap();
  const ops = [{ op: 'attr', slug: 'mg_top', key: 'kind', ar: 'النوع', en: 'Type', options: [{ v: 'shirt', ar: 'قميص', words: ['قميص'] }, { v: 'tee', ar: 'تيشيرت', words: ['تيشيرت'] }, { v: 'skirt', ar: 'جيبة', words: ['جيب'] }] },
    { op: 'merge', from: 'mg_a', to: 'mg_top', set: { kind: 'tee' }, audience: 'men' }, { op: 'merge', from: 'mg_b', to: 'mg_top', set: { kind: 'shirt' } }];
  const r = runCleanup(db, { run_key: 'mg-2', operations: ops }, { apply: true, backupVerified: true });
  assert.deepEqual(r.errors, []);
  const at = (id) => { const x = q.get('SELECT attrs_json AS a, audience FROM products WHERE id=?', [id]); return [JSON.parse(x.a || '{}').kind, x.audience]; };
  assert.deepEqual([p1, p2, p3, p4].map(at), [['shirt', 'men'], ['tee', 'men'], ['tee', null], [undefined, null]]);
  assert.deepEqual(deptAttrDefs('mg_top').map((d) => d.key), ['kind', ...had]); // the filters it already had are still there
  assert.deepEqual(movedSection(db, 'mg_a'), { department: 'mg_top', attrs: { kind: 'tee' }, audience: 'men' });
  assert.deepEqual(rollback(db, JSON.parse(JSON.stringify(r.rollback))), { ok: true }); assert.equal(snap(), b);
});
test('the real plan is well formed: no section is closed and used at the same time', () => {
  const ops = JSON.parse(fs.readFileSync(new URL('../src/scripts/sections-plan.json', import.meta.url), 'utf8')).operations;
  const closed = new Set();
  for (const o of ops) {
    if (o.op === 'merge') { assert.ok(!closed.has(o.from) && !closed.has(o.to), `${o.from} → ${o.to}`); closed.add(o.from); } else assert.ok(!closed.has(o.slug), o.slug);
  }
});
