import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { useDepartments } from '../../lib/departments.js';

/**
 * Phones, home page: one row of section chips right under the pinned search bar (الكل · رجالي · حريمي · أطفال · …).
 * One tap lands on that section's products. Only sections that really have products are listed (an empty one disappears and
 * comes back by itself once it gets a product); the last chip opens the custom-design request.
 */
export default function MobileHomeSearch() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const { tops, list, label } = useDepartments();
  const chips = useMemo(() => {
    const has = (d) => Number(d.product_count) > 0 || list.some((x) => x.parent === d.slug && Number(x.product_count) > 0);
    const order = ['men', 'women', 'kids'];
    const mains = order.map((s) => tops.find((d) => d.slug === s)).filter((d) => d && has(d));
    const rest = tops.filter((d) => !order.includes(d.slug) && has(d));
    return [...mains, ...rest].slice(0, 8);
  }, [tops, list]);

  const base = 'inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[13px] font-bold transition active:scale-95';
  return (
    <div className="border-b border-line/60 bg-white pb-3 pt-0.5 sm:hidden">
      <div className="container">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 scrollbar-none" aria-label={ar ? 'الأقسام' : 'Sections'}>
          <Link to="/search" className={`${base} bg-[#FFF3EB] text-[#C2540A]`}>{ar ? 'الكل' : 'All'}</Link>
          {chips.map((d) => <Link key={d.slug} to={`/search?department=${d.slug}`} className={`${base} bg-[#EEF2F8] text-[#03244D]`}>{label(d.slug)}</Link>)}
          {ar && <Link to="/custom-design" className={`${base} gap-1.5 bg-[#EEF2F8] text-[#03244D]`}><Sparkles className="h-3.5 w-3.5 text-[#F8620A]" aria-hidden="true" />تفصيل خاص</Link>}
        </div>
      </div>
    </div>
  );
}
