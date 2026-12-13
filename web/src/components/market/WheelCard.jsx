import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, ShoppingBag, Volume2, VolumeX, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useBuyer } from '../../lib/buyer.jsx';
import { useToast } from '../ui/Toast.jsx';
import { playNoPrize, playTicks, playWin, saveSoundPref, soundPref, unlock } from '../../lib/wheelSound.js';

const KEY = 'twist.wheel.v1';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: the result is still shown on screen */ } };
const cleanPhone = (v) => String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '').replace(/^(\+?20|0020)(?=1\d{9}$)/, '0'); // same rule as the server
const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// rich slice colours; neighbours never match (see fill())
const COLORS = ['#F8620A', '#0B2F63', '#FFB23E', '#1A4F9C', '#F8620A'];
const LIGHT = new Set(['#FFB23E', '#FFF1E3']);
const short = (label) => { const l = String(label); return l.includes('شحن') ? 'شحن مجاني' : l.includes('حظ') ? 'حظ أوفر' : l.replace(/^خصم /, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٪', '%'); }; // short slice words; digits Latin so rotated text never flips

/** Slices are equal on screen; the chances are NOT equal and the terms say so. The server draws the prize: this only animates it.
 *  Only transforms and opacity animate (bulbs blink with CSS), so the spin stays smooth on weak phones. */
function Wheel({ prizes, angle, spinning }) {
  const n = prizes.length; const step = 360 / n; const R = 100;
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [R + r * Math.cos(a), R + r * Math.sin(a)]; };
  const fill = (i) => (n > 1 && i === n - 1 && COLORS[i % COLORS.length] === COLORS[0] ? '#FFF1E3' : COLORS[i % COLORS.length]);
  const ink = (i) => (LIGHT.has(fill(i)) ? '#03244D' : '#fff');
  return (
    <div className="relative mx-auto aspect-square w-[min(80vw,330px)]">
      <div aria-hidden="true" className="absolute inset-[-8%] rounded-full bg-[radial-gradient(circle,rgba(255,178,62,.55)_0%,rgba(248,98,10,.25)_45%,transparent_70%)]" />
      <div className="absolute inset-0 rounded-full bg-gradient-to-b from-[#FFE9A8] via-[#F6B93B] to-[#B97308] shadow-[0_14px_30px_-8px_rgba(0,0,0,.7)]" />
      <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 h-full w-full">
        {Array.from({ length: 24 }, (_, k) => { const [bx, by] = pt(k * 15, 96); return <circle key={k} cx={bx} cy={by} r="2.6" fill="#FFF8DC" className={k % 2 ? 'tw-blink-a' : 'tw-blink-b'} />; })}
      </svg>
      <svg viewBox="0 0 200 200" className="absolute inset-[5.5%] h-[89%] w-[89%]" role="img" aria-label="عجلة الجوايز"
        style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4.2s cubic-bezier(.12,.7,.1,1)' : 'none', willChange: spinning ? 'transform' : 'auto' }}>
        <circle cx={R} cy={R} r={R - 1} fill="#03244D" />
        {prizes.map((p, i) => {
          const [x1, y1] = pt(i * step, R - 3); const [x2, y2] = pt((i + 1) * step, R - 3);
          const mid = i * step + step / 2;
          const [tx, ty] = pt(mid, 62);
          const rot = mid - 90 + (mid > 180 ? 180 : 0); // text runs along the radius and is never upside down
          return (
            <g key={p.key}>
              <path d={`M${R} ${R} L${x1} ${y1} A${R - 3} ${R - 3} 0 0 1 ${x2} ${y2} Z`} fill={fill(i)} stroke="#fff" strokeOpacity=".9" strokeWidth="1.6" />
              <text x={tx} y={ty} fill={ink(i)} fontSize={short(p.label).length > 6 ? 12.5 : 17} fontWeight="900" textAnchor="middle" dominantBaseline="central" style={{ direction: 'ltr', unicodeBidi: 'isolate' }} transform={`rotate(${rot} ${tx} ${ty})`}>{short(p.label)}</text>
            </g>
          );
        })}
        <circle cx={R} cy={R} r="19" fill="#fff" stroke="#F6B93B" strokeWidth="4" />
        <circle cx={R} cy={R} r="9" fill="#F8620A" />
        <circle cx={R - 2.5} cy={R - 3} r="2.6" fill="#fff" opacity=".85" />
      </svg>
      <div aria-hidden="true" className="pointer-events-none absolute inset-[5.5%] rounded-full bg-[linear-gradient(150deg,rgba(255,255,255,.22)_0%,transparent_38%)]" />
      <svg aria-hidden="true" viewBox="0 0 40 52" className="absolute -top-3 left-1/2 z-10 h-[52px] w-10 -translate-x-1/2 drop-shadow-[0_4px_6px_rgba(0,0,0,.5)]">
        <path d="M20 50 L5 18 A16 16 0 1 1 35 18 Z" fill="#fff" />
        <path d="M20 44 L9 19 A12.5 12.5 0 1 1 31 19 Z" fill="#F8620A" />
        <circle cx="20" cy="15" r="4.5" fill="#fff" />
      </svg>
    </div>
  );
}

const CSS = `
@keyframes tw-blink-a{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes tw-blink-b{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes tw-shine{0%{transform:translateX(-140%) skewX(-20deg)}60%,100%{transform:translateX(260%) skewX(-20deg)}}
@keyframes tw-fall{0%{transform:translateY(-10%) rotate(0);opacity:0}10%{opacity:1}100%{transform:translateY(115vh) rotate(540deg);opacity:.9}}
@keyframes tw-pop{0%{transform:scale(.7);opacity:0}70%{transform:scale(1.06)}100%{transform:scale(1);opacity:1}}
.tw-blink-a{animation:tw-blink-a 1.1s ease-in-out infinite}.tw-blink-b{animation:tw-blink-b 1.1s ease-in-out infinite}
.tw-shine{animation:tw-shine 2.6s ease-in-out infinite}.tw-pop{animation:tw-pop .5s cubic-bezier(.2,.9,.3,1.2) both}
@media (prefers-reduced-motion:reduce){.tw-blink-a,.tw-blink-b,.tw-shine,.tw-pop,.tw-confetti i{animation:none!important}}
.tw-confetti i{position:absolute;top:-6%;width:7px;height:12px;border-radius:2px;animation:tw-fall 3.4s linear infinite}
`;
const CONFETTI = Array.from({ length: 16 }, (_, i) => ({ left: `${(i * 37) % 100}%`, bg: ['#FFB23E', '#F8620A', '#fff', '#4FC3F7'][i % 4], delay: `${(i % 8) * 0.35}s`, dur: `${3 + (i % 5) * 0.4}s` }));

/** End of the coupon's last valid Cairo day, as a timestamp (the server sends «YYYY-MM-DD»). */
function endOfCairoDay(ymd) {
  const guess = Date.parse(`${ymd}T23:59:59Z`);
  if (Number.isNaN(guess)) return null;
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, parts.hour === '24' ? 0 : +parts.hour, +parts.minute, +parts.second);
    return guess - (asUtc - guess);
  } catch { return guess - 2 * 3600e3; }
}

