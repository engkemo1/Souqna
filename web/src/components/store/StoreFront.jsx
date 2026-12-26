import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, MapPin, Navigation, Phone, Star } from 'lucide-react';
import { useStore, sp } from '../../lib/store.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { srcSet } from '../../lib/image.js';
import { shopColor } from '../../lib/shopColor.js';
import { DAYS_AR, DAYS_EN, fmtTime, mapHref, minutesLabel, statusInfo, telHref, upcomingHolidays, waNumber, weekRows } from '../../lib/storeInfo.js';
import SmartImage from '../ui/SmartImage.jsx';
import { StoreLogo } from './StoreChrome.jsx';
import { WhatsAppIcon } from './StoreInfoBar.jsx';
import FollowStore from './FollowStore.jsx';
import { cx } from '../ui/cx.js';

const TONE = { open: 'bg-emerald-400', closing_soon: 'bg-amber-400', closed: 'bg-red-400' };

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
    <button type="button" onClick={onToggle} aria-expanded={open} aria-controls="store-week" data-testid="store-open-status" data-state={st.state} className="-ms-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-[14px] text-white transition hover:bg-white/10">
      <span className={cx('h-2.5 w-2.5 rounded-full', TONE[st.state])} aria-hidden="true" />
      <span className="font-bold">{head}</span>
      {sub && <span className="text-white/75" dir="auto">{sub}</span>}
      <ChevronDown className={cx('h-4 w-4 text-white/75 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      <span className="sr-only">{ar ? 'مواعيد الأسبوع' : 'Weekly hours'}</span>
    </button>
  );
}

/**
 * The front of a shop, in the shop's own colour: its picture melts into the card, and beside it (under it on phones) is everything a
 * shopper asks first — who is it, is it open, shop, follow, WhatsApp, call, directions. Owners upload pictures of every shape: a photo
 * takes the side of the card, a very wide banner (it usually carries the shop's name) lies across the top.
 */
