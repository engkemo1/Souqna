/** Every page that is shared shows its own picture, and the picture really exists. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

process.env.DB_FILE = path.join(os.tmpdir(), `souqna-covers-${randomUUID()}.db`);
process.env.JWT_SECRET = `covers-jwt-${randomUUID()}-min32charslong`;
process.env.NODE_ENV = 'test';
const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../web');
const { config } = await import('../src/config.js');
const made = !fs.existsSync(path.join(config.webDist, 'index.html'));
if (made) { fs.mkdirSync(config.webDist, { recursive: true }); fs.copyFileSync(path.join(web, 'index.html'), path.join(config.webDist, 'index.html')); }
const { app } = await import('../src/index.js');
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); if (made) fs.rmSync(config.webDist, { recursive: true, force: true }); });

const PAGES = { '/': 'share/home', '/stores': 'share/stores', '/join': 'join-share', '/near': 'share/near', '/categories': 'share/categories', '/services': 'share/services', '/visual': 'share/visual', '/track': 'share/track', '/track/abc123': 'share/track', '/request': 'share/request', '/custom-design': 'share/design', '/custom-design/new': 'share/design', '/jihaz': 'share/bride', '/about': 'share/home', '/contact': 'share/home' };
test('each link has its own cover', async () => {
  for (const [url, name] of Object.entries(PAGES)) {
    const html = await (await fetch(`http://127.0.0.1:${server.address().port}${url}`)).text();
    const img = html.match(/property="og:image" content="([^"]+)"/)?.[1] || '';
    assert.ok(img.endsWith(`/brand/${name}.jpg`), `${url} -> ${img}`);
    for (const m of html.matchAll(/(?:og|twitter):(?:title|description)" content="([^"]*)"/g)) if (!/contact/.test(url)) assert.ok(!m[1].includes('بنها'), `${url} names a city: ${m[1]}`);
    assert.ok(fs.existsSync(path.join(web, 'public', 'brand', `${name}.jpg`)), `missing picture: ${name}`);
  }
});
