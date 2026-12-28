import SuggestInput, { saveRecent } from './SuggestInput.jsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Search, Camera, Heart, User, ShoppingBag, Menu, X, Flame, ChevronDown, ArrowLeft } from 'lucide-react';
import { DEPT_BANNERS } from '../../lib/deptBanners.js';
import { useBuyer } from '../../lib/buyer.jsx';
import NotifBell from './NotifBell.jsx';
import { useScrolled, useScrollingDown } from '../../lib/hooks.js';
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

export default function MarketHeader({ bottomNav = true, autoHide = false }) {
  const { t, lang, toggle } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // phones: the search box lives in the sticky header, always visible; pages with their own search bar / flows skip it
  const showBar = !/^\/(search|visual|market-cart|market-checkout|order)/.test(pathname);
  const [query, setQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const scrolled = useScrolled(10);
  const scrollingDown = useScrollingDown(160);
  const me = useBuyer();
  const cart = useMarketCart();
  const { user: owner } = useAuth() || {};
  const ar = lang === 'ar';
  const { count: activeOrders } = useActiveOrders();
  const ordersBadge = activeOrders > 0 ? <span className="ms-1 inline-grid h-5 min-w-5 place-items-center rounded-full bg-sale px-1 text-[11px] font-bold text-white">{activeOrders}</span> : null;
  const { tops, childrenOf } = useDepartments();
  const [openDept, setOpenDept] = useState(null);
  const MAIN = tops.slice(0, 7);
  const MORE = tops.slice(7);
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
    <header className={cx('sticky top-0 z-40 bg-white/95 transition-all duration-300 backdrop-blur-md', autoHide && scrollingDown && !mobileMenuOpen && 'max-md:-translate-y-full', scrolled ? 'shadow-sm border-b border-line' : 'border-b border-line/60')}>
      <div className="container flex h-16 items-center justify-between gap-3 lg:h-[72px]">
        {/* Brand */}
        <Brand className="max-[374px]:[&>img]:h-12 max-[339px]:[&>img]:h-10" />

        <form role="search" onSubmit={(event) => { event.preventDefault(); const value = query.trim(); saveRecent(value); try { document.activeElement?.blur?.(); } catch { /* no focused field */ } navigate(value ? `/search?${new URLSearchParams({ q: value })}` : '/search'); }} className="relative mx-4 hidden max-w-xl flex-1 md:block">
          <Search className="pointer-events-none absolute end-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <SuggestInput value={query} onChange={setQuery} inputProps={{ placeholder: t('search.placeholder'), 'aria-label': t('search.placeholder') }} className="h-11 w-full rounded-full border-0 bg-[#f2f2f2] ps-4 pe-11 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-brand/20" />
        </form>

        {/* Action icons & owner CTA */}
        <nav className="flex items-center sm:gap-2">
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
          <Link to="/favorites" aria-label={t('store.favorites')} title={t('store.favorites')} className={cx('h-10 w-10 place-items-center rounded-full text-fg transition hover:bg-fg/[0.06] sm:grid', showBar ? 'grid' : 'hidden')}>
            <Heart className="h-5 w-5" strokeWidth={1.75} />
          </Link>

          {/* My orders — lives next to the account now, not in the department bar */}
          <Link to="/track" className="relative hidden h-9 items-center rounded-full px-3 text-[13px] font-bold text-[#03244D] transition hover:bg-[#03244D]/[0.06] md:inline-flex">{ar ? 'طلباتي' : 'My orders'}{ordersBadge}</Link>

          {/* Notifications */}
          <NotifBell />

          {/* Account */}
          <Link to="/account" aria-label={t('acc.title')} title={me?.buyer ? me.buyer.name : t('acc.title')} className="relative hidden h-10 w-10 place-items-center rounded-full text-fg transition hover:bg-fg/[0.06] sm:grid">
            <User className="h-5 w-5" strokeWidth={1.75} />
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

      {/* Department bar: big, navy on white, orange only for hover / active / the offers CTA. Each department opens a panel with its sub-departments. */}
      <div className="relative hidden border-t border-line/50 bg-white md:block" onMouseLeave={() => setOpenDept(null)}>
        <div className="container flex items-center gap-1 overflow-visible text-[15px] font-semibold text-[#03244D]">
          <Link to="/stores" className="shrink-0 px-3 py-3 font-bold transition hover:text-[#F8620A]">{t('market.exploreStores')}</Link>
          <a href="/#products" onClick={handleSectionLink('products')} className="shrink-0 px-3 py-3 font-bold transition hover:text-[#F8620A]">{t('market.browseProducts')}</a>
          <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
          {MAIN.map((d) => {
            const active = pathname === deptHref(d.slug);
            const kids = childrenOf(d.slug);
            return (
              <div key={d.slug} className="shrink-0" onMouseEnter={() => setOpenDept(kids.length ? d.slug : null)} onFocus={() => setOpenDept(kids.length ? d.slug : null)}>
                <Link to={deptHref(d.slug)} aria-current={active ? 'page' : undefined} aria-expanded={kids.length ? openDept === d.slug : undefined} className={cx('relative inline-flex items-center gap-1 px-3 py-3 transition hover:text-[#F8620A]', (active || openDept === d.slug) && 'text-[#F8620A]')}>
                  {deptName(d, lang)}
                  {kids.length > 0 && <ChevronDown className={cx('h-3.5 w-3.5 transition', openDept === d.slug && 'rotate-180')} aria-hidden="true" />}
                  <span className={cx('absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#F8620A] transition', active || openDept === d.slug ? 'opacity-100' : 'opacity-0')} />
                </Link>
              </div>
            );
          })}
          {MORE.length > 0 && (
            <div className="shrink-0" onMouseEnter={() => setOpenDept('__more')} onFocus={() => setOpenDept('__more')}>
              <button type="button" aria-expanded={openDept === '__more'} onClick={() => setOpenDept(openDept === '__more' ? null : '__more')} className={cx('relative inline-flex items-center gap-1 px-3 py-3 transition hover:text-[#F8620A]', openDept === '__more' && 'text-[#F8620A]')}>
                {ar ? 'المزيد' : 'More'}<ChevronDown className={cx('h-3.5 w-3.5 transition', openDept === '__more' && 'rotate-180')} aria-hidden="true" />
                <span className={cx('absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#F8620A] transition', openDept === '__more' ? 'opacity-100' : 'opacity-0')} />
              </button>
            </div>
          )}
          <Link to="/search?sale=1" className="ms-auto inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F8620A] px-4 py-2 text-sm font-bold text-white shadow-[0_8px_18px_-10px_rgba(248,98,10,.9)] transition hover:brightness-110"><Flame className="h-4 w-4" />{ar ? 'العروض' : 'Deals'}</Link>
        </div>

        {openDept && (() => {
          const more = openDept === '__more';
          const d = more ? null : tops.find((x) => x.slug === openDept);
          const items = more ? MORE : childrenOf(openDept);
          if (!items.length) return null;
          return (
            <div className="absolute inset-x-0 top-full z-50 border-t border-line bg-white shadow-[0_24px_40px_-24px_rgba(3,36,77,.45)]">
              <div className="container grid grid-cols-[1fr_420px] items-start gap-8 py-6">
                <div>
                  {d && <Link to={deptHref(d.slug)} onClick={() => setOpenDept(null)} className="mb-3 inline-flex items-center gap-1.5 text-sm font-bold text-[#F8620A] hover:underline">{ar ? `كل ${deptName(d, lang)}` : `All ${deptName(d, lang)}`}<ArrowLeft className="h-4 w-4 ltr:rotate-180" aria-hidden="true" /></Link>}
                  <div className="grid grid-cols-3 gap-x-6 gap-y-1 lg:grid-cols-4">
                    {items.map((c) => <Link key={c.slug} to={deptHref(c.slug)} onClick={() => setOpenDept(null)} className="rounded-lg px-3 py-2 text-[15px] font-medium text-[#03244D] transition hover:bg-[#EAF0F8] hover:text-[#F8620A]">{deptName(c, lang)}</Link>)}
                  </div>
                </div>
                {d && DEPT_BANNERS[d.slug] ? (
                  <Link to={deptHref(d.slug)} onClick={() => setOpenDept(null)} className="block overflow-hidden rounded-2xl ring-1 ring-black/5" aria-label={deptName(d, lang)}>
                    <img src={DEPT_BANNERS[d.slug]} alt="" width="1584" height="672" loading="lazy" decoding="async" className="aspect-[1584/672] w-full" />
                  </Link>
                ) : <span />}
              </div>
            </div>
          );
        })()}
      </div>

      {mobileMenuOpen && <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto border-t border-line bg-white shadow-lg md:hidden">
        <div className="container grid gap-4 py-4">
          {/* what shoppers came for first: the sections, then their own stuff, then the rest */}
          <div className="grid grid-cols-3 gap-2">
            {TOP_CATEGORIES.map((cat) => <Link key={cat.slug} to={cat.href} onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-line px-2 py-3 text-center text-[13px] font-bold text-[#03244D] active:bg-secondary">{cat.text}</Link>)}
            <Link to="/search?sale=1" onClick={() => setMobileMenuOpen(false)} className="col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F8620A] px-3 py-3 text-sm font-bold text-white"><Flame className="h-4 w-4" />{ar ? 'العروض' : 'Deals'}</Link>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Link to="/track" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-secondary px-2 py-2.5 text-center text-sm font-semibold">{ar ? 'طلباتي' : 'Orders'}{ordersBadge}</Link>
            <Link to="/favorites" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-secondary px-2 py-2.5 text-center text-sm font-semibold">{t('store.favorites')}</Link>
            <Link to="/account" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-secondary px-2 py-2.5 text-center text-sm font-semibold">{t('acc.title')}</Link>
          </div>
          <Link to="/stores" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-btn px-4 py-3 text-center text-sm font-bold text-on-btn">{t('market.exploreStores')}</Link>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-line pt-3 text-sm font-medium text-muted">
            <Link to="/about" onClick={() => setMobileMenuOpen(false)}>{ar ? 'من نحن' : 'About us'}</Link>
            <Link to="/join" onClick={() => setMobileMenuOpen(false)}>{t('market.openStore')}</Link>
            <Link to={owner ? '/dashboard' : '/login'} onClick={() => setMobileMenuOpen(false)}>{owner ? (ar ? 'لوحة المحل' : 'Dashboard') : (ar ? 'دخول المحلات' : 'Store login')}</Link>
            <button type="button" onClick={() => { toggle(); setMobileMenuOpen(false); }}>{lang === 'ar' ? 'English' : 'العربية'}</button>
          </div>
        </div>
      </div>}
    </header>
    {!/^\/(track|order|market-checkout)/.test(pathname) && <ActiveOrdersStrip />}
    {bottomNav && <MobileBottomNav />}
    </>
  );
}
