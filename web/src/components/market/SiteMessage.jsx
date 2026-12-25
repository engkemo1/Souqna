import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Gift, ShoppingBag, X, Copy, Check } from 'lucide-react';
import { api } from '../../lib/api.js';
import { journeyVid } from '../../lib/journey.js';
import { useMarketCart } from '../../lib/cart.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';

/** Browsing pages only: never over a product's buy bar, the checkout, order tracking or any panel. */
const SHOW_ON = /^\/($|search|c\/|categories|stores|favorites|market-cart|s\/[^/]+\/?$)/;
const AGAIN_MS = 5 * 60e3;
const STRIP_MS = 12e3;

/**
 * The card that waits for a visitor who did not allow notifications: the offer the team sent, or a reminder of the cart they left.
 * Asked for a few seconds after the page opens, and again when they return to the tab.
 */
export default function SiteMessage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const cart = useMarketCart();
  const { lang } = useI18n();
  const ar = lang !== 'en';
  const [msg, setMsg] = useState(null);
  const [copied, setCopied] = useState(false);
  const asked = useRef(0);
  const hasCart = useRef(false);
  hasCart.current = cart.count > 0 && pathname !== '/market-cart';
  const on = SHOW_ON.test(pathname) && !new URLSearchParams(window.location.search).get('preview');

  useEffect(() => {
    if (!on || navigator.webdriver && !window.__siteMessageTest) return undefined;
    const ask = () => {
      if (document.visibilityState !== 'visible' || Date.now() - asked.current < AGAIN_MS) return;
      asked.current = Date.now();
      api('/site/journey/message', { method: 'POST', body: { vid: journeyVid(), has_cart: hasCart.current } }).then((r) => { if (r?.message) setMsg(r.message); }).catch(() => {});
    };
    const t = setTimeout(ask, 3500);
    document.addEventListener('visibilitychange', ask);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', ask); };
  }, [on]);

  // the plain cart reminder is a short strip that leaves by itself; an offer with a code stays until it is answered
  const strip = msg?.kind === 'cart' && !msg.code;
  useEffect(() => {
    if (!strip || !on) return undefined;
    const t = setTimeout(() => setMsg(null), STRIP_MS);
    return () => clearTimeout(t);
  }, [strip, on, msg?.id]);

  if (!on || !msg) return null;
  const inCart = pathname === '/market-cart';
  if (msg.kind === 'cart' && (inCart || !cart.count)) return null; // already there, or emptied the cart since
  const answer = (action) => { api(`/site/journey/message/${msg.id}`, { method: 'POST', body: { vid: journeyVid(), action } }).catch(() => {}); setMsg(null); };
  const go = () => {
    if (msg.code) { try { localStorage.setItem('twist.pending.coupon', msg.code); } catch { /* the link carries it too */ } }
    answer('click');
    navigate(inCart ? '/market-checkout' : msg.url);
  };
  if (strip) {
    return (
      <aside role="status" aria-label={msg.title} className="fixed inset-x-3 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-[45] flex animate-fade-up items-center gap-2.5 rounded-full border border-line bg-elevated py-1.5 pe-1.5 ps-4 shadow-[0_12px_32px_-12px_rgba(3,36,77,.5)] sm:inset-x-auto sm:end-5 sm:w-[380px] md:bottom-6">
        <ShoppingBag className="h-5 w-5 shrink-0 text-[#B03A00]" aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{ar ? 'سلتك' : 'Your basket'} · {formatMoney(cart.subtotal, lang)}</p>
        <button type="button" onClick={go} className="h-10 shrink-0 rounded-full bg-btn px-4 text-sm font-bold text-on-btn">{ar ? 'كمّل طلبك' : 'Finish order'}</button>
        <button type="button" onClick={() => answer('close')} aria-label={ar ? 'إغلاق' : 'Close'} className="grid h-10 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/[0.06]"><X className="h-4 w-4" /></button>
      </aside>
    );
  }
  const copy = async () => { try { await navigator.clipboard.writeText(msg.code); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* the button below applies it anyway */ } };
  const Icon = msg.code ? Gift : ShoppingBag;
  return (
    <aside role="status" aria-label={msg.title} className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[45] animate-fade-up rounded-3xl border border-line bg-elevated p-4 shadow-[0_18px_50px_-12px_rgba(3,36,77,.45)] sm:inset-x-auto sm:end-5 sm:w-[380px] md:bottom-6">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#FFF0E4] text-[#B03A00]"><Icon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-6">{msg.title}</p>
          {msg.body && <p className="mt-0.5 line-clamp-4 whitespace-pre-line text-[13px] leading-6 text-muted">{msg.body}</p>}
        </div>
        <button type="button" onClick={() => answer('close')} aria-label={ar ? 'إغلاق' : 'Close'} className="-me-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/[0.06]"><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        {msg.code && <button type="button" onClick={copy} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-dashed border-[#F8620A] px-4 text-sm font-bold text-[#B03A00]" aria-label={ar ? `انسخ الكود ${msg.code}` : `Copy ${msg.code}`}><span dir="ltr">{msg.code}</span>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>}
        <button type="button" onClick={go} className="h-11 min-w-0 flex-1 truncate rounded-full bg-btn px-5 text-sm font-bold text-on-btn">{msg.code ? (ar ? 'استخدم العرض' : 'Use the offer') : (ar ? 'كمّل طلبك' : 'Finish your order')}</button>
      </div>
    </aside>
  );
}
