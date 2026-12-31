/** Which version of the shopper app is on the store: the app asks when it opens and offers the update. 0 = nothing published yet, so nothing is shown. */
import { Router } from 'express';
import { z } from 'zod';
import { q } from '../db/index.js';
import { h, AppError } from '../lib/errors.js';

const KEY = 'app_release';
const BASE = { latest: 0, min: 0, url: 'https://play.google.com/store/apps/details?id=com.twist.souqna' };
const read = () => { try { return { ...BASE, ...JSON.parse(q.val('SELECT value FROM app_settings WHERE key=?', [KEY]) || '{}') }; } catch { return BASE; } };

const r = Router();
r.get('/app/release', h((_req, res) => res.set('Cache-Control', 'public, max-age=300').json(read())));
export default r;

/** Inside the admin router («system» permission). */
export function mountAppRelease(admin) {
  admin.get('/status/app-release', h((_req, res) => res.json(read())));
  admin.put('/status/app-release', h((req, res) => {
    const n = z.coerce.number().int().min(0).max(1e6);
    const b = z.object({ latest: n, min: n, url: z.string().trim().max(300).regex(/^https:\/\/(play\.google\.com|twistegy\.com|www\.twistegy\.com)\//, 'invalid') }).parse(req.body);
    if (b.min > b.latest) throw new AppError(422, 'validation_failed', 'أقل نسخة شغالة مينفعش تكون أكبر من آخر نسخة.', { min: 'too_big' });
    q.run('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [KEY, JSON.stringify(b)]);
    res.json(read());
  }));
}