/** «ينتهي بعد 2 يوم 05:12:33» — a live countdown on the prize coupon (null once there is nothing to count down to). */
function useCountdown(expires, ar) {
  const end = useMemo(() => (expires ? endOfCairoDay(expires) : null), [expires]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!end) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [end]);
  if (!end) return null;
  const ms = end - now;
  if (ms <= 0) return ar ? 'الكوبون انتهى' : 'Coupon expired';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, sec = Math.floor(ms / 1e3) % 60;
  const hms = [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
  return ar ? `ينتهي بعد ${d > 0 ? `${d} ${d <= 10 ? 'أيام' : 'يوم'} ` : ''}${hms}` : `Ends in ${d > 0 ? `${d}d ` : ''}${hms}`;
}

export default function WheelCard() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const toast = useToast();
  const { data } = useApi('/wheel');
  const buyer = useBuyer()?.buyer;
  const accPhone = cleanPhone(buyer?.phone || ''); // signed-in shopper: the account number is used, nothing to type
  const known = /^01[0125][0-9]{8}$/.test(accPhone);
  const needLogin = data?.needsLogin !== false; // server default: only signed-in shoppers can spin
  const viaAccount = !!buyer && !known; // signed in (e.g. with Google) but no number on the account: the spin is saved to the account itself, no number needed
  const mustSignIn = needLogin && !buyer;
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(() => read());
  const [copied, setCopied] = useState(false);
  const [soundOn, setSoundOn] = useState(soundPref);
  const toggleSound = () => { const v = !soundOn; setSoundOn(v); saveSoundPref(v); if (v) unlock(); };
  const panel = useRef(null);

  const prizes = data?.prizes || [];
  const step = prizes.length ? 360 / prizes.length : 0;
  useEffect(() => { if (!open) { setErr(''); } }, [open]);
  useEffect(() => { // lock page scroll behind the modal; Esc closes (never mid-spin)
    if (!open) return undefined;
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape' && !spinning) setOpen(false); };
    window.addEventListener('keydown', onKey); panel.current?.focus();
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, spinning]);

  const win = result?.prize;
  const left = useCountdown(win?.code ? win.expires : null, ar);
  const hasCode = !!win?.code;
  const hide = useMemo(() => !data?.enabled || (result && !hasCode && !open), [data, result, hasCode, open]); // a used spin with no prize leaves nothing to show
  if (hide) return null;

  const copy = async (code) => {
    try { await navigator.clipboard?.writeText(code); } catch { /* the code stays readable */ }
    setCopied(true); setTimeout(() => setCopied(false), 2200);
    toast({ title: ar ? 'اتنسخ الكود' : 'Code copied', description: code });
  };

  const spin = async () => {
    setErr('');
    if (mustSignIn) return;
    const num = known ? accPhone : viaAccount && needLogin ? '' : cleanPhone(phone);
    if (!(viaAccount && needLogin) && !/^01[0125][0-9]{8}$/.test(num)) { setErr(ar ? 'اكتب رقم موبايل مصري صحيح (١١ رقم)' : 'Enter a valid Egyptian mobile number'); return; }
    setBusy(true);
    if (soundOn) unlock(); // inside the tap, so the browser lets the sounds play
    try {
      const r = await api('/wheel/spin', { method: 'POST', body: num ? { phone: num } : {} });
      if (r.already) { setErr(ar ? 'الرقم ده لفّ العجلة قبل كده. الجايزة بتتعطى مرة واحدة بس لكل رقم.' : 'This number already spun the wheel.'); setBusy(false); return; }
      const at = prizes.findIndex((p) => p.key === r.prize.key); // a prize admin removed meanwhile lands on the «no prize» slice
      const idx = at >= 0 ? at : Math.max(0, prizes.findIndex((p) => p.key === 'none'));
      const land = 360 * 5 - (idx * step + step / 2);
      if (reduced()) { setAngle(land); } else { setSpinning(true); setAngle(land); if (soundOn) playTicks(land, step, 4.2); }
      setBusy(false);
      setTimeout(() => { setSpinning(false); setResult(r); save(r); if (soundOn) (r.prize.code ? playWin() : playNoPrize()); }, reduced() ? 0 : 4400);
    } catch (e) {
      setBusy(false);
      setErr(e?.code === 'login_required' ? (ar ? 'سجّل دخولك الأول عشان تلف العجلة.' : 'Sign in first to spin.') : e?.code === 'phone_required' ? (ar ? 'ضيف رقم موبايلك لحسابك الأول.' : 'Add your mobile number to your account first.') : e?.code === 'phone_invalid' ? (ar ? 'رقم الموبايل غير صحيح' : 'Invalid number') : e?.code === 'wheel_blocked' ? (ar ? 'الرقم ده مش متاح له العجلة.' : 'This number can’t use the wheel.') : e?.code === 'rate_limited' ? (ar ? 'محاولات كتير من نفس الاتصال. جرّب بكرة.' : 'Too many tries. Try tomorrow.') : (ar ? 'حصلت مشكلة. جرّب تاني بعد شوية.' : 'Something went wrong. Try again.'));
    }
  };

  const done = result && !spinning;
  return (
    <>
      <style>{CSS}</style>
      {/* UX: a slim card (about 72px) right under the main banner instead of a floating button: it never covers content or the chat button, and it is the first prompt a new visitor sees.
          Once a prize is won it turns into a «your prize» card; a used spin with no prize hides it completely (see `hide`). */}
      <div className="container mt-3 md:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label={hasCode ? (ar ? 'جايزتك من العجلة' : 'Your wheel prize') : (ar ? 'لفّ العجلة واكسب جايزة' : 'Spin the wheel and win a prize')}
          className="relative flex h-[72px] w-full items-center gap-3 overflow-hidden rounded-2xl bg-[radial-gradient(90%_140%_at_100%_0%,#F8620A_0%,#7A2A06_38%,#03244D_75%)] px-3.5 text-start text-white ring-1 ring-black/5 transition active:scale-[.99] sm:max-w-md">
          <span aria-hidden="true" className="relative grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-[conic-gradient(#F8620A_0_72deg,#0B2F63_0_144deg,#FFB23E_0_216deg,#1A4F9C_0_288deg,#FFF1E3_0_360deg)] p-0 shadow-[0_0_0_3px_#F6B93B,0_6px_14px_-4px_rgba(0,0,0,.6)]">
            <span className="h-4 w-4 rounded-full bg-white ring-2 ring-[#F6B93B]" />
            <span className="absolute -top-1.5 h-0 w-0 border-x-[5px] border-t-[9px] border-x-transparent border-t-white drop-shadow" />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[15px] font-extrabold leading-tight sm:text-base">{hasCode ? (ar ? `جايزتك جاهزة: ${win.label}` : `Your prize: ${win.label}`) : (ar ? 'لفّ واكسب جايزة!' : 'Spin & win!')}</b>
            <span className="mt-0.5 block truncate text-[12px] font-semibold text-[#FFD9A0] sm:text-[13px]">{hasCode ? (left || (ar ? 'دوس تشوف الكود وتستخدمه' : 'Tap to see your code')) : (ar ? 'لفّة مجانية: خصم أو شحن مجاني' : 'A free spin: discount or free shipping')}</span>
          </span>
          <span className="shrink-0 rounded-full bg-gradient-to-b from-[#FFD15C] to-[#F8820A] px-3.5 py-1.5 text-[13px] font-black text-[#3A1500] shadow">{hasCode ? (ar ? 'الكود' : 'Code') : (ar ? 'لفّ الآن' : 'Spin')}</span>
        </button>
      </div>

      {/* desktop: a compact floating pill above the Twyla chat button (a full-width strip looked heavy on a wide screen); phones keep the strip above */}
      <button type="button" onClick={() => setOpen(true)} aria-label={hasCode ? (ar ? 'جايزتك من العجلة' : 'Your wheel prize') : (ar ? 'لفّ العجلة واكسب جايزة' : 'Spin the wheel and win a prize')}
        className="fixed bottom-[84px] left-4 z-40 hidden h-14 max-w-[260px] items-center gap-2.5 rounded-full bg-[radial-gradient(90%_160%_at_100%_0%,#F8620A_0%,#7A2A06_45%,#03244D_85%)] p-1.5 pe-4 text-start text-white shadow-[0_8px_22px_-8px_rgba(3,36,77,.7)] ring-1 ring-black/10 transition hover:-translate-y-0.5 active:scale-[.98] md:flex">
          <span aria-hidden="true" className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[conic-gradient(#F8620A_0_72deg,#0B2F63_0_144deg,#FFB23E_0_216deg,#1A4F9C_0_288deg,#FFF1E3_0_360deg)] p-0 shadow-[0_0_0_3px_#F6B93B,0_6px_14px_-4px_rgba(0,0,0,.6)]">
            <span className="h-4 w-4 rounded-full bg-white ring-2 ring-[#F6B93B]" />
            <span className="absolute -top-1.5 h-0 w-0 border-x-[5px] border-t-[9px] border-x-transparent border-t-white drop-shadow" />
          </span>
        <span className="min-w-0">
          <b className="block truncate text-[14px] font-extrabold leading-tight">{hasCode ? (ar ? `جايزتك: ${win.label}` : `Your prize: ${win.label}`) : (ar ? 'لفّ واكسب جايزة!' : 'Spin & win!')}</b>
          <span className="block truncate text-[11.5px] font-semibold text-[#FFD9A0]">{hasCode ? (left || (ar ? 'دوس تشوف الكود' : 'Tap for your code')) : (ar ? 'لفّة مجانية، دوس' : 'A free spin')}</span>
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#020f22]/80 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !spinning) setOpen(false); }}>
          <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={ar ? 'عجلة الجوايز' : 'Prize wheel'}
            className="relative max-h-[100dvh] w-full max-w-[430px] overflow-y-auto overflow-x-hidden rounded-t-[28px] bg-[radial-gradient(120%_55%_at_50%_0%,#F8620A_0%,#B03F08_26%,#03244D_66%,#021935_100%)] px-4 pb-6 pt-4 text-white shadow-2xl outline-none sm:rounded-[28px]">
            <div aria-hidden="true" className="tw-confetti pointer-events-none absolute inset-0 overflow-hidden">{CONFETTI.map((c, i) => <i key={i} style={{ left: c.left, background: c.bg, animationDelay: c.delay, animationDuration: c.dur }} />)}</div>

            <div className="relative flex items-center justify-between">
              <button type="button" onClick={() => !spinning && setOpen(false)} aria-label={ar ? 'إغلاق' : 'Close'} className="grid h-9 w-9 place-items-center rounded-full bg-white/15 transition hover:bg-white/25"><X className="h-5 w-5" /></button>
              <button type="button" onClick={toggleSound} aria-pressed={soundOn} aria-label={soundOn ? (ar ? 'اقفل الصوت' : 'Mute') : (ar ? 'شغّل الصوت' : 'Sound on')} className="grid h-9 w-9 place-items-center rounded-full bg-white/15 transition hover:bg-white/25">
                {soundOn ? <Volume2 className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px]" />}
              </button>
            </div>

            <div className="relative -mt-1 text-center">
              <h2 className="font-display text-[30px] font-black leading-tight drop-shadow-[0_3px_0_rgba(3,36,77,.5)]">{done ? (hasCode ? (ar ? 'مبروك!' : 'Congrats!') : (ar ? 'حظ أوفر المرة دي' : 'Better luck next time')) : (ar ? 'لفّ واكسب!' : 'Spin & win!')}</h2>
              {!done && <p className="mx-auto mt-1 max-w-[18rem] text-[13.5px] font-semibold leading-6 text-white/90">{ar ? 'لفّة مجانية: خصومات وشحن مجاني على طلبك الجاي' : 'A free spin: discounts and free shipping on your next order'}</p>}
            </div>

            <div className="relative mt-5 pb-2"><Wheel prizes={prizes} angle={angle} spinning={spinning} /></div>

            {hasCode && done ? (
              <div className="tw-pop relative mt-4 rounded-3xl bg-white p-4 text-center text-[#03244D] shadow-[0_12px_30px_-10px_rgba(0,0,0,.6)]">
                <p className="text-[13px] font-bold text-[#43516a]">{ar ? 'كسبت' : 'You won'}</p>
                <p className="font-display text-[28px] font-black leading-tight text-[#F8620A]">{win.label}</p>
                <button type="button" onClick={() => copy(win.code)} className="mx-auto mt-3 inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-dashed border-[#F8620A] bg-[#FFF6EE] px-5 font-mono text-xl font-black tracking-[.14em]" dir="ltr">{win.code}{copied ? <Check className="h-5 w-5 text-emerald-600" /> : <Copy className="h-5 w-5" />}</button>
                <p className="mt-2 text-xs leading-5 text-[#43516a]">{win.conditions}{win.expires ? <> · {ar ? 'لحد' : 'until'} <bdi dir="ltr">{win.expires}</bdi></> : ''}</p>
                {left && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#FFF0E0] px-3 py-1 text-[13px] font-extrabold tabular text-[#B03F08]" role="timer"><span aria-hidden="true">⏳</span>{left}</p>}
                <p className="text-xs font-semibold text-[#03244D]">{ar ? 'ادخل الكود في صفحة الدفع.' : 'Enter the code at checkout.'}</p>
                <Link to="/search" onClick={() => setOpen(false)} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#F8620A] text-base font-black text-white"><ShoppingBag className="h-5 w-5" />{ar ? 'ابدأ التسوق' : 'Start shopping'}</Link>
              </div>
            ) : done ? (
              <div className="tw-pop relative mt-4 rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/20">
                <p className="text-sm font-bold">{win?.label}</p><p className="mt-1 text-xs leading-5 text-white/80">{win?.conditions}</p>
                <Link to="/search" onClick={() => setOpen(false)} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#F8620A] text-base font-black text-white"><ShoppingBag className="h-5 w-5" />{ar ? 'كمّل تسوق' : 'Keep shopping'}</Link>
              </div>
            ) : (
              <div className="relative mt-3 space-y-3">
                <ul className="flex flex-wrap justify-center gap-1.5" aria-label={ar ? 'الجوايز' : 'Prizes'}>
                  {prizes.filter((p) => p.key !== 'none').map((p) => <li key={p.key} className="rounded-full bg-white/15 px-3 py-1 text-[12.5px] font-extrabold ring-1 ring-white/25">{p.label}</li>)}
                </ul>
                {known
                  ? <p className="rounded-2xl bg-white/10 px-4 py-3 text-center text-[13.5px] font-bold ring-1 ring-white/20">{ar ? 'هنسجّل لفّتك على رقمك المسجّل' : 'Your spin is saved to your account number'} <bdi dir="ltr" className="mx-1 font-mono tracking-wider">{accPhone.slice(0, 3)}••••{accPhone.slice(-4)}</bdi></p>
                  : needLogin
                    ? <p className="rounded-2xl bg-white/10 px-4 py-3 text-center text-[13.5px] font-bold leading-6 ring-1 ring-white/20">{buyer ? (ar ? 'هنسجّل لفّتك على حسابك، مش محتاج رقم.' : 'Your spin is saved to your account. No number needed.') : (ar ? 'سجّل دخولك الأول، واللفّة بتتسجّل على حسابك.' : 'Sign in first. Your spin is saved to your account.')}</p>
                    : <>
                      <label className="block text-center text-[13px] font-bold text-white/90" htmlFor="wheel-phone">{ar ? 'اكتب رقم موبايلك وابدأ اللفّ' : 'Enter your mobile number'}</label>
                      <input id="wheel-phone" type="tel" inputMode="numeric" autoComplete="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" disabled={busy || spinning}
                        className="h-[52px] w-full rounded-2xl border border-white/30 bg-white/15 px-4 text-center text-lg font-bold tracking-wider text-white outline-none placeholder:text-white/45 focus:border-[#FFB23E] focus:ring-2 focus:ring-[#FFB23E]/40" />
                    </>}
                {err && <p className="rounded-xl bg-red-500/25 px-3 py-2 text-center text-sm font-bold text-white" role="alert">{err}</p>}
                {mustSignIn
                  ? <Link to="/account" onClick={() => setOpen(false)} className="relative inline-flex min-h-[56px] w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#FFD15C] to-[#F8820A] text-[19px] font-black text-[#3A1500] shadow-[0_8px_0_#A64E04,0_16px_24px_-8px_rgba(0,0,0,.6)] transition active:translate-y-[3px] active:shadow-[0_5px_0_#A64E04]"><span aria-hidden="true" className="tw-shine pointer-events-none absolute inset-y-0 w-1/4 bg-white/50 blur-[2px]" /><span className="relative">{ar ? 'سجّل دخول والف العجلة' : 'Sign in to spin'}</span></Link>
                  : (
                  <button type="button" onClick={spin} disabled={busy || spinning} className="relative inline-flex min-h-[56px] w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#FFD15C] to-[#F8820A] text-[19px] font-black text-[#3A1500] shadow-[0_8px_0_#A64E04,0_16px_24px_-8px_rgba(0,0,0,.6)] transition active:translate-y-[3px] active:shadow-[0_5px_0_#A64E04] disabled:opacity-70">
                  <span aria-hidden="true" className="tw-shine pointer-events-none absolute inset-y-0 w-1/4 bg-white/50 blur-[2px]" />
                  <span className="relative">{busy || spinning ? (ar ? 'بتلف…' : 'Spinning…') : (ar ? 'لفّ العجلة دلوقتي' : 'Spin now')}</span>
                </button>
                  )}
                <p className="text-center text-[11.5px] font-semibold text-white/75">{ar ? 'لفّة واحدة لكل رقم · مجانًا · من غير إجبار' : 'One free spin per number'}</p>
              </div>
            )}

            <details className="relative mt-4 rounded-2xl bg-black/20 px-3 py-2 text-[12px] ring-1 ring-white/10">
              <summary className="flex cursor-pointer list-none items-center justify-between font-bold text-white/90">{ar ? 'الجوايز والشروط' : 'Prizes and terms'}<ChevronDown className="h-4 w-4" aria-hidden="true" /></summary>
              <ul className="mt-2 divide-y divide-white/10">
                {prizes.map((p) => <li key={p.key} className="flex items-start justify-between gap-3 py-1.5"><b className="shrink-0">{p.label}</b><span className="text-end text-white/75">{p.conditions}</span></li>)}
              </ul>
              <p className="mt-2 leading-5 text-white/65">{ar ? 'الرقم بنستخدمه لمنع تكرار اللفّ وللتواصل بخصوص طلبك بس. الفرص مش متساوية بين الجوايز، وفيه حد يومي لكل جايزة، وممكن مفيش جايزة. الكوبون مش بيتجمع مع بعض عروض المحلات.' : 'We use the number only to prevent repeat spins. Chances are not equal and daily limits apply.'}</p>
            </details>
          </div>
        </div>
      )}
    </>
  );
}
