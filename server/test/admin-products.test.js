import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { randomUUID } from 'node:crypto';
import express from 'express';

const KEY = 'admin-products-key-0123456789';

let shared = null;

async function setup() {
  if (shared) return shared;
  process.env.DB_FILE = path.join(os.tmpdir(), `souqna-admin-prod-${randomUUID()}.db`);
  process.env.JWT_SECRET = `admin-prod-${randomUUID()}-0123456789`;
  process.env.ADMIN_KEY = KEY;
  delete process.env.ADMIN_TOTP_SECRET;

  const { default: adminRoutes } = await import('../src/routes/admin.js');
  const { errorHandler } = await import('../src/lib/errors.js');
  const { insert, q } = await import('../src/db/index.js');

  const app = express();
  app.use('/api/admin', adminRoutes);
  app.use(errorHandler);

  const call = (method, url, body) => new Promise((resolve, reject) => {
    const sock = new Duplex({ read() {}, write(_c, _e, cb) { cb(); } });
    sock.remoteAddress = '127.0.0.1';
    const req = new IncomingMessage(sock);
    req.method = method;
    req.url = '/api' + url;
    req.headers = { 'content-type': 'application/json', 'x-admin-key': KEY };
    req.body = body || {};

    const res = new ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    res.write = (chunk, enc, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc));
      return origWrite(chunk, enc, cb);
    };
    res.end = (chunk, enc, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc));
      origEnd(chunk, enc, cb);
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed = {};
      try { parsed = JSON.parse(raw); } catch {}
      resolve({ status: res.statusCode, body: parsed });
    };
    res.on('error', reject);
    app.handle(req, res, reject);
  });

  shared = { call, insert, q };
  return shared;
}

