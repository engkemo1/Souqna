import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { User, Lock, LayoutDashboard, Store, ShoppingBag, Truck, ShieldCheck, Bell, LogOut, KeyRound, BellRing, Volume2, VolumeX, Menu, X } from 'lucide-react';
import { useTheme, DASHBOARD_THEME } from '../../lib/theme.js';
import { ToastProvider, useToast } from '../../components/ui/Toast.jsx';
import Button from '../../components/ui/Button.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import Brand from '../../components/market/Brand.jsx';
import { cx } from '../../components/ui/cx.js';
import { useAppManifest } from '../../lib/pwa.js';
import PageHelp from './PageHelp.jsx';
import { NAV_GROUPS, navSection } from './adminNav.js';
import { adminApi, adminKey, adminSession, setAdminAuthFail, fmtMoney } from './adminApi.js';

/** Who is signed in and what they may open. `perms` is a level per section: none / view / edit. */
const AdminMeContext = createContext(null);
export const useAdminMe = () => useContext(AdminMeContext);
const canOpen = (me, to) => {
  if (!me) return false;
  const sec = navSection(to);
  if (sec === '*') return true;
  if (sec === 'owner') return !!me.canManageStaff;
  return (me.perms?.[sec] || 'none') !== 'none';
};
function useVisibleGroups() {
  const me = useAdminMe();
  return useMemo(() => NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => canOpen(me, n.to)) })).filter((g) => g.items.length), [me]);
}

function Gate({ onAuthed }) {
  const [mode, setMode] = useState('staff'); // staff = username + password, key = the owner's emergency key
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [key, setKey] = useState('');
  const [code, setCode] = useState('');
  const [step2, setStep2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      if (mode === 'staff') {
        const r = await adminApi('/staff/login', { method: 'POST', key: '', session: '', body: { username: user, password: pass } });
        adminKey.set(r.token); adminSession.set(''); onAuthed();
      } else {
        const r = await adminApi('/login', { method: 'POST', key, session: '', body: step2 ? { code } : {} });
        adminKey.set(key); adminSession.set(r.session || ''); onAuthed();
      }
    } catch (x) {
      if (mode === 'key' && x.code === 'totp_required') { setStep2(true); setErr(step2 ? 'اكتب الكود' : ''); }
      else if (x.code === 'bad_code') { setErr(x.message.includes('already') ? 'الكود ده اتستخدم، استنى الكود الجديد' : 'الكود غلط'); setCode(''); }
      else if (x.code === 'bad_credentials') setErr('اسم المستخدم أو الباسورد غلط');
      else setErr(x.status === 401 ? 'المفتاح غلط' : x.status === 429 ? (x.message || 'محاولات كتير، استنى شوية') : x.status === 503 ? 'ADMIN_KEY مش مضبوط على السيرفر' : x.message);
    }
    setBusy(false);
  };
  const staff = mode === 'staff';
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4" dir="rtl">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl border border-line bg-elevated p-7 shadow-soft">
        <div className="mb-6 flex justify-center"><Brand to="/admin" /></div>
        <h1 className="mb-1 text-center text-xl font-bold">لوحة إدارة المنصة</h1>
        <p className="mb-6 text-center text-sm text-muted">{step2 ? 'افتح تطبيق المصادقة واكتب الكود المكوّن من ٦ أرقام' : staff ? 'ادخل باسم المستخدم والباسورد بتوعك' : 'دخول المالك بمفتاح الإدارة'}</p>
        {staff ? (
          <div className="space-y-4">
            <Field label="اسم المستخدم">
              <Input dir="ltr" autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} value={user} onChange={(e) => setUser(e.target.value)} prefix={<User className="h-4 w-4" />} />
            </Field>
            <Field label="الباسورد" error={err}>
              <Input type="password" dir="ltr" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} invalid={!!err} prefix={<Lock className="h-4 w-4" />} />
            </Field>
          </div>
        ) : !step2 ? (
          <Field label="مفتاح الإدارة" error={err}>
            <Input type="password" dir="ltr" autoFocus autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} invalid={!!err} prefix={<KeyRound className="h-4 w-4" />} />
          </Field>
        ) : (
          <Field label="كود التأكيد" error={err}>
            <Input dir="ltr" autoFocus autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} invalid={!!err} prefix={<ShieldCheck className="h-4 w-4" />} />
          </Field>
        )}
        <Button type="submit" full className="mt-5" loading={busy} disabled={staff ? !user || !pass : step2 ? code.length !== 6 : !key}>{step2 ? 'تأكيد' : 'دخول'}</Button>
        {step2 && <button type="button" onClick={() => { setStep2(false); setCode(''); setErr(''); }} className="mt-3 w-full text-center text-sm text-muted hover:text-fg">رجوع</button>}
        {!step2 && <button type="button" onClick={() => { setMode(staff ? 'key' : 'staff'); setErr(''); }} className="mt-4 w-full text-center text-[13px] text-muted hover:text-fg">{staff ? 'دخول المالك بمفتاح الإدارة' : 'رجوع لتسجيل الدخول بالباسورد'}</button>}
      </form>
    </div>
  );
}

