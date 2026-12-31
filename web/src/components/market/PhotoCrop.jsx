import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';

const MIN = 0.12; // the box never gets smaller than this share of the photo
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const START_BOX = [0.1, 0.1, 0.9, 0.9];

/** The new [left, top, right, bottom] (fractions of the photo) after dragging `part` by dx, dy. */
export function moveBox([l, t, r, b], part, dx, dy) {
  if (part === 'move') { const x = clamp(dx, -l, 1 - r), y = clamp(dy, -t, 1 - b); return [l + x, t + y, r + x, b + y]; }
  return [
    part.includes('l') ? clamp(l + dx, 0, r - MIN) : l,
    part.includes('t') ? clamp(t + dy, 0, b - MIN) : t,
    part.includes('r') ? clamp(r + dx, l + MIN, 1) : r,
    part.includes('b') ? clamp(b + dy, t + MIN, 1) : b,
  ];
}

const CORNERS = [['tl', '-left-3.5 -top-3.5 cursor-nwse-resize'], ['tr', '-right-3.5 -top-3.5 cursor-nesw-resize'], ['bl', '-bottom-3.5 -left-3.5 cursor-nesw-resize'], ['br', '-bottom-3.5 -right-3.5 cursor-nwse-resize']];

/** «حدّد القطعة»: the shopper draws a frame around the one piece he wants (the shoes in an outfit, one shirt on a crowded rack). */
export default function PhotoCrop({ open, onClose, src, box: initial, onSearch }) {
  const { lang } = useI18n(); const ar = lang === 'ar';
  const [box, setBox] = useState(initial || START_BOX);
  const frame = useRef(null); const drag = useRef(null);
  useEffect(() => { if (open) setBox(initial || START_BOX); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const down = (part) => (e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { part, x: e.clientX, y: e.clientY, box }; };
  const move = (e) => {
    const d = drag.current; const r = frame.current?.getBoundingClientRect(); if (!d || !r) return;
    setBox(moveBox(d.box, d.part, (e.clientX - d.x) / r.width, (e.clientY - d.y) / r.height));
  };
  const up = () => { drag.current = null; };
  const onKey = (e) => {
    const step = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key]; if (!step) return;
    e.preventDefault(); setBox((b) => moveBox(b, e.shiftKey ? 'br' : 'move', step[0], step[1]));
  };
  const pc = (v) => `${v * 100}%`;
  return (
    <Sheet open={open} onClose={onClose} title={ar ? 'حدّد القطعة اللي عايزها' : 'Mark the piece you want'} description={ar ? 'حرّك الإطار، واسحب من الأركان لحد ما يبقى حوالين القطعة بس.' : 'Move the frame and drag its corners until only the piece is inside.'}
      footer={<Button className="w-full" icon={Search} onClick={() => onSearch(box)}>{ar ? 'دوّر على اللي جوه الإطار' : 'Search this part'}</Button>}>
      <div className="flex justify-center py-3">
        <div ref={frame} dir="ltr" className="relative inline-block touch-none select-none overflow-visible" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <img src={src} alt={ar ? 'صورتك' : 'Your photo'} draggable="false" className="block max-h-[52vh] max-w-full rounded-xl" />
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"><div className="absolute" style={{ left: pc(box[0]), top: pc(box[1]), width: pc(box[2] - box[0]), height: pc(box[3] - box[1]), boxShadow: '0 0 0 2000px rgba(3,18,40,.55)' }} /></div>
          <div role="group" tabIndex={0} onKeyDown={onKey} onPointerDown={down('move')} aria-label={ar ? 'إطار القطعة: حرّكه بالأسهم، وغيّر حجمه بـ Shift والأسهم' : 'Frame: arrows move it, Shift + arrows resize it'}
            className="absolute cursor-move rounded-lg border-2 border-white outline-none ring-1 ring-black/20 focus-visible:ring-4 focus-visible:ring-[#F8620A]" style={{ left: pc(box[0]), top: pc(box[1]), width: pc(box[2] - box[0]), height: pc(box[3] - box[1]) }}>
            {CORNERS.map(([k, cls]) => <span key={k} data-corner={k} onPointerDown={down(k)} className={`absolute grid h-11 w-11 place-items-center ${cls}`}><span className="h-5 w-5 rounded-full border-2 border-white bg-[#F8620A] shadow" /></span>)}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
