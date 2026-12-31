import { cx } from './cx.js';

/**
 * Where am I in a rotating banner. On phones and tablets the dots sit UNDER the picture (they used to cover its text and buttons);
 * on wide screens, where the banner is tall and has a neighbour beside it, they stay small on its lower edge.
 * Put it right after the banner box, both inside one `relative` wrapper.
 */
export default function SliderDots({ count, index, onSelect, labels = [], label, className }) {
  if (count < 2) return null;
  return (
    <div role="group" aria-label={label} className={cx('mt-1.5 flex justify-center lg:absolute lg:inset-x-0 lg:bottom-2 lg:z-20 lg:mt-0', className)}>
      {Array.from({ length: count }, (_, k) => (
        <button key={k} type="button" onClick={() => onSelect(k)} aria-label={labels[k] || `${k + 1} / ${count}`} aria-current={k === index} className="grid h-6 place-items-center px-[3px]">
          <span className={cx('block h-1.5 rounded-full transition-all duration-300 lg:shadow-[0_0_3px_rgba(0,0,0,.35)]', k === index ? 'w-[18px] bg-[#F8620A] lg:bg-white' : 'w-1.5 bg-[#CBD3DF] lg:bg-white/60')} />
        </button>
      ))}
    </div>
  );
}
