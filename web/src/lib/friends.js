/** Small private keys kept on this phone: who asked a question, who voted, and which shared links are mine. Nothing here identifies the person. */
import { api } from './api.js';

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const random = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return [...a].map((x) => x.toString(16).padStart(2, '0')).join(''); };
let once = null; // private mode: the same key for the whole visit

function deviceKey(name) { const k = `twist.${name}`; const have = read(k, ''); if (/^[a-f0-9]{24}$/.test(have)) return have; once ||= random(); write(k, once); return once; }
export const voterKey = () => deviceKey('voter');
export const askKey = () => deviceKey('asker');

export const ownerKeyOf = (token) => read('twist.shared', {})[token] || '';
export function rememberOwner(token, key) { const all = Object.entries(read('twist.shared', {})).slice(-30); write('twist.shared', Object.fromEntries([...all, [token, key]])); }
export const ownerHeaders = (token) => { const k = ownerKeyOf(token); return k ? { 'x-owner-key': k } : {}; };

export const shareName = () => read('twist.sharename', '');
export const saveShareName = (v) => write('twist.sharename', String(v || '').slice(0, 30));

/** One list per phone: sending it again sends the same link with what is in the favourites now. */
export async function saveMyList({ productIds, title, name }) {
  const mine = read('twist.mylist', null);
  if (mine && ownerKeyOf(mine)) {
    try { await api(`/lists/${mine}`, { method: 'PUT', headers: ownerHeaders(mine), body: { productIds, title } }); return mine; } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }
  }
  const made = await api('/lists', { method: 'POST', body: { productIds, title, name } });
  rememberOwner(made.token, made.key); write('twist.mylist', made.token);
  return made.token;
}
export async function makePoll(body) { const made = await api('/polls', { method: 'POST', body }); rememberOwner(made.token, made.key); return made.token; }
export const linkTo = (path) => `${window.location.origin}${path}`;