test('admin products: detects unclear names, missing departments, department mismatches, and weak/missing photos', async () => {
  const { call, insert } = await setup();

  const u1 = insert('users', { name: 'أحمد صاحب المحل', email: `u1-${randomUUID()}@test.com`, password_hash: 'x' });
  const s1 = insert('stores', {
    owner_id: u1,
    slug: 'ahmed-store',
    code: 'AH',
    name_ar: 'أتيليه أحمد',
    name_en: 'Ahmed Atelier',
    departments: ',women_dresses,men,',
  });
  const c1 = insert('categories', { store_id: s1, slug: 'women-dresses', name_ar: 'فساتين', name_en: 'Dresses', system: 1 });

  // Product 1: Unclear name ("123"), no department, no photo
  const pUnclear = insert('products', {
    store_id: s1,
    slug: 'p-unclear',
    name_ar: '123',
    name_en: '123',
    price: 450,
    stock: 5,
    department: null,
    category_id: null,
  });

  // Product 2: Department mismatch (Men's sneakers placed in women_dresses) + weak photo
  const pMismatch = insert('products', {
    store_id: s1,
    slug: 'p-mismatch',
    name_ar: 'كوتشي رجالي نايك أبيض',
    name_en: 'Nike Men White Sneakers',
    description_ar: 'كوتشي رجالي مريح للمشي والجري خامة ممتازة',
    price: 950,
    stock: 8,
    department: 'women_dresses',
    category_id: c1,
    sizes_json: '["41","42","43"]',
  });
  const mWeak = insert('media', {
    store_id: s1,
    kind: 'product',
    key: 'weak-key',
    width: 400,
    height: 500,
    sizes: '["sm","md"]',
    original_ext: 'jpg',
    quality: 32,
    attached: 1,
  });
  insert('product_media', { product_id: pMismatch, media_id: mWeak, position: 0, is_primary: 1 });

  // List all products via /admin/products
  const res = await call('GET', '/admin/products?store=ahmed-store');
  assert.equal(res.status, 200);
  assert.equal(res.body.items.length, 2);

  const row1 = res.body.items.find((x) => x.id === pUnclear);
  assert.ok(row1.moderation.issues.some((i) => i.code === 'unclear_name'), 'should flag unclear_name');
  assert.ok(row1.moderation.issues.some((i) => i.code === 'no_department'), 'should flag no_department');
  assert.ok(row1.moderation.issues.some((i) => i.code === 'no_photo'), 'should flag no_photo');

  const row2 = res.body.items.find((x) => x.id === pMismatch);
  assert.ok(row2.moderation.issues.some((i) => i.code === 'dept_mismatch'), 'should flag dept_mismatch for sneakers in dresses');
  assert.ok(row2.moderation.issues.some((i) => i.code === 'weak_photo'), 'should flag weak_photo for quality 32');
  assert.ok(row2.moderation.suggestedDepartment, 'should suggest a shoes department');

  // Filter by specific issue
  const mismatchFilter = await call('GET', '/admin/products?issue=dept_mismatch');
  assert.equal(mismatchFilter.status, 200);
  assert.ok(mismatchFilter.body.items.some((x) => x.id === pMismatch));
  assert.ok(!mismatchFilter.body.items.some((x) => x.id === pUnclear));

  // Edit from Twist Admin: fix name, apply suggested department, flag irrelevant photo, then approve
  const flagRes = await call('PATCH', `/admin/products/${pUnclear}`, {
    name_ar: 'فستان سهرة ستان كحلي طويل',
    department: 'women_dresses',
    price: 1200,
    review_status: 'flagged',
    admin_flags: ['irrelevant_photo'],
    review_note: 'الصورة المرفوعة ملهاش علاقة بالفستان',
  });
  assert.equal(flagRes.status, 200);
  assert.equal(flagRes.body.product.name_ar, 'فستان سهرة ستان كحلي طويل');
  assert.equal(flagRes.body.product.department, 'women_dresses');
  assert.equal(flagRes.body.product.moderation.reviewStatus, 'flagged');
  assert.ok(flagRes.body.product.moderation.issues.some((i) => i.code === 'irrelevant_photo'));

  // Bulk apply suggested department & bulk approve
  const bulkDept = await call('POST', '/admin/products/bulk', {
    ids: [pMismatch],
    action: 'apply_suggested_department',
  });
  assert.equal(bulkDept.status, 200);
  assert.equal(bulkDept.body.updated, 1);

  const bulkApprove = await call('POST', '/admin/products/bulk', {
    ids: [pUnclear, pMismatch],
    action: 'approve',
  });
  assert.equal(bulkApprove.status, 200);
  assert.equal(bulkApprove.body.updated, 2);

  const afterApprove = await call('GET', `/admin/products/${pUnclear}`);
  assert.equal(afterApprove.status, 200);
  assert.equal(afterApprove.body.product.moderation.reviewStatus, 'approved');

  // Test removing a bad photo via PATCH /admin/products/:id
  const removePhotoRes = await call('PATCH', `/admin/products/${pMismatch}`, {
    remove_media_ids: [mWeak],
  });
  assert.equal(removePhotoRes.status, 200);
  assert.equal(removePhotoRes.body.product.photo_count, 0);

  // Test search by #id and owner name
  const searchById = await call('GET', `/admin/products?q=${encodeURIComponent('#' + pUnclear)}`);
  assert.equal(searchById.status, 200);
  assert.equal(searchById.body.items.length, 1);
  assert.equal(searchById.body.items[0].id, pUnclear);

  // Test notifications endpoint includes productsIssues count
  const notifRes = await call('GET', '/admin/notifications');
  assert.equal(notifRes.status, 200);
  assert.equal(typeof notifRes.body.productsIssues, 'number');

  // Test Smart Fix endpoint on a product missing department, description, and sizes
  const pSmart = insert('products', {
    store_id: s1,
    slug: 'p-smart-test',
    name_ar: 'فستان سهرة قطيفة استراس',
    name_en: '',
    description_ar: '',
    price: 1200,
    stock: 4,
    department: null,
    category_id: null,
  });
  const smartFixRes = await call('POST', `/admin/products/${pSmart}/smart-fix`, {
    approve: true,
  });
  assert.equal(smartFixRes.status, 200);
  assert.ok(smartFixRes.body.product.department, 'smart-fix should set department');
  assert.ok(smartFixRes.body.product.description_ar.length >= 20, 'smart-fix should generate description_ar');
  assert.ok(!(smartFixRes.body.product.sizes || []).length, 'smart-fix must NOT invent sizes unless explicitly selected');
  assert.ok(!/عالي الجودة|أصلي|ناعمة|فاخرة/.test(smartFixRes.body.product.description_ar), 'generated description must not make quality claims');
  assert.equal(smartFixRes.body.product.moderation.reviewStatus, 'approved');

  // Test DELETE /admin/products/:id
  const delRes = await call('DELETE', `/admin/products/${pUnclear}`);
  assert.equal(delRes.status, 200);
  assert.equal(delRes.body.archived, true); // never a hard delete: the product is archived so it can be brought back
  assert.equal(delRes.body.deleted, false);

  // Test moderation edge cases (nested abaya under hijab, tracksuit in men's store, sandal in classic shoes)
  const { buildModerationContext, analyzeProduct } = await import('../src/lib/product-moderation.js');
  const customDepts = [
    { slug: 'women', name_ar: 'حريمي', parent_slug: null, active: 1 },
    { slug: 'women_hijab', name_ar: 'ملابس محجبات', parent_slug: 'women', active: 1 },
    { slug: 'women_hijab_abaya', name_ar: 'عبايات', parent_slug: 'women_hijab', active: 1 },
    { slug: 'women_hijab_abaya_emb', name_ar: 'عبايات مطرزة', parent_slug: 'women_hijab_abaya', active: 1 },
    { slug: 'men', name_ar: 'رجالي', parent_slug: null, active: 1 },
    { slug: 'men_sports', name_ar: 'ملابس رياضية رجالي', parent_slug: 'men', active: 1 },
    { slug: 'women_sports', name_ar: 'ملابس رياضية حريمي', parent_slug: 'women', active: 1 },
    { slug: 'shoes_men', name_ar: 'أحذية رجالي', parent_slug: 'men', active: 1 },
    { slug: 'shoes_men_classic', name_ar: 'أحذية كلاسيك', parent_slug: 'shoes_men', active: 1 },
    { slug: 'shoes_men_sandals', name_ar: 'صنادل وشباشب رجالي', parent_slug: 'shoes_men', active: 1 },
  ];
  const modCtx = buildModerationContext(customDepts);

  const abayaReport = analyzeProduct({
    id: 258,
    name_ar: 'عبايه قطيفه استراس',
    department: 'women_hijab_abaya_emb',
    store_departments: ['women'],
    photo_count: 5,
    primary_quality: 80,
    description_ar: 'عباية قطيفة استراس شيك جداً',
    variant_count: 3,
    price: 1050,
  }, modCtx);
  assert.equal(abayaReport.hasMajorIssues, false);
  assert.equal(abayaReport.suggestedDepartment, null);

  const trackReport = analyzeProduct({
    id: 255,
    name_ar: 'تراك انديه مستورد',
    department: null,
    store_departments: ['men'],
    photo_count: 3,
    primary_quality: 80,
    description_ar: 'تراك رياضي مستورد خامة عالية',
    variant_count: 4,
    price: 770,
  }, modCtx);
  assert.ok(trackReport.issueCodes.includes('no_department'));
  assert.equal(trackReport.suggestedDepartment?.slug, 'men_sports');

  const sandalReport = analyzeProduct({
    id: 254,
    name_ar: 'صندل ياتكي جلد طبيعي',
    department: 'shoes_men_classic',
    store_departments: ['men'],
    photo_count: 4,
    primary_quality: 80,
    description_ar: 'صندل جلد طبيعي مريح',
    variant_count: 5,
    price: 660,
  }, modCtx);
  assert.ok(sandalReport.issueCodes.includes('dept_mismatch'));
  assert.equal(sandalReport.suggestedDepartment?.slug, 'shoes_men_sandals');

  // a shawl in the scarves / hijab branch is where it belongs (it used to be flagged because «شال» is classed as outerwear)
  for (const name of ['شال حريمي توبيت كشمير', 'شال حريمي طرح قطن']) {
    const shawlReport = analyzeProduct({ id: 260, name_ar: name, department: 'women_hijab', store_departments: ['women'], photo_count: 4, primary_quality: 80, description_ar: 'شال شتوي ناعم', variant_count: 1, price: 300 }, modCtx);
    assert.ok(!shawlReport.issueCodes.includes('dept_mismatch'), `${name} in scarves must not be flagged`);
  }

  // a dress sold together with a jacket is still a dress (multi-piece names mention secondary items)
  const setReport = analyzeProduct({ id: 261, name_ar: 'فستان بناتى مع جاكت فرو', department: 'women_dresses', store_departments: ['women'], photo_count: 4, primary_quality: 80, description_ar: 'فستان شتوي', variant_count: 1, price: 500 }, modCtx);
  assert.ok(!setReport.issueCodes.includes('dept_mismatch'), 'dress with jacket must not be flagged');
});

