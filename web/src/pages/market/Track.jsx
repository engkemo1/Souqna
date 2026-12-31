import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PackageSearch, CheckCircle2, Copy, Share2, Pencil, XCircle, MessageCircle, ChevronLeft } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { getRecentOrders, rememberOrder, trackUrl } from '../../lib/recentOrders.js';
import { SHOPPER_REASONS } from '../../lib/orderReasons.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import TrackView from '../../components/track/TrackView.jsx';
import SwapCard from '../../components/track/SwapCard.jsx';
import ReturnCard from '../../components/track/ReturnCard.jsx';
import OrderPushBanner from '../../components/track/OrderPushBanner.jsx';
import { syncOrderPush } from '../../lib/orderPush.js';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Field, Input, Textarea } from '../../components/ui/Field.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { SALES_WHATSAPP } from '../../config/contact.js';
import { ErrorState, errorMessage } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { typePhone } from '../../lib/phone.js';

const STATUS_TONE = { pending: 'bg-amber-100 text-amber-800', confirmed: 'bg-sky-100 text-sky-800', processing: 'bg-violet-100 text-violet-800', shipped: 'bg-sky-100 text-sky-800', delivered: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-red-100 text-red-700' };

function Shell({ children }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <MarketHeader />
      <main className="container max-w-xl pb-16 pt-6 sm:pt-10">{children}</main>
    </div>
  );
}

/** /track/<token> — private link. */
function ByToken({ token }) {
  const { t, lang } = useI18n();
  const ar = lang === 'ar';
  const toast = useToast();
  const { data, error, reload } = useApi(`/track/${token}`);
  const nav = useNavigate();
  // لينك تتبع مش شغال (ناقص/قديم/الطلب اتمسح): ما نسيبش العميل على صفحة ميتة، ياخده لـ «طلباتي» فيها طلباته على الجهاز ودوّر برقم الطلب والتليفون
  useEffect(() => {
    if (error?.status !== 404) return;
    toast({ title: ar ? 'لينك التتبع ده مش شغال. دوّر على طلبك برقم الطلب وتليفونك' : 'This tracking link does not work. Find your order with the order number and phone', tone: 'info', duration: 5000 });
    nav('/track', { replace: true });
  }, [error]); // eslint-disable-line react-hooks/exhaustive-deps
  const [feeBusy, setFeeBusy] = useState(false);
  const respondToFee = async (accepted) => {
    setFeeBusy(true);
    try { await api(`/track/${token}/delivery-fee`, { method: 'POST', body: { accepted } }); await reload(); }
    catch (e) { toast({ title: e.code === 'fee_not_available' ? (ar ? 'العرض غير متاح دلوقتي' : 'This offer is no longer available') : (ar ? 'حصلت مشكلة، جرّب تاني' : 'Something went wrong. Please try again.') }); }
    finally { setFeeBusy(false); }
  };
  useEffect(() => { if (data?.order) { rememberOrder({ number: data.order.number, token, store: data.order.store.name }); syncOrderPush([token]); } }, [data, token]);
  const link = trackUrl(token);
  const share = async () => {
    try { if (navigator.share) await navigator.share({ title: t('track.title'), url: link }); else { await navigator.clipboard.writeText(link); toast({ title: t('common.copied') }); } } catch { /* cancelled */ }
  };
  return (
    <Shell>
      <h1 className="font-display text-2xl font-bold sm:text-3xl">{t('track.title')}</h1>
      <div className="mt-5">
        {error ? (error.status === 404
          ? <div className="rounded-3xl border border-line bg-elevated p-6 text-center"><p className="font-semibold">{t('track.notFound')}</p><Button className="mt-4" to="/track">{t('track.tryNumber')}</Button></div>
          : <ErrorState error={error} onRetry={reload} compact />)
          : !data ? <div className="space-y-4"><Skeleton className="h-72 w-full rounded-3xl" /><Skeleton className="h-48 w-full rounded-3xl" /></div>
          : (<>{(data.order.swaps || []).map((s) => <SwapCard key={s.id} swap={s} order={data.order} token={token} reload={reload} />)}{!data.order.swaps?.length && <ConfirmOrder order={data.order} token={token} reload={reload} />}{data.order.status !== 'cancelled' && data.order.deliveryFeeStatus === 'offered' && <section className="mb-4 rounded-2xl border-2 border-brand/20 bg-elevated p-5"><h2 className="font-semibold">{ar ? 'رسوم توصيل سلة Twist' : 'Twist basket delivery fee'}</h2><p className="mt-2 text-sm text-muted">{ar ? 'رسوم التوصيل النهائية:' : 'Final delivery fee:'} <strong className="text-fg">{formatMoney(data.order.deliveryFeeQuote, lang)}</strong>. {ar ? 'مش هنبعت مندوب غير بعد موافقتك.' : 'We will dispatch only after you approve.'}</p><div className="mt-4 flex flex-wrap gap-3"><Button disabled={feeBusy} onClick={() => respondToFee(true)}>{ar ? 'موافق، كمّلوا الطلب' : 'Accept and continue'}</Button><Button variant="outline" disabled={feeBusy} onClick={() => respondToFee(false)}>{ar ? 'مش موافق' : 'Decline'}</Button></div></section>}{data.order.status !== 'cancelled' && data.order.deliveryFeeStatus === 'pending' && <p className="mb-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{ar ? 'رسوم التوصيل لسه قيد التحديد. هنتواصل معاك بالسعر النهائي قبل إرسال المندوب.' : 'The delivery fee is still being determined. We will contact you with the final price before dispatch.'}</p>}{data.order.status !== 'cancelled' && data.order.deliveryFeeStatus === 'rejected' && <p className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{ar ? 'تم إيقاف التوصيل بعد رفض الرسوم. Twist هتتواصل معاك بخصوص الطلب.' : 'Delivery is paused because you declined the fee. Twist will contact you about the order.'}</p>}{!['cancelled', 'delivered'].includes(data.order.status) && <OrderPushBanner tokens={[token]} className="mb-4" />}<TrackView order={data.order} /><OrderActions order={data.order} token={token} reload={reload} />{data.order.status === 'delivered' && data.order.deliveryBy !== 'pickup' && <ReturnCard token={token} />}
            <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line p-4 text-sm">
              <p className="text-muted">{t('track.saveLink')}</p>
              <Button size="sm" variant="outline" icon={navigator.share ? Share2 : Copy} onClick={share}>{navigator.share ? t('track.share') : t('common.copy')}</Button>
            </div></>)}
      </div>
    </Shell>
  );
}

const dateOf = (v) => { const d = new Date(String(v || '').includes('T') ? v : `${String(v || '').replace(' ', 'T')}Z`); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }); };
const groupStatus = (list) => (list.every((o) => o.status === 'cancelled') ? 'cancelled' : list.every((o) => ['delivered', 'cancelled'].includes(o.status)) ? 'delivered' : 'active');

