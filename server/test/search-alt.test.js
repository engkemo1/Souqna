import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';

// English-only product names get Arabic search words made automatically (and Arabic-only names get English ones); the admin can also teach the search new words.
test('search-alt: other-language keywords are made once and make products findable; taught words work both ways', async () => {
  process.env.DB_FILE = path.join(os.tmpdir(), `souqna-alt-${randomUUID()}.db`);
  process.env.JWT_SECRET = `alt-test-${randomUUID()}`;
  process.env.GEMINI_API_KEY = 'test-key';
  let calls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { // fake Gemini: Arabic keywords for the English names and English keywords for the Arabic one
    if (!String(url).includes('generativelanguage')) return realFetch(url, init);
    calls += 1;
    const prompt = JSON.parse(init.body).contents[0].parts[0].text;
    const ids = [...prompt.matchAll(/^(\d+): (.+)$/gm)].map((m) => ({ id: Number(m[1]), name: m[2] }));
    const alt = (n) => (/trench/i.test(n) ? 'كوت زيزو معطف جاكيت طويل' : /vest/i.test(n) ? 'فيست ميميو صديري' : /سويت/.test(n) ? 'sweatshirt zorbaz' : 'x');
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ items: ids.map((i) => ({ id: i.id, alt: alt(i.name) })) }) }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const { default: routes, _resetSearchCache } = await import('../src/routes/public.js');
  const { errorHandler } = await import('../src/lib/errors.js');
  const { insert, q } = await import('../src/db/index.js');
  const { runSearchAltOnce, missingLang, cleanAlt, onlyScript, searchAltStatus } = await import('../src/lib/search-alt.js');
  const { addSynonym, listSynonyms, deleteSynonym } = await import('../src/lib/search-synonyms.js');

  assert.equal(missingLang({ name_ar: 'Trench Coat', name_en: '' }), 'ar');
  assert.equal(missingLang({ name_ar: 'سويت شيرت', name_en: '' }), 'en');
  assert.equal(missingLang({ name_ar: 'جاكيت', name_en: 'Jacket' }), null, 'both languages are already there');
  assert.equal(cleanAlt('كوت، ترنش! (طويل) - coat'), 'كوت ترنش طويل coat');

  assert.equal(onlyScript('كوت coat معطف', 'ar'), 'كوت معطف', 'an Arabic list for an English name keeps only Arabic words');
  assert.equal(onlyScript('جاكيت jacket hoodie', 'en'), 'jacket hoodie');

  const app = express(); app.use(express.json()); app.use('/api', routes); app.use(errorHandler);
  const server = createServer(app); await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const find = async (term) => { _resetSearchCache(); return ((await (await fetch(`${base}/search?q=${encodeURIComponent(term)}`)).json()).items || []).map((i) => i.name?.en || i.name?.ar || i.name); };
  try {
    const user = insert('users', { name: 'Alt Test', email: `${randomUUID()}@example.test`, password_hash: 'x' });
    const store = insert('stores', { owner_id: user, slug: `alt-${randomUUID().slice(0, 8)}`, code: 'ALT', name_ar: 'محل', name_en: 'Shop' });
    const mk = (name_ar, name_en) => insert('products', { store_id: store, slug: `p-${randomUUID().slice(0, 8)}`, name_ar, name_en, price: 500, status: 'active' });
    const coat = mk('Long Belted Trench Coat', ''); const vest = mk('Puffer Vest', ''); const sweat = mk('سويت شيرت قطن', ''); const both = mk('جاكيت جلد', 'Leather Jacket');

    assert.equal((await find('زيزو')).length, 0, 'before the keywords exist, an Arabic word cannot find an English-only name');
    const r1 = await runSearchAltOnce();
    assert.equal(r1.translated, 3, 'three products miss a language; the bilingual one is skipped');
    assert.equal(calls, 2, 'one batched call to translate and one to check them');
    assert.equal(q.get('SELECT search_alt FROM products WHERE id=?', [both]).search_alt, null);
    assert.match(q.get('SELECT search_alt FROM products WHERE id=?', [coat]).search_alt, /زيزو/);

    const afterAr = await find('زيزو'); assert.ok(afterAr.some((n) => /Trench/.test(n)), `«زيزو» finds the English-named coat, got ${afterAr}`);
    assert.ok((await find('ميميو')).some((n) => /Puffer/.test(n)), '«ميميو» finds Puffer Vest');
    assert.ok((await find('zorbaz')).some((n) => /سويت/.test(n)), 'an English word finds the Arabic-named sweatshirt');

    const r2 = await runSearchAltOnce(); assert.equal(r2.translated, 0); assert.equal(calls, 2, 'never asked twice for the same names');
    q.run('UPDATE products SET name_ar=? WHERE id=?', ['Long Trench Coat Beige', coat]);
    const r3 = await runSearchAltOnce(); assert.equal(r3.translated, 1, 'a renamed product is translated again'); assert.equal(calls, 4);
    assert.equal(searchAltStatus().waiting, 0);

    // words taught by the admin
    assert.equal((await find('كاجوال شتوي طويل')).length >= 0, true);
    const none = await find('بالطو الشتا'); // not covered by the built-in words for «Long Trench Coat Beige» beyond what was generated
    const add = addSynonym('بلطو شيك', 'Puffer'); assert.ok(add.id); assert.equal(addSynonym('بلطو شيك', 'Puffer').error, 'exists');
    assert.ok((await find('بلطو شيك')).some((n) => /Puffer/.test(n)), 'a taught word finds the product it was linked to');
    assert.ok(deleteSynonym(add.id)); assert.equal(listSynonyms().length, 0);
    assert.equal((await find('بلطو شيك')).some((n) => /Puffer/.test(n)), false, 'removing the word stops it');
    void none;
  } finally { server.close(); globalThis.fetch = realFetch; }
});
