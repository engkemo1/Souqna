/**
 * The team's own notes on a visitor (by anonymous device id, so they stay with the person across visits):
 * where the follow-up stands, a note, a star, and a day to come back to them. Never shown to the visitor.
 */
import { q, db } from '../db/index.js';
import { AppError } from './errors.js';
import { cairoNow } from './sameDay.js';

db.exec(`CREATE TABLE IF NOT EXISTS visitor_crm (vid TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', starred INTEGER NOT NULL DEFAULT 0, follow_at TEXT, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_vcrm_follow ON visitor_crm(follow_at);`);

export const CRM_STATUS = { contacted: 'اتكلمنا معاه', waiting: 'مستني رده', won: 'اشترى', lost: 'مش مهتم' };
const EMPTY = { status: '', note: '', starred: false, follow_at: null, at: null };
const view = (r) => (r ? { status: r.status, note: r.note, starred: !!r.starred, follow_at: r.follow_at || null, at: r.at } : { ...EMPTY });

export const crmOf = (vid) => view(q.get('SELECT * FROM visitor_crm WHERE vid=?', [vid]));

/** Only the fields that were sent change; an entry left with nothing in it is removed. */
export function saveCrm(sid, b = {}) {
  const vid = q.val('SELECT vid FROM visit_sessions WHERE id=?', [String(sid || '')]);
  if (!vid) throw new AppError(404, 'not_found', 'visit not found');
  const next = { ...crmOf(vid) };
  if (b.status !== undefined) { if (b.status && !CRM_STATUS[b.status]) throw new AppError(422, 'validation_failed', 'bad status'); next.status = b.status || ''; }
  if (b.note !== undefined) next.note = String(b.note || '').trim().slice(0, 500);
  if (b.starred !== undefined) next.starred = !!b.starred;
  if (b.follow_at !== undefined) { if (b.follow_at && !/^\d{4}-\d{2}-\d{2}$/.test(b.follow_at)) throw new AppError(422, 'validation_failed', 'bad date'); next.follow_at = b.follow_at || null; }
  if (!next.status && !next.note && !next.starred && !next.follow_at) { q.run('DELETE FROM visitor_crm WHERE vid=?', [vid]); return { ...EMPTY }; }
  q.run('INSERT INTO visitor_crm (vid, status, note, starred, follow_at, at) VALUES (?,?,?,?,?,?) ON CONFLICT(vid) DO UPDATE SET status=excluded.status, note=excluded.note, starred=excluded.starred, follow_at=excluded.follow_at, at=excluded.at',
    [vid, next.status, next.note, next.starred ? 1 : 0, next.follow_at, new Date().toISOString()]);
  return crmOf(vid);
}

/** People whose follow-up day is today or already passed (closed ones excluded) and who still have a visit to open. */
export const crmDue = () => q.val("SELECT COUNT(*) FROM visitor_crm c WHERE c.follow_at IS NOT NULL AND c.follow_at <= ? AND c.status NOT IN ('won','lost') AND EXISTS (SELECT 1 FROM visit_sessions s WHERE s.vid=c.vid)", [cairoNow().date]) || 0;
