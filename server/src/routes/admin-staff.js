import { Router } from 'express';
import { z } from 'zod';
import { q } from '../db/index.js';
import { h, AppError } from '../lib/errors.js';
import { hashPassword, verifyPassword } from '../lib/auth.js';
import { checkRateLimit, recordRateLimitHit, clearRateLimit } from '../lib/rate-limit.js';
import { SECTIONS, cleanPerms, resolvedPerms, makeStaffToken, publicUser } from '../lib/admin-staff.js';

const username = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,32}$/, 'اسم المستخدم: حروف إنجليزي وأرقام و . _ - بس، من ٣ لـ ٣٢ حرف');
const password = z.string().min(8, 'الباسورد لازم ٨ حروف على الأقل').max(100);
const LOCK_AFTER = 8;
const sqlTime = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
let dummyHash = null;

/** POST /api/admin/staff/login — public (the panel's sign-in form). Same error for a wrong user or a wrong password. */
export const staffLogin = h(async (req, res) => {
  const b = z.object({ username: z.string().trim().toLowerCase().max(40), password: z.string().max(100) }).parse(req.body || {});
  const bucket = `admin:staff:${req.ip}`;
  checkRateLimit(bucket, { max: 12, windowMs: 10 * 60e3, record: false, code: 'too_many_attempts', message: 'محاولات كتير. استنى شوية وجرّب تاني.' });
  const u = q.get('SELECT * FROM admin_users WHERE username=?', [b.username]);
  if (u?.locked_until && u.locked_until > sqlTime()) throw new AppError(429, 'locked', 'الحساب اتقفل مؤقتًا بعد محاولات غلط كتير. جرّب بعد ربع ساعة.');
  dummyHash ||= await hashPassword('not-a-real-password');
  const pw = await verifyPassword(b.password, u?.pass_hash || dummyHash);
  const ok = pw.valid && u && u.active;
  if (!ok) {
    recordRateLimitHit(bucket);
    if (u) {
      const failed = (u.failed || 0) + 1;
      q.run('UPDATE admin_users SET failed=?, locked_until=? WHERE id=?', [failed >= LOCK_AFTER ? 0 : failed, failed >= LOCK_AFTER ? sqlTime(Date.now() + 15 * 60e3) : null, u.id]);
    }
    throw new AppError(401, 'bad_credentials', 'اسم المستخدم أو الباسورد غلط.');
  }
  clearRateLimit(bucket);
  q.run('UPDATE admin_users SET failed=0, locked_until=NULL, last_login=? WHERE id=?', [sqlTime(), u.id]);
  res.json({ token: makeStaffToken(u), user: publicUser(u) });
});

const r = Router();

/** Who is signed in and what they may do (drives the panel's menu). */
r.get('/me', h((req, res) => {
  const u = req.adminUser;
  const eff = u || { role: 'owner' };
  res.json({
    role: eff.role, username: u?.username || null, name: u ? (u.name || u.username) : 'المالك', viaKey: !u,
    canManageStaff: eff.role === 'owner', perms: resolvedPerms(eff),
  });
}));

r.get('/staff', h((_req, res) => {
  res.json({ users: q.all('SELECT * FROM admin_users ORDER BY id').map(publicUser), sections: SECTIONS });
}));

const base = { name: z.string().trim().max(60).optional(), role: z.enum(['owner', 'staff']).optional(), perms: z.record(z.string(), z.string()).optional() };

r.post('/staff', h(async (req, res) => {
  const b = z.object({ username, password, ...base }).parse(req.body || {});
  if (q.get('SELECT id FROM admin_users WHERE username=?', [b.username])) throw new AppError(409, 'username_taken', 'اسم المستخدم ده مستخدم قبل كده.');
  const id = Number(q.run('INSERT INTO admin_users (username, name, pass_hash, role, perms_json) VALUES (?,?,?,?,?)',
    [b.username, b.name || '', await hashPassword(b.password), b.role || 'staff', JSON.stringify(cleanPerms(b.perms))]).lastInsertRowid);
  res.status(201).json({ user: publicUser(q.get('SELECT * FROM admin_users WHERE id=?', [id])) });
}));

r.patch('/staff/:id', h(async (req, res) => {
  const id = Number(req.params.id);
  const u = q.get('SELECT * FROM admin_users WHERE id=?', [id]);
  if (!u) throw new AppError(404, 'not_found', 'الحساب مش موجود.');
  const b = z.object({ ...base, active: z.boolean().optional(), password: password.optional() }).parse(req.body || {});
  if (req.adminUser?.id === id && (b.active === false || (b.role && b.role !== 'owner'))) throw new AppError(409, 'self', 'متقدرش توقف أو تخفّض حسابك إنت.');
  const sets = []; const args = [];
  const put = (col, v) => { sets.push(`${col}=?`); args.push(v); };
  if (b.name !== undefined) put('name', b.name);
  if (b.role !== undefined) put('role', b.role);
  if (b.perms !== undefined) put('perms_json', JSON.stringify(cleanPerms(b.perms)));
  if (b.active !== undefined) put('active', b.active ? 1 : 0);
  let bump = b.active === false;
  if (b.password) { put('pass_hash', await hashPassword(b.password)); put('failed', 0); sets.push('locked_until=NULL'); bump = true; }
  if (bump) sets.push('token_version=token_version+1');
  if (sets.length) q.run(`UPDATE admin_users SET ${sets.join(', ')} WHERE id=?`, [...args, id]);
  res.json({ user: publicUser(q.get('SELECT * FROM admin_users WHERE id=?', [id])) });
}));

r.delete('/staff/:id', h((req, res) => {
  const id = Number(req.params.id);
  if (req.adminUser?.id === id) throw new AppError(409, 'self', 'متقدرش تمسح حسابك إنت.');
  if (!q.get('SELECT id FROM admin_users WHERE id=?', [id])) throw new AppError(404, 'not_found', 'الحساب مش موجود.');
  q.run('DELETE FROM admin_users WHERE id=?', [id]);
  res.json({ deleted: true });
}));

export default r;
