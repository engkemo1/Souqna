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

/** A delivery day as people say it: «بكرة», «بعد بكرة», else «الخميس ١٨ ديسمبر» (Latin digits, local time). */
function dayWord(n, ar) {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n);
  if (ar && n === 1) return 'بكرة';
  if (ar && n === 2) return 'بعد بكرة';
  return new Intl.DateTimeFormat(ar ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
}
/** «يوصلك بكرة» / «يوصلك من الخميس 18 ديسمبر لـ السبت 20 ديسمبر»: concrete dates instead of «من 1 لـ 3 أيام». */
export function arrivalText(min, max, ar) {
  const a = Math.max(1, Number(min) || 1); const b = Math.max(a, Number(max) || a);
  if (a === b) return ar ? `يوصلك ${dayWord(a, true)}` : `Arrives ${dayWord(a, false)}`;
  return ar ? `يوصلك من ${dayWord(a, true)} لـ ${dayWord(b, true)}` : `Arrives ${dayWord(a, false)} – ${dayWord(b, false)}`;
}
/** Product page (no address yet): Banha first, then the rest of Egypt. A shop far from Banha has one range. */
export function storeArrivalLines(store, ar) {
  const d = Math.max(1, Number(store?.deliveryDays) || 1);
  const out = Math.max(d, 3);
  if (store?.nearBanha === false) return [{ key: 'all', text: arrivalText(d, out, ar) }];
  return [
    { key: 'banha', place: ar ? 'داخل بنها' : 'In Banha', text: arrivalText(d, d, ar) },
    { key: 'out', place: ar ? 'خارج بنها' : 'Elsewhere', text: arrivalText(d, out, ar) },
  ];
}

/** The delivery line where the shopper has not named an area yet (product page): the one-day promise is for Banha, the rest is a range. */
export function storeDeliveryLine(store, ar, { withOutside = false } = {}) {
  const d = Math.max(1, Number(store?.deliveryDays) || 1);
  if (store?.nearBanha === false) return daysText(d, ar, Math.max(d, 3));
  const inside = ar ? `${daysText(d, ar)} داخل بنها` : `${daysText(d, ar)} inside Banha`;
  if (!withOutside) return inside;
  return ar ? `${inside} · وخارج بنها من ${d} لـ ${Math.max(d, 3)} أيام` : `${inside} · ${d}–${Math.max(d, 3)} days elsewhere`;
}
