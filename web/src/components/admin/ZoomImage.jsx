import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import SmartImage from '../ui/SmartImage.jsx';

/** A product thumbnail that opens full-size in front of the page (click anywhere or press Esc to close). */
export default function ZoomImage({ media, alt = '', ratio = '4 / 5', sizes = '64px', className }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="فتح الصورة بحجم كبير" className="shrink-0 cursor-zoom-in rounded-lg outline-none focus-visible:shadow-ring">
        <SmartImage media={media} alt={alt} ratio={ratio} sizes={sizes} className={className} />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={alt || 'صورة المنتج'} onClick={() => setOpen(false)} className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-4">
          <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="absolute end-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"><X className="h-5 w-5" /></button>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[min(92vw,560px)]">
            <SmartImage media={media} alt={alt} ratio={media && media.w && media.h ? 'natural' : '4 / 5'} fit="contain" sizes="(min-width: 640px) 560px, 92vw" priority className="w-full rounded-2xl bg-white" />
            {alt && <p className="mt-3 text-center text-sm font-medium text-white">{alt}</p>}
          </div>
        </div>
      )}
    </>
  );
}
