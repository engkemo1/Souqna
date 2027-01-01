/** The photo-search models in a process of their own (started by visual-helper.js), so the web server keeps answering while a photo is analysed. */
import os from 'node:os';
import { clipReady, clipStatus, clipEmbedImage, clipEmbedTexts } from './visual-clip.js';
import { detectPerson } from './visual-person.js';

try { os.setPriority(5); } catch { /* not allowed here: normal priority */ } // pages first, photos second
const OPS = {
  ready: async () => { await clipReady(); return clipStatus(); },
  image: (buffer) => clipEmbedImage(Buffer.from(buffer)),
  texts: (texts) => clipEmbedTexts(texts),
  person: (buffer) => detectPerson(Buffer.from(buffer)),
};
process.on('message', async ({ id, op, arg }) => {
  let answer;
  try { answer = { id, value: await OPS[op](arg) }; } catch (e) { answer = { id, error: String(e?.message || e) }; }
  if (process.connected) process.send(answer, () => {});
});
process.on('disconnect', () => process.exit(0));
