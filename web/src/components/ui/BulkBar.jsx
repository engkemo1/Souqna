import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal, X } from 'lucide-react';
import Button from './Button.jsx';
import { cx } from './cx.js';

/**
 * شريط الإجراءات السريعة للتحديد الجماعي.
 * - ثابت فوق تحت الهيدر، صغير، وبيتفرد على عرض الموبايل من غير سحب أفقي.
 * - الإجراءات الأساسية (٢ بالكتير) ظاهرة، والباقي في قايمة «المزيد».
 * props: count, noun, onClear, lead (عنصر اختياري قبل الأزرار), primary [{key,label,icon,onClick,loading,disabled,variant}],
 *        more [{key,label,onClick,danger,keepOpen,disabled}], moreContent (عناصر حرة جوه القايمة), top (class لل top)
 */
export default function BulkBar({ count = 0, selected, noun = '', label, onClear, lead, primary = [], more = [], moreContent, top = 'top-[4.25rem]', className }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const has = selected !== undefined ? selected > 0 : !!count; // `count` is a display string (Arabic digits), so a number is passed separately when the bar can show with nothing picked
  const hasMore = more.length > 0 || !!moreContent;
  return (
    <div className={cx('sticky z-20 mb-3 rounded-2xl border border-line bg-elevated/95 px-2.5 py-2 shadow-md backdrop-blur', top, className)} role="toolbar" aria-label="إجراءات المحدد">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        {/* row 1 on a phone: clear + how many + the select-all helper. Row 2: the actions. On a wide screen it is all one row. */}
        <div className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-auto">
          <button type="button" onClick={onClear} aria-label="إلغاء التحديد" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-muted hover:text-fg">
            <X className="h-4 w-4" />
          </button>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{label || (has ? <>{count}<span className="hidden sm:inline"> {noun}</span> محدد</> : 'اختار')}</span>
          {lead}
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none sm:justify-end">
        {primary.map((a) => (
          <Button key={a.key || a.label} size="xs" variant={a.variant || 'secondary'} icon={a.icon} loading={a.loading} disabled={a.disabled || !has} onClick={a.onClick}>{a.label}</Button>
        ))}
        {hasMore && (
          <div className="shrink-0" ref={ref}>
            <Button size="xs" variant="secondary" icon={MoreHorizontal} disabled={!has} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>المزيد</Button>
            {open && (
              <div role="menu" className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-elevated py-1 shadow-xl sm:inset-x-auto sm:end-0 sm:w-72">
                {more.map((m) => (
                  <button
                    key={m.key || m.label}
                    type="button"
                    role="menuitem"
                    disabled={m.disabled}
                    onClick={() => { m.onClick?.(); if (!m.keepOpen) setOpen(false); }}
                    className={cx('block w-full px-3.5 py-2.5 text-start text-sm hover:bg-fg/[0.06] disabled:opacity-50', m.danger && 'text-sale')}
                  >{m.label}</button>
                ))}
                {moreContent && <div className="border-t border-line px-3 py-2 first:border-t-0">{moreContent(() => setOpen(false))}</div>}
              </div>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
