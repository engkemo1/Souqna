import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { api } from '../../lib/api.js';
import { journeyVid } from '../../lib/journey.js';

const DONE = 'souqna.waremind';
const PHONE = /^01[0125]\d{8}$/;
const asked = () => { try { return !!localStorage.getItem(DONE); } catch { return false; } };
/** Arabic digits, spaces and +20 all become 01xxxxxxxxx. */
const clean = (v) => String(v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').replace(/^20(?=1)/, '0').slice(0, 11);

/** «ابعتولي سلتي على واتساب»: for browsers that cannot show notifications (iPhone, inside Facebook / Instagram) or a shopper who said no. */
export default function WaReminder({ ar }) {
  const [phone, setPhone] = useState(() => { try { return clean(JSON.parse(localStorage.getItem('souqna.customer') || 'null')?.phone || ''); } catch { return ''; } });
  const [state, setState] = useState(asked() ? 'hidden' : 'idle');
  const [err, setErr] = useState('');
  if (state === 'hidden') return null;
  if (state === 'done') return <p role="status" className="mb-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{ar ? 'تمام، رقمك اتسجّل. فريق Twist هيفكّرك بسلتك على واتساب.' : 'Saved. The Twist team will remind you about your cart on WhatsApp.'}</p>;
  const submit = async (e) => {
    e.preventDefault();
    if (!PHONE.test(phone)) { setErr(ar ? 'اكتب رقم موبايل صحيح من 11 رقم.' : 'Enter a valid 11-digit mobile number.'); return; }
    setErr(''); setState('busy');
    try {
      await api('/site/journey/whatsapp', { method: 'POST', body: { vid: journeyVid(), phone, consent: true } });
      try { localStorage.setItem(DONE, '1'); } catch { /* ignore */ }
      setState('done');
    } catch (x) { setErr(x.message || (ar ? 'حصلت مشكلة، جرّب تاني.' : 'Something went wrong, try again.')); setState('idle'); }
  };
  return (
    <form onSubmit={submit} noValidate className="mb-5 rounded-2xl border border-line bg-elevated p-3.5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#E7F8EE] text-[#128C4A]"><MessageCircle className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{ar ? 'مش هتكمّل دلوقتي؟ نبعتلك سلتك على واتساب' : 'Not finishing now? Get your cart on WhatsApp'}</p>
          <p className="text-xs leading-5 text-muted">{ar ? 'بكتابة رقمك بتوافق نكلمك على واتساب بخصوص سلتك وعروضها. رد بكلمة «إيقاف» في أي وقت.' : 'By entering your number you agree to WhatsApp messages about your cart and offers. Reply STOP any time.'}</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <input type="tel" inputMode="numeric" autoComplete="tel" dir="ltr" value={phone} onChange={(e) => { setPhone(clean(e.target.value)); setErr(''); }} placeholder="01xxxxxxxxx" aria-label={ar ? 'رقم الواتساب' : 'WhatsApp number'} aria-invalid={!!err}
          className="h-11 min-w-0 flex-1 rounded-full border border-line bg-canvas px-4 text-center text-[16px] tabular" />
        <button type="submit" disabled={state === 'busy'} className="h-11 shrink-0 rounded-full bg-btn px-5 text-sm font-bold text-on-btn disabled:opacity-60">{ar ? 'فكّروني' : 'Remind me'}</button>
      </div>
      {err && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{err}</p>}
    </form>
  );
}
