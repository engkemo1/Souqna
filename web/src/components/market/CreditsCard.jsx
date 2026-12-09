import { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatMoney } from '../../lib/format.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useToast } from '../ui/Toast.jsx';

const KIND = { cashback: 'رصيد تويست', referral_inviter: 'مكافأة دعوة', referral_milestone: 'مكافأة دعوات', dormant: 'وحشتنا', hour_deal: 'عرض الساعة', referral_invitee: 'هدية صاحبك' };

/** Slim «رصيد تويست» row in the account: the shopper's unused coupons from cashback / invites / win-back. Hidden when there are none. */
export default function CreditsCard({ className = '' }) {
  const { lang } = useI18n();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState('');
  useEffect(() => { api('/growth/my-credits').then((r) => setItems(r.items || [])).catch(() => {}); }, []);
  if (!items.length) return null;
  const copy = async (code) => { try { await navigator.clipboard.writeText(code); setDone(code); toast({ title: 'اتنسخ الكود' }); setTimeout(() => setDone(''), 2000); } catch { /* the code is on screen */ } };
  return (
    <section className={`overflow-hidden rounded-2xl bg-gradient-to-r from-[#F37A2C] via-[#F7701B] to-[#F25F0A] shadow-[0_8px_20px_-12px_rgba(242,95,10,.9)] ring-1 ring-black/5 ${className}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="relative flex h-[84px] w-full items-center text-right sm:h-[104px]">
        <img src="/brand/credit-art.webp" alt="" width="420" height="295" loading="lazy" decoding="async"
          className="pointer-events-none absolute inset-y-0 left-0 h-full w-auto max-w-none [mask-image:linear-gradient(to_right,#000_70%,transparent)]" />
        <span className="relative flex min-w-0 flex-1 items-center gap-3 py-2 pl-[112px] pr-4 sm:justify-center sm:gap-6 sm:pl-[150px] sm:pr-7">
          <span className="min-w-0 flex-1 sm:flex-none">
            <b className="block truncate text-[17px] font-black leading-tight text-white drop-shadow-[0_1px_0_rgba(3,36,77,.25)] sm:text-[23px]">رصيد تويست: {items.length} {items.length > 2 ? 'كوبونات' : 'كوبون'} ليك</b>
            <span className="mt-1 block text-[12.5px] font-bold leading-[1.35] text-[#03244D] sm:text-[15px]">دوس تشوف الأكواد وتاريخ انتهائها</span>
          </span>
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-[15px] font-extrabold text-[#03244D] shadow-[0_6px_14px_-6px_rgba(3,36,77,.6)] sm:inline-flex">{open ? 'إخفاء' : 'شوف الأكواد'}<ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" /></span>
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[#03244D] shadow sm:hidden"><ChevronDown className={`h-[18px] w-[18px] transition ${open ? 'rotate-180' : ''}`} /></span>
        </span>
      </button>
      {open && (
        <ul className="divide-y divide-[#03244D]/10 bg-elevated">
          {items.map((c) => (
            <li key={c.code} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
              <div className="min-w-0 flex-1"><b>{c.type === 'percentage' ? `${c.value}٪ خصم` : c.type === 'free_shipping' ? 'شحن مجاني' : `${formatMoney(c.value, lang)} خصم`}</b> <span className="text-muted">· {KIND[c.kind] || 'كوبون'}{c.min_subtotal ? ` · للطلبات من ${formatMoney(c.min_subtotal, lang)}` : ''}{c.ends_at ? <> · لحد <bdi dir="ltr" className="whitespace-nowrap">{c.ends_at}</bdi></> : null}</span></div>
              <button type="button" onClick={() => copy(c.code)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-dashed border-[#F25F0A] px-2.5 font-mono text-[12px] font-bold" dir="ltr">{c.code}{done === c.code ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
