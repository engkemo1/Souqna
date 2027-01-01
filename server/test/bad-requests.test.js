import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-bad-${randomUUID()}.db`);
process.env.JWT_SECRET = `bad-jwt-secret-${randomUUID()}-min32charslong`;
process.env.NODE_ENV = 'test';
process.env.R2_PUBLIC_URL = 'https://media.example.com'; // the live setting: photos are on R2, MEDIA_BASE_URL is still «/media»

const { app } = await import('../src/index.js');
const { errorHandler } = await import('../src/lib/errors.js');
const server = createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => new Promise((resolve) => server.close(resolve)));

test('an old photo link goes to the photo on the media domain; anything else is a plain 404', async () => {
  const r = await fetch(`${base}/media/39/55614363287d283c/md.webp`, { redirect: 'manual' });
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://media.example.com/39/55614363287d283c/md.webp');
  for (const p of ['/media/', '/media/39', '/media//evil.com/a.webp', '/media/..%2f..%2fetc%2fpasswd']) {
    const x = await fetch(base + p, { redirect: 'manual' });
    assert.ok([400, 403, 404].includes(x.status), `${p} -> ${x.status}`);
  }
});

test('a broken request is the visitor\'s error (400), not a server fault (500)', async () => {
  const r = await fetch(`${base}/api/marketplace/orders`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":' });
  assert.equal(r.status, 400);
  assert.equal((await fetch(`${base}/api/stores/%E0%A4%A`)).status, 400);
});

test('a failure of another company\'s service stays a server error, whatever status it carries', () => {
  let status; const res = { status(s) { status = s; return this; }, json() {} };
  errorHandler(Object.assign(new Error('Meta said no'), { status: 401 }), { method: 'GET', originalUrl: '/x' }, res, () => {});
  assert.equal(status, 500);
});