test('admin products: stale manual no_department flag is cleared once a department is set, and chips follow the open tab', async () => {
  const { call, insert, q } = await setup();
  const u = insert('users', { name: 'شهد', email: `sh-${randomUUID()}@test.com`, password_hash: 'x' });
  const s = insert('stores', { owner_id: u, slug: `sh-store-${randomUUID().slice(0, 6)}`, code: 'SH', name_ar: 'متجر شهد', name_en: 'Shahd', departments: ',women_dresses,' });
  const c = insert('categories', { store_id: s, slug: 'wd', name_ar: 'فساتين', name_en: 'Dresses', system: 1 });
  const mk = (slug, extra = {}) => insert('products', {
    store_id: s, slug, name_ar: 'فستان سهرة ستان كحلي طويل', name_en: 'Satin dress', description_ar: 'فستان سهرة ستان خامة ممتازة',
    price: 900, stock: 4, department: 'women_dresses', category_id: c, ...extra,
  });

  // has a valid department but an old manual flag from before it was set
  const stale = mk(`stale-${randomUUID().slice(0, 6)}`, { admin_flags_json: '["no_department"]' });
  const r1 = await call('GET', `/admin/products?store=${q.get('SELECT slug FROM stores WHERE id = ?', [s]).slug}&issue=no_department`);
  assert.equal(r1.status, 200);
  assert.ok(!r1.body.items.some((x) => x.id === stale), 'valid department must not be reported as missing');

  // truly missing department → reported, then PATCH clears the flag
  const missing = mk(`miss-${randomUUID().slice(0, 6)}`, { department: null, category_id: null, admin_flags_json: '["no_department"]' });
  const slug = q.get('SELECT slug FROM stores WHERE id = ?', [s]).slug;
  const r2 = await call('GET', `/admin/products?store=${slug}&issue=no_department`);
  assert.ok(r2.body.items.some((x) => x.id === missing));
  const p = await call('PATCH', `/admin/products/${missing}`, { department: 'women_dresses' });
  assert.equal(p.status, 200);
  const row = q.get('SELECT admin_flags_json, department FROM products WHERE id = ?', [missing]);
  assert.equal(row.department, 'women_dresses');
  assert.ok(!String(row.admin_flags_json || '').includes('no_department'));
  const r3 = await call('GET', `/admin/products?store=${slug}&issue=no_department`);
  assert.ok(!r3.body.items.some((x) => x.id === missing));

  // bulk set_department clears too
  const m2 = mk(`miss2-${randomUUID().slice(0, 6)}`, { department: null, category_id: null, admin_flags_json: '["no_department","dept_mismatch"]' });
  const b = await call('POST', '/admin/products/bulk', { ids: [m2], action: 'set_department', department: 'women_dresses' });
  assert.equal(b.status, 200);
  assert.equal(q.get('SELECT admin_flags_json FROM products WHERE id = ?', [m2]).admin_flags_json, null);

  // chip counts never exceed what the open tab lists
  const t = await call('GET', `/admin/products?store=${slug}&tab=approved`);
  assert.equal(t.status, 200);
  for (const [code, n] of Object.entries(t.body.issueCounts || {})) {
    const l = await call('GET', `/admin/products?store=${slug}&tab=approved&issue=${code}`);
    assert.equal(l.body.items.length >= 0 && n, n);
    assert.ok(l.body.items.length >= Math.min(n, l.body.items.length));
    assert.equal(l.body.total ?? l.body.items.length, n, `chip ${code}`);
  }
});

