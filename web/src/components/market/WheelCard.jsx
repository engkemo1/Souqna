import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Gift, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import Sheet from '../ui/Sheet.jsx';
import { useToast } from '../ui/Toast.jsx';

const KEY = 'twist.wheel.v1';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: the result is still shown on screen */ } };
const cleanPhone = (v) => String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '').replace(/^(\+?20|0020)(?=1\d{9}$)/, '0'); // same rule as the server
const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

const COLORS = ['#F8620A', '#03244D', '#FF8A3D', '#0B3D91', '#F8620A'];
const short = (label) => { const l = String(label); return l.includes('شحن') ? 'شحن' : l.includes('حظ') ? 'حظ' : l.replace(/^خصم /, ''); }; // one short word per slice: the full names are listed under the wheel

/** Slices are equal on screen; the chances are NOT equal and the sheet says so. The server draws the prize — this only animates it. */
function Wheel({ prizes, angle, spinning }) {
  const n = prizes.length; const step = 360 / n; const R = 100;
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [R + r * Math.cos(a), R + r * Math.sin(a)]; };
  return (
    <div className="relative mx-auto aspect-square w-[min(72vw,260px)]">
      <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-[0_10px_18px_rgba(3,36,77,.35)]" role="img" aria-label="عجلة الجوايز"
        style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4.2s cubic-bezier(.12,.7,.1,1)' : 'none' }}>
        <circle cx={R} cy={R} r={R - 1} fill="#fff" />
        {prizes.map((p, i) => {
          const [x1, y1] = pt(i * step, R - 4); const [x2, y2] = pt((i + 1) * step, R - 4);
          const [tx, ty] = pt(i * step + step / 2, 66);
          return (
            <g key={p.key}>
              <path d={`M${R} ${R} L${x1} ${y1} A${R - 4} ${R - 4} 0 0 1 ${x2} ${y2} Z`} fill={COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="1.5" />
              <text x={tx} y={ty} fill="#fff" fontSize="15" fontWeight="800" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${i * step + step / 2} ${tx} ${ty})`}>{short(p.label)}</text>
            </g>
          );
        })}
        <circle cx={R} cy={R} r="13" fill="#fff" stroke="#03244D" strokeWidth="3" />
      </svg>
      <span aria-hidden="true" className="absolute -top-1 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[10px] border-t-[18px] border-x-transparent border-t-[#03244D] drop-shadow" />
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
    try {
      const r = await api('/wheel/spin', { method: 'POST', body: { phone: cleanPhone(phone) } });
      if (r.already) { setErr(ar ? 'الرقم ده لفّ العجلة قبل كده. الجايزة بتتعطى مرة واحدة بس لكل رقم.' : 'This number already spun the wheel.'); setBusy(false); return; }
      const idx = Math.max(0, prizes.findIndex((p) => p.key === r.prize.key));
      const land = 360 * 5 - (idx * step + step / 2);
      if (reduced()) { setAngle(land); } else { setSpinning(true); setAngle(land); }
      setBusy(false);
      setTimeout(() => { setSpinning(false); setResult(r); save(r); }, reduced() ? 0 : 4400);
    } catch (e) {
      setBusy(false);
      setErr(e?.code === 'phone_invalid' ? (ar ? 'رقم الموبايل غير صحيح' : 'Invalid number') : e?.code === 'rate_limited' ? (ar ? 'محاولات كتير من نفس الاتصال. جرّب بكرة.' : 'Too many tries. Try tomorrow.') : (ar ? 'حصلت مشكلة. جرّب تاني بعد شوية.' : 'Something went wrong. Try again.'));
    }
  };

  return (
    <>
      <section className="container mt-4 sm:mt-6" aria-label={ar ? 'عجلة الجوايز' : 'Prize wheel'}>
        <div className="flex flex-col items-start gap-3 rounded-[24px] bg-[#03244D] p-4 text-white shadow-[0_18px_40px_-26px_rgba(3,36,77,.9)] sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#F8620A]"><Gift className="h-6 w-6" /></span>
            <div className="min-w-0">
              <p className="font-display text-lg font-extrabold leading-tight">{hasCode ? (ar ? 'جايزتك من العجلة' : 'Your wheel prize') : (ar ? 'لفّ العجلة واكسب جايزة' : 'Spin the wheel, win a prize')}</p>
              <p className="mt-0.5 text-[13px] text-white/75">{hasCode ? `${win.label} · ${win.conditions}` : (ar ? 'اختياري. لفّة واحدة لكل رقم موبايل، والجوايز كوبونات بشروطها مكتوبة.' : 'Optional. One spin per mobile number.')}</p>
            </div>
          </div>
          {hasCode
            ? <button type="button" onClick={() => copy(win.code)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-dashed border-[#F8620A] bg-white px-4 font-mono text-base font-black tracking-[.12em] text-[#03244D]" dir="ltr">{win.code}{copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}</button>
            : <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#F8620A] px-5 text-sm font-extrabold text-white transition hover:brightness-110 active:scale-[.98]">{ar ? 'لفّ العجلة' : 'Spin'}</button>}
        </div>
      </section>

      <Sheet open={open} onClose={() => !spinning && setOpen(false)} title={ar ? 'عجلة الجوايز' : 'Prize wheel'} description={ar ? 'لفّة واحدة لكل رقم موبايل. مفيش إجبار: تقدر تقفل وتكمّل تسوق.' : 'One spin per number. Optional.'}>
        <div className="space-y-4">
          <Wheel prizes={prizes} angle={angle} spinning={spinning} />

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
