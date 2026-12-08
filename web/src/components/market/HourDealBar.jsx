import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatMoney } from '../../lib/format.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useToast } from '../ui/Toast.jsx';

/** «عرض الساعة»: shown only while admin has a running hour deal. The server ends it on time; the countdown is just the clock. */
let dealCache = { at: 0, p: null };
/** One shared /growth/hour-deal call (cached 30s) so the bar and the home layout agree on whether a deal is running. */
export function useHourDeal() {
  const [deal, setDeal] = useState(null);
  useEffect(() => {
    let live = true;
    const load = () => {
      if (!dealCache.p || Date.now() - dealCache.at > 30000) { dealCache = { at: Date.now(), p: api('/growth/hour-deal').then((r) => r.deal || null).catch(() => null) }; }
      dealCache.p.then((d) => { if (live) setDeal(d); });
    };
    load();
    const t = setInterval(load, 60000);
    return () => { live = false; clearInterval(t); };
  }, []);
  return deal && deal.endsAt > Date.now() ? deal : null;
}

export default function HourDealBar() {
  const { lang } = useI18n();
  const toast = useToast();
  const deal = useHourDeal();
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  useEffect(() => { if (!deal) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [deal]);
  if (!deal || deal.endsAt <= now) return null;
  const s = Math.max(0, Math.floor((deal.endsAt - now) / 1000));
  const clock = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const off = deal.type === 'fixed' ? formatMoney(deal.value, lang) : `${deal.value}%`;
  const copy = async () => { try { await navigator.clipboard.writeText(deal.code); setDone(true); toast({ title: 'اتنسخ الكود' }); setTimeout(() => setDone(false), 2000); } catch { /* the code is on screen */ } };
  return (
    <div role="status" className="border-b border-brand/20 bg-gradient-to-l from-brand/10 via-brand/5 to-transparent">
      <div className="container flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-1.5 text-[12.5px] sm:gap-x-4 sm:text-sm">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#B84508]"><img src="/brand/hour-deal.webp" alt="" width="28" height="28" decoding="async" className="h-7 w-7" />عرض الساعة: خصم {off}<span className="hidden sm:inline">{deal.minSubtotal ? ` للطلبات من ${formatMoney(deal.minSubtotal, lang)}` : ''}</span></span>
        <span dir="ltr" className="rounded-lg bg-fg px-2 py-0.5 font-mono text-[13px] font-bold tabular-nums text-canvas" aria-label="الوقت المتبقي">{clock}</span>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-elevated px-3 py-1 font-mono text-[13px] font-bold">
          {deal.code}{done ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
        {deal.left != null && deal.left <= 20 && <span className="text-[12px] text-muted">فاضل {deal.left} استخدام بس</span>}
      </div>
    </div>
  );
}
