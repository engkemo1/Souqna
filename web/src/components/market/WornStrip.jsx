import { Link } from 'react-router-dom';
import SmartImage from '../ui/SmartImage.jsx';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { sp } from '../../lib/store.jsx';

const ENOUGH = 6;
/** «لابسينها»: photos customers took of what they bought, each leading to the piece. Nothing is shown until there are enough of them. */
export default function WornStrip() {
  const { lang, tr } = useI18n(); const ar = lang === 'ar'; const { data } = useApi('/worn'); const items = data?.items || [];
  if (items.length < ENOUGH) return null;
  return (
    <section className="container mt-8 sm:mt-12" aria-label={ar ? 'لابسينها' : 'Worn by customers'}>
      <h2 className="font-display text-xl font-bold sm:text-2xl">{ar ? 'لابسينها' : 'Worn by customers'}</h2>
      <p className="mb-3 mt-0.5 text-sm text-muted">{ar ? 'صور حقيقية من عملاء اشتروا. دوس على الصورة تشوف القطعة.' : 'Real photos from buyers. Tap one to see the piece.'}</p>
      <ul className="scroll-x -mx-4 gap-3 px-4 sm:mx-0 sm:px-0">{items.map((x) => (
        <li key={x.id} className="w-[40%] shrink-0 snap-start sm:w-48"><Link to={sp(x.product.store.slug, `p/${x.product.slug}`)} className="block overflow-hidden rounded-2xl border border-line bg-elevated">
          <SmartImage media={x.photo} alt={`${ar ? 'صورة عميل لـ' : 'Customer photo of'} ${tr(x.product.name)}`} className="aspect-[3/4] w-full" sizes="(min-width:640px) 192px, 40vw" />
          <span className="block px-2.5 pt-2 text-[12.5px] text-muted">{x.name} {'★'.repeat(x.rating)}</span><span className="block truncate px-2.5 text-[13px]">{tr(x.product.name)}</span><span className="block px-2.5 pb-2.5 text-[13.5px] font-bold">{formatMoney(x.product.price, lang)}</span>
        </Link></li>))}</ul>
    </section>
  );
}
