import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bell, Camera, Check, ChevronDown, LogIn, MessageCircle, Phone, Store } from 'lucide-react';
import { useApi } from '../../lib/hooks.js';
import { useAuth } from '../../lib/auth.jsx';
import { SALES_PHONE, SALES_WHATSAPP, SALES_WA_TEXT } from '../../config/contact.js';

/*
 * «افتح محلك»: the page ads and group posts land on. One job: send a join request (/register).
 * A shop that already has an account finds its sign-in in the header, under the main button and in the phone bar.
 */

const waLink = (text) => `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(text)}`;
const wa = waLink(SALES_WA_TEXT);
const waPhoto = waLink('أهلاً، محتاج عرض سعر لتصوير منتجات محلي. عدد المنتجات تقريباً:');

const SELLS = [['clothes', 'لبس حريمي ومحجبات'], ['men', 'لبس رجالي'], ['bags', 'شنط'], ['shoes', 'جزم'], ['beauty', 'ميك أب وعطور'], ['acc', 'إكسسوارات']];
const ASKS = [['منة', 'بكام؟', 3, '#7C5CBF'], ['أم يوسف', 'فيه مقاس لارج؟', 1, '#2F855A'], ['كريم', 'لسه موجود؟', 2, '#2B6CB0'], ['هبة', 'هفكر وأرد عليك', 0, '#97266D']];
const ORDER = [['العميلة', 'سارة محمد'], ['العنوان', 'بنها، الفلل'], ['القطعة', 'فستان، مقاس L'], ['الدفع', 'عند الاستلام']];
const GETS = [
  ['صفحة باسم محلك', 'باللوجو والألوان بتاعتك، ولينك واحد تبعته لزباينك وتحطه على صفحتك.'],
  ['منتجاتك بكل تفاصيلها', 'الصور والسعر والمقاسات والألوان والكمية. واللي يخلص يتكتب عليه «خلص» لوحده.'],
  ['كل حاجة من الموبايل', 'ضيف منتج، غيّر سعر، وتابع الطلبات من أبلكيشن المحل أو من المتصفح.'],
  ['عروض وكوبونات', 'اعمل خصم على قطعة أو على المحل كله، وحدد يخلص إمتى.'],
  ['حساباتك واضحة', 'مبيعاتك والعمولة والصافي، وأكتر حاجة بتتباع، قدامك في أي وقت.'],
  ['مساعدة تختار للزباين', '«تويلا» بترشّح قطع من المحلات للي بيدوّر، ومنتجاتك معاهم.'],
];
const STEPS = [
  ['ابعت طلبك', 'اسمك واسم المحل ورقم موبايلك. بياخد دقيقتين.'],
  ['بنراجعه ونكلمك', 'فريقنا بيرد خلال ساعات. لو محتاجين حاجة هنقولك عليها.'],
  ['ضيف منتجاتك وبيع', 'أول ما نوافق لوحة محلك بتفتح، والزباين يشوفوا منتجاتك.'],
];
const FAQ = [
  ['لازم يكون عندي محل على الشارع؟', 'لأ. لو بتبيع من البيت أو من صفحة على فيسبوك أو انستجرام تقدر تسجّل عادي.'],
  ['التسجيل بفلوس؟', 'التسجيل مجاني ومن غير بطاقة بنكية. نظام العمولة بنوضّحه ليك قبل ما تبدأ تبيع، واسألنا عنه على الواتساب في أي وقت.'],
  ['أقدر أضيف منتجاتي على طول؟', 'بعد ما نوافق على طلبك. لحد ما نرد، تقدر تدخل بحسابك وتتابع الطلب وتكمّل بياناته.'],
  ['محتاج كمبيوتر أو خبرة؟', 'لأ، الموبايل كفاية. ولو وقفت معاك حاجة كلّمنا واتساب ونمشي معاك خطوة بخطوة.'],
  ['معنديش صور حلوة للمنتجات', 'صوّر بموبايلك وارفع. ولو عايز تصوير احترافي عندنا خدمة اختيارية، وبتعرف السعر قبل ما نبدأ.'],
  ['عندي حساب ونسيت كلمة السر', 'من صفحة «دخول المحل» دوس «نسيت الباسورد»، هيوصلك كود على واتساب المحل وتختار باسورد جديد على طول.'],
];

const wrap = 'mx-auto w-full max-w-6xl px-5 sm:px-8';
const h2 = 'text-balance font-display text-[28px] font-bold leading-[1.35] sm:text-[40px]';

