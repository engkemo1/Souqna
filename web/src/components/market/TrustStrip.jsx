import { Banknote, Eye, Truck, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { savedTryOn, tryOnText } from '../../lib/tryOn.js';

/** One calm line of trust under the header: what the shopper can count on at Twist. Scrolls sideways on small phones. */
export default function TrustStrip() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const tryOn = tryOnText(savedTryOn(), ar);
  const items = [
    { Icon: Banknote, text: ar ? 'الدفع عند الاستلام' : 'Cash on delivery' },
    ...(tryOn ? [{ Icon: Eye, text: tryOn }] : []),
    { Icon: Truck, text: ar ? 'توصيل لحد باب البيت' : 'Delivered to your door' },
    { Icon: ShieldCheck, text: ar ? 'الشحن والتحصيل من تويست' : 'Shipping & payment by Twist' },
  ];
  return (
    <div className="border-b border-line bg-elevated">
      <ul className="container flex items-center gap-x-6 gap-y-1 overflow-x-auto py-2 text-[12.5px] font-semibold text-muted [scrollbar-width:none] sm:justify-center sm:overflow-visible [&::-webkit-scrollbar]:hidden">
        {items.map(({ Icon, text }) => (
          <li key={text} className="flex shrink-0 items-center gap-1.5"><Icon className="h-4 w-4 text-primary" aria-hidden="true" />{text}</li>
        ))}
      </ul>
    </div>
  );
}
