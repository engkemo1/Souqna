import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronDown, MapPin, Navigation, Phone, Star } from 'lucide-react';
import { useStore, sp } from '../../lib/store.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { pickSrc, srcSet } from '../../lib/image.js';
import { DAYS_AR, DAYS_EN, fmtTime, mapHref, minutesLabel, statusInfo, telHref, upcomingHolidays, waNumber, weekRows } from '../../lib/storeInfo.js';
import { StoreLogo } from './StoreChrome.jsx';
import { WhatsAppIcon } from './StoreInfoBar.jsx';
import FollowStore from './FollowStore.jsx';
import { cx } from '../ui/cx.js';

const TONE = { open: ['bg-emerald-500', 'text-emerald-700'], closing_soon: ['bg-amber-500', 'text-amber-700'], closed: ['bg-red-500', 'text-red-600'] };

/** «مفتوح الآن · حتى 11 م»: tap it for the whole week. */
function OpenStatus({ hours, ar, open, onToggle }) {
  const st = statusInfo(hours);
  if (!st) return null;
  const names = ar ? DAYS_AR : DAYS_EN;
  const nx = st.state === 'closed' ? st.next : null;
  const head = st.state === 'open' ? (ar ? 'مفتوح الآن' : 'Open now') : st.state === 'closing_soon' ? (ar ? 'يقفل قريبًا' : 'Closing soon') : st.holiday ? (ar ? 'إجازة' : 'On holiday') : (ar ? 'مغلق الآن' : 'Closed now');
  const sub = nx ? `${ar ? 'يفتح ' : 'Opens '}${nx.dayOffset === 0 ? (ar ? 'اليوم' : 'today') : nx.dayOffset === 1 ? (ar ? 'بكرة' : 'tomorrow') : names[nx.weekday]} ${fmtTime(nx.at, ar)}`
    : st.state === 'closing_soon' ? (ar ? `بعد ${minutesLabel(st.minsToClose, true)}` : `in ${minutesLabel(st.minsToClose, false)}`)
      : st.closesAt ? `${ar ? 'حتى' : 'Until'} ${fmtTime(st.closesAt, ar)}` : '';
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} aria-controls="store-week" data-testid="store-open-status" data-state={st.state} className="-ms-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-[14px] transition hover:bg-fg/[0.05]">
      <span className={cx('h-2.5 w-2.5 rounded-full', TONE[st.state][0])} aria-hidden="true" />
      <span className={cx('font-bold', TONE[st.state][1])}>{head}</span>
      {sub && <span className="text-muted" dir="auto">{sub}</span>}
      <ChevronDown className={cx('h-4 w-4 text-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
      <span className="sr-only">{ar ? 'مواعيد الأسبوع' : 'Weekly hours'}</span>
    </button>
  );
}

/**
 * The front of a shop: its picture and, beside it (under it on phones), everything a shopper asks first — who is it, is it open,
 * shop, follow, WhatsApp, call, directions — in one card. Shop owners upload pictures of every shape (a shop sign, a phone photo,
 * a wide banner), so the card has one height and the picture takes the width its own shape needs: nothing is stretched, and the
 * products always start on the first screen.
 */
