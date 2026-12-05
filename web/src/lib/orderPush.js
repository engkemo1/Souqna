import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { getRecentOrders } from './recentOrders.js';

/** Phone notifications for order status, without an account: this device subscribes per order (private tracking token). Same service worker as the rest of the site. */
const b64ToBytes = (s) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
export const orderPushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function subscribeAndRegister(tokens) {
  const reg = await navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
  const { key } = await api('/track/push/key');
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
  await api('/track/push/subscribe', { method: 'POST', body: { tokens: tokens.slice(0, 40), subscription: sub.toJSON() } });
}

/** Quietly attach newly placed / opened orders to a device that already allowed notifications. */
export async function syncOrderPush(tokens) {
  try {
    if (!orderPushSupported() || Notification.permission !== 'granted' || !tokens?.length) return;
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!reg || !(await reg.pushManager.getSubscription())) return;
    await subscribeAndRegister(tokens);
  } catch { /* notifications are a bonus; tracking still works */ }
}

export function useOrderPush() {
  const supported = orderPushSupported();
  const [state, setState] = useState({ ready: false, enabled: false, permission: supported ? Notification.permission : 'unsupported' });
  const refresh = useCallback(async () => {
    if (!supported) return setState({ ready: true, enabled: false, permission: 'unsupported' });
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      setState({ ready: true, enabled: !!sub && Notification.permission === 'granted', permission: Notification.permission });
    } catch { setState({ ready: true, enabled: false, permission: Notification.permission }); }
  }, [supported]);
  useEffect(() => { refresh(); }, [refresh]);
  const enable = useCallback(async (tokens) => {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { await refresh(); return false; }
    await subscribeAndRegister(tokens?.length ? tokens : getRecentOrders().map((o) => o.token));
    await refresh(); return true;
  }, [refresh]);
  return { supported, ...state, enable };
}
