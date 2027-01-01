/**
 * The photo-search models work in a process of their own (visual-child.js). One photo keeps a model busy for several seconds, and inside the
 * web server that froze the whole site for every visitor (measured live: the simplest request waited 4–11 s during each photo search).
 * Same arrangement as cutout.js. VISUAL_INPROCESS=1 brings the models back into the server.
 */
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SEPARATE = process.env.VISUAL_CHILD !== '1' && process.env.VISUAL_INPROCESS !== '1' && process.env.NODE_ENV !== 'test';
const CHILD_FILE = process.env.VISUAL_CHILD_FILE || fileURLToPath(new URL('./visual-child.js', import.meta.url));
let child = null; let seq = 0;
const jobs = new Map(); const goneListeners = new Set();
/** called when the helper stops, whatever the reason: nothing is loaded any more */
export const onHelperGone = (fn) => goneListeners.add(fn);

function dropChild(why) {
  const c = child; child = null;
  const waiting = [...jobs.values()]; jobs.clear();
  for (const j of waiting) { clearTimeout(j.timer); j.reject(new Error(why)); }
  for (const fn of goneListeners) fn(why);
  try { c?.kill('SIGKILL'); } catch { /* already gone */ }
}
function helper() {
  if (child?.connected) return child;
  const c = fork(CHILD_FILE, [], { env: { ...process.env, VISUAL_CHILD: '1' }, serialization: 'advanced', execArgv: ['--no-warnings'] });
  c.on('message', (m) => { const j = jobs.get(m.id); if (!j) return; jobs.delete(m.id); clearTimeout(j.timer); if (m.error) j.reject(new Error(m.error)); else j.resolve(m.value); });
  const gone = () => { if (child === c) dropChild('the photo helper stopped'); };
  c.on('error', gone); c.on('exit', gone); c.on('disconnect', gone);
  c.unref(); c.channel?.unref?.(); // never keeps the server (or a script) from closing
  child = c;
  return c;
}
/** Runs one job in the helper. A job that never ends stops the helper; the next job starts a fresh one. */
export function askHelper(op, arg, ms = 90e3) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => dropChild('the photo helper took too long'), ms);
    jobs.set(id, { resolve, reject, timer });
    try { helper().send({ id, op, arg }, (e) => { if (e) dropChild(e.message); }); } catch (e) { dropChild(e.message); }
  });
}
