import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { onColor } from '@souqna/shared/theme';
import { cx } from '../ui/cx.js';
import { displaySize } from '../../lib/childSize.js';
import { pickSrc } from '../../lib/image.js';

const sameHex = (a, b) => !!a && !!b && String(a).toUpperCase() === String(b).toUpperCase();

/** Resolve the selected variant & availability for a product detail payload. */
export function resolveVariant(product, color, size) {
  const vs = product?.variants || [];
  if (!vs.length) return { variant: null, available: product?.trackStock ? product.stockCount : 99, needsSize: false };
  const hasSizes = vs.some((v) => v.size);
  const variant = vs.find((v) => (v.color || null) === (color || null) && (!hasSizes || v.size === size)) || null;
  return { variant, available: variant ? (product?.trackStock === false ? 99 : variant.stock) : 0, needsSize: hasSizes && !size };
}

export function sizeStock(product, color, size) {
  if (!product.variants.length) return 99; // products without variants (bags, old imports): every listed size is available
  const v = product.variants.find((x) => (x.color || null) === (color || null) && x.size === size);
  return v ? (product.trackStock === false ? 99 : v.stock) : 0; // stock tracking off = always available
}

/** Another colour keeps the chosen size when that colour has it. */
export const sizeForColor = (product, color, size) => (product.sizes.length === 1 ? product.sizes[0] : size && sizeStock(product, color, size) > 0 ? size : null);

