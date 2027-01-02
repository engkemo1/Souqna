import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, Store, MapPin, Sparkles, Camera, MessageSquare, Truck, BarChart3, Smartphone, Palette, Banknote, Image as ImageIcon, ArrowRight, ShoppingBag, Heart, User, Package } from 'lucide-react';
import { useApi, useMediaQuery } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { sp } from '../../lib/store.jsx';
import Brand from '../../components/market/Brand.jsx';
import SocialLinks from '../../components/market/SocialLinks.jsx';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import FeaturedSlot from '../../components/featured/FeaturedSlot.jsx';
import StoriesBar from '../../components/market/StoriesBar.jsx';
import MobileHomeSearch from '../../components/market/MobileHomeSearch.jsx';
import StylistChat from '../../components/market/StylistChat.jsx';
import ModaAvatar from '../../components/market/ModaAvatar.jsx';
import WearThis from '../../components/market/WearThis.jsx';
import ServiceBanners from '../../components/market/ServiceBanners.jsx';
import ServiceDuo from '../../components/market/ServiceDuo.jsx';
import TrustStrip from '../../components/market/TrustStrip.jsx';
import WheelCard from '../../components/market/WheelCard.jsx';
import HourDealBar from '../../components/market/HourDealBar.jsx';
import InviteStrip from '../../components/market/InviteStrip.jsx';
import LookOfDay from '../../components/market/LookOfDay.jsx';
// the illustrated street is heavy SVG: load it in its own chunk so the first paint of the page is not delayed
const StreetScene = lazy(() => import('../../components/market/StreetScene.jsx'));
const streetFallback = <div aria-hidden="true" className="h-[250px] w-full overflow-hidden sm:h-[440px] lg:h-[clamp(540px,26.5vw,680px)]"><img src="/street-lite.webp" width="1600" height="540" alt="" decoding="async" className="h-full w-full object-cover opacity-60" /></div>;
import { useDepartments } from '../../lib/departments.js';
import { useCampaigns } from '../../lib/campaigns.js';
import ProductRail from '../../components/market/ProductRail.jsx';
import MoreDepartments from '../../components/market/MoreDepartments.jsx';
import RecentlyViewed from '../../components/market/RecentlyViewed.jsx';
import WornStrip from '../../components/market/WornStrip.jsx';
import BuyAgain from '../../components/market/BuyAgain.jsx';
import SimilarViewed from '../../components/market/SimilarViewed.jsx';
import StoreStrip from '../../components/market/StoreStrip.jsx';
import StoreCard from '../../components/market/StoreCard.jsx';
import CampaignHero from '../../components/campaign/CampaignHero.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import Button from '../../components/ui/Button.jsx';
import { cx } from '../../components/ui/cx.js';

const HERO_PROMPTS = [
  { ar: 'إطلالة فرح', en: 'Wedding outfit', askAr: 'إطلالة كاملة لحضور فرح', askEn: 'Complete outfit for a wedding' },
  { ar: 'طقم جامعة', en: 'University look', askAr: 'طقم مريح للجامعة', askEn: 'Comfortable university outfit' },
  { ar: 'طقم شغل', en: 'Work outfit', askAr: 'إطلالة مناسبة للشغل', askEn: 'An outfit for work' },
  { ar: 'ستايل رياضي', en: 'Sporty style', askAr: 'لبس رياضي كامل', askEn: 'Complete sporty look' },
];

