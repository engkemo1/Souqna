import { useEffect, useState } from 'react';
import { Smartphone, Monitor, Tablet, MapPin, Search as SearchIcon, ShoppingCart, CreditCard, CheckCircle2, AlertTriangle, LogOut, CornerUpLeft, Compass, MessageCircle, RefreshCw, ChevronDown, Radio, UserRound, Phone } from 'lucide-react';
import { PageHeader, FilterTabs, SearchInput, Pagination, Panel } from '../../components/dash/Kit.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useDebounced } from '../../lib/hooks.js';
import { adminApi, useAdminApi, fmtNum, fmtMoney } from './adminApi.js';
import { AlertsBar, LiveFeed, Insights } from './VisitorsInsights.jsx';
import { arPlace, Code, num0 } from './visitorText.jsx';

const SOURCE_AR = { push: 'إشعار على الموبايل', whatsapp: 'واتساب', instagram: 'إنستجرام', facebook: 'فيسبوك', tiktok: 'تيك توك', youtube: 'يوتيوب', google: 'بحث جوجل', direct: 'دخول مباشر', other: 'موقع تاني' };
const DEVICE_AR = { mobile: 'موبايل', tablet: 'تابلت', desktop: 'كمبيوتر' };
const DEVICE_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };
const RANGES = [{ value: 'today', label: 'النهارده' }, { value: 'yesterday', label: 'أمس' }, { value: '7d', label: 'آخر ٧ أيام' }, { value: '30d', label: 'آخر ٣٠ يوم' }];
const CAIRO = { timeZone: 'Africa/Cairo' };
const utc = (s) => new Date(s);
const tm = (s) => utc(s).toLocaleTimeString('ar-EG', { ...CAIRO, hour: 'numeric', minute: '2-digit' });
const tms = (s) => utc(s).toLocaleTimeString('ar-EG', { ...CAIRO, hour: 'numeric', minute: '2-digit', second: '2-digit' });
const dt = (s) => utc(s).toLocaleDateString('ar-EG', { ...CAIRO, day: 'numeric', month: 'short' });
const todayCairo = () => new Date().toLocaleDateString('en-CA', CAIRO);
const sameDay = (s) => utc(s).toLocaleDateString('en-CA', CAIRO) === todayCairo();
const stamp = (s) => (sameDay(s) ? tm(s) : `${dt(s)} ${tm(s)}`);

const CARRIER = /vodafone|orange|etisalat|e&|telecom egypt|\bwe\b|mobinil|egypt.*mobile/i;
const ipPlace = (s) => [s.city, s.region].filter(Boolean).map(arPlace).filter((x, i, a) => a.indexOf(x) === i).join('، ');

