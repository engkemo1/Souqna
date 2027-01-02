import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';
import { useScrollingDown } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';

/** «ارجع فوق» — appears after a long scroll on the long browsing pages (home, search, sections). */
export default function BackToTop() {
  const { pathname } = useLocation();
  const { lang } = useI18n();
  const [show, setShow] = useState(false);
  const down = useScrollingDown(160); // phones: only when the shopper turns back up, so it never sits on the products
  const on = pathname === '/' || /^\/(search|categories|c\/|stores|shop)/.test(pathname);
  useEffect(() => {
    if (!on) { setShow(false); return undefined; }
    const f = () => setShow(window.scrollY > 900);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, [on, pathname]);
  if (!on || !show) return null;
  const ar = lang === 'ar';
  return (
    <button type="button" aria-label={ar ? 'ارجع لفوق' : 'Back to top'}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className={`${down ? 'max-md:hidden' : ''} fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 grid h-11 w-11 place-items-center rounded-full bg-btn text-on-btn shadow-lg ring-1 ring-black/10 transition hover:scale-105 active:scale-95 md:bottom-6`}>
      <ArrowUp className="h-5 w-5" />
    </button>
  );
}
