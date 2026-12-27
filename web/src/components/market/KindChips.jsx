import { formatNumber } from '../../lib/format.js';
import { cx } from '../ui/cx.js';

/** The filter that says what a section is made of («النوع»: قميص، تيشيرت…): the section's own, never the general ones (خامة، قصّة…). Null when there is nothing to choose between. */
export function sectionKinds(attrs) {
  const f = (attrs || []).find((x) => x.key === 'kind') || (attrs || []).find((x) => x.name?.ar === 'النوع');
  return f && f.options.filter((o) => o.n > 0).length > 1 ? f : null;
}

/** One swipeable row: tap a kind to see only it, tap «الكل» to go back. value: 'shirt' or 'shirt,tshirt' (several can be ticked in the side column). */
export default function KindChips({ facet, value = '', onPick, lang = 'ar', className }) {
  const on = value.split(',').filter(Boolean);
  const chip = (active) => cx('inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition active:scale-95', active ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-elevated hover:border-fg/50');
  return (
    <div role="group" aria-label={facet.name[lang] || facet.name.ar} className={cx('scroll-x -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0', className)}>
      <button type="button" aria-pressed={!on.length} onClick={() => onPick('')} className={chip(!on.length)}>{lang === 'ar' ? 'الكل' : 'All'}</button>
      {[...facet.options].filter((o) => o.n > 0 || on.includes(o.v)).sort((a, b) => b.n - a.n).map((o) => (
        <button key={o.v} type="button" aria-pressed={on.includes(o.v)} onClick={() => onPick(on.length === 1 && on[0] === o.v ? '' : o.v)} className={chip(on.includes(o.v))}>
          {o[lang] || o.ar}<span className="text-xs opacity-70">{formatNumber(o.n, lang)}</span>
        </button>
      ))}
    </div>
  );
}
