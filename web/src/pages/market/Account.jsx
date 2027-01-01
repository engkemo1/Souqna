import { ageLabel } from '../../lib/childSize.js';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { User, LogOut, Package, Ticket, Bell, Shirt, ShoppingBag, Sparkles, BellRing, BellOff, ShieldCheck, Heart, MapPin, LifeBuoy, Download, Trash2, Plus, Users, Phone } from 'lucide-react';
import { useReferralOn } from '../../components/market/InviteStrip.jsx';
import CreditsCard from '../../components/market/CreditsCard.jsx';
import { api, buyerTokenStore } from '../../lib/api.js';
import { useApi, invalidate } from '../../lib/hooks.js';
import { useTitle } from '../../lib/useTitle.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useBuyer } from '../../lib/buyer.jsx';
import { useBuyerPush } from '../../lib/pwa.js';
import { useMarketCart } from '../../lib/cart.jsx';
import { formatMoney } from '../../lib/format.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { Field, Input, Select, Textarea } from '../../components/ui/Field.jsx';
import AreaCombobox from '../../components/market/AreaCombobox.jsx';
import { GOVERNORATES } from '@souqna/shared';
import { followGov, govCodesOfArea, GOV_CODE_BY_AR } from '../../lib/egyptAreas.js';
import { areasFor, isBanhaVillage } from '../../lib/shipTo.js';
import { EmptyState, errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { SALES_WHATSAPP } from '../../config/contact.js';
import { cx } from '../../components/ui/cx.js';
import WhatsAppSignIn from '../../components/market/WhatsAppSignIn.jsx';
import BuyAgain from '../../components/market/BuyAgain.jsx';
import GoogleSignIn from '../../components/market/GoogleSignIn.jsx';
import { typePhone } from '../../lib/phone.js';

function Shell({ children }) {
  return <div className="min-h-dvh bg-canvas"><MarketHeader /><main className="container max-w-2xl pb-24 pt-5 sm:pt-10 lg:max-w-5xl">{children}</main></div>;
}

function AuthForm() {
  const { t, lang } = useI18n();
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const { login, register } = useBuyer();
  const [mode, setMode] = useState('login');
  const { data: otp } = useApi('/buyer/otp/available');
  const [usePassword, setUsePassword] = useState(false);
  const viaWa = otp?.whatsapp && !usePassword;
  const [f, setF] = useState({ name: '', phone: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({}); const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({}); setMsg('');
    try { await (mode === 'login' ? login({ phone: f.phone, password: f.password }) : register(f)); }
    catch (x) { setErrors(fieldErrors(t, x)); setMsg(x.code === 'invalid_credentials' ? t('acc.badLogin') : errorMessage(t, x)); }
    setBusy(false);
  };
  const perks = [[Package, L('تابع طلباتك', 'Track orders')], [Ticket, L('كوبونات ورصيد', 'Coupons & credit')], [BellRing, L('تنبيهات الأسعار', 'Price alerts')]];
  return (
    <div className="min-h-dvh bg-canvas bg-[radial-gradient(70%_36%_at_50%_0%,#FFE6D3_0%,transparent_72%)]">
      <MarketHeader />
      <main className="container max-w-md pb-20 pt-8 sm:pt-12">
        <div className="text-center">
          <img src="/brand/twist-512.png" width="64" height="64" alt="Twist" className="mx-auto h-16 w-16 rounded-2xl shadow-md ring-1 ring-black/5" />
          <h1 className="mt-4 font-display text-[26px] font-black leading-tight sm:text-3xl">{L('أهلًا بيك في Twist', 'Welcome to Twist')}</h1>
          <p className="mt-1.5 text-[15px] text-muted">{L('ادخل بحسابك وتابع طلباتك وخد كوبوناتك', 'Sign in to follow your orders and get your coupons')}</p>
        </div>
        <ul className="mt-5 flex flex-wrap justify-center gap-2">
          {perks.map(([Icon, label]) => <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12.5px] font-bold text-[#03244D] shadow-sm ring-1 ring-black/5"><Icon className="h-3.5 w-3.5 text-brand" aria-hidden="true" />{label}</li>)}
        </ul>
        <div className="mt-6 rounded-3xl border border-line bg-elevated p-5 shadow-[0_18px_40px_-24px_rgba(3,36,77,.35)] sm:p-6">
          {otp?.google && <div className="[&>div]:mt-0"><GoogleSignIn clientId={otp.google} /></div>}
          {viaWa ? <WhatsAppSignIn className="space-y-4" onPassword={() => setUsePassword(true)} /> : (<>
            <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl bg-secondary p-1">
              {['login', 'register'].map((m) => <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => { setMode(m); setMsg(''); }} className={cx('h-11 rounded-xl text-sm font-semibold transition', mode === m ? 'bg-elevated text-fg shadow-sm' : 'text-muted hover:text-fg')}>{m === 'login' ? t('acc.login') : t('acc.register')}</button>)}
            </div>
            <form onSubmit={submit} className="mt-4 space-y-4">
              {mode === 'register' && <Field label={t('acc.name')} error={errors.name}><Input value={f.name} onChange={set('name')} required minLength={2} autoComplete="name" /></Field>}
              <Field label={t('acc.phone')} error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => set('phone')({ target: { value: typePhone(e.target.value) } })} placeholder="01XXXXXXXXX" className="text-start" required autoComplete="tel" /></Field>
              <Field label={mode === 'login' ? t('acc.password') : t('acc.password6')} error={errors.password}><Input dir="ltr" type="password" value={f.password} onChange={set('password')} required minLength={mode === 'login' ? 1 : 6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>
              {msg && !Object.keys(errors).length && <p role="alert" className="text-[13px] font-medium text-sale">{msg}</p>}
              <Button type="submit" size="lg" full loading={busy}>{mode === 'login' ? t('acc.login') : t('acc.register')}</Button>
              {mode === 'login' && <a className="block text-center text-[13px] text-brand" href={`https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(t('acc.forgot'))}`} target="_blank" rel="noreferrer">{t('acc.forgot')}</a>}
              {otp?.whatsapp && <button type="button" onClick={() => setUsePassword(false)} className="block w-full text-center text-[13px] font-semibold text-muted hover:text-fg">{t('acc.viaWa')}</button>}
            </form>
          </>)}
        </div>
        <p className="mt-4 text-center text-[13px] text-muted">{L('الحساب اختياري، تقدر', 'An account is optional. You can')} <Link to="/" className="font-bold text-brand">{L('تكمّل تسوق', 'keep shopping')}</Link> {L('من غير حساب.', 'without one.')}</p>
      </main>
    </div>
  );
}

const STATUS_TONE = { pending: 'bg-amber-100 text-amber-800', confirmed: 'bg-sky-100 text-sky-800', processing: 'bg-violet-100 text-violet-800', shipped: 'bg-sky-100 text-sky-800', delivered: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-red-100 text-red-700' };

function Orders() {
  const { t, tr, lang } = useI18n();
  const toast = useToast();
  const { data, reload } = useApi('/buyer/orders');
  const cart = useMarketCart();
  const nav = useNavigate();
  const [again, setAgain] = useState('');
  const ar = lang === 'ar';
  const reorder = async (o) => {
    setAgain(o.number);
    try {
      const r = await api(`/buyer/orders/${encodeURIComponent(o.number)}/reorder`, { method: 'POST', body: {} });
      if (!r.lines.length) { toast({ tone: 'error', title: ar ? 'المنتجات دي مش متاحة دلوقتي.' : 'These items are not available right now.' }); }
      else {
        r.lines.forEach((l) => cart.add(l, { slug: r.store.slug, name: r.store.name }));
        if (r.skipped.length) toast({ tone: 'info', title: ar ? `${r.skipped.length} منتج مش متاح دلوقتي واتشال` : `${r.skipped.length} item(s) unavailable were left out` });
        nav('/market-cart');
      }
    } catch (x) { toast({ tone: 'error', title: errorMessage(t, x) }); }
    setAgain('');
  };
  const [open, setOpen] = useState(false); const [f, setF] = useState({ number: '', phone: '' }); const [busy, setBusy] = useState(false);
  const claim = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api('/buyer/orders/claim', { method: 'POST', body: f }); invalidate('/buyer/'); reload(); toast({ title: t('acc.claimed') }); setOpen(false); setF({ number: '', phone: '' }); }
    catch (x) { toast({ tone: 'error', title: x.status === 404 ? t('track.notFoundPair') : errorMessage(t, x) }); }
    setBusy(false);
  };
  if (!data) return <Skeleton className="h-40 w-full rounded-2xl" />;
  return (
    <div className="space-y-3">
      {!data.items.length && <EmptyState compact icon={ShoppingBag} title={t('acc.orders')} body={t('acc.noOrders')} action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={() => nav('/')}>{ar ? 'تصفّح المحلات' : 'Browse stores'}</Button><Button variant="outline" onClick={() => setOpen(true)}>{t('acc.claim')}</Button></div>} />}
      {data.items.map((o) => (
        <div key={o.token} className="rounded-2xl border border-line bg-elevated p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{tr(o.store.name)}</p>
              <p className="mt-0.5 text-xs text-muted"><span dir="ltr" className="font-mono">{o.number}</span> · {day(o.createdAt, lang)}</p>
            </div>
            <span className={cx('shrink-0 rounded-full px-3 py-1 text-xs font-semibold', STATUS_TONE[o.status])}>{t(`track.s.${o.status}`)}</span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            {o.items.slice(0, 4).map((i, k) => <SmartImage key={k} media={i.image} ratio="4 / 5" sizes="48px" className="w-12 shrink-0 rounded-lg" />)}
            {o.items.length > 4 && <span className="text-xs text-muted">+{o.items.length - 4}</span>}
            <p className="ms-auto shrink-0 text-base font-bold">{formatMoney(o.deliveryGroupTotal ?? o.total, lang)}</p>
          </div>
          {o.status !== 'cancelled' && o.deliveryFeeStatus === 'pending' && <p className="mt-2 text-xs text-amber-700">{ar ? 'رسوم التوصيل لسه هتتحدد' : 'Delivery fee is still being determined'}</p>}
          {o.status !== 'cancelled' && o.deliveryFeeStatus === 'offered' && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{ar ? `مطلوب موافقتك على رسوم توصيل ${formatMoney(o.deliveryFeeQuote, lang)}` : `Approve the ${formatMoney(o.deliveryFeeQuote, lang)} delivery fee`}</p>}
          {o.status !== 'cancelled' && o.deliveryFeeStatus === 'rejected' && <p className="mt-2 text-xs text-red-700">{ar ? 'تم رفض رسوم التوصيل، والطلب متوقف' : 'Delivery fee declined; order is paused'}</p>}
          <div className="mt-3 flex gap-2">
            <Button size="sm" to={`/track/${o.token}`}>{ar ? 'تتبّع الطلب' : 'Track order'}</Button>
            {o.status !== 'cancelled' && <Button size="sm" variant="secondary" loading={again === o.number} onClick={() => reorder(o)}>{ar ? 'اطلب تاني' : 'Order again'}</Button>}
          </div>
        </div>
      ))}
      {data.items.length > 0 && <BuyAgain />}
      {data.items.length > 0 && <button type="button" onClick={() => setOpen((v) => !v)} className="text-sm font-semibold text-brand">{t('acc.claim')}</button>}
      {open && (
        <form onSubmit={claim} className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label={t('acc.claimNumber')}><Input dir="ltr" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} className="text-start" required /></Field>
          <Field label={t('acc.claimPhone')}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: typePhone(e.target.value) })} className="text-start" required /></Field>
          <Button type="submit" loading={busy}>{t('acc.claimGo')}</Button>
        </form>
      )}
    </div>
  );
}

