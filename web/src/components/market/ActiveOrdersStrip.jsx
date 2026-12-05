import { Link } from 'react-router-dom';
import { PackageCheck, ChevronLeft } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { useActiveOrders } from '../../lib/activeOrders.js';

const STEP = { pending: ['بانتظار تأكيد المحل', 'Waiting for the shop'], confirmed: ['المحل أكد طلبك', 'Confirmed'], processing: ['بيتجهّز', 'Being prepared'], shipped: ['في الطريق إليك', 'On its way'] };

/** «Your orders» shortcut under the header (like Amazon / Jumia): only appears when this device has orders still in progress. */
export default function ActiveOrdersStrip() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const { active, count } = useActiveOrders();
  if (!count) return null;
  const first = active[0];
  const single = count === 1;
  const step = STEP[first.status]?.[ar ? 0 : 1];
  const href = single ? `/track/${first.token}` : '/track';
  return (
    <div className="border-b border-line bg-[#EAF0F8]">
      <Link to={href} className="container flex items-center gap-3 py-2.5 text-sm">
        <PackageCheck className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">
          <strong className="text-fg">{single ? (ar ? 'طلبك جاري' : 'Your order is in progress') : (ar ? `عندك ${count} طلبات جارية` : `${count} orders in progress`)}</strong>
          {single && step ? <span className="text-muted"> · {step}</span> : null}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 font-bold text-brand">{ar ? 'تابع طلباتك' : 'Track'}<ChevronLeft className="h-4 w-4 ltr:rotate-180" /></span>
      </Link>
    </div>
  );
}
