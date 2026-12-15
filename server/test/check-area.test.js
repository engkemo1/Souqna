import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os'; import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';

test('check-area: Google first (when keyed), OpenStreetMap otherwise, cached, capped, never throws', async () => {
  process.env.DB_FILE = path.join(os.tmpdir(), `ca-${randomUUID()}.db`); process.env.JWT_SECRET = 'x';
  const { areaIsReal, _areaCheckReset } = await import('../src/lib/areaCheck.js');
  const real = globalThis.fetch; const calls = [];
  const reply = (obj) => ({ ok: true, json: async () => obj });
  globalThis.fetch = async (u) => {
    const url = decodeURIComponent(String(u)); calls.push(url);
    if (url.includes('maps.googleapis')) return reply(url.includes('اسطنها') ? { status: 'ZERO_RESULTS', results: [] } : { status: 'OK', results: [{ types: ['sublocality', 'political'] }] });
    if (url.includes('nominatim')) return reply(url.includes('اسطنها') ? [] : [{ category: 'place', type: 'suburb' }]);
    return real(u);
  };
  try {
    _areaCheckReset();
    assert.equal(await areaIsReal('حدائق أكتوبر', 'الجيزة', { key: 'k', dailyMax: 5 }), true);
    assert.equal(await areaIsReal('اسطنها', 'الجيزة', { key: 'k', dailyMax: 5 }), false);
    assert.ok(calls.every((c) => c.includes('maps.googleapis')), 'a keyed server asks Google');
    const n = calls.length; await areaIsReal('حدائق أكتوبر', 'الجيزة', { key: 'k', dailyMax: 5 }); assert.equal(calls.length, n, 'a repeated name is answered from the cache');
    _areaCheckReset(); calls.length = 0;
    assert.equal(await areaIsReal('الشيخ زايد', '', { key: '', dailyMax: 5 }), true); assert.ok(calls[0].includes('nominatim'), 'no key = OpenStreetMap');
    assert.equal(await areaIsReal('اسطنها', '', { key: '', dailyMax: 5 }), false);
    _areaCheckReset(); calls.length = 0;
    assert.equal(await areaIsReal('a1', '', { key: '', dailyMax: 1 }), true); assert.equal(await areaIsReal('b2', '', { key: '', dailyMax: 1 }), null, 'over the daily cap = unknown, not blocked');
    globalThis.fetch = async () => { throw new Error('offline'); }; _areaCheckReset();
    assert.equal(await areaIsReal('x', '', { key: 'k', dailyMax: 5 }), null, 'offline = unknown');
    // Google quota error falls through to OpenStreetMap
    globalThis.fetch = async (u) => (String(u).includes('googleapis') ? reply({ status: 'OVER_QUERY_LIMIT' }) : reply([{ category: 'boundary' }])); _areaCheckReset();
    assert.equal(await areaIsReal('طنطا', '', { key: 'k', dailyMax: 5 }), true);
  } finally { globalThis.fetch = real; }
});

test('POST /marketplace/check-area answers {real} and validates input', async () => {
  process.env.DB_FILE = path.join(os.tmpdir(), `ca2-${randomUUID()}.db`); process.env.JWT_SECRET = 'x'; delete process.env.GOOGLE_MAPS_API_KEY;
  const { default: routes } = await import('../src/routes/public.js');
  const { errorHandler } = await import('../src/lib/errors.js');
  const app = express(); app.use(express.json()); app.use('/api', routes); app.use(errorHandler);
  const server = createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const api = `http://127.0.0.1:${server.address().port}/api`;
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) => (String(u).includes('nominatim') ? { ok: true, json: async () => [{ category: 'place' }] } : real(u, o));
  try {
    const post = (b) => real(`${api}/marketplace/check-area`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
    const ok = await post({ city: 'سوميد', governorate: 'الجيزة' }); assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { real: true });
    assert.equal((await post({ city: 'x' })).status, 422);
  } finally { globalThis.fetch = real; server.closeAllConnections?.(); server.close(); }
});