function Wardrobe() {
  const { t, tr, lang } = useI18n();
  const nav = useNavigate();
  const { data } = useApi('/buyer/wardrobe');
  if (!data) return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (!data.items.length) return <EmptyState compact icon={Shirt} title={t('acc.wardrobe')} body={t('acc.wardEmpty')} action={<Button onClick={() => nav('/')}>{lang === 'ar' ? 'ابدأ التسوّق' : 'Start shopping'}</Button>} />;
  const ask = (it) => { nav('/'); setTimeout(() => window.dispatchEvent(new CustomEvent('moda:open', { detail: { ask: t('acc.wardAskMsg', { x: [tr(it.name), it.color].filter(Boolean).join(' ') }) } })), 500); };
  return (
    <div>
      <p className="mb-4 text-sm text-muted">{t('acc.wardNote')}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {data.items.map((it, i) => (
          <li key={i} className="overflow-hidden rounded-2xl border border-line bg-elevated">
            {it.slug ? <Link to={`/s/${it.store.slug}/p/${it.slug}`}><SmartImage media={it.image} ratio="4 / 5" sizes="200px" /></Link> : <SmartImage media={it.image} ratio="4 / 5" sizes="200px" />}
            <div className="p-3"><p className="line-clamp-1 text-sm font-semibold">{tr(it.name)}</p><p className="text-xs text-muted">{[it.color, ageLabel(it.size, lang)].filter(Boolean).join(' · ')}</p>
              <button type="button" onClick={() => ask(it)} className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand"><Sparkles className="h-3.5 w-3.5" />{t('acc.wardAsk')}</button></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const day = (iso, lang) => { try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso.replace(' ', 'T') + 'Z')); } catch { return ''; } };

function Alerts() {
  const { t, tr, lang } = useI18n();
  const { setUnread, refresh } = useBuyer();
  const toast = useToast();
  const push = useBuyerPush();
  const { data, reload } = useApi('/buyer/notifications');
  const { data: fol, reload: reloadFol } = useApi('/buyer/follows');
  const { data: prefs, reload: reloadPrefs } = useApi('/buyer/prefs');
  const toggleMarketing = async () => { try { await api('/buyer/prefs', { method: 'PUT', body: { marketing: !prefs.marketing } }); invalidate('/buyer/prefs'); reloadPrefs(); } catch { toast({ tone: 'error', title: t('error.body') }); } };
  useEffect(() => { if (data?.unread > 0) api('/buyer/notifications/read', { method: 'POST' }).then(() => { setUnread(0); }).catch(() => {}); }, [data, setUnread]);
  const toggle = async () => { try { if (push.enabled) await push.disable(); else if (!(await push.enable())) toast({ tone: 'error', title: t('acc.pushDenied') }); } catch { toast({ tone: 'error', title: t('error.body') }); } };
  const unfollow = async (slug) => { await api(`/buyer/follows/${slug}`, { method: 'DELETE' }).catch(() => {}); invalidate('/buyer/follows'); reloadFol(); };
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-elevated p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-brand">{push.enabled ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}</span>
          <div className="min-w-0 flex-1"><p className="font-semibold">{t('acc.push')}</p><p className="mt-0.5 text-sm text-muted">{!push.supported ? t('acc.pushNo') : push.permission === 'denied' ? t('acc.pushDenied') : t('acc.pushBody')}</p></div>
          {push.supported && push.permission !== 'denied' && <Button size="sm" variant={push.enabled ? 'outline' : 'primary'} icon={push.enabled ? BellOff : BellRing} onClick={toggle}>{push.enabled ? t('acc.pushOff') : t('acc.pushOn')}</Button>}
        </div>
      </section>
      {prefs && (
        <section className="rounded-2xl border border-line bg-elevated p-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1"><p className="font-semibold">{lang === 'ar' ? 'العروض والرسايل التسويقية' : 'Offers & marketing messages'}</p><p className="mt-0.5 text-sm text-muted">{lang === 'ar' ? 'خصومات وتذكير بسلتك. تحديثات طلباتك بتوصلك دايمًا.' : 'Discounts and cart reminders. Your order updates always reach you.'}</p></div>
            <Button size="sm" variant={prefs.marketing ? 'outline' : 'primary'} onClick={toggleMarketing}>{prefs.marketing ? (lang === 'ar' ? 'إيقاف' : 'Stop') : (lang === 'ar' ? 'تشغيل' : 'Turn on')}</Button>
          </div>
        </section>
      )}
      {fol?.stores?.length > 0 && (
        <section><h2 className="mb-2 text-sm font-semibold text-muted">{t('acc.following')}</h2>
          <ul className="flex flex-wrap gap-2">{fol.stores.map((s) => <li key={s.slug} className="inline-flex items-center gap-2 rounded-full border border-line bg-elevated py-1.5 ps-3.5 pe-1.5 text-sm"><Link to={`/s/${s.slug}`} className="font-semibold">{tr(s.name)}</Link><button type="button" onClick={() => unfollow(s.slug)} className="rounded-full bg-secondary px-2.5 py-0.5 text-xs">{t('acc.unfollow')}</button></li>)}</ul></section>
      )}
      {!data ? <Skeleton className="h-40 w-full rounded-2xl" /> : !data.items.length ? <EmptyState compact icon={Bell} title={t('acc.alerts')} body={t('acc.noAlerts')} /> : (
        <ul className="space-y-2">
          {data.items.map((n) => (
            <li key={n.id}><Link to={n.url || '/account'} className={cx('block rounded-2xl border p-4 transition hover:border-fg/30', n.read ? 'border-line bg-elevated' : 'border-line bg-[#F1F4F9]')}>
              <p className="font-semibold">{n.title}</p>{n.body && <p className="mt-0.5 text-sm text-muted">{n.body}</p>}<p className="mt-1 text-xs text-muted">{day(n.createdAt, lang)}</p></Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Addresses() {
  const { t, lang } = useI18n();
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const toast = useToast();
  const { data, reload } = useApi('/buyer/addresses');
  const [areas, setAreas] = useState([]);
  useEffect(() => { let alive = true; api('/marketplace/delivery-areas').then((d) => { if (alive) setAreas((d?.areas || []).map((x) => ({ ...x, name: x?.name || x?.city })).filter((x, i, arr) => x.name && arr.findIndex((y) => y.name === x.name) === i).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'))); }).catch(() => {}); return () => { alive = false; }; }, []);
  const blank = { label: '', name: '', phone: '', governorate: 'Qalyubia', city: '', address: '', isDefault: false };
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  // the governorate follows the area, exactly like the checkout
  const govAuto = useRef(null);
  const setArea = (city, govName) => {
    const picked = govName ? GOV_CODE_BY_AR[govName] : null;
    const r = picked ? { gov: picked, auto: null } : followGov(govAuto.current, city, f.governorate, isBanhaVillage(areas, city));
    govAuto.current = r.auto;
    setF({ ...f, city, governorate: r.gov });
  };
  const done = () => { invalidate('/buyer/'); reload(); };
  const fail = (x) => toast({ tone: 'error', title: x?.status === 422 && x?.code === 'limit_reached' ? L('وصلت لأقصى عدد عناوين (5)', 'You reached the 5 address limit') : L('راجع العنوان وحاول تاني', 'Check the address and try again') });
  const save = async (e) => {
    e.preventDefault();
    const fit = govCodesOfArea(f.city);
    if (fit?.length && !fit.includes(f.governorate)) { toast({ tone: 'error', title: L(`«${f.city.trim()}» تابعة لمحافظة ${fit.map((c) => t(`gov.${c}`)).join(' أو ')}. غيّر المحافظة أو المنطقة.`, `"${f.city.trim()}" is in ${fit.map((c) => t(`gov.${c}`)).join(' or ')}. Change the governorate or the area.`) }); return; }
    setBusy('save');
    try {
      const body = { label: f.label, name: f.name, phone: f.phone, governorate: f.governorate, city: f.city, address: f.address, isDefault: !!f.isDefault };
      await api(f.id ? `/buyer/addresses/${f.id}` : '/buyer/addresses', { method: f.id ? 'PUT' : 'POST', body });
      done(); setF(null); toast({ title: L('اتحفظ العنوان', 'Address saved') });
    } catch (x) { fail(x); }
    setBusy('');
  };
  const makeDefault = async (a) => { setBusy(`d${a.id}`); try { await api(`/buyer/addresses/${a.id}`, { method: 'PUT', body: { label: a.label, name: a.name, phone: a.phone, governorate: a.governorate, city: a.city, address: a.address, isDefault: true } }); done(); } catch (x) { fail(x); } setBusy(''); };
  const remove = async (a) => { setBusy(`x${a.id}`); try { await api(`/buyer/addresses/${a.id}`, { method: 'DELETE' }); done(); } catch (x) { fail(x); } setBusy(''); };
  const items = data?.items || [];
  return (
    <section className="rounded-2xl border border-line bg-elevated p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{L('عناوين التوصيل', 'Delivery addresses')}</h2>
        {data && !f && items.length < (data.max || 5) && <Button size="sm" variant="secondary" icon={Plus} onClick={() => { govAuto.current = null; setF({ ...blank, isDefault: items.length === 0 }); }}>{L('عنوان جديد', 'Add address')}</Button>}
      </div>
      <p className="mt-1 text-sm text-muted">{L('احفظ عناوينك وهتتملّى لوحدها وقت الطلب.', 'Save your addresses and they fill in at checkout.')}</p>
      {!data ? <Skeleton className="mt-3 h-20 w-full rounded-xl" /> : (
        <ul className="mt-3 space-y-2.5">
          {items.map((a) => (
            <li key={a.id} className="rounded-xl border border-line bg-surface p-3.5">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{a.label || a.city}{a.isDefault && <span className="ms-2 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-brand">{L('الافتراضي', 'Default')}</span>}</p>
                  <p className="mt-0.5 text-sm text-muted">{[a.city, a.governorate ? t(`gov.${a.governorate}`) : ''].filter(Boolean).join('، ')}</p>
                  <p className="mt-0.5 text-sm">{a.address}</p>
                  {(a.name || a.phone) && <p className="mt-0.5 text-xs text-muted">{a.name}{a.name && a.phone ? ' · ' : ''}<span dir="ltr">{a.phone}</span></p>}
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold">
                <button type="button" className="text-brand" onClick={() => { govAuto.current = null; setF({ ...blank, ...a }); }}>{L('تعديل', 'Edit')}</button>
                {!a.isDefault && <button type="button" className="text-brand disabled:opacity-50" disabled={busy === `d${a.id}`} onClick={() => makeDefault(a)}>{L('اجعله الافتراضي', 'Make default')}</button>}
                <button type="button" className="text-sale disabled:opacity-50" disabled={busy === `x${a.id}`} onClick={() => remove(a)}>{L('حذف', 'Delete')}</button>
              </div>
            </li>
          ))}
          {!items.length && !f && <li className="rounded-xl bg-surface p-4 text-center text-sm text-muted">{L('لسه ما حفظتش عنوان.', 'No saved addresses yet.')}</li>}
        </ul>
      )}
      {f && (
        <form onSubmit={save} className="mt-3 grid gap-3 rounded-xl border border-line bg-surface p-3.5 sm:grid-cols-2">
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            {[L('البيت', 'Home'), L('الشغل', 'Work')].map((x) => <button key={x} type="button" onClick={() => setF({ ...f, label: x })} className={cx('rounded-full border px-3.5 py-1.5 text-[13px] font-semibold', f.label === x ? 'border-[#F8620A] bg-[#FFF3EB]' : 'border-line bg-elevated')}>{x}</button>)}
            <Input className="min-w-0 flex-1" placeholder={L('أو اسم تاني للعنوان', 'Or another name')} value={f.label} onChange={set('label')} maxLength={30} />
          </div>
          <Field label={L('المحافظة', 'Governorate')}><Select value={f.governorate} onChange={set('governorate')}>{GOVERNORATES.map((g) => <option key={g} value={g}>{t(`gov.${g}`)}</option>)}</Select></Field>
          <Field label={L('المنطقة', 'Area')}><AreaCombobox areas={areasFor(areas, f.governorate)} gov={f.governorate} value={f.city} lang={lang} onText={(v, govName) => setArea(v, govName)} onPick={(a) => setArea(a.name)} /></Field>
          <Field label={L('العنوان بالتفصيل', 'Full address')} className="sm:col-span-2" hint={L('الشارع ورقم العمارة والدور وأقرب علامة مميزة', 'Street, building, floor and a nearby landmark')}><Textarea rows={2} value={f.address} onChange={set('address')} required minLength={6} maxLength={300} /></Field>
          <Field label={L('اسم المستلم (اختياري)', 'Recipient name (optional)')}><Input value={f.name} onChange={set('name')} maxLength={60} /></Field>
          <Field label={L('موبايل المستلم (اختياري)', 'Recipient mobile (optional)')}><Input dir="ltr" inputMode="tel" className="text-start" value={f.phone} onChange={(e) => set('phone')({ target: { value: typePhone(e.target.value) } })} placeholder="01XXXXXXXXX" /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={!!f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} />{L('خليه العنوان الافتراضي', 'Use as my default address')}</label>
          <div className="flex gap-2 sm:col-span-2"><Button type="submit" size="sm" loading={busy === 'save'} disabled={f.city.trim().length < 2}>{L('حفظ العنوان', 'Save address')}</Button><Button type="button" size="sm" variant="secondary" onClick={() => setF(null)}>{L('إلغاء', 'Cancel')}</Button></div>
        </form>
      )}
    </section>
  );
}

function Security() {
  const { lang } = useI18n();
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const me = useBuyer();
  const toast = useToast();
  const [name, setName] = useState(me.buyer.name || '');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [busy, setBusy] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const run = async (key, fn) => { setBusy(key); try { await fn(); } catch (x) { toast({ tone: 'error', title: x.code === 'invalid_credentials' ? L('كلمة السر الحالية غلط', 'Current password is incorrect') : L('حصلت مشكلة، جرّب تاني', 'Something went wrong, try again') }); } setBusy(''); };
  const saveName = (e) => { e.preventDefault(); run('name', async () => { await api('/buyer/me', { method: 'PUT', body: { name } }); await me.refresh(); toast({ title: L('اتحفظ الاسم', 'Name saved') }); }); };
  const savePw = (e) => { e.preventDefault(); run('pw', async () => { const r = await api('/buyer/me', { method: 'PUT', body: { current: pw.current, password: pw.next } }); if (r.token) buyerTokenStore.set(r.token); setPw({ current: '', next: '' }); await me.refresh(); toast({ title: L('كلمة السر اتغيّرت', 'Password changed') }); }); };
  const logoutAll = () => run('out', async () => { await api('/buyer/logout-all', { method: 'POST', body: {} }); me.logout(); });
  const exportData = () => run('exp', async () => { const d = await api('/buyer/export-data'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = 'my-data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
  const del = () => run('del', async () => { await api('/buyer/delete-account', { method: 'POST', body: {} }); me.logout(); });
  const card = 'rounded-2xl border border-line bg-elevated p-4 sm:p-5';
  return (
    <div className="space-y-4">
      <Addresses />
      <form onSubmit={saveName} className={card}>
        <h2 className="font-semibold">{L('الاسم', 'Name')}</h2>
        <div className="mt-3 flex gap-2"><Input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required autoComplete="name" /><Button type="submit" size="sm" loading={busy === 'name'} disabled={name.trim() === me.buyer.name}>{L('حفظ', 'Save')}</Button></div>
      </form>
      <form onSubmit={savePw} className={card}>
        <h2 className="font-semibold">{L('تغيير كلمة السر', 'Change password')}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label={L('الحالية', 'Current')}><Input dir="ltr" type="password" className="text-start" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required autoComplete="current-password" /></Field>
          <Field label={L('الجديدة (6 حروف على الأقل)', 'New (6+ characters)')}><Input dir="ltr" type="password" className="text-start" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} minLength={6} required autoComplete="new-password" /></Field>
        </div>
        <Button type="submit" size="sm" className="mt-3" loading={busy === 'pw'}>{L('غيّر كلمة السر', 'Update password')}</Button>
      </form>
      <section className={card}>
        <h2 className="font-semibold">{L('الأمان والبيانات', 'Security & data')}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={busy === 'out'} onClick={logoutAll}>{L('اخرج من كل الأجهزة', 'Sign out everywhere')}</Button>
          <Button size="sm" variant="secondary" icon={Download} loading={busy === 'exp'} onClick={exportData}>{L('نزّل بياناتي', 'Download my data')}</Button>
        </div>
      </section>
      <section className={card}>
        <h2 className="font-semibold text-sale">{L('حذف الحساب', 'Delete account')}</h2>
        <p className="mt-1 text-sm text-muted">{L('بيمسح حسابك وإشعاراتك ومحادثاتك. الطلبات القديمة بتفضل عند المحلات من غير ما تتربط بيك.', 'Deletes your account, alerts and chats. Past orders stay with the stores, unlinked from you.')}</p>
        {!confirmDel ? <Button size="sm" variant="danger-ghost" icon={Trash2} className="mt-3" onClick={() => setConfirmDel(true)}>{L('عاوز أحذف حسابي', 'Delete my account')}</Button> : (
          <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="danger" loading={busy === 'del'} onClick={del}>{L('أيوه، احذف نهائي', 'Yes, delete permanently')}</Button><Button size="sm" variant="secondary" onClick={() => setConfirmDel(false)}>{L('لأ', 'Cancel')}</Button></div>
        )}
      </section>
    </div>
  );
}

const STEPS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];
function ActiveOrder() {
  const { t, tr, lang } = useI18n();
  const { data } = useApi('/buyer/orders');
  const o = data?.items?.find((x) => x.status !== 'delivered' && x.status !== 'cancelled');
  if (!o) return null;
  const at = Math.max(0, STEPS.indexOf(o.status));
  return (
    <Link to={`/track/${o.token}`} className="mt-5 block rounded-2xl border border-[#F8620A]/40 bg-[#FFF8F3] p-4 transition hover:shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><p className="text-xs font-semibold text-brand">{lang === 'ar' ? 'طلبك الجاي' : 'Your order in progress'}</p><p className="mt-0.5 truncate font-semibold">{tr(o.store.name)} · {formatMoney(o.deliveryGroupTotal ?? o.total, lang)}</p></div>
        <span className="shrink-0 text-sm font-semibold text-brand">{t(`track.s.${o.status}`)}</span>
      </div>
      <div className="mt-3 flex gap-1.5" aria-hidden="true">{STEPS.map((k, n) => <span key={k} className={cx('h-1.5 flex-1 rounded-full', n <= at ? 'bg-[#F8620A]' : 'bg-[#F8620A]/20')} />)}</div>
    </Link>
  );
}

export default function Account() {
  const { t, lang } = useI18n();
  useTitle(lang === 'ar' ? 'حسابي' : 'My account');
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const me = useBuyer();
  const inviteOn = Boolean(useReferralOn()); // a hook: must stay above the early returns below
  const [sp, setSp] = useSearchParams();
  const goBack = useNavigate();
  useEffect(() => { // came from an invite page: send them back once they are signed in
    if (!me.buyer) return;
    let to = null; try { to = sessionStorage.getItem('twist.after.login'); sessionStorage.removeItem('twist.after.login'); } catch { /* ok */ }
    if (to && to.startsWith('/invite')) goBack(to, { replace: true });
  }, [me.buyer]); // eslint-disable-line react-hooks/exhaustive-deps
  const [phoneOpen, setPhoneOpen] = useState(false); // a hook: must stay above the early returns below
  const tab = ['orders', 'wardrobe', 'alerts', 'security'].includes(sp.get('tab')) ? sp.get('tab') : 'orders';
  if (!me.ready) return <Shell><Skeleton className="h-64 w-full rounded-3xl" /></Shell>;
  if (!me.buyer) return <AuthForm />;
  const go = (k) => setSp({ tab: k }, { replace: true });
  const first = me.buyer.name.split(' ')[0];
  const hasPhone = me.buyer.hasPhone !== false;
  // alerts live behind the bell in the header: they only show here while you are looking at them
  const nav = [['orders', ShoppingBag, t('acc.orders')], ['wardrobe', Shirt, t('acc.wardrobe')], ['security', ShieldCheck, L('حسابي', 'Settings')]];
  if (tab === 'alerts') nav.splice(2, 0, ['alerts', Bell, t('acc.alerts')]);
  const quick = [
    ['/favorites', Heart, L('المفضلة', 'Favorites')],
    ['/track', MapPin, L('تتبّع طلب', 'Track an order')],
    ...(inviteOn ? [['/invite', Users, L('ادعُ صاحبك', 'Invite a friend')]] : []),
    [`https://wa.me/${SALES_WHATSAPP}`, LifeBuoy, L('مساعدة', 'Help'), true],
  ];
  return (
    <Shell>
      <div className="flex items-center gap-3.5 rounded-3xl border border-line bg-elevated p-4 sm:p-5">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FFE6D3] to-[#FFD2B0] font-display text-3xl font-black text-brand">{first.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[22px] font-bold leading-tight sm:text-2xl">{t('acc.hello', { name: first })}</h1>
          {hasPhone && <p className="mt-0.5 text-[14px] text-muted" dir="ltr">{me.buyer.phone}</p>}
          {me.buyer.email && <p className="truncate text-[13px] text-muted" dir="ltr">{me.buyer.email}</p>}
        </div>
        <button type="button" onClick={me.logout} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted transition hover:bg-secondary hover:text-fg"><LogOut className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">{t('acc.logout')}</span></button>
      </div>
      {!hasPhone && tab === 'security' && ( // asked only in the settings tab (like Amazon / Jumia): the number is requested at checkout anyway, so a Google sign-in is never nagged
        <div className="mt-3 rounded-2xl border border-brand/30 bg-[#FFF8F3] p-3.5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-brand shadow-sm"><Phone className="h-4 w-4" aria-hidden="true" /></span>
            <p className="min-w-0 flex-1 text-[13.5px] font-semibold leading-snug">{L('ضيف رقم موبايلك عشان تحجز من المحلات وطلباتك تتجمع هنا', 'Add your mobile to reserve in stores and gather your orders here')}</p>
            <Button size="sm" variant={phoneOpen ? 'outline' : 'primary'} onClick={() => setPhoneOpen((v) => !v)}>{phoneOpen ? L('إغلاق', 'Close') : L('ضيف رقمك', 'Add number')}</Button>
          </div>
          {phoneOpen && (
            <WhatsAppSignIn
              className="mt-4 space-y-4 border-t border-brand/20 pt-4"
              intro={lang === 'en' ? 'We confirm your number with a WhatsApp code. If you already ordered with it, your orders and wardrobe join this account.' : 'هنأكد رقمك بكود على واتساب. ولو كنت طلبت قبل كده بالرقم ده، طلباتك وخزانتك هتتجمع في الحساب ده.'}
            />
          )}
        </div>
      )}
      <ActiveOrder />
      <div className="mt-5 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <aside className="lg:sticky lg:top-24">
          <div role="tablist" aria-orientation="vertical" className={cx('grid gap-1 rounded-2xl bg-secondary p-1 lg:gap-1 lg:bg-transparent lg:p-0', nav.length === 4 ? 'grid-cols-4' : 'grid-cols-3', 'lg:grid-cols-1')}>
            {nav.map(([k, Icon, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => go(k)} className={cx('relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[12px] font-semibold transition lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-[15px]', tab === k ? 'bg-elevated text-fg shadow-sm lg:ring-1 lg:ring-brand/40' : 'text-muted lg:hover:bg-secondary')}>
                <Icon className={cx('h-4 w-4 lg:h-5 lg:w-5', tab === k && 'text-brand')} aria-hidden="true" /><span>{label}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 lg:mt-5 lg:grid-cols-1 lg:gap-1.5 lg:border-t lg:border-line lg:pt-4">
            {quick.map(([to, Icon, label, ext]) => {
              const cls = 'group flex h-12 items-center gap-2.5 rounded-xl border border-line bg-elevated px-3 text-[13.5px] font-semibold transition hover:border-brand/40 lg:border-transparent lg:bg-transparent lg:hover:bg-secondary';
              const inner = <><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FFF1E6] text-brand"><Icon className="h-4 w-4" aria-hidden="true" /></span><span className="min-w-0 flex-1 truncate">{label}</span></>;
              return ext ? <a key={to} href={to} target="_blank" rel="noreferrer" className={cls}>{inner}</a> : <Link key={to} to={to} className={cls}>{inner}</Link>;
            })}
          </div>
        </aside>
        <section className="mt-5 min-w-0 lg:mt-0">
          <CreditsCard className="mb-4" />
          {tab === 'orders' ? <Orders /> : tab === 'wardrobe' ? <Wardrobe /> : tab === 'alerts' ? <Alerts /> : <Security />}
        </section>
      </div>
    </Shell>
  );
}