export default function VariantPicker({ product, color, size, onColor: setColor, onSize, sizeError, shakeKey = 0, advisor = null, sizeNote = null, suggested = null }) {
  const { t, tr, lang } = useI18n();
  const colors = product.colors || [];
  const sizes = product.sizes || [];
  const current = colors.find((c) => c.hex === color);
  // each colour shows the product's own photo in that colour (Temu-style tile) when we know one; plain swatch otherwise
  const photoOf = (hex) => (product.media || []).find((m) => sameHex(m.colorHex, hex)) || null;
  // photo tiles only when most colours really have their own photo; a product with one photo and many colours keeps plain round swatches
  const withPhoto = colors.filter((c) => photoOf(c.hex)).length;
  const photoMode = colors.length > 1 && withPhoto >= 2 && withPhoto >= colors.length / 2;
  const nOwn = (product.media || []).filter((m) => sameHex(m.colorHex, color)).length;
  return (
    <div className="space-y-6">
      {colors.length > 0 && (
        <fieldset>
          <legend className={cx('text-sm', colors.length > 1 ? 'mb-3' : 'mb-0')}>
            <span className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span className="font-semibold">{t('product.color')}:</span>
                {current && <span className="h-3.5 w-3.5 rounded-full ring-1 ring-black/15" style={{ backgroundColor: current.hex }} />}
                <span className="font-bold">{current ? tr({ ar: current.name_ar, en: current.name_en }) : ''}</span>
              </span>
              {photoMode && current && nOwn > 0 && <span className="text-xs text-muted">{lang === 'ar' ? `${nOwn} ${nOwn === 1 ? 'صورة' : nOwn === 2 ? 'صورتان' : nOwn <= 10 ? 'صور' : 'صورة'} بهذا اللون · ${colors.length} ألوان` : `${nOwn} photo${nOwn === 1 ? '' : 's'} in this colour · ${colors.length} colours`}</span>}
            </span>
          </legend>
          {/* every colour has its name written under it (the app's product page does the same) */}
          {colors.length > 1 && <div className="flex flex-wrap gap-x-2 gap-y-3.5">
            {(photoMode ? [...colors].sort((a, b) => Number(!!photoOf(b.hex)) - Number(!!photoOf(a.hex))) : colors).map((c) => { // colours that have their own photo come first
              const active = c.hex === color;
              const any = !product.variants.length || product.variants.some((v) => v.color === c.hex && (product.trackStock === false || v.stock > 0)); // no variants at all = nothing to run out of
              const photo = photoMode ? photoOf(c.hex) : null;
              const label = tr({ ar: c.name_ar, en: c.name_en });
              const warm = () => { if (photo) { const im = new Image(); im.src = pickSrc(photo, 900); } };
              const caption = <span className={cx('line-clamp-2 w-full text-center text-[12.5px] leading-4', active ? 'font-bold text-fg' : 'text-muted', !any && 'line-through opacity-60')}>{label}</span>;
              if (photoMode) {
                return (
                  <div key={c.hex} className="flex w-[66px] flex-col items-center gap-2">
                  <button type="button" onClick={() => setColor(c.hex)} onMouseEnter={warm} onFocus={warm} onTouchStart={warm} aria-pressed={active}
                    aria-label={label} title={label}
                    className={cx('group relative h-[78px] w-[62px] shrink-0 overflow-hidden rounded-2xl bg-white transition duration-300 active:scale-95',
                      active ? '-translate-y-0.5 scale-105 shadow-[0_12px_24px_-8px_rgba(0,0,0,.45)] ring-2 ring-fg ring-offset-2 ring-offset-canvas' : 'ring-1 ring-black/10 hover:-translate-y-0.5 hover:shadow-lg',
                      !any && 'opacity-40')}>
                    {photo
                      ? <img src={pickSrc(photo, 160)} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover transition duration-500 group-hover:scale-110" style={{ objectPosition: '50% 30%' }} />
                      : <span className="block h-full w-full" style={{ backgroundColor: c.hex }} />}
                    <span className="absolute inset-x-0 bottom-0 h-1.5" style={{ backgroundColor: c.hex }} />
                    {active && <span className="absolute start-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-fg text-canvas shadow"><Check className="h-3 w-3" strokeWidth={4} /></span>}
                  </button>
                  {caption}
                  </div>
                );
              }
              return (
                <button key={c.hex} type="button" onClick={() => setColor(c.hex)} aria-pressed={active}
                  aria-label={label} title={label}
                  className="flex w-[66px] flex-col items-center gap-1">
                  <span className={cx('relative grid h-11 w-11 place-items-center rounded-full transition', !any && 'opacity-40')}>
                  {active && <motion.span layoutId={`color-ring-${product.id}`} className="absolute inset-0 rounded-full ring-2 ring-fg" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
                  <span className="grid h-8 w-8 place-items-center rounded-full ring-1 ring-inset ring-black/10" style={{ backgroundColor: c.hex }}>
                    {active && <Check className="h-4 w-4" style={{ color: onColor(c.hex) }} strokeWidth={3} />}
                  </span>
                  </span>
                  {caption}
                </button>
              );
            })}
          </div>}
        </fieldset>
      )}
      {sizes.length > 0 && !(sizes.length === 1 && sizes[0] === 'One size') && (
        <fieldset data-size-field>
          <div className="mb-3 flex items-center justify-between">
            <legend className={cx('text-sm font-semibold', sizeError && 'text-sale')}>{t('product.size')}{sizeError ? ' *' : ''}</legend>
            {advisor}
          </div>
          <motion.div key={`sizes-${shakeKey}`} animate={sizeError ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.4 }} className={cx('flex flex-wrap gap-2', sizeError && 'rounded-2xl p-1.5 ring-2 ring-sale/60')}>
            {sizes.map((s) => {
              const stock = sizeStock(product, color, s);
              const active = s === size;
              return (
                <button key={s} type="button" disabled={stock <= 0} onClick={() => onSize(s)} aria-pressed={active}
                  title={stock <= 0 ? t('product.soldOutSize') : undefined}
                  className={cx('relative h-11 min-w-[3.25rem] rounded-xl border px-3.5 text-sm font-semibold tabular transition-all duration-200 active:scale-95',
                    active ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:border-fg',
                    stock <= 0 && 'cursor-not-allowed text-muted/60 line-through decoration-1 hover:border-line-strong')}>
                  {displaySize(product, s, lang)}
                  {suggested === s && !active && stock > 0 && <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-success px-1.5 text-[10px] font-bold leading-4 text-on-success">{t('size.mine')}</span>}
                  {stock > 0 && stock <= 3 && !active && <span className="absolute -top-1.5 end-1 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-elevated" />}
                </button>
              );
            })}
          </motion.div>
          {sizeNote && <p className="mt-2.5 text-[13px] leading-5 text-muted" aria-live="polite">{sizeNote}</p>}
          {sizeError && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-2.5 text-sm font-medium text-sale" role="alert">{t('product.pleaseSelectSize')}</motion.p>}
        </fieldset>
      )}
    </div>
  );
}
