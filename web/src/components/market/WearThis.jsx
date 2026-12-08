import { Link } from 'react-router-dom';
import { ArrowRight, Camera } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';

/**
 * Upload an outfit photo and let the stylist find the closest real products.
 * The picture carries the headline; the button is a real link placed in the empty space under the text.
 */
export default function WearThis({ className = '' }) {
  const { t } = useI18n();
  return (
    <section className={className}>
      <Link to="/visual" aria-label={t('wear.cta')} className="group relative block overflow-hidden rounded-3xl shadow-[0_14px_30px_-16px_rgba(11,31,66,.7)] transition hover:shadow-[0_18px_36px_-16px_rgba(11,31,66,.85)]">
        <img
          src="/brand/visual-banner.webp" srcSet="/brand/visual-banner-sm.webp 800w, /brand/visual-banner.webp 1584w" sizes="(min-width: 1024px) 1100px, 100vw"
          width="1584" height="672" loading="lazy" decoding="async"
          alt="شفت لبس عجبك؟ البسه زيه. ارفع صورته ونلاقيلك أقرب قطعة"
          className="block aspect-[1584/672] w-full"
        />
        {/* the text in the picture sits on the right half in every language, so the button is placed by physical position (not logical) */}
        <span className="absolute bottom-[6%] left-[74.5%] inline-flex -translate-x-1/2 items-center gap-[.5em] whitespace-nowrap rounded-[.9em] bg-[#F8620A] px-[1.3em] py-[.65em] text-[clamp(11px,1.15vw+2px,17px)] font-extrabold text-white shadow-[0_10px_20px_-8px_rgba(248,98,10,.9)] ring-2 ring-white/70 transition group-hover:brightness-110 group-active:scale-[.98]">
          <Camera className="h-[1.25em] w-[1.25em]" />{t('wear.cta')}<ArrowRight className="h-[1.1em] w-[1.1em] rtl:rotate-180" />
        </span>
      </Link>
    </section>
  );
}