/** The page's main action, always the same words. A shop that is signed in goes to its panel instead. */
function Actions({ owner, onDark, className = '' }) {
  const main = 'flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#F8620A] px-6 text-xl font-bold text-white transition hover:bg-[#E15405] active:scale-[.99] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#FF9A5F]';
  const second = `flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 px-6 text-lg font-bold transition active:scale-[.99] ${onDark ? 'border-white/40 text-white hover:bg-white/10' : 'border-[#03244D] text-[#03244D] hover:bg-[#03244D]/5'}`;
  return (
    <div className={`grid gap-3 ${className}`}>
      {owner ? <Link to="/dashboard" className={main}><Store className="h-6 w-6" />ادخل لوحة محلك</Link> : <>
        <Link to="/register" className={main}><Store className="h-6 w-6" />سجّل محلك مجانًا</Link>
        <Link to="/login" className={second}><LogIn className="h-5 w-5 rtl:-scale-x-100" />عندي حساب، دخول المحل</Link>
      </>}
    </div>
  );
}

const WhatsAppIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.84 9.84 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.2 8.2 0 0 1 8.23 8.25c0 4.54-3.7 8.23-8.23 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z" />
  </svg>
);

/** The phone that is also a shop. */
function PhoneShop() {
  return (
    <div aria-hidden="true" className="relative mx-auto h-[430px] w-[330px] sm:h-[560px] sm:w-[430px]">
      <div className="absolute inset-x-0 bottom-0 h-[36%] rounded-[50%] bg-[#F8620A]" />
      <div className="absolute bottom-[7%] left-[17%] right-[17%] top-[6%] rounded-[46px] bg-[#0A0F1A] p-2.5 shadow-[0_40px_70px_rgba(0,0,0,.5),inset_0_0_0_2px_#59657a] sm:rounded-[56px] sm:p-3">
        <div className="h-full rounded-[38px] bg-cover bg-center sm:rounded-[46px]" style={{ backgroundImage: "linear-gradient(#03244D66,#0000 45%),url('/brand/join-rack.webp')" }} />
      </div>
      <div className="absolute inset-x-[6%] top-[9%] flex drop-shadow-[0_16px_14px_rgba(0,0,0,.35)]">
        {Array.from({ length: 9 }, (_, i) => <i key={i} className={`h-[74px] flex-1 rounded-b-[20px] sm:h-[96px] sm:rounded-b-[26px] ${i % 2 ? 'bg-[#F8620A]' : 'bg-white'}`} style={{ boxShadow: 'inset 0 -16px 16px -10px #0003' }} />)}
      </div>
      <p className="absolute inset-x-[19%] top-0 rounded-xl bg-white py-2 text-center font-display text-lg font-bold text-[#03244D] shadow-lg sm:py-3 sm:text-2xl">اسم محلك هنا</p>
      <img src="/brand/join-owner.webp" alt="" width="613" height="863" fetchPriority="high" className="absolute bottom-[3%] left-1/2 h-[70%] w-auto max-w-none -translate-x-1/2" style={{ WebkitMaskImage: 'linear-gradient(#000 90%,transparent)', maskImage: 'linear-gradient(#000 90%,transparent)' }} />
      <div className="absolute -right-1 bottom-[25%] flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 text-[#03244D] shadow-[0_18px_36px_rgba(0,0,0,.35)] sm:-right-6">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#F8620A] text-white"><Bell className="h-5 w-5" /></span>
        <span className="text-sm font-bold leading-snug">أوردر جديد<span className="block text-[13px] font-medium text-[#5B6577]">فستان، 850 ج.م</span></span>
      </div>
    </div>
  );
}

