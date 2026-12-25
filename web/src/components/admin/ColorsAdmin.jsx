import { useState } from 'react';
import { Plus, X, Check } from 'lucide-react';
import { COLOR_PRESETS, sameHex } from '../../lib/colorPresets.js';
import { colorName } from '../../lib/colorName.js';
import { fmtNum } from '../../pages/admin/adminApi.js';
import Button from '../ui/Button.jsx';
import { Dot } from '../dash/ProductLook.jsx';
import { cx } from '../ui/cx.js';

const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v || '');

/** ألوان المنتج: ضيف بضغطة، غيّر الاسم أو الدرجة، أو شيل اللون. كل حاجة بتتحفظ مع زرار «حفظ». */
export default function ColorsAdmin({ colors, photosOf, onAdd, onChange, onRemove }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [hex, setHex] = useState('#8B6B4A');
  const add = (c) => { if (!colors.some((x) => sameHex(x.hex, c.hex))) onAdd(c); };
  return (
    <div className="space-y-3">
      {!colors.length ? <p className="text-sm text-muted">المنتج مالوش ألوان متسجّلة. ضيف لون لو القطعة بتيجي بأكتر من لون، أو عشان يظهر في فلتر الألوان.</p> : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {colors.map((c, i) => {
            const n = photosOf(c.hex);
            return (
              <li key={i} className="flex items-center gap-2.5 rounded-xl border border-line p-2">
                <label className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-full ring-1 ring-inset ring-black/15" style={{ backgroundColor: c.hex }} title="غيّر الدرجة">
                  <input type="color" value={isHex(c.hex) ? c.hex : '#888888'} onChange={(e) => onChange(i, { hex: e.target.value.toUpperCase() })} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={`درجة ${c.name_ar}`} />
                </label>
                <span className="min-w-0 flex-1">
                  <input value={c.name_ar} maxLength={40} onChange={(e) => onChange(i, { name_ar: e.target.value, name_en: '' })} aria-label="اسم اللون" className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-sm font-semibold hover:border-line focus:border-ring focus:outline-none" />
                  <span className={cx('block px-1 text-xs', n ? 'text-muted' : 'text-amber-700')}>{n ? `${fmtNum(n)} صورة` : 'من غير صورة'}</span>
                </span>
                <button type="button" onClick={() => onRemove(i)} aria-label={`شيل ${c.name_ar}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sale hover:bg-sale/10"><X className="h-4 w-4" /></button>
              </li>
            );
          })}
        </ul>
      )}
      {colors.length < 12 && (!adding ? <Button size="sm" variant="outline" icon={Plus} onClick={() => setAdding(true)}>ضيف لون</Button> : (
        <div className="space-y-3 rounded-xl border border-dashed border-line-strong p-3">
          <div className="flex items-center justify-between"><p className="text-xs font-bold">اضغط على اللون عشان يتضاف</p><button type="button" onClick={() => setAdding(false)} className="text-xs font-semibold text-brand">خلاص</button></div>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
            {COLOR_PRESETS.map(([h, ar, en]) => {
              const on = colors.some((x) => sameHex(x.hex, h));
              return <button key={h} type="button" disabled={on} onClick={() => add({ hex: h, name_ar: ar, name_en: en })} className="flex flex-col items-center gap-1 rounded-lg p-1 text-[11px] hover:bg-fg/[0.05]"><span className="grid h-8 w-8 place-items-center rounded-full ring-1 ring-inset ring-black/15" style={{ backgroundColor: h }}>{on && <Check className="h-4 w-4 text-white mix-blend-difference" />}</span>{ar}</button>;
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <label className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-xl ring-1 ring-line" style={{ backgroundColor: hex }}><input type="color" value={hex} onChange={(e) => { const h = e.target.value.toUpperCase(); setHex(h); if (!name) setName(colorName(h)); }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="درجة لون تاني" /></label>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="لون تاني: اختار الدرجة واكتب اسمه" className="min-w-[10rem] flex-1 rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm" />
            <Button size="sm" disabled={!name.trim() || colors.some((x) => sameHex(x.hex, hex))} onClick={() => { add({ hex, name_ar: name.trim(), name_en: '' }); setName(''); }}>ضيف</Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** لون الصورة: قايمة صغيرة تحت كل صورة. */
export function PhotoColorSelect({ value, colors, onChange }) {
  if (!colors.length) return null;
  const cur = colors.find((c) => sameHex(c.hex, value));
  return (
    <label className={cx('mt-2 flex h-9 items-center gap-2 rounded-lg border px-2 text-xs', cur ? 'border-line' : 'border-amber-300 bg-amber-50/60')}>
      {cur ? <Dot hex={cur.hex} /> : <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-dashed border-amber-500" />}
      <select value={cur?.hex || ''} onChange={(e) => onChange(e.target.value || null)} aria-label="لون الصورة" className="min-w-0 flex-1 bg-transparent font-semibold outline-none">
        <option value="">صورة عامة (كل الألوان)</option>
        {colors.map((c) => <option key={c.hex} value={c.hex}>{c.name_ar}</option>)}
      </select>
    </label>
  );
}