/** Polls for new delivery requests: bell counter, toast, optional sound + browser notification. */
function useDeliveryAlerts() {
  const toast = useToast();
  const [counts, setCounts] = useState({ open: 0, ready: 0, services: 0, sourcing: 0, custom: 0, depts: 0, products: 0, wa: 0 });
  const [recent, setRecent] = useState([]);
  const [sound, setSound] = useState(() => { try { return localStorage.getItem('bo.adminSound') !== '0'; } catch { return true; } });
  const since = useRef(null);
  const seenReadyEvents = useRef(new Set());
  const seenDepts = useRef(new Set());
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const beep = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach((d) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.setValueAtTime(0.0001, ctx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 0.15); o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.16); });
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const d = await adminApi(`/notifications${since.current ? `?since=${encodeURIComponent(since.current)}` : ''}`);
        if (stop) return;
        setCounts({ open: d.open, ready: d.ready, services: d.servicesNew, sourcing: d.sourcingNew, custom: d.customNew || 0, depts: d.deptsPending || 0, products: d.productsIssues || 0, wa: d.waUpgradeNew || 0 });
        const freshDepts = (d.deptPendingItems || []).filter((x) => !seenDepts.current.has(x.id));
        (d.deptPendingItems || []).forEach((x) => seenDepts.current.add(x.id));
        const freshStores = since.current ? (d.newStores || []) : [];
        if (since.current && (freshDepts.length || freshStores.length)) {
          for (const x of freshDepts) { toast({ title: `طلب قسم جديد: ${x.name}`, description: 'افتح الأقسام للقبول أو الرفض', tone: 'info', duration: 12000 }); try { if (document.hidden && Notification?.permission === 'granted') new Notification('طلب قسم جديد', { body: x.name }); } catch { /* ignore */ } }
          for (const x of freshStores) { toast({ title: `محل جديد: ${x.name_ar}`, tone: 'info', duration: 12000 }); try { if (document.hidden && Notification?.permission === 'granted') new Notification('محل جديد', { body: x.name_ar }); } catch { /* ignore */ } }
          if (soundRef.current) beep();
        }
        if (since.current && d.waUpgrade?.length) { for (const w of d.waUpgrade.slice().reverse()) { toast({ title: `${w.name} عايز يزوّد حد واتساب`, description: 'افتح واتساب ← إضافة المنتجات بواتساب وكلّمه', tone: 'info', duration: 15000 }); try { if (document.hidden && Notification?.permission === 'granted') new Notification('طلب زيادة حد واتساب', { body: w.name }); } catch { /* ignore */ } } if (soundRef.current) beep(); }
        if (since.current && d.custom?.length) { for (const cr of d.custom.slice().reverse()) toast({ title: `طلب تصميم مخصص من ${cr.name}`, description: cr.number, tone: 'info', duration: 10000 }); if (soundRef.current) beep(); }
        if (since.current && d.sourcing?.length) { for (const sr of d.sourcing.slice().reverse()) toast({ title: `طلب من برّه بنها: ${sr.title}`, description: sr.number, tone: 'info', duration: 10000 }); if (soundRef.current) beep(); }
        if (since.current && d.services?.length) {
          for (const sv of d.services.slice().reverse()) toast({ title: `${sv.type === 'design_banner' ? 'طلب تصميم بنر' : sv.type === 'design_cover' ? 'طلب تصميم غلاف' : 'طلب تصوير جديد'} من ${sv.store_name}`, description: sv.type?.startsWith('design') ? 'عايز يشوف أشكال ويختار' : sv.plan === 'monthly' ? 'اشتراك شهري' : 'مرة واحدة', tone: 'info', duration: 10000 });
          if (soundRef.current) beep();
        }
        if (since.current && d.items.length) {
          setRecent((r) => [...d.items, ...r].slice(0, 15));
          for (const it of d.items.slice().reverse()) {
            const text = it.kind === 'handoff' ? `${it.store_name} حوّل طلب #${it.number} لينا` : `طلب جديد #${it.number} من ${it.store_name} (توصيلنا)`;
            toast({ title: text, description: `نحصّل ${fmtMoney(it.total)}`, tone: "info", duration: 10000 });
            try { if (document.hidden && Notification?.permission === 'granted') new Notification('طلب توصيل جديد 🚚', { body: text }); } catch { /* ignore */ }
          }
          if (soundRef.current) beep();
        }
        const newReadyItems = (d.readyItems || []).filter((it) => {
          const unseen = !seenReadyEvents.current.has(it.event_id);
          seenReadyEvents.current.add(it.event_id);
          return since.current && unseen;
        });
        if (newReadyItems.length) {
          for (const it of newReadyItems.slice().reverse()) {
            const allReady = it.group_ready_count === it.group_count;
            const text = `${it.store_name} جهّز الطلب #${it.number}`;
            const description = it.group_count > 1
              ? (it.route_mode === 'split'
                ? (allReady ? 'محلات المسار جهّزت الطلبات — المسار جاهز للاستلام' : `جاهز ${it.group_ready_count} من ${it.group_count} محلات في المسار`)
                : (allReady ? 'كل محلات السلة جهّزت الطلبات — السلة جاهزة للاستلام' : `جاهز ${it.group_ready_count} من ${it.group_count} محلات — ننتظر الباقي`))
              : 'الطلب جاهز للاستلام من المحل';
            toast({ title: text, description, tone: 'info', duration: 12000 });
            try { if (document.hidden && Notification?.permission === 'granted') new Notification('طلب جاهز للاستلام 🚚', { body: `${text} — ${description}` }); } catch { /* ignore */ }
          }
          if (soundRef.current) beep();
        }
        if (seenReadyEvents.current.size > 1000) seenReadyEvents.current = new Set([...seenReadyEvents.current].slice(-500));
        since.current = d.now;
      } catch { /* ignore transient */ }
    };
    tick();
    const id = setInterval(tick, 20000);
    return () => { stop = true; clearInterval(id); };
  }, [toast, beep]);
  useEffect(() => { document.title = counts.ready ? `(${counts.ready}) إدارة Twist` : 'إدارة Twist'; }, [counts.ready]);
  const toggleSound = () => { const v = !sound; setSound(v); try { localStorage.setItem('bo.adminSound', v ? '1' : '0'); } catch { /* ignore */ } if (v) beep(); };
  const askPermission = () => { try { Notification.requestPermission(); } catch { /* ignore */ } };
  return { counts, recent, sound, toggleSound, askPermission };
}

