import { useEffect, useState } from 'react';

/**
 * Phones only: the total and the ONE next step, always in reach, on the cart and checkout pages. It takes the place of the five-tab bottom
 * navigation there: that bar covered the «كمّل الطلب» button and the form fields, and offered five ways out of the purchase.
 * Hidden while the shopper is typing, so it never sits between the keyboard and the field.
 */
export default function StickyBuyBar({ label, total, note, children }) {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName || '') && !/^(checkbox|radio|button|submit)$/.test(el.type || '');
    const on = (e) => { if (isField(e.target)) setTyping(true); };
    const out = () => setTimeout(() => setTyping(isField(document.activeElement)), 120); // moving from one field to the next is still typing
    document.addEventListener('focusin', on); document.addEventListener('focusout', out);
    const mq = window.matchMedia('(max-width: 767px)');
    const pad = () => { document.body.style.paddingBottom = mq.matches ? 'calc(5.25rem + env(safe-area-inset-bottom))' : ''; };
    pad(); mq.addEventListener('change', pad);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', out); mq.removeEventListener('change', pad); document.body.style.paddingBottom = ''; };
  }, []);
  if (typing) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white/95 px-4 pb-[calc(.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_28px_-12px_rgba(3,36,77,.25)] backdrop-blur-md md:hidden">
      <div className="mx-auto flex max-w-md items-center gap-3">
        <div className="min-w-0 shrink-0">
          <p className="text-[11px] font-medium leading-4 text-muted">{label}</p>
          <p className="text-lg font-bold leading-6 tabular">{total}</p>
          {note && <p className="text-[11px] leading-4 text-muted">{note}</p>}
        </div>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
