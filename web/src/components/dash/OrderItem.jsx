import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MapPin, Store as StoreIcon, Clock3, Lock, Check, Replace } from 'lucide-react';
import SmartImage from '../ui/SmartImage.jsx';
import { StatusBadge } from '../ui/Badge.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney, relativeTime, formatDate, formatTime } from '../../lib/format.js';
import { nextLabel } from '../../lib/ownerDesk.js';
import { cx } from '../ui/cx.js';

function Thumbs({ images = [], count }) {
  return (
    <div className="flex items-center -space-x-2.5 rtl:space-x-reverse">
      {images.slice(0, 3).map((m, i) => (
        <SmartImage key={i} media={m} ratio="1 / 1" sizes="40px" className="h-9 w-9 rounded-lg ring-2 ring-elevated" />
      ))}
      {count > images.length && <span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-xs font-semibold ring-2 ring-elevated">+{count - images.length}</span>}
    </div>
  );
}


/** In-store reservations ("reserve & try in store") use their own wording. */
const PICKUP = { ar: { pending: 'حجز جديد', confirmed: 'جاهزة في المحل', delivered: 'اشتراها', cancelled: 'اتلغى' }, en: { pending: 'New reservation', confirmed: 'Ready in store', delivered: 'Bought', cancelled: 'Cancelled' } };
const statusLabel = (o, t, lang) => (key, vars) => (o.deliveryBy === 'pickup' && key.startsWith('status.') ? (PICKUP[lang === 'ar' ? 'ar' : 'en'][key.slice(7)] || t(key, vars))
  : o.deliveryBy === 'platform' && o.status === 'processing' && key === 'status.processing' ? t('orders.markReady') : t(key, vars));
const PickupTag = ({ lang }) => <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand"><StoreIcon className="h-3 w-3" />{lang === 'ar' ? 'قياس في المحل' : 'Try in store'}</span>;

/** What the owner should notice about an order before opening it. */
function Flags({ o, lang }) {
  const ar = lang === 'ar';
  if (!o.late && !o.waitingSwap && !o.note) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
      {o.late && <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-red-700"><Clock3 className="h-3 w-3" />{ar ? 'متأخر' : 'Late'}</span>}
      {o.waitingSwap && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-800"><Replace className="h-3 w-3" />{ar ? 'مستني بديل' : 'Awaiting swap'}</span>}
      {o.note && <span className="inline-flex max-w-[220px] items-center gap-1 rounded-full bg-fg/[0.05] px-2 py-0.5 font-medium text-muted"><Lock className="h-3 w-3 shrink-0" /><span className="truncate">{o.note}</span></span>}
    </span>
  );
}
const Tick = ({ on }) => <span aria-hidden="true" className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition', on ? 'border-brand bg-brand text-white' : 'border-line bg-elevated')}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>;
const NextButton = ({ o, t, lang, onNext, busy, full }) => <button type="button" disabled={busy} onClick={onNext} className={cx('relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-btn font-semibold text-on-btn transition active:scale-[.98] disabled:opacity-50', full ? 'h-11 w-full text-sm' : 'h-9 px-3 text-[13px]')}><Check className="h-4 w-4" />{nextLabel(o, t, lang)}</button>;

/** Mobile-first order card. `onNext` adds the order's next step as a button; `selecting` turns the card into a tick box. */
export function OrderCard({ o, selecting, selected, onPick, onNext, busy }) {
  const { t, lang, isRtl } = useI18n();
  const statusT = statusLabel(o, t, lang);
  const Chevron = isRtl ? ChevronLeft : ChevronRight;
  return (
    <div className={cx('rounded-2xl border bg-elevated transition', selected ? 'border-brand ring-2 ring-brand/30' : 'border-line hover:border-line-strong')}>
    <Link to={`/dashboard/orders/${o.id}`} onClick={selecting ? (e) => { e.preventDefault(); onPick(); } : undefined} className="block p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">{selecting && <Tick on={selected} />}<span className="font-mono text-sm font-semibold" dir="ltr">#{o.number}</span></span>
        <span className="flex items-center gap-1.5">{o.deliveryBy === 'pickup' && <PickupTag lang={lang} />}{o.deliveryBy === 'platform' && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-brand">{t('orders.byPlatformShort')}</span>}<StatusBadge status={o.status} t={statusT} /></span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{o.customer}</p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-muted">{o.deliveryBy === 'pickup' ? <StoreIcon className="h-3.5 w-3.5 shrink-0" /> : <MapPin className="h-3.5 w-3.5 shrink-0" />}{o.deliveryBy === 'pickup' ? (lang === 'ar' ? 'هيستلم من المحل' : 'Pickup') : o.city} · {relativeTime(o.createdAt, lang)}</p>
        </div>
        <Thumbs images={o.images} count={o.itemsCount} />
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
        <span className="text-[13px] text-muted">{t('orders.items.count', { n: o.itemsCount })}</span>
        <span className="inline-flex items-center gap-1 font-semibold tabular">{formatMoney(o.total, lang)}<Chevron className="h-4 w-4 text-muted" /></span>
      </div>
      {(o.late || o.waitingSwap || o.note) && <div className="mt-3"><Flags o={o} lang={lang} /></div>}
    </Link>
    {onNext && <div className="px-4 pb-4"><NextButton o={o} t={t} lang={lang} onNext={onNext} busy={busy} full /></div>}
    </div>
  );
}

/** Desktop table row. */
export function OrderRow({ o, selecting, selected, onPick, onNext, busy, actions }) {
  const { t, lang } = useI18n();
  const statusT = statusLabel(o, t, lang);
  return (
    <tr className={cx('group cursor-pointer transition hover:bg-fg/[0.025]', selected && 'bg-brand/5')}>
      <td className="py-3.5 ps-5"><span className="flex items-center gap-2.5">{selecting && <Tick on={selected} />}<Link to={`/dashboard/orders/${o.id}`} onClick={selecting ? (e) => { e.preventDefault(); onPick(); } : undefined} className="font-mono text-sm font-semibold after:absolute after:inset-0" dir="ltr">#{o.number}</Link></span></td>
      <td className="py-3.5"><p className="flex flex-wrap items-center gap-2 font-medium">{o.customer}<Flags o={o} lang={lang} /></p><p className="text-[13px] text-muted">{o.deliveryBy === 'pickup' ? <PickupTag lang={lang} /> : o.city}</p></td>
      <td className="py-3.5 text-sm text-muted"><p>{formatDate(o.createdAt, lang, { day: 'numeric', month: 'short' })}</p><p className="text-xs">{formatTime(o.createdAt, lang)}</p></td>
      <td className="py-3.5"><Thumbs images={o.images} count={o.itemsCount} /></td>
      <td className="py-3.5 font-semibold tabular">{formatMoney(o.total, lang)}</td>
      <td className="py-3.5 pe-5"><StatusBadge status={o.status} t={statusT} /></td>
      {actions && <td className="py-3.5 pe-5 text-end">{onNext && <NextButton o={o} t={t} lang={lang} onNext={onNext} busy={busy} />}</td>}
    </tr>
  );
}

export function OrdersTable({ orders, rowProps }) {
  const { t } = useI18n();
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-elevated">
      <table className="w-full min-w-[640px] text-start">
        <thead>
          <tr className="border-b border-line text-start text-xs font-semibold uppercase tracking-wide text-muted">
            <th className="py-3 ps-5 text-start font-semibold">{t('orders.order')}</th>
            <th className="py-3 text-start font-semibold">{t('orders.customer')}</th>
            <th className="py-3 text-start font-semibold">{t('orders.date')}</th>
            <th className="py-3 text-start font-semibold">{t('orders.items')}</th>
            <th className="py-3 text-start font-semibold">{t('orders.total')}</th>
            <th className="py-3 pe-5 text-start font-semibold">{t('orders.status')}</th>
            {rowProps && <th className="py-3 pe-5"><span className="sr-only">{t('orders.status')}</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&>tr]:relative">
          {orders.map((o) => <OrderRow key={o.id} o={o} actions={!!rowProps} {...rowProps?.(o)} />)}
        </tbody>
      </table>
    </div>
  );
}
