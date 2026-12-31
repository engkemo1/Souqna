import { MessageCircle, Truck } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { SALES_WHATSAPP } from '../../config/contact.js';

/** «الجيزة» → «للجيزة», «طنطا» → «لـطنطا». */
const toAr = (place) => (/^ال/.test(place) ? `لل${place.slice(2)}` : `لـ${place}`);

/**
 * Shown where a place has no fixed delivery price. The shopper's worries, in their order: do you reach me, what do I risk, what if it is too much.
 * Nothing here promises a price or a time: the team agrees both by phone. Whoever will not order without a number asks for it on WhatsApp with one tap.
 * `place` = the name he reads; `many` = the place is fine, the basket is from shops that are far apart.
 */
export default function ShipByPhone({ place = '', many = false, className = '' }) {
  const { lang } = useI18n(); const ar = lang === 'ar';
  const ask = ar ? `أهلاً تويست، عاوز أعرف سعر الشحن${place ? ` ${toAr(place)}` : ''} قبل ما أطلب.` : `Hi Twist, how much is delivery${place ? ` to ${place}` : ''}?`;
  return (
    <div className={`rounded-xl bg-emerald-50 p-3 text-emerald-950 ${className}`}>
      <p role="status" className="flex items-start gap-2 text-[14px] font-bold leading-6"><Truck className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />{many ? (ar ? 'طلبك من أكتر من محل، وهنوصّله لك' : 'Your order is from several shops, and we deliver it') : ar ? `أيوه، بنوصّل ${place ? toAr(place) : 'لمكانك'}` : `Yes, we deliver ${place ? `to ${place}` : 'to you'}`}</p>
      <p className="mt-1 text-[13px] leading-6">{ar ? 'أكّد طلبك دلوقتي ومش هتدفع حاجة. هنكلمك بسعر الشحن قبل ما نبعته، ولو مش مناسب ليك نلغيه من غير أي مصاريف.' : 'Place your order now and pay nothing. We call you with the delivery price before we send it, and if it does not suit you we cancel at no cost.'}</p>
      <a href={`https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(ask)}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold underline underline-offset-4"><MessageCircle className="h-4 w-4" aria-hidden="true" />{ar ? 'عاوز تعرف السعر الأول؟ اسألنا واتساب' : 'Want the price first? Ask on WhatsApp'}</a>
    </div>
  );
}
