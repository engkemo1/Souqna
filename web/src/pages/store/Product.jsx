import { Fragment, useEffect, useRef, useState } from 'react';
import { storeArrivalLines } from '../../lib/deliveryDays.js';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Share2, Check, ShoppingBag, ChevronDown, Star, Truck, RefreshCcw, Banknote, Ban, Store as StoreIcon } from 'lucide-react';
import ReserveSheet from '../../components/store/ReserveSheet.jsx';
import { useStore, sp } from '../../lib/store.jsx';
import { useApi } from '../../lib/hooks.js';
import { useDepartments } from '../../lib/departments.js';
import { savedTryOn, tryOnText } from '../../lib/tryOn.js';
import { useI18n } from '../../lib/i18n.jsx';
import { exchangeLabel, exchangeSentence, returnDaysOf } from '../../lib/returns.js';
import { useFavorites } from '../../lib/cart.jsx';
import { formatNumber, formatMoney } from '../../lib/format.js';
import Gallery from '../../components/store/Gallery.jsx';
import VariantPicker, { resolveVariant, sizeForColor } from '../../components/store/VariantPicker.jsx';
import { useAddToCart } from '../../components/store/useAddToCart.js';
import { px } from '../../lib/pixel.js';
import ProductCard from '../../components/store/ProductCard.jsx';
import QuickAddSheet from '../../components/store/QuickAddSheet.jsx';
import SizeAdvisor, { sizeHint, fitNote } from '../../components/store/SizeAdvisor.jsx';
import { savedSuggestion } from '../../lib/sizeAdvisor.js';
import { rememberedSize } from '../../lib/mySize.js';
import ProductQuestions from '../../components/store/ProductQuestions.jsx';
import PollSheet from '../../components/market/PollSheet.jsx';
import ReviewsSection from '../../components/store/ReviewsSection.jsx';
import { useBuyer } from '../../lib/buyer.jsx';
import { api } from '../../lib/api.js';
import { Bell, MessageCircleQuestion, UsersRound } from 'lucide-react';
import { ProductOffersPanel } from '../../components/promo/OfferCards.jsx';
import { SectionHeader } from './StoreHome.jsx';
import { Price, QtyStepper } from '../../components/ui/Commerce.jsx';
import SaleCountdown from '../../components/store/SaleCountdown.jsx';
import DiscountBadge from '../../components/campaign/DiscountBadge.jsx';
import Skeleton, { SkeletonText } from '../../components/ui/Skeleton.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
import Button, { IconButton } from '../../components/ui/Button.jsx';
import Unavailable from '../../components/market/Unavailable.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import PageTransition from '../../components/PageTransition.jsx';
import { cx } from '../../components/ui/cx.js';
import { shareLink } from '../../lib/share.js';
import { rememberViewed } from '../../lib/recentlyViewed.js';
import SmartLookCard from '../../components/market/SmartLookCard.jsx';
import ProductRail from '../../components/market/ProductRail.jsx';

/** A shopper who lands here from Google and is not sold on this product: similar ones from the other shops, so the visit does not end on this page. Hidden when there are fewer than two. */
function OtherShops({ productId, storeSlug }) {
  const { lang } = useI18n();
  const [items, setItems] = useState([]);
  useEffect(() => {
    let alive = true;
    setItems([]);
    api(`/similar?ids=${productId}&notStore=${encodeURIComponent(storeSlug)}`).then((r) => { if (alive) setItems(r.items || []); }).catch(() => {});
    return () => { alive = false; };
  }, [productId, storeSlug]);
  return <ProductRail title={lang === 'ar' ? 'منتجات شبهه من محلات تانية' : 'Similar from other shops'} items={items} />;
}
import { productTitle } from '@souqna/shared';
import { displaySize, ageLabel, ageText } from '../../lib/childSize.js';
import { pickSrc } from '../../lib/image.js';
import FreeShipNudge from '../../components/store/FreeShipNudge.jsx';
import { SALES_WHATSAPP } from '../../config/contact.js';

// the address this tab was opened on (not where the shopper is now: this file loads when he first opens a product) and the title it came with
const SERVED = (() => { try { const first = performance.getEntriesByType('navigation')[0]; return { path: first ? new URL(first.name).pathname : '', title: document.title }; } catch { return { path: '', title: '' }; } })();

