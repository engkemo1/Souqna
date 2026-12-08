import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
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

/** Slim home card for «ادعُ صاحبك» (about 72px, like the promo strips on Amazon / Jumia / Temu): it never pushes the products down.
 *  Shows only while the admin has the referral tool on. The art stays on the left, the text on the right (where Arabic starts). */
export default function InviteStrip({ className = '' }) {
  const cfg = useReferralOn();
  if (!cfg) return null;
  return (
    <Link to="/invite" aria-label="ادعُ صاحبك وخد هدية" className={`group relative flex h-[72px] items-center overflow-hidden rounded-2xl bg-[#F25F0A] ring-1 ring-black/5 transition active:scale-[.99] sm:h-20 sm:max-w-md ${className}`}>
      <img src="/brand/invite-hero-sm.webp" alt="" width="640" height="272" loading="lazy" decoding="async"
        className="pointer-events-none absolute inset-y-0 left-0 h-full w-[150px] object-cover object-[12%_50%] [mask-image:linear-gradient(to_right,#000_62%,transparent)] sm:w-[170px]" />
      <div className="relative min-w-0 flex-1 py-2 pl-[128px] pr-3.5 text-right sm:pl-[150px]">
        <b className="block truncate text-[15px] font-extrabold leading-tight text-white sm:text-base">ادعُ صاحبك وخد هدية</b>
        <span className="mt-0.5 block truncate text-[12px] font-semibold text-[#03244D] sm:text-[13px]">ابعتله رابطك وخد كوبون لما يستلم أول طلب</span>
      </div>
    </Link>
  );
}
