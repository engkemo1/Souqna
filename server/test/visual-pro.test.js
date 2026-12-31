// Photo-search QA (Dec 2026): screenshots, wrong type guesses, order of the pieces, lingerie next to a hoodie, catalogue refresh speed.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const { screenshotPhoto, normalize } = await import('../src/lib/visual-core.js');
const { neighbourFamily } = await import('../src/lib/visual-related.js');
const taxonomy = await import('../src/lib/visual-taxonomy.js');
let embeds = 0;
const meanRgb = async (buf) => { embeds++; const { data } = await sharp(buf).resize(8, 8, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const m = [0, 0, 0]; for (let i = 0; i < data.length; i += 3) for (let k = 0; k < 3; k++) m[k] += data[i + k] / 255 / (data.length / 3); return m; };
const rows = [];
mock.module('../src/db/index.js', { namedExports: { q: { all: (sql) => (/FROM visual_vectors/.test(sql) ? rows.map((r) => ({ ...r, vec: Buffer.from(r.vec.buffer), hist: null })) : []), get: () => null, run: () => {} }, insert: () => {} } });
mock.module('../src/lib/media.js', { namedExports: { readMediaFile: async () => { throw new Error('n/a'); } } });
mock.module('../src/lib/visual-person.js', { namedExports: { detectPerson: async () => null } });
mock.module('../src/lib/visual-clip.js', { namedExports: {
  CLIP_MODEL_NAME: 'fake-clip', clipReady: async () => true, clipStatus: () => ({ loaded: true }),
  clipEmbedImage: async (buf) => [...await meanRgb(buf), 0.2],
  clipEmbedTexts: async (texts) => texts.map((t) => (/watch|jewelry|belt|cap|necktie/.test(t) ? [0.9, 0.9, 0.9, 0.2] : [0.1, 0.9, 0.1, 0.9])), // white things «are» accessories
} });
const visual = await import('../src/lib/visual.js');
const add = (id, name, department, rgb) => rows.push({ id, slot: `m${id}`, vec: normalize([...rgb, 0.2]), is_primary: 1, name_ar: name, name_en: '', department, cat_text: '' });
const solid = (w, h, c) => sharp({ create: { width: w, height: h, channels: 3, background: c } });

test('a phone screenshot is reduced to the photo in it; normal photos are left alone', async () => {
  const photo = await solid(720, 900, { r: 150, g: 60, b: 40 }).png().toBuffer();
  const text = await solid(300, 24, { r: 20, g: 20, b: 20 }).png().toBuffer();
  for (const bg of ['#ffffff', '#000000']) {
    const shot = await solid(720, 1560, bg).composite([{ input: photo, top: 160, left: 0 }, { input: text, top: 60, left: 30 }, { input: text, top: 1150, left: 30 }]).jpeg().toBuffer();
    const m = await sharp(await screenshotPhoto(shot)).metadata();
    assert.equal(m.width, 720); assert.ok(Math.abs(m.height - 900) <= 16, `height ${m.height}`);
  }
  assert.equal(await screenshotPhoto(await solid(600, 800, '#884422').jpeg().toBuffer()), null, 'ordinary photo');
  assert.equal(await screenshotPhoto(await solid(600, 1100, '#ffffff').composite([{ input: await solid(200, 800, '#223355').png().toBuffer(), top: 150, left: 200 }]).jpeg().toBuffer()), null, 'a tall dress on a white page');
  assert.equal(await screenshotPhoto(await solid(600, 1200, '#775533').jpeg().toBuffer()), null, 'a full-screen story');
});

test('neighbours decide the type only when they agree', () => {
  const fam = { 1: 'tops', 2: 'tops', 3: 'tops', 4: 'bags', 5: null };
  assert.equal(neighbourFamily([{ id: 1, score: 0.8 }, { id: 2, score: 0.79 }, { id: 4, score: 0.74 }], (i) => fam[i]).family, 'tops');
  assert.equal(neighbourFamily([{ id: 1, score: 0.8 }, { id: 4, score: 0.8 }], (i) => fam[i]), null);
  assert.equal(neighbourFamily([{ id: 1, score: 0.5 }], (i) => fam[i]), null, 'nothing similar enough');
});

test('a white shirt read as «accessories» is shown as a top, with tops as alternatives, and lingerie is kept out', async () => {
  add(1, 'قميص رجالي ابيض', 'men', [0.95, 0.95, 0.95]); add(2, 'قميص رجالي سادة', 'men', [0.9, 0.93, 0.95]); add(3, 'تيشيرت ابيض', 'men', [0.93, 0.9, 0.92]);
  add(4, 'لانجيري بيكيني', 'underwear', [0.94, 0.95, 0.93]);
  visual.invalidateVisualCache();
  const img = await solid(400, 400, { r: 242, g: 242, b: 242 }).jpeg().toBuffer();
  const out = await visual.searchByImage(img, { _model: 'fake-clip' });
  assert.equal(out.groups[0].type, 'tops');
  const shown = out.groups.flatMap((g) => [...g.items, ...g.similar].map((x) => x.id));
  assert.ok(shown.includes(1)); assert.ok(!shown.includes(4), 'no lingerie');
  const before = embeds;
  await visual.searchByImage(img, { _model: 'fake-clip', type: 'tops' });
  assert.equal(embeds, before, 'the same photo is not analysed twice');
});

test('refreshing the catalogue does not work the types out again', () => {
  const list = Array.from({ length: 300 }, (_, i) => ({ name_ar: `هودي رجالي ${i}`, department: 'men' }));
  let t = performance.now(); list.forEach((r) => taxonomy.visualProductFamily(r)); const first = performance.now() - t;
  t = performance.now(); list.forEach((r) => taxonomy.visualProductFamily(r)); const second = performance.now() - t;
  assert.ok(second < first / 5, `${first} → ${second}`);
});

test('dark photo in a night-mode screenshot keeps its dark bottom part', async () => {
  const photo = await solid(720, 900, { r: 120, g: 90, b: 70 }).composite([{ input: await solid(720, 260, { r: 26, g: 24, b: 30 }).png().toBuffer(), top: 640, left: 0 }]).png().toBuffer();
  const shot = await solid(720, 1560, '#000000').composite([{ input: photo, top: 160, left: 0 }]).jpeg().toBuffer();
  const m = await sharp(await screenshotPhoto(shot)).metadata();
  assert.ok(Math.abs(m.height - 900) <= 16, `height ${m.height}`);
});

test('types are prepared in small steps after a restart', async () => { assert.equal(await visual.primeFamilies(), 0); });
