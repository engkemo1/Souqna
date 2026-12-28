/** The background-removal model in a process of its own (started and stopped by cutout.js), so the web server keeps answering while it works. */
import os from 'node:os';
import { maskHere } from './cutout.js';

try { os.setPriority(10); } catch { /* not allowed here: normal priority */ } // shoppers first, photos second
const IDLE_MS = Math.max(1, Number(process.env.CUTOUT_IDLE_MIN) || 15) * 60e3;
let idle = null;
const rest = () => { clearTimeout(idle); idle = setTimeout(() => process.exit(0), IDLE_MS); }; // gives all its memory back

process.on('message', async ({ id, buffer, width, height, opts }) => {
  clearTimeout(idle);
  try {
    const { alpha, risky } = await maskHere(Buffer.from(buffer), width, height, opts);
    process.send({ id, alpha, risky });
  } catch (e) { process.send({ id, error: String(e?.message || e) }); }
  rest();
});
process.on('disconnect', () => process.exit(0));
rest();
