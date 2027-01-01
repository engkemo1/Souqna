/**
 * Staff accounts of one store: the owner adds people (cashier / catalog / manager) who sign in with their own email and password
 * and see only what their role allows. The owner account is unchanged: it is simply the store's `owner_id`.
 *  orders  = orders, returns, customers, reviews          (the person who answers customers and packs)
 *  catalog = products, photos, categories                 (the person who uploads)
 *  manager = everything except managing staff
 */
import { q, db, insert, tx } from '../db/index.js';

db.exec(`CREATE TABLE IF NOT EXISTS store_staff (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  perm TEXT NOT NULL DEFAULT 'orders',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);`);
db.exec('CREATE INDEX IF NOT EXISTS idx_store_staff_store ON store_staff(store_id)');

export const PERMS = ['orders', 'catalog', 'manager'];
// The overview (sales figures) is for the owner and managers only; catalog staff get no order alerts (they carry customer names and phones).
const COMMON = ['notifications', 'product-types', 'moda-types', 'store'];
const ALLOW = {
  orders: [...COMMON, 'push', 'orders', 'returns', 'customers', 'reviews', 'questions', 'quick-messages'],
  catalog: [...COMMON, 'products', 'variants', 'media', 'categories', 'categories-order', 'category-picker', 'category-usage', 'category-requests', 'photo-style', 'wa-products', 'ai', 'visual-demand', 'questions'],
};

/** The store this user works for and how: the owner of a store, or an active staff member of one. */
export function storeForUser(userId) {
  const own = q.get('SELECT * FROM stores WHERE owner_id=? ORDER BY id LIMIT 1', [userId]);
  if (own) return { store: own, perm: 'owner' };
  const st = q.get('SELECT s.*, ss.perm AS _perm FROM store_staff ss JOIN stores s ON s.id=ss.store_id WHERE ss.user_id=? AND ss.active=1', [userId]);
  if (!st) return null;
  const { _perm, ...store } = st;
  return { store, perm: _perm };
}

/** May a staff member with this role call this owner-API route? (Owners are never checked.) Staff can only read the store itself. */
export function staffAllowed(perm, method, path) {
  const seg = String(path || '/').split('/')[1] || '';
  if (seg === 'staff') return false; // only the owner manages staff
  if (perm === 'manager') return true;
  if (seg === 'store') return ['GET', 'HEAD'].includes(method);
  return (ALLOW[perm] || []).includes(seg);
}

export const listStaff = (storeId) => q.all(`SELECT ss.id, ss.perm, ss.active, ss.created_at, u.name, u.email FROM store_staff ss JOIN users u ON u.id=ss.user_id WHERE ss.store_id=? ORDER BY ss.id`, [storeId])
  .map((r) => ({ ...r, active: !!r.active }));

export async function addStaff(storeId, { name, email, password, perm }) {
  const { hashPassword } = await import('./auth.js');
  const hash = await hashPassword(password);
  return tx(() => {
    const uid = insert('users', { name, email, password_hash: hash, role: 'staff', must_change_password: 1 });
    return insert('store_staff', { store_id: storeId, user_id: uid, perm, active: 1 });
  });
}

/** Phones and browsers this person signed in on stop getting the store's alerts. */
function dropDevices(userId) {
  q.run("DELETE FROM fcm_devices WHERE audience='owner' AND user_id=?", [userId]);
  q.run('DELETE FROM push_subscriptions WHERE user_id=?', [userId]);
}

/** Change role / switch on or off / reset the password. Switching off signs the person out everywhere. */
export async function updateStaff(storeId, id, { perm, active, password }) {
  const row = q.get('SELECT * FROM store_staff WHERE id=? AND store_id=?', [id, storeId]);
  if (!row) return null;
  const { revokeUserSessions, hashPassword } = await import('./auth.js');
  if (perm) {
    q.run('UPDATE store_staff SET perm=? WHERE id=?', [perm, id]);
    if (perm === 'catalog') dropDevices(row.user_id);
  }
  if (active !== undefined) {
    q.run('UPDATE store_staff SET active=? WHERE id=?', [active ? 1 : 0, id]);
    q.run('UPDATE users SET role=? WHERE id=?', [active ? 'staff' : 'disabled', row.user_id]);
    if (!active) { revokeUserSessions(row.user_id); dropDevices(row.user_id); }
  }
  if (password) {
    q.run('UPDATE users SET password_hash=?, must_change_password=1 WHERE id=?', [await hashPassword(password), row.user_id]);
    revokeUserSessions(row.user_id);
  }
  return true;
}

/** Close a former staff account: it can no longer sign in, its phones stop getting alerts and its email is free to be used again. */
async function closeAccount(userId) {
  const { revokeUserSessions } = await import('./auth.js');
  q.run("UPDATE users SET role='disabled', email='removed-' || id || '-' || email WHERE id=? AND role IN ('staff','disabled') AND email NOT LIKE 'removed-%'", [userId]);
  revokeUserSessions(userId);
  dropDevices(userId);
}

/** Before a store is deleted: its staff accounts would otherwise stay behind with no store. Returns the function to call once the store is gone. */
export function staffOfDeletedStore(storeId) {
  const ids = q.all('SELECT user_id AS id FROM store_staff WHERE store_id=?', [storeId]).map((x) => x.id);
  return async () => { for (const id of ids) await closeAccount(id); };
}

export async function removeStaff(storeId, id) {
  const row = q.get('SELECT * FROM store_staff WHERE id=? AND store_id=?', [id, storeId]);
  if (!row) return false;
  q.run('DELETE FROM store_staff WHERE id=?', [id]);
  await closeAccount(row.user_id);
  return true;
}
