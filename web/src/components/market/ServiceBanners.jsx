import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, ShoppingBag, PackageSearch, Shirt, Store, Flame } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';

/**
 * Home: a Jumia-style rotating banner (auto-plays, dots, arrows, swipe) with the 4 services as slides,
 * and a row of 4 shortcut tiles under it. Shop now / can't find it / custom design / open your store.
 */
export default function ServiceBanners() {
  const { lang } = useI18n();
  const ar = lang === 'ar';

  const ALL = [
    { k: 'new', full: true, noBtn: true, noTile: true, to: '/search', title: ar ? 'وصل جديد' : 'New arrivals', img: '/brand/bn-new.webp', tone: '#0b1f42' },
    { k: 'winter-art', full: true, noTile: true, until: '2027-02-28', to: '/search?sale=1', title: ar ? 'عروض الشتا' : 'Winter deals', cta: ar ? 'تسوق العروض' : 'Shop deals', img: '/brand/bn-winter.webp', tone: '#0b1f42' },
    { k: 'delivery', full: true, noTile: true, to: '/track', title: ar ? 'توصيل لحد باب بيتك' : 'Delivery to your door', cta: ar ? 'تتبّع طلبك' : 'Track your order', img: '/brand/bn-delivery.webp', tone: '#0b1f42' },
    { k: 'shop', to: '/#products', anchor: 'products', Icon: ShoppingBag, tone: 'linear-gradient(110deg,#03244D 35%,#1d4482)', kicker: ar ? 'تسوق الآن' : 'Shop now', title: ar ? 'كل محلات الملابس في مكان واحد' : 'All your fashion stores in one place', body: ar ? 'آلاف المنتجات من محلات حقيقية. ادفع عند الاستلام وجرّب قبل ما تدفع.' : 'Thousands of products from real stores. Pay on delivery.', cta: ar ? 'تسوق الآن' : 'Shop now', tile: ar ? 'تسوق الآن' : 'Shop now',
      img: '/brand/banner-shop.webp', bx: 50, bm: 12, bd: 8 },
    { k: 'winter', noTile: true, until: '2027-02-28', to: '/search?sale=1', Icon: Flame, tone: 'linear-gradient(110deg,#03244D 35%,#1d4482)', title: ar ? 'عروض الشتاء' : 'Winter deals', cta: ar ? 'تسوق العروض' : 'Shop deals', img: '/brand/seasonal/banner-winter.webp', bx: 48.7, bm: 13, bd: 8 },
    { k: 'ramadan', noTile: true, from: '2027-01-25', until: '2027-03-09', to: '/search', Icon: Flame, tone: 'linear-gradient(110deg,#03244D 35%,#1d4482)', title: ar ? 'لبس رمضان والعيد' : 'Ramadan & Eid outfits', cta: ar ? 'تسوق الآن' : 'Shop now', img: '/brand/seasonal/banner-ramadan.webp', bx: 50.1, bm: 18, bd: 13 },
    { k: 'eid', noTile: true, from: '2027-03-05', until: '2027-03-20', to: '/search', Icon: Flame, tone: 'linear-gradient(110deg,#03244D 35%,#1d4482)', title: ar ? 'فرحة العيد بلبس جديد' : 'Eid joy in new clothes', cta: ar ? 'تسوق الآن' : 'Shop now', img: '/brand/seasonal/banner-eid.webp', bx: 49.9, bm: 17, bd: 12 },
    { k: 'request', to: '/request?from=home-sourcing', Icon: PackageSearch, tone: 'linear-gradient(110deg,#7a2e0c 35%,#c2410c)', kicker: ar ? 'مش لاقيها؟' : 'Can’t find it?', title: ar ? 'مش لاقيها؟ نوفرهالك' : 'Can’t find it? We’ll source it', body: ar ? 'ابعت صورة أو وصف للي بتدور عليه، وإحنا بندوّر لك في المحلات ونرجعلك.' : 'Send a photo or description and we’ll find it for you.', cta: ar ? 'اطلب منتجك' : 'Request it', tile: ar ? 'مش لاقيها؟' : 'Can’t find it?',
      img: '/brand/banner-request.webp', bx: 61.6, bm: 20, bd: 36 },
    { k: 'design', to: '/custom-design', Icon: Shirt, tone: 'linear-gradient(110deg,#0b1f42 35%,#2a4f8c)', kicker: ar ? 'تصميم خاص' : 'Custom made', title: ar ? 'صمّم لبسك بنفسك' : 'Design your own clothes', body: ar ? 'يونيفورم شركتك، تيشيرتات فريقك، فستان بتصميمك. قولنا فكرتك ونجهّزها.' : 'Uniforms, team tees, dresses. Tell us the idea.', cta: ar ? 'ابعت تصميمك' : 'Send your design', tile: ar ? 'تصميم ملابس' : 'Custom design',
      img: '/brand/banner-design.webp', bx: 46.9, bm: 31, bd: 27 },
    { k: 'store', to: '/join', Icon: Store, tone: 'linear-gradient(110deg,#064e3b 35%,#0f766e)', kicker: ar ? 'لصاحب المحل' : 'For store owners', title: ar ? 'عندك محل؟ افتحه أونلاين' : 'Have a store? Sell online', body: ar ? 'اعرض منتجاتك لآلاف العملاء واستقبل الطلبات من مكان واحد.' : 'Show your products to thousands of shoppers.', cta: ar ? 'افتح محلك' : 'Open your store', tile: ar ? 'افتح محلك' : 'Open a store',
      img: '/brand/banner-store.webp', bx: 50.5, bm: 15, bd: 10 },
  ];
  // Seasonal slides switch themselves on/off by date (from / until, inclusive).
  const now = Date.now();
  const slides = ALL.filter((x) => (!x.from || now >= Date.parse(x.from)) && (!x.until || now <= Date.parse(x.until) + 864e5));

  // "Shop now" drops down to the product shelves on the home page (instead of leaving to the search page)
  const toAnchor = (e, s) => {
    if (!s.anchor || typeof window === 'undefined' || window.location.pathname !== '/') return;
    const el = document.getElementById(s.anchor);
    if (!el) return;
    e.preventDefault();
    window.history.replaceState(null, '', `/#${s.anchor}`);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = slides.length;
  // Pictures load when their turn comes: the first one at once, its neighbours a moment later. Before, all of them (≈500 KB) were fetched together with the page and slowed the first screen.
  const [ready, setReady] = useState(() => new Set([0]));
  useEffect(() => {
    const add = (...k) => setReady((r) => (k.every((x) => r.has(x)) ? r : new Set([...r, ...k])));
    add(i);
    const id = setTimeout(() => add((i + 1) % n, (i - 1 + n) % n), 2500);
    return () => clearTimeout(id);
  }, [i, n]);
  const go = useCallback((d) => setI((x) => (x + d + n) % n), [n]);
  const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (paused || calm) return undefined;
    const id = setInterval(() => setI((x) => (x + 1) % n), 5000);
    return () => clearInterval(id);
  }, [paused, calm, n, i]);
  const sx = useRef(null);
  const onDown = (e) => { sx.current = e.clientX; };
  const onUp = (e) => {
    if (sx.current == null) return;
    const dx = e.clientX - sx.current; sx.current = null;
    if (Math.abs(dx) > 50) go(dx > 0 ? 1 : -1); // RTL page: drag right = next
  };

  return (
    <section aria-label={ar ? 'خدمات تويست' : 'Twist services'}>
      <div className="relative overflow-hidden rounded-3xl shadow-[0_14px_30px_-18px_rgba(11,31,66,.75)] ring-1 ring-black/5" role="group" aria-roledescription="carousel"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
        onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { sx.current = null; }}>
        <div className="relative aspect-[2/1]">
          {slides.map((s, idx) => (
            <div key={s.k} aria-hidden={idx !== i} style={{ background: s.tone }}
              className={`absolute inset-0 text-white transition-all duration-700 ease-out ${idx === i ? 'z-10 translate-x-0 opacity-100' : 'pointer-events-none z-0 opacity-0 ' + (idx < i ? '-translate-x-6' : 'translate-x-6')}`}>
              {!ready.has(idx) ? null : s.img && s.full ? (
                <>
                  <img src={s.img} alt="" aria-hidden="true" decoding="async" loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-80 blur-2xl" />
                  <img src={s.img} alt={s.title} width="1200" height="600" decoding="async" fetchpriority={idx === 0 ? 'high' : undefined} className="absolute inset-0 h-full w-full object-cover" />
                  <Link to={s.to} tabIndex={idx === i ? 0 : -1} aria-label={s.title} className="absolute inset-0 z-10">
                    {!s.noBtn && <span className="absolute bottom-[9%] start-[5.5%] inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#F8620A] px-5 py-2 text-[13px] font-bold text-white shadow-[0_10px_22px_-10px_rgba(248,98,10,.95)] sm:px-9 sm:py-3.5 sm:text-lg">{s.cta}<ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5 ltr:rotate-180" /></span>}
                  </Link>
                </>
              ) : s.img ? (
                <>
                  <img src={s.img} alt={s.title} width="1376" height="768" decoding="async" fetchpriority={idx === 0 ? 'high' : undefined} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: '50% 35%' }} />
                  <Link to={s.to} onClick={(e) => toAnchor(e, s)} tabIndex={idx === i ? 0 : -1} aria-label={s.cta} style={{ left: `${s.bx}%`, transform: 'translateX(-100%)', '--bm': `${s.bm}%`, '--bd': `${s.bd}%` }} className="group absolute bottom-[var(--bm)] z-10 inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#F8620A] px-5 py-2 text-[13px] font-bold text-white shadow-[0_10px_22px_-10px_rgba(248,98,10,.95)] transition hover:brightness-110 sm:px-9 sm:py-3.5 sm:text-lg md:bottom-[var(--bd)]">{s.cta}<ArrowLeft className="h-4 w-4 transition group-hover:-translate-x-1 sm:h-5 sm:w-5 ltr:rotate-180" /></Link>
                </>
              ) : null}
            </div>
          ))}
        </div>
        <button type="button" aria-label={ar ? 'التالي' : 'Previous'} onClick={() => go(ar ? 1 : -1)} className="absolute left-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#03244D] shadow-md transition hover:bg-white sm:grid"><ChevronLeft className="h-5 w-5" /></button>
        <button type="button" aria-label={ar ? 'السابق' : 'Next'} onClick={() => go(ar ? -1 : 1)} className="absolute right-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#03244D] shadow-md transition hover:bg-white sm:grid"><ChevronRight className="h-5 w-5" /></button>
        <div className="absolute inset-x-0 bottom-0 z-20 flex justify-center gap-0.5">
          {slides.map((s, idx) => <button key={s.k} type="button" aria-label={`${idx + 1} / ${n}`} aria-current={idx === i} onClick={() => setI(idx)} className="grid h-8 min-w-[22px] place-items-center px-1"><span className={`block h-2 rounded-full transition-all ${idx === i ? 'w-6 bg-white' : 'w-2 bg-white/50'}`} /></button>)}
        </div>
      </div>

      <nav aria-label={ar ? 'خدمات تويست' : 'Twist services'} className="mt-3 grid grid-cols-4 gap-2 sm:mt-4 sm:gap-4">
        {slides.map((s, idx) => !s.noTile && (
          <Link key={s.k} to={s.to} onClick={(e) => toAnchor(e, s)} onMouseEnter={() => setI(idx)} className="group flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-white px-1.5 py-3 text-center shadow-[0_6px_18px_-12px_rgba(3,36,77,.3)] transition hover:-translate-y-0.5 hover:border-[#F8620A] sm:flex-row sm:gap-3 sm:px-4 sm:py-4 sm:text-start">
            <span style={{ background: s.tone }} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white sm:h-12 sm:w-12"><s.Icon className="h-5 w-5 sm:h-6 sm:w-6" /></span>
            <span className="text-[11.5px] font-extrabold leading-tight text-[#03244D] sm:text-sm">{s.tile}</span>
          </Link>
        ))}
      </nav>
    </section>
  );
}
