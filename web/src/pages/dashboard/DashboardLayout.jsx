import { useEffect, useRef } from 'react';
import { api } from '../../lib/api.js';
import { isWaiting } from '../../lib/storeJoin.js';
import WaitingRoom from './WaitingRoom.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard, ShoppingBag, Package, Users, BarChart3, TicketPercent, Percent, Images, FolderTree, Palette, Wand2, Settings, LogOut, ExternalLink, QrCode, Plus, Menu, Camera, Star, ScanBarcode, UserCog, Wallet, PackageSearch, MessageSquareText } from 'lucide-react';
import { useQuickAdd } from '../../lib/useQuickAdd.js';
import { useAuth } from '../../lib/auth.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { invalidate, useApi } from '../../lib/hooks.js';
import { useTheme, DASHBOARD_THEME } from '../../lib/theme.js';
import { BrandMark } from '../../components/market/Brand.jsx';
import { StoreLogo } from '../../components/store/StoreChrome.jsx';
import LangToggle from '../../components/LangToggle.jsx';
import { StoreQrButton } from '../../components/dash/QrShare.jsx';
import ForcedPasswordChangeModal from '../../components/auth/ForcedPasswordChangeModal.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { cx } from '../../components/ui/cx.js';
import { MessageCircleQuestion } from 'lucide-react';

export function useNav() {
  const { t, isRtl } = useI18n();
  const { data: info } = useApi('/owner/store');
  const { user } = useAuth();
  const perm = user?.staffPerm || null; // null = the store owner
  const groups = [
    { group: null, items: [
      { to: '/dashboard', end: true, icon: LayoutDashboard, label: t('dash.overview') },
      ...(info?.features?.pos ? [{ to: '/pos', icon: ScanBarcode, label: isRtl ? 'الكاشير' : 'Cashier' }] : []),
      { to: '/dashboard/orders', icon: ShoppingBag, label: t('dash.orders'), badge: 'pending' },
      { to: '/dashboard/products', icon: Package, label: t('dash.products') },
      { to: '/dashboard/restock', icon: PackageSearch, label: isRtl ? 'النواقص' : 'Restock', hint: isRtl ? 'خلص أو قرّب، وهات كام' : 'Out or running low' },
      { to: '/dashboard/money', icon: Wallet, label: isRtl ? 'حسابي مع تويست' : 'My account with Twist', hint: isRtl ? 'المبيعات والعمولة والصافي' : 'Sales, commission and net' },
      { to: '/dashboard/analytics', icon: BarChart3, label: t('dash.analytics') },
    ] },
    { group: isRtl ? 'العملاء' : 'Customers', items: [
      { to: '/dashboard/customers', icon: Users, label: t('dash.customers') },
      { to: '/dashboard/reviews', icon: Star, label: t('dash.reviews') },
      { to: '/dashboard/questions', icon: MessageCircleQuestion, label: isRtl ? 'أسئلة العملاء' : 'Questions', hint: isRtl ? 'سألوا تحت منتج ومستنيين ردك' : 'Asked under a product' },
      { to: '/dashboard/messages', icon: MessageSquareText, label: isRtl ? 'الرسايل الجاهزة' : 'Ready messages', hint: isRtl ? 'واتساب ورد التقييمات بكلامك' : 'WhatsApp and review replies' },
    ] },
    { group: t('dash.manage'), items: [
      { to: '/dashboard/promotions', icon: Percent, label: isRtl ? 'العروض والخصومات' : 'Offers & Discounts' },
      { to: '/dashboard/offers', icon: TicketPercent, label: isRtl ? 'الكوبونات' : 'Coupons' },
      { to: '/dashboard/banners', icon: Images, label: t('dash.banners') },
      ...(info?.features?.stories ? [{ to: '/dashboard/stories', icon: Camera, label: isRtl ? 'الستوري' : 'Stories' }] : []),
      { to: '/dashboard/categories', icon: FolderTree, label: t('dash.categories') },
      { to: '/dashboard/services', icon: Camera, label: t('dash.services') },
    ] },
    { group: t('dash.store'), items: [
      { to: '/dashboard/design', icon: Wand2, label: t('dash.design') },
      { to: '/dashboard/theme', icon: Palette, label: t('dash.theme') },
      { to: '/dashboard/settings', icon: Settings, label: t('dash.settings') },
      ...(perm ? [] : [{ to: '/dashboard/staff', icon: UserCog, label: isRtl ? 'الموظفين' : 'Staff' }]),
    ] },
  ];
  // A staff account only sees what its role can open.
  const ALLOWED = { orders: ['/dashboard/orders', '/dashboard/customers', '/dashboard/reviews', '/dashboard/questions'], catalog: ['/dashboard/products', '/dashboard/restock', '/dashboard/categories', '/dashboard/questions'] };
  if (!perm || perm === 'manager') return groups;
  return groups.map((g) => ({ ...g, items: g.items.filter((it) => ALLOWED[perm].includes(it.to)) })).filter((g) => g.items.length);
}

