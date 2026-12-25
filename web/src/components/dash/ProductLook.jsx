import { useEffect, useState } from 'react';
import { useI18n } from '../../lib/i18n.jsx';
import { sameHex } from '../../lib/colorPresets.js';
import SmartImage from '../ui/SmartImage.jsx';
import { cx } from '../ui/cx.js';

export const Dot = ({ hex, className }) => <span aria-hidden="true" className={cx('inline-block shrink-0 rounded-full ring-1 ring-inset ring-black/15', className || 'h-3.5 w-3.5')} style={{ backgroundColor: hex }} />;

/** A product in a list: its colours by name and its other photos, so nobody has to open it to know what it has. */
export function LookStrip({ colors = [], photos = [], photoCount = photos.length, max = 4, className }) {
  const { lang } = useI18n();
  const rest = photos.slice(1, 5);
  if (!colors.length && !rest.length) return null;
  const name = (c) => (lang === 'ar' ? c.name_ar : c.name_en || c.name_ar) || c.hex;
  return (
    <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-1.5', className)}>
      {rest.length > 0 && (
        <span className="flex items-center gap-1">
          {rest.map((m, i) => <SmartImage key={m.id ?? i} media={m} ratio="1 / 1" sizes="32px" className="h-8 w-8 rounded-md" />)}
          {photoCount > rest.length + 1 && <span className="grid h-8 min-w-8 place-items-center rounded-md bg-fg/[0.06] px-1 text-[11px] font-semibold tabular">+{photoCount - rest.length - 1}</span>}
        </span>
      )}
      {colors.length > 0 && (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {colors.slice(0, max).map((c) => <span key={c.hex} className="inline-flex items-center gap-1"><Dot hex={c.hex} />{name(c)}</span>)}
          {colors.length > max && <span className="font-semibold">+{colors.length - max}</span>}
        </span>
      )}
    </div>
  );
}

/** The product as the shopper meets it: tap a colour and its photo opens. A colour with no photo says so. */
export function ColorGallery({ media = [], colors = [], colorOf = (m) => m.colorHex, onZoom, className }) {
  const { lang } = useI18n();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const [at, setAt] = useState(0);
  const ids = media.map((m) => m.id).join();
  useEffect(() => { setAt(0); }, [ids]);
  const cur = media[Math.min(at, media.length - 1)];
  const curHex = cur ? colorOf(cur) : null;
  if (!media.length && !colors.length) return null;
  return (
    <div className={cx('grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]', className)}>
      {cur ? <button type="button" onClick={() => onZoom?.(cur)} className="mx-auto w-full max-w-[220px] overflow-hidden rounded-2xl border border-line" aria-label={L('كبّر الصورة', 'Zoom')}><SmartImage media={cur} ratio="4 / 5" sizes="220px" /></button> : <div className="grid aspect-[4/5] w-full max-w-[220px] place-items-center rounded-2xl border border-dashed border-line text-sm text-muted">{L('من غير صور', 'No photos')}</div>}
      <div className="min-w-0 space-y-4">
        <div>
          <p className="text-sm font-bold">{L('الألوان', 'Colours')}{colors.length > 0 && <span className="ms-1 font-normal text-muted">({colors.length})</span>}</p>
          {!colors.length ? <p className="mt-1 text-sm text-muted">{L('المنتج مالوش ألوان متسجّلة.', 'No colours recorded.')}</p> : (
            <div className="mt-2 flex flex-wrap gap-2">
              {colors.map((c) => {
                const i = media.findIndex((m) => sameHex(colorOf(m), c.hex));
                const on = i >= 0 && sameHex(curHex, c.hex);
                return (
                  <button key={c.hex} type="button" disabled={i < 0} onClick={() => setAt(i)} className={cx('inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1 text-[13px] font-medium transition', on ? 'border-fg bg-fg/[0.05]' : 'border-line', i < 0 && 'border-dashed')}>
                    <Dot hex={c.hex} className="h-4 w-4" />{L(c.name_ar, c.name_en || c.name_ar)}{i < 0 && <span className="text-xs text-amber-700">{L('من غير صورة', 'no photo')}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {media.length > 1 && (
          <div>
            <p className="text-sm font-bold">{L('الصور', 'Photos')}<span className="ms-1 font-normal text-muted">({media.length})</span></p>
            <div className="mt-2 flex flex-wrap gap-2">
              {media.map((m, i) => {
                const hex = colorOf(m);
                return <button key={m.id} type="button" onClick={() => setAt(i)} aria-label={`${L('صورة', 'Photo')} ${i + 1}`} className={cx('relative w-12 overflow-hidden rounded-lg border-2 transition', i === at ? 'border-fg' : 'border-transparent')}><SmartImage media={m} ratio="4 / 5" sizes="48px" />{hex && <span className="absolute bottom-0.5 end-0.5 grid h-4 w-4 place-items-center rounded-full bg-white"><Dot hex={hex} className="h-3 w-3" /></span>}</button>;
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
