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

/** Slim promo card for «ادعُ صاحبك» (Amazon / Jumia / Temu style: one clear line, one button, never taller than ~100px).
 *  Phone: full width, 84px, art on the left and the text on the right (where Arabic starts). Desktop: centred, 104px, with a white call-to-action pill.
 *  Shows only while the admin has the referral tool on. `wide` makes it fill its parent (used on the order page). */
export default function InviteStrip({ className = '', wide = false }) {
  const cfg = useReferralOn();
  if (!cfg) return null;
  return (
    <Link to="/invite" aria-label="ادعُ صاحبك وخد هدية" className={`group relative flex h-[84px] w-full items-center overflow-hidden rounded-2xl bg-gradient-to-r from-[#F47628] via-[#F46A18] to-[#F25F0A] shadow-[0_8px_20px_-12px_rgba(242,95,10,.9)] ring-1 ring-black/5 transition active:scale-[.99] sm:h-[104px] ${wide ? '' : 'sm:mx-auto sm:max-w-3xl'} ${className}`}>
      <img src="/brand/invite-art.webp" alt="" width="420" height="304" loading="lazy" decoding="async"
        className="pointer-events-none absolute inset-y-0 left-0 h-full w-auto max-w-none [mask-image:linear-gradient(to_right,#000_70%,transparent)]" />
      <div className="relative flex min-w-0 flex-1 items-center gap-3 py-2 pl-[112px] pr-4 sm:justify-center sm:gap-6 sm:pl-[150px] sm:pr-7">
        <div className="min-w-0 flex-1 text-right sm:flex-none">
          <b className="block truncate text-[17px] font-black leading-tight text-white drop-shadow-[0_1px_0_rgba(3,36,77,.25)] sm:text-[23px]">ادعُ صاحبك وخد هدية</b>
          <span className="mt-1 block text-[12.5px] font-bold leading-[1.35] text-[#03244D] sm:text-[15px]">ابعتله رابطك، وخد كوبون لما يستلم أول طلب</span>
        </div>
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-[15px] font-extrabold text-[#03244D] shadow-[0_6px_14px_-6px_rgba(3,36,77,.6)] transition group-hover:-translate-x-0.5 sm:inline-flex">ادعُ صاحبك<ChevronLeft className="h-4 w-4" /></span>
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[#03244D] shadow sm:hidden"><ChevronLeft className="h-[18px] w-[18px]" /></span>
      </div>
    </Link>
  );
}
