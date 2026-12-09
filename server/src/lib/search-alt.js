/**
 * Search words in the OTHER language, made automatically for every product.
 * A shop that names a product in English only («Trench Coat») would never be found by «كوت»; one that writes Arabic only would not be found by «coat».
 * Once per product (and again only when its name changes) a short list of keywords in the missing language is asked from Gemini (free tier first, Claude
 * if its key is set) and saved in products.search_alt. Search reads it as part of the name. Shops do nothing; SEARCH_ALT=0 turns it off; failures are
 * simply retried on the next round and never block anything.
 */
import crypto from 'node:crypto';
import { q } from '../db/index.js';
import { recordAi, usageDay } from './ai-usage.js';

let ready = false;
export function ensureSearchAltColumns() {
  if (ready) return;
  for (const col of ['search_alt TEXT', 'search_alt_key TEXT']) { try { q.run(`ALTER TABLE products ADD COLUMN ${col}`); } catch { /* already there */ } }
  ready = true;
}

const gkey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
const akey = () => process.env.ANTHROPIC_API_KEY || '';
let chain = null; // the stylist's provider chain (Mistral, Groq, Cerebras, … whichever keys the server has), loaded on first use
const loadChain = async () => { if (!chain) { try { const m = await import('./stylist.js'); chain = { call: m.llmFallbackCall, ready: () => Object.values(m.providerReady).some((f) => { try { return f(); } catch { return false; } }) }; } catch (e) { lastError = `stylist: ${e.message}`.slice(0, 200); } } return chain; };
export const searchAltEnabled = () => process.env.SEARCH_ALT !== '0' && Boolean(gkey() || akey() || chain?.ready());
let lastError = '';
const MODELS = () => [...new Set([process.env.SEARCH_ALT_MODEL, 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-flash-latest'].filter(Boolean))];

const AR = /[؀-ۿ]/; const LAT = /[a-z]/i;
export const keyOf = (p) => crypto.createHash('sha1').update(`${p.name_ar || ''}|${p.name_en || ''}`).digest('hex').slice(0, 12);
/** Which language is missing: 'ar' (English-only name), 'en' (Arabic-only name) or null (both already there, or nothing to translate). */
export function missingLang(p) {
  const a = String(p.name_ar || ''); const e = String(p.name_en || '');
  if (AR.test(a) && LAT.test(e)) return null;
  const all = `${a} ${e}`;
  if (all.replace(/[^\p{L}]/gu, '').length < 3) return null;
  if (LAT.test(all) && !AR.test(all)) return 'ar';
  if (AR.test(all) && !LAT.test(all)) return 'en';
  return null; // mixed in one field: the dictionary in search-text.js covers it
}

const PROMPT = (items) => `You help an Egyptian online fashion marketplace's search. For each product name below, write search keywords in the OTHER language, the way Egyptian shoppers would type them.
Accuracy matters more than quantity: a wrong keyword makes shoppers see the wrong product.
- If the name is English, give Arabic keywords in everyday Egyptian spelling (جاكيت، كوتشي، تيشيرت، بنطلون، هودي، فستان…).
- If the name is Arabic, give English keywords (jacket, hoodie, jeans, sneakers…).
- Translate ONLY what the name says: the garment type, and the material, colour, pattern or fit words that appear in it. Add a synonym only when it means exactly the same garment (e.g. «Trench Coat» → «ترنش كوت معطف بالطو»).
- Never add a different garment type, gender, age, season, style or brand that the name does not state.
- If a word has no translation or you are not sure what it means (a model name, a made-up or foreign word), do not guess a meaning: write it as it sounds in the target script. For an English name write that word in Arabic letters (Zorba → زوربا). For an Arabic name write that word in Latin letters the way Egyptians type it (كاجوال → kagwal, فانلة → fanela), in addition to any real English translation.
3 to 10 words, separated by spaces, no punctuation, no brand names, and nothing but the target language.
Return JSON only: {"items":[{"id":<id>,"alt":"<keywords>"}]}
Products:
${items.map((i) => `${i.id}: ${i.name}`).join('\n')}`;

/** Second, independent look: a reviewer removes every keyword that does not describe the product. */
const CHECK = (items) => `You are a strict reviewer for an Egyptian fashion marketplace's search. Each line is "id: product name => keywords". Remove every keyword that is wrong or not clearly implied by the product name (a different garment, colour, material, gender or age; a bad translation). A word that is only the sound of a word from the name written in the other script (transliteration, e.g. Zorba → زوربا, فانلة → fanela) is correct: keep it. Keep the correct ones; do not add new words. If none are right return an empty alt.
Return JSON only: {"items":[{"id":<id>,"alt":"<kept keywords>"}]}
${items.map((i) => `${i.id}: ${i.name} => ${i.alt}`).join('\n')}`;

const parse = (s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
const usedUp = new Map(); let goodModel = null;

async function askGemini(prompt) {
  const base = process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1beta';
  const day = usageDay(); let last = null;
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: 2500, responseMimeType: 'application/json' } };
  for (const model of [...new Set([goodModel, ...MODELS()].filter(Boolean))]) {
    if (usedUp.get(model) === day) continue;
    const res = await fetch(`${base}/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': gkey() }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    const j = await res.json().catch(() => ({}));
    if (res.ok) { goodModel = model; recordAi('gemini', 'search', 'ok', '', model); return parse((j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('')); }
    last = new Error(`Gemini ${res.status} (${model})`);
    if (res.status === 404) continue;
    recordAi('gemini', 'search', res.status === 429 ? 'limited' : 'failed', last.message, model);
    if (res.status === 429) { usedUp.set(model, day); if (goodModel === model) goodModel = null; continue; }
    break;
  }
  throw last || new Error('Gemini limit');
}
async function askClaude(prompt) {
  const model = process.env.SEARCH_ALT_CLAUDE || 'claude-haiku-4-5';
  const res = await fetch(process.env.ANTHROPIC_URL || 'https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': akey(), 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 2500, temperature: 0, messages: [{ role: 'user', content: prompt }] }), signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) { recordAi('anthropic', 'search', res.status === 429 ? 'limited' : 'failed', `Claude ${res.status}`, model); throw new Error(`Claude ${res.status}`); }
  const j = await res.json(); recordAi('anthropic', 'search', 'ok', '', model);
  return parse((j.content || []).map((c) => c.text || '').join(''));
}
async function ask(prompt) {
  let err = null;
  if (gkey()) { try { return await askGemini(prompt); } catch (e) { err = e; } }
  if (akey()) { try { return await askClaude(prompt); } catch (e) { err = e; } }
  const c = await loadChain();
  if (c?.ready()) { const text = await c.call('You return JSON only.', [{ role: 'user', content: prompt }]); return parse(String(text || '')); }
  throw err || new Error('no AI key');
}

/** Keep letters, digits and spaces only; at most 14 words. */
/** Only words written in the wanted script: Arabic keywords for an English name, English keywords for an Arabic one. */
export const onlyScript = (alt, lang) => String(alt || '').split(/\s+/).filter((w) => (lang === 'ar' ? AR.test(w) && !LAT.test(w) : LAT.test(w) && !AR.test(w))).join(' ');
export const cleanAlt = (s) => String(s ?? '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 12).join(' ').slice(0, 140);

const note = (e) => { const m = String(e?.message || e).slice(0, 200); if (m !== lastError) console.warn(`[search-alt] ${m}`); lastError = m; };
const tries = new Map(); // product id → failed rounds (after 3 the product is marked done without keywords, so one odd name cannot stall the queue)
let running = false;
/** One round: products whose name changed (or that were never checked) → mark / translate a batch. Returns { translated, pending }. */
export async function runSearchAltOnce({ limit = 10 } = {}) {
  ensureSearchAltColumns();
  if (running) return { translated: 0, pending: 0, busy: true };
  running = true;
  try {
    const rows = q.all("SELECT id, name_ar, name_en, search_alt_key FROM products WHERE status='active'");
    const need = [];
    for (const r of rows) {
      const k = keyOf(r);
      if (r.search_alt_key === k) continue;
      if (!missingLang(r)) q.run('UPDATE products SET search_alt=NULL, search_alt_key=? WHERE id=?', [k, r.id]); // nothing to add: remember that
      else need.push({ ...r, key: k });
    }
    if (!need.length) return { translated: 0, pending: 0 };
    if (!gkey() && !akey()) await loadChain();
    if (!searchAltEnabled()) return { translated: 0, pending: need.length, off: true };
    const batch = need.slice(0, limit);
    const input = batch.map((r) => ({ id: r.id, name: `${r.name_ar || ''} ${r.name_en || ''}`.replace(/\s+/g, ' ').trim().slice(0, 140) }));
    let out = [];
    try { out = (await ask(PROMPT(input))).items || []; lastError = ''; } catch (e) { out = []; note(e); }
    const langOf = new Map(batch.map((r) => [r.id, missingLang(r)]));
    const draft = out.map((o) => ({ id: Number(o.id), alt: onlyScript(cleanAlt(o.alt), langOf.get(Number(o.id))) })).filter((o) => o.alt && langOf.has(o.id));
    let checked = null;
    if (draft.length) {
      const nameOf = new Map(input.map((i) => [i.id, i.name]));
      try { checked = (await ask(CHECK(draft.map((d) => ({ ...d, name: nameOf.get(d.id) }))))).items || []; } catch (e) { checked = null; note(e); } // reviewer unavailable: retry the whole round later rather than save unchecked words
    }
    if (draft.length && !checked) return { translated: 0, pending: need.length, retry: true };
    const byId = new Map((checked || []).map((o) => [Number(o.id), onlyScript(cleanAlt(o.alt), langOf.get(Number(o.id)))]));
    let translated = 0;
    for (const r of batch) {
      const alt = byId.get(r.id);
      if (alt) { q.run('UPDATE products SET search_alt=?, search_alt_key=? WHERE id=?', [alt, r.key, r.id]); translated += 1; tries.delete(r.id); }
      else { const n = (tries.get(r.id) || 0) + 1; tries.set(r.id, n); if (n >= 3) { q.run('UPDATE products SET search_alt=NULL, search_alt_key=? WHERE id=?', [r.key, r.id]); tries.delete(r.id); } }
    }
    return { translated, pending: need.length - translated };
  } finally { running = false; }
}

/** For the admin: how many products already have their other-language keywords and how many are waiting. */
export function searchAltStatus() {
  ensureSearchAltColumns();
  const rows = q.all("SELECT id, name_ar, name_en, search_alt, search_alt_key FROM products WHERE status='active'");
  let done = 0; let waiting = 0;
  for (const r of rows) { if (r.search_alt) done += 1; else if (missingLang(r) && r.search_alt_key !== keyOf(r)) waiting += 1; }
  return { enabled: searchAltEnabled(), done, waiting, lastError };
}

let timer = null;
export function startSearchAltJobs() {
  if (timer || process.env.NODE_ENV === 'test') return;
  ensureSearchAltColumns();
  loadChain().catch(() => {});
  const tick = () => { runSearchAltOnce().catch(() => {}); };
  setTimeout(tick, 20e3).unref?.();
  timer = setInterval(tick, 60e3); timer.unref?.();
}
