import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { invalidate } from '../../lib/hooks.js';
import { useBuyer } from '../../lib/buyer.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { useStore } from '../../lib/store.jsx';
import { useToast } from '../ui/Toast.jsx';
import { cx } from '../ui/cx.js';

/** «تابع المحل» on the shop's own page (the app has the same button). Needs the free shopper account, because the news has to reach someone. */
export default function FollowStore({ bare = false, className = '' }) {
  const { store } = useStore();
  const { t, tr, lang } = useI18n();
  const me = useBuyer();
  const toast = useToast();
  const nav = useNavigate();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const buyerId = me?.buyer?.id;
  useEffect(() => {
    setOn(false);
    if (!buyerId) return undefined;
    let live = true;
    api('/buyer/follows').then((r) => { if (live) setOn(r.stores.some((s) => s.slug === store.slug)); }).catch(() => {});
    return () => { live = false; };
  }, [buyerId, store.slug]);
  if (!me?.ready) return null;
  const toggle = async () => {
    if (!me.buyer) { toast({ title: t('acc.needLogin'), tone: 'info' }); nav('/account'); return; }
    setBusy(true);
    try {
      if (on) await api(`/buyer/follows/${store.slug}`, { method: 'DELETE' });
      else await api('/buyer/follows', { method: 'POST', body: { slug: store.slug } });
      setOn(!on); invalidate('/buyer/follows');
    } catch { toast({ tone: 'error', title: t('error.body') }); }
    setBusy(false);
  };
  const Icon = on ? Check : Plus;
  if (bare) { // a plain button inside the store front, where the shop's name is already written
    return (
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={on} aria-label={on ? t('acc.followingS', { s: tr(store.name) }) : t('acc.follow', { s: tr(store.name) })} className={cx(className, 'disabled:opacity-60', on && '!border-emerald-300 !bg-emerald-50 !text-emerald-800')}>
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />{on ? (lang === 'ar' ? 'بتتابعه' : 'Following') : (lang === 'ar' ? 'متابعة' : 'Follow')}
      </button>
    );
  }
  return (
    <div className="container mt-3">
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={on} className={cx('inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-[13px] font-semibold transition disabled:opacity-60', on ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-line-strong bg-elevated hover:bg-fg/[0.04]')}>
        <Icon className="h-4 w-4" aria-hidden="true" />{on ? t('acc.followingS', { s: tr(store.name) }) : t('acc.follow', { s: tr(store.name) })}
      </button>
    </div>
  );
}
