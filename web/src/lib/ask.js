import { api } from './api.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * A question the shopper is waiting on (prices, delivery fee). An answer that does not come is asked for again after a few seconds, instead of leaving
 * the page on «بنحسب رسوم التوصيل…» for minutes with a dead button. Only for requests that change nothing on the server.
 */
export async function ask(path, body, { tries = 5, ms = 7000, alive = () => true } = {}) {
  let last;
  for (let i = 0; i < tries && alive(); i++) {
    const ctl = new AbortController(); const id = setTimeout(() => ctl.abort(), ms);
    try { return await api(path, { method: 'POST', body, signal: ctl.signal }); } catch (e) {
      last = e;
      if (e.status >= 400 && e.status < 500) throw e; // a real answer: asking again will not change it
      await wait(400 * (i + 1));
    } finally { clearTimeout(id); }
  }
  throw last || new Error('no answer');
}
