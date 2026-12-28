/**
 * The server answers everyone from one thread: a piece of heavy work freezes the site for every visitor and leaves no trace.
 * This writes one line each time it was frozen for more than 1.5 s, with what was being asked at that moment, so the cause can be found:
 *   docker compose logs app | grep '\\[frozen\\]'
 */
const LIMIT = 1500;
const open = new Map(); let seq = 0; let last = performance.now(); let started = null;

export function loopWatch(req, res, next) {
  const id = ++seq; open.set(id, `${req.method} ${String(req.originalUrl || req.url).split('?')[0].split('/').map((x) => (x.length > 24 ? '…' : x)).join('/').slice(0, 80)}`);
  const end = () => open.delete(id); res.once('finish', end); res.once('close', end);
  next();
}
export function startLoopWatch(log = (line) => console.warn(line)) {
  if (started) return started;
  last = performance.now();
  started = setInterval(() => {
    const now = performance.now(); const stuck = now - last - 500; last = now;
    if (stuck > LIMIT) log(`[frozen] ${(stuck / 1000).toFixed(1)}s at ${new Date().toISOString()} · ${[...open.values()].slice(0, 5).join(' | ') || 'no request open'}`);
  }, 500);
  started.unref?.();
  return started;
}
