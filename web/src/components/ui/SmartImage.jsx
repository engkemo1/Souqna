import { memo, useEffect, useRef, useState } from 'react';
import { srcSet } from '../../lib/image.js';
import { cx } from './cx.js';

/**
 * Responsive, layout-stable image:
 *  - reserves space via aspect-ratio (no layout shift)
 *  - dominant-colour placeholder (no second 'blurred preview' <img>: it doubled the image count and decode work)
 *  - WebP with JPEG fallback, srcset + sizes so the browser picks the right rendition
 *  - native lazy loading (eager + high priority for LCP images)
 *  - fade-in on load, graceful error fallback
 */
function SmartImage({ media, alt, sizes = '100vw', ratio, fit = 'cover', priority = false, className, imgClassName, position = 'center', onLoad, draggable = false, showPlaceholder = true }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const ref = useRef(null);
  const isUrl = typeof media === 'string';

  useEffect(() => { setLoaded(false); setFailed(false); }, [media?.id]);
  useEffect(() => { if (ref.current?.complete && ref.current.naturalWidth) setLoaded(true); }, [media?.id]);

  const aspect = ratio === 'natural' && media ? `${media.w} / ${media.h}` : ratio;
  return (
    <div className={cx('relative overflow-hidden', className)} style={{ aspectRatio: aspect, backgroundColor: media?.color || undefined }}>
      {media && !failed ? (
        <picture>
          {!isUrl && <source type="image/webp" srcSet={srcSet(media, 'webp')} sizes={sizes} />}
          <img
            ref={ref}
            src={isUrl ? media : `${media.base}/original.jpg`}
            {...(!isUrl ? { srcSet: srcSet(media, 'jpg') } : {})}
            sizes={sizes}
            width={!isUrl ? media.w : undefined}
            height={!isUrl ? media.h : undefined}
            alt={alt ?? media.alt ?? ''}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            fetchpriority={priority ? 'high' : undefined}
            draggable={draggable}
            onLoad={(e) => { setLoaded(true); onLoad?.(e); }}
            onError={() => setFailed(true)}
            style={{ objectPosition: position }}
            className={cx('absolute inset-0 h-full w-full transition-opacity duration-300 ease-out', fit === 'cover' ? 'object-cover' : 'object-contain', loaded ? 'opacity-100' : 'opacity-0', imgClassName)}
          />
        </picture>
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-[linear-gradient(160deg,#F4F7FB,#E6ECF5)] text-[#8C9DB8]">
          {/* a hanger, not a broken-picture sign: the product is there, only its photo is not */}
          <svg viewBox="0 0 64 48" className="w-[38%] max-w-[120px]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M26 11a6 6 0 1 1 8.6 5.4c-1.8.9-2.6 2-2.6 3.8v1.6M32 21.800 58.500 37.200c2.800 1.700 1.600 5.800-1.600 5.800H7.100c-3.200 0-4.400-4.100-1.600-5.800z" /></svg>
          <span className="sr-only">{alt}</span>
        </div>
      )}
    </div>
  );
}

export default memo(SmartImage);
