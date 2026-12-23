import { Link } from 'react-router-dom';
import { ArrowRight, Camera, Search, ShoppingBag, Sparkles } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';

/**
 * «شفت لبس عجبك؟ البسه زيه» — upload an outfit photo and the stylist finds the closest real products in Banha.
 * Built as real HTML (no text baked into a picture): it stays sharp on every screen, follows the language / direction,
 * and the whole card is one big link to /visual.
 */
export default function WearThis({ className = '' }) {
  const { t, lang } = useI18n();
  const ar = lang !== 'en';
  const steps = ar
    ? [[Camera, 'ارفع صورة', 'من إنستجرام أو تيك توك أو الجاليري'], [Search, 'بندوّر لك', 'تويلا بتقارن اللبس بمحلات بنها'], [ShoppingBag, 'اطلبه', 'أقرب القطع وبالأسعار والمقاسات']]
    : [[Camera, 'Upload a photo', 'From Instagram, TikTok or your gallery'], [Search, 'We search', 'Twila compares it with Banha stores'], [ShoppingBag, 'Order it', 'Closest pieces with prices and sizes']];
  return (
    <section className={className} aria-label={t('wear.title')}>
      <Link
        to="/visual"
        aria-label={t('wear.cta')}
        className="group relative block overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F42] via-[#10305f] to-[#1b4a8a] p-5 text-white shadow-[0_14px_30px_-16px_rgba(11,31,66,.7)] transition hover:shadow-[0_18px_36px_-16px_rgba(11,31,66,.85)] sm:p-7 lg:p-9"
      >
        {/* soft decoration, purely visual */}
        <span aria-hidden="true" className="pointer-events-none absolute -top-16 -end-10 h-56 w-56 rounded-full bg-[#F8620A]/25 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-20 -start-10 h-52 w-52 rounded-full bg-sky-400/15 blur-3xl" />

        <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-10">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[12px] font-bold text-white/90 ring-1 ring-white/20">
              <Sparkles className="h-3.5 w-3.5 text-[#FFB27A]" aria-hidden="true" />{ar ? 'بحث بالصورة' : 'Search by photo'}
            </span>
            <h2 className="mt-3 text-[22px] font-extrabold leading-tight sm:text-[28px] lg:text-[34px]">{t('wear.title')}</h2>
            <p className="mt-2 max-w-xl text-[13.5px] leading-6 text-white/80 sm:text-[15px] sm:leading-7">{t('wear.sub')}</p>
            <span className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[#F8620A] px-5 py-3 text-[14.5px] font-extrabold text-white shadow-[0_10px_20px_-8px_rgba(248,98,10,.9)] ring-2 ring-white/60 transition group-hover:brightness-110 group-active:scale-[.98] sm:text-[16px]">
              <Camera className="h-5 w-5" aria-hidden="true" />{t('wear.cta')}<ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </span>
          </div>

          <ol className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
            {steps.map(([Icon, title, sub], i) => (
              <li key={i} className="flex items-center gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur-sm">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[#0B1F42]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-extrabold"><span className="text-[#FFB27A]">{i + 1}.</span> {title}</span>
                  <span className="block text-[12px] leading-5 text-white/75">{sub}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </Link>
    </section>
  );
}
