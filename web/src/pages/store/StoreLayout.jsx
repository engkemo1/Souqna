import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApi } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { useTheme } from '../../lib/theme.js';
import { useI18n } from '../../lib/i18n.jsx';
import { StoreContext, sp } from '../../lib/store.jsx';
import { useRegisterStore } from '../../lib/cart.jsx';
import { StoreHeader, BottomNav, StoreFooter, AnnouncementBar } from '../../components/store/StoreChrome.jsx';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import { TwistTopBar, StoreStrip } from '../../components/market/ProductChrome.jsx';
import CartDrawer from '../../components/store/CartDrawer.jsx';
import { resolveDesign } from '@souqna/shared/layout';
import { buildTheme } from '@souqna/shared/theme';
import { HeroSkeleton } from '../../components/store/HeroSlider.jsx';
import { ProductCardSkeleton, ProductGrid } from '../../components/store/ProductCard.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';

const SERVED = (() => { try { const first = performance.getEntriesByType('navigation')[0]; return { path: first ? new URL(first.name).pathname : '', title: document.title }; } catch { return { path: '', title: '' }; } })();

export default function StoreLayout() {
  const { slug } = useParams();
  const { pathname } = useLocation();
  const { t, tr, lang } = useI18n();
  const ar = lang === 'ar';
  const { data: apiData, error, reload } = useApi(`/stores/${slug}`, { keepPrevious: false }); // من غير keepPrevious: بيانات المتجر القديم كانت بتفضل لحد ما الجديد يحمّل فكان التحويل الصامت ده يرجّعك للمتجر الأول
  const navigate = useNavigate();
  // رابط قديم (اتغير اسم/رابط المتجر): حوّل للرابط الجديد من غير ما الزائر يحس.
  useEffect(() => {
    const cur = apiData?.store?.slug;
    if (cur && cur !== slug && (!apiData?.requestedSlug || apiData.requestedSlug === slug)) {
      navigate(pathname.replace(`/s/${slug}`, `/s/${cur}`) + window.location.search + window.location.hash, { replace: true });
    }
  }, [apiData, slug, pathname, navigate]);
  // رابط جوجل قديم لمنتج في محل اتقفل/اتغير رابطه (/s/<محل>/p/<منتج>): دوّر مين بيبيع المنتج ده دلوقتي وحوّل له، بدل رسالة «المتجر مش متاح».
  // ولو مفيش حد بيبيعه (أو المحل نفسه اتقفل) الزائر ما يقعدش على صفحة «مش متاح»: رسالة قصيرة وتحويل فوري لمنتجات بديلة (بحث بكلمات الرابط القديم).
  const toast = useToast();
  const productLink = /^\/s\/[^/]+\/p\/([^/?#]+)/.exec(pathname);
  const lostPslug = error?.status === 404 && productLink ? productLink[1] : null;
  const storeGone = error?.status === 404;
  useEffect(() => {
    if (!storeGone) return undefined;
    let live = true;
    const away = () => {
      if (!live) return;
      const words = lostPslug ? (() => { try { return decodeURIComponent(lostPslug); } catch { return lostPslug; } })().replace(/[-_]+/g, ' ').replace(/\b(مستورد|استيراد|import|imported)\b/gi, ' ').trim() : '';
      toast({ title: lostPslug ? (ar ? 'المنتج ده مش متاح، دي منتجات شبهه' : 'That product is not available, here are similar ones') : (ar ? 'المحل ده مش متاح دلوقتي، دي منتجات من محلات تانية' : 'That shop is not available, here are products from other shops'), tone: 'info', duration: 4000 });
      navigate(words.length > 2 ? `/search?q=${encodeURIComponent(words)}` : '/search', { replace: true });
    };
    if (!lostPslug) { away(); return () => { live = false; }; }
    api(`/product-owner/${lostPslug}`)
      .then((r) => { if (live && r?.store && r.store !== slug) navigate(`/s/${r.store}/p/${lostPslug}${window.location.search}`, { replace: true }); else away(); })
      .catch(away);
    return () => { live = false; };
  }, [storeGone, lostPslug, slug]); // eslint-disable-line react-hooks/exhaustive-deps
  // وضع المعاينة الحية: لما المتجر يتفتح جوه مصمّم المتجر (?preview=design) بيسمع إعدادات التصميم الغير محفوظة ويرسمها فورًا.
  useRegisterStore(apiData?.store); // every page of the shop, the product page included: the basket shows the shop by its name
  const isPreview = typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(window.location.search).get('preview') === 'design';
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!isPreview) return undefined;
    const on = (e) => { if (e.origin === window.location.origin && e.data?.type === 'souqna-design-preview') setPreview(e.data.payload || null); };
    window.addEventListener('message', on);
    window.parent.postMessage({ type: 'souqna-design-ready' }, window.location.origin);
    return () => window.removeEventListener('message', on);
  }, [isPreview, !!apiData]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useMemo(() => {
    if (!apiData) return apiData;
    const cz = apiData.store.customization || {};
    // Keep the merchant's saved/logo-derived brand colours on the live storefront.
    // A seasonal palette is used only inside the designer preview; the occasion card owns that visual treatment.
    const theme = preview?.palette ? buildTheme(preview.palette) : apiData.store.theme?.input ? buildTheme(apiData.store.theme.input) : apiData.store.theme;
    if (!preview) return { ...apiData, store: { ...apiData.store, theme } };
    return { ...apiData, store: { ...apiData.store, theme, customization: { ...cz, design: preview.design || cz.design, sectionsOrder: preview.sectionsOrder || cz.sectionsOrder, hiddenSections: preview.hiddenSections || cz.hiddenSections, flash: preview.flash || cz.flash } } };
  }, [apiData, preview]);
  // product pages wear Twist's look (header, sections, colours); the store's own design stays on its home/shop pages
  const isProduct = /^\/s\/[^/]+\/p\//.test(pathname);
  useTheme(isProduct ? undefined : data?.store?.theme?.cssVars);
  // the kids template's rounded font is only downloaded by stores that use it
  const typeStyle = data ? resolveDesign(data.store.customization).type : null;
  useEffect(() => {
    if (typeStyle === 'rounded') { import('@fontsource/baloo-bhaijaan-2/700.css'); import('@fontsource/baloo-bhaijaan-2/800.css'); }
  }, [typeStyle]);

  // Warm the chunks of the pages a shopper reaches next, so tapping the cart/product never waits on (or fails to fetch) a lazy bundle.
  useEffect(() => {
    if (!data) return undefined;
    const id = setTimeout(() => { import('./CartPage.jsx'); import('./Checkout.jsx'); import('./Product.jsx'); import('./Shop.jsx'); }, 800);
    return () => clearTimeout(id);
  }, [!!data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!data || isPreview) return;
    const key = `souqna.visit.${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* ignore */ }
    api(`/stores/${slug}/visit`, { method: 'POST' }).catch(() => {});
  }, [data, slug]);

  useEffect(() => {
    if (!data || isPreview) return;
    const path = window.location.pathname;
    const key = `souqna.pageview.${slug}.${path}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* ignore */ }
    api(`/stores/${slug}/page-view`, { method: 'POST', body: { path } }).catch(() => {});
  }, [data, slug, pathname, isPreview]);

  // the shop's own page keeps the title the server wrote (it says what the shop sells), so Google reads the same one before and after the scripts
  useEffect(() => { if (data && !/\/p\//.test(pathname)) document.title = window.location.pathname === SERVED.path && SERVED.title.includes(' | ') ? SERVED.title : `${tr(data.store.name)} | ${t('app.name')}`; }, [data, tr, t, pathname]);

  const sub = pathname.replace(sp(slug), '');
  const hideBottomNav = /^\/(p\/|checkout|order\/)/.test(sub);

  useEffect(() => {
    document.documentElement.style.setProperty('--toast-offset', hideBottomNav ? '96px' : 'calc(var(--bottom-nav-h) + 16px)');
    return () => document.documentElement.style.removeProperty('--toast-offset');
  }, [hideBottomNav]);

  if (error) {
    return (
      <div className="min-h-dvh">
        {error.status === 404
          ? <div aria-busy="true" className="min-h-[40dvh]" /> // التحويل شغال (المحل الجديد للمنتج، أو صفحة البحث)
          : <ErrorState error={error} onRetry={reload} />}
      </div>
    );
  }

  if (!data) {
    return (
      <div aria-busy="true">
        <div className="h-9 bg-fg/[0.08]" />
        <div className="container flex h-[60px] items-center gap-3 lg:h-[72px]"><Skeleton circle className="h-9 w-9" /><Skeleton className="h-5 w-36" /></div>
        <HeroSkeleton />
        <div className="container mt-10"><Skeleton className="mb-6 h-7 w-48" /><ProductGrid>{Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid></div>
      </div>
    );
  }

  return (
    <StoreContext.Provider value={data}>
      <div data-tpl={resolveDesign(data.store.customization).template} data-type={resolveDesign(data.store.customization).type}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-elevated focus:px-4 focus:py-2">Skip to content</a>
      {isProduct ? <><TwistTopBar /><MarketHeader bottomNav={false} autoHide /><StoreStrip store={data.store} /></> : <><AnnouncementBar /><StoreHeader /></>}
      <main id="main" className={hideBottomNav ? 'min-h-[60dvh]' : 'min-h-[60dvh] pb-[calc(var(--bottom-nav-h)+var(--safe-b))] lg:pb-0'}>
        <Outlet key={slug} />
      </main>
      <StoreFooter />
      {!hideBottomNav && <BottomNav />}
      <CartDrawer slug={slug} />
      </div>
    </StoreContext.Provider>
  );
}