function span(a, b) {
  const sec = Math.max(0, Math.round((utc(b) - utc(a)) / 1000));
  if (sec < 45) return sec < 5 ? 'لحظات' : `${fmtNum(sec)} ث`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${fmtNum(m)} د`;
  return `${fmtNum(Math.floor(m / 60))} س ${fmtNum(m % 60)} د`;
}
const secs = (a, b) => Math.max(0, Math.round((utc(b) - utc(a)) / 1000));
const short = (id) => (id || '').slice(0, 4).toUpperCase();
const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/** A readable name for a page address. `title` (the page title the visitor saw) wins for products. */
export function pageLabel(path = '/', title = '') {
  const p = String(path || '/').replace(/\/+$/, '') || '/';
  const T = String(title || '').replace(/\s*[·|–-]\s*(تويست|Twist|سوقنا).*$/i, '').trim();
  const fixed = {
    '/': 'الصفحة الرئيسية', '/stores': 'دليل المحلات', '/search': 'نتايج البحث', '/categories': 'كل الأقسام', '/market-cart': 'السلة', '/market-checkout': 'صفحة الدفع وإتمام الطلب',
    '/market-order-success': 'تم الطلب ✅', '/favorites': 'المفضلة', '/compare': 'مقارنة منتجات', '/visual': 'بحث بالصورة', '/login': 'تسجيل الدخول', '/register': 'إنشاء حساب', '/track': 'تتبع طلب',
    '/account': 'حسابي', '/join': 'انضمام كمحل', '/legal': 'السياسات', '/request': 'طلب منتج', '/custom-design': 'تصميم خاص', '/services': 'الخدمات', '/play/banha': 'لعبة بنها',
  };
  if (fixed[p]) return fixed[p];
  let m;
  if ((m = p.match(/^\/c\/([^/]+)/))) return T || `قسم ${dec(m[1])}`;
  if ((m = p.match(/^\/s\/([^/]+)\/p\/([^/]+)/))) return T ? `منتج: ${T}` : `منتج ${dec(m[2])} (${dec(m[1])})`;
  if ((m = p.match(/^\/s\/([^/]+)\/(shop|categories|search|favorites|cart|checkout)$/))) {
    const w = { shop: 'كل المنتجات', categories: 'الأقسام', search: 'بحث', favorites: 'المفضلة', cart: 'السلة', checkout: 'الدفع' }[m[2]];
    return `${w} — محل ${dec(m[1])}`;
  }
  if ((m = p.match(/^\/s\/([^/]+)\/order\//))) return `تم الطلب ✅ — محل ${dec(m[1])}`;
  if ((m = p.match(/^\/s\/([^/]+)$/))) return `صفحة محل ${dec(m[1])}`;
  if (p.startsWith('/track/')) return 'تتبع طلب (من رابط)';
  if (p.startsWith('/request/')) return 'متابعة طلب منتج';
  if (p.startsWith('/look/') || p.startsWith('/look-of-day')) return 'لوك / تنسيق';
  if (p.startsWith('/a/')) return `إعلان ${dec(p.slice(3))}`;
  if (p.startsWith('/legal/')) return 'السياسات';
  return T || p;
}

/** Plain-language hint for a failed request / script error line. */
function hintOf(label = '') {
  const l = String(label);
  if (/no connection|network/i.test(l)) return 'النت قطع عنده أو السيرفر مردّش.';
  if (/already_exists|duplicate| 409/i.test(l)) return 'بيان مكرر (زي رقم أوردر) — مشكلة عندنا.';
  if (/ 429|rate_limited/i.test(l)) return 'عمل طلبات كتير ورا بعض فاتمنع لحظات.';
  if (/ 422|validation/i.test(l)) return 'بيانات ناقصة أو غلط في الفورم.';
  if (/ 5\d\d/.test(l)) return 'مشكلة عندنا في السيرفر.';
  if (/ 404/.test(l)) return 'حاجة مش موجودة (رابط قديم أو محذوف).';
  if (/delivery_fee_changed/.test(l)) return 'مصاريف الشحن اتغيرت وقت الدفع.';
  return '';
}

/** «No connection» lines are almost always one event (server restarting during a deploy, or the visitor's signal) — shown as ONE row at the end so the real faults (404s, script errors) stay on top. */
function groupNetErrors(list = []) {
  const net = list.filter((x) => /no connection/i.test(x.label));
  const rest = list.filter((x) => !/no connection/i.test(x.label));
  if (!net.length) return rest;
  const last = net.reduce((m, x) => (x.last_at > m ? x.last_at : m), '');
  return [...rest, { type: 'api_error', label: `النت قطع أو السيرفر مردّش — ${fmtNum(net.length)} طلب مختلف`, times: net.reduce((n, x) => n + x.times, 0), visitors: Math.max(...net.map((x) => x.visitors)), last_at: last,
    hint: 'غالبًا وقت نشر أو إعادة تشغيل السيرفر. لو اتكرر في وقت عادي يبقى فيه مشكلة في السيرفر (الموقع بيحاول تاني لوحده دلوقتي قبل ما يبين للزائر).' }];
}

function describe(e) {
  switch (e.type) {
    case 'page': return { icon: Compass, tone: 'text-muted', text: pageLabel(e.path, e.label), sub: e.path };
    case 'search': return e.n === 0
      ? { icon: SearchIcon, tone: 'text-red-600', text: `بحث عن «${e.label}» — مفيش نتايج`, bad: true }
      : { icon: SearchIcon, tone: 'text-sky-700', text: `بحث عن «${e.label}»${e.n != null ? ` — ${fmtNum(e.n)} نتيجة` : ''}` };
    case 'stylist': return { icon: MessageCircle, tone: 'text-violet-700', text: `سأل تويلا: «${e.label}»` };
    case 'cart': return { icon: ShoppingCart, tone: 'text-brand', text: e.label ? `حط في السلة: ${e.label}` : 'حط منتج في السلة' };
    case 'place': return { icon: MapPin, tone: 'text-emerald-700', text: `حدد منطقته: ${e.label}${e.n === 1 ? ' (على الخريطة)' : ' (كتبها أو اختارها)'}`, good: true };
    case 'checkout': return { icon: CreditCard, tone: 'text-brand', text: 'دخل صفحة الدفع' };
    case 'order': return { icon: CheckCircle2, tone: 'text-emerald-600', text: 'كمّل الطلب بنجاح', good: true };
    case 'api_error': return { icon: AlertTriangle, tone: 'text-red-600', text: `فشل طلب: ${e.label}`, bad: true, hint: hintOf(e.label), ltr: true };
    case 'error': return { icon: AlertTriangle, tone: 'text-red-600', text: `خطأ في الصفحة: ${e.label}`, bad: true, hint: 'خطأ برمجي ظهر عنده (ممكن الصفحة ما اشتغلتش صح).', ltr: true };
    case 'field': return { icon: CreditCard, tone: e.n ? 'text-muted' : 'text-amber-700', text: `${e.n ? 'كتب في' : 'دخل ومكتبش في'} خانة ${{ name: 'الاسم', phone: 'رقم الموبايل', governorate: 'المحافظة', city: 'المنطقة', address: 'العنوان', map: 'الخريطة', coupon: 'كود الخصم', notes: 'الملاحظات' }[e.label] || e.label}`, soft: true };
    case 'perf': return { icon: Compass, tone: 'text-muted', text: `أول صفحة فتحت في ${(e.n / 1000).toFixed(1)} ثانية`, soft: true };
    case 'leave': return { icon: LogOut, tone: 'text-muted', text: 'ساب الصفحة (قفل أو راح لتطبيق تاني)', soft: true };
    case 'return': return { icon: CornerUpLeft, tone: 'text-muted', text: 'رجع للموقع', soft: true };
    default: return { icon: Compass, tone: 'text-muted', text: e.type };
  }
}

function Timeline({ events, session }) {
  if (!events.length) return <p className="py-3 text-sm text-muted">مفيش حركة متسجلة.</p>;
  return (
    <ol className="relative space-y-0.5 border-s-2 border-line ps-4">
      {events.map((e, i) => {
        const d = describe(e);
        const Icon = d.icon;
        const next = events[i + 1];
        const stay = e.type === 'page' && next ? secs(e.ts, next.ts) : null;
        return (
          <li key={e.id} className={`relative rounded-xl px-2 py-1.5 ${d.bad ? 'bg-red-50' : d.good ? 'bg-emerald-50' : ''}`}>
            <span className={`absolute -start-[25px] top-2 grid h-4 w-4 place-items-center rounded-full bg-elevated ring-2 ring-line ${d.tone}`}><Icon className="h-3 w-3" /></span>
            <div className="flex items-start justify-between gap-3">
              <p className={`min-w-0 text-[13px] leading-6 ${d.soft ? 'text-muted' : 'font-medium'} ${d.bad ? 'text-red-800' : ''}`}><span className={d.ltr ? 'break-words' : ''} dir={d.ltr ? 'auto' : undefined}>{d.text}</span></p>
              <span className="shrink-0 text-[11px] tabular text-muted">{tms(e.ts)}</span>
            </div>
            {d.sub && <p className="truncate text-[11px] text-muted" dir="ltr">{d.sub}</p>}
            {d.hint && <p className="text-xs text-red-700">{d.hint}</p>}
            {stay != null && stay >= 3 && <p className="text-[11px] text-muted">فضل {span(e.ts, next.ts)}</p>}
          </li>
        );
      })}
      {session.live && <li className="px-2 py-1.5 text-[13px] font-semibold text-emerald-700">● لسه على الموقع دلوقتي</li>}
    </ol>
  );
}

function Detail({ sid, live }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let off = false;
    const load = () => adminApi(`/visitors/${sid}`).then((r) => { if (!off) { setD(r); setErr(null); } }).catch((e) => { if (!off) setErr(e); });
    load();
    const id = live ? setInterval(load, 15000) : null;
    return () => { off = true; if (id) clearInterval(id); };
  }, [sid, live]);
  if (err && !d) return <p className="py-3 text-sm text-red-600">{err.message}</p>;
  if (!d) return <Skeleton className="my-3 h-24 w-full rounded-xl" />;
  const s = d.session;
  return (
    <div className="mt-3 border-t border-line pt-3">
      <dl className="mb-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px] sm:grid-cols-4">
        <div><dt className="text-muted">دخل الساعة</dt><dd className="font-semibold">{stamp(s.started_at)}</dd></div>
        <div><dt className="text-muted">آخر حركة</dt><dd className="font-semibold">{stamp(s.last_seen)} · قعد {span(s.started_at, s.last_seen)}</dd></div>
        <div><dt className="text-muted">جاي من</dt><dd className="font-semibold">{SOURCE_AR[s.source] || s.source}{s.camp ? ` · ${s.camp}` : ''}{s.referrer ? ` (${s.referrer})` : ''}</dd></div>
        <div><dt className="text-muted">الجهاز</dt><dd className="font-semibold">{[DEVICE_AR[s.device], s.os, s.browser].filter(Boolean).join(' · ')}{s.screen ? ` · ${s.screen}` : ''}</dd></div>
        {(s.contact_phone || s.buyer_phone) && <div className="col-span-2"><dt className="text-muted">الاسم والرقم (اللي كتبه في الدفع أو حسابه)</dt><dd className="font-semibold" dir="auto">{s.contact_name || s.buyer_name || 'بدون اسم'} · <span dir="ltr">{s.contact_phone || s.buyer_phone}</span></dd></div>}
        {s.cart_value > 0 && <div><dt className="text-muted">قيمة سلته</dt><dd className="font-semibold">{fmtMoney(s.cart_value)}</dd></div>}
        {s.order_numbers && <div><dt className="text-muted">رقم الطلب</dt><dd className="font-semibold" dir="ltr" style={{ textAlign: 'right' }}>{s.order_numbers.split(',').join(' · ')}</dd></div>}
        {s.offer_at && <div className="col-span-2"><dt className="text-muted">العرض المبعوت</dt><dd className="font-semibold">{s.offer_code ? `كود ${s.offer_code} · ` : 'رسالة بس · '}{stamp(s.offer_at)}{s.offer_used ? ' · استخدمه واشترى 🎉' : ''}</dd></div>}
        {s.declared_place && <div className="col-span-2"><dt className="text-muted">المكان المؤكد</dt><dd className="font-semibold text-emerald-700">{s.declared_place} <span className="text-[11px] font-normal">({s.declared_via === 'gps' ? 'حدده على الخريطة' : 'كتبه أو اختاره في صفحة الدفع'})</span></dd></div>}
        <div className="col-span-2"><dt className="text-muted">{s.declared_place ? 'مكان الإنترنت (تقريبي)' : 'المكان التقريبي (من الإنترنت)'}</dt><dd className="font-semibold">{[s.city, s.region, s.country].filter(Boolean).map(arPlace).filter((x, i, a) => a.indexOf(x) === i).join('، ') || (s.geo_state === 'private' ? 'عنوان داخلي (تجربة)' : s.geo_state === 'fail' ? 'ماقدرناش نحدد' : 'بيتحدد…')}{s.isp ? ` — شبكة: ${s.isp}` : ''}
          {!s.declared_place && CARRIER.test(s.isp || '') && <span className="mt-0.5 block text-[11px] font-normal text-amber-700">شبكة موبايل: المدينة دي ممكن تكون بعيدة عن مكانه الفعلي. المكان المؤكد بيظهر لما يوصل لصفحة الدفع.</span>}</dd></div>
        <div className="col-span-2"><dt className="text-muted">IP (مخفي آخره)</dt><dd className="font-semibold" dir="ltr" style={{ textAlign: 'right' }}>{s.ip_mask || '—'}</dd></div>
      </dl>
      <Timeline events={d.events} session={s} />
      {d.earlier.length > 0 && (
        <div className="mt-4 rounded-xl bg-fg/[0.04] p-3">
          <p className="mb-1.5 text-xs font-semibold">زيارات قديمة لنفس الجهاز ({fmtNum(d.earlier.length)})</p>
          <ul className="space-y-1 text-xs text-muted">
            {d.earlier.map((x) => <li key={x.id}>{dt(x.started_at)} {tm(x.started_at)} — {fmtNum(x.pages)} صفحة{x.searches ? ` · ${fmtNum(x.searches)} بحث` : ''}{x.orders ? ' · طلب ✅' : ''}{x.errors ? ' · ⚠ مشكلة' : ''}{x.last_path ? ` · خرج من ${pageLabel(x.last_path)}` : ''}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

const Chip = ({ children, tone = 'neutral' }) => (
  <span className={`inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${{ neutral: 'bg-fg/[0.07] text-fg', green: 'bg-emerald-50 text-emerald-700', red: 'bg-red-50 text-red-700', amber: 'bg-amber-50 text-amber-800', sky: 'bg-sky-50 text-sky-700', brand: 'bg-secondary text-brand' }[tone]}`}>{children}</span>
);

function SessionCard({ s, open, onToggle }) {
  const Dev = DEVICE_ICON[s.device] || Smartphone;
  const place = s.declared_place || ipPlace(s) || (s.country && s.country !== 'مصر' ? s.country : '');
  const foreign = s.country && s.country !== 'مصر';
  return (
    <li className={`rounded-2xl border bg-elevated ${s.errors ? 'border-red-200' : 'border-line'}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="block w-full p-3.5 text-start sm:p-4">
        <div className="flex items-start gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${s.live ? 'bg-emerald-50 text-emerald-700' : 'bg-fg/[0.06] text-muted'}`}><Dev className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold">زائر <Code id={s.vid} /></span>
              {s.live && <Chip tone="green"><Radio className="h-3 w-3" />دلوقتي</Chip>}
              {s.prior > 0 ? <Chip tone="sky"><UserRound className="h-3 w-3" />راجع — زيارة {fmtNum(s.prior + 1)}</Chip> : <Chip>جديد</Chip>}
            </div>
            <p className="mt-0.5 text-[12px] text-muted">{stamp(s.started_at)} · قعد {span(s.started_at, s.last_seen)} · {fmtNum(s.pages)} صفحة</p>
          </div>
          <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} />
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
          <span className="inline-flex flex-wrap items-center gap-1"><MapPin className="h-3.5 w-3.5" />{place || (s.geo_state === 'private' ? 'تجربة محلية' : s.geo_state === 'fail' ? 'مكان مجهول' : 'بيتحدد…')}{foreign && !s.declared_place ? ` (${s.country})` : ''}{place && (s.declared_place ? <span className="rounded-full bg-emerald-50 px-1.5 text-[10px] font-semibold text-emerald-700">مؤكد</span> : <span className="rounded-full bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-800">تقريبي</span>)}</span>
          <span>{SOURCE_AR[s.source] || s.source}</span>
          <span>{[DEVICE_AR[s.device], s.browser].filter(Boolean).join(' · ')}</span>
        </p>
        <p className="mt-2 text-[13px] leading-6">
          <span className="text-muted">دخل من </span><b>{pageLabel(s.landing)}</b>
          {s.last_path && s.last_path !== s.landing && <><span className="text-muted"> ← آخر صفحة </span><b>{pageLabel(s.last_path)}</b></>}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {s.orders > 0 && <Chip tone="green"><CheckCircle2 className="h-3 w-3" />طلب{s.order_numbers ? <span dir="ltr">{s.order_numbers.split(',').join(' · ')}</span> : null}</Chip>}
          {s.orders === 0 && s.cart_value > 0 && <Chip tone="amber">سلته {fmtMoney(s.cart_value)}</Chip>}
          {(s.contact_phone || s.contact_name) && <Chip tone="brand"><Phone className="h-3 w-3" />{s.contact_name || 'ليه رقم'}</Chip>}
          {s.offer_at && <Chip tone="sky">اتبعتله عرض</Chip>}
          {s.heat === 'hot' && <Chip tone="red">سخن 🔥 {fmtNum(s.score)}</Chip>}{s.heat === 'warm' && <Chip tone="amber">دافي {fmtNum(s.score)}</Chip>}
          {s.orders === 0 && s.checkouts > 0 && <Chip tone="amber"><CreditCard className="h-3 w-3" />وصل للدفع ومكملش</Chip>}
          {s.orders === 0 && s.carts > 0 && s.checkouts === 0 && <Chip tone="amber"><ShoppingCart className="h-3 w-3" />حط في السلة ومشي</Chip>}
          {s.searches > 0 && <Chip tone={s.zero_searches ? 'red' : 'sky'}><SearchIcon className="h-3 w-3" /><span className="truncate">{s.queries}</span></Chip>}
          {s.zero_searches > 0 && <Chip tone="red">بحث من غير نتايج</Chip>}
          {s.errors > 0 && <Chip tone="red"><AlertTriangle className="h-3 w-3" />{fmtNum(s.errors)} مشكلة</Chip>}
        </div>
        {s.first_error && <p className="mt-1.5 line-clamp-2 break-words text-[11.5px] text-red-700" dir="auto">{s.first_error}</p>}
      </button>
      {open && <div className="px-3.5 pb-3.5 sm:px-4 sm:pb-4"><Detail sid={s.id} live={s.live} /></div>}
    </li>
  );
}

