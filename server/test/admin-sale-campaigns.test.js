// Saving a Twist sale campaign from the admin screen: every theme the engine knows («twice» = وفّرها مرتين) must be accepted,
// and a campaign can exclude shops (no discount / no free shipping there) while everyone else still gets it.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const ADMIN_KEY = 'test-admin-key-0123456789';
process.env.DB_FILE = path.join(os.tmpdir(), `souqna-salecamp-${randomUUID()}.db`);
process.env.JWT_SECRET = `sc-${randomUUID()}-min32charslong-xxxxxxxx`;
process.env.ADMIN_KEY = ADMIN_KEY; process.env.NODE_ENV = 'test';
const { default: adminRoutes } = await import('../src/routes/admin.js');
const { errorHandler } = await import('../src/lib/errors.js');
const { insert, q } = await import('../src/db/index.js');
const { campaignUnit, shippingCampaignFor, THEMES, clearCampaignCache } = await import('../src/lib/sale-campaigns.js');
const app = express(); app.use(express.json()); app.use('/api/admin', adminRoutes); app.use(errorHandler);
const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => new Promise((r) => server.close(r)));
const call = async (method, url, body) => { const res = await fetch(`http://127.0.0.1:${server.address().port}/api/admin${url}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY }, body: JSON.stringify(body) }); return { status: res.status, json: await res.json().catch(() => ({})) }; };

const owner = insert('users', { name: 'O', email: 'o@sc.test', password_hash: 'x' });
const mk = (n) => insert('stores', { owner_id: owner, slug: `sc-${n}`, code: `SC${n}`, name_ar: 'م' + n, name_en: 'S' + n, status: 'active', shipping_fee: 40 });
const A = mk(1); const B = mk(2);
const prod = (sid, n) => q.get('SELECT * FROM products WHERE id=?', [insert('products', { store_id: sid, slug: `scp-${n}`, name_ar: 'منتج', name_en: 'P', price: 100, stock: 9, status: 'active', department: 'women_tops' })]);
const pA = prod(A, 1); const pB = prod(B, 2);
const now = Date.now();
const base = { kind: 'discount', name: 'حملة', status: 'draft', startsAt: now - 1000, endsAt: now + 3600e3, percent: 30 };

test('every theme the engine knows is accepted on save (incl. «twice»)', async () => {
  for (const theme of THEMES) {
    const r = await call('POST', '/sale-campaigns', { ...base, theme });
    assert.equal(r.status, 200, `${theme}: ${JSON.stringify(r.json)}`);
    assert.equal(r.json.campaign.theme, theme);
  }
  assert.equal((await call('POST', '/sale-campaigns', { ...base, theme: 'nope' })).status >= 400, true); // unknown themes are still refused
});

test('excluded shops get no discount and no free shipping; the others do', async () => {
  const d = await call('POST', '/sale-campaigns', { ...base, name: 'BF', theme: 'blackfriday', status: 'active', excludeStoreIds: [B] });
  assert.equal(d.status, 200); assert.deepEqual(d.json.campaign.excludeStoreIds, [B]);
  const s = await call('POST', '/sale-campaigns', { kind: 'shipping', name: 'شحن', status: 'active', startsAt: now - 1000, endsAt: now + 3600e3, minSubtotal: 0, excludeStoreIds: [B] });
  assert.equal(s.status, 200);
  clearCampaignCache();
  assert.equal(campaignUnit(pA), 30);
  assert.equal(campaignUnit(pB), 0);
  assert.ok(shippingCampaignFor(500, [A]));
  assert.equal(shippingCampaignFor(500, [B]), null);
  assert.equal(shippingCampaignFor(500, [A, B]), null); // a basket touching an excluded shop is not free
  const upd = await call('PUT', `/sale-campaigns/${d.json.campaign.id}`, { excludeStoreIds: [] });
  assert.equal(upd.status, 200); clearCampaignCache();
  assert.equal(campaignUnit(pB), 30); // no exclusions = every shop
});
