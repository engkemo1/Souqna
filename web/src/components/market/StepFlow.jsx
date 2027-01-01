import { useCallback, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, X } from 'lucide-react';
import { cx } from '../ui/cx.js';

/** Steps kept in the address (?s=2), so the phone's own back button goes one step back and never throws the work away. Step 0 is the start page. */
export function useSteps(first, reachable) {
  const [sp, setSp] = useSearchParams(); const navigate = useNavigate();
  const entry = useRef(window.history.state?.idx ?? 0);
  const raw = sp.get('s'); const asked = raw === null ? first : Number(raw) || 0; const step = Math.max(0, Math.min(asked, reachable));
  const go = useCallback((n) => setSp((p) => { const x = new URLSearchParams(p); x.set('s', String(n)); return x; }), [setSp]);
  const back = useCallback(() => {
    if ((window.history.state?.idx ?? 0) > entry.current) navigate(-1);
    else setSp((p) => { const x = new URLSearchParams(p); x.set('s', String(Math.max(0, step - 1))); return x; }, { replace: true });
  }, [navigate, setSp, step]);
  const seen = useRef(step);
  useEffect(() => { if (seen.current !== step) { seen.current = step; window.scrollTo(0, 0); } }, [step]);
  return { step, go, back };
}

/** One question a screen: a slim bar with the way back and how much is left, the question, and one button that is always in reach. */
export default function StepFlow({ name, home, step, labels, title, hint, onBack, footer, wide, children }) {
  const head = useRef(null);
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, [step]);
  const width = wide ? 'max-w-4xl' : 'max-w-xl';
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-elevated">
        <div className={cx('mx-auto w-full px-4 pb-3 pt-2', width)}>
          <div className="flex h-11 items-center justify-between gap-2">
            <button type="button" onClick={onBack} className="-ms-2 inline-flex h-11 items-center gap-1.5 rounded-full px-2 text-sm font-semibold hover:bg-surface"><ArrowRight className="h-5 w-5" />رجوع</button>
            <p className="truncate text-[15px] font-bold text-[#03244D]">{name}</p>
            <Link to={home} aria-label="اقفل" className="-me-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface"><X className="h-5 w-5" /></Link>
          </div>
          <ol className="mt-1 flex gap-1.5" aria-label={`خطوة ${step} من ${labels.length}`}>{labels.map((l, i) => <li key={l} aria-current={i + 1 === step ? 'step' : undefined} className={cx('min-w-0 flex-1 text-center text-xs font-semibold', i + 1 === step ? 'text-[#B03A00]' : 'text-muted')}><span className={cx('mb-1 block h-1.5 rounded-full', i < step ? 'bg-[#F8620A]' : 'bg-line')} />{l}</li>)}</ol>
        </div>
      </header>
      <main className={cx('mx-auto w-full flex-1 px-4 pb-8 pt-5', width)}>
        <h1 ref={head} tabIndex={-1} className="font-display text-[22px] font-bold leading-snug text-[#03244D] outline-none sm:text-2xl">{title}</h1>
        {hint && <p className="mt-1 text-[15px] leading-7 text-muted">{hint}</p>}
        <div className="mt-5">{children}</div>
      </main>
      <div className="sticky bottom-0 z-30 border-t border-line bg-elevated pb-[env(safe-area-inset-bottom)]"><div className={cx('mx-auto w-full px-4 py-3', width)}>{footer}</div></div>
    </div>
  );
}

export const chip = (on) => cx('inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition', on ? 'border-[#F8620A] bg-[#FFF3EB] text-[#B03A00] ring-1 ring-[#F8620A]' : 'border-line-strong bg-elevated hover:border-fg');
export function Ask({ label, optional, children, className }) {
  return <section className={cx('mt-7 first:mt-0', className)}><h2 className="mb-2.5 text-[15px] font-bold">{label}{optional && <span className="ms-1.5 text-[13px] font-normal text-muted">(اختياري)</span>}</h2>{children}</section>;
}
