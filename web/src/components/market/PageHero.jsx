import Art from '../ui/Art.jsx';
import { cx } from '../ui/cx.js';

const TONES = {
  peach: { box: 'bg-[linear-gradient(105deg,#FFF6EF_0%,#FFE9DA_55%,#FFD9BF_100%)] text-[#03244D] ring-1 ring-[#F8620A]/10', sub: 'text-[#4B5B74]', glow: 'bg-white/70' },
  sky: { box: 'bg-[linear-gradient(105deg,#F4F8FE_0%,#E3EDFB_55%,#CFDFF6_100%)] text-[#03244D] ring-1 ring-[#03244D]/5', sub: 'text-[#4B5B74]', glow: 'bg-white/80' },
  // the blue of the service cards: their pictures were lit for it
  navy: { box: 'bg-[linear-gradient(180deg,#284B88_0%,#1A356B_50%,#0E2350_100%)] text-white', sub: 'text-white/85', glow: 'bg-[#F8620A]/0' },
};

/**
 * The header of a page: its title as real text (readable, translatable, seen by Google) beside one of Twist's 3D pictures.
 * One component for every page, so they look like one site. `children` = what sits under the text (buttons, a count, a few points).
 */
export default function PageHero({ title, sub, art, tone = 'peach', children, className }) {
  const c = TONES[tone];
  return (
    <section className={cx('relative isolate overflow-hidden rounded-3xl', c.box, className)}>
      <div aria-hidden="true" className={cx('pointer-events-none absolute -z-10 end-[-8%] top-1/2 aspect-square h-[150%] -translate-y-1/2 rounded-full blur-3xl', c.glow)} />
      <div className="flex min-h-[148px] items-center gap-2 sm:min-h-[212px]">
        <div className="min-w-0 flex-1 py-5 ps-5 sm:py-8 sm:ps-9">
          <h1 className={cx('font-display text-[22px] font-black leading-[1.35] sm:text-[34px]', tone === 'navy' && '!text-white')}>{title}</h1>
          {sub && <p className={cx('mt-1.5 max-w-lg text-[14px] leading-6 sm:mt-2 sm:text-[17px] sm:leading-8', c.sub)}>{sub}</p>}
          {children && <div className="mt-3.5 sm:mt-5">{children}</div>}
        </div>
        <Art name={art} eager className="me-2 h-[124px] w-[124px] shrink-0 self-center sm:me-8 sm:h-[196px] sm:w-[230px]" />
      </div>
    </section>
  );
}
