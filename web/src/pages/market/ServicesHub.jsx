import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Store } from 'lucide-react';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import StylistChat from '../../components/market/StylistChat.jsx';
import { useI18n } from '../../lib/i18n.jsx';

const BG = { background: 'radial-gradient(120% 120% at 15% 90%, #274a85 0%, #14305c 45%, #0b1f42 100%)' };

/** Everything Twist does besides a normal purchase, in one place. Each card opens the real flow. */
export default function ServicesHub() {
  const { t, lang } = useI18n();
  const ar = lang === 'ar';
  useEffect(() => { document.title = ar ? 'خدمات تويست: بحث بصورة وتصميم خاص | Twist بنها' : `Twist services · ${t('app.name')}`; window.scrollTo(0, 0); }, [ar, t]);

  const items = [
    { key: 'twila', onClick: () => window.dispatchEvent(new CustomEvent('moda:open')), img: '/brand/svc-twila.webp', cta: ar ? 'ابدأ المحادثة' : 'Start chatting', title: ar ? 'تويلا، مساعدة الستايل' : 'Twila, your style assistant' },
    { key: 'visual', to: '/visual', img: '/brand/svc-visual.webp', cta: ar ? 'ارفع صورة' : 'Upload a photo', title: ar ? 'بحث بصورة' : 'Search by photo' },
    { key: 'request', to: '/request?from=home-sourcing', img: '/brand/svc-request.webp', cta: ar ? 'ابعت طلبك' : 'Send a request', title: ar ? 'مش لاقيها؟ نوفرهالك' : 'Can’t find it? We’ll get it' },
    ar && { key: 'design', to: '/custom-design', img: '/brand/svc-design.webp', cta: 'ابعت تصميمك', title: 'تصميم خاص' },
    ar && { key: 'bride', to: '/jihaz', img: '/brand/svc-bride.webp', cta: 'اكتبي جهازك', title: 'جهاز العروسة' },
    { key: 'track', to: '/track', img: '/brand/svc-track.webp', cta: ar ? 'تتبّع الطلب' : 'Track order', title: ar ? 'تتبّع طلبي' : 'Track my order' },
  ].filter(Boolean);

  return (
    <div className="min-h-dvh bg-[#F6F8FB]">
      <MarketHeader />
      <main className="container max-w-3xl pb-16 pt-6 sm:pt-10">
        <Link to="/" className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-3.5 py-2 text-sm font-semibold transition hover:border-fg"><ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />{ar ? 'الرئيسية' : 'Home'}</Link>
        <h1 className="font-display text-2xl font-black text-[#03244D] sm:text-3xl">{ar ? 'خدمات تويست' : 'Twist services'}</h1>
        <p className="mt-1.5 text-sm leading-7 text-[#43516a] sm:text-base">{ar ? 'غير التسوّق العادي: اختار الخدمة اللي محتاجها وابدأ من هنا.' : 'Beyond regular shopping: pick the service you need and start here.'}</p>

        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {items.map((x) => {
            const card = (
              <>
                <img src={x.img} alt={x.title} width="1152" height="864" loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                <span className="absolute bottom-4 end-4 inline-flex items-center gap-2 rounded-2xl bg-[#ff8a3d] px-4 py-2.5 text-sm font-bold text-white shadow-[0_10px_18px_-8px_rgba(248,98,10,.9)] transition group-hover:brightness-110 sm:px-5 sm:py-3">{x.cta}<ArrowRight className="h-4 w-4 rtl:rotate-180" /></span>
              </>
            );
            const cls = 'group relative block w-full overflow-hidden rounded-3xl shadow-[0_14px_30px_-16px_rgba(11,31,66,.7)] transition hover:shadow-[0_18px_36px_-16px_rgba(11,31,66,.8)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F8620A]';
            return (
              <li key={x.key}>
                {x.to ? <Link to={x.to} aria-label={x.title} className={cls}>{card}</Link> : <button type="button" onClick={x.onClick} aria-label={x.title} className={`${cls} text-start`}>{card}</button>}
              </li>
            );
          })}
        </ul>

        <Link to="/join" className="mt-6 flex items-center gap-3 rounded-2xl border border-line bg-white p-4 transition hover:border-fg/30">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FFF3EB] text-[#F8620A]"><Store className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[15px] text-[#03244D]">{ar ? 'عندك محل ملابس؟' : 'Own a clothing store?'}</b><span className="block text-[13px] text-[#43516a]">{ar ? 'افتح متجرك على تويست وابدأ تبيع أونلاين.' : 'Open your store on Twist and start selling online.'}</span></span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[#03244D] rtl:rotate-180" />
        </Link>
      </main>
      <StylistChat hideLauncher />
    </div>
  );
}