export default function StoreFront() {
  const { store } = useStore();
  const { tr, lang } = useI18n();
  const ar = lang === 'ar';
  const [week, setWeek] = useState(false);
  const { cover, hours } = store;
  const ratio = cover?.w && cover?.h ? cover.w / cover.h : 0;
  const banner = ratio > 2.2; // a very wide banner usually has the shop's name on it: show all of it
  const address = tr(store.address);
  const wa = waNumber(store.whatsapp); const tel = telHref(store.phone); const map = mapHref(store, address);
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const round = 'inline-flex h-12 min-w-12 items-center justify-center gap-2 rounded-xl border border-line-strong bg-elevated px-3 text-[14px] font-semibold text-fg transition hover:bg-fg/[0.05] active:scale-[.98] xl:px-4';
  const holidays = week ? upcomingHolidays(hours) : [];
  return (
    <section className="lg:container lg:pt-6" aria-label={tr(store.name)}>
      <div className="overflow-hidden bg-elevated lg:rounded-3xl lg:border lg:border-line">
        <div className="lg:flex lg:h-[340px]">
          {cover && (
            <div className="relative aspect-[var(--phone)] max-h-[44svh] w-full shrink-0 overflow-hidden lg:order-2 lg:aspect-auto lg:h-full lg:max-h-none lg:w-[var(--desk)]"
              style={{ backgroundColor: cover.color || '#03244D', '--phone': Math.min(Math.max(ratio, 1.35), 3), '--desk': `clamp(300px, ${Math.round(ratio * 340)}px, 56%)` }}>
              {banner && <img src={pickSrc(cover, 400)} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl" />}
              <picture>
                <source type="image/webp" srcSet={srcSet(cover, 'webp')} sizes="(min-width:1024px) 800px, 100vw" />
                <img src={`${cover.base}/original.jpg`} width={cover.w} height={cover.h} alt={cover.alt || tr(store.name)} fetchpriority="high" decoding="async" className={cx('absolute inset-0 h-full w-full', banner ? 'object-contain' : 'object-cover')} />
              </picture>
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col justify-center px-4 pb-5 pt-4 lg:px-10 lg:py-6">
            <div className="flex items-center gap-3.5 lg:gap-5">
              <StoreLogo store={store} size={84} className="h-16 w-16 lg:h-[84px] lg:w-[84px]" />
              <div className="min-w-0">
                <h1 className="line-clamp-2 font-display text-[24px] font-bold leading-tight lg:text-[34px]">{tr(store.name)}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[13.5px] text-muted lg:text-[15px]">
                  {store.rating && store.ratingCount > 0 ? <span className="inline-flex items-center gap-1 font-semibold text-fg"><Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />{store.rating}<span className="font-normal text-muted">({store.ratingCount})</span></span> : null}
                  {store.productCount > 0 && <span>{ar ? `${store.productCount} منتج` : `${store.productCount} items`}</span>}
                </p>
              </div>
            </div>
            {tr(store.tagline) && <p className="mt-3 line-clamp-2 max-w-xl text-[14.5px] leading-7 text-muted lg:text-[16px]">{tr(store.tagline)}</p>}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4">
              <OpenStatus hours={hours} ar={ar} open={week} onToggle={() => setWeek((v) => !v)} />
              {address && <span className="inline-flex min-w-0 max-w-full items-center gap-1 text-[13.5px] text-muted"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{address}</span></span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to={sp(store.slug, 'shop')} className="inline-flex h-12 min-w-[150px] flex-1 items-center justify-center gap-2 rounded-xl bg-btn px-6 text-[15px] font-bold text-on-btn transition hover:brightness-110 active:scale-[.98] lg:flex-none">{ar ? 'كل المنتجات' : 'All products'}<Arrow className="h-4 w-4" aria-hidden="true" /></Link>
              <FollowStore bare className={cx(round, 'flex-1 lg:flex-none')} />
              <div className="flex w-full gap-2 sm:w-auto">
                {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={cx(round, 'flex-1 sm:flex-none')}><WhatsAppIcon className="h-5 w-5 text-[#128C4A]" />{ar ? 'واتساب' : 'WhatsApp'}</a>}
                {tel && <a href={tel} className={cx(round, 'flex-1 sm:flex-none')}><Phone className="h-[18px] w-[18px]" aria-hidden="true" />{ar ? 'اتصال' : 'Call'}</a>}
                {map && <a href={map} target="_blank" rel="noreferrer" className={cx(round, 'flex-1 sm:flex-none')}><Navigation className="h-[18px] w-[18px]" aria-hidden="true" />{ar ? 'الموقع' : 'Directions'}</a>}
              </div>
            </div>
          </div>
        </div>
        {week && (
          <div id="store-week" data-testid="store-week" className="border-t border-line px-4 py-4 lg:px-10">
            <ul className="grid gap-x-10 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
              {weekRows(hours, ar).map((d) => (
                <li key={d.day} className={cx('flex items-baseline justify-between gap-3 text-[14px]', d.today ? 'font-bold text-fg' : 'text-muted')}><span>{d.name}{d.today ? ` (${ar ? 'النهاردة' : 'today'})` : ''}</span><span dir="auto">{d.closed ? (ar ? 'إجازة' : 'Closed') : d.text}</span></li>
              ))}
            </ul>
            {holidays.map((h) => <p key={`${h.from}-${h.to}`} className="mt-2 text-[13px] font-semibold text-amber-700">{ar ? 'إجازة' : 'Holiday'}: {h.from === h.to ? h.from : `${h.from} → ${h.to}`}{h.note ? ` (${h.note})` : ''}</p>)}
          </div>
        )}
      </div>
    </section>
  );
}
