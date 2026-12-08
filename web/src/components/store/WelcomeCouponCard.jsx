import { Check, Copy, LockKeyhole, ShoppingBag, ShieldCheck, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { sp } from '../../lib/store.jsx';
import { useToast } from '../ui/Toast.jsx';

/**
 * "New shopper gift": a picture (the headline is baked into it, no number shown) with a real
 * ticket strip under it — the code, a copy button, a shopping button and EVERY material
 * condition (first order only, minimum order, discount cap) as real text.
 * It only renders when admin has promoted a live coupon (Admin → Coupons → «اعرضه في الصفحة الرئيسية»).
 */
export default function WelcomeCouponCard({ coupon, slug }) {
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
      <div className="overflow-hidden rounded-[24px] bg-[#03244D] shadow-[0_18px_40px_-26px_rgba(3,36,77,.9)] sm:rounded-[28px]">
        <img
          src="/brand/welcome-gift.webp"
          srcSet="/brand/welcome-gift-sm.webp 800w, /brand/welcome-gift.webp 1584w"
          sizes="(min-width: 1024px) 1100px, 100vw"
          width="1584" height="672" loading="lazy" decoding="async"
          alt={ar ? 'هدية ترحيب لأول طلب ليك — خصم خاص للعملاء الجدد من تويست' : 'Welcome gift for your first order — a special discount for new customers'}
          className="block aspect-[1584/672] w-full"
        />
        <div className="grid items-center gap-3 px-4 py-4 sm:grid-cols-[1fr_auto] sm:gap-6 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white sm:text-base">{ar ? 'ادخل الكود في صفحة الدفع' : 'Enter the code at checkout'}</p>
            {chips.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5 text-[12px] font-semibold text-white/90">
                {chips.map((x) => <li key={x.text} className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1.5"><x.icon className="h-3.5 w-3.5 text-[#F8620A]" aria-hidden="true" />{x.text}</li>)}
              </ul>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:w-[340px] sm:flex-row sm:items-stretch">
            <button type="button" onClick={copy} aria-label={ar ? 'انسخ الكود ' + c.code : 'Copy code ' + c.code}
              className="flex min-h-12 flex-1 items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#F8620A] bg-white px-3.5 text-start text-[#03244D] transition hover:bg-[#FFF4EC] active:scale-[.99]">
              <span className="min-w-0">
                <span className="block text-[10px] font-bold text-[#6B7A90]">{ar ? 'كود الهدية' : 'Gift code'}</span>
                <span className="block truncate font-mono text-lg font-black leading-tight tracking-[.12em]" dir="ltr">{c.code}</span>
              </span>
              {copied ? <Check className="h-5 w-5 shrink-0 text-emerald-600" /> : <Copy className="h-5 w-5 shrink-0" />}
            </button>
            <Link to={sp(slug, 'shop')} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#F8620A] px-4 text-sm font-extrabold text-white transition hover:brightness-110 active:scale-[.99]">
              <ShoppingBag className="h-4 w-4" />{ar ? 'اختار منتجاتك' : 'Start shopping'}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