function HeroStats({ stats = {}, lang }) {
  const { t } = useI18n();
  const items = [
    [Package, stats.products ? `+${new Intl.NumberFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US').format(stats.products)}` : '—', t('market.stat.products')],
    [Banknote, lang === 'ar' ? 'عند الاستلام' : 'On delivery', lang === 'ar' ? 'ادفع لما الطلب يوصلك' : 'Pay when it arrives'],
    [Truck, lang === 'ar' ? 'نفس اليوم' : 'Same day', lang === 'ar' ? 'توصيل داخل بنها' : 'Delivery in Banha'],
  ];
  return (
    <div className="grid grid-cols-3 divide-x divide-x-reverse divide-gray-100 rounded-2xl border border-line bg-white/95 py-3 shadow-[0_12px_35px_rgba(3,36,77,.06)] sm:py-5">
      {items.map(([Icon, value, label]) => <div key={label} className="flex items-center justify-center gap-2.5 px-2 py-3 text-center sm:gap-3.5 sm:px-4 sm:py-1">
        <div className="hidden h-11 w-11 shrink-0 place-items-center rounded-full bg-[#f6f7f9] text-[#03244D] sm:grid"><Icon className="h-5 w-5" strokeWidth={1.75} /></div>
        <div><p className="font-display text-base font-black text-[#03244D] sm:text-2xl" dir="ltr">{value}</p><p className="text-[10px] font-medium text-muted sm:text-xs">{label}</p></div>
      </div>)}
    </div>
  );
}

