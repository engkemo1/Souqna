import { Router } from 'express';
import { z } from 'zod';
import { h, AppError } from '../lib/errors.js';
import { getConfig, saveSection, growthStats, exposure, listInvites, voidInvite, startHourDeal, stopHourDeal, activeHourDeal, processRewards, sweepDormant } from '../lib/growth.js';

/** Admin → النمو. Mounted inside the admin router (admin key + audit log already ran). */
const r = Router();
const fail = (out) => {
  if (out.notFound) throw new AppError(404, 'not_found', 'Not found.');
  if (out.errors) throw new AppError(422, 'validation_failed', 'Invalid data', out.errors);
  return out;
};
const view = () => { const cfg = getConfig(); return { cfg, ...growthStats(), exposure: exposure(cfg), hourDeal: activeHourDeal() }; };

r.get('/growth', h((_req, res) => { try { processRewards(); } catch { /* the page still loads */ } res.json(view()); }));
r.put('/growth/:section', h((req, res) => {
  const body = z.object({}).passthrough().parse(req.body);
  fail(saveSection(req.params.section, body));
  res.json(view());
}));
r.post('/growth/hour-deal/start', h((_req, res) => { startHourDeal(); res.json(view()); }));
r.post('/growth/hour-deal/stop', h((_req, res) => { stopHourDeal(); res.json(view()); }));
r.post('/growth/dormant/run', h((_req, res) => { const sent = sweepDormant(); res.json({ sent, ...view() }); }));
r.get('/growth/invites', h((_req, res) => { res.json({ items: listInvites() }); }));
r.post('/growth/invites/:id/void', h((req, res) => { fail(voidInvite(Number(req.params.id))); res.json({ ok: true }); }));

export default r;
