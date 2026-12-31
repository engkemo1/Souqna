import { AppError } from './errors.js';

/**
 * A shop that signed up by itself cannot add or change anything until the Twist team approves it.
 * It can sign in, see where its request stands, fix the request, and turn its alerts on. Nothing else is written.
 */
export const isWaiting = (store) => store?.status === 'pending' || store?.status === 'rejected';

const READ = ['GET', 'HEAD', 'OPTIONS'];
const OPEN = [/^\/application(\/logo)?\/?$/, /^\/push\//];

export const waitingError = (store) => (store.status === 'rejected'
  ? new AppError(403, 'store_rejected', 'طلب محلك محتاج تعديل. عدّله وابعته تاني عشان نفعّله.')
  : new AppError(403, 'store_pending', 'طلب محلك لسه بيتراجع. هتقدر تضيف وتعدّل أول ما نوافق عليه.'));

/** After requireOwner. The platform admin working inside the shop (admin key, or a session the admin opened) is not held back. */
export function approvedOnly(req, _res, next) {
  if (req.adminStore || req.adminVisit || !isWaiting(req.store) || READ.includes(req.method) || OPEN.some((p) => p.test(req.path))) return next();
  return next(waitingError(req.store));
}