/** Renders its children only when they are about to scroll into view (700px early), so the home page does not build 13 shelves of product cards (~10,000 elements) up front. */
function LazyMount({ children, minHeight = 340 }) {
  const ref = useRef(null);
  const [on, setOn] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (on || !ref.current) return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { rootMargin: '700px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [on]);
  return <div ref={ref} style={on ? undefined : { minHeight }}>{on ? children : null}</div>;
}

const RAILS = 5; // department shelves shown in full (men, women, abayas, kids, bags); the app uses the same number

export default function MarketHome() {
  const { t, tr, lang } = useI18n();
  const location = useLocation();
  const nav = useNavigate();
  const [weak, setWeak] = useState(() => document.documentElement.dataset.perf === 'low'); // weak device → a single still picture instead of the street scene (≈2,300 DOM nodes + SVG animation)
  useEffect(() => { const f = () => setWeak(document.documentElement.dataset.perf === 'low'); window.addEventListener('perf-change', f); return () => window.removeEventListener('perf-change', f); }, []);
  const [heroSearch, setHeroSearch] = useState('');
  const [heroMode, setHeroMode] = useState('photo');
  const { data: base } = useApi('/marketplace?q=&category=all&sort=featured');
  const { data: promptCfg } = useApi('/stylist/prompts'); // الأزرار السريعة بتتظبط من الأدمن؛ الافتراضي HERO_PROMPTS لو الطلب فشل
  const heroPrompts = promptCfg?.hero || HERO_PROMPTS;
  const { label: deptLabel, min: minProducts } = useDepartments();
  const STREET_DEPTS = ['women', 'men', 'kids', 'shoes', 'bags', 'hijab', 'abaya', 'jalabiya', 'denim', 'sports', 'accessories', 'underwear', 'wedding_dress', 'wedding_suit'];
  const deptLabels = { ...Object.fromEntries(STREET_DEPTS.map((d) => [d, deptLabel(d)])), shoes: lang === 'ar' ? 'أحذية' : 'Shoes' }; // الأحذية للكل (حريمي ورجالي وأطفال) مش «أحذية رجالي» بس
  const STREET_MAP = { bags: ['women_bags', 'men_bags'], hijab: ['women_hijab'], abaya: ['women_abaya'], jalabiya: ['men_jalabiya'], denim: ['women_pants', 'men_pants'], sports: ['women_sports', 'men_sports'], accessories: ['accessories'], underwear: ['women_lingerie', 'men_underwear'], wedding_dress: ['women_wedding_dresses'], wedding_suit: ['men_wedding_suits'] };
  const { data: kidsPage } = useApi('/search?department=kids&limit=1'); // صفحة الأطفال بتجمع كمان منتجات بسن أطفال خارج أقسامهم: العدد لازم يطابقها
  const deptCounts = base ? Object.fromEntries(STREET_DEPTS.filter((d) => d !== 'shoes').map((d) => [d, d === 'kids' && typeof kidsPage?.total === 'number' ? kidsPage.total : (STREET_MAP[d] || [d]).reduce((n, sl) => n + (base.departments?.find((x) => x.slug === sl)?.products || 0), 0)])) : {};
  const { discount, shipping } = useCampaigns();
  const streetFade = `linear-gradient(to bottom, transparent 0%, #000 ${discount || shipping ? 2 : 26}%, #000 86%, transparent 100%)`; // a campaign hangs its banner at the top of the street: no fade over it
  const phone = useMediaQuery('(max-width: 767px)');
  const showWearThis = base?.features?.stylist !== false;

  useEffect(() => { document.title = lang === 'ar' ? 'تويست بنها | Twist – تسوق ملابس من محلات بنها أونلاين' : `${t('app.name')} · ${t('app.tagline')}`; }, [t, lang]);
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!['stores', 'products'].includes(id)) return undefined;
    const frame = window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' }));
    return () => window.cancelAnimationFrame(frame);
  }, [location.hash]);

  const handleHeroSearchSubmit = (e) => {
    e.preventDefault();
    const qStr = heroSearch.trim();
    nav(qStr ? `/search?${new URLSearchParams({ q: qStr })}` : '/search');
  };

  const street = (
    <section role="main" id="main" className="relative isolate overflow-hidden pt-2 sm:pt-4">
      <h1 className="sr-only">{t('market.heroTitle').replace('\n', ' ')}</h1>
      <div className="relative mt-2 md:mt-4" style={{ WebkitMaskImage: streetFade, maskImage: streetFade }}>
        {weak
          ? <Link to="/search" aria-label="Twist" className="block"><img src="/street-lite.webp" width="1600" height="540" alt="" decoding="async" className="h-[250px] w-full object-cover sm:h-[440px] lg:h-[clamp(540px,26.5vw,680px)]" /></Link>
          : <Suspense fallback={streetFallback}><StreetScene lang={lang} labels={deptLabels} counts={deptCounts} min={minProducts} /></Suspense>}
      </div>
    </section>
  );
  const deals = <ProductRail title={t('market.deals')} items={base?.deals} to="/search?sale=1" />;
  const stores = (
    <>
      <div id="stores" className="scroll-mt-32"><StoreStrip stores={base?.stores || []} /></div>
      <div className="container">
        <Link to="/join" className="my-3 flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#03244D] px-5 text-base font-bold text-white transition hover:bg-[#0A3A75] active:scale-[.99] sm:text-lg">
          <Store className="h-5 w-5 shrink-0 text-[#FF8A45]" aria-hidden="true" />{lang === 'ar' ? 'عندك محل؟ سجّله مجانًا على تويست' : 'Have a store? Join Twist for free'}
        </Link>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh bg-[#F6F8FB] ">
      <MarketHeader autoHide />
      <MobileHomeSearch />
      {!phone && <><TrustStrip /><HourDealBar /></>}
      <CampaignHero />
      {!phone && <WheelCard />}
      <StoriesBar />
      {!phone && <FeaturedSlot placement="market_top" />}

      {/* Phones: the app's order (street, services, offers, banner). Wide screens: the banner with the two services beside it, then the street and the offers. */}
      {phone
        ? <>{street}<div className="container my-3"><ServiceDuo /></div><TrustStrip /><FeaturedSlot placement="market_top" /><HourDealBar />{deals}<div className="container mt-4"><ServiceBanners /></div></>
        : <><div className="container mt-5 lg:grid lg:grid-cols-[2fr_1fr] lg:gap-5 3xl:grid-cols-[3fr_2fr]"><ServiceBanners /><ServiceDuo beside className="mt-5 lg:mt-0" /></div>{street}{deals}</>}
      {!phone && <FeaturedSlot placement="market_hero" />}
      {phone && <RecentlyViewed />}

      {/* product shelves — order: women → abayas → men → kids → bags, the shops after the third (each turns into its own best-sellers shelf once it has 10 sold products) → best sellers (only if any sold) → new arrivals */}
      <div id="products" className="scroll-mt-32" />
      {(base?.deptRails || []).slice(0, RAILS).map((r, i) => (
        <Fragment key={r.slug}>
          <div className={i % 2 === 0 ? '' : 'border-y border-line bg-secondary/50'}>
            {(() => {
              const rail = <ProductRail title={r.bestSellers ? (lang === 'ar' ? `الأكثر طلباً في ${r.name?.ar}` : `Best sellers in ${r.name?.en || r.name?.ar}`) : (r.name?.[lang] || r.name?.ar)} items={r.items} to={r.href} />;
              return i < 3 ? rail : <LazyMount>{rail}</LazyMount>; // the first three shelves are built at once, the rest as you scroll to them
            })()}
          </div>
          {i === 0 && !phone && <div className="container my-4"><InviteStrip /></div>}
          {i === Math.min(2, base.deptRails.length - 1) && <>{phone && <FeaturedSlot placement="market_hero" />}{stores}</>}
          {/* UX: the photo-upload stylist is a side feature, so it sits after the first two shelves (never before products) and is desktop-only; mobile has the floating stylist button */}
          {i === 1 && showWearThis && <div className="container hidden md:my-8 md:block"><WearThis className="h-full" /></div>}
        </Fragment>
      ))}
      {base && !base.deptRails?.length && stores}
      <MoreDepartments rails={base?.deptRails?.slice(RAILS)} />
      {/* best sellers: hidden until at least 4 products have actually sold (ProductRail renders nothing when empty) */}
      {base?.trending?.length >= 4 && <div className="border-y border-line bg-secondary/50">
        <ProductRail title={t('market.trending')} items={base.trending} to="/search?sort=best" />
      </div>}
      <LookOfDay />
      <ProductRail title={t('market.newArrivals')} items={base?.newest} to="/search?sort=newest" />
      <WornStrip />
      <BuyAgain />
      {!phone && <RecentlyViewed />}
      <SimilarViewed />
      {phone && <><WheelCard /><div className="container my-4"><InviteStrip /></div></>}

      {/* A small shop preview leads to a dedicated, searchable store directory. */}
      <FeaturedSlot placement="market_strip" />
      <FeaturedSlot placement="market_grid" />
      <FeaturedSlot placement="market_bottom" />
      {lang === 'ar' && (
        <details className="container mt-10 text-sm text-muted">
          <summary className="cursor-pointer select-none font-semibold text-fg/80">عن تويست (Twist) بنها</summary>
          <p className="mt-3 max-w-3xl leading-7 text-[#43516a]">
            تويست (Twist) منصة تسوق محلية في بنها بتجمع <Link to="/stores" className="font-semibold text-brand underline-offset-2 hover:underline">محلات الملابس</Link> في مكان واحد: رجالي وحريمي وأطفال وملابس رياضية. تقدر تتصفح المنتجات وتقارن الأسعار وتطلب أونلاين وتتابع طلبك. ولو عندك محل، <Link to="/join" className="font-semibold text-brand underline-offset-2 hover:underline">افتح متجرك باسمك على تويست</Link>.
          </p>
        </details>
      )}
      <footer className="container mt-16 flex flex-col items-center justify-between gap-4 border-t border-line py-10 text-sm text-muted sm:flex-row">
        <Brand />
        <div className="flex flex-col items-center gap-3 sm:items-end">
          <SocialLinks />
          <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1"><Link to="/about" className="hover:text-fg">{lang === 'en' ? 'About us' : 'من نحن'}</Link>{[['privacy', 'legal.privacy'], ['terms', 'legal.terms']].map(([k, l]) => <Link key={k} to={`/legal/${k}`} className="hover:text-fg">{t(l)}</Link>)}</nav>
          <p>© {new Date().getFullYear()} {t('market.footer')}</p>
        </div>
      </footer>
      <StylistChat />
    </div>
  );
}
