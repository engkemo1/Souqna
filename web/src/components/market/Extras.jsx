import { Plus } from 'lucide-react';
import { cx } from '../ui/cx.js';

/**
 * The optional answers of a short form, as small buttons: one opens its question, and shows the answer once there is one.
 * So the form stays one screen and nobody is asked for anything. `items` = [key, name, the answer, its question], `open` = the one that is open.
 */
export default function Extras({ title, items, open, onOpen }) {
  const on = items.find(([k]) => k === open);
  return (
    <div className="mt-4">
      <p className="mb-2 text-[13px] text-muted">{title}</p>
      <div className="flex flex-wrap gap-2">{items.map(([k, name, said]) => (
        <button key={k} type="button" aria-expanded={open === k} onClick={() => onOpen(open === k ? '' : k)} className={cx('inline-flex h-10 max-w-full items-center gap-1 rounded-full border px-3 text-[13.5px] font-semibold transition', said ? 'border-[#F8620A] bg-[#FFF3EB] text-[#B03A00]' : open === k ? 'border-[#03244D] text-[#03244D]' : 'border-line-strong text-[#43516a] hover:border-fg')}>{!said && <Plus className={cx('h-3.5 w-3.5 transition', open === k && 'rotate-45')} aria-hidden="true" />}<span className="truncate">{said ? `${name}: ${said}` : name}</span></button>
      ))}</div>
      {on && <div className="mt-3 rounded-2xl bg-surface p-3">{on[3]}</div>}
    </div>
  );
}
