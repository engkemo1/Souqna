import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Users } from 'lucide-react';
import { api } from '../../lib/api.js';

let cached; // one /growth/config call per page load, shared by every place that shows the invite entry
export function useReferralOn() {
  const [cfg, setCfg] = useState(cached);
  useEffect(() => {
    if (cached !== undefined) return undefined;
    let live = true;
    api('/growth/config').then((r) => { cached = r.referral || { on: false }; if (live) setCfg(cached); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return cfg?.on ? cfg : null;
}

/** Slim «ادعُ صاحبك» row: shows only while the admin has the referral tool on, so a closed tool leaves no trace. */
export default function InviteStrip({ className = '' }) {
  const cfg = useReferralOn();
  if (!cfg) return null;
  return (
    <Link to="/invite" className={`flex items-center gap-3 rounded-2xl border border-line bg-elevated px-4 py-3 transition hover:border-brand/40 ${className}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Users className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1"><b className="block text-sm">ادعُ صاحبك وخد هدية</b><span className="block truncate text-[12.5px] text-muted">ابعتله رابطك، ولما يطلب وبيستلم طلبه بتاخد كوبون خصم</span></span>
      <ChevronLeft className="h-4 w-4 shrink-0 text-muted rtl:rotate-0" aria-hidden="true" />
    </Link>
  );
}