function Sidebar({ pending }) {
  const { t, tr } = useI18n();
  const { store, user, logout } = useAuth();
  const nav = useNav();
  return (
    <aside className="fixed inset-y-0 start-0 z-30 hidden w-[76px] flex-col border-e border-line bg-elevated md:flex lg:w-[264px]">
      <div className="flex h-[72px] items-center gap-2.5 px-5 lg:px-6">
        <BrandMark className="h-8 w-auto" />
        <span className="hidden min-w-0 lg:block"><span className="block truncate font-display text-xl font-bold">{t('app.name')}</span><span className="mt-0.5 block truncate text-[10px] font-semibold text-muted">{t('app.tagline')}</span></span>
      </div>
      <div className="mx-3 mb-3 hidden rounded-2xl border border-line bg-surface p-3 lg:block">
        <div className="flex items-center gap-3">
          <StoreLogo store={store} size={40} className="h-10 w-10" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{tr(store.name)}</p>
            <span className="flex items-center gap-3"><a href={`/s/${store.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">{t('dash.viewStore')}<ExternalLink className="h-3 w-3" /></a><StoreQrButton store={store} className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"><QrCode className="h-3 w-3" />QR</StoreQrButton></span>
          </div>
        </div>
      </div>
      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        {nav.map((g, gi) => (
          <div key={gi} className={cx(gi > 0 && 'mt-5')}>
            {g.group && <p className="mb-1.5 hidden px-3 text-xs font-semibold uppercase tracking-wider text-muted lg:block">{g.group}</p>}
            {gi > 0 && <div className="mx-3 mb-3 h-px bg-line lg:hidden" />}
            <ul className="space-y-0.5">
              {g.items.map((it) => (
                <li key={it.to}>
                  <NavLink to={it.to} end={it.end} title={it.label}
                    className={({ isActive }) => cx('group relative flex h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] font-medium transition',
                      'justify-center lg:justify-start', isActive ? 'text-fg' : 'text-muted hover:bg-fg/[0.04] hover:text-fg')}>
                    {({ isActive }) => (
                      <>
                        {isActive && <motion.span layoutId="side-active" className="absolute inset-0 rounded-xl bg-fg/[0.06]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                        <it.icon className="relative h-5 w-5 shrink-0" strokeWidth={isActive ? 2.1 : 1.75} />
                        <span className="relative hidden lg:block">{it.label}</span>
                        {it.badge === 'pending' && pending > 0 && (
                          <span className="relative ms-auto hidden h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold text-on-accent lg:grid">{pending}</span>
                        )}
                        {it.badge === 'pending' && pending > 0 && <span className="absolute end-2.5 top-2.5 h-2 w-2 rounded-full bg-accent ring-2 ring-elevated lg:hidden" />}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2 lg:px-1">
          <div className="hidden min-w-0 flex-1 lg:block">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <div className="flex flex-col items-center gap-1 lg:flex-row">
            <LangToggle compact />
            <button type="button" onClick={logout} title={t('auth.logout')} aria-label={t('auth.logout')} className="grid h-11 w-11 place-items-center rounded-full text-muted transition hover:bg-fg/[0.06] hover:text-sale"><LogOut className="h-[18px] w-[18px] rtl:-scale-x-100" /></button>
          </div>
        </div>
      </div>
    </aside>
  );
}

function MobileTop() {
  const { store } = useAuth();
  const { t, tr, lang } = useI18n();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-elevated/90 px-4 backdrop-blur-md md:hidden">
      <Link to="/dashboard" className="flex min-w-0 items-center gap-2.5">
        <StoreLogo store={store} size={32} className="h-8 w-8" />
        <span className="truncate text-base font-semibold">{tr(store.name)}</span>
      </Link>
      <div className="flex items-center">
        <LangToggle stacked />
        <StoreQrButton store={store} className="flex h-12 min-w-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[10px] font-semibold leading-none text-fg/80 hover:bg-fg/[0.06] active:scale-95"><QrCode className="h-5 w-5" /><span>{lang === 'ar' ? 'كود QR' : 'QR code'}</span></StoreQrButton>
        <a href={`/s/${store.slug}`} target="_blank" rel="noreferrer" aria-label={t('dash.viewStore')} className="flex h-12 min-w-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[10px] font-semibold leading-none text-fg/80 hover:bg-fg/[0.06] active:scale-95"><ExternalLink className="h-5 w-5" /><span>{lang === 'ar' ? 'متجرك' : 'My store'}</span></a>
      </div>
    </header>
  );
}

function MobileNav({ pending }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const perm = user?.staffPerm;
  const quick = useQuickAdd(perm !== 'orders'); // orders staff do not add products
  const items = [
    { to: '/dashboard', end: true, icon: LayoutDashboard, label: t('dash.overview') },
    { to: '/dashboard/orders', icon: ShoppingBag, label: t('dash.orders'), n: pending },
    { fab: true },
    { to: '/dashboard/products', icon: Package, label: t('dash.products') },
    { to: '/dashboard/more', icon: Menu, label: t('dash.more') },
  ].filter((it) => (perm === 'orders' ? ['/dashboard/orders', '/dashboard/more'].includes(it.to) : perm === 'catalog' ? it.fab || ['/dashboard/products', '/dashboard/more'].includes(it.to) : true));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-elevated/95 backdrop-blur-md pb-safe md:hidden" aria-label="Dashboard">
      <ul className="grid h-16" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it, i) => it.fab ? (
          <li key="fab" className="grid place-items-center">
            <Link to={quick ? '/dashboard/products/quick' : '/dashboard/products/new'} aria-label={t('dash.addProduct')} className="-mt-6 grid h-14 w-14 place-items-center rounded-2xl bg-primary text-on-primary shadow-lift ring-4 ring-canvas transition active:scale-90">
              <Plus className="h-6 w-6" strokeWidth={2.5} />
            </Link>
          </li>
        ) : (
          <li key={i}>
            <NavLink to={it.to} end={it.end} className={({ isActive }) => cx('relative flex h-full flex-col items-center justify-center gap-1 text-xs font-medium', isActive ? 'text-fg' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="dash-bn" className="absolute top-0 h-0.5 w-10 rounded-full bg-primary" />}
                  <span className="relative"><it.icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.2 : 1.75} />
                    {it.n > 0 && <span className="absolute -end-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent ring-2 ring-elevated">{it.n}</span>}
                  </span>
                  {it.label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Notices the answer to the join request while the page is open: the dashboard opens by itself when the shop is approved. */
function useApprovalWatch() {
  const { store, refreshSession } = useAuth();
  const toast = useToast();
  const status = store?.status;
  const prev = useRef(status);
  const waiting = isWaiting(store);
  useEffect(() => {
    if (!waiting) return undefined;
    const look = () => { if (document.visibilityState !== 'hidden') refreshSession(); };
    const id = setInterval(look, 30000);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', look); };
  }, [waiting, refreshSession]);
  useEffect(() => {
    if (['pending', 'rejected'].includes(prev.current) && status === 'active') {
      invalidate('/owner');
      toast({ title: 'محلك اتفعّل 🎉', description: 'لوحة محلك اتفتحت. ابدأ بإضافة أول منتج.', duration: 10000, tone: 'success' });
    }
    prev.current = status;
  }, [status, toast]);
}

/** Only the Twist team sees this: a shop opened from the admin before it was approved. */
function TeamBanner() {
  const { store } = useAuth();
  if (!isWaiting(store)) return null;
  return (
    <div role="status" className="bg-[#FFF1E6] px-4 py-3 text-center text-sm font-semibold text-[#9A3412]">
      المحل ده لسه متوافقش عليه. انت داخل من الأدمن وتقدر تجهّزه، وصاحبه مش هيقدر يضيف غير بعد الموافقة. <a href="/admin/applications" className="underline">طلبات الانضمام</a>
    </div>
  );
}

export default function DashboardLayout() {
  const { user, store, ready, offline, refreshSession } = useAuth();
  const { pathname, search } = useLocation();
  const { t } = useI18n();
  useTheme(DASHBOARD_THEME);
  const navGroups = useNav();
  const waiting = isWaiting(store) && !user?.adminVisit;
  useApprovalWatch();
  const { data: counts } = useApi(user && !waiting && user.staffPerm !== 'catalog' ? `/owner/orders?limit=1&_=${pathname.startsWith('/dashboard/orders') ? 'o' : 'x'}` : null);
  const pending = counts?.counts?.pending || 0;

  useEffect(() => { document.title = `${t('dash.overview')} · ${t('app.name')}`; }, [t]);

  // New-order alerts: poll the store's feed, beep and toast for orders that arrive after the page opened.
  const toast = useToast();
  useEffect(() => {
    if (!user || !store || waiting) return undefined;
    let since = null;
    let alive = true;
    const beep = () => {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.25);
      } catch { /* audio may be blocked until the first click */ }
    };
    const tick = async () => {
      try {
        const d = await api(`/owner/notifications${since ? `?since=${encodeURIComponent(since)}` : ''}`);
        if (!alive) return;
        if (since && d.newOrders?.length) {
          beep();
          d.newOrders.slice(0, 3).forEach((o) => toast({ title: `طلب جديد ${o.number}`, description: `${o.customer_name} · ${o.city || ''} · ${o.total} ج.م`, duration: 6000 }));
        }
        since = d.now;
      } catch { /* network hiccup: try again next tick */ }
    };
    tick();
    const id = setInterval(tick, 20000);
    return () => { alive = false; clearInterval(id); };
  }, [user, store, toast, waiting]);
  useEffect(() => {
    document.documentElement.style.setProperty('--toast-offset', 'calc(var(--bottom-nav-h) + 16px)');
    return () => document.documentElement.style.removeProperty('--toast-offset');
  }, []);

  if (!ready) return <div className="grid min-h-dvh place-items-center"><Skeleton className="h-10 w-40" /></div>;
  if (offline && !user) return <div className="grid min-h-dvh place-items-center px-5"><ErrorState error={{ code: 'network' }} onRetry={refreshSession} /></div>;
  if (!user || !store) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  // Not approved yet: the request page only, whatever address was opened. Nothing can be added until the team says yes.
  if (waiting) return <><WaitingRoom /><ForcedPasswordChangeModal /></>;
  // A staff account is sent home from any page its role cannot open (the server refuses the data anyway).
  if (user.staffPerm === 'orders' || user.staffPerm === 'catalog') {
    const ok = navGroups.flatMap((g) => g.items).map((it) => it.to).concat('/dashboard/more');
    if (!ok.some((to) => pathname === to || pathname.startsWith(`${to}/`))) return <Navigate to={user.staffPerm === 'orders' ? '/dashboard/orders' : '/dashboard/products'} replace />;
  }
  if (user.staffPerm && pathname.startsWith('/dashboard/staff')) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-dvh bg-canvas">
      <Sidebar pending={pending} />
      <MobileTop />
      <div className="md:ps-[76px] lg:ps-[264px]">
        <TeamBanner />
        {user.role === 'demo' && (
          <div role="status" className="bg-btn px-4 py-2 text-center text-sm font-semibold text-on-btn">{t('dash.demoBanner')}</div>
        )}
        <main className="mx-auto w-full max-w-[1400px] px-4 pb-[calc(96px+var(--safe-b))] pt-5 sm:px-6 md:pb-12 md:pt-8 lg:px-8 xl:px-10">
          <Outlet />
        </main>
      </div>
      <ForcedPasswordChangeModal />
      <MobileNav pending={pending} />
    </div>
  );
}