/** /track — "My orders": everything ordered from this device (private tokens kept in the browser, no account), grouped by checkout, plus a number + phone lookup for any other order. */
function Lookup() {
  const { t, tr, lang } = useI18n();
  const ar = lang === 'ar';
  const L = (a, e) => (ar ? a : e);
  const [f, setF] = useState({ number: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [found, setFound] = useState(null);
  const [orders, setOrders] = useState(null);
  const [tab, setTab] = useState('all');
  const [showFind, setShowFind] = useState(false);

  const load = () => {
    const tokens = getRecentOrders().map((o) => o.token);
    if (!tokens.length) { setOrders([]); return Promise.resolve(); }
    return api('/track/batch', { method: 'POST', body: { tokens } }).then((r) => setOrders(r.orders || [])).catch(() => setOrders((x) => x || []));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const { order, siblings } = await api('/track/lookup', { method: 'POST', body: { number: f.number.trim(), phone: f.phone.trim() } });
      rememberOrder({ number: order.number, token: order.token, store: order.store.name });
      (siblings || []).forEach((s) => rememberOrder({ number: s.number, token: s.token, store: s.store }));
      setFound(order);
    } catch (x) { setErr(x.status === 404 ? t('track.notFoundPair') : errorMessage(t, x)); }
    setBusy(false);
  };

  if (found) return <Shell><button type="button" onClick={() => { setFound(null); setOrders(null); load(); }} className="mb-4 text-sm font-semibold text-brand">← {L('طلباتي', 'My orders')}</button><TrackView order={found} /></Shell>;

  const groups = [];
  const seen = new Map();
  for (const o of orders || []) { const k = o.deliveryGroup || o.token; if (!seen.has(k)) { seen.set(k, []); groups.push(seen.get(k)); } seen.get(k).push(o); }
  const shown = groups.filter((g) => tab === 'all' || groupStatus(g) === tab);
  const TABS = [['all', L('الكل', 'All')], ['active', L('جاري', 'In progress')], ['delivered', L('اتسلّم', 'Delivered')], ['cancelled', L('ملغي', 'Cancelled')]];
  return (
    <Shell>
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-secondary text-brand"><PackageSearch className="h-6 w-6" /></span>
        <div><h1 className="font-display text-2xl font-bold sm:text-3xl">{L('طلباتي', 'My orders')}</h1><p className="text-sm text-muted">{L('كل طلباتك من الجهاز ده، من غير حساب.', 'All orders from this device, no account needed.')}</p></div>
      </div>
      {orders && orders.some((o) => !['cancelled', 'delivered'].includes(o.status)) && <OrderPushBanner tokens={orders.map((o) => o.token)} className="mt-5" />}
      {orders && orders.length > 0 && (
        <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="tablist">
          {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition ${tab === k ? 'border-fg bg-fg text-white' : 'border-line bg-elevated text-muted hover:border-fg/30'}`}>{label}</button>)}
        </div>
      )}
      <div className="mt-4 space-y-4">
        {!orders ? <><Skeleton className="h-40 w-full rounded-3xl" /><Skeleton className="h-40 w-full rounded-3xl" /></>
          : !orders.length ? <div className="rounded-3xl border border-line bg-elevated p-6 text-center"><p className="font-semibold">{L('لسه مفيش طلبات على الجهاز ده', 'No orders on this device yet')}</p><p className="mt-1 text-sm text-muted">{L('لو طلبت من جهاز تاني، دوّر على طلبك برقم الطلب والموبايل تحت.', 'If you ordered from another device, find it below with the order number and phone.')}</p><Button className="mt-4" to="/">{L('ابدأ التسوق', 'Start shopping')}</Button></div>
          : !shown.length ? <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">{L('مفيش طلبات في القسم ده.', 'No orders in this section.')}</p>
          : shown.map((g) => {
            const first = g[0]; const multi = g.length > 1 && first.deliveryGroupTotal != null;
            const total = multi ? first.deliveryGroupTotal : first.total;
            const pendingFee = first.deliveryFeeStatus === 'pending' && first.status !== 'cancelled';
            return (
              <article key={first.deliveryGroup || first.token} className="overflow-hidden rounded-3xl border border-line bg-elevated">
                <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 text-sm">
                  <span className="text-muted">{L('اتطلب', 'Placed')} {dateOf(first.createdAt)}{g.length > 1 ? ` · ${g.length} ${L('محلات', 'shops')}` : ''}</span>
                  <span className="font-bold tabular">{pendingFee ? L('الشحن هيتحدد', 'Shipping TBD') : formatMoney(total, lang)}</span>
                </header>
                <div className="divide-y divide-line">
                  {g.map((o) => (
                    <Link key={o.token} to={`/track/${o.token}`} className="block p-4 transition hover:bg-surface/60">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0"><p className="truncate font-semibold">{tr(o.store.name)}</p><p className="font-mono text-xs text-muted" dir="ltr">{o.number}</p></div>
                        <span className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold ${STATUS_TONE[o.status]}`}>{t(`track.s.${o.status}`)}</span>
                      </div>
                      {o.swaps?.length > 0 && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">{L('قطعة خلصت: ادخل اختار بديلها', 'A piece sold out: tap to pick a replacement')}</p>}
                      <div className="mt-3 flex items-center gap-3">
                        <div className="flex gap-2">{o.items.slice(0, 4).map((i, k) => <SmartImage key={k} media={i.image} ratio="4 / 5" sizes="56px" className="w-14 rounded-lg" />)}</div>
                        <p className="min-w-0 flex-1 truncate text-xs text-muted">{o.items.map((i) => `${tr(i.name)} ×${i.qty}`).join('، ')}</p>
                        <ChevronLeft className="h-4 w-4 shrink-0 text-muted rtl:rotate-0 ltr:rotate-180" />
                      </div>
                    </Link>
                  ))}
                </div>
                <footer className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
                  <span className="text-xs text-muted">{multi ? L('الإجمالي بالشحن (بيتدفع مرة واحدة للمندوب)', 'Total with shipping (paid once to the courier)') : L('الإجمالي', 'Total')}</span>
                  <Button size="sm" variant="outline" to={`/track/${first.token}`}>{L('تفاصيل وتتبّع', 'Details & tracking')}</Button>
                </footer>
              </article>
            );
          })}
      </div>
      <section className="mt-8">
        <button type="button" onClick={() => setShowFind((v) => !v)} className="text-sm font-semibold text-brand">{L('مش لاقي طلبك؟ دوّر برقم الطلب والموبايل', "Can't find your order? Look it up")}</button>
        {showFind && (
          <form onSubmit={submit} className="mt-3 space-y-4 rounded-3xl border border-line bg-elevated p-5">
            <Field label={t('success.orderNumber')}><Input dir="ltr" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} placeholder="LA-10005" className="text-start" autoCapitalize="characters" required /></Field>
            <Field label={t('track.phone')}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="01XXXXXXXXX" className="text-start" required /></Field>
            {err && <p role="alert" className="text-[13px] font-medium text-sale">{err}</p>}
            <Button type="submit" size="lg" full loading={busy}>{t('track.go')}</Button>
          </form>
        )}
      </section>
    </Shell>
  );
}

