import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Copy, Ticket } from 'lucide-react';
import { useStore, sp } from '../../lib/store.jsx';
import { useApi } from '../../lib/hooks.js';
import { StoreOffersStrip } from '../../components/promo/OfferCards.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import HeroSlider from '../../components/store/HeroSlider.jsx';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../../components/store/ProductCard.jsx';
import QuickAddSheet from '../../components/store/QuickAddSheet.jsx';
import { TrustStrip } from '../../components/store/StoreChrome.jsx';
import VisitCard from '../../components/store/VisitCard.jsx';
import StoreInfoBar from '../../components/store/StoreInfoBar.jsx';
import FollowStore from '../../components/store/FollowStore.jsx';
import StoreHero, { StoreIdentityBar } from '../../components/store/StoreHero.jsx';
import StoreFront, { StoreSections } from '../../components/store/StoreFront.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import PageTransition from '../../components/PageTransition.jsx';
import StoreStoryCard from '../../components/store/StoreStoryCard.jsx';
import FreeShippingBar from '../../components/store/FreeShippingBar.jsx';
import WelcomeCouponCard from '../../components/store/WelcomeCouponCard.jsx';
import FlashBanner from '../../components/store/FlashBanner.jsx';
import TickerStrip from '../../components/store/TickerStrip.jsx';
import FeaturedSlot from '../../components/featured/FeaturedSlot.jsx';
import SeasonSpotlight from '../../components/store/SeasonSpotlight.jsx';
import { HeroSplit, HeroCompact } from '../../components/store/HeroVariants.jsx';
import { HeroPlayful } from '../../components/store/HeroPlayful.jsx';
import { useDesign, kidTint } from '../../lib/design.js';

