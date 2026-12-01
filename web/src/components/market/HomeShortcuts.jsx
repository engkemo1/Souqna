import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useI18n } from '../../lib/i18n.jsx';

const IDEAS_AR = ['يونيفورم شركتك', 'فستان بتصميمك', 'زي مطعمك أو كافيهك', 'بدلة على مقاسك', 'يونيفورم مدرستك', 'لبس مناسبتك', 'تيشيرت فريقك أو ناديك', 'طقم تخرّجك', 'أي فكرة في دماغك'];
const IDEAS_EN = ['Your company uniform', 'A dress to your design', 'Your restaurant or café staff', 'A suit made to measure', 'Your school uniform', 'Outfits for your event', 'Your team or club tees', 'Your graduation outfits', 'Any idea you have'];

/** A line that swaps through examples every couple of seconds (a fade + small slide); static for reduced-motion users. */
function Rotating({ items }) {
  const calm = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (calm) return undefined;
    const id = setInterval(() => setI((n) => (n + 1) % items.length), 2200);
    return () => clearInterval(id);
  }, [calm, items.length]);
  if (calm) return <>{items[items.length - 1]}</>;
  return (
    <span className="relative block h-[30px] w-full overflow-hidden">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28, ease: 'easeOut' }} className="absolute inset-x-0 top-0 block">{items[i]}</motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Phone-only: the three discovery helpers (outfit photo, request a product, custom design) as ONE compact row of tiles
 * instead of three tall banners, so the products start a screen earlier. From `md` up the full banners are used instead.
 */
export default function HomeShortcuts({ showPhoto = true, showDesign = true, className = '' }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const tiles = [
    showPhoto && { to: '/visual', img: '/brand/card-visual.webp', title: ar ? 'البسه زيه' : 'Wear it', sub: ar ? 'ارفع صورة لبس عجبك' : 'Upload an outfit photo' },
    { to: '/request?from=home-sourcing', img: '/brand/card-request.webp', title: ar ? 'مش لاقيها؟' : 'Can’t find it?', sub: ar ? 'نوفرهالك' : 'We’ll get it' },
    showDesign && { to: '/custom-design', img: '/brand/card-design.webp', title: ar ? 'تصميم خاص' : 'Custom made', sub: <Rotating items={ar ? IDEAS_AR : IDEAS_EN} /> },
  ].filter(Boolean);
  return (
    <section aria-label={ar ? 'خدمات تويست' : 'Twist services'} className={`md:hidden ${className}`}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-[#03244D]">{ar ? 'خدمات تويست' : 'Twist services'}</h2>
        <Link to="/services" className="shrink-0 text-sm font-semibold text-brand">{ar ? 'عرض الكل' : 'See all'}</Link>
      </div>
      <nav aria-label={ar ? 'خدمات تويست' : 'Twist services'} className={`grid gap-2 ${tiles.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {tiles.map((x) => (
          <Link key={x.to} to={x.to} style={{ background: 'radial-gradient(120% 120% at 15% 90%, #274a85 0%, #14305c 45%, #0b1f42 100%)' }}
            className="group relative flex min-h-[116px] flex-col items-center overflow-hidden rounded-2xl px-2 pb-2.5 pt-2 text-center shadow-[0_10px_22px_-14px_rgba(11,31,66,.8)] transition active:scale-[0.97]">
            <img src={x.img} alt="" aria-hidden="true" loading="lazy" decoding="async" className="pointer-events-none h-[58px] w-auto max-w-full object-contain" />
            <span className="mt-1.5 block font-display text-[13px] font-extrabold leading-tight text-white">{x.title}</span>
            <span className="mt-0.5 block w-full text-[10.5px] font-medium leading-snug text-[#ffd0ad]">{x.sub}</span>
          </Link>
        ))}
      </nav>
    </section>
  );
}
