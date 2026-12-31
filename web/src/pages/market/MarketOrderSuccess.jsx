import { useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Check, PackageSearch, Store, MessageCircle } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import InviteStrip from '../../components/market/InviteStrip.jsx';
import Button from '../../components/ui/Button.jsx';
import { pxPurchase } from '../../lib/pixel.js';

export default function MarketOrderSuccess() {
  const { state } = useLocation();
  const { lang } = useI18n();
  const ar = lang === 'ar';
  useEffect(() => { if (state?.orders?.length) pxPurchase(state.orders.map((o) => o.number).join(','), state.orders); }, [state]);
  if (!state?.orders?.length) return <Navigate to="/" replace />;
  const total = state.orders.reduce((sum, order) => sum + order.total, 0);
  const shipping = state.orders.reduce((sum, order) => sum + (order.shipping || 0), 0);
  const feePending = state.orders.some((order) => order.deliveryFeeStatus === 'pending');

  // Each store's WhatsApp message goes to that store's owner (never to the Twist team).
  const toWa = (raw) => { const d = String(raw || '').replace(/\D/g, ''); return !d ? null : d.startsWith('20') ? d : `20${d.replace(/^0/, '')}`; };
  // when the server already sent the order to the store on WhatsApp by itself, the customer must NOT be asked to send it manually
  const storeWaLinks = state.orders.map((o) => {
    const phone = toWa(o.storeWhatsapp);
    if (!phone || o.waAuto) return null;
    const msg = [
      `طلب جديد من Twist 🛍️`,
      `رقم الطلب: ${o.number}`,
      `الاسم: ${state.name || ''}`,
      state.phone ? `الموبايل: ${state.phone}` : null,
      `-----------------------`,
      `الإجمالي: ${formatMoney(o.total, lang)}`,
      o.trackToken ? `رابط متابعة الطلب:\n${window.location.origin}/track/${o.trackToken}` : null,
    ].filter(Boolean).join('\n');
    return { order: o, name: o.store?.[lang] || o.store?.ar || o.storeSlug, url: `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}` };
  }).filter(Boolean);
  // Auto-open only when there is exactly one store; with several, the customer taps each store's button.
  const autoUrl = storeWaLinks.length === 1 && state.orders.length === 1 ? storeWaLinks[0].url : null;

  useEffect(() => {
    if (state?.autoOpenWa && autoUrl) {
      const timer = setTimeout(() => {
        window.open(autoUrl, '_blank');
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [state?.autoOpenWa, autoUrl]);

  return <div className="min-h-dvh"><MarketHeader /><main className="container max-w-2xl py-12 sm:py-20">
    <div className="text-center"><img src="/brand/st-confirmed.webp" alt="" width="800" height="600" className="mx-auto h-44 w-auto sm:h-52" /><h1 className="mt-5 font-display text-2xl font-bold">{ar ? `طلبك وصل يا ${state.name || ''}` : `Your order is in, ${state.name || ''}`}</h1><p className="mt-2 text-sm leading-6 text-muted">{ar ? 'كل محل هيجهز منتجاته في طلب مستقل، وTwist هتجمع الطلبات بعد ما تبقى جاهزة وتوصلها لك.' : 'Each store prepares a separate order. Twist collects the orders once they are ready and delivers them to you.'}</p>{feePending && <p className="mx-auto mt-4 max-w-lg rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">{ar ? 'رسوم التوصيل لسه مش مؤكدة. بعد تجهيز الطلبات وتحديد المسار، هنبعتلك السعر النهائي للموافقة قبل إرسال المندوب.' : 'Delivery is not priced yet. After the stores prepare your orders and Twist plans the route, we will send the final fee for approval before dispatch.'}</p>}</div>

    {/* What happens next: three plain steps so the customer knows what to expect */}
    <section className="mt-6 rounded-2xl border border-line bg-elevated p-4 sm:p-5" aria-label={ar ? 'إيه اللي هيحصل دلوقتي' : 'What happens next'}>
      <h2 className="text-sm font-bold">{ar ? 'إيه اللي هيحصل دلوقتي؟' : 'What happens next?'}</h2>
      <ol className="mt-3 space-y-3 text-sm leading-6">
        {[
          ar ? 'المحل بيأكد طلبك ويجهّزه.' : 'The store confirms and prepares your order.',
          feePending
            ? (ar ? 'هنكلمك على موبايلك بسعر الشحن قبل ما نبعت الطلب. لو مش مناسب نلغيه من غير أي مصاريف.' : 'We call you with the delivery price before we send the order. If it does not suit you, we cancel at no cost.')
            : (ar ? 'مندوب Twist بيستلم الطلب ويوصّله لحد باب بيتك، وغالبًا بيوصل خلال يوم.' : 'A Twist courier picks it up and brings it to your door, most often within a day.'),
          ar ? 'بتدفع كاش لما الطلب يوصلك. مفيش دفع مسبق.' : 'You pay cash when it arrives. Nothing is paid in advance.',
        ].map((text, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand">{i + 1}</span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </section>

    {/* Invite entry: the customer just ordered and is in a good mood; shows only while the admin has the referral tool on */}
    <InviteStrip wide className="mt-6" />

    {/* The system already messaged the store (and the customer) on WhatsApp: just tell the customer, no action needed */}
    {state.orders.some((o) => o.waAuto || o.customerWa) && <div className="mt-6 rounded-2xl border border-[#25D366]/40 bg-[#25D366]/10 p-4 text-center sm:p-5">
      <p className="text-base font-bold text-fg">{ar ? 'تمام، طلبك اتبعت ✅' : 'Done, your order was sent ✅'}</p>
      <p className="mt-1 text-xs text-muted sm:text-sm">{[
        state.orders.some((o) => o.waAuto) ? (ar ? 'بعتنا الطلب لصاحب المحل على واتساب تلقائياً، مش لازم تعمل حاجة.' : 'We sent your order to the store owner on WhatsApp automatically.') : '',
        state.orders.some((o) => o.customerWa) ? (ar ? 'وهتوصلك رسالة تأكيد على واتساب فيها زراير لمتابعة طلبك.' : 'You will also get a WhatsApp confirmation with buttons to follow your order.') : '',
      ].filter(Boolean).join(' ')}</p>
    </div>}

    {/* WhatsApp confirmation banner: one button per store, sent to the store owner */}
    {storeWaLinks.length > 0 && <div className="mt-6 rounded-2xl border border-[#25D366]/40 bg-[#25D366]/10 p-4 sm:p-5 text-center">
      <p className="text-base font-bold text-fg">
        {ar ? 'تأكيد أسرع لطلبك عبر واتساب 💬' : 'Faster confirmation via WhatsApp 💬'}
      </p>
      <p className="mt-1 text-xs sm:text-sm text-muted">
        {ar
          ? 'اضغط لإرسال تفاصيل طلبك لصاحب المحل على واتساب مباشرة لتأكيد الطلب وبدء التجهيز.'
          : 'Tap below to send your order details directly to the store owner on WhatsApp.'}
      </p>
      <div className="mt-3.5 flex flex-col items-center gap-2">
        {storeWaLinks.map((l) => <a
          key={l.order.number}
          href={l.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] font-bold text-neutral-900 shadow-sm transition hover:bg-[#20ba59] active:scale-[0.99] sm:w-auto sm:px-8"
        >
          <MessageCircle className="h-5 w-5 fill-white text-white" />
          {storeWaLinks.length > 1 ? (ar ? `واتساب ${l.name}` : `WhatsApp ${l.name}`) : (ar ? 'إرسال تفاصيل الطلب لصاحب المحل' : 'Send order to the store owner')}
        </a>)}
      </div>
    </div>}

    <div className="mt-8 space-y-3">{state.orders.map((order) => <section key={order.number} className="flex items-center gap-3 rounded-2xl border border-line bg-elevated p-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-brand"><Store className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{order.store?.[lang] || order.store?.ar || order.storeSlug}</p><p className="mt-1 text-xs text-muted">{ar ? 'رقم الطلب' : 'Order'}: <bdi dir="ltr">{order.number}</bdi></p></div><div className="text-end"><strong className="text-sm">{formatMoney(order.total, lang)}</strong>{order.shipping > 0 && <p className="mt-1 text-[11px] text-muted">{ar ? 'حصة رسوم توصيل Twist مرة واحدة' : 'Shared Twist delivery fee'}</p>}<Link to={`/track/${order.trackToken}`} className="mt-1 flex items-center justify-end gap-1 text-xs font-semibold text-brand"><PackageSearch className="h-3.5 w-3.5" />{ar ? 'تابعي الشحنة' : 'Track order'}</Link></div></section>)}</div>
    <section className="mt-4 rounded-2xl border border-line bg-elevated p-4">{!feePending && <div className="flex justify-between text-sm"><span className="text-muted">{ar ? 'توصيل Twist (مرة واحدة)' : 'Twist delivery (one fee)'}</span><span>{shipping ? formatMoney(shipping, lang) : (ar ? 'مجاني' : 'Free')}</span></div>}<div className="mt-2 flex justify-between border-t border-line pt-3 font-bold"><span>{feePending ? (ar ? 'قيمة المنتجات حاليًا' : 'Items subtotal so far') : (ar ? 'إجمالي الطلبات' : 'Order total')}</span><span>{formatMoney(total, lang)}{feePending && <span className="ms-1 text-xs font-normal text-muted">+</span>}</span></div><p className="mt-2 text-xs text-muted">{feePending ? (ar ? 'رسوم التوصيل هتتحدد لاحقًا، ومش مطلوب منك دفعها قبل موافقتك.' : 'Delivery will be priced later; you will not be asked to pay before approving it.') : (ar ? 'هتدفع الإجمالي مرة واحدة لمندوب Twist عند الاستلام.' : 'Pay the total once to the Twist courier on delivery.')}</p></section>

    <div className="mt-6 rounded-2xl border border-line bg-secondary/50 p-4 text-center sm:p-5">
      <p className="text-sm font-bold text-fg">
        {ar ? 'محتاج مساعدة أو استفسار بخصوص شحنتك؟' : 'Need help with your shipment?'}
      </p>
      <p className="mt-1 text-xs text-muted">
        {ar ? 'فريق خدمة عملاء Twist في بنها معاك ومتابع طلبياتك خطوة بخطوة' : 'Twist customer support in Banha is here to help'}
      </p>
      <a
        href={`https://wa.me/201206928670?text=${encodeURIComponent(ar ? `أهلاً Twist، بخصوص طلبي رقم ${state.orders.map((o) => o.number).join(' و ')}` : `Hi Twist, regarding my order ${state.orders.map((o) => o.number).join(', ')}`)}`}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-50 px-5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100"
      >
        <MessageCircle className="h-4 w-4 fill-emerald-600 text-emerald-600" />
        <span>{ar ? 'تواصل مع خدمة عملاء Twist على واتساب' : 'Chat with Twist Support on WhatsApp'}</span>
      </a>
    </div>

    <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center"><Button to="/track" variant="outline">{ar ? 'تتبّع طلبي برقم الموبايل' : 'Track by phone number'}</Button><Button to="/account" variant="outline">{ar ? 'طلباتي' : 'My orders'}</Button><Button to="/search">{ar ? 'كمّلي تسوق' : 'Continue shopping'}</Button></div>
  </main></div>;
}