export default function Visitors() {
  const [range, setRange] = useState('today');
  const [filter, setFilter] = useState('all');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const [tab, setTab] = useState('visitors');
  const dq = useDebounced(term.trim(), 350);
  const path = `/visitors?range=${range}&filter=${filter}&page=${page}${dq ? `&q=${encodeURIComponent(dq)}` : ''}`;
  const { data, error, loading, reload } = useAdminApi(path, { every: 30000 });
  const [alerts, setAlerts] = useState(null);
  useEffect(() => { if (data?.alerts) setAlerts(data.alerts); }, [data]);
  const seen = () => adminApi('/visitors/alerts/seen', { method: 'POST' }).then(() => setAlerts((a) => a && { ...a, unseen: 0, items: a.items.map((x) => ({ ...x, seen: 1 })) })).catch(() => {});
  const openVisit = (sid) => { setTab('visitors'); setRange('30d'); setFilter('all'); setTerm(sid); setPage(1); setOpenId(sid); window.scrollTo({ top: 0 }); };
  const searchFor = (t) => { setTab('visitors'); setRange('30d'); setFilter('all'); setTerm(t); setPage(1); window.scrollTo({ top: 0 }); };
  const c = data?.stats?.cards;
  const st = data?.stats;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const L = loading && !data;
  const go = (f) => { setFilter(f); setPage(1); setOpenId(null); };
  const cards = [
    ['الآن على الموقع', c?.live, 'live', 'text-emerald-700'],
    ['زيارات', c?.sessions, 'all', ''],
    ['بحثوا', c?.searched, 'search', ''],
    ['بحثوا ومالقوش', c?.zero, 'zero', c?.zero ? 'text-red-700' : ''],
    ['حصلتلهم مشكلة', c?.errors, 'error', c?.errors ? 'text-red-700' : ''],
    ['سابوا السلة / الدفع', c?.abandoned, 'abandoned', c?.abandoned ? 'text-amber-700' : ''],
    ['طلبوا', c?.ordered, 'ordered', 'text-emerald-700'],
    ['أجهزة مختلفة', c?.visitors, 'all', ''],
  ];
  const FILTERS = [['all', 'الكل'], ['live', 'دلوقتي'], ['search', 'بحثوا'], ['zero', 'بحث من غير نتايج'], ['error', 'مشاكل'], ['abandoned', 'سابوا السلة'], ['ordered', 'طلبوا']];

  return (
    <div>
      <PageHeader title="رحلة الزوار" subtitle="كل زائر: دخل منين، فتح إيه، بحث عن إيه، وفين وقف أو خرج"
        actions={<button type="button" onClick={reload} className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-medium hover:bg-fg/[0.05]"><RefreshCw className="h-4 w-4" />تحديث</button>} />

      <details className="group mb-5 rounded-2xl border border-line bg-elevated p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold"><span>إزاي تستخدم الصفحة دي؟ <span className="font-normal text-muted">(اضغط للشرح)</span></span><ChevronDown className="h-4 w-4 text-muted transition group-open:rotate-180" /></summary>
        <ul className="mt-3 grid gap-3 text-sm leading-7 text-muted sm:grid-cols-2">
          <li><strong className="text-fg">١. كل كارت = زيارة واحدة</strong> لجهاز واحد. اضغط عليه تشوف رحلته خطوة بخطوة بالوقت: صفحة صفحة، وبحثه، وسلته، وفين خرج.</li>
          <li><strong className="text-fg">٢. الأرقام فوق بتتصفى بالضغط.</strong> دوس على «حصلتلهم مشكلة» أو «بحثوا ومالقوش» عشان تشوف الحالات دي بس.</li>
          <li><strong className="text-fg">٣. الأحمر = حاجة محتاجة تتصلح:</strong> طلب فشل، خطأ في الصفحة، أو بحث ملوش نتيجة (يعني منتج الناس عايزاه ومش عندنا).</li>
          <li><strong className="text-fg">٤. دوّر بأي حاجة</strong> في المربع: اسم مدينة، كلمة بحث، اسم صفحة أو منتج، أو كود الزائر.</li>
          <li><strong className="text-fg">٥. المكان نوعين.</strong> «مؤكد» (أخضر) = المنطقة اللي العميل كتبها أو حددها على الخريطة في صفحة الدفع، ودي الأدق. «تقريبي» (أصفر) = من الإنترنت اللي بيدخل منه، وممكن يبعد لو شبكة موبايل. اسم ورقم الزائر بيظهروا بس لو هو كتبهم في صفحة الدفع (حتى لو مكملش) أو كان مسجل دخول.</li>
        </ul>
      </details>

      <AlertsBar alerts={alerts} onSeen={seen} onOpen={openVisit} />
      <LiveFeed onOpen={openVisit} />

      <div className="mb-4"><FilterTabs value={tab} onChange={setTab} options={[{ value: 'visitors', label: 'الزوار' }, { value: 'insights', label: 'تحليلات وسلات متروكة' }]} /></div>

      <div className="mb-4"><FilterTabs value={range} onChange={(v) => { setRange(v); setPage(1); setOpenId(null); }} options={RANGES} /></div>

      {tab === 'insights' ? <Insights range={range} onSearch={searchFor} onOpen={openVisit} /> : (<>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, value, f, tone], i) => (
          <button key={label} type="button" onClick={() => go(f)} className={`rounded-2xl border p-3 text-start transition ${filter === f && (f !== 'all' || i === 1) ? 'border-brand bg-secondary/60' : 'border-line bg-elevated hover:border-line-strong'}`}>
            <p className="text-xs text-muted">{label}</p>
            {L ? <Skeleton className="mt-1.5 h-6 w-12" /> : <p className={`mt-0.5 text-xl font-bold tabular ${tone}`}>{num0(value)}</p>}
          </button>
        ))}
      </div>

      {c && (() => {
        const dur = (n) => (n < 45 ? `${fmtNum(n)} ث` : n < 3600 ? `${fmtNum(Math.round(n / 60))} د` : `${fmtNum(Math.floor(n / 3600))} س ${fmtNum(Math.round((n % 3600) / 60))} د`);
        const pctOf = (a, b) => (b > 0 ? `${fmtNum(Math.round((a / b) * 100))}٪` : '—');
        const real = c.realOrders;
        const quality = [
          ['نسبة الشراء', c.convRate == null ? '—' : `${num0(c.convRate)}٪`, 'من الزيارات اللي خلصت بطلب', c.ordered ? 'text-emerald-700' : ''],
          ['مشيوا من أول صفحة', pctOf(c.bounced, c.sessions), `${fmtNum(c.bounced || 0)} زيارة دخلت صفحة وخرجت من غير ما تبحث أو تضيف`, c.sessions && c.bounced / c.sessions > 0.6 ? 'text-red-700' : ''],
          ['زوار جداد / راجعين', `${fmtNum(c.newVisitors || 0)} / ${fmtNum(c.returning || 0)}`, 'الراجعين = جهاز زار قبل كده', ''],
          ['متوسط مدة الزيارة', c.avgSeconds ? dur(c.avgSeconds) : '—', `متوسط ${fmtNum(c.avgPages || 0)} صفحة في الزيارة`, ''],
          ['طلبات فعلية / متتبعة', real == null ? '—' : `${num0(real)} / ${num0(c.ordered)}`, real != null && real > (c.ordered || 0) ? 'فيه طلبات مدخلتش في الرحلات (الزائر قفل قبل ما التتبع يبعت) — الرقم الفعلي هو الأدق' : 'الأولى من جدول الطلبات الفعلي، والتانية اللي اتسجلت في الرحلات', real != null && real > (c.ordered || 0) ? 'text-amber-700' : ''],
        ];
        return (
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {quality.map(([label, value, hint, tone]) => (
              <div key={label} className="rounded-2xl border border-line bg-elevated p-3" title={hint}>
                <p className="text-xs text-muted">{label}</p>
                <p className={`mt-0.5 text-xl font-bold tabular ${tone}`}>{value}</p>
                <p className="mt-1 text-[11px] leading-4 text-muted">{hint}</p>
              </div>
            ))}
          </div>
        );
      })()}

      <div className="mb-4 space-y-3">
        <SearchInput value={term} onChange={(v) => { setTerm(v); setPage(1); }} placeholder="دوّر: مدينة، كلمة بحث، صفحة، منتج، كود زائر" />
        <FilterTabs value={filter} onChange={go} options={FILTERS.map(([value, label]) => ({ value, label }))} />
      </div>

      {L ? <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36 w-full rounded-2xl" />)}</div>
        : !data?.sessions.length ? <EmptyState icon={Compass} title={dq || filter !== 'all' ? 'مفيش زيارات بالفلتر ده' : 'لسه مفيش زيارات متسجلة'} body={dq || filter !== 'all' ? 'جرّب فلتر أو فترة تانية.' : 'أول ما حد يفتح الموقع هيظهر هنا خلال لحظات. الزيارات اللي قبل تشغيل الميزة دي مش متسجلة.'} />
          : (
            <>
              <p className="mb-2 text-xs text-muted">{fmtNum(data.total)} زيارة {data.range === 'today' ? 'النهارده' : ''} — الأحدث فوق، بتتحدث لوحدها كل نص دقيقة.</p>
              <ul className="space-y-3">
                {data.sessions.map((s) => <SessionCard key={s.id} s={s} open={openId === s.id} onToggle={() => setOpenId(openId === s.id ? null : s.id)} />)}
              </ul>
              <div className="mt-4"><Pagination page={page} pages={data.pages} onChange={(p) => { setPage(p); setOpenId(null); window.scrollTo({ top: 0 }); }} /></div>
            </>
          )}

      {st && (
        <div className="mt-8 space-y-6">
          <h2 className="text-lg font-bold">ملخص الفترة</h2>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="بيدوّروا على إيه؟" subtitle="الأحمر: ملقوش نتيجة — فرصة تضيف المنتج ده">
              {!st.topSearches.length ? <p className="py-4 text-center text-sm text-muted">مفيش عمليات بحث لسه.</p> : (
                <ul className="divide-y divide-line">
                  {st.topSearches.map((x) => (
                    <li key={x.term}><button type="button" onClick={() => { setTerm(x.term); setPage(1); }} className="flex w-full items-center justify-between gap-3 py-2.5 text-start">
                      <span className={`min-w-0 truncate font-medium ${x.results === 0 ? 'text-red-700' : ''}`}>{x.term}</span>
                      <span className="shrink-0 text-xs text-muted">{fmtNum(x.visitors)} زائر · {x.results === 0 ? <b className="text-red-700">مفيش نتايج</b> : `${fmtNum(x.results)} نتيجة`}</span>
                    </button></li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="المشاكل اللي حصلت" subtitle="الأكتر تكراراً أولاً">
              {!st.topErrors.length ? <p className="py-4 text-center text-sm text-emerald-700">ولا مشكلة اتسجلت في الفترة دي 👌</p> : (
                <ul className="divide-y divide-line">
                  {groupNetErrors(st.topErrors).map((x) => (
                    <li key={x.label + x.type} className="py-2.5">
                      <p className="break-words text-[13px] font-medium text-red-800" dir="auto">{x.label}</p>
                      <p className="text-xs text-muted">{fmtNum(x.visitors)} زائر · {fmtNum(x.times)} مرة · آخرها {stamp(x.last_at)}{(x.hint || hintOf(x.label)) ? ` — ${x.hint || hintOf(x.label)}` : ''}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="دخلوا الموقع منين؟" subtitle="واتساب، إنستجرام، فيسبوك، جوجل... (اضغط على مصدر تشوف زواره)">
              {!st.sources?.length ? <p className="py-4 text-center text-sm text-muted">لسه مفيش بيانات.</p> : (
                <ul className="divide-y divide-line">
                  {st.sources.map((x) => { const tot = st.sources.reduce((a, b) => a + b.n, 0) || 1; return (
                    <li key={x.source}><button type="button" onClick={() => { setTerm(x.source); setPage(1); }} className="block w-full py-2.5 text-start">
                      <span className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{SOURCE_AR[x.source] || x.source}</span><span className="text-xs text-muted tabular">{fmtNum(x.n)} زيارة · {fmtNum(Math.round((x.n / tot) * 100))}٪</span></span>
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-fg/[0.07]"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(3, (x.n / tot) * 100)}%` }} /></span>
                    </button></li>); })}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted">عشان المصدر يبقى دقيق، حط في اللينكات اللي بتنشرها <b dir="ltr">?src=whatsapp</b> أو <b dir="ltr">?src=instagram</b> (وللحملات <b dir="ltr">&camp=اسم</b>).</p>
            </Panel>
            <Panel title="بيسيبوا الموقع فين؟" subtitle="آخر صفحة كانوا فيها (من غير ما يطلبوا)">
              {!st.topExits.length ? <p className="py-4 text-center text-sm text-muted">لسه مفيش بيانات.</p> : (
                <ul className="divide-y divide-line">
                  {st.topExits.map((x) => <li key={x.path} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0 truncate text-sm font-medium">{pageLabel(x.path)}</span><span className="shrink-0 text-xs text-muted tabular">{fmtNum(x.n)}</span></li>)}
                </ul>
              )}
            </Panel>
            <Panel title="جايين منين؟" subtitle="«مؤكد» = المنطقة اللي العميل كتبها في الدفع. الباقي تقريبي من الإنترنت.">
              {!st.places.length ? <p className="py-4 text-center text-sm text-muted">لسه مفيش بيانات.</p> : (
                <ul className="divide-y divide-line">
                  {st.places.map((x) => <li key={x.place + x.region}><button type="button" onClick={() => { setTerm(x.place); setPage(1); }} className="flex w-full items-center justify-between gap-3 py-2.5 text-start"><span className="min-w-0 truncate text-sm font-medium">{x.place}{x.region && x.region !== x.place ? <span className="text-muted"> — {x.region}</span> : ''}</span><span className="shrink-0 text-xs text-muted tabular">{fmtNum(x.n)}{x.sure > 0 ? <b className="text-emerald-700"> · {fmtNum(x.sure)} مؤكد</b> : ''}</span></button></li>)}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted">الأجهزة: {st.devices.map((d) => `${DEVICE_AR[d.device] || d.device} ${fmtNum(d.n)}`).join(' · ') || '—'}</p>
            </Panel>
          </div>
          <p className="text-center text-xs text-muted">بنحتفظ بالزيارات ٤٥ يوم وبعدها بتتمسح لوحدها. أرقام التليفونات المكتوبة في البحث بتتخفى، وروابط تتبع الطلبات مبتتسجلش كاملة.</p>
        </div>
      )}
      </>)}
    </div>
  );
}