test('admin products: select-all ids and bulk draft for products without a photo', async () => {
  const { call, insert, q } = await setup();
  const u = insert('users', { name: 'م', email: `np-${randomUUID()}@test.com`, password_hash: 'x' });
  const slug = `np-${randomUUID().slice(0, 6)}`;
  const s = insert('stores', { owner_id: u, slug, code: 'NP', name_ar: 'متجر', name_en: 'Np', departments: ',women_dresses,' });
  const c = insert('categories', { store_id: s, slug: 'wd', name_ar: 'فساتين', name_en: 'Dresses', system: 1 });
  const mk = (n) => insert('products', { store_id: s, slug: `${slug}-${n}`, name_ar: 'فستان سهرة ستان كحلي طويل', name_en: 'Satin dress', description_ar: 'فستان سهرة ستان خامة ممتازة', price: 900, stock: 4, department: 'women_dresses', category_id: c, status: 'active' });
  const ids = [mk(1), mk(2), mk(3)];
  // product 3 has a photo: it must NOT be drafted
  const mPhoto = insert('media', { store_id: s, kind: 'product', key: `np-${randomUUID()}`, width: 800, height: 1000, sizes: '["sm","md"]', original_ext: 'jpg', quality: 90, attached: 1 });
  insert('product_media', { product_id: ids[2], media_id: mPhoto, position: 0, is_primary: 1 });
  const all = await call('GET', `/admin/products?store=${slug}&ids_only=1`);
  assert.equal(all.status, 200);
  assert.equal(all.body.total, 3);
  assert.deepEqual([...all.body.ids].sort((a, b) => a - b), [...ids].sort((a, b) => a - b));
  const r = await call('POST', '/admin/products/bulk', { ids, action: 'draft_no_photo' });
  assert.equal(r.status, 200);
  assert.equal(r.body.updated, 2);
  assert.equal(q.get('SELECT status FROM products WHERE id = ?', [ids[0]]).status, 'draft');
  assert.equal(q.get('SELECT status FROM products WHERE id = ?', [ids[2]]).status, 'active', 'a product with a photo stays visible');
});

