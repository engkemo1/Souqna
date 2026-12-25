import { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { journeyVid } from '../../lib/journey.js';
import { useI18n } from '../../lib/i18n.jsx';
import WaReminder from './WaReminder.jsx';

/** Asks (never forces) the shopper to allow notifications for their basket. Only the browser's own permission decides: no permission, no notification. */
const b64ToBytes = (s) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const KEY = 'souqna.cartpush.no';

async function register() {
  const reg = await navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
  const { key } = await api('/track/push/key');
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
  await api('/site/journey/push', { method: 'POST', body: { vid: journeyVid(), subscription: sub.toJSON() } });
}

export default function CartPushPrompt() {
  const { lang } = useI18n();
  const ar = lang !== 'en';
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(false);
  const [wa, setWa] = useState(false); // no notifications here (iPhone, in-app browser, blocked, or «no»): offer WhatsApp instead
  useEffect(() => {
    if (!supported()) { setWa(true); return; }
    try {
      if (Notification.permission === 'granted') { register().catch(() => {}); return; } // already allowed: quietly keep this device linked
      if (Notification.permission === 'default' && !localStorage.getItem(KEY)) setShow(true); else setWa(true);
    } catch { /* ignore */ }
  }, []);
  if (!show && !done) return wa ? <WaReminder ar={ar} /> : null;
  const enable = async () => {
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') { await register(); setDone(true); setShow(false); } else { setShow(false); setWa(true); try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } }
    } catch { setShow(false); setWa(true); }
  };
  const no = () => { setShow(false); setWa(true); try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } };
  if (done) return <p role="status" className="mb-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{ar ? '✅ تمام، هنبلغك بحالة طلبك وأي تحديث يخص سلتك.' : '✅ Done, we will keep you posted on your order and basket.'}</p>;
  return (
    <div className="mb-5 flex items-center gap-3 rounded-2xl border border-brand/20 bg-secondary/50 p-3.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white"><Bell className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{ar ? 'عايز نبلغك بحالة طلبك أول بأول؟' : 'Want live updates on your order?'}</p>
        <p className="text-xs text-muted">{ar ? 'إشعارات قليلة على موبايلك عن طلبك وسلتك. تقدر توقفها في أي وقت.' : 'A few phone notifications about your order and basket. Turn them off any time.'}</p>
      </div>
      <button type="button" onClick={enable} className="h-10 shrink-0 rounded-full bg-brand px-4 text-sm font-bold text-white">{ar ? 'فعّل' : 'Enable'}</button>
      <button type="button" onClick={no} aria-label={ar ? 'لا شكرًا' : 'No thanks'} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/[0.06]"><X className="h-4 w-4" /></button>
    </div>
  );
}