export default function StoreFront() {
  const { store } = useStore();
  const { tr, lang } = useI18n();
  const ar = lang === 'ar';
  const [week, setWeek] = useState(false);
  const { cover, hours } = store;
  const ratio = cover?.w && cover?.h ? cover.w / cover.h : 0;
  const wide = ratio > 2.2;
  const address = tr(store.address);
  const wa = waNumber(store.whatsapp); const tel = telHref(store.phone); const map = mapHref(store, address);
  const holidays = week ? upcomingHolidays(hours) : [];
  const glass = 'inline-flex items-center justify-center gap-2 bg-white/[0.13] font-semibold text-white transition hover:bg-white/25 active:scale-[.97]';
  const contact = [
    wa && { href: `https://wa.me/${wa}`, Icon: WhatsAppIcon, label: ar ? 'واتساب' : 'WhatsApp', out: true },
    tel && { href: tel, Icon: Phone, label: ar ? 'اتصال' : 'Call' },
    map && { href: map, Icon: Navigation, label: ar ? 'الموقع' : 'Directions', out: true },
  ].filter(Boolean);
  // phones and wide banners fade downwards, a side picture fades towards the text
  const down = 'linear-gradient(to bottom, #000 62%, transparent 100%)';
  const side = `linear-gradient(to ${ar ? 'right' : 'left'}, #000 58%, transparent 100%)`;
  return (
    <section className="lg:container lg:pt-5" aria-label={tr(store.name)}>
      <div className="relative overflow-hidden text-white lg:rounded-[32px]" style={{ background: shopColor(store), '--down': down, '--side': wide ? down : side }}>
        <div className={cx(!wide && 'lg:flex', !wide && cover && 'lg:min-h-[400px]')}>
          {cover && (
            <div className={cx('relative aspect-[var(--phone)] max-h-[42svh] w-full shrink-0 [mask-image:var(--down)] lg:[mask-image:var(--side)]', wide ? 'lg:max-h-[330px]' : 'lg:order-2 lg:aspect-auto lg:max-h-none lg:w-[var(--desk)]')}
              style={{ '--phone': Math.min(Math.max(ratio, 1.3), 3.2), '--desk': `clamp(420px, ${Math.round(ratio * 440)}px, 58%)` }}>
              <picture>
                <source type="image/webp" srcSet={srcSet(cover, 'webp')} sizes={wide ? '100vw' : '(min-width:1024px) 860px, 100vw'} />
                <img src={`${cover.base}/original.jpg`} width={cover.w} height={cover.h} alt={cover.alt || tr(store.name)} fetchpriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              </picture>
            </div>
          )}
          <div className={cx('relative flex min-w-0 flex-1 flex-col justify-center px-4 pb-6 lg:px-12', cover ? '-mt-8 lg:mt-0' : 'pt-8', wide ? 'lg:-mt-14 lg:flex-row lg:items-end lg:justify-between lg:gap-10 lg:pb-9' : 'lg:py-10')}>
            <div className="min-w-0">
            <div className="flex items-center gap-3.5 lg:gap-5">
              <span className="shrink-0 rounded-[22px] bg-white p-1 lg:rounded-[28px] lg:p-1.5"><StoreLogo store={store} size={92} className="h-[68px] w-[68px] !rounded-[18px] !ring-0 lg:h-[92px] lg:w-[92px] lg:!rounded-[22px]" /></span>
              <div className="min-w-0">
                <h1 className="line-clamp-2 font-display text-[26px] font-bold leading-tight !text-white lg:text-[44px]">{tr(store.name)}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[13.5px] text-white/80 lg:text-[15px]">
                  {store.rating && store.ratingCount > 0 ? <span className="inline-flex items-center gap-1 font-semibold text-white"><Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />{store.rating}<span className="font-normal text-white/75">({store.ratingCount})</span></span> : null}
                  {store.productCount > 0 && <span>{ar ? `${store.productCount} منتج` : `${store.productCount} items`}</span>}
                </p>
              </div>
            </div>
            {tr(store.tagline) && <p className="mt-3 line-clamp-2 max-w-xl text-[14.5px] leading-7 text-white/85 lg:mt-4 lg:text-[17px]">{tr(store.tagline)}</p>}
            {address && <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[13.5px] text-white/80"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{address}</span></p>}
            </div>
            <div className="shrink-0">
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 lg:justify-start lg:gap-5">
              <OpenStatus hours={hours} ar={ar} open={week} onToggle={() => setWeek((v) => !v)} />
              <div className="flex gap-2">
                {contact.map(({ href, Icon, label, out }) => (
                  <a key={label} href={href} {...(out ? { target: '_blank', rel: 'noreferrer' } : {})} aria-label={label} title={label} className={cx(glass, 'h-11 w-11 rounded-full')}><Icon className="h-5 w-5" aria-hidden="true" /></a>
                ))}
              </div>
            </div>
            <div className="mt-4 flex gap-2.5 lg:mt-6">
              <Link to={sp(store.slug, 'shop')} className="inline-flex h-[52px] flex-1 items-center justify-center rounded-2xl bg-white px-6 text-[15.5px] font-bold text-neutral-900 transition hover:bg-white/90 active:scale-[.98] lg:flex-none lg:px-10">{ar ? 'كل المنتجات' : 'All products'}</Link>
              <FollowStore bare className={cx(glass, 'h-[52px] flex-1 rounded-2xl px-6 text-[15px] lg:flex-none')} />
            </div>
            </div>
          </div>
        </div>
        {week && (
          <div id="store-week" data-testid="store-week" className="border-t border-white/15 px-4 py-4 lg:px-12">
            <ul className="grid gap-x-10 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
              {weekRows(hours, ar).map((d) => (
                <li key={d.day} className={cx('flex items-baseline justify-between gap-3 text-[14px]', d.today ? 'font-bold text-white' : 'text-white/75')}><span>{d.name}{d.today ? ` (${ar ? 'النهاردة' : 'today'})` : ''}</span><span dir="auto">{d.closed ? (ar ? 'إجازة' : 'Closed') : d.text}</span></li>
              ))}
            </ul>
            {holidays.map((h) => <p key={`${h.from}-${h.to}`} className="mt-2 text-[13px] font-semibold text-amber-300">{ar ? 'إجازة' : 'Holiday'}: {h.from === h.to ? h.from : `${h.from} → ${h.to}`}{h.note ? ` (${h.note})` : ''}</p>)}
          </div>
        )}
      </div>
    </section>
  );
}

/** The shop's sections as photo cards, once, right under the front (they used to be there twice: circles here and big tiles below). */
export function StoreSections() {
  const { store, categories } = useStore();
  const { tr, lang } = useI18n();
  const ar = lang === 'ar';
  const list = (categories || []).filter((c) => (c.count ?? 0) > 0);
  if (list.length < 2) return null; // one section is just «all products»
  return (
    <nav className="container mt-6 lg:mt-9" aria-label={ar ? 'أقسام المحل' : 'Shop sections'}>
      <div className="scroll-x -mx-4 scroll-px-4 gap-3 px-4 pb-1 lg:mx-0 lg:gap-4 lg:px-0">
        {list.map((c) => (
          <Link key={c.id} to={sp(store.slug, `shop?category=${c.slug}`)} className="group w-[104px] shrink-0 snap-start lg:w-[156px]">
            <span className="block overflow-hidden rounded-2xl bg-surface lg:rounded-3xl">
              {c.image
                ? <SmartImage media={c.image} ratio="4 / 5" sizes="(min-width:1024px) 156px, 104px" imgClassName="duration-700 group-hover:scale-[1.05]" />
                : <span className="grid aspect-[4/5] place-items-center font-display text-3xl font-bold text-white" style={{ background: shopColor(store) }}>{String(tr(c.name)).trim().slice(0, 1)}</span>}
            </span>
            <span className="mt-2 block truncate text-[13px] font-bold lg:text-[15px]">{tr(c.name)}</span>
            <span className="block text-[12px] text-muted lg:text-[13px]">{ar ? `${c.count} منتج` : `${c.count} items`}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