function Bell_({ alerts }) {
  const [open, setOpen] = useState(false);
  const { counts, recent, sound, toggleSound, askPermission } = alerts;
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="التنبيهات" className="relative grid h-10 w-10 place-items-center rounded-full border border-line bg-elevated hover:bg-fg/[0.05]">
        <Bell className="h-[18px] w-[18px]" />
        {counts.ready > 0 && <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-sale px-1 text-[11px] font-bold text-on-sale">{counts.ready}</span>}
      </button>
      {open && (
        <>
          <button type="button" aria-label="إغلاق" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute end-0 top-12 z-50 w-80 max-w-[85vw] rounded-2xl border border-line bg-elevated p-3 shadow-lift">
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-sm font-semibold">طلبات التوصيل علينا</p>
              <span className="flex gap-1">
                <button type="button" onClick={toggleSound} aria-label="الصوت" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-fg/[0.06]">{sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
                <button type="button" onClick={askPermission} aria-label="إشعارات المتصفح" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-fg/[0.06]"><BellRing className="h-4 w-4" /></button>
              </span>
            </div>
            <p className="px-1 pb-2 text-[13px] text-muted">{counts.ready} جاهز للاستلام · {counts.open} مفتوح</p>
            {recent.length ? recent.map((r, i) => (
              <NavLink key={i} to="/admin/deliveries" onClick={() => setOpen(false)} className="block rounded-xl px-2 py-2 text-sm hover:bg-fg/[0.05]">
                <span className="font-semibold">#{r.number}</span> — {r.store_name} <span className="text-muted">({r.kind === 'handoff' ? 'تحويل' : 'جديد'})</span>
              </NavLink>
            )) : <p className="px-2 py-3 text-sm text-muted">مفيش تنبيهات جديدة من وقت ما فتحت الصفحة.</p>}
          </div>
        </>
      )}
    </div>
  );
}

