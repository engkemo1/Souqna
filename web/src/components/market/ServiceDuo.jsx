import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';

/** The two services that set Twist apart, each with its own artwork: «نوفرهالك» and «تصميم خاص». The app's home page has the same two cards. */
export default function ServiceDuo({ beside = false, className = '' }) { // beside: next to the banner on a wide screen, one card above the other
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const cards = [
    { to: '/request?from=home-sourcing', art: '/brand/duo-request.webp', title: ar ? 'نوفرهالك' : 'We’ll find it', line: ar ? 'ابعت صورتها ونجيبهالك' : 'Send a photo, we get it', bg: 'linear-gradient(225deg,#FFF1E6,#FFCFAE)', text: 'text-[#03244D]', sub: 'text-[#03244D]', dot: 'bg-[#03244D] text-white' },
    { to: '/custom-design', art: '/brand/duo-design.webp', title: ar ? 'تصميم خاص' : 'Custom made', line: ar ? 'من فكرتك لقطعة تلبسها' : 'From your idea to wear', bg: 'linear-gradient(225deg,#0B3C7A,#03244D)', text: 'text-white', sub: 'text-[#D5E0F0]', dot: 'bg-[#F8620A] text-[#03244D]' },
  ];
  return (
    <div className={`grid gap-2.5 sm:gap-5 ${beside ? 'grid-cols-2 lg:h-full lg:grid-cols-1 lg:grid-rows-2' : 'grid-cols-2'} ${className}`}>
      {cards.map((c) => (
        <Link key={c.to} to={c.to} style={{ background: c.bg }} className={`group relative block h-[148px] overflow-hidden rounded-[22px] px-3.5 pt-3 transition active:scale-[.98] sm:h-[190px] sm:rounded-[28px] sm:px-7 sm:pt-6 ${beside ? 'lg:h-auto lg:px-5 lg:pt-4 xl:px-7 xl:pt-6 3xl:px-10 3xl:pt-9' : ''}`}>
          <span className={`block font-display text-[17px] font-extrabold leading-[1.35] sm:text-2xl ${beside ? '3xl:text-[34px]' : ''} ${c.text}`}>{c.title}</span>
          <span className={`block text-[12px] font-medium leading-[1.4] sm:mt-1 sm:text-base ${beside ? '3xl:mt-2 3xl:text-xl' : ''} ${c.sub}`}>{c.line}</span>
          <img src={c.art} alt="" width="636" height="540" decoding="async" className={`pointer-events-none absolute bottom-0.5 end-0.5 h-[90px] w-[106px] object-contain transition duration-300 group-hover:scale-105 sm:bottom-2 sm:end-3 sm:h-[128px] sm:w-[151px] xl:end-6 xl:h-[164px] xl:w-[194px] ${beside ? '3xl:bottom-[4%] 3xl:end-10 3xl:h-[92%] 3xl:w-auto' : ''}`} />
          <span className={`absolute bottom-[13px] start-3.5 grid h-8 w-8 place-items-center rounded-full sm:bottom-6 sm:start-7 sm:h-11 sm:w-11 ${beside ? '3xl:bottom-9 3xl:start-10 3xl:h-14 3xl:w-14' : ''} ${c.dot}`}><Arrow className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.5} aria-hidden="true" /></span>
        </Link>
      ))}
    </div>
  );
}