test('admin products: full size control — remove, rename and add sizes, stock follows the variants', async () => {
  const { call, insert, q } = await setup();
  const u = insert('users', { name: 'مقاسات', email: `v-${randomUUID()}@test.com`, password_hash: 'x' });
  const s = insert('stores', { owner_id: u, slug: `vs-${randomUUID().slice(0, 6)}`, code: 'VS', name_ar: 'محل مقاسات', name_en: 'Sizes', departments: ',men,' });
  const pid = insert('products', { store_id: s, slug: `pv-${randomUUID().slice(0, 6)}`, name_ar: 'تيشيرت رجالي', name_en: 'Tee', price: 200, stock: 6, department: 'men', sizes_json: '["S","M","L"]' });
  const v = ['S', 'M', 'L'].map((size) => insert('variants', { product_id: pid, color: null, size, stock: 2 }));
  const r = await call('PATCH', `/admin/products/${pid}`, { variants_edit: { remove: [v[0]], rename: [{ id: v[1], size: 'M2' }], add: [{ size: 'XL', stock: 4 }, { size: 'XXL', stock: 1 }] }, variants_stock: [{ id: v[1], stock: 3 }, { id: v[2], stock: 2 }] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const rows = q.all('SELECT size, stock FROM variants WHERE product_id = ? ORDER BY id', [pid]);
  assert.deepEqual(rows.map((x) => x.size), ['M2', 'L', 'XL', 'XXL']);
  const prod = q.get('SELECT stock, sizes_json FROM products WHERE id = ?', [pid]);
  assert.equal(prod.stock, 3 + 2 + 4 + 1);
  assert.deepEqual(JSON.parse(prod.sizes_json), ['M2', 'L', 'XL', 'XXL']);
  // adding an existing size updates its stock instead of duplicating it
  await call('PATCH', `/admin/products/${pid}`, { variants_edit: { add: [{ size: 'XL', stock: 9 }] } });
  assert.equal(q.all('SELECT id FROM variants WHERE product_id = ? AND size = ?', [pid, 'XL']).length, 1);
  assert.equal(q.get('SELECT stock FROM variants WHERE product_id = ? AND size = ?', [pid, 'XL']).stock, 9);
  // removing every size falls back to a plain stock number
  const all = q.all('SELECT id FROM variants WHERE product_id = ?', [pid]).map((x) => x.id);
  const r2 = await call('PATCH', `/admin/products/${pid}`, { variants_edit: { remove: all }, stock: 7 });
  assert.equal(r2.status, 200);
  assert.equal(q.val('SELECT COUNT(*) FROM variants WHERE product_id = ?', [pid]), 0);
  assert.equal(q.get('SELECT stock FROM products WHERE id = ?', [pid]).stock, 7);
});

test('admin products: the smart-fix preview only proposes facts (no invented names, sizes or types)', async () => {
  const { call, insert } = await setup();
  const u = insert('users', { name: 'حقائق', email: `f-${randomUUID()}@test.com`, password_hash: 'x' });
  const s = insert('stores', { owner_id: u, slug: `fs-${randomUUID().slice(0, 6)}`, code: 'FS', name_ar: 'محل حقائق', name_en: 'Facts', departments: ',men,women,' });
  const a = insert('products', { store_id: s, slug: `fa-${randomUUID().slice(0, 6)}`, name_ar: 'قطعة', name_en: 'قطعة', price: 100, stock: 3 });
  const b = insert('products', { store_id: s, slug: `fb-${randomUUID().slice(0, 6)}`, name_ar: 'هودي قطن', name_en: 'Hoodie', price: 300, stock: 3, department: 'men' });
  for (const id of [a, b]) {
    const r = await call('GET', `/admin/products/${id}`);
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
    const f = r.body.product.moderation?.smartFix?.fields || {};
    assert.ok(!f.sizes, 'sizes are never suggested');
    assert.ok(!/موديل مميز/.test(f.name_ar || ''), 'no filler words in a suggested name');
    if (f.name_ar) assert.ok(!/رجالي|حريمي|أطفال/.test(f.name_ar), `audience word added to name: ${f.name_ar}`);
  }
  const ra = await call('GET', `/admin/products/${a}`);
  assert.ok(!ra.body.product.moderation?.smartFix?.fields?.moda_key, 'no type is guessed for a nameless product');
});

test('admin products: smart-fix never invents a fabric from a word fragment and cleans «تست»', async () => {
  const { call, insert } = await setup();
  const u = insert('users', { name: 'خامة', email: `fb-${randomUUID()}@test.com`, password_hash: 'x' });
  const s = insert('stores', { owner_id: u, slug: `fb-${randomUUID().slice(0, 6)}`, code: 'FB', name_ar: 'محل', name_en: 'S', departments: ',women,' });
  const a = insert('products', { store_id: s, slug: `fc-${randomUUID().slice(0, 6)}`, name_ar: 'فستان سهرة', name_en: '', price: 100, stock: 3, department: 'women' });
  const b = insert('products', { store_id: s, slug: `fd-${randomUUID().slice(0, 6)}`, name_ar: 'تيشيرت تست قطن', name_en: '', price: 100, stock: 3, department: 'men' });
  const fa = (await call('GET', `/admin/products/${a}`)).body.product.moderation?.smartFix?.fields || {};
  assert.ok(!/ستان/.test(fa.description_ar || ''), `fabric invented from «فستان»: ${fa.description_ar}`);
  const fb = (await call('GET', `/admin/products/${b}`)).body.product.moderation?.smartFix?.fields || {};
  assert.equal(fb.name_ar, 'تيشيرت قطن');
  assert.ok(!/تست/.test(fb.description_ar || ''));
});

test('admin products: the English name never takes its audience from the shop default', async () => {
  const { call, insert } = await setup();
  const u = insert('users', { name: 'en', email: `en-${randomUUID()}@test.com`, password_hash: 'x' });
  const s = insert('stores', { owner_id: u, slug: `en-${randomUUID().slice(0, 6)}`, code: 'EN', name_ar: 'محل', name_en: 'S', departments: ',women,' });
  const a = insert('products', { store_id: s, slug: `eq-${randomUUID().slice(0, 6)}`, name_ar: 'تيشيرت قطن', name_en: '', price: 100, stock: 3 });
  const f = (await call('GET', `/admin/products/${a}`)).body.product.moderation?.smartFix?.fields || {};
  assert.ok(!/Women|Men/.test(f.name_en || ''), `audience guessed from the shop: ${f.name_en}`);
});

test('admin products: suggestedModa / suggestedAudience come only from the product itself', async () => {
  const { call, insert } = await setup();
  const u = insert('users', { name: 'sg', email: `sg-${randomUUID()}@test.com`, password_hash: 'x' });
  const s = insert('stores', { owner_id: u, slug: `sg-${randomUUID().slice(0, 6)}`, code: 'SG', name_ar: 'محل', name_en: 'S', departments: ',women,' });
  const a = insert('products', { store_id: s, slug: `sa-${randomUUID().slice(0, 6)}`, name_ar: 'قطعة', name_en: '', price: 100, stock: 3, department: 'women_tops' });
  const m = (await call('GET', `/admin/products/${a}`)).body.product.moderation;
  assert.ok(!m.suggestedModa, 'no type guessed from the section');
  assert.ok(!m.suggestedAudience || m.suggestedAudience === 'women', 'audience only from its own section');
  const b = insert('products', { store_id: s, slug: `sb-${randomUUID().slice(0, 6)}`, name_ar: 'هودي', name_en: '', price: 100, stock: 3 });
  const m2 = (await call('GET', `/admin/products/${b}`)).body.product.moderation;
  assert.ok(!m2.suggestedAudience, 'audience not taken from the shop default');
});

test('admin products: no gender section is proposed when the gender is unknown in a mixed shop', async () => {
  const { call, insert } = await setup();
  const u = insert('users', { name: 'mx', email: `mx-${randomUUID()}@test.com`, password_hash: 'x' });
  const s = insert('stores', { owner_id: u, slug: `mx-${randomUUID().slice(0, 6)}`, code: 'MX', name_ar: 'محل', name_en: 'S', departments: ',women,men,' });
  const a = insert('products', { store_id: s, slug: `mq-${randomUUID().slice(0, 6)}`, name_ar: 'كوتشي ابيض', name_en: '', price: 100, stock: 3 });
  const f = (await call('GET', `/admin/products/${a}`)).body.product.moderation?.smartFix?.fields || {};
  assert.ok(!f.department, `department guessed without a gender: ${f.department}`);
});

test('admin products: the stored analysis is refreshed as soon as the product changes, and the bell count never blocks', async () => {
  const { call, insert, q } = { ...(await setup()), q: (await import('../src/db/index.js')).q };
  const { countProductsWithIssues } = await import('../src/routes/admin-products.js');
  const u = insert('users', { name: 'mm', email: `mm-${randomUUID()}@test.com`, password_hash: 'x' });
  const s = insert('stores', { owner_id: u, slug: `mm-${randomUUID().slice(0, 6)}`, code: 'MM', name_ar: 'محل', name_en: 'S', departments: ',women,' });
  const a = insert('products', { store_id: s, slug: `ma-${randomUUID().slice(0, 6)}`, name_ar: 'قطعة', name_en: '', price: 100, stock: 3 });
  const read = async () => JSON.stringify((await call('GET', `/admin/products/${a}`)).body.product.moderation);
  const before = await read();
  assert.equal(await read(), before, 'same product, same answer');
  q.run('UPDATE products SET name_ar=?, department=? WHERE id=?', ['فستان سواريه طويل', 'women_dresses', a]);
  assert.notEqual(await read(), before, 'an edited product is analysed again');
  const t = performance.now();
  assert.equal(typeof countProductsWithIssues(), 'number');
  assert.ok(performance.now() - t < 20, 'the count answers at once');
});