// Primary items shown in the mobile bottom nav (5 max for clean look)
const MOBILE_NAV_PRIMARY = [
  { to: '/admin', end: true, icon: LayoutDashboard, label: 'الرئيسية' },
  { to: '/admin/orders', icon: ShoppingBag, label: 'الطلبات' },
  { to: '/admin/deliveries', icon: Truck, label: 'التوصيل', badge: 'open' },
  { to: '/admin/stores', icon: Store, label: 'المحلات' },
];

function MobileDrawer({ open, onClose, alerts, onLogout, location }) {
  const groups = useVisibleGroups();
  // Close on route change
  const prevPath = useRef(location.pathname + location.search);
  useEffect(() => {
    const cur = location.pathname + location.search;
    if (open && cur !== prevPath.current) onClose();
    prevPath.current = cur;
  }, [location, open, onClose]);

  return (
    <>
      {/* Backdrop */}
      {open && (
        <button
          type="button"
          aria-label="إغلاق القائمة"
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}
      {/* Drawer panel - in RTL, start-0 = right side, slides from right */}
      <aside
        aria-hidden={!open}
        inert={!open ? '' : undefined}
        className={cx(
          'fixed inset-y-0 start-0 z-50 flex w-[280px] flex-col border-e border-line bg-elevated shadow-sheet transition-transform duration-300 ease-in-out lg:hidden',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
        dir="rtl"
      >
        <div className="flex h-16 items-center justify-between gap-3 border-b border-line px-4">
          <Brand to="/admin" />
          <button
            type="button"
            aria-label="إغلاق"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-fg/[0.06]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="px-5 py-2 text-xs font-medium text-muted">لوحة إدارة المنصة</p>
        <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {groups.map((group) => (
            <section key={group.label}>
              <p className="mb-1.5 px-3 text-[11px] font-bold tracking-wide text-muted">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((n) => {
                  const targetSec = n.to.startsWith('/admin/system') ? (n.to.split('section=')[1] || 'security') : null;
                  const active = targetSec
                    ? location.pathname === '/admin/system' && (new URLSearchParams(location.search).get('section') || 'security') === targetSec
                    : undefined;
                  return (
                    <NavLink key={n.to} to={n.to} end={n.end} title={n.desc} className={({ isActive }) => cx('flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition', (active ?? isActive) ? 'bg-fg text-canvas' : 'text-fg hover:bg-fg/[0.06]')}>
                      <n.icon className="h-[18px] w-[18px]" />{n.label}
                      {n.badge && alerts.counts[n.badge] > 0 && <span className="ms-auto rounded-full bg-sale px-2 text-xs font-bold text-on-sale">{alerts.counts[n.badge]}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <button type="button" onClick={onLogout} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-muted hover:bg-fg/[0.06]">
            <LogOut className="h-[18px] w-[18px]" />خروج
          </button>
        </div>
      </aside>
    </>
  );
}

function Shell({ onLogout }) {
  const alerts = useDeliveryAlerts();
  const me = useAdminMe();
  const groups = useVisibleGroups();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const firstAllowed = groups[0]?.items[0]?.to;
  if (location.pathname.replace(/\/$/, '') === '/admin' && !canOpen(me, '/admin') && firstAllowed) return <Navigate to={firstAllowed} replace />;

  return (
    <div className="min-h-dvh bg-canvas" dir="rtl">
      {/* ── Desktop Sidebar ─────────────────────────── */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-[240px] flex-col border-e border-line bg-elevated p-4 lg:flex">
        <div className="mb-6 px-2 pt-1"><Brand to="/admin" /><p className="mt-1 text-xs font-medium text-muted">{me?.viaKey ? 'لوحة إدارة المنصة' : `أهلًا ${me?.name || ''}`}</p></div>
        <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto pb-3">
          {groups.map((group) => (
            <section key={group.label}>
              <p className="mb-1.5 px-3 text-[11px] font-bold tracking-wide text-muted">{group.label}</p>
              <div className="space-y-1">
                {group.items.map((n) => {
                  const targetSec = n.to.startsWith('/admin/system') ? (n.to.split('section=')[1] || 'security') : null;
                  const active = targetSec
                    ? location.pathname === '/admin/system' && (new URLSearchParams(location.search).get('section') || 'security') === targetSec
                    : undefined;
                  return (
                    <NavLink key={n.to} to={n.to} end={n.end} title={n.desc} className={({ isActive }) => cx('flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition', (active ?? isActive) ? 'bg-fg text-canvas' : 'text-fg hover:bg-fg/[0.06]')}>
                      <n.icon className="h-[18px] w-[18px]" />{n.label}
                      {n.badge && alerts.counts[n.badge] > 0 && <span className="ms-auto rounded-full bg-sale px-2 text-xs font-bold text-on-sale">{alerts.counts[n.badge]}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>
        <button type="button" onClick={onLogout} className="mt-auto flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-muted hover:bg-fg/[0.06]"><LogOut className="h-[18px] w-[18px]" />خروج</button>
      </aside>

      {/* ── Mobile Drawer ───────────────────────────── */}
      <MobileDrawer open={drawerOpen} onClose={closeDrawer} alerts={alerts} onLogout={onLogout} location={location} />

      {/* ── Content Area ────────────────────────────── */}
      <div className="lg:ps-[240px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          {/* Mobile: hamburger + brand */}
          <div className="flex items-center gap-3 lg:hidden">
            <button
              type="button"
              aria-label="القائمة"
              onClick={() => setDrawerOpen(true)}
              className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-elevated hover:bg-fg/[0.05]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Brand to="/admin" />
          </div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2">
            <Bell_ alerts={alerts} />
            <button type="button" onClick={onLogout} aria-label="خروج" className="grid h-10 w-10 place-items-center rounded-full border border-line bg-elevated hover:bg-fg/[0.05] lg:hidden"><LogOut className="h-[18px] w-[18px]" /></button>
          </div>
        </header>
        {/* pb-28 on mobile for bottom nav; lg:pb-12 for desktop */}
        <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8"><PageHelp />{canOpen(me, location.pathname + location.search) ? <Outlet context={alerts} /> : <NoAccess />}</main>
      </div>

      {/* ── Mobile Bottom Nav (5 primary items + menu) ── */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-elevated/95 pb-[var(--safe-b)] backdrop-blur-md lg:hidden" aria-label="التنقل" style={{ direction: 'rtl' }}>
        <ul className="flex h-16">
          {MOBILE_NAV_PRIMARY.filter((n) => canOpen(me, n.to)).map((n) => (
            <li key={n.to} className="flex-1">
              <NavLink to={n.to} end={n.end} className={({ isActive }) => cx('relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-brand' : 'text-muted')}>
                <span className="relative">
                  <n.icon className="h-5 w-5" />
                  {n.badge && alerts.counts[n.badge] > 0 && (
                    <span className="absolute -end-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-sale px-1 text-[10px] font-bold text-on-sale ring-2 ring-elevated">{alerts.counts[n.badge]}</span>
                  )}
                </span>
                {n.label}
              </NavLink>
            </li>
          ))}
          {/* Menu button to open full drawer */}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted"
            >
              <Menu className="h-5 w-5" />
              المزيد
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

function NoAccess() {
  return (
    <div className="mx-auto mt-16 max-w-sm rounded-3xl border border-line bg-elevated p-8 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-fg/[0.06] text-muted"><Lock className="h-6 w-6" /></span>
      <h2 className="mt-4 text-lg font-bold">مفيش عندك صلاحية على القسم ده</h2>
      <p className="mt-1 text-sm text-muted">لو محتاجه، كلّم المسؤول يضيفهولك من «الموظفين والصلاحيات».</p>
    </div>
  );
}

export default function AdminApp() {
  useTheme(DASHBOARD_THEME);
  useAppManifest('/admin-app.webmanifest', 'إدارة Twist');
  const [authed, setAuthed] = useState(() => !!adminKey.get());
  const [me, setMe] = useState(null);
  const [meErr, setMeErr] = useState(0);
  useEffect(() => { setAdminAuthFail(() => { adminKey.set(''); setMe(null); setAuthed(false); }); }, []);
  useEffect(() => {
    if (!authed) { setMe(null); return undefined; }
    let alive = true;
    adminApi('/me').then((m) => { if (alive) setMe(m); }).catch((x) => { if (alive && x.status !== 401) setMeErr((n) => n + 1); });
    return () => { alive = false; };
  }, [authed]);
  const logout = () => { adminKey.set(''); adminSession.set(''); setMe(null); setAuthed(false); };
  return (
    <ToastProvider>
      {!authed ? <Gate onAuthed={() => setAuthed(true)} /> : !me ? <div className="grid min-h-dvh place-items-center bg-canvas text-sm text-muted">{meErr ? <div className="text-center"><p>مقدرتش أحمّل اللوحة.</p><Button className="mt-3" onClick={() => window.location.reload()}>جرّب تاني</Button></div> : 'بحمّل…'}</div> : <AdminMeContext.Provider value={me}><Shell onLogout={logout} /></AdminMeContext.Provider>}
    </ToastProvider>
  );
}
