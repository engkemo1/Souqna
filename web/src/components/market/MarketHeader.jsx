import SuggestInput, { saveRecent } from './SuggestInput.jsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Search, Camera, Heart, User, ShoppingBag, Menu, X, Flame } from 'lucide-react';
import { useBuyer } from '../../lib/buyer.jsx';
import { useScrolled } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import Brand from './Brand.jsx';
import MobileBottomNav from './MobileBottomNav.jsx';
import ActiveOrdersStrip from './ActiveOrdersStrip.jsx';
import { useActiveOrders } from '../../lib/activeOrders.js';
import { cx } from '../ui/cx.js';
import { useMarketCart } from '../../lib/cart.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { useDepartments } from '../../lib/departments.js';
import { deptHref, deptName } from './CategoryCards.jsx';

export default function MarketHeader() {
  const { t, lang, toggle } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // phones: the search box lives in the sticky header, always visible; pages with their own search bar / flows skip it
  const showBar = !/^\/(search|visual|market-cart|market-checkout|order)/.test(pathname);
  const [query, setQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const scrolled = useScrolled(10);
  const me = useBuyer();
  const cart = useMarketCart();
  const { user: owner } = useAuth() || {};
  const ar = lang === 'ar';
  const { count: activeOrders } = useActiveOrders();
  const ordersBadge = activeOrders > 0 ? <span className="ms-1 inline-grid h-5 min-w-5 place-items-center rounded-full bg-sale px-1 text-[11px] font-bold text-white">{activeOrders}</span> : null;
  const { tops } = useDepartments();
  const TOP_CATEGORIES = tops.slice(0, 9).map((d) => ({ slug: d.slug, text: deptName(d, lang), href: deptHref(d.slug) })); // from the department tree, never hard-coded
  const handleSectionLink = (id) => (event) => {
    setMobileMenuOpen(false);
    if (window.location.pathname !== '/') return;
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    window.history.replaceState(null, '', `/#${id}`);
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
    <header className={cx('sticky top-0 z-40 bg-white/95 transition-all duration-300 backdrop-blur-md', scrolled ? 'shadow-sm border-b border-line' : 'border-b border-line/60')}>
      <div className="container flex h-16 items-center justify-between gap-3 lg:h-[72px]">
        {/* Brand */}
        <Brand />

        <form role="search" onSubmit={(event) => { event.preventDefault(); const value = query.trim(); saveRecent(value); navigate(value ? `/search?${new URLSearchParams({ q: value })}` : '/search'); }} className="relative mx-4 hidden max-w-xl flex-1 md:block">
          <Search className="pointer-events-none absolute end-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <SuggestInput value={query} onChange={setQuery} inputProps={{ placeholder: t('search.placeholder'), 'aria-label': t('search.placeholder') }} className="h-11 w-full rounded-full border-0 bg-[#f2f2f2] ps-4 pe-11 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-brand/20" />
        </form>

        {/* Action icons & owner CTA */}
        <nav className="flex items-center gap-1 sm:gap-2">
          <button type="button" onClick={() => setMobileMenuOpen((open) => !open)} aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? (lang === 'ar' ? 'إغلاق القائمة' : 'Close menu') : (lang === 'ar' ? 'فتح القائمة' : 'Open menu')} className="grid h-10 w-10 place-items-center rounded-full text-fg transition hover:bg-fg/[0.06] md:hidden">
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Cart */}
          <Link to="/market-cart" aria-label={t('cart.title')} title={t('cart.title')} data-cart-target className="relative grid h-10 w-10 place-items-center rounded-full text-fg transition hover:bg-fg/[0.06]">
            <ShoppingBag className="h-5 w-5" strokeWidth={1.75} />
            {cart.count > 0 && <span className="absolute end-0 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent tabular">{cart.count > 99 ? '99+' : cart.count}</span>}
          </Link>

          {/* Search */}
          <Link to="/search" aria-label={t('search.open')} className={cx('grid h-10 w-10 place-items-center rounded-full text-fg transition hover:bg-fg/[0.06] md:hidden', showBar && 'hidden')}>
            <Search className="h-5 w-5" strokeWidth={1.75} />
          </Link>

          {/* Wishlist / Heart */}
          <Link to="/favorites" aria-label={t('store.favorites')} title={t('store.favorites')} className="hidden h-10 w-10 place-items-center rounded-full text-fg transition hover:bg-fg/[0.06] sm:grid">
            <Heart className="h-5 w-5" strokeWidth={1.75} />
          </Link>

          {/* Account */}
          <Link to="/account" aria-label={t('acc.title')} title={me?.buyer ? me.buyer.name : t('acc.title')} className="relative hidden h-10 w-10 place-items-center rounded-full text-fg transition hover:bg-fg/[0.06] sm:grid">
            <User className="h-5 w-5" strokeWidth={1.75} />
            {me?.unread > 0 && <span className="absolute end-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-sale ring-2 ring-canvas" />}
          </Link>

          {/* Language selector */}
          <button type="button" onClick={toggle} className="hidden h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-semibold text-fg/80 transition hover:bg-fg/[0.06] active:scale-95 sm:inline-flex">
            <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
          </button>

          {/* Store owners: sign in / open the dashboard */}
          <Link to={owner ? '/dashboard' : '/login'} className="hidden sm:inline-flex h-9 items-center rounded-full border border-line px-3 text-xs font-semibold text-fg transition hover:bg-fg/[0.06]">{owner ? (ar ? 'لوحة المحل' : 'Dashboard') : (ar ? 'دخول المحلات' : 'Store login')}</Link>

        </nav>
      </div>

      {/* Phones: a pinned search bar under the top row. Tapping it opens the search page (full-screen suggestions, keyboard ready), so nothing ever resizes or jumps inside the header. */}
      {showBar && (
        <div className="container relative pb-3 md:hidden">
          <Link to="/search" aria-label={t('search.placeholder')} className="flex h-12 w-full items-center gap-3 rounded-2xl border border-[#03244D]/15 bg-white ps-1.5 pe-14 shadow-[0_8px_20px_-12px_rgba(3,36,77,.45)] transition active:scale-[.99]">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#03244D] text-white"><Search className="h-[18px] w-[18px]" aria-hidden="true" /></span>
            <span className="truncate text-[14.5px] font-medium text-[#6b7587]">{ar ? 'ابحث عن فستان، كوتشي… أو ارفع صورة' : 'Search dress, sneakers… or upload a photo'}</span>
          </Link>
          <Link to="/visual" aria-label={ar ? 'البحث بصورة' : 'Search by photo'} className="absolute end-[22px] top-[calc(50%-6px)] grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl bg-[#FFF3EB] text-[#F8620A] transition active:scale-95"><Camera className="h-[18px] w-[18px]" /></Link>
        </div>
      )}

      {/* Secondary Categories Nav */}
      <div className="hidden border-t border-line/40 bg-white/70 py-2 md:block">
        <div className="container flex items-center justify-start gap-6 overflow-x-auto px-2 text-[13px] font-medium text-fg/80 scrollbar-none 2xl:justify-center sm:gap-8">
          <Link to="/stores" className="shrink-0 font-bold text-brand transition hover:text-brand/80">{t('market.exploreStores')}</Link>
          <a href="/#products" onClick={handleSectionLink('products')} className="shrink-0 font-bold text-fg transition hover:text-brand">{t('market.browseProducts')}</a>
          <Link to="/track" className="shrink-0 font-bold text-fg transition hover:text-brand">{ar ? 'طلباتي' : 'My orders'}{ordersBadge}</Link>
          {TOP_CATEGORIES.map((cat) => (
            <Link key={cat.slug} to={cat.href} className="shrink-0 transition hover:text-brand hover:font-semibold">
              {cat.text}
            </Link>
          ))}
          <Link to="/search?sale=1" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#EAF0F8] px-3 py-1.5 font-bold text-brand transition hover:bg-btn hover:text-white"><Flame className="h-4 w-4" />{lang === 'ar' ? 'عروض بنها' : 'Banha deals'}</Link>
        </div>
      </div>

      {mobileMenuOpen && <div className="border-t border-line bg-white shadow-lg md:hidden">
        <div className="container grid gap-2 py-4">
          <Link to="/stores" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-btn px-4 py-3 text-center text-sm font-bold text-on-btn">{t('market.exploreStores')}</Link>
          <a href="/#products" onClick={handleSectionLink('products')} className="rounded-xl border border-line px-4 py-3 text-center text-sm font-bold text-fg">{t('market.browseProducts')}</a>
          <Link to="/track" onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-line px-4 py-3 text-center text-sm font-bold text-fg">{ar ? 'طلباتي' : 'My orders'}{ordersBadge}</Link>
          <Link to="/join" onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-line px-4 py-3 text-center text-sm font-bold text-fg">{t('market.openStore')}</Link>
          <Link to={owner ? '/dashboard' : '/login'} onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-secondary px-4 py-3 text-center text-sm font-bold text-brand">{owner ? (ar ? 'لوحة المحل' : 'Dashboard') : (ar ? 'تسجيل دخول المحل' : 'Store login')}</Link>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Link to="/favorites" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-secondary px-3 py-2.5 text-center text-sm font-medium">{t('store.favorites')}</Link>
            <Link to="/account" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-secondary px-3 py-2.5 text-center text-sm font-medium">{t('acc.title')}</Link>
          </div>
          <button type="button" onClick={() => { toggle(); setMobileMenuOpen(false); }} className="rounded-xl px-3 py-2.5 text-center text-sm font-medium text-muted">{lang === 'ar' ? 'English' : 'العربية'}</button>
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            {TOP_CATEGORIES.map((cat) => <Link key={cat.slug} to={cat.href} onClick={() => setMobileMenuOpen(false)} className="rounded-full border border-line px-3 py-2 text-xs font-medium">{cat.text}</Link>)}
          </div>
        </div>
      </div>}
    </header>
    {!/^\/(track|order|market-checkout)/.test(pathname) && <ActiveOrdersStrip />}
    <MobileBottomNav />
    </>
  );
}
