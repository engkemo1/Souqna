import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Store, Banknote, Truck, Search, ShoppingBag, PackageCheck, PackageSearch, Shirt, MessageCircle, Phone } from 'lucide-react';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { SALES_PHONE, SALES_WHATSAPP, CONTACT_EMAIL, CONTACT_ADDRESS } from '../../config/contact.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import SocialLinks from '../../components/market/SocialLinks.jsx';

const AR = {
  title: 'عن تويست | سوق الملابس أونلاين',
  desc: 'تويست سوق أونلاين بيجمع محلات الملابس في مكان واحد. اطلب من بيتك، ادفع عند الاستلام، وإحنا نوصّلك.',
  intro: ['تويست سوق أونلاين بيجمع محلات الملابس والإكسسوارات في مكان واحد.', 'بدل ما تلف على المحلات، بتشوف منتجاتهم كلها من موبايلك، تقارن وتختار، وتطلب. والدفع بيكون عند الاستلام بعد ما تجرّب.'],
  whyH: 'ليه تويست؟',
  why: [[Store, 'محلات حقيقية', 'كل محل ليه صفحته ومنتجاته، وبتتعامل مع ناس تعرفهم.'], [Banknote, 'ادفع عند الاستلام', 'مفيش دفع مقدم. تستلم وتجرّب وبعدين تدفع.'], [Truck, 'توصيل لحد البيت', 'بنوصّل طلبك لحد باب البيت.']],
  howH: 'إزاي بتشتغل؟',
  how: [[Search, 'اختار', 'تصفّح الأقسام أو دوّر بالاسم أو بصورة لبس عجبك.'], [ShoppingBag, 'اطلب', 'ضيف للسلة وأكمل الطلب بخطوات بسيطة.'], [PackageCheck, 'استلم وادفع', 'يوصلك الطلب، تجرّب وتدفع عند الاستلام.']],
  moreH: 'وكمان',
  more: [[PackageSearch, 'مش لاقي حاجة؟', 'قولنا عليها ونوفرهالك.', '/request?from=about'], [Shirt, 'صمّم لبسك', 'يونيفورم، تيشيرتات، فساتين وأكتر.', '/custom-design'], [Store, 'عندك محل؟', 'افتح متجرك على تويست.', '/join']],
  contactH: 'تواصل معانا',
  cta: 'ابدأ التسوق',
};

/** «من نحن» — static story page with the Twyla banner. Nothing here claims numbers that are not live. */
export default function About() {
  const { lang } = useI18n();
  const c = AR; // Arabic-first page (the whole site audience); English falls back to the same text for now
  const ar = lang === 'ar';
  const { data: base } = useApi('/marketplace?q=&category=all&sort=featured');
  const products = base?.stats?.products;
  useEffect(() => { document.title = c.title; const m = document.querySelector('meta[name="description"]'); if (m) m.setAttribute('content', c.desc); }, [c]);
  const fmt = (n) => new Intl.NumberFormat(ar ? 'ar-EG-u-nu-latn' : 'en-US').format(n);
  return (
    <div className="min-h-dvh bg-[#F6F8FB] text-[#03244D]">
      <MarketHeader />
      <main className="container pb-20 pt-4 sm:pt-6">
        <div className="overflow-hidden rounded-2xl shadow-[0_14px_30px_-18px_rgba(11,31,66,.75)] ring-1 ring-black/5 sm:rounded-3xl">
          <img src="/brand/banner-about.webp" alt="إحنا تويست" width="1584" height="672" decoding="async" fetchpriority="high" className="block h-auto w-full" />
        </div>
        <h1 className="sr-only">{c.title}</h1>

        <section className="mx-auto mt-8 max-w-2xl text-center">
          {c.intro.map((p) => <p key={p} className="mt-3 text-base leading-8 text-[#43516a] sm:text-lg">{p}</p>)}
          {products > 0 && <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold shadow-sm ring-1 ring-black/5"><span className="font-display text-lg text-[#F8620A]" dir="ltr">+{fmt(products)}</span>{ar ? 'منتج من محلات حقيقية' : 'products from real stores'}</p>}
        </section>

        <section className="mt-10"><h2 className="font-display text-xl font-extrabold sm:text-2xl">{c.whyH}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {c.why.map(([Icon, t, d]) => <div key={t} className="rounded-2xl border border-line bg-white p-5"><span className="grid h-11 w-11 place-items-center rounded-xl bg-[#03244D] text-white"><Icon className="h-5 w-5" /></span><h3 className="mt-3 font-bold">{t}</h3><p className="mt-1 text-sm leading-7 text-muted">{d}</p></div>)}
          </div>
        </section>

        <section className="mt-10"><h2 className="font-display text-xl font-extrabold sm:text-2xl">{c.howH}</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {c.how.map(([Icon, t, d], i) => <li key={t} className="relative rounded-2xl border border-line bg-white p-5"><span className="absolute end-4 top-3 font-display text-4xl font-black text-[#F8620A]/15" aria-hidden="true">{i + 1}</span><span className="grid h-11 w-11 place-items-center rounded-xl bg-[#F8620A] text-white"><Icon className="h-5 w-5" /></span><h3 className="mt-3 font-bold">{t}</h3><p className="mt-1 text-sm leading-7 text-muted">{d}</p></li>)}
          </ol>
          <div className="mt-5 text-center"><Link to="/search" className="inline-flex items-center rounded-full bg-[#F8620A] px-8 py-3 text-base font-bold text-white shadow-[0_10px_22px_-10px_rgba(248,98,10,.95)] transition hover:brightness-110">{c.cta}</Link></div>
        </section>

        <section className="mt-10"><h2 className="font-display text-xl font-extrabold sm:text-2xl">{c.moreH}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {c.more.map(([Icon, t, d, to]) => <Link key={t} to={to} className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#F8620A]"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#EAF0F8] text-[#03244D]"><Icon className="h-5 w-5" /></span><span><b className="block text-sm">{t}</b><span className="text-[13px] text-muted">{d}</span></span></Link>)}
          </div>
        </section>

        <section className="mt-10 rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="font-bold">{c.contactH}</h2>
          <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold">
            <a className="inline-flex items-center gap-2 rounded-full border border-line-strong px-4 py-2" href={`https://wa.me/${SALES_WHATSAPP}`} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />WhatsApp</a>
            <a className="inline-flex items-center gap-2 rounded-full border border-line-strong px-4 py-2" href={`tel:${SALES_PHONE}`} dir="ltr"><Phone className="h-4 w-4" />{SALES_PHONE}</a>
            <a className="inline-flex items-center gap-2 rounded-full border border-line-strong px-4 py-2" href={`mailto:${CONTACT_EMAIL}`} dir="ltr">{CONTACT_EMAIL}</a>
          </div>
          <p className="mt-3 text-sm text-muted">{ar ? CONTACT_ADDRESS.ar : CONTACT_ADDRESS.en}</p>
          <SocialLinks className="mt-3" />
        </section>
      </main>
    </div>
  );
}
