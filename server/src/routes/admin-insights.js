import { Router } from 'express';
import { z } from 'zod';
import { h, AppError } from '../lib/errors.js';
import { couriersReport, addSettlement, deleteSettlement, alertsReport, marketInsights, auditList, exportCsv, todayGlance, forgetTerm } from '../lib/insights.js';
import { campaignStats } from '../lib/traffic.js';
import { growthReport } from '../lib/engage.js';
import { stylistLogReport } from '../lib/stylist-log.js';
import { q } from '../db/index.js';
import { listSynonyms, addSynonym, deleteSynonym } from '../lib/search-synonyms.js';
import { searchAltStatus } from '../lib/search-alt.js';

/** Extra platform-admin endpoints. Mounted inside the admin router, so the admin key / 2-step check has already run. */
const r = Router();
const days = (v, fallback = 30, allowed = [7, 14, 30, 90]) => (allowed.includes(Number(v)) ? Number(v) : fallback);

r.get('/couriers', h((req, res) => { res.json(couriersReport(days(req.query.days, 14))); }));

r.post('/couriers/:id/settlements', h((req, res) => {
  const body = z.object({ amount: z.coerce.number().int().min(1).max(1_000_000), note: z.string().trim().max(120).optional(), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(req.body);
  const id = addSettlement(Number(req.params.id), body.amount, body.note, body.day);
  if (!id) throw new AppError(404, 'not_found', 'Courier not found.');
  res.status(201).json({ id });
}));
r.delete('/couriers/settlements/:id', h((req, res) => {
  if (!deleteSettlement(Number(req.params.id))) throw new AppError(404, 'not_found', 'Settlement not found.');
  res.json({ ok: true });
}));

r.get('/growth', h((_req, res) => { res.json(growthReport()); }));
r.get('/today', h((_req, res) => { res.json(todayGlance()); }));
r.get('/campaigns', h((req, res) => { res.json(campaignStats(days(req.query.days, 30, [7, 30, 90]))); }));
r.get('/stylist-log', h((req, res) => { res.json(stylistLogReport(days(req.query.days, 30, [7, 30, 90]))); }));
r.get('/alerts', h((_req, res) => { res.json(alertsReport()); }));
r.get('/insights', h((req, res) => { res.json(marketInsights(days(req.query.days, 30, [7, 30, 90]))); }));
r.get('/audit', h((req, res) => { res.json({ items: auditList(Number(req.query.limit) || 300) }); }));

r.get('/export/:kind', h((req, res) => {
  const out = exportCsv(req.params.kind, days(req.query.days, 30, [7, 30, 90]));
  if (!out) throw new AppError(404, 'not_found', 'Unknown export.');
  res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="twist-${out.name}-${new Date().toISOString().slice(0, 10)}.csv"`).send(out.csv);
}));


/* ---- teach the search: words customers type that find nothing, and the meanings the admin gave them */
const noPad = (s) => String(s).replace(/\s+/g, ' ').trim();
r.get('/search-fix', h((req, res) => {
  const d = days(req.query.days, 30, [7, 14, 30, 90]);
  const gaps = q.all("SELECT term, SUM(misses) AS misses, SUM(searches) AS searches FROM search_terms WHERE day >= date('now', ?) GROUP BY term HAVING SUM(misses) > 0 ORDER BY SUM(misses) DESC, SUM(searches) DESC LIMIT 40", [`-${d} day`]);
  const taught = new Set(listSynonyms().map((x) => noPad(x.term).toLowerCase()));
  res.json({ gaps: gaps.map((g) => ({ ...g, taught: taught.has(noPad(g.term).toLowerCase()) })), synonyms: listSynonyms(), alt: searchAltStatus() });
}));
r.post('/search-synonyms', h((req, res) => {
  const b = z.object({ term: z.string().trim().min(2).max(40), means: z.string().trim().min(2).max(120) }).parse(req.body);
  const out = addSynonym(b.term, b.means);
  if (out.error === 'exists') throw new AppError(409, 'exists', 'The word is already taught.');
  if (out.error) throw new AppError(422, 'invalid', 'Write the word and what it means.');
  // does the meaning exist in any product? (a hint for the admin; nothing is refused)
  const like = `%${noPad(b.means.split(/[,،]/)[0]).toLowerCase()}%`;
  const matches = q.val("SELECT COUNT(*) FROM products WHERE status='active' AND (LOWER(name_ar) LIKE ? OR LOWER(COALESCE(name_en,'')) LIKE ? OR LOWER(COALESCE(search_alt,'')) LIKE ?)", [like, like, like]);
  res.status(201).json({ id: out.id, matches });
}));
r.delete('/search-synonyms/:id', h((req, res) => {
  if (!deleteSynonym(req.params.id)) throw new AppError(404, 'not_found', 'Not found.');
  res.json({ ok: true });
}));
/** Remove a word from «كلمات بدون نتيجة» and the search counts (test searches, typos). */
r.delete('/search-terms', h((req, res) => {
  const { term } = z.object({ term: z.string().trim().min(1).max(60) }).parse(req.query);
  if (!forgetTerm(term)) throw new AppError(404, 'not_found', 'Not found.');
  res.json({ ok: true });
}));

export default r;
