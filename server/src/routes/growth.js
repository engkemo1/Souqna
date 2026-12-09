import { Router } from 'express';
import { z } from 'zod';
import { h } from '../lib/errors.js';
import { requireBuyer } from '../lib/buyers.js';
import { myCredits, getConfig, joinReferral, claimReferral, recordVisit, referralStatus, activeHourDeal } from '../lib/growth.js';

/** Public side of the growth tools (Admin → النمو): everything answers "off" until admin turns a tool on. */
const r = Router();
const noStore = (res) => res.setHeader('Cache-Control', 'no-store');

r.get('/config', h((_req, res) => {
  noStore(res);
  const c = getConfig();
  res.json({ referral: c.referral.on ? { on: true, inviteeValue: c.referral.inviteeValue, inviteeMin: c.referral.inviteeMin, inviterValue: c.referral.inviterValue, milestoneCount: c.referral.milestoneCount, milestoneValue: c.referral.milestoneValue } : { on: false }, hourDeal: activeHourDeal() });
}));
r.get('/hour-deal', h((_req, res) => { noStore(res); res.json({ deal: activeHourDeal() }); }));
// the number always comes from the signed-in account, never from the request body: nobody can claim a link for a number that isn't theirs
r.post('/referral/join', requireBuyer, h((req, res) => { noStore(res); res.json(joinReferral(req.buyer.phone, { ip: req.ip })); }));
r.post('/referral/visit', h((req, res) => { noStore(res); const d = z.object({ code: z.string().max(20), vt: z.string().max(64).optional() }).parse(req.body); res.json(recordVisit(d.code, { ip: req.ip, vt: d.vt })); }));
r.post('/referral/claim', requireBuyer, h((req, res) => {
  noStore(res);
  const d = z.object({ code: z.string().max(20), vt: z.string().max(64).optional() }).parse(req.body);
  res.json(claimReferral(d.code, req.buyer.phone, { ip: req.ip, vt: d.vt }));
}));
r.get('/referral/status', h((req, res) => { noStore(res); res.json(referralStatus(String(req.query.token || ''))); }));

r.get('/my-credits', requireBuyer, h((req, res) => { noStore(res); res.json({ items: myCredits(req.buyer.phone) }); }));

export default r;