function Accordion({ title, children, defaultOpen }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="border-b border-line">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between py-4 text-start text-base font-semibold">
        {title}
        <ChevronDown className={cx('h-5 w-5 transition-transform duration-300', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <div className="pb-5 text-base leading-relaxed text-muted">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


/** "Tell me if the price drops" + "follow this store": need a (free, optional) account because the alerts have to reach someone. */
function ProductAlerts({ product, store }) {
  const { t, tr, lang } = useI18n();
  const soldOutNow = product.stock === 'out';
  const me = useBuyer();
  const toast = useToast();
  const nav = useNavigate();
  const [watch, setWatch] = useState(false); const [follow, setFollow] = useState(false);
  useEffect(() => {
    if (!me?.buyer) { setWatch(false); setFollow(false); return; }
    api('/buyer/watches').then((r) => setWatch(r.productIds.includes(product.id))).catch(() => {});
    api('/buyer/follows').then((r) => setFollow(r.stores.some((s) => s.slug === store.slug))).catch(() => {});
  }, [me?.buyer, product.id, store.slug]);
  if (!me?.ready) return null;
  const guard = (fn) => async () => { if (!me.buyer) { toast({ title: t('acc.needLogin'), tone: 'info' }); nav('/account'); return; } try { await fn(); } catch { toast({ tone: 'error', title: t('error.body') }); } };
  const toggleWatch = guard(async () => { if (watch) await api(`/buyer/watches/${product.id}`, { method: 'DELETE' }); else await api('/buyer/watches', { method: 'POST', body: { productId: product.id } }); setWatch(!watch); });
  const toggleFollow = guard(async () => { if (follow) await api(`/buyer/follows/${store.slug}`, { method: 'DELETE' }); else await api('/buyer/follows', { method: 'POST', body: { slug: store.slug } }); setFollow(!follow); });
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" onClick={toggleWatch} aria-pressed={watch} className={cx('inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-semibold transition', watch ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-line-strong hover:bg-fg/[0.04]')}><Bell className="h-4 w-4" />{soldOutNow ? (watch ? (lang === 'ar' ? 'هنبلغك لما يتوفر' : 'We will tell you when it is back') : (lang === 'ar' ? 'أخبرني لما يتوفر' : 'Notify me when back in stock')) : (watch ? t('acc.watching') : t('acc.watch'))}</button>
      <button type="button" onClick={toggleFollow} aria-pressed={follow} className={cx('inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-semibold transition', follow ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-line-strong hover:bg-fg/[0.04]')}>{follow ? t('acc.followingS', { s: tr(store.name) }) : t('acc.follow', { s: tr(store.name) })}</button>
    </div>
  );
}

function AddButton({ state, disabled, onClick, label, size = 'lg', className }) {
  const { t } = useI18n();
  return (
    <Button size={size} full disabled={disabled} onClick={onClick} className={cx('overflow-hidden', state === 'done' && '!bg-success !border-success !text-on-success', className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={state} className="inline-flex items-center gap-2" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.18 }}>
          {state === 'done' ? <><Check className="h-5 w-5" strokeWidth={2.5} />{t('product.added')}</> : state === 'busy' ? t('product.adding') : <><ShoppingBag className="h-5 w-5" />{label}</>}
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}

function ProductSkeleton() {
  return (
    <div className="container min-[1600px]:max-w-[1440px] pt-4 lg:grid lg:grid-cols-12 lg:gap-12 lg:pt-10" aria-busy="true">
      <div className="-mx-4 sm:mx-0 lg:col-span-7"><Skeleton className="aspect-[4/5] w-full rounded-none sm:rounded-3xl" /></div>
      <div className="mt-6 space-y-5 lg:col-span-5 lg:mt-0">
        <Skeleton className="h-8 w-3/4" /><Skeleton className="h-6 w-1/3" />
        <div className="flex gap-2.5 pt-4">{[0, 1, 2].map((i) => <Skeleton key={i} circle className="h-11 w-11" />)}</div>
        <div className="flex gap-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11 w-14 rounded-xl" />)}</div>
        <Skeleton className="h-[52px] w-full rounded-2xl" />
        <SkeletonText lines={4} />
      </div>
    </div>
  );
}

export default function Product() {
  const tryOn = tryOnText(savedTryOn(), useI18n().lang === 'ar'); // «قيس وعاين»: Banha only
  const { pslug } = useParams();
  const nav = useNavigate();
  const { store } = useStore();
  const { t, tr, lang } = useI18n();
  const { data, error, loading, reload } = useApi(`/stores/${store.slug}/products/${pslug}`);
  // opened under the wrong shop (a link from another shop's page): find the shop that really sells it and go there
  useEffect(() => {
    if (error?.status !== 404) return undefined;
    let live = true;
    // لو مفيش محل تاني بيبيعه (محذوف / مش متاح): ما نسيبش الزائر على صفحة فاضية، رسالة قصيرة وتحويل لمنتجات المحل
    const toShop = () => { if (!live) return; toast({ title: lang === 'ar' ? 'المنتج ده مش متاح حالياً، دي منتجات المحل' : 'That product is not available, here are the shop\'s products', tone: 'info', duration: 3500 }); nav(sp(store.slug, 'shop'), { replace: true }); };
    api(`/product-owner/${encodeURIComponent(pslug)}`).then((r) => { if (live && r?.store && r.store !== store.slug) nav(sp(r.store, `p/${encodeURIComponent(pslug)}`), { replace: true }); else toShop(); }).catch(toShop);
    return () => { live = false; };
  }, [error, pslug, store.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const favs = useFavorites(store.slug);
  const toast = useToast();
  // an archived product (old Google / shared link): straight to that shop's products with a short note, not a dead page
  useEffect(() => {
    if (error?.status !== 410) return;
    toast({ title: lang === 'ar' ? 'المنتج ده مش متاح حالياً، دي منتجات المحل' : 'That product is not available, here are the shop\'s products', tone: 'info', duration: 3500 });
    nav(sp(store.slug, 'shop'), { replace: true });
  }, [error]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = useAddToCart(store.slug);
  const p = data?.product;
  useEffect(() => { if (!p) return undefined; const f = () => setMine(savedSuggestion(p)); f(); window.addEventListener('moda-body', f); return () => window.removeEventListener('moda-body', f); }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (p?.id) px('ViewContent', { content_ids: [String(p.id)], content_type: 'product', content_name: tr(p.name), value: Number(p.price) || 0, currency: 'EGP' }); }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const depts = useDepartments({ all: true, attrs: true });
  // category-specific details (fabric, fit, finish...) from the product's own attribute values, labelled by its section's definitions; merchant-only fields are never shown
  const specRows = (() => {
    const defs = depts.bySlug.get(p?.department)?.attrs || [];
    // الفئة العمرية المكتوبة (مثلاً ٢–٤ سنوات) مش بتتعرض لو مقاسات المنتج بالسنين (4Y/5Y/6Y) خارجها: تناقض يلخبط العميل
    const yrs = (p?.sizes || []).map((x) => /^(\d{1,2})\s*Y$/i.exec(String(x).trim())).filter(Boolean).map((m) => Number(m[1]));
    const ageClash = (label) => { const n = String(label).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).match(/\d+/g)?.map(Number) || []; if (!yrs.length || n.length < 2 || !/سن|year|yr/i.test(label)) return false; return yrs.some((y) => y < n[0] || y > n[n.length - 1]); };
    return defs.filter((d) => !d.merchant_only && p?.attrs && p.attrs[d.key] != null && p.attrs[d.key] !== '').map((d) => {
      const v = p.attrs[d.key]; const opt = (x) => { const o = (d.options || []).find((y) => y.v === x); return o ? (lang === 'ar' ? o.ar : o.en || o.ar) : x; };
      return { key: d.key, label: lang === 'ar' ? d.ar : d.en || d.ar, value: d.type === 'boolean' ? (v ? t('common.yes') : t('common.no')) : Array.isArray(v) ? v.map(opt).join(' · ') : d.type === 'number' ? `${v}${d.unit ? ` ${d.unit}` : ''}` : opt(v) };
    }).filter((r) => !(r.key === 'age' && ageClash(r.value)));
  })();
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [auto, setAuto] = useState(null); // the size they took last time, already picked for them
  const [mine, setMine] = useState(null); // the size this shopper probably takes, from measurements they gave once
  const [qty, setQty] = useState(1);
  const [sizeError, setSizeError] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [addState, setAddState] = useState('idle');
  const [quick, setQuick] = useState(null);
  const [reserving, setReserving] = useState(false);
  const [polling, setPolling] = useState(false);
  const galleryRef = useRef(null);
  const ctaRef = useRef(null);
  const [ctaVisible, setCtaVisible] = useState(true);
  const [galleryVisible, setGalleryVisible] = useState(true);
  useEffect(() => { if (p?.id) rememberViewed(p.id); }, [p?.id]);

  useEffect(() => {
    if (!p) return;
    const inStock = (c) => p.variants.some((v) => v.color === c.hex && (p.trackStock === false || v.stock > 0));
    // ?color=<name or #hex> in the link (ads, WhatsApp shares) opens that colour; otherwise the colour of the first photo; otherwise the first in stock
    const want = (new URLSearchParams(window.location.search).get('color') || '').trim().toLowerCase().replace(/^%23/, '#');
    const byLink = want && p.colors.find((c) => [c.hex, c.name_en, c.name_ar].some((x) => x && String(x).toLowerCase() === want));
    const byPhoto = p.colors.find((c) => String(c.hex).toUpperCase() === String(p.media?.[0]?.colorHex || '').toUpperCase());
    const first = byLink || (byPhoto && inStock(byPhoto) ? byPhoto : null) || p.colors.find(inStock) || p.colors[0];
    setColor(first?.hex || null);
    const last = sizeForColor(p, first?.hex, rememberedSize(p));
    setSize(last);
    setAuto(p.sizes.length > 1 ? last : null);
    setQty(1);
    setSizeError(false);
    // Google reads the title after the scripts run: the page that came from the server keeps the server's title, any other gets the same shape
    document.title = window.location.pathname === SERVED.path && SERVED.title.includes(String(p.price)) ? SERVED.title : productTitle({ name: tr(p.name), seoTitle: p.seo?.title, price: p.price, store: tr(store.name), currency: lang === 'ar' ? 'ج.م' : 'EGP' });
  }, [p, tr, store.name]);

  useEffect(() => {
    const el = ctaRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => setCtaVisible(e.isIntersecting), { rootMargin: '0px 0px -40px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [p]);

  // phones: once the gallery has scrolled away, a colour tap would change a photo nobody can see: the picker shows a small live preview of the chosen colour instead (tap = back to the photos)
  useEffect(() => {
    const el = galleryRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => setGalleryVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [p]);

  if (error) {
    return error.status === 404
      ? <Unavailable kind="product" slug={pslug} />
      : <ErrorState error={error} onRetry={reload} />;
  }
  if (loading && !p) return <ProductSkeleton />;
  if (!p) return null;

  const { variant, available, needsSize } = resolveVariant(p, color, size);
  const soldOut = p.stock === 'out';
  const fav = favs.has(p.id);

  // no size picked: say so clearly (red ring + shake + toast) and bring the sizes into view; nothing is added
  const askSize = () => {
    setSizeError(true); setShakeKey((k) => k + 1);
    toast({ title: t('product.pleaseSelectSize'), tone: 'error', duration: 2200 });
    (document.querySelector('[data-size-field]') || ctaRef.current?.closest('section'))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const onAdd = () => {
    if (needsSize) { askSize(); return; }
    if (available <= 0) return;
    setAddState('busy');
    setTimeout(() => {
      add({ product: p, variant, color, size, qty: Math.min(qty, available), fromEl: galleryRef.current });
      setAddState('done');
      setTimeout(() => setAddState('idle'), 1600);
    }, 280);
  };

  // «اطلب الآن»: straight to checkout for a shopper who does not want to browse the basket (same size / stock checks as add-to-cart)
  const onBuyNow = () => {
    if (needsSize) { askSize(); return; }
    if (available <= 0) return;
    add({ product: p, variant, color, size, qty: Math.min(qty, available), fromEl: null });
    setTimeout(() => nav('/market-checkout'), 320);
  };

  // 3 key facts from the product's own data (fabric, fit, season...) right under the title, like «About this item»: nothing for the shop to write twice
  const highlights = [p.material ? { key: 'material', label: lang === 'ar' ? 'الخامة' : 'Material', value: p.material } : null, ...specRows.filter((r) => r.key !== 'age').map((r) => ({ key: r.key, label: r.label, value: r.value }))]
    .filter((h) => h && String(h.value).trim() && String(h.value).length <= 28).slice(0, 3);
  const waNumber = (() => { const d = String(store.whatsapp || '').replace(/\D/g, ''); if (!d) return ''; return d.startsWith('20') ? d : d.startsWith('0') ? `20${d.slice(1)}` : d; })();
  const waHref = waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`${lang === 'ar' ? 'السلام عليكم، عندي سؤال عن' : 'Hello, I have a question about'} "${tr(p.name)}"${size && size !== 'One size' ? ` (${displaySize(p, size, lang)})` : ''}\n${window.location.href}`)}` : '';

  const twistDigits = String(SALES_WHATSAPP || '').replace(/\D/g, '');
  const twistHref = twistDigits ? `https://wa.me/${twistDigits}?text=${encodeURIComponent(`${lang === 'ar' ? 'أهلاً Twist، عندي سؤال عن' : 'Hi Twist, I have a question about'} "${tr(p.name)}" (${tr(store.name)})\n${window.location.href}`)}` : '';

  const canReserve = (store.reserveHours ?? 24) > 0 && Boolean(tr(store.address) || store.mapUrl || store.lat != null);
  const onReserve = () => {
    if (needsSize) { askSize(); return; }
    if (available <= 0) return;
    setReserving(true);
  };

  const share = async () => {
    const url = window.location.href;
    const price = formatMoney(p.price, lang);
    const text = lang === 'ar' ? `${tr(p.name)} بـ ${price} من ${tr(store.name)} على Twist` : `${tr(p.name)} for ${price} from ${tr(store.name)} on Twist`;
    const how = await shareLink({ title: tr(p.name), text, url });
    if (how === 'copied') toast({ title: t('common.copied') });
  };

  const ctaLabel = soldOut || (!needsSize && available <= 0) ? t('product.outOfStock') : t('product.addToCart');
  const ctaDisabled = soldOut || (!needsSize && available <= 0) || addState === 'busy';

  return (
    <PageTransition key={p.id}>
      <nav aria-label="Breadcrumb" className="container min-[1600px]:max-w-[1440px] hidden pt-8 text-sm text-muted lg:block">
        <ol className="flex items-center gap-2">
          <li><Link to={sp(store.slug)} className="hover:text-fg">{t('store.home')}</Link></li>
          <li aria-hidden="true">/</li>
          {p.category && <><li><Link to={sp(store.slug, `shop?category=${p.category.slug}`)} className="hover:text-fg">{tr(p.category.name)}</Link></li><li aria-hidden="true">/</li></>}
          <li className="truncate text-fg" aria-current="page">{tr(p.name)}</li>
        </ol>
      </nav>

      <div className="container min-[1600px]:max-w-[1440px] pt-0 sm:pt-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-10 lg:pt-6 xl:gap-16">
        <div className="lg:sticky lg:top-24 lg:col-span-7">
          <div className="relative">
            <Gallery media={p.media} name={tr(p.name)} galleryRef={galleryRef} color={p.colors.length > 1 ? color : null} colors={p.colors} onPickColor={(c) => { setColor(c); setSize((z) => sizeForColor(p, c, z)); }} />
            {/* phones: the price is on the first screen, over the photo, not only below it */}
            <div className="pointer-events-none absolute bottom-9 start-3 rounded-xl bg-white/95 px-3 py-1.5 shadow-md ring-1 ring-black/5 lg:hidden" aria-hidden="true">
              <Price value={p.price} compareAt={p.compareAt} size="sm" />
            </div>
          </div>
        </div>

        <section className="pt-5 sm:pt-8 lg:col-span-5 lg:pt-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                {p.discount > 0 && <DiscountBadge pct={p.discount} campaign={p.campaign} />}
                {p.isNew && <span className="rounded-full bg-fg px-2.5 py-0.5 text-xs font-semibold text-canvas">{t('product.new')}</span>}
                {p.category && <Link to={sp(store.slug, `shop?category=${p.category.slug}`)} className="text-xs font-medium text-muted hover:text-fg">{tr(p.category.name)}</Link>}
              </div>
              <h1 className="font-display text-[1.65rem] font-bold leading-tight sm:text-3xl xl:text-[2.1rem]">{tr(p.name)}</h1>
              <p className="mt-1.5 text-[13px] text-muted">{lang === 'ar' ? 'بيعه' : 'Sold by'} <Link to={sp(store.slug)} className="font-bold text-fg hover:underline">{tr(store.name)}</Link> · {lang === 'ar' ? 'الشحن والتحصيل من تويست' : 'Shipping & payment by Twist'}</p>
              {p.ratingCount > 0 && <div className="mt-2.5 flex items-center gap-1.5 text-sm">
                <span className="flex">{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cx('h-4 w-4', i <= Math.round(p.rating) ? 'fill-amber-400 text-amber-400' : 'text-line-strong')} />)}</span>
                <span className="font-semibold">{p.rating}</span>
                <span className="text-muted">· {t('product.reviews', { n: formatNumber(p.ratingCount, lang) })}</span>
              </div>}
            </div>
            <div className="-me-2 flex shrink-0">
              <IconButton label={t('common.share')} icon={Share2} onClick={share} />
              <IconButton label={fav ? t('product.removeFavorite') : t('product.addFavorite')} icon={Heart} aria-pressed={fav}
                iconClass={cx(fav && 'fill-sale text-sale animate-pop')} onClick={() => { const added = favs.toggle(p.id); toast({ title: added ? t('fav.added') : t('fav.removed'), tone: 'info', icon: Heart, duration: 1800 }); }} />
            </div>
          </div>

          {highlights.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={lang === 'ar' ? 'أهم المواصفات' : 'Key details'}>
              {highlights.map((h) => <li key={h.key} className="rounded-full bg-secondary px-2.5 py-1 text-[12.5px] leading-5 text-on-secondary"><span className="text-muted">{h.label}: </span><span className="font-semibold">{h.value}</span></li>)}
            </ul>
          )}

          <Price value={p.price} compareAt={p.compareAt} size="xl" showSave className="mt-5" />
          {p.campaign?.mode === 'stack' && p.campaign.storePrice > p.price && (
            <p className="mt-2 rounded-xl bg-brand/5 px-3 py-2 text-sm leading-6" data-testid="stack-breakdown">
              {lang === 'ar' ? <>سعر المحل بعد خصمه <b className="tabular">{formatMoney(p.campaign.storePrice, lang)}</b> ← بعد خصم تويست الإضافي <b className="tabular text-sale">{formatMoney(p.price, lang)}</b></> : <>Shop price after its discount <b className="tabular">{formatMoney(p.campaign.storePrice, lang)}</b> → after Twist's extra discount <b className="tabular text-sale">{formatMoney(p.price, lang)}</b></>}
            </p>
          )}
          <SaleCountdown ms={p.saleEndsAt} campaign={p.campaign} name={p.campaign?.name} save={p.compareAt ? p.compareAt - p.price : 0} className="mt-3" />
          <ProductOffersPanel slug={store.slug} offers={data.offers || []} />

          <div className="mt-7">
            <VariantPicker product={p} color={color} size={size} onColor={(c) => { setColor(c); setSize((z) => sizeForColor(p, c, z)); }}
              onSize={(s) => { setSize(s); setSizeError(false); }} sizeError={sizeError} shakeKey={shakeKey}
              advisor={<SizeAdvisor compact product={p} onPick={(s) => { setSize(s); setSizeError(false); }} />} suggested={auto || mine} sizeNote={[auto && size === auto ? (lang === 'ar' ? `اخترنالك ${ageLabel(auto, lang)} زي آخر مرة. لو لحد تاني غيّره.` : `We picked ${auto}, like last time. Buying for someone else? Change it.`) : null, fitNote(p, lang), sizeHint(p, size, lang), !auto && mine && size !== mine ? (lang === 'ar' ? `مقاسك المقترح حسب قياساتك: ${mine}` : `Your suggested size: ${mine}`) : null].filter(Boolean).join(' ') || null} />
          </div>

          <AnimatePresence>
            {!needsSize && available > 0 && available <= 5 && (
              <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-4 flex items-center gap-2 text-sm font-semibold text-amber-700">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" /></span>
                {size && available === 1 ? `${lang === 'ar' ? 'المقاس المتاح' : 'Available size'}: ${displaySize(p, size, lang)} · ${lang === 'ar' ? 'متبقي قطعة واحدة' : '1 left'}` : t('product.onlyLeft', { n: available })}
              </motion.p>
            )}
          </AnimatePresence>

          <div ref={ctaRef} className="mt-7 flex items-center gap-3">
            <QtyStepper value={qty} onChange={setQty} max={Math.max(1, Math.min(20, available || 1))} label={t('product.quantity')} />
            <div className="flex-1"><AddButton state={addState} disabled={ctaDisabled} onClick={onAdd} label={ctaLabel} /></div>
          </div>

          {!ctaDisabled && (
            <Button size="lg" variant="outline" full onClick={onBuyNow} className="mt-3">{lang === 'ar' ? 'اطلب الآن' : 'Buy now'}</Button>
          )}

          {/* the two reasons a shopper in Egypt trusts a new shop, right under the buttons */}
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            <li className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-[13px] font-semibold leading-5 text-emerald-900"><Banknote className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />{t('store.cod')}</li>
            {tryOn && <li className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-[13px] font-semibold leading-5 text-emerald-900"><Check className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />{tryOn}</li>}
          </ul>

          <FreeShipNudge store={store} product={p} qty={qty} />

          <ul className="mt-3 grid gap-3 rounded-2xl bg-secondary p-4 text-[14px] leading-6 text-on-secondary">
            {storeArrivalLines(store, lang === 'ar').map((l) => (
              <li key={l.key} className="flex items-start gap-3"><Truck className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={1.75} /><span>{l.place && <span className="text-muted">{l.place}: </span>}<span className="font-semibold">{l.text}</span></span></li>
            ))}
            {p.noReturn || returnDaysOf(store) <= 0
              ? <li className="flex items-center gap-3 font-semibold"><Ban className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />{t('product.noReturn')}</li>
              : exchangeLabel(t, store) && <li className="flex items-center gap-3"><RefreshCcw className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />{exchangeLabel(t, store)}</li>}
          </ul>

          {(waHref || twistHref) && (
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
              {waHref && (
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[13px] font-semibold text-emerald-700 underline-offset-4 hover:underline">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 13.9c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 1-2.2.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.8.9c.3.1.5.2.5.3.1.2.1.8-.1 1.4Z" /></svg>
                  {lang === 'ar' ? `اسأل ${tr(store.name)}` : `Ask ${tr(store.name)}`}
                </a>
              )}
              {twistHref && (
                <a href={twistHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[13px] font-semibold text-emerald-700 underline-offset-4 hover:underline">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 13.9c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 1-2.2.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.8.9c.3.1.5.2.5.3.1.2.1.8-.1 1.4Z" /></svg>
                  {lang === 'ar' ? 'اسأل Twist' : 'Ask Twist'}
                </a>
              )}
            </div>
          )}
          {canReserve && !ctaDisabled && (
            <button type="button" onClick={onReserve} title={lang === 'ar' ? `المحل يأكد ويشيلها لك ${store.reserveHours || 24} ساعة، تقيسها وتدفع هناك` : `The shop confirms and holds it ${store.reserveHours || 24} h — try it on, pay there`} className="mt-3 flex items-center gap-2 text-[13px] font-semibold text-brand underline-offset-4 hover:underline">
              <StoreIcon className="h-4 w-4 shrink-0" strokeWidth={1.75} />{lang === 'ar' ? 'أو احجزها وجرّبها في المحل' : 'Or reserve & try in store'}<span className="font-normal text-muted">· {lang === 'ar' ? `${store.reserveHours || 24} ساعة` : `${store.reserveHours || 24} h`}</span>
            </button>
          )}
          <ReserveSheet open={reserving} onClose={() => setReserving(false)} store={store} product={p} variant={variant} color={color} size={size} qty={Math.max(1, Math.min(qty, available || 1, 3))} />


          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setPolling(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-[13px] font-semibold hover:bg-fg/[0.04]"><UsersRound className="h-4 w-4" />{lang === 'ar' ? 'محتار؟ خد رأي صحابك' : 'Ask your friends'}</button>
            <button type="button" onClick={() => document.getElementById('ask')?.scrollIntoView({ behavior: 'smooth' })} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-[13px] font-semibold hover:bg-fg/[0.04]"><MessageCircleQuestion className="h-4 w-4" />{lang === 'ar' ? 'اسأل عن القطعة' : 'Ask about this piece'}</button>
          </div>
          <PollSheet open={polling} onClose={() => setPolling(false)} seed={p.id} />
          <ProductAlerts product={p} store={store} />

          {/* Complete the look: a ready outfit only when the engine finds a complete one; nothing is shown otherwise (no chat on product pages) */}
          <SmartLookCard productId={p.id} />

          <div className="mt-6 border-t border-line">
            {String(ageText(tr(p.description), lang) || '').trim() && <Accordion title={t('product.description')} defaultOpen><p dir="auto" className="whitespace-pre-line text-start">{ageText(tr(p.description), lang)}</p></Accordion>}
            {p.material && <p className="mt-3 text-sm text-muted" dir="auto"><span className="font-semibold text-fg">{tr({ ar: 'الخامة: ', en: 'Material: ' })}</span>{p.material}</p>}
            {p.care && <Accordion title={tr({ ar: 'طريقة الغسيل والعناية', en: 'Care instructions' })}><p dir="auto" className="whitespace-pre-line text-start">{p.care}</p></Accordion>}
            <Accordion title={t('product.details')}>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                {p.sku && <><dt>{t('product.sku')}</dt><dd className="font-medium text-fg" dir="ltr">{p.sku}</dd></>}
                {p.category && <><dt>{t('editor.category')}</dt><dd className="font-medium text-fg">{tr(p.category.name)}</dd></>}
                {p.sizes.length > 0 && <><dt>{t('product.size')}</dt><dd className="font-medium text-fg">{p.sizes.map((z) => ageLabel(z, lang)).join(' · ')}</dd></>}
                {specRows.map((r) => <Fragment key={r.key}><dt>{r.label}</dt><dd className="font-medium text-fg">{r.value}</dd></Fragment>)}
              </dl>
            </Accordion>
            <Accordion title={t('product.shipping')}><p>{t('product.shippingBody', { ex: exchangeSentence(t, store, p) }).trim()}</p></Accordion>
          </div>
        </section>
      </div>

      <ProductQuestions slug={store.slug} pslug={p.slug} storeName={tr(store.name)} />
      <ReviewsSection slug={store.slug} pslug={p.slug} />

      {data.related?.length > 0 && (
        <section className="container mt-16 sm:mt-24">
          <SectionHeader title={t('product.related')} />
          <div className="scroll-x -mx-4 gap-3 px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 sm:overflow-visible sm:px-0 xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6">
            {data.related.slice(0, 8).map((r, i) => (
              <div key={r.id} className="w-[46%] shrink-0 snap-start sm:w-auto sm:[&:nth-child(n+7)]:hidden xl:[&:nth-child(n+7)]:block">
                <ProductCard product={r} slug={store.slug} onQuickAdd={setQuick} index={i} />
              </div>
            ))}
          </div>
        </section>
      )}

      <OtherShops productId={p.id} storeSlug={store.slug} />

      {/* colour preview (phones, gallery out of view) */}
      <AnimatePresence>
        {!galleryVisible && p.colors.length > 1 && (() => { const m = (p.media || []).find((x) => String(x.colorHex || '').toUpperCase() === String(color || '').toUpperCase()); const c = p.colors.find((x) => x.hex === color); return m ? (
          <motion.button key="cprev" type="button" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }}
            onClick={() => galleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            aria-label={lang === 'ar' ? 'شوف صور اللون ده' : 'See photos in this colour'}
            className="fixed bottom-[88px] end-3 z-30 w-[72px] overflow-hidden rounded-2xl bg-white shadow-xl ring-2 ring-fg lg:hidden">
            <img src={pickSrc(m, 160)} alt="" className="aspect-[4/5] w-full object-cover" style={{ objectPosition: '50% 30%' }} />
            <span className="block truncate bg-fg px-1 py-0.5 text-center text-[10px] font-bold text-canvas">{c ? tr({ ar: c.name_ar, en: c.name_en }) : ''}</span>
          </motion.button>) : null; })()}
      </AnimatePresence>

      {/* sticky purchase bar */}
      <AnimatePresence>
        {!ctaVisible && (
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 400, damping: 40 }}
            className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-elevated/95 px-4 pt-3 backdrop-blur-md pb-[calc(12px+var(--safe-b))]">
            <div className="flex items-center gap-3 lg:mx-auto lg:max-w-[1100px]">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] text-muted">{tr(p.name)}{size && size !== 'One size' ? ` · ${size}` : ''}</p>
                <Price value={p.price} compareAt={p.compareAt} size="sm" />
              </div>
              <div className="w-[52%] max-w-[240px]"><AddButton size="md" state={addState} disabled={ctaDisabled} onClick={onAdd} label={ctaLabel} /></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="h-24 lg:hidden" />
      <QuickAddSheet slug={store.slug} product={quick} onClose={() => setQuick(null)} />
    </PageTransition>
  );
}
