import { Smartphone, Monitor, Tablet, MapPin, Search as SearchIcon, ShoppingCart, CreditCard, CheckCircle2, AlertTriangle, LogOut, CornerUpLeft, Compass, MessageCircle, Flame } from 'lucide-react';
import { fmtNum } from './adminApi.js';
import { arPlace } from './visitorText.jsx';

/* The pieces the visitors list, the visitor's own panel and the analysis pages share. */

export const SOURCE_AR = { app: 'الأبلكيشن', push: 'إشعار على الموبايل', whatsapp: 'واتساب', instagram: 'إنستجرام', facebook: 'فيسبوك', tiktok: 'تيك توك', youtube: 'يوتيوب', google: 'بحث جوجل', direct: 'دخول مباشر', other: 'موقع تاني' };
export const DEVICE_AR = { mobile: 'موبايل', tablet: 'تابلت', desktop: 'كمبيوتر' };
export const DEVICE_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };
const CAIRO = { timeZone: 'Africa/Cairo' };
const utc = (s) => new Date(s);
const tm = (s) => utc(s).toLocaleTimeString('ar-EG', { ...CAIRO, hour: 'numeric', minute: '2-digit' });
const tms = (s) => utc(s).toLocaleTimeString('ar-EG', { ...CAIRO, hour: 'numeric', minute: '2-digit', second: '2-digit' });
const dt = (s) => utc(s).toLocaleDateString('ar-EG', { ...CAIRO, day: 'numeric', month: 'short' });
const todayCairo = () => new Date().toLocaleDateString('en-CA', CAIRO);
const sameDay = (s) => utc(s).toLocaleDateString('en-CA', CAIRO) === todayCairo();
export const stamp = (s) => (sameDay(s) ? tm(s) : `${dt(s)} ${tm(s)}`);

const ipPlace = (s) => [s.city, s.region].filter(Boolean).map(arPlace).filter((x, i, a) => a.indexOf(x) === i).join('، ');

export function span(a, b) {
  const sec = Math.max(0, Math.round((utc(b) - utc(a)) / 1000));
  if (sec < 45) return sec < 5 ? 'لحظات' : `${fmtNum(sec)} ث`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${fmtNum(m)} د`;
  return `${fmtNum(Math.floor(m / 60))} س ${fmtNum(m % 60)} د`;
}
const secs = (a, b) => Math.max(0, Math.round((utc(b) - utc(a)) / 1000));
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
export function hintOf(label = '') {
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
export function groupNetErrors(list = []) {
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
    case 'contact': return { icon: CheckCircle2, tone: 'text-emerald-700', text: 'كتب رقم موبايله', good: true };
    case 'reason': return { icon: MessageCircle, tone: 'text-amber-700', text: `قال اللي وقفه: ${{ shipping: 'مصاريف الشحن', price: 'السعر', size: 'مش متأكد من المقاس', trust: 'عايز يتأكد من المحل', later: 'بيفكر' }[e.label] || 'حاجة تانية'}` };
    case 'perf': return { icon: Compass, tone: 'text-muted', text: `أول صفحة فتحت في ${(e.n / 1000).toFixed(1)} ثانية`, soft: true };
    case 'leave': return { icon: LogOut, tone: 'text-muted', text: 'ساب الصفحة (قفل أو راح لتطبيق تاني)', soft: true };
    case 'return': return { icon: CornerUpLeft, tone: 'text-muted', text: 'رجع للموقع', soft: true };
    default: return { icon: Compass, tone: 'text-muted', text: e.type };
  }
}

export function Timeline({ events, session }) {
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

/** The place the visitor gave wins over the one guessed from the internet connection. */
export const placeOf = (s) => s.declared_place || ipPlace(s) || '';

/** How close the visitor got: looked → cart → checkout → ordered. */
export function Stages({ s, labels = false }) {
  const steps = [['اتفرج', (s.product_views || 0) > 0 || s.carts > 0], ['سلة', s.carts > 0 || s.checkouts > 0 || s.orders > 0], ['دفع', s.checkouts > 0 || s.orders > 0], ['طلب', s.orders > 0]];
  const reached = steps.reduce((m, [, ok], i) => (ok ? i : m), -1);
  const color = s.orders > 0 ? 'bg-emerald-600' : 'bg-[#F8620A]';
  return (
    <div className="flex gap-1" role="img" aria-label={`وصل لـ: ${reached < 0 ? 'دخل بس' : steps[reached][0]}`}>
      {steps.map(([l], i) => <span key={l} className={labels ? 'flex-1' : 'w-5'}><span className={`block h-1.5 rounded-full ${i <= reached ? color : 'bg-fg/[0.12]'}`} />{labels && <span className={`mt-1 block text-center text-[11px] ${i <= reached ? 'font-bold' : 'text-muted'}`}>{l}</span>}</span>)}
    </div>
  );
}

export const HeatTag = ({ s }) => (s.heat === 'hot' || s.heat === 'warm' ? <span title={`درجة الاهتمام ${s.score} من 100`} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${s.heat === 'hot' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}><Flame className="h-3 w-3" />{s.heat === 'hot' ? 'مهتم جدًا' : 'مهتم'}</span> : null);
