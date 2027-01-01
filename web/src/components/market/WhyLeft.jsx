import { useState } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { journeyLog } from '../../lib/journey.js';

const FLAG = 'twist.atCheckout'; const ASKED = 'twist.whyAsked';
/** The checkout marks that it was opened; an order clears the mark. */
export const markCheckout = (on) => { try { if (on) sessionStorage.setItem(FLAG, '1'); else sessionStorage.removeItem(FLAG); } catch { /* storage unavailable */ } };
const due = () => { try { return sessionStorage.getItem(FLAG) === '1' && Date.now() - Number(localStorage.getItem(ASKED) || 0) > 7 * 864e5; } catch { return false; } };

const REASONS = [
  ['shipping', 'مصاريف الشحن', 'Delivery cost', 'اختار مكانك فوق وشوف سعر التوصيل قبل ما تكمّل.', 'Choose your place above to see the price first.'],
  ['price', 'السعر', 'The price', 'حط المنتج في المفضلة وهنبلغك لو سعره نزل.', 'Save it to favourites and we will tell you if the price drops.'],
  ['size', 'مش متأكد من المقاس', 'Not sure of the size', 'شوف جدول المقاسات في صفحة المنتج. ولو طلع مش مناسب، الاستبدال حسب سياسة المحل.', 'Check the size chart on the product page. Exchanges follow the shop’s policy.'],
  ['trust', 'عايز أتأكد من المحل', 'Checking the shop', 'مش بتدفع أي حاجة دلوقتي. بتدفع كاش لما الطلب يوصلك.', 'Nothing to pay now. You pay cash when the order arrives.'],
  ['later', 'بفكر وهرجع', 'Still thinking', 'تمام. سلتك محفوظة على الجهاز ده.', 'Fine. Your basket is saved on this device.'],
];

/** One tap, once a week at most: a shopper who came back from the checkout says what stopped them. The answers are counted in «رحلة الزوار». */
export default function WhyLeft({ className = '' }) {
  const { lang } = useI18n(); const ar = lang === 'ar';
  const [open, setOpen] = useState(due); const [said, setSaid] = useState(null);
  if (!open) return null;
  const done = () => { try { localStorage.setItem(ASKED, String(Date.now())); } catch { /* storage unavailable */ } };
  if (said) return <p role="status" className={`rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold leading-6 text-emerald-900 ${className}`}>{ar ? said[3] : said[4]}</p>;
  return (
    <section className={`rounded-2xl border border-line bg-elevated p-4 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[15px] font-bold">{ar ? 'إيه اللي وقفك؟ يمكن نقدر نساعد' : 'What stopped you? We may be able to help'}</h2>
        <button type="button" aria-label={ar ? 'إغلاق' : 'Close'} onClick={() => { done(); setOpen(false); }} className="-m-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/[0.05]"><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {REASONS.map((r) => <button key={r[0]} type="button" onClick={() => { journeyLog('reason', r[0]); done(); setSaid(r); }} className="min-h-11 rounded-xl border border-line-strong px-4 text-sm font-semibold transition hover:border-fg/50">{ar ? r[1] : r[2]}</button>)}
      </div>
    </section>
  );
}