/** «أكّد طلبي»: one tap tells the shop and the courier the shopper is really waiting for it. */
function ConfirmOrder({ order, token, reload }) {
  const { lang } = useI18n();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (order.buyerConfirmed && !['cancelled', 'delivered'].includes(order.status)) return <p className="mb-4 flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-900"><CheckCircle2 className="h-5 w-5 shrink-0" />{L('أكّدت طلبك، شكرًا. هنبلّغك بكل خطوة.', 'You confirmed your order, thank you. We will keep you posted.')}</p>;
  if (!order.canConfirm) return null;
  const confirm = async () => {
    setBusy(true);
    try { await api(`/track/${token}/confirm`, { method: 'POST', body: {} }); await reload(); }
    catch { toast({ tone: 'error', title: L('حصلت مشكلة، جرّب تاني', 'Something went wrong. Please try again.') }); }
    setBusy(false);
  };
  return (
    <section className="mb-4 rounded-3xl border-2 border-brand/30 bg-elevated p-5">
      <h2 className="font-semibold">{L('أكّد طلبك عشان يوصلك أسرع', 'Confirm your order to get it faster')}</h2>
      <p className="mt-1 text-sm leading-6 text-muted">{L('ضغطة واحدة تأكد إن البيانات صح وإنك مستني الطلب. لو في حاجة غلط عدّلها من تحت.', 'One tap confirms your details are right and you are expecting it. Something wrong? Edit it below.')}</p>
      <Button full className="mt-4" icon={CheckCircle2} loading={busy} onClick={confirm}>{L('أكّد طلبي', 'Confirm my order')}</Button>
    </section>
  );
}

