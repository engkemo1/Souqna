import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, MessageCircle, Phone, MapPin, Bell, Copy, Check, Gift, Radio, TrendingDown, X, Send, Smartphone } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum, fmtMoney, waLink } from './adminApi.js';
import { CommissionImpact } from './economics.jsx';
import { pageLabel } from './visitorParts.jsx';
import ExtrasSection from './VisitorsExtras.jsx';
import { arPlace, RichText, Code } from './visitorText.jsx';

const CAIRO = { timeZone: 'Africa/Cairo' };
const ago = (s) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(s)) / 60000));
  if (m < 1) return 'دلوقتي';
  if (m < 60) return `من ${fmtNum(m)} د`;
  if (m < 1440) return `من ${fmtNum(Math.round(m / 60))} س`;
  return `من ${fmtNum(Math.round(m / 1440))} يوم`;
};
const tm = (s) => new Date(s).toLocaleTimeString('ar-EG', { ...CAIRO, hour: 'numeric', minute: '2-digit' });
const short = (id) => (id || '').slice(0, 4).toUpperCase();
const SITE = typeof window !== 'undefined' ? window.location.origin : '';

/* ───────── alerts + live ticker (shown above the visitor list) ───────── */
export function AlertsBar({ alerts, onSeen, onOpen }) {
  if (!alerts?.items?.length) return null;
  const unseen = alerts.unseen || 0;
  return (
    <section className="mb-5 rounded-2xl border border-red-200 bg-red-50/60 p-3.5" aria-label="تنبيهات الزوار">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-red-800"><Bell className="h-4 w-4" />تنبيهات آخر ٢٤ ساعة{unseen > 0 && <span className="rounded-full bg-red-600 px-2 text-[11px] text-white">{fmtNum(unseen)} جديد</span>}</h2>
        {unseen > 0 && <button type="button" onClick={onSeen} className="text-xs font-semibold text-red-800 underline">تمام، شوفتهم</button>}
      </div>
      <ul className="space-y-1.5">
        {alerts.items.slice(0, 5).map((a) => (
          <li key={a.id}>
            <button type="button" disabled={!a.sid} onClick={() => a.sid && onOpen(a.sid)} className={`block w-full rounded-xl px-2.5 py-1.5 text-start text-[13px] leading-6 ${a.seen ? 'text-muted' : 'bg-white font-medium text-red-900'}`}>
              <span className="me-2 text-[11px] text-muted tabular">{tm(a.ts)}</span><span className="break-words" dir="auto"><RichText text={a.text} /></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const FEED_AR = { page: 'فتح', search: 'بحث عن', cart: 'ضاف للسلة', checkout: 'دخل صفحة الدفع', order: 'كمّل طلب ✅', place: 'حدد منطقته', error: 'خطأ', api_error: 'فشل طلب', stylist: 'سأل تويلا' };
export function LiveFeed({ onOpen }) {
  const { data } = useAdminApi('/visitors/feed', { every: 10000 });
  const items = data?.items || [];
  if (!items.length) return null;
  return (
    <section className="mb-5 rounded-2xl border border-line bg-elevated p-3.5" aria-label="آخر حركة">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-bold"><Radio className="h-4 w-4 text-emerald-600" />بيحصل دلوقتي <span className="text-[11px] font-normal text-muted">(آخر ١٥ دقيقة)</span></h2>
      <ul className="max-h-56 space-y-0.5 overflow-y-auto">
        {items.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => onOpen(e.sid)} className="flex w-full items-baseline gap-2 rounded-lg px-1.5 py-1 text-start text-[12.5px] hover:bg-fg/[0.04]">
              <span className="shrink-0 text-[11px] text-muted tabular">{tm(e.ts)}</span>
              <span className="min-w-0 flex-1 truncate"><Code id={e.vid} className="font-bold" />{e.place ? <span className="text-muted"> ({arPlace(e.place)})</span> : null} {FEED_AR[e.type] || e.type} <span className={e.type === 'error' || e.type === 'api_error' ? 'text-red-700' : 'text-muted'}>{e.type === 'page' ? pageLabel(e.path, e.label) : e.type === 'order' ? '' : e.label || ''}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ───────── offer sheet ───────── */
const KINDS = [
  { id: 'percentage', label: 'خصم %', hint: '١٠٪' , value: 10 },
  { id: 'fixed', label: 'خصم بمبلغ', hint: '٥٠ ج.م', value: 50 },
  { id: 'free_shipping', label: 'شحن مجاني', hint: '', value: 0 },
  { id: 'none', label: 'رسالة بس', hint: 'من غير خصم', value: 0 },
];
const TEMPLATES = (kind) => {
  const link = `${SITE}/market-cart?src=whatsapp&camp=cart_recovery`;
  if (kind === 'none') return [
    { id: 'soft', label: 'تذكير لطيف', text: `أهلاً {name} 👋\nأنا من فريق Twist.\nلاحظنا إن سلتك لسه فيها:\n{items}\nإجمالي السلة {total} ج.م.\nلو واقفلك أي حاجة (مقاس، لون، توصيل أو دفع) ابعتلي هنا وأخلصهالك فورًا.\n\nكمّل طلبك في أقل من دقيقة من هنا 👇\n${link}` },
    { id: 'stock', label: 'الكمية محدودة', text: `أهلاً {name} ✨\nاللي اخترته في سلتك عليه إقبال كبير:\n{items}\nالكمية ممكن تخلص في أي وقت، وإحنا حجزناها لك لحد دلوقتي.\n\nأكّد طلبك قبل ما يخلص 👇\n${link}` },
    { id: 'help', label: 'عرض مساعدة', text: `أهلاً {name}،\nحصلتلك أي مشكلة وانت بتكمّل طلبك؟ 🙏\nسلتك ({items}) لسه محفوظة، وفريق Twist جاهز يساعدك في أي خطوة: المقاس، التوصيل أو الدفع.\n\nارجع لسلتك من هنا 👇\n${link}` },
  ];
  return [
    { id: 'gift', label: 'هدية للعودة', text: `أهلاً {name} 🎁\nجهزنا لك هدية على سلتك:\n{items}\n\n✅ {discount} بكود {code}\n⏳ صالح لمدة {days} أيام ولمرة واحدة ليك إنت بس.\n\nافتح سلتك واستلم هديتك 👇\n${link}&coupon={code}` },
    { id: 'urgent', label: 'مستعجل', text: `{name}، عرضك بيخلص قريب ⏳\n{discount} على طلبك:\n{items}\nالكود: {code} (صالح {days} أيام بس).\nاستخدمه عند الدفع قبل ما يخلص 👇\n${link}&coupon={code}` },
    { id: 'short', label: 'قصيرة ومباشرة', text: `أهلاً {name} 👋 {discount} على سلتك بكود {code}.\nكمّل طلبك من هنا 👇\n${link}&coupon={code}` },
  ];
};
const fill = (text, v) => text.replaceAll('{name}', (v.name || '').split(' ')[0] || 'يا فندم').replaceAll('{items}', v.items || 'منتجاتك').replaceAll('{total}', String(v.cart_value || ''));

export function OfferSheet({ v, onClose, onSent }) {
  const toast = useToast();
  const [kind, setKind] = useState('percentage');
  const [value, setValue] = useState(10);
  const [days, setDays] = useState(3);
  const [tpl, setTpl] = useState(0);
  const tpls = useMemo(() => TEMPLATES(kind), [kind]);
  const [message, setMessage] = useState(() => fill(TEMPLATES('percentage')[0].text, v));
  const [push, setPush] = useState(true);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [waCfg, setWaCfg] = useState(null);
  const [useTpl, setUseTpl] = useState(false);
  const [urgent, setUrgent] = useState(false);
  useEffect(() => { let on = true; if (v.phone) adminApi('/visitors/wa-ready').then((r) => on && setWaCfg(r)).catch(() => {}); return () => { on = false; }; }, [v.phone]);
  const waStyle = kind === 'none' ? 'calm' : (urgent && waCfg?.styles?.urgent) || !waCfg?.styles?.gift ? (kind === 'none' ? 'calm' : 'urgent') : 'gift';
  const waOk = !!(waCfg?.ready && v.phone && waCfg.styles?.[waStyle]);
  const [copied, setCopied] = useState(false);
  const pick = (k) => { setKind(k.id); setValue(k.value); setTpl(0); setMessage(fill(TEMPLATES(k.id)[0].text, v)); };
  const total = v.cart_value || 0;
  const after = kind === 'percentage' ? Math.round(total * (1 - value / 100)) : kind === 'fixed' ? Math.max(0, total - value) : total;
  const send = async () => {
    setBusy(true);
    try {
      const r = await adminApi(`/visitors/${v.id}/offer`, { method: 'POST', body: { kind, value: Number(value) || 0, days: Number(days) || 3, message, push: push && v.push_devices > 0, ...(useTpl && waOk ? { wa_style: waStyle } : {}) } });
      setRes(r); onSent?.();
    } catch (e) { toast({ tone: 'error', title: e.message }); } finally { setBusy(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(res.text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { toast({ tone: 'error', title: 'مقدرناش ننسخ، حدد الرسالة وانسخها بإيدك' }); } };
  return (
    <Sheet open onClose={onClose} title={res ? 'العرض جاهز' : 'ابعت عرض لزائر السلة'} description={`${v.name || `زائر #${short(v.vid)}`}${v.phone ? ` · ${v.phone}` : ''}`}>
      {res ? (
        <div className="space-y-3">
          {res.code && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">اتعمل كود <b dir="ltr" className="tabular">{res.code}</b> — لزائر واحد ولمرة واحدة، صالح لحد {res.expires}.</p>}
          {res.on_site && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">العرض مستنيه على الموقع: هيظهرله كارت أول ما يفتح Twist تاني، حتى لو مش مفعّل الإشعارات.</p>}
          {res.pushed && <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">✅ وصله إشعار على موبايله.</p>}
          {res.wa_sent === true && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">✅ اتبعتت على واتساب من رقم الشركة.</p>}
          {res.wa_sent === false && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-900">مقدرناش نبعت من رقم الشركة: {res.wa_error}. تقدر تبعتها يدوي من الزرار اللي تحت.</p>}
          <pre className="whitespace-pre-wrap break-words rounded-xl bg-fg/[0.05] p-3 text-[13px] leading-6" style={{ fontFamily: 'inherit' }}>{res.text}</pre>
          <div className="flex flex-wrap gap-2">
            {res.phone ? <a href={waLink(res.phone, res.text)} target="_blank" rel="noreferrer" className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-white"><MessageCircle className="h-4 w-4" />افتح واتساب وابعتها</a> : <p className="w-full rounded-xl bg-amber-50 p-3 text-sm text-amber-900">مفيش رقم للزائر ده. انسخ الرسالة وابعتها بأي وسيلة (أو اعتمد على الإشعار لو اتبعت).</p>}
            <button type="button" onClick={copy} className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line px-5 text-sm font-semibold">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? 'اتنسخت' : 'نسخ الرسالة'}</button>
          </div>
          <p className="text-xs text-muted">الرسالة مبتتبعتش لوحدها على واتساب: انت اللي بتدوس إرسال.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-fg/[0.04] p-3 text-[13px]">
            <p className="mb-1 font-semibold">سلته ({fmtMoney(total)})</p>
            <ul className="space-y-0.5 text-muted">{(v.cart || []).map((x, i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{x.label}</span><span className="shrink-0 tabular">{fmtMoney(x.price)}</span></li>)}</ul>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-semibold">نوع العرض</p>
            <div className="grid grid-cols-2 gap-2">
              {KINDS.map((k) => <button key={k.id} type="button" onClick={() => pick(k)} aria-pressed={kind === k.id} className={`rounded-xl border p-2.5 text-start text-sm ${kind === k.id ? 'border-brand bg-secondary/60 font-bold' : 'border-line'}`}>{k.label}<span className="block text-[11px] font-normal text-muted">{k.hint}</span></button>)}
            </div>
          </div>
          {(kind === 'percentage' || kind === 'fixed') && (
            <div className="flex items-center gap-3">
              <label className="flex-1 text-sm">{kind === 'percentage' ? 'نسبة الخصم %' : 'مبلغ الخصم (ج.م)'}<input type="number" inputMode="numeric" min={1} max={kind === 'percentage' ? 90 : 5000} value={value} onChange={(e) => setValue(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line bg-elevated px-3 tabular" /></label>
              <p className="flex-1 text-xs text-muted">السلة بعد الخصم تقريبًا<b className="block text-base text-fg tabular">{fmtMoney(after)}</b></p>
            </div>
          )}
          {kind !== 'none' && <CommissionImpact avg={total} title="الخسارة قصاد عمولتك على السلة دي" spec={{ type: kind, value: Number(value) || 0, max_discount: null, min_subtotal: 0 }} />}
          {kind !== 'none' && <label className="block text-sm">صالح لكام يوم<input type="number" inputMode="numeric" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line bg-elevated px-3 tabular" /></label>}
          <div>
            <p className="mb-1.5 text-sm font-semibold">الرسالة</p>
            <div className="mb-2 flex flex-wrap gap-1.5">{tpls.map((t, i) => <button key={t.id} type="button" onClick={() => { setTpl(i); setMessage(fill(t.text, v)); }} className={`rounded-full border px-3 py-1 text-xs font-semibold ${tpl === i ? 'border-brand bg-secondary text-brand' : 'border-line'}`}>{t.label}</button>)}</div>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={6} maxLength={600} className="w-full rounded-xl border border-line bg-elevated p-3 text-[13px] leading-6" />
            <p className="text-[11px] text-muted">{'{code} {discount} {days}'} بتتبدل لوحدها لما تبعت. تقدر تعدّل الرسالة زي ما تحب.</p>
          </div>
          {waOk && (
            <div className="space-y-2 rounded-xl border border-line p-3">
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={useTpl} onChange={(e) => setUseTpl(e.target.checked)} className="mt-0.5 h-4 w-4" /><span><b>ابعتها واتساب من رقم الشركة تلقائي</b><span className="block text-xs text-muted">بقالب Meta المعتمد (مش بنص الرسالة اللي فوق). كل رسالة Meta بتحاسب عليها، فبتتبعت بس لو علّمت هنا.</span></span></label>
              {useTpl && kind !== 'none' && waCfg.styles.gift && waCfg.styles.urgent && <div className="flex gap-2 text-xs"><button type="button" onClick={() => setUrgent(false)} className={`rounded-full border px-3 py-1 ${!urgent ? 'border-brand bg-secondary/60 font-semibold' : 'border-line'}`}>هدية</button><button type="button" onClick={() => setUrgent(true)} className={`rounded-full border px-3 py-1 ${urgent ? 'border-brand bg-secondary/60 font-semibold' : 'border-line'}`}>مستعجل</button></div>}
            </div>
          )}
          {v.push_devices > 0
            ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} className="h-4 w-4" /><Smartphone className="h-4 w-4 text-muted" />ابعتله إشعار على موبايله كمان (هو مفعّل الإشعارات)</label>
            : <p className="text-xs text-muted">الزائر مش مفعّل الإشعارات: العرض هيظهرله كارت على الموقع أول ما يرجع، وتقدر كمان تبعته واتساب أو تنسخه.</p>}
          <button type="button" disabled={busy || message.trim().length < 3} onClick={send} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />{busy ? 'بجهّز…' : kind === 'none' ? 'جهّز الرسالة' : 'اعمل الكود وجهّز الرسالة'}</button>
        </div>
      )}
    </Sheet>
  );
}

/* ───────── abandoned carts ───────── */
/** One left cart as a small card in the sideways strip on the admin home: who, how much, what is in it, and icon buttons. */
function CartRow({ v, onOffer }) {
  const wa = v.phone && !v.opted_out ? waLink(v.phone, `أهلاً ${(v.name || '').split(' ')[0] || 'يا فندم'} 👋 سلتك على Twist لسه فيها: ${v.items || 'منتجاتك'} (إجمالي ${fmtNum(v.cart_value)} ج.م). محتاج مساعدة تكمّل طلبك؟\nكمّل طلبك من هنا: ${SITE}/market-cart?src=whatsapp&camp=cart_recovery`) : null;
  const state = v.offer_used ? 'اشترى بالعرض 🎉' : v.offer_at ? `اتبعتله عرض ${ago(v.offer_at)}` : v.opted_out ? 'موقّف الرسايل' : '';
  return (
    <li className="flex w-[210px] shrink-0 snap-start flex-col rounded-2xl border border-line bg-elevated p-3">
      <Link to={`/admin/visitors?visit=${v.id}`} className="block min-w-0 hover:opacity-80" aria-label={`افتح زيارة ${v.name || 'الزائر'}`}>
      <p className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-bold">{v.name || `زائر #${short(v.vid)}`}</span><span className="shrink-0 text-[11px] text-muted">{ago(v.last_seen)}</span></p>
      <p className="text-base font-bold tabular text-amber-700">{fmtMoney(v.cart_value)}</p>
      <p className="truncate text-xs text-muted" title={v.items}>{v.items || '—'}</p>
      </Link>
      <div className="mt-2 flex items-center gap-2">
        {!v.opted_out && <button type="button" onClick={onOffer} title={v.offer_at ? 'ابعت عرض تاني' : 'ابعت عرض'} aria-label={`ابعت عرض لـ ${v.name || 'الزائر'}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-white"><Gift className="h-4 w-4" /></button>}
        {wa && <a href={wa} target="_blank" rel="noreferrer" title="واتساب" aria-label={`واتساب ${v.name || ''}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#25D366] text-white"><MessageCircle className="h-4 w-4" /></a>}
        {state && <span className={`min-w-0 text-[11px] font-semibold leading-4 ${v.offer_used ? 'text-emerald-700' : v.opted_out ? 'text-red-700' : 'text-sky-700'}`}>{state}</span>}
      </div>
    </li>
  );
}

export function Abandoned({ ab, reload, onOpen, compact = false }) {
  const [offer, setOffer] = useState(null);
  if (!ab.total) return <p className="py-4 text-center text-sm text-emerald-700">مفيش حد سايب سلة بقيمة في الفترة دي 👌</p>;
  if (compact) {
    return (
      <div>
        <ul className="no-scrollbar -mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1">{ab.items.map((v) => <CartRow key={v.id} v={v} onOffer={() => setOffer(v)} />)}</ul>
        {offer && <OfferSheet v={offer} onClose={() => setOffer(null)} onSent={reload} />}
      </div>
    );
  }
  return (
    <div>
      <p className="mb-3 text-[13px] text-muted"><b className="text-fg">{fmtNum(ab.total)}</b> زائر سابوا سلات بقيمة <b className="text-amber-700">{fmtMoney(ab.value)}</b> · {fmtNum(ab.reachable)} منهم نقدر نكلمهم (كتبوا رقمهم أو مسجلين دخول).</p>
      <ul className="space-y-3">
        {ab.items.map((v) => (
          <li key={v.id} className="rounded-2xl border border-line bg-elevated p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold">{v.name || `زائر #${short(v.vid)}`} {v.name && <span className="text-[11px] font-normal text-muted">#{short(v.vid)}</span>}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12px] text-muted">
                  {v.phone ? <span className="inline-flex items-center gap-1" dir="ltr"><Phone className="h-3 w-3" />{v.phone}</span> : <span>مفيش رقم</span>}
                  {(v.declared_place || v.city) && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{v.declared_place || [v.city, v.region].filter(Boolean).join('، ')}</span>}
                  <span>{ago(v.last_seen)}</span>
                </p>
              </div>
              <p className="shrink-0 text-end text-base font-bold tabular text-amber-700">{fmtMoney(v.cart_value)}</p>
            </div>
            <ul className="mt-2 space-y-0.5 border-t border-line pt-2 text-[13px]">
              {v.cart.map((x, i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{x.label}</span><span className="shrink-0 text-muted tabular">{fmtMoney(x.price)}</span></li>)}
            </ul>
            {v.offer_code || v.offer_at ? (
              <p className={`mt-2 rounded-xl px-3 py-1.5 text-xs font-semibold ${v.offer_used ? 'bg-emerald-50 text-emerald-800' : 'bg-sky-50 text-sky-800'}`}>
                {v.offer_used ? '🎉 استخدم العرض واشترى' : `اتبعتله عرض ${ago(v.offer_at)}${v.offer_code ? ` (كود ${v.offer_code})` : ''} — لسه مكملش`}
              </p>
            ) : null}
            {v.opted_out && <p className="mt-2 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800">طلب إيقاف الرسايل التسويقية — متبعتلوش عروض.</p>}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {!v.opted_out && <button type="button" onClick={() => setOffer(v)} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-bold text-white"><Gift className="h-4 w-4" />{v.offer_at ? 'ابعت عرض تاني' : 'ابعت عرض'}</button>}
              {v.phone && !v.opted_out && <a href={waLink(v.phone, `أهلاً ${(v.name || '').split(' ')[0] || 'يا فندم'} 👋 سلتك على Twist لسه فيها: ${v.items || 'منتجاتك'} (إجمالي ${fmtNum(v.cart_value)} ج.م). محتاج مساعدة تكمّل طلبك؟\nكمّل طلبك من هنا: ${SITE}/market-cart?src=whatsapp&camp=cart_recovery`)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full bg-[#25D366] px-4 text-sm font-bold text-white"><MessageCircle className="h-4 w-4" />واتساب</a>}
              {onOpen && <button type="button" onClick={() => onOpen(v.id)} className="inline-flex h-10 items-center rounded-full border border-line px-4 text-sm font-medium">شوف رحلته</button>}
            </div>
          </li>
        ))}
      </ul>
      {offer && <OfferSheet v={offer} onClose={() => setOffer(null)} onSent={reload} />}
    </div>
  );
}

/* ───────── analytics tab ───────── */
const DAYS = ['السبت', 'الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة'];
const hourLabel = (h) => { const x = h % 12 || 12; return `${fmtNum(x)}${h < 12 ? 'ص' : 'م'}`; };

export function Insights({ range, onSearch, onOpen }) {
  const { data, error, loading, reload } = useAdminApi(`/visitors/insights?range=${range}`, { every: 60000 });
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <div className="space-y-4">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)}</div>;
  const { funnel, products, paths, govs, heat, bounced } = data;
  const top = funnel.steps[0]?.n || 0;
  const notCarted = products.filter((p) => p.viewers >= 2 && p.rate < 15).slice(0, 8);
  const gmax = Math.max(1, ...govs.map((g) => g.n));
  const hmax = Math.max(1, ...heat.grid.flatMap((r) => Array.from({ length: 12 }, (_, i) => r[i * 2] + r[i * 2 + 1])));
  return (
    <div className="space-y-6">
      <Panel title="قمع التحويل" subtitle="كام واحد وصل لكل خطوة، وفين بنخسر الناس">
        {!top ? <p className="py-4 text-center text-sm text-muted">لسه مفيش زيارات في الفترة دي.</p> : (
          <>
            <ol className="space-y-2.5">
              {funnel.steps.map((s, i) => (
                <li key={s.key}>
                  <div className="mb-1 flex items-baseline justify-between text-[13px]"><span className="font-medium">{s.label}</span><span className="tabular"><b>{fmtNum(s.n)}</b>{i > 0 && s.ofPrev != null && <span className="text-muted"> · {fmtNum(s.ofPrev)}٪ من اللي قبله</span>}</span></div>
                  <div className="h-3 overflow-hidden rounded-full bg-fg/[0.07]"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (s.n / top) * 100)}%` }} /></div>
                </li>
              ))}
            </ol>
            {funnel.worst && <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900"><TrendingDown className="mt-0.5 h-4 w-4 shrink-0" />أكبر خسارة بين «{funnel.worst.from}» و«{funnel.worst.to}»: {fmtNum(funnel.worst.lost)} زائر ضاعوا (بيكملوا {fmtNum(funnel.worst.ofPrev)}٪ بس).</p>}
            {funnel.bySource?.length > 0 && (
              <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[320px] text-[12.5px]"><thead><tr className="text-muted"><th className="py-1 text-start font-medium">المصدر</th><th className="font-medium">زيارات</th><th className="font-medium">سلة</th><th className="font-medium">طلب</th></tr></thead>
                <tbody>{funnel.bySource.map((x) => <tr key={x.source} className="border-t border-line text-center"><td className="py-1.5 text-start font-medium">{{ app: 'الأبلكيشن', push: 'إشعار', whatsapp: 'واتساب', instagram: 'إنستجرام', facebook: 'فيسبوك', tiktok: 'تيك توك', youtube: 'يوتيوب', google: 'جوجل', direct: 'مباشر', other: 'تاني' }[x.source] || x.source}</td><td className="tabular">{fmtNum(x.visits)}</td><td className="tabular">{fmtNum(x.cart)}</td><td className="tabular">{fmtNum(x.ordered)}</td></tr>)}</tbody></table></div>
            )}
          </>
        )}
      </Panel>

      <ExtrasSection range={range} onOpen={onOpen} onSearch={onSearch} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="منتجات اتشافت ومحدش اشتراها" subtitle="ناس فتحتها كتير ونسبة الإضافة للسلة قليلة: راجع السعر أو الصور">
          {!notCarted.length ? <p className="py-4 text-center text-sm text-muted">مفيش منتجات بالمواصفات دي.</p> : (
            <ul className="divide-y divide-line">{notCarted.map((p) => <li key={p.path} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0 truncate text-sm font-medium">{pageLabel(p.path, p.title)}</span><span className="shrink-0 text-xs text-muted tabular">{fmtNum(p.viewers)} شافوه · {fmtNum(p.carts)} ضافوه</span></li>)}</ul>
          )}
        </Panel>
        <Panel title="أكتر المسارات تكرارًا" subtitle="الخطوات اللي الناس بتمشي عليها بالترتيب">
          {!paths.length ? <p className="py-4 text-center text-sm text-muted">لسه مفيش بيانات كفاية.</p> : (
            <ul className="divide-y divide-line">{paths.map((p, i) => <li key={i} className="py-2.5"><p className="text-[13px] font-medium leading-6">{p.path.join(' ← ')}</p><p className="text-xs text-muted">{fmtNum(p.n)} زائر{p.ordered ? ` · ${fmtNum(p.ordered)} طلبوا` : ''}</p></li>)}</ul>
          )}
          {bounced > 0 && <p className="mt-2 text-xs text-muted">{fmtNum(bounced)} زائر فتحوا صفحة واحدة ومشيوا.</p>}
        </Panel>
      </div>

      <Panel title="الزوار حسب المحافظة" subtitle="الأغمق = أكتر زوار · الرقم الأخضر = طلبوا. دوس على محافظة تشوف زوارها">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {govs.map((g) => (
            <button key={g.name} type="button" onClick={() => onSearch(g.name)} className="relative overflow-hidden rounded-xl border border-line p-2 text-start">
              <span className="absolute inset-0 bg-brand" style={{ opacity: 0.06 + 0.4 * (g.n / gmax) }} aria-hidden />
              <span className="relative block truncate text-[12.5px] font-bold">{g.name}</span>
              <span className="relative block text-[11px] tabular">{fmtNum(g.n)} زائر{g.ordered ? <b className="text-emerald-700"> · {fmtNum(g.ordered)} طلب</b> : ''}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="ساعات الذروة" subtitle={`آخر ٣٠ يوم (توقيت القاهرة) — ${heat.total ? `أكتر وقت: ${DAYS[heat.best.d]} الساعة ${hourLabel(heat.best.h)}` : 'لسه مفيش بيانات'}`}>
        <div className="grid gap-1" style={{ gridTemplateColumns: '3.2rem repeat(12, minmax(0, 1fr))' }} dir="rtl">
          <span />
          {Array.from({ length: 12 }, (_, i) => <span key={i} className="text-center text-[9px] text-muted">{i % 2 === 0 ? hourLabel(i * 2) : ''}</span>)}
          {heat.grid.map((row, d) => (
            <div key={d} className="contents">
              <span className="self-center text-[11px] text-muted">{DAYS[d]}</span>
              {Array.from({ length: 12 }, (_, i) => { const n = row[i * 2] + row[i * 2 + 1]; return <span key={i} title={`${DAYS[d]} ${hourLabel(i * 2)}: ${n} زيارة`} className="aspect-square rounded-[4px] bg-brand" style={{ opacity: n ? 0.12 + 0.88 * (n / hmax) : 0.04 }} />; })}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">كل مربع = ساعتين. ابعت إعلاناتك قبل الذروة بشوية.</p>
      </Panel>
    </div>
  );
}
