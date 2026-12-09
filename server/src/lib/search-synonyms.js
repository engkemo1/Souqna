/**
 * Words the admin teaches the search ("when a customer types X, also show products called Y"), saved from Admin → التحليلات → كلمات بدون نتيجة.
 * They join the built-in synonym groups of search-text.js, so they work in both directions and with spelling variants.
 */
import { q } from '../db/index.js';

let ready = false;
function ensure() {
  if (ready) return;
  q.run('CREATE TABLE IF NOT EXISTS search_synonyms (id INTEGER PRIMARY KEY, term TEXT NOT NULL, means TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');
  ready = true;
}
const clean = (s) => String(s ?? '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

export function listSynonyms() { ensure(); return q.all('SELECT id, term, means, created_at FROM search_synonyms ORDER BY id DESC LIMIT 500'); }

/** `means` can list several words separated by a comma / «،» / «و». Returns the new id. */
export function addSynonym(term, means) {
  ensure();
  const t = clean(term); const m = String(means ?? '').split(/[,،]/).map(clean).filter(Boolean).join('،').slice(0, 120);
  if (t.length < 2 || !m) return { error: 'invalid' };
  if (q.get('SELECT 1 AS x FROM search_synonyms WHERE term=? AND means=?', [t, m])) return { error: 'exists' };
  q.run('INSERT INTO search_synonyms(term, means) VALUES (?,?)', [t, m]);
  return { id: q.val('SELECT MAX(id) FROM search_synonyms') };
}
export function deleteSynonym(id) { ensure(); return q.run('DELETE FROM search_synonyms WHERE id=?', [Number(id)]).changes > 0; }

/** Groups for search-text.js (setExtraGroups): the typed word plus every word it means. */
export function synonymGroups() { ensure(); return q.all('SELECT term, means FROM search_synonyms').map((r) => [r.term, ...r.means.split('،')]); }
/** Changes whenever a word is added or removed, so the search index knows to rebuild. */
export function synonymVersion() { ensure(); return `${q.val('SELECT COUNT(*) FROM search_synonyms')}-${q.val('SELECT COALESCE(MAX(id),0) FROM search_synonyms')}`; }