/** Cancel (before the shop starts preparing) and fix delivery details (before the courier takes it). The private link is the proof of ownership; no account needed. */
function OrderActions({ order, token, reload }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const L = (a, e) => (ar ? a : e);
  const toast = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState('');
  const [f, setF] = useState({ name: '', phone: '', address: '', notes: '' });
  const [err, setErr] = useState('');
  const wa = `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(L(`محتاج مساعدة في الطلب ${order.number}`, `I need help with order ${order.number}`))}`;
  if (order.status === 'cancelled' || order.status === 'delivered' || order.deliveryBy === 'pickup') return null;
  const multi = order.deliveryGroupCount > 1;
  const cancel = async () => {
    setBusy('cancel');
    try { await api(`/track/${token}/cancel`, { method: 'POST', body: reason ? { reason } : {} }); toast({ title: L('تم إلغاء الطلب', 'Order cancelled') }); setConfirmCancel(false); await reload(); }
    catch (e) { toast({ tone: 'error', title: e.code === 'cannot_cancel' ? L('الطلب بدأ يتجهّز ومش ينفع يتلغي من هنا. كلمنا واتساب.', 'The order is already being prepared. Please message us.') : L('حصلت مشكلة، جرّب تاني', 'Something went wrong. Please try again.') }); }
    setBusy('');
  };
  const save = async (e) => {
    e.preventDefault(); setErr('');
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
    if (!Object.keys(body).length) { setErr(L('اكتب اللي عاوز تغيّره.', 'Enter what you want to change.')); return; }
    setBusy('save');
    try { await api(`/track/${token}/details`, { method: 'PATCH', body }); toast({ title: L('تم تحديث بيانات التوصيل', 'Delivery details updated') }); setEditing(false); setF({ name: '', phone: '', address: '', notes: '' }); await reload(); }
    catch (x) { setErr(x.fields?.phone ? L('رقم الموبايل غير صحيح.', 'Invalid mobile number.') : x.code === 'cannot_edit' ? L('الطلب خرج للتوصيل ومش ينفع يتعدّل. كلمنا واتساب.', 'The order is on its way and cannot be edited. Please message us.') : L('راجع البيانات وحاول تاني.', 'Please check the details and try again.')); }
    setBusy('');
  };
  return (
    <section className="mt-5 rounded-3xl border border-line bg-elevated p-5 sm:p-6">
      <h2 className="mb-3 font-semibold">{L('عايز تغيّر حاجة في الطلب؟', 'Need to change something?')}</h2>
      <div className="flex flex-wrap gap-2">
        {order.canEdit && <Button size="sm" variant="outline" icon={Pencil} onClick={() => { setEditing((v) => !v); setConfirmCancel(false); }}>{L('تعديل بيانات التوصيل', 'Edit delivery details')}</Button>}
        {order.canCancel && <Button size="sm" variant="outline" icon={XCircle} onClick={() => { setConfirmCancel((v) => !v); setEditing(false); }}>{L('إلغاء الطلب', 'Cancel order')}</Button>}
        <Button size="sm" variant="ghost" icon={MessageCircle} href={wa} target="_blank" rel="noreferrer">{L('كلمنا واتساب', 'Message us')}</Button>
      </div>
      {!order.canCancel && <p className="mt-3 text-xs text-muted">{L('الطلب بدأ يتجهّز، فالإلغاء بقى من خلال الواتساب.', 'The order is being prepared, so cancelling is through WhatsApp.')}</p>}
      {confirmCancel && (
        <div className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">{L('متأكد إنك عاوز تلغي الطلب ده؟', 'Cancel this order?')}</p>
          {multi && <p className="mt-1 text-xs">{L('ده بيلغي طلب المحل ده بس. باقي المحلات في السلة هتكمل، ورسوم التوصيل ممكن تتغير.', 'This cancels only this shop. Other shops in the basket continue and the delivery fee may change.')}</p>}
          <p className="mt-3 font-medium">{L('ليه؟ بيساعدنا نتحسن', 'Why? It helps us improve')}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{SHOPPER_REASONS.map(([k, a, e]) => <button key={k} type="button" aria-pressed={reason === k} onClick={() => setReason(k)} className={`h-9 rounded-full border px-3.5 text-[13px] font-medium ${reason === k ? 'border-red-800 bg-red-800 text-white' : 'border-red-200 bg-white'}`}>{L(a, e)}</button>)}</div>
          <div className="mt-3 flex gap-2"><Button size="sm" variant="brand" disabled={!reason} loading={busy === 'cancel'} onClick={cancel}>{L('أيوه، إلغاء', 'Yes, cancel')}</Button><Button size="sm" variant="outline" onClick={() => setConfirmCancel(false)}>{L('لأ، سيبه', 'No, keep it')}</Button></div>
        </div>
      )}
      {editing && (
        <form onSubmit={save} className="mt-4 space-y-3 rounded-2xl bg-surface p-4">
          <p className="text-xs leading-5 text-muted">{L('اكتب بس اللي عاوز تغيّره. المنطقة مش بتتغير من هنا لأن سعر التوصيل مرتبط بيها؛ لو محتاج تغيّرها كلمنا واتساب.', 'Fill only what you want to change. The area cannot be changed here because the delivery price depends on it; message us for that.')}{multi ? ' ' + L('التعديل بيتطبق على كل محلات السلة.', 'Changes apply to every shop in the basket.') : ''}</p>
          <Field label={L('الاسم', 'Name')}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>
          <Field label={L('رقم الموبايل', 'Mobile number')}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="01XXXXXXXXX" className="text-start" /></Field>
          <Field label={L('العنوان الجديد بالتفصيل', 'New full address')}><Textarea rows={2} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder={L('الشارع ورقم العمارة والدور وأقرب علامة', 'Street, building, floor, landmark')} /></Field>
          <Field label={L('ملاحظات للمندوب', 'Note for the courier')}><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          {err && <p role="alert" className="text-[13px] font-medium text-sale">{err}</p>}
          <Button type="submit" loading={busy === 'save'}>{L('حفظ التعديل', 'Save changes')}</Button>
        </form>
      )}
    </section>
  );
}

export default function Track() {
  const { token } = useParams();
  return token ? <ByToken token={token} /> : <Lookup />;
}
