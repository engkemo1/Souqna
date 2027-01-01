import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ImageUp } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { visualHandoff } from '../../lib/visualHandoff.js';
import { cx } from '../ui/cx.js';

/**
 * «شفت لبس عجبك؟ البسه زيه» — the button does what it says: it opens the photo picker right here (a photo can also be dropped
 * on the banner), and /visual opens already searching with that photo. Real text over one picture, so it stays sharp and translates.
 */
export default function WearThis({ className = '' }) {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const ar = lang !== 'en';
  const go = (file) => {
    if (!file || !String(file.type || 'image/jpeg').startsWith('image/')) return;
    visualHandoff.search = file;
    nav('/visual');
  };
  return (
    <section
      className={cx('relative overflow-hidden rounded-3xl text-white transition', over && 'ring-4 ring-[#FF8A3D]', className)}
      style={{ background: 'linear-gradient(to left, #051F47 0%, #0A3578 45%, #0B3985 62%, #0B3985 100%)' }}
      aria-label={t('wear.title')}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); go(e.dataTransfer?.files?.[0]); }}
    >
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; go(f); }} />
      <div dir={ar ? 'rtl' : 'ltr'} className="grid items-center sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="px-6 py-8 sm:py-6 sm:ps-10 lg:ps-16">
          <h2 className="font-display text-[26px] font-bold leading-[1.3] sm:text-[30px] lg:text-[42px]">
            {ar ? <>شفت لبس عجبك؟<span className="block text-[#FF8A3D]">البسه زيه</span></> : <>Saw a look you love?<span className="block text-[#FF8A3D]">Wear it too</span></>}
          </h2>
          <p className="mt-2 max-w-sm text-[14.5px] leading-7 text-white/85 lg:text-[17px]">{ar ? 'ارفع صورته، ونوريك أقرب قطع ليه في المحلات اللي حواليك بأسعارها.' : 'Upload its photo and see the closest pieces in shops near you, with prices.'}</p>
          <button type="button" onClick={() => input.current?.click()} className="mt-5 inline-flex h-[52px] items-center gap-2.5 rounded-2xl bg-white px-6 text-[16px] font-bold text-[#03244D] transition hover:bg-[#FFF3EB] active:scale-[.98]">
            <ImageUp className="h-5 w-5 text-[#D94F00]" aria-hidden="true" />{ar ? 'اختار الصورة' : 'Choose a photo'}
          </button>
        </div>
        <img src="/brand/photo-scan.webp" alt="" width="760" height="646" loading="lazy" decoding="async" className="hidden h-auto w-full max-w-[400px] justify-self-center sm:block lg:max-w-[430px]" />
      </div>
    </section>
  );
}
