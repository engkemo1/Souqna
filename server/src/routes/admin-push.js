/** Device registration for the admin phone app. Mounted inside the admin router, so it is behind the admin key + two-step session. */
import { Router } from 'express';
import { z } from 'zod';
import { h } from '../lib/errors.js';
import { registerAdminDevice, removeAdminDevice, inboxList, inboxMarkRead } from '../lib/fcm.js';

const r = Router();
const body = z.object({ token: z.string().trim().min(20).max(400) });

r.post('/push/fcm', h((req, res) => {
  registerAdminDevice(body.parse(req.body).token);
  res.status(201).json({ ok: true });
}));

r.post('/push/fcm/remove', h((req, res) => {
  removeAdminDevice(body.parse(req.body).token);
  res.json({ ok: true });
}));

/** The admin app's notification list (what the phone was told, newest first). */
r.get('/inbox', h((_req, res) => res.json(inboxList('admin', null))));
r.post('/inbox/read', h((_req, res) => { inboxMarkRead('admin', null); res.json({ ok: true }); }));

export default r;
