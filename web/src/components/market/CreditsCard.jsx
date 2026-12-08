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
    <section className={`overflow-hidden rounded-2xl bg-[#F25F0A] ring-1 ring-black/5 ${className}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="relative flex h-[72px] w-full items-center text-right">
        <img src="/brand/credit-hero-sm.webp" alt="" width="640" height="272" loading="lazy" decoding="async"
          className="pointer-events-none absolute inset-y-0 left-0 h-full w-[150px] object-cover object-[12%_50%] [mask-image:linear-gradient(to_right,#000_62%,transparent)]" />
        <span className="relative min-w-0 flex-1 py-2 pl-[128px] pr-3.5">
          <b className="block truncate text-[15px] font-extrabold leading-tight text-white">رصيد تويست: {items.length} {items.length > 2 ? 'كوبونات' : 'كوبون'} ليك</b>
          <span className="mt-0.5 block truncate text-[12px] font-semibold text-[#03244D]">دوس تشوف الأكواد وتاريخ انتهائها</span>
        </span>
        <ChevronDown className={`absolute end-auto left-2 h-4 w-4 text-white transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <ul className="divide-y divide-[#03244D]/10 bg-elevated">
          {items.map((c) => (
            <li key={c.code} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
              <div className="min-w-0 flex-1"><b>{c.type === 'percentage' ? `${c.value}٪ خصم` : c.type === 'free_shipping' ? 'شحن مجاني' : `${formatMoney(c.value, lang)} خصم`}</b> <span className="text-muted">· {KIND[c.kind] || 'كوبون'}{c.min_subtotal ? ` · للطلبات من ${formatMoney(c.min_subtotal, lang)}` : ''}{c.ends_at ? <> · لحد <bdi dir="ltr">{c.ends_at}</bdi></> : null}</span></div>
              <button type="button" onClick={() => copy(c.code)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-dashed border-[#F25F0A] px-2.5 font-mono text-[12px] font-bold" dir="ltr">{c.code}{done === c.code ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
