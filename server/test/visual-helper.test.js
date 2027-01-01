/** The photo models run in their own process: the server keeps answering while a photo is analysed, and a helper that dies is replaced. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const file = path.join(os.tmpdir(), `visual-fake-${process.pid}.mjs`);
fs.writeFileSync(file, `
process.on('message', ({ id, op, arg }) => {
  if (op === 'ready') return process.send({ id, value: { model: 'm', loaded: true, loading: false, error: null, dtypes: { vision: 'q8', text: 'q8' } } });
  if (op === 'image' && Buffer.from(arg).toString() === 'die') process.exit(1);
  if (op === 'image') { const end = Date.now() + 1500; while (Date.now() < end); return process.send({ id, value: Float32Array.from([1, 2, process.pid]) }); } // a model at work: this process is held completely
  if (op === 'texts') return process.send({ id, value: arg.map(() => new Float32Array(4)) });
  if (op === 'person') return process.send({ id, value: [0.1, 0.1, 0.9, 0.9] });
});
process.on('disconnect', () => process.exit(0));`);
process.env.NODE_ENV = 'development'; process.env.VISUAL_CHILD_FILE = file;
const { clipReady, clipStatus, clipEmbedImage, clipEmbedTexts } = await import('../src/lib/visual-clip.js');
const { detectPerson } = await import('../src/lib/visual-person.js');
const { cropRegions } = await import('../src/lib/visual-core.js');
test.after(() => fs.rmSync(file, { force: true }));

test('the server is free while a photo is analysed', async () => {
  assert.equal(clipStatus().loaded, false);
  assert.equal(await clipReady(), true);
  assert.equal(clipStatus().loaded, true);
  let worst = 0; let last = performance.now();
  const beat = setInterval(() => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; }, 20);
  const vec = await clipEmbedImage(Buffer.from('photo'));
  clearInterval(beat);
  assert.ok(vec instanceof Float32Array); assert.equal(vec[0], 1); assert.notEqual(vec[2], process.pid);
  assert.ok(worst < 500, `held for ${Math.round(worst)} ms`);
  const texts = await clipEmbedTexts(['a', 'b']);
  assert.ok(texts.length === 2 && texts[0] instanceof Float32Array);
  assert.deepEqual(await detectPerson(Buffer.from('x')), [0.1, 0.1, 0.9, 0.9]);
});

test('a helper that dies fails only its own job; the next photo gets a new one', async () => {
  await assert.rejects(clipEmbedImage(Buffer.from('die')));
  assert.equal(clipStatus().loaded, false);
  assert.equal((await clipEmbedImage(Buffer.from('photo')))[1], 2);
});

test('a piece the shopper marked is searched as it is; a tall cut may still be an outfit', async () => {
  const photo = (width, height) => sharp({ create: { width, height, channels: 3, background: '#335577' } }).jpeg().toBuffer();
  assert.deepEqual((await cropRegions(await photo(400, 420), { single: true })).map((r) => r.key), ['full']);
  assert.ok((await cropRegions(await photo(300, 700), { single: true })).length > 1);
});