export function SectionHeader({ title, eyebrow, to, className = '' }) {
  const { t } = useI18n();
  return (
    <div className={`mb-6 flex items-end justify-between gap-4 sm:mb-8 ${className}`}>
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="section-title font-display text-display-sm font-bold">{title}</h2>
      </div>
      {to && (
        <Link to={to} className="group inline-flex shrink-0 items-center gap-1.5 pb-1 text-sm font-semibold text-fg">
          <span className="link-underline">{t('common.viewAll')}</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

/** Mobile: horizontal swipe rail. Desktop: 4-up grid. */
function ProductRail({ items, slug, onQuickAdd, loading }) {
  if (loading) {
    return (
      <div className="scroll-x -mx-4 gap-3 px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:px-0 xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="w-[46%] shrink-0 sm:w-auto"><ProductCardSkeleton /></div>)}
      </div>
    );
  }
  return (
    <div className="scroll-x -mx-4 scroll-px-4 gap-3 px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 sm:overflow-visible sm:px-0 xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6">
      {items.map((p, i) => (
        <div key={p.id} className="w-[46%] shrink-0 snap-start xs:w-[44%] sm:w-auto sm:[&:nth-child(n+7)]:hidden xl:[&:nth-child(n+7)]:block xl:[&:nth-child(n+9)]:hidden">
          <ProductCard product={p} slug={slug} onQuickAdd={onQuickAdd} index={i} />
        </div>
      ))}
    </div>
  );
}

/** One branded visual for categories that have no photo yet. */
function CategoryArt({ name }) {
  return (
    <div className="category-placeholder absolute inset-0 overflow-hidden">
      <img src="/departments/category-placeholder.png" alt="" className="h-full w-full object-cover" />
      <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-2xl bg-white/88 px-3 py-2 text-[11px] font-bold text-[#03244D] shadow-sm backdrop-blur-md sm:inset-x-4 sm:bottom-4 sm:px-4 sm:py-2.5 sm:text-xs">
        <span className="truncate">{name || 'Twist Store'}</span>
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#F8620A] text-white">↗</span>
      </div>
    </div>
  );
}

function CategoryTiles() {
  const { store, categories: allCategories } = useStore();
  const { tr, t } = useI18n();
  const { cat } = useDesign();
  const filled = allCategories.filter((c) => (c.count ?? 0) > 0); // empty categories are not shown to shoppers
  // every category is already in the row of circles under the store front; the big tiles are only for the fullest ones
  const categories = cat === 'tiles' && filled.length > 8 ? [...filled].sort((a, b) => b.count - a.count).slice(0, 8) : filled;
  if (!categories.length) return null;
  if (cat === 'bubbles') {
    // kids template: big colourful bubbles that wiggle, with "All" first
    const items = [{ id: 'all', slug: null, name: null }, ...categories];
    return (
      <section className="container mt-10 sm:mt-14">
        <SectionHeader title={t('store.shopByCategory')} />
        <div className={`scroll-x -mx-4 gap-4 px-4 pb-2 sm:mx-0 sm:flex sm:flex-wrap sm:gap-7 sm:px-0 ${items.length <= 7 ? 'sm:justify-center' : ''}`}>
          {items.map((c, i) => {
            const tint = kidTint(i);
            return (
              <Link key={c.id} to={sp(store.slug, c.slug ? `shop?category=${c.slug}` : 'shop')} className="group flex w-[92px] shrink-0 flex-col items-center gap-2 text-center sm:w-[120px]">
                <span className="kid-wiggle relative grid aspect-square w-full place-items-center rounded-full p-1.5 shadow-[0_8px_0_-2px_rgba(31,35,64,0.08)] transition group-active:scale-95" style={{ background: tint.bg }}>
                  {c.slug
                    ? <span className="block h-full w-full overflow-hidden rounded-full bg-white ring-4 ring-white">{c.image ? <SmartImage media={c.image} ratio="1 / 1" sizes="120px" imgClassName="group-hover:scale-[1.08] duration-700" /> : <CategoryArt name={tr(c.name)} />}</span>
                    : <span className="kid-title text-xl" style={{ color: tint.ink }}>{t('common.all')}</span>}
                  <span className="absolute -end-0.5 -top-0.5 h-4 w-4 rounded-full ring-[3px] ring-canvas" style={{ background: tint.ink }} />
                </span>
                <span className="line-clamp-2 text-[13px] font-bold sm:text-sm">{c.slug ? tr(c.name) : t('common.all')}</span>
              </Link>
            );
          })}
        </div>
      </section>
    );
  }
  if (cat === 'circles') {
    return (
      <section className="container mt-14 sm:mt-20">
        <SectionHeader title={t('store.shopByCategory')} />
        <div className="scroll-x -mx-4 gap-5 px-4 sm:mx-0 sm:flex sm:flex-wrap sm:justify-center sm:gap-8 sm:px-0">
          {categories.map((c) => (
            <Link key={c.id} to={sp(store.slug, `shop?category=${c.slug}`)} className="group flex w-24 shrink-0 flex-col items-center gap-2 text-center sm:w-32">
              <span className="relative block aspect-square w-full overflow-hidden rounded-full ring-2 ring-accent/60 ring-offset-2 ring-offset-canvas">{c.image ? <SmartImage media={c.image} ratio="1 / 1" sizes="128px" imgClassName="group-hover:scale-[1.06] duration-700" /> : <CategoryArt name={tr(c.name)} />}</span>
              <span className="line-clamp-2 text-[13px] font-semibold sm:text-sm">{tr(c.name)}</span>
            </Link>
          ))}
        </div>
      </section>
    );
  }
  if (cat === 'list') {
    return (
      <section className="container mt-14 sm:mt-20">
        <SectionHeader title={t('store.shopByCategory')} />
        <div className="flex flex-wrap gap-2.5">
          {categories.map((c) => (
            <Link key={c.id} to={sp(store.slug, `shop?category=${c.slug}`)} className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-[15px] font-semibold ring-1 ring-line-strong transition hover:bg-btn hover:text-on-btn">
              {tr(c.name)}<span className="text-xs font-normal text-muted">{c.count}</span>
            </Link>
          ))}
        </div>
      </section>
    );
  }
  if (categories.length < 2) return null; // a single category is just "all products" — the storefront already links to it
  const few = categories.length <= 3;
  const cols = categories.length === 2 ? 'sm:grid-cols-2 lg:grid-cols-2' : few ? 'sm:grid-cols-3' : 'sm:grid-cols-3 lg:grid-cols-4';
  return (
    <section className="container mt-14 sm:mt-20">
      <SectionHeader title={t('store.shopByCategory')} />
      <div className={`scroll-x -mx-4 gap-3 px-4 sm:mx-0 sm:grid sm:gap-5 sm:overflow-visible sm:px-0 ${cols} ${few ? 'lg:justify-center' : ''}`}>
        {categories.map((c, i) => (
          <motion.div key={c.id} className={`w-[46%] shrink-0 snap-start xs:w-[42%] sm:w-auto ${few ? 'lg:max-w-[350px] lg:justify-self-center' : ''}`}
            initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.06, duration: 0.5 }}>
            <Link to={sp(store.slug, `shop?category=${c.slug}`)} className="group relative block overflow-hidden rounded-[20px] bg-surface shadow-[0_14px_30px_-20px_rgb(var(--c-accent)/.7)] ring-1 ring-line transition hover:-translate-y-1 hover:shadow-[0_20px_40px_-22px_rgb(var(--c-accent)/.8)] active:scale-[.98]">
              <div className={`relative ${few ? 'aspect-[1.35] sm:aspect-[1.45]' : 'aspect-[4/5]'}`}>
                {c.image
                  ? <SmartImage media={c.image} className="h-full w-full" sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 46vw" imgClassName="group-hover:scale-[1.05] duration-[1.2s]" />
                  : <CategoryArt name={tr(c.name)} />}
              </div>
              {/* the name sits on its own frosted bar, so it stays readable on any photo and never fights the picture */}
              <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-2xl bg-canvas/85 px-3 py-2.5 text-fg ring-1 ring-line backdrop-blur-md sm:inset-x-3 sm:bottom-3 sm:px-4 sm:py-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold leading-tight sm:text-lg">{tr(c.name)}</p>
                  <p className="mt-0.5 text-[11.5px] text-muted sm:text-[13px]">{t('categories.count', { n: c.count })}</p>
                </div>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-btn text-on-btn transition-transform duration-300 group-hover:-translate-x-0.5 sm:h-9 sm:w-9">
                  <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
                </span>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function OfferBand() {
  const { offers } = useStore();
  const { t, tr, lang } = useI18n();
  const toast = useToast();
  if (!offers?.length) return null;
  return (
    <section className="container mt-14 sm:mt-20">
      <SectionHeader title={t('offers.title')} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {offers.map((o) => {
          const value = o.type === 'percentage' ? `${o.value}%` : o.type === 'fixed' ? formatMoney(o.value, lang) : t('offers.type.free_shipping');
          const copy = () => {
            navigator.clipboard?.writeText(o.code).catch(() => {});
            toast({ title: t('common.copied'), description: o.code, icon: Ticket });
          };
          return (
            <article key={o.id} className="relative isolate overflow-hidden rounded-3xl bg-primary p-5 text-on-primary shadow-sm sm:p-6">
              <div className="pointer-events-none absolute -end-10 -top-12 -z-10 h-40 w-40 rounded-full bg-on-primary/10" />
              <p className="line-clamp-1 text-sm font-semibold opacity-85">{tr(o.title)}</p>
              <p className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">{o.type === 'free_shipping' ? value : t('offers.off', { v: value })}</p>
              {o.minSubtotal > 0 && <p className="mt-2 text-sm opacity-80">{t('offers.minOrder', { v: formatMoney(o.minSubtotal, lang) })}</p>}
              <button type="button" onClick={copy} className="mt-5 flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-on-primary/40 bg-on-primary/10 px-3 py-2 transition hover:bg-on-primary/15 active:scale-[.99]">
                <span className="truncate font-mono text-base font-bold tracking-widest" dir="ltr">{o.code}</span>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-on-primary px-3 py-2 text-sm font-semibold text-primary"><Copy className="h-4 w-4" />{t('common.copy')}</span>
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default function StoreHome() {
  const { store, banners } = useStore();
  const { t, tr, lang } = useI18n();
  const { data, error, loading, reload } = useApi(`/stores/${store.slug}/home`);
  const { data: promos } = useApi(`/stores/${store.slug}/promotions`);
  // Controlled from Admin → Coupons. If no current platform coupon is promoted,
  // the card below intentionally stays hidden.
  const { data: welcome } = useApi('/promo');
  const [quick, setQuick] = useState(null);

  const customization = store?.customization || {};
  const hidden = new Set(customization.hiddenSections || []);
  const design = useDesign();
  const explicitOrder = Array.isArray(customization.sectionsOrder) && customization.sectionsOrder.length > 0 ? customization.sectionsOrder : null;
  const STANDARD = ['hero', 'free_shipping', 'trust', 'new_arrivals', 'categories', 'best_sellers', 'offers', 'on_sale', 'story', 'visit'];
  // الترتيب: اللي صاحب المحل حدده، وإلا ترتيب القالب. ticker/flash اختيارية: بتظهر بس لو موجودة في الترتيب.
  const allSections0 = [...new Set([...(explicitOrder || design.sections), ...STANDARD])].filter((k) => k !== 'promos');
  // the store's live offers sit right under the hero so shoppers see them first
  const heroAt = allSections0.indexOf('hero');
  const allSections = [...allSections0.slice(0, heroAt + 1), 'infobar', 'promos', ...allSections0.slice(heroAt + 1)]; // the contact / hours card sits right under the hero

  // The standard front. A look the owner picked on purpose (a template, a style, a banner slider) stays as they set it.
  const hasSlider = banners.length > 0 && store.heroMode !== 'cover';
  const standardFront = (design.hero === 'auto' ? !hasSlider : design.hero === 'slider' && !banners.length) && !customization.heroStyle && !hidden.has('hero');

  // Products first: the gift, free delivery and trust strips used to be four rows between the shop's front and its first product.
  const order = !standardFront ? allSections : explicitOrder ? allSections.filter((k) => k !== 'categories') : ['hero', 'new_arrivals', 'promos', 'best_sellers', 'on_sale', 'offers', 'free_shipping', 'trust', 'story', 'infobar', 'visit'];

  const renderSection = (key) => {
    if (hidden.has(key)) return null;

    switch (key) {
      case 'hero': {
        const hasBanners = banners.length > 0;
        const sliderHero = (<><HeroSlider banners={banners} slug={store.slug} /><StoreIdentityBar /></>);
        let node;
        if (standardFront) node = <><StoreFront /><StoreSections /></>;
        else if (design.hero === 'cover') node = <StoreHero />;
        else if (design.hero === 'full') node = <StoreHero variant="full" />;
        else if (design.hero === 'slider') node = hasBanners ? sliderHero : <StoreHero />;
        else if (design.hero === 'split') node = <HeroSplit banners={banners} />;
        else if (design.hero === 'playful') node = <HeroPlayful banners={banners} />;
        else if (design.hero === 'compact') node = hasBanners ? (<><HeroCompact /><HeroSlider banners={banners} slug={store.slug} /></>) : <HeroCompact />;
        else node = (store.heroMode === 'cover' ? false : hasBanners) ? sliderHero : <StoreHero />;
        return <div key="hero">{node}<FeaturedSlot placement="store_hero" store={store.slug} /><SeasonSpotlight /></div>;
      }

      case 'promos':
        return <><WelcomeCouponCard key="welcome-coupon" coupon={welcome?.promo} />{promos?.items?.length ? <><FeaturedSlot key="fo" placement="store_offers" store={store.slug} /><StoreOffersStrip key="promos" slug={store.slug} offers={promos.items} title={lang === 'ar' ? 'عروض المحل' : 'Store offers'} linkFor={() => sp(store.slug, 'shop')} /></> : <FeaturedSlot key="fo" placement="store_offers" store={store.slug} />}</>;

      case 'ticker':
        return <div key="ticker"><FeaturedSlot placement="store_ticker" store={store.slug} /><TickerStrip /></div>;

      case 'flash':
        return <FlashBanner key="flash" />;

      case 'free_shipping':
        return (
          <div key="free_shipping" className="container mt-4 sm:mt-6">
            <FreeShippingBar />
          </div>
        );

      case 'trust':
        return (
          <div key="trust" className="container mt-8 sm:mt-12">
            <TrustStrip />
          </div>
        );

      case 'new_arrivals':
        if (!loading && data && !(data.newArrivals?.length)) {
          const ar = lang === 'ar';
          return (
            <section key="new_arrivals" className="container mt-14 sm:mt-20">
              <div className="rounded-3xl px-6 py-16 text-center ring-1 ring-line-strong sm:py-24">
                <p className="font-display text-2xl font-bold sm:text-3xl">{ar ? 'بنجهّز المنتجات' : 'Products are on the way'}</p>
                <p className="mx-auto mt-3 max-w-md text-[15px] opacity-70">{ar ? 'المتجر لسه بيضيف تشكيلته. تعالى زورنا تاني قريب، أو كلمنا على واتساب وإحنا نساعدك.' : 'This store is still adding its collection. Check back soon or message us on WhatsApp.'}</p>
              </div>
            </section>
          );
        }
        return (
          <section key="new_arrivals" className={`container ${standardFront ? 'mt-9 sm:mt-12' : 'mt-14 sm:mt-20'}`}>
            <SectionHeader eyebrow={standardFront ? undefined : tr(store.name)} title={t('store.newArrivals')} to={sp(store.slug, 'shop?sort=newest')} />
            <ProductRail items={data?.newArrivals || []} slug={store.slug} onQuickAdd={setQuick} loading={loading && !data} />
          </section>
        );

      case 'categories':
        return <CategoryTiles key="categories" />;

      case 'best_sellers':
        {
          // the same product must not appear twice on one page: leave out what "وصل حديثاً" already shows, and hide the shelf if too little is left
          const shownIds = new Set((data?.newArrivals || []).map((p) => p.id));
          var bestItems = (data?.bestSellers || []).filter((p) => !shownIds.has(p.id));
        }
        if (!loading && bestItems.length < 3) return null;
        return (
          <section key="best_sellers" className="container mt-14 sm:mt-20">
            <SectionHeader title={t('store.bestSellers')} to={sp(store.slug, 'shop?sort=best')} />
            <ProductRail items={bestItems} slug={store.slug} onQuickAdd={setQuick} loading={loading && !data} />
          </section>
        );

      case 'offers':
        return <OfferBand key="offers" />;

      case 'on_sale':
        if (!data?.onSale || data.onSale.length === 0) return null;
        return (
          <section key="on_sale" className="container mt-14 sm:mt-20">
            <SectionHeader title={t('store.onSale')} to={sp(store.slug, 'shop?sale=1')} />
            <ProductGrid>
              {data.onSale.slice(0, 8).map((p, i) => (
                <ProductCard key={p.id} product={p} slug={store.slug} onQuickAdd={setQuick} index={i} />
              ))}
            </ProductGrid>
          </section>
        );

      case 'story':
        return <StoreStoryCard key="story" />;

      case 'infobar':
        return standardFront ? <StoreInfoBar key="infobar" moreOnly /> : [<StoreInfoBar key="infobar" />, <FollowStore key="follow" />];

      case 'visit':
        return <VisitCard key="visit" />;

      default:
        return null;
    }
  };

  return (
    <PageTransition>
      {error ? (
        <div className="container mt-12"><ErrorState error={error} onRetry={reload} /></div>
      ) : (
        order.map(renderSection)
      )}
      <QuickAddSheet slug={store.slug} product={quick} onClose={() => setQuick(null)} />
    </PageTransition>
  );
}
