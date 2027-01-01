import { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, Type, RotateCcw, Move, AlertTriangle, Palette, Shirt } from 'lucide-react';
import { BOX, GARMENTS, GARMENT_KEYS, sidesOf, SIDE_AR, FABRICS, fabricName, INKS, inkFor, clashes, centerOf, drawGarment, hitBoxes, hasArt } from '../../lib/garments.js';
import { readLogo } from '../../lib/imageTools.js';
import { useToast } from '../ui/Toast.jsx';
import { cx } from '../ui/cx.js';

export const emptyDesign = { garment: 'tshirt', color: '#FFFFFF', front: null, back: null };
export const logoOf = (l) => (l ? (l.cut && l.clear ? l.cut : l.plain) : null);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function Thumb({ garment, color, on, onClick }) {
  const ref = useRef(null);
  useEffect(() => { const c = ref.current; c.width = 120; c.height = 132; drawGarment(c.getContext('2d'), { garment, color, scale: 0.3 }); }, [garment, color]);
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={cx('flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-1 py-2 text-xs font-semibold leading-tight transition', on ? 'border-[#F8620A] bg-[#FFF3EB] text-[#B03A00] ring-1 ring-[#F8620A]' : 'border-line bg-elevated hover:border-line-strong')}>
      <canvas ref={ref} className="h-[52px] w-[48px]" aria-hidden="true" />{GARMENTS[garment].label}
    </button>
  );
}
function Slider({ label, value, min, max, onChange }) {
  return <label className="flex items-center gap-3 text-[13px] font-medium text-muted"><span className="w-12 shrink-0">{label}</span><input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-8 w-full accent-[#F8620A]" /></label>;
}
const Dot = ({ hex, label, on, onClick, small }) => <button type="button" onClick={onClick} title={label} aria-label={label} aria-pressed={on} className={cx('shrink-0 rounded-full border transition', small ? 'h-10 w-10' : 'h-11 w-11', on ? 'border-white ring-2 ring-[#F8620A]' : 'border-black/15 hover:scale-105')} style={{ backgroundColor: hex }} />;

const TOOLS = [['garment', 'القطعة', Shirt], ['color', 'اللون', Palette], ['logo', 'صورة', ImagePlus], ['text', 'كلام', Type]];

/** A small still picture of what was drawn (summary before sending). */
export function DrawnPicture({ design, logos, className }) {
  const ref = useRef(null); const side = !hasArt(design.front, logoOf(logos.front)) && hasArt(design.back, logoOf(logos.back)) ? 'back' : 'front';
  useEffect(() => { const c = ref.current; c.width = BOX.w; c.height = BOX.h; drawGarment(c.getContext('2d'), { garment: design.garment, color: design.color, side, art: design[side], logoImg: logoOf(logos[side]) }); }, [design, logos, side]);
  return <canvas ref={ref} role="img" aria-label="تصميمك" className={className} />;
}

/** The customer draws his own piece: garment, fabric colour, a logo and a line of text on the front and the back, moved with a finger. */
export default function GarmentDesigner({ design, onDesign, logos, onLogos }) {
  const toast = useToast();
  const canvas = useRef(null); const file = useRef(null); const drag = useRef(null);
  const [side, setSide] = useState('front'); const [selected, setSelected] = useState(null); const [reading, setReading] = useState(false); const [fonts, setFonts] = useState(0); const [tool, setTool] = useState('garment');
  const g = GARMENTS[design.garment]; const sides = sidesOf(design.garment); const now = sides.includes(side) ? side : 'front';
  const art = design[now]; const logo = logos[now]; const logoImg = logoOf(logo);
  const setArt = useCallback((patch) => onDesign((d) => ({ ...d, [now]: { ...(d[now] || {}), ...patch } })), [onDesign, now]);

  useEffect(() => { let live = true; document.fonts?.load('700 30px "IBM Plex Sans Arabic"', 'ابت').then(() => live && setFonts(1)).catch(() => {}); return () => { live = false; }; }, []);
  useEffect(() => {
    const c = canvas.current; const dpr = Math.min(3, window.devicePixelRatio || 1); const scale = (c.clientWidth || 340) / BOX.w * dpr;
    c.width = Math.round(BOX.w * scale); c.height = Math.round(BOX.h * scale);
    drawGarment(c.getContext('2d'), { garment: design.garment, color: design.color, side: now, art, logoImg, scale, edit: true, selected });
  }, [design, now, art, logoImg, selected, fonts]);

  const point = (e) => { const r = canvas.current.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * BOX.w, y: (e.clientY - r.top) / r.height * BOX.h }; };
  const down = (e) => {
    const p = point(e); const boxes = hitBoxes(canvas.current.getContext('2d'), art, logoImg).reverse(); const pad = 14;
    const hit = boxes.find((b) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad);
    setSelected(hit?.key || null); if (hit) setTool(hit.key);
    if (!hit) return;
    canvas.current.setPointerCapture(e.pointerId); drag.current = { key: hit.key, dx: art[hit.key].x - p.x, dy: art[hit.key].y - p.y };
  };
  const move = (e) => {
    if (!drag.current) return;
    const p = point(e); const [x, y, w, h] = g.print[now]; const { key, dx, dy } = drag.current; const c = centerOf(design.garment, now);
    let nx = clamp(p.x + dx, x, x + w); const ny = clamp(p.y + dy, y, y + h);
    if (Math.abs(nx - c.x) < 5) nx = c.x; // snaps to the middle
    setArt({ [key]: { ...art[key], x: Math.round(nx), y: Math.round(ny) } });
  };
  const up = () => { drag.current = null; };
  // a finger on the logo moves the logo; anywhere else it still scrolls the page
  useEffect(() => { const c = canvas.current; const stop = (e) => { if (drag.current) e.preventDefault(); }; c.addEventListener('touchmove', stop, { passive: false }); return () => c.removeEventListener('touchmove', stop); }, []);
  const keys = (e) => {
    const step = { ArrowUp: [0, -4], ArrowDown: [0, 4], ArrowLeft: [-4, 0], ArrowRight: [4, 0] }[e.key];
    if (!step || !selected || !art?.[selected]) return; e.preventDefault(); const [x, y, w, h] = g.print[now]; const a = art[selected];
    setArt({ [selected]: { ...a, x: clamp(a.x + step[0], x, x + w), y: clamp(a.y + step[1], y, y + h) } });
  };

  const pickLogo = async (f) => {
    if (!f) return; setReading(true);
    try {
      const l = await readLogo(f); const next = { ...l, clear: l.cleared }; const img = logoOf(next); const c = centerOf(design.garment, now);
      onLogos((all) => ({ ...all, [now]: next }));
      const old = art?.logo; const w = old?.w || Math.round(Math.min(c.w * 0.6, (c.h * 0.6) * (img.width / img.height)));
      setArt({ logo: old || { x: c.x, y: Math.round(c.y - (art?.text?.value ? c.h * 0.12 : c.h * 0.08)), w } }); setSelected('logo');
    } catch { toast({ tone: 'error', title: 'الصورة دي مش بتفتح. جرّب صورة تانية (PNG أو JPG).' }); }
    setReading(false);
  };
  const setText = (value) => {
    const t = art?.text; const c = centerOf(design.garment, now);
    setArt({ text: value ? (t ? { ...t, value } : { value, x: c.x, y: Math.round(c.y + (logoImg ? c.h * 0.3 : 0)), size: Math.round(c.w * 0.17), color: inkFor(design.color) }) : null }); setSelected('text');
  };
  const setGarment = (k) => {
    // the new piece has its own print area: whatever was placed is put back inside it
    const inside = (s) => { const a = design[s]; if (!a || !GARMENTS[k].print[s]) return null; const [x, y, w, h] = GARMENTS[k].print[s]; const c = centerOf(k, s); const fix = (o) => o && { ...o, x: o.x < x || o.x > x + w ? c.x : o.x, y: clamp(o.y, y + 10, y + h - 10) }; return { ...a, logo: a.logo ? { ...fix(a.logo), w: Math.min(a.logo.w, w) } : null, text: fix(a.text) || null }; };
    onDesign((d) => ({ ...d, garment: k, front: inside('front'), back: inside('back') })); if (!GARMENTS[k].print.back) onLogos((l) => ({ ...l, back: null }));
    setSelected(null);
  };
  const setColor = (hex) => onDesign((d) => { const fix = (a) => (a?.text && clashes(a.text.color, hex) ? { ...a, text: { ...a.text, color: inkFor(hex) } } : a); return { ...d, color: hex, front: fix(d.front), back: fix(d.back) }; });
  const maxW = g.print[now][2];

  const used = { garment: true, color: true, logo: !!(logoImg && art?.logo), text: !!art?.text?.value };
  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-6">
      <div className="min-w-0">
        <div className="relative rounded-3xl bg-surface p-2">
          {sides.length > 1 && (
            <div className="absolute start-3 top-3 z-10 flex rounded-full bg-elevated p-1 shadow-soft">{sides.map((s) => <button key={s} type="button" onClick={() => { setSide(s); setSelected(null); }} aria-pressed={now === s} className={cx('flex h-9 items-center gap-1 rounded-full px-3.5 text-[13px] font-semibold', now === s ? 'bg-[#03244D] text-white' : 'text-muted')}>{SIDE_AR[s]}{hasArt(design[s], logos[s]) && <span className="h-1.5 w-1.5 rounded-full bg-[#F8620A]" />}</button>)}</div>
          )}
          <canvas ref={canvas} tabIndex={0} role="img" aria-label={`${g.label} ${fabricName(design.color)}، ${SIDE_AR[now]}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} className="mx-auto block aspect-[400/440] w-full max-w-[220px] md:max-w-[380px] cursor-grab rounded-2xl outline-none focus-visible:shadow-ring active:cursor-grabbing" />
        </div>
        {hasArt(art, logo) && <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[13px] text-muted"><Move className="h-3.5 w-3.5" />حرّك اللوجو أو الكلام بصباعك</p>}
      </div>

      <div className="min-w-0">
        <div role="tablist" aria-label="أدوات التصميم" className="grid grid-cols-4 gap-1.5 rounded-2xl bg-surface p-1.5">{TOOLS.map(([k, label, Icon]) => <button key={k} type="button" role="tab" id={`gd-tab-${k}`} aria-controls="gd-panel" aria-selected={tool === k} onClick={() => { setTool(k); setSelected(used[k] && (k === 'logo' || k === 'text') ? k : null); }} className={cx('relative flex h-14 flex-col items-center justify-center gap-1 rounded-xl text-[13px] font-semibold transition', tool === k ? 'bg-elevated text-[#B03A00] shadow-soft' : 'text-muted hover:text-fg')}><Icon className="h-5 w-5" />{label}{(k === 'logo' || k === 'text') && used[k] && <span className="absolute end-2.5 top-2 h-2 w-2 rounded-full bg-[#F8620A]" />}</button>)}</div>
        <div role="tabpanel" id="gd-panel" aria-labelledby={`gd-tab-${tool}`} className="min-h-[190px] pt-4">
          <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { pickLogo(e.target.files?.[0]); e.target.value = ''; }} />
          {tool === 'garment' && <div className="grid grid-cols-4 gap-2">{GARMENT_KEYS.map((k) => <Thumb key={k} garment={k} color={design.color} on={design.garment === k} onClick={() => setGarment(k)} />)}</div>}
          {tool === 'color' && <><p className="mb-3 text-sm font-semibold">لون القماش: {fabricName(design.color)}</p><div className="flex flex-wrap gap-2.5">{FABRICS.map(([hex, label]) => <Dot key={hex} hex={hex} label={label} on={design.color === hex} onClick={() => setColor(hex)} />)}</div></>}
          {tool === 'logo' && <>{sides.length > 1 && <p className="mb-3 text-sm font-semibold">الصورة هتتحط {now === 'front' ? 'قدّام' : 'على الضهر'}</p>}
          {logoImg && art?.logo ? (
            <div className="space-y-1.5">
              <Slider label="الحجم" value={Math.round(art.logo.w)} min={20} max={maxW} onChange={(w) => { setArt({ logo: { ...art.logo, w } }); setSelected('logo'); }} />
              <div className="flex flex-wrap gap-2">
                {g.spot && now === 'front' && <button type="button" onClick={() => setArt({ logo: { ...g.spot } })} className="h-11 rounded-xl border border-line-strong px-3 text-[13px] font-semibold">صغير على الصدر</button>}
                {logo.cut && <button type="button" onClick={() => onLogos((l) => ({ ...l, [now]: { ...logo, clear: !logo.clear } }))} className="h-11 rounded-xl border border-line-strong px-3 text-[13px] font-semibold">{logo.clear ? 'رجّع الخلفية' : 'شيل الخلفية'}</button>}
                <button type="button" onClick={() => file.current.click()} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line-strong px-3 text-[13px] font-semibold"><RotateCcw className="h-3.5 w-3.5" />غيّره</button>
                <button type="button" onClick={() => { setArt({ logo: null }); onLogos((l) => ({ ...l, [now]: null })); }} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-sale"><Trash2 className="h-3.5 w-3.5" />شيله</button>
              </div>
            </div>
          ) : <button type="button" disabled={reading} onClick={() => file.current.click()} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-sm font-semibold hover:bg-surface disabled:opacity-60"><ImagePlus className="h-5 w-5" />{reading ? 'بنفتح الصورة…' : 'اختار صورة أو لوجو من موبايلك'}</button>}</>}
          {tool === 'text' && <>{sides.length > 1 && <p className="mb-3 text-sm font-semibold">الكلام هيتكتب {now === 'front' ? 'قدّام' : 'على الضهر'}</p>}
          <input id="gd-text" aria-label="الكلام اللي على القطعة" value={art?.text?.value || ''} onChange={(e) => setText(e.target.value)} maxLength={40} placeholder="مثلاً: دفعة 2027" className="h-12 w-full rounded-xl border border-line-strong bg-elevated px-3.5 text-base outline-none focus:border-ring focus:shadow-ring" />
          {art?.text?.value && (
            <div className="mt-2 space-y-2">
              <Slider label="الحجم" value={art.text.size} min={10} max={Math.round(maxW * 0.45)} onChange={(size) => { setArt({ text: { ...art.text, size } }); setSelected('text'); }} />
              <div className="flex flex-wrap gap-2">{INKS.map((hex) => <Dot key={hex} small hex={hex} label={`لون الكلام ${fabricName(hex)}`} on={art.text.color === hex} onClick={() => setArt({ text: { ...art.text, color: hex } })} />)}</div>
              {clashes(art.text.color, design.color) && <p className="flex items-center gap-1.5 text-[13px] font-medium text-[#B03A00]"><AlertTriangle className="h-3.5 w-3.5" />اللون قريب من لون القماش ومش هيبان كويس.</p>}
            </div>
          )}</>}
        </div>
      </div>
    </div>
  );
}
