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
  let gift = null; try { if (localStorage.getItem('twist.pending.coupon')) gift = Number(localStorage.getItem('twist.pending.gift')) || 0; } catch { /* ok */ }
  if (gift !== null) { // a friend's gift is waiting: remind them to use it
    return (
      <Link to="/search" aria-label="هديتك مستنياك" className={`flex h-[84px] w-full items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-[#F47628] via-[#F46A18] to-[#F25F0A] px-4 shadow-sm transition active:scale-[.99] ${wide ? '' : 'sm:max-w-3xl sm:mx-auto'} ${className}`}>
        <span className="text-4xl" aria-hidden="true">🎁</span>
        <div className="min-w-0 flex-1 text-right">
          <b className="block truncate text-[17px] font-black leading-tight text-white sm:text-[21px]">{gift > 0 ? `هديتك ${gift} جنيه مستنياك` : 'هديتك مستنياك'}</b>
          <span className="mt-1 block text-[12.5px] font-bold leading-[1.35] text-[#03244D] sm:text-[15px]">اطلب دلوقتي وهتتخصم لوحدها من أول طلب</span>
        </div>
        <ChevronLeft className="h-6 w-6 shrink-0 text-white" aria-hidden="true" />
      </Link>
    );
  }
  if (!cfg) return null;
  return (
    <>
      {/* phone: art + live text (the picture's own text would be too small to read) */}
      <Link to="/invite" aria-label="اعزم صاحبك واكسبوا سوا" className={`group relative flex h-[84px] w-full items-center overflow-hidden rounded-2xl bg-gradient-to-r from-[#F47628] via-[#F46A18] to-[#F25F0A] shadow-[0_8px_20px_-12px_rgba(242,95,10,.9)] ring-1 ring-black/5 transition active:scale-[.99] sm:hidden ${className}`}>
        <img src="/brand/invite-art2.webp" alt="" width="640" height="320" loading="lazy" decoding="async"
          className="pointer-events-none absolute inset-y-0 left-0 h-full w-auto max-w-none [mask-image:linear-gradient(to_right,#000_80%,transparent)]" />
        <div className="relative flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-[150px] pr-3.5">
          <div className="min-w-0 flex-1 text-right">
            <b className="block text-[15.5px] font-black leading-[1.25] text-white drop-shadow-[0_1px_0_rgba(3,36,77,.25)]">اعزم صاحبك واكسبوا سوا!</b>
            <span className="mt-0.5 block text-[12px] font-bold leading-[1.3] text-[#03244D]">ابعت رابطك واكتشفوا هديتكم</span>
          </div>
        </div>
      </Link>
      {/* tablet / desktop: the full banner picture */}
      <Link to="/invite" aria-label="اعزم صاحبك واكسبوا سوا" className={`hidden overflow-hidden rounded-2xl shadow-[0_8px_20px_-12px_rgba(242,95,10,.9)] ring-1 ring-black/5 transition hover:brightness-105 active:scale-[.995] sm:block ${wide ? '' : 'sm:mx-auto sm:max-w-5xl'} ${className}`}>
        <img src="/brand/invite-banner.webp" alt="اعزم صاحبك واكسبوا سوا! مفاجأة كبيرة مستنياكم" width="1800" height="360" loading="lazy" decoding="async" className="block h-auto w-full" />
      </Link>
    </>
  );
}
