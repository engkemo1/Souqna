import { Link } from 'react-router-dom';
import { Star, Truck, Repeat, ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { storeDeliveryLine } from '../../lib/deliveryDays.js';
import { returnDaysOf } from '../../lib/returns.js';
import { sp } from '../../lib/store.jsx';
import { StoreLogo } from '../store/StoreChrome.jsx';

/** Thin Twist-wide bar above the marketplace header on product pages (replaces the store's own announcement bar). */
export function TwistTopBar() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  return (
    <div className="bg-btn text-on-btn">
      <p className="container py-2 text-center text-[12.5px] font-semibold sm:text-[13px]">
        {ar ? 'الدفع عند الاستلام · قيس وعاين مع المندوب قبل ما تدفع · توصيل لحد باب البيت' : 'Cash on delivery · Try it with the courier before you pay · Delivered to your door'}
      </p>
    </div>
  );
}

/** Who sells this product: logo, name, rating (only when the store has reviews), delivery and return time, link to the store. */
export function StoreStrip({ store }) {
  const { tr, lang, isRtl } = useI18n();
  const ar = lang === 'ar';
  const Arrow = isRtl ? ChevronLeft : ChevronRight;
  const ret = returnDaysOf(store);
  return (
    <div className="border-b border-line bg-secondary/60">
      <div className="container flex items-center gap-3 py-2.5">
        <Link to={sp(store.slug)} className="flex min-w-0 items-center gap-2.5">
          <StoreLogo store={store} size={36} className="h-9 w-9" />
          <span className="truncate text-sm font-bold">{tr(store.name)}</span>
        </Link>
        <div className="hidden min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted sm:flex">
          {store.ratingCount > 0 && <span className="inline-flex items-center gap-1 font-semibold text-fg"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{store.rating}<span className="font-normal text-muted">({store.ratingCount})</span></span>}
          <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" />{storeDeliveryLine(store, ar)}</span>
          {ret > 0 && <span className="inline-flex items-center gap-1"><Repeat className="h-3.5 w-3.5" />{ar ? `استبدال واسترجاع خلال ${ret} ${ret <= 10 ? 'أيام' : 'يوم'}` : `Returns within ${ret} days`}</span>}
        </div>
        <Link to={sp(store.slug)} className="ms-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-line-strong bg-elevated px-3 py-1.5 text-[12.5px] font-bold hover:bg-secondary">
          {ar ? 'زيارة المحل' : 'Visit store'}<Arrow className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="container -mt-1 flex items-center gap-3 pb-2 text-[12px] text-muted sm:hidden">
        {store.ratingCount > 0 && <span className="inline-flex items-center gap-1 font-semibold text-fg"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />{store.rating}</span>}
        <span className="inline-flex items-center gap-1"><Truck className="h-3 w-3" />{storeDeliveryLine(store, ar)}</span>
      </div>
    </div>
  );
}
