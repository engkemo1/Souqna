/**
 * Alerts for the private pages that are not orders («تصميم خاص», «جهاز العروسة»): the customer may have no account, so the link's token is what a phone or a
 * browser subscribes with, exactly like an order's tracking link.
 */
import { q } from '../db/index.js';
import { notifyBuyer, notifyOrderDevices } from './buyers.js';
import { notifyOrderFcm } from './fcm.js';

/** One message to the customer of a private page: the account's inbox, the phone app and the browser. Never breaks the caller. */
export function notifyPrivate({ token, buyerId = null, kind, title, body, url }) {
  const tag = `${kind}-${token.slice(0, 8)}`;
  if (buyerId) notifyBuyer(buyerId, { kind, title, body, url }, { fcm: false });
  notifyOrderFcm(token, { title, body, url, tag }, buyerId);
  // an account that already gets browser alerts is not told twice
  if (!buyerId || !q.get('SELECT 1 AS y FROM buyer_push WHERE buyer_id=? LIMIT 1', [buyerId])) notifyOrderDevices(token, { title, body, url, tag });
}
