import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Gift, ShoppingBag, Volume2, VolumeX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import Sheet from '../ui/Sheet.jsx';
import { useToast } from '../ui/Toast.jsx';
import { playNoPrize, playTicks, playWin, saveSoundPref, soundPref, unlock } from '../../lib/wheelSound.js';

const KEY = 'twist.wheel.v1';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: the result is still shown on screen */ } };
const cleanPhone = (v) => String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '').replace(/^(\+?20|0020)(?=1\d{9}$)/, '0'); // same rule as the server
const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

const COLORS = ['#F8620A', '#03244D', '#FF8A3D', '#0B3D91', '#F8620A'];
const short = (label) => { const l = String(label); return l.includes('شحن') ? 'شحن' : l.includes('حظ') ? 'حظ' : l.replace(/^خصم /, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٪', '%'); }; // one short word; digits are Latin on the wheel so a rotated number never reads backwards

/** Slices are equal on screen; the chances are NOT equal and the sheet says so. The server draws the prize — this only animates it. */
function Wheel({ prizes, angle, spinning }) {
  const n = prizes.length; const step = 360 / n; const R = 100;
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [R + r * Math.cos(a), R + r * Math.sin(a)]; };
  // neighbouring slices never share a colour (with an odd count the last one would meet the first): the last slice becomes cream with dark text
  const fill = (i) => (n > 1 && i === n - 1 && COLORS[i % COLORS.length] === COLORS[0] ? '#FFE6D5' : COLORS[i % COLORS.length]);
  const ink = (i) => (fill(i) === '#FFE6D5' || fill(i) === '#FF8A3D' ? '#03244D' : '#fff');
  return (
    <div className="relative mx-auto aspect-square w-[min(72vw,260px)]">
      <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-[0_10px_18px_rgba(3,36,77,.35)]" role="img" aria-label="عجلة الجوايز"
        style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4.2s cubic-bezier(.12,.7,.1,1)' : 'none' }}>
        <circle cx={R} cy={R} r={R - 1} fill="#03244D" />
        {prizes.map((p, i) => {
          const [x1, y1] = pt(i * step, R - 10); const [x2, y2] = pt((i + 1) * step, R - 10);
          const mid = i * step + step / 2;
          const [tx, ty] = pt(mid, 60);
          const rot = mid - 90 + (mid > 180 ? 180 : 0); // text runs along the radius and is never upside down
          return (
            <g key={p.key}>
              <path d={`M${R} ${R} L${x1} ${y1} A${R - 10} ${R - 10} 0 0 1 ${x2} ${y2} Z`} fill={fill(i)} stroke="#fff" strokeWidth="1.5" />
              <text x={tx} y={ty} fill={ink(i)} fontSize="15" fontWeight="800" textAnchor="middle" dominantBaseline="central" style={{ direction: 'ltr', unicodeBidi: 'isolate' }} transform={`rotate(${rot} ${tx} ${ty})`}>{short(p.label)}</text>
            </g>
          );
        })}
        {Array.from({ length: 20 }, (_, k) => { const [bx, by] = pt(k * 18 + 9, R - 5); return <circle key={k} cx={bx} cy={by} r="1.9" fill={k % 2 ? '#FFD9BF' : '#FF8A3D'} />; })}
        <circle cx={R} cy={R} r="15" fill="#fff" stroke="#03244D" strokeWidth="3" />
        <circle cx={R} cy={R} r="6" fill="#F8620A" />
      </svg>
      <span aria-hidden="true" className="absolute -top-1 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[10px] border-t-[18px] border-x-transparent border-t-[#F8620A] drop-shadow" />
    </div>
  );
}

export default function WheelCard() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const toast = useToast();
  const { data } = useApi('/wheel');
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
  const [imgOk, setImgOk] = useState(true); // /brand/wheel-fab.webp is optional art; the gift icon is the fallback

  const prizes = data?.prizes || [];
  const step = prizes.length ? 360 / prizes.length : 0;
  useEffect(() => { if (!open) { setErr(''); } }, [open]);

  const win = result?.prize;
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
    if (!/^01[0125][0-9]{8}$/.test(cleanPhone(phone))) { setErr(ar ? 'اكتب رقم موبايل مصري صحيح (١١ رقم)' : 'Enter a valid Egyptian mobile number'); return; }
    setBusy(true);
    if (soundOn) unlock(); // inside the tap, so the browser lets the sounds play
    try {
      const r = await api('/wheel/spin', { method: 'POST', body: { phone: cleanPhone(phone) } });
      if (r.already) { setErr(ar ? 'الرقم ده لفّ العجلة قبل كده. الجايزة بتتعطى مرة واحدة بس لكل رقم.' : 'This number already spun the wheel.'); setBusy(false); return; }
      const at = prizes.findIndex((p) => p.key === r.prize.key); // a prize admin removed meanwhile lands on the «no prize» slice
      const idx = at >= 0 ? at : Math.max(0, prizes.findIndex((p) => p.key === 'none'));
      const land = 360 * 5 - (idx * step + step / 2);
      if (reduced()) { setAngle(land); } else { setSpinning(true); setAngle(land); if (soundOn) playTicks(land, step, 4.2); }
      setBusy(false);
      setTimeout(() => { setSpinning(false); setResult(r); save(r); if (soundOn) (r.prize.code ? playWin() : playNoPrize()); }, reduced() ? 0 : 4400);
    } catch (e) {
      setBusy(false);
      setErr(e?.code === 'phone_invalid' ? (ar ? 'رقم الموبايل غير صحيح' : 'Invalid number') : e?.code === 'wheel_blocked' ? (ar ? 'الرقم ده مش متاح له العجلة.' : 'This number can’t use the wheel.') : e?.code === 'rate_limited' ? (ar ? 'محاولات كتير من نفس الاتصال. جرّب بكرة.' : 'Too many tries. Try tomorrow.') : (ar ? 'حصلت مشكلة. جرّب تاني بعد شوية.' : 'Something went wrong. Try again.'));
    }
  };

  return (
    <>
      {/* A small floating button instead of a banner: it takes no space in the page. The sheet below holds everything (spin, result, conditions). */}
      <button type="button" onClick={() => setOpen(true)} aria-label={hasCode ? (ar ? 'جايزتك من العجلة' : 'Your wheel prize') : (ar ? 'لفّ العجلة واكسب جايزة' : 'Spin the wheel and win a prize')}
        className="fixed bottom-24 start-3 z-30 grid h-14 w-14 place-items-center rounded-full bg-[#03244D] text-white shadow-[0_10px_24px_-8px_rgba(3,36,77,.8)] ring-2 ring-white transition active:scale-95 sm:bottom-6 sm:start-5 sm:h-16 sm:w-16">
        {imgOk
          ? <img src="/brand/wheel-fab.webp" alt="" width="64" height="64" decoding="async" fetchpriority="low" className="h-full w-full rounded-full object-cover" onError={() => setImgOk(false)} />
          : <Gift className="h-6 w-6" />}
        <span aria-hidden="true" className={`absolute -top-0.5 -end-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-black text-white ring-2 ring-white ${hasCode ? 'bg-emerald-600' : 'animate-pulse bg-[#F8620A]'}`}>{hasCode ? '✓' : '1'}</span>
      </button>

      <Sheet open={open} onClose={() => !spinning && setOpen(false)} title={ar ? 'عجلة الجوايز' : 'Prize wheel'} description={ar ? 'لفّة واحدة لكل رقم موبايل. مفيش إجبار: تقدر تقفل وتكمّل تسوق.' : 'One spin per number. Optional.'}>
        <div className="space-y-4">
          <Wheel prizes={prizes} angle={angle} spinning={spinning} />
          <div className="-mt-1 flex justify-center">
            <button type="button" onClick={toggleSound} aria-pressed={soundOn} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-[#43516a]">
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}{soundOn ? (ar ? 'الصوت شغّال' : 'Sound on') : (ar ? 'الصوت مقفول' : 'Sound off')}
            </button>
          </div>

          {hasCode && !spinning ? (
            <div className="rounded-2xl bg-emerald-50 p-4 text-center text-[#03244D]">
              <p className="text-sm font-bold">{ar ? 'مبروك! كسبت' : 'You won'} {win.label}</p>
              <button type="button" onClick={() => copy(win.code)} className="mx-auto mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-dashed border-[#F8620A] bg-white px-4 font-mono text-lg font-black tracking-[.12em]" dir="ltr">{win.code}{copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}</button>
              <p className="mt-2 text-xs text-[#43516a]">{win.conditions}{win.expires ? ` · ${ar ? 'لحد' : 'until'} ${win.expires}` : ''}</p>
              <p className="mt-1 text-xs text-[#43516a]">{ar ? 'ادخل الكود في صفحة الدفع.' : 'Enter the code at checkout.'}</p>
              <Link to="/search" onClick={() => setOpen(false)} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#F8620A] px-5 text-sm font-extrabold text-white"><ShoppingBag className="h-4 w-4" />{ar ? 'ابدأ التسوق' : 'Start shopping'}</Link>
            </div>
          ) : result && !hasCode && !spinning ? (
            <div className="rounded-2xl bg-[#F6F8FB] p-4 text-center text-[#03244D]"><p className="text-sm font-bold">{win?.label}</p><p className="mt-1 text-xs text-[#43516a]">{win?.conditions}</p></div>
          ) : (
            <>
              <label className="block text-sm font-bold text-[#03244D]" htmlFor="wheel-phone">{ar ? 'رقم موبايلك' : 'Your mobile number'}</label>
              <input id="wheel-phone" type="tel" inputMode="numeric" autoComplete="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" disabled={busy || spinning}
                className="h-12 w-full rounded-xl border border-line-strong bg-white px-3 text-start text-base tracking-wider" />
              {err && <p className="text-sm font-semibold text-red-700" role="alert">{err}</p>}
              <button type="button" onClick={spin} disabled={busy || spinning} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#F8620A] text-base font-extrabold text-white transition hover:brightness-110 disabled:opacity-60">{busy || spinning ? (ar ? 'بتلف…' : 'Spinning…') : (ar ? 'لفّ العجلة' : 'Spin')}</button>
              <p className="text-[11px] leading-5 text-[#43516a]">{ar ? 'الرقم بنستخدمه لمنع تكرار اللفّ وللتواصل بخصوص طلبك بس. الفرص مش متساوية بين الجوايز، وفيه حد يومي لكل جايزة، وممكن مفيش جايزة. الكوبون مش بيتجمع مع بعض عروض المحلات.' : 'We use the number only to prevent repeat spins. Chances are not equal and daily limits apply.'}</p>
            </>
          )}

          <div>
            <p className="mb-1.5 text-xs font-bold text-[#03244D]">{ar ? 'الجوايز وشروطها' : 'Prizes and conditions'}</p>
            <ul className="divide-y divide-line rounded-xl border border-line text-[12.5px]">
              {prizes.map((p) => <li key={p.key} className="flex items-start justify-between gap-3 px-3 py-2"><b className="shrink-0 text-[#03244D]">{p.label}</b><span className="text-end text-[#43516a]">{p.conditions}</span></li>)}
            </ul>
          </div>
        </div>
      </Sheet>
    </>
  );
}
