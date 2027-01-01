import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, PackageSearch, Shirt, Flame } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import SliderDots from '../ui/SliderDots.jsx';

/**
 * Home: a Jumia-style rotating banner (auto-plays, dots, arrows, swipe) with the 4 services as slides,
 * The two service cards beside it are ServiceDuo.
 */
export default function ServiceBanners() {
  const { lang } = useI18n();
  const ar = lang === 'ar';

  const ALL = [
    // the season opens the banner; clothes for the feast are bought in the second half of Ramadan
    { k: 'ramadan', noTile: true, from: '2027-01-08', until: '2027-02-19', to: '/ramadan', Icon: Flame, tone: 'linear-gradient(110deg,#03244D 35%,#1d4482)', title: ar ? 'لبس رمضان والعيد' : 'Ramadan & Eid outfits', cta: ar ? 'تسوق الآن' : 'Shop now', img: '/brand/seasonal/banner-ramadan.webp', bx: 50.1, bm: 18, bd: 13 },
    { k: 'eid', noTile: true, from: '2027-02-20', until: '2027-03-12', to: '/eid', Icon: Flame, tone: 'linear-gradient(110deg,#03244D 35%,#1d4482)', title: ar ? 'فرحة العيد بلبس جديد' : 'Eid joy in new clothes', cta: ar ? 'تسوق الآن' : 'Shop now', img: '/brand/seasonal/banner-eid.webp', bx: 49.9, bm: 17, bd: 12 },
    { k: 'new', full: true, noBtn: true, noTile: true, to: '/search', title: ar ? 'وصل جديد' : 'New arrivals', img: '/brand/bn-new.webp', tone: '#0b1f42' },
    { k: 'winter-art', full: true, noTile: true, until: '2027-02-28', to: '/search?sale=1', title: ar ? 'عروض الشتا' : 'Winter deals', cta: ar ? 'تسوق العروض' : 'Shop deals', img: '/brand/bn-winter.webp', tone: '#0b1f42' },
    { k: 'delivery', full: true, noTile: true, to: '/track', title: ar ? 'توصيل لحد باب بيتك' : 'Delivery to your door', cta: ar ? 'تتبّع طلبك' : 'Track your order', img: '/brand/bn-delivery.webp', tone: '#0b1f42' },
    { k: 'shop', full: true, noBtn: true, noTile: true, to: '/search', title: ar ? 'كل المحلات اللي حواليك' : 'All the stores near you', img: '/brand/bn-shop.webp', tone: '#FFC21A' },
    // one gift slide at a time: the occasion's own while it lasts, the general one the rest of the year
    { k: 'love', gift: true, full: true, noBtn: true, noTile: true, from: '2027-02-01', until: '2027-02-14', to: '/search', title: ar ? 'هدية عيد الحب' : 'Valentine gifts', img: '/brand/bn-love.webp', tone: '#B80F33' },
    { k: 'mom', gift: true, full: true, noBtn: true, noTile: true, from: '2027-03-10', until: '2027-03-21', to: '/search', title: ar ? 'هدايا عيد الأم' : 'Mother’s Day gifts', img: '/brand/bn-mom.webp', tone: '#F6E9DC' },
    { k: 'gift', gift: true, full: true, noBtn: true, noTile: true, to: '/search', title: ar ? 'ابعتها هدية' : 'Send it as a gift', img: '/brand/bn-gift.webp', tone: '#FFD3DC' },
    { k: 'near', full: true, noBtn: true, noTile: true, to: '/near', title: ar ? 'أقرب محل ليك فين؟' : 'Stores near you', img: '/brand/bn-near.webp', tone: '#E6ECEF' },
    { k: 'request', to: '/request?from=home-sourcing', Icon: PackageSearch, tone: 'linear-gradient(110deg,#7a2e0c 35%,#c2410c)', kicker: ar ? 'مش لاقيها؟' : 'Can’t find it?', title: ar ? 'مش لاقيها؟ نوفرهالك' : 'Can’t find it? We’ll source it', body: ar ? 'ابعت صورة أو وصف للي بتدور عليه، وإحنا بندوّر لك في المحلات ونرجعلك.' : 'Send a photo or description and we’ll find it for you.', cta: ar ? 'اطلب منتجك' : 'Request it', tile: ar ? 'مش لاقيها؟' : 'Can’t find it?',
      img: '/brand/banner-request.webp', bx: 61.6, bm: 20, bd: 36 },
    { k: 'design', to: '/custom-design', Icon: Shirt, tone: 'linear-gradient(110deg,#0b1f42 35%,#2a4f8c)', kicker: ar ? 'تصميم خاص' : 'Custom made', title: ar ? 'صمّم لبسك بنفسك' : 'Design your own clothes', body: ar ? 'يونيفورم شركتك، تيشيرتات فريقك، فستان بتصميمك. قولنا فكرتك ونجهّزها.' : 'Uniforms, team tees, dresses. Tell us the idea.', cta: ar ? 'ابعت تصميمك' : 'Send your design', tile: ar ? 'تصميم ملابس' : 'Custom design',
      img: '/brand/banner-design.webp', bx: 46.9, bm: 31, bd: 27 },
    ...(ar ? [{ k: 'bride', full: true, noTile: true, to: '/jihaz', title: 'جهاز العروسة', cta: 'اكتبي جهازك', img: '/brand/bn-bride.webp', tone: '#0b1f42' }] : []),
    { k: 'store', full: true, noBtn: true, to: '/join', title: ar ? 'عندك محل؟ افتحه أونلاين' : 'Have a store? Sell online', img: '/brand/bn-store.webp', tone: '#FB6A08' },
  ];
  // Seasonal slides switch themselves on/off by date (from / until, inclusive).
  const now = Date.now();
  const live = ALL.filter((x) => (!x.from || now >= Date.parse(x.from)) && (!x.until || now <= Date.parse(x.until) + 864e5));
  const slides = live.filter((x) => !x.gift || x === live.find((y) => y.gift));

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
  // Where a waiting slide stands: the next ones on the side the «next» arrow points to (left in Arabic), the earlier ones on the other side.
  const side = (idx) => (((idx - i + n) % n <= n / 2) === ar ? '-translate-x-10' : 'translate-x-10');
  const sx = useRef(null);
  const onDown = (e) => { sx.current = e.clientX; };
  const onUp = (e) => {
    if (sx.current == null) return;
    const dx = e.clientX - sx.current; sx.current = null;
    if (Math.abs(dx) > 50) go((dx > 0) === ar ? 1 : -1); // Arabic: drag right = next · English: drag left = next
  };

  return (
    <section aria-label={ar ? 'خدمات تويست' : 'Twist services'} className="relative">
      <div className="relative overflow-hidden rounded-3xl shadow-[0_14px_30px_-18px_rgba(11,31,66,.75)] ring-1 ring-black/5" role="group" aria-roledescription="carousel"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
        onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { sx.current = null; }}>
        <div className="relative aspect-[2/1]">
          {slides.map((s, idx) => (
            <div key={s.k} aria-hidden={idx !== i} style={{ background: s.tone }}
              className={`absolute inset-0 text-white transition-all duration-700 ease-out ${idx === i ? 'z-10 translate-x-0 opacity-100' : 'pointer-events-none z-0 opacity-0 ' + side(idx)}`}>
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
      </div>
      <SliderDots count={n} index={i} onSelect={setI} labels={slides.map((x) => x.title)} label={ar ? 'البانرات' : 'Banners'} />
    </section>
  );
}
