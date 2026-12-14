import { useEffect, useState } from 'react';
import { api } from './api.js';

/** Each store's promised delivery time in days for the stores in the basket (slug -> days). Not set / not loaded yet = 1 day (24 hours). */
export function useDeliveryDays(slugs) {
  const key = [...new Set(slugs)].sort().join(',');
  const [days, setDays] = useState({});
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    api('/marketplace/cart-check', { method: 'POST', body: { slugs: key.split(',') } }).then((r) => { if (alive && r?.days) setDays(r.days); }).catch(() => {});
    return () => { alive = false; };
  }, [key]);
  return days;
}

export function daysText(n, ar, max) {
  const d = Math.max(1, Number(n) || 1);
  const m = Math.max(d, Number(max) || d);
  if (m > d) return ar ? `توصيل خلال ${d} إلى ${m} ${m <= 10 ? 'أيام' : 'يوم'}` : `Delivery within ${d}–${m} days`; // outside Banha: a range
  if (d === 1) return ar ? 'توصيل خلال يوم' : 'Delivery within 1 day';
  return ar ? `توصيل خلال ${d} ${d <= 10 ? 'أيام' : 'يوم'}` : `Delivery within ${d} days`;
}

/**
 * Delivery time for THIS destination: slug -> { min, max, inside }. Inside Banha (from a shop in / near Banha) it is the shop's own promise
 * («توصيل خلال يوم»); anywhere else it is a range up to 3 days. `days` is each shop's own promise. Waits for the city to settle before asking.
 */
export function useDeliveryPromise(slugs, city) {
  const key = [...new Set(slugs)].sort().join(',');
  const [state, setState] = useState({ days: {}, promise: {} });
  const c = String(city || '').trim();
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    const id = setTimeout(() => {
      api('/marketplace/cart-check', { method: 'POST', body: { slugs: key.split(','), ...(c ? { city: c } : {}) } })
        .then((r) => { if (alive && r?.days) setState({ days: r.days, promise: r.promise || {} }); }).catch(() => {});
    }, 350);
    return () => { alive = false; clearTimeout(id); };
  }, [key, c]);
  return state;
}

/** The delivery line where the shopper has not named an area yet (product page): the one-day promise is for Banha, the rest is a range. */
export function storeDeliveryLine(store, ar, { withOutside = false } = {}) {
  const d = Math.max(1, Number(store?.deliveryDays) || 1);
  if (store?.nearBanha === false) return daysText(d, ar, Math.max(d, 3));
  const inside = ar ? `${daysText(d, ar)} داخل بنها` : `${daysText(d, ar)} inside Banha`;
  if (!withOutside) return inside;
  return ar ? `${inside} · وخارج بنها من ${d} لـ ${Math.max(d, 3)} أيام` : `${inside} · ${d}–${Math.max(d, 3)} days elsewhere`;
}
