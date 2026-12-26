import { Check, Copy, LockKeyhole, ShoppingBag, ShieldCheck, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { useToast } from '../ui/Toast.jsx';

/**
 * "New shopper gift": one slim strip — the gift, EVERY material condition (first order only, minimum order, discount cap) as real
 * text, and the code with a copy button. It used to be a full-width picture that pushed the shop's products off the screen.
 * It only renders when admin has promoted a live coupon (Admin → Coupons → «اعرضه في الصفحة الرئيسية»).
 */
export default function WelcomeCouponCard({ coupon }) {
  const { lang } = useI18n();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  // A local preview remains useful before a coupon is created in the local database. Production still requires a real promoted coupon.
  const c = coupon?.code ? coupon : import.meta.env.DEV ? { code: 'WELCOME', type: 'percentage', value: 5, maxDiscount: 40, minSubtotal: 500, firstOrderOnly: true } : null;
  if (!c) return null;

  const ar = lang === 'ar';
  const copy = async () => {
    try { await navigator.clipboard?.writeText(c.code); } catch { /* the code stays readable for manual copy */ }
    setCopied(true); setTimeout(() => setCopied(false), 2200);
    toast({ title: ar ? 'اتنسخ الكود' : 'Code copied', description: c.code });
  };
  const chips = [
    c.firstOrderOnly && { icon: LockKeyhole, text: ar ? 'لأول طلب فقط' : 'First order only' },
    c.minSubtotal > 0 && { icon: ShoppingBag, text: (ar ? 'للطلبات من ' : 'Orders from ') + formatMoney(c.minSubtotal, lang) },
    c.type === 'percentage' && c.maxDiscount > 0 && { icon: Wallet, text: (ar ? 'بحد أقصى خصم ' : 'Discount up to ') + formatMoney(c.maxDiscount, lang) },
    c.type === 'free_shipping' && { icon: ShieldCheck, text: ar ? 'شحن مجاني' : 'Free shipping' },
  ].filter(Boolean);

  return (
    <section className="container mt-4 sm:mt-6" aria-label={ar ? 'هدية ترحيب لأول طلب' : 'Welcome gift for your first order'}>
      <div className="flex flex-col gap-4 overflow-hidden rounded-3xl px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:gap-6 lg:py-3" style={{ background: 'linear-gradient(to left, #FE7F33 0%, #FE7F33 22%, #F8620A 100%)' }}>
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <img src="/brand/gift-box.webp" alt="" width="520" height="392" loading="lazy" decoding="async" className="h-auto w-[104px] shrink-0 sm:w-[150px]" />
          <div className="min-w-0">
            <p className="font-display text-[19px] font-bold leading-snug text-[#03244D] sm:text-[24px]">{ar ? 'هدية ترحيب لأول طلب ليك' : 'A welcome gift for your first order'}</p>
            {chips.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5 text-[12.5px] font-semibold text-[#03244D]">
                {chips.map((x) => <li key={x.text} className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1"><x.icon className="h-3.5 w-3.5 text-[#C24A00]" aria-hidden="true" />{x.text}</li>)}
              </ul>
            )}
          </div>
        </div>
        <button type="button" onClick={copy} aria-label={ar ? 'انسخ الكود ' + c.code : 'Copy code ' + c.code}
          className="flex min-h-[52px] items-center justify-between gap-5 rounded-xl bg-white px-4 text-[#03244D] transition hover:bg-[#FFF4EC] active:scale-[.99] lg:min-w-[250px]">
          <span className="truncate font-mono text-lg font-black tracking-[.1em]" dir="ltr">{c.code}</span>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[14px] font-bold">{copied ? <><Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />{ar ? 'اتنسخ' : 'Copied'}</> : <><Copy className="h-4 w-4" aria-hidden="true" />{ar ? 'انسخ الكود' : 'Copy code'}</>}</span>
        </button>
      </div>
    </section>
  );
}
