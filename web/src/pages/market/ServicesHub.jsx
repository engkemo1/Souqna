import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Camera, Truck, Store } from 'lucide-react';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import { useI18n } from '../../lib/i18n.jsx';

const BG = { background: 'radial-gradient(120% 120% at 15% 90%, #274a85 0%, #14305c 45%, #0b1f42 100%)' };

/** Everything Twist does besides a normal purchase, in one place. Each card opens the real flow. */
export default function ServicesHub() {
  const { t, lang } = useI18n();
  const ar = lang === 'ar';
  useEffect(() => { document.title = `${ar ? 'خدمات تويست' : 'Twist services'} · ${t('app.name')}`; window.scrollTo(0, 0); }, [ar, t]);

  const items = [
    { to: '/visual', img: '/brand/card-visual.webp', Icon: Camera,
      title: ar ? 'بحث بصورة' : 'Search by photo',
      body: ar ? 'شفت لبس عجبك على إنستجرام أو تيك توك؟ ارفع صورته وتويلا تلاقيلك أقرب قطع ليه من محلات بنها.' : 'Saw an outfit you love? Upload its photo and Twila finds the closest pieces in Banha stores.',
      cta: ar ? 'ارفع صورة' : 'Upload a photo' },
    { to: '/request?from=home-sourcing', img: '/brand/card-request.webp', Icon: Store,
      title: ar ? 'مش لاقيها؟ نوفرهالك' : 'Can’t find it? We’ll get it',
      body: ar ? 'ابعت الاسم أو الصورة أو اللينك، ونأكد لك السعر والتوافر قبل أي طلب.' : 'Send the name, a photo or a link, and we confirm price and availability before any order.',
      cta: ar ? 'ابعت طلبك' : 'Send a request' },
    ar && { to: '/custom-design', img: '/brand/card-design.webp', Icon: Store,
      title: 'تصميم خاص',
      body: 'فستان أو بدلة بتصميمك، يونيفورم لشركتك أو مطعمك أو مدرستك، لبس مناسبتك، أو أي فكرة تانية. قولنا اللي عايزه وبنكلمك. من غير دفع ولا التزام.',
      cta: 'ابعت طلب تصميمك' },
    { to: '/track', Icon: Truck,
      title: ar ? 'تتبّع طلبي' : 'Track my order',
      body: ar ? 'اعرف طلبك وصل فين من رقم الطلب أو رقم موبايلك.' : 'See where your order is with the order number or your phone number.',
      cta: ar ? 'تتبّع الطلب' : 'Track order' },
  ].filter(Boolean);

  return (
    <div className="min-h-dvh bg-[#F6F8FB]">
      <MarketHeader />
      <main className="container max-w-3xl pb-16 pt-6 sm:pt-10">
        <Link to="/" className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-3.5 py-2 text-sm font-semibold transition hover:border-fg"><ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />{ar ? 'الرئيسية' : 'Home'}</Link>
        <h1 className="font-display text-2xl font-black text-[#03244D] sm:text-3xl">{ar ? 'خدمات تويست' : 'Twist services'}</h1>
        <p className="mt-1.5 text-sm leading-7 text-[#43516a] sm:text-base">{ar ? 'غير التسوّق العادي: اختار الخدمة اللي محتاجها وابدأ من هنا.' : 'Beyond regular shopping: pick the service you need and start here.'}</p>

        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {items.map((x) => (
            <li key={x.to}>
              <Link to={x.to} style={BG} className="group relative flex h-full min-h-[250px] flex-col overflow-hidden rounded-3xl p-5 shadow-[0_14px_30px_-16px_rgba(11,31,66,.7)] transition hover:shadow-[0_18px_36px_-16px_rgba(11,31,66,.85)] active:scale-[0.99]">
                {x.img
                  ? <img src={x.img} alt="" aria-hidden="true" loading="lazy" decoding="async" className="pointer-events-none mx-auto h-28 w-auto max-w-full object-contain transition duration-300 group-hover:scale-[1.04]" />
                  : <span aria-hidden="true" className="mx-auto grid h-28 w-28 place-items-center"><span className="grid h-20 w-20 place-items-center rounded-full bg-white/10 text-[#ffb98a]"><x.Icon className="h-10 w-10" strokeWidth={1.6} /></span></span>}
                <span className="mt-3 block font-display text-lg font-extrabold leading-snug text-white">{x.title}</span>
                <span className="mt-1.5 block text-[13px] leading-6 text-white/75">{x.body}</span>
                <span className="mt-auto inline-flex w-fit items-center gap-2 pt-4 text-sm font-bold text-white"><span className="inline-flex items-center gap-2 rounded-xl bg-[#ff8a3d] px-4 py-2.5 shadow-[0_8px_16px_-8px_rgba(255,138,61,.9)] transition group-hover:brightness-105">{x.cta}<ArrowRight className="h-4 w-4 rtl:rotate-180" /></span></span>
              </Link>
            </li>
          ))}
        </ul>

        <Link to="/join" className="mt-6 flex items-center gap-3 rounded-2xl border border-line bg-white p-4 transition hover:border-fg/30">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FFF3EB] text-[#F8620A]"><Store className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[15px] text-[#03244D]">{ar ? 'عندك محل ملابس؟' : 'Own a clothing store?'}</b><span className="block text-[13px] text-[#43516a]">{ar ? 'افتح متجرك على تويست وابدأ تبيع أونلاين.' : 'Open your store on Twist and start selling online.'}</span></span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[#03244D] rtl:rotate-180" />
        </Link>
      </main>
    </div>
  );
}