export default function Join() {
  const { data } = useApi('/marketplace');
  const { user, store } = useAuth();
  const owner = !!(user && store);
  const [bar, setBar] = useState(false); // the phone bar appears once the main buttons are scrolled away
  useEffect(() => {
    const look = () => setBar(window.scrollY > 520);
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, []);
  const shops = data?.stats?.stores || 0;
  useEffect(() => { document.title = 'افتح محلك أونلاين مجانًا | Twist بنها'; window.scrollTo(0, 0); }, []);

  return (
    <div dir="rtl" className="min-h-dvh overflow-x-clip bg-white pb-[84px] text-[#03244D] sm:pb-0">
      <div className="bg-[#03244D] text-white">
        <header className={`${wrap} flex items-center justify-between gap-3 py-4`}>
          <Link to="/" aria-label="Twist، الصفحة الرئيسية"><img src="/brand/twist-logo-dark.png" width="700" height="240" className="h-12 w-auto sm:h-14" alt="Twist Store" /></Link>
          <nav className="flex items-center gap-1 sm:gap-3">
            <Link to="/" className="hidden min-h-11 items-center px-3 text-[15px] font-medium text-white/85 hover:text-white sm:flex">تسوّق</Link>
            <Link to={owner ? '/dashboard' : '/login'} className="flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-[15px] font-bold text-[#03244D] transition hover:bg-[#EAF0F8]"><LogIn className="h-[18px] w-[18px] rtl:-scale-x-100" />{owner ? 'لوحة محلي' : 'دخول المحل'}</Link>
          </nav>
        </header>

        <section className={`${wrap} grid items-center gap-8 pb-14 pt-6 lg:grid-cols-[1.08fr_1fr] lg:gap-12 lg:pb-20 lg:pt-10`}>
          <div>
            <h1 className="text-balance font-display text-[38px] font-bold leading-[1.3] text-white sm:text-[58px]">افتح محلك <span className="text-[#FF8A45]">على موبايل كل زبون</span></h1>
            <p className="mt-4 max-w-xl text-lg leading-[1.8] text-white/85 sm:text-xl">منتجاتك بأسعارها ومقاساتها في صفحة باسمك. الزبون يختار ويطلب لوحده، والأوردر يوصلك جاهز على موبايلك.</p>
            <Actions owner={owner} onDark className="mt-7 max-w-xl" />
            <p className="mt-4 text-[15px] text-white/75">من غير بطاقة بنكية، وبنرد على طلبك خلال ساعات{shops >= 10 ? `. معانا دلوقتي ${shops} محل` : ''}.</p>
          </div>
          <PhoneShop />
        </section>
      </div>

      <section className="bg-[#F1F4F9] py-16 sm:py-24">
        <div className={wrap}>
          <h2 className={`${h2} max-w-2xl`}>بدل ما ترد على نفس السؤال كل يوم، خلّيهم يطلبوا</h2>
          <div className="mt-9 grid items-stretch gap-4 lg:grid-cols-2 lg:gap-6">
            <div className="flex flex-col rounded-3xl bg-white p-5 sm:p-7">
              <h3 className="text-lg font-bold">يومك دلوقتي</h3>
              <ul className="mt-3 flex-1 divide-y divide-[#E2E8F0]">
                {ASKS.map(([n, t, k, c]) => (
                  <li key={n} className="flex items-center gap-3.5 py-3.5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-lg font-bold text-white" style={{ background: c }} aria-hidden="true">{n[0]}</span>
                    <span className="min-w-0 flex-1"><b className="block text-[15px]">{n}</b><span className="text-[15px] text-[#5B6577]">{t}</span></span>
                    {k > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#157337] px-1.5 text-xs font-bold text-white" aria-hidden="true">{k}</span>}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col rounded-3xl bg-[#03244D] p-5 text-white sm:p-7">
              <h3 className="text-lg font-bold text-white">يومك على Twist</h3>
              <div className="mt-4 flex-1 rounded-2xl bg-white p-5 text-[#03244D]">
                <p className="flex items-center gap-3 pb-3 text-lg font-bold"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F8620A] text-white"><Bell className="h-5 w-5" /></span>أوردر جديد<span className="ms-auto text-xl">850 ج.م</span></p>
                <dl className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">{ORDER.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3 text-[15px]"><dt className="text-[#5B6577]">{k}</dt><dd className="font-bold">{v}</dd></div>)}</dl>
              </div>
            </div>
          </div>
          <p className="mt-4 text-sm text-[#5B6577]">الأسماء والأسعار هنا أمثلة للتوضيح.</p>
        </div>
      </section>

      <section className="py-16 sm:py-24">
        <div className={wrap}>
          <h2 className={h2}>بتبيع إيه؟ ليك مكان</h2>
          <p className="mt-2 text-lg text-[#5B6577]">من محل على الشارع أو من البيت، في بنها والقليوبية.</p>
        </div>
        <ul className="no-scrollbar mx-auto mt-8 flex max-w-6xl snap-x scroll-px-5 gap-3 overflow-x-auto px-5 sm:px-8 lg:grid lg:grid-cols-6">
          {SELLS.map(([k, label]) => (
            <li key={k} className="relative aspect-[4/5] w-[172px] shrink-0 snap-start overflow-hidden rounded-2xl bg-[#EAF0F8] lg:w-auto">
              <img src={`/brand/join-${k}.webp`} width="538" height="672" loading="lazy" decoding="async" alt="" className="h-full w-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#021B3B] to-transparent px-3.5 pb-3 pt-12 text-[15px] font-bold leading-snug text-white">{label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t border-[#E2E8F0] py-16 sm:py-24">
        <div className={`${wrap} grid gap-10 lg:grid-cols-[1fr_1.9fr]`}>
          <h2 className={h2}>محلك يبقى معاه إيه</h2>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {GETS.map(([t, b]) => (
              <div key={t} className="flex gap-3.5"><Check className="mt-1 h-6 w-6 shrink-0 text-[#F8620A]" strokeWidth={3} aria-hidden="true" /><div><dt className="text-lg font-bold">{t}</dt><dd className="mt-1 text-base leading-[1.8] text-[#5B6577]">{b}</dd></div></div>
            ))}
          </dl>
        </div>
      </section>

      <section className="bg-[#FFF3EB] py-16 sm:py-24">
        <div className={wrap}>
          <h2 className={h2}>تبدأ إزاي</h2>
          <ol className="mt-9 grid gap-8 lg:grid-cols-3 lg:gap-10">
            {STEPS.map(([t, b], i) => (
              <li key={t} className="flex gap-4 lg:block">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#03244D] font-display text-2xl font-bold text-white" aria-hidden="true">{i + 1}</span>
                <div className="lg:mt-5"><h3 className="text-xl font-bold">{t}</h3><p className="mt-1.5 text-base leading-[1.8] text-[#43516a]">{b}</p></div>
              </li>
            ))}
          </ol>
          <a href={waPhoto} target="_blank" rel="noreferrer" className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-white p-5 transition hover:shadow-[0_12px_28px_rgba(3,36,77,.1)]">
            <Camera className="h-7 w-7 shrink-0 text-[#B03A00]" aria-hidden="true" />
            <span className="min-w-[220px] flex-1"><b className="block text-lg">محتاج تصوير لمنتجاتك؟</b><span className="text-[15px] text-[#5B6577]">بنيجي نصوّر في محلك في بنها. خدمة اختيارية، والسعر قبل ما نبدأ.</span></span>
            <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#B03A00]">اطلب السعر<ArrowLeft className="h-4 w-4" /></span>
          </a>
        </div>
      </section>

      <section className="py-16 sm:py-24">
        <div className={`${wrap} grid gap-8 lg:grid-cols-[1fr_1.9fr] lg:gap-10`}>
          <div>
            <h2 className={h2}>أسئلة بتتسأل كتير</h2>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href={wa} target="_blank" rel="noreferrer" className="flex min-h-12 items-center gap-2 rounded-xl bg-[#157337] px-5 font-bold text-white hover:bg-[#115E2D]"><MessageCircle className="h-5 w-5" />اسألنا واتساب</a>
              <a href={`tel:${SALES_PHONE}`} className="flex min-h-12 items-center gap-2 rounded-xl border border-[#CBD5E1] px-5 font-bold hover:bg-[#F1F4F9]"><Phone className="h-5 w-5" /><span dir="ltr">{SALES_PHONE}</span></a>
            </div>
          </div>
          <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group">
                <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-bold [&::-webkit-details-marker]:hidden">{q}<ChevronDown className="h-5 w-5 shrink-0 text-[#B03A00] transition group-open:rotate-180" aria-hidden="true" /></summary>
                <p className="max-w-2xl pb-5 text-base leading-[1.9] text-[#43516a]">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#03244D] py-16 text-white sm:py-20">
        <div className={`${wrap} grid items-center gap-8 lg:grid-cols-2`}>
          <h2 className={`${h2} text-white`}>{owner ? 'محلك مستنيك' : 'جاهز تفتح محلك؟'}</h2>
          <Actions owner={owner} onDark />
        </div>
      </section>

      {/* WhatsApp stays at the side of the screen all the way down; on phones it steps up above the bottom bar */}
      <a href={wa} target="_blank" rel="noreferrer" aria-label="كلّمنا على واتساب" title="كلّمنا على واتساب"
        className={`fixed end-4 z-30 grid h-[60px] w-[60px] place-items-center rounded-full bg-[#25D366] text-white shadow-[0_10px_28px_rgba(3,36,77,.35)] ring-4 ring-white transition-[bottom,transform] duration-300 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#03244D] motion-reduce:transition-none sm:bottom-7 sm:end-7 sm:h-[68px] sm:w-[68px] ${bar ? 'bottom-[calc(92px+env(safe-area-inset-bottom))]' : 'bottom-[calc(20px+env(safe-area-inset-bottom))]'}`}>
        <WhatsAppIcon className="h-8 w-8 sm:h-9 sm:w-9" />
      </a>

      {/* phone: the two things people come here for stay under the thumb */}
      <div inert={bar ? undefined : ''} className={`fixed inset-x-0 bottom-0 z-20 flex gap-2.5 border-t border-[#E2E8F0] bg-white p-3 pb-[calc(12px+env(safe-area-inset-bottom))] transition-transform duration-300 motion-reduce:transition-none sm:hidden ${bar ? '' : 'translate-y-full'}`}>
        <Link to={owner ? '/dashboard' : '/register'} className="flex min-h-[52px] flex-[2] items-center justify-center gap-2 rounded-xl bg-[#F8620A] text-lg font-bold text-white">{owner ? 'لوحة محلي' : 'سجّل محلك مجانًا'}</Link>
        {owner ? null : <Link to="/login" className="flex min-h-[52px] flex-1 items-center justify-center rounded-xl border-2 border-[#03244D] text-base font-bold">دخول</Link>}
      </div>
    </div>
  );
}
