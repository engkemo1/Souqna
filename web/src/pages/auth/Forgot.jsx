import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { api, tokenStore } from '../../lib/api.js';
import { lastLogin, readLoginName } from '../../lib/ownerLogin.js';
import { latinDigits } from '../../lib/phone.js';
import { SALES_WHATSAPP } from '../../config/contact.js';
import { Field, Input } from '../../components/ui/Field.jsx';
import Button from '../../components/ui/Button.jsx';
import AuthShell from './AuthShell.jsx';

/* «نسيت الباسورد» for a shop: its email or mobile → a code on the owner's WhatsApp → a new password, and it is in. No waiting for the team;
   the WhatsApp link stays for the shops a code cannot reach. */

const SAY = {
  no_account: 'مفيش محل بالإيميل أو الرقم ده. راجعه وجرّب تاني.',
  reset_ask_twist: 'مقدرناش نبعت كود للمحل ده. كلّمنا واتساب ونحلها معاك.',
  reset_ask_owner: 'ده حساب موظف. صاحب المحل يقدر يديك باسورد جديد من «الموظفين».',
  account_disabled: 'الحساب ده متوقف. كلّمنا واتساب.',
  demo_readonly: 'ده محل تجريبي.',
  otp_wrong: 'الكود مش صح. راجعه.', otp_expired: 'الكود خلص وقته. اطلب كود جديد.', otp_locked: 'محاولات كتير غلط. اطلب كود جديد.',
  too_many_attempts: 'محاولات كتير. استنى شوية وجرّب تاني.', network: 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وحاول تاني.',
};
const say = (x) => SAY[x?.code] || 'حصلت مشكلة. جرّب تاني.';

export default function Forgot() {
  const [name, setName] = useState(() => lastLogin.get());
  const [sent, setSent] = useState(null); // { email, to }
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState({}); // { name | code | password | all }
  useEffect(() => { document.title = 'نسيت الباسورد · Twist'; }, []);
  useEffect(() => { if (wait <= 0) return undefined; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);

  const send = async (e) => {
    e?.preventDefault();
    const who = readLoginName(name);
    if (!who.email) { setErr({ name: who.problem === 'phone' ? 'رقم الموبايل ناقص (11 رقم)' : 'اكتب إيميل المحل أو رقم موبايله' }); return; }
    setBusy(true); setErr({});
    try { const r = await api('/auth/reset/send', { method: 'POST', body: { email: who.email } }); setSent({ email: who.email, to: r.to }); setWait(r.resendIn || 60); setCode(''); } catch (x) {
      if (x.code === 'otp_wait') { setSent((s) => s || { email: who.email, to: '' }); setWait((w) => w || 60); } else setErr({ all: say(x) });
    }
    setBusy(false);
  };
  const save = async (e) => {
    e.preventDefault();
    const l = {}; if (code.length !== 6) l.code = 'اكتب الكود (6 أرقام)'; if (password.trim().length < 8) l.password = '8 حروف أو أكتر';
    setErr(l); if (Object.keys(l).length) return;
    setBusy(true);
    try {
      const r = await api('/auth/reset', { method: 'POST', body: { email: sent.email, code, password } });
      tokenStore.set(r.token); lastLogin.set(r.user.email);
      window.location.assign('/dashboard');
    } catch (x) { setErr(['otp_wrong', 'otp_expired', 'otp_locked'].includes(x.code) ? { code: say(x) } : { all: say(x) }); setBusy(false); }
  };
  const wa = `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(`أهلاً Twist، نسيت باسورد لوحة المحل.${name ? ` الحساب: ${name}.` : ''} محتاج باسورد جديد.`)}`;

  return (
    <AuthShell>
      <h1 className="font-display text-3xl font-bold">نسيت الباسورد؟</h1>
      <p className="mt-2 text-muted">{!sent ? 'هنبعتلك كود على واتساب المحل، وتختار باسورد جديد.' : sent.to ? <>بعتنا كود على واتساب المحل، الرقم اللي آخره <b dir="ltr" className="text-fg">{sent.to}</b></> : 'بعتنالك كود من شوية على واتساب المحل. اكتبه هنا.'}</p>
      {!sent ? (
        <form onSubmit={send} noValidate className="mt-6 space-y-4">
          <Field label="إيميل المحل أو رقم الموبايل" error={err.name}><Input autoFocus type="text" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} dir="ltr" value={name} onChange={(e) => { setName(e.target.value); setErr({}); }} className="text-start" /></Field>
          <Button type="submit" full size="lg" loading={busy} icon={MessageCircle}>ابعتلي الكود</Button>
        </form>
      ) : (
        <form onSubmit={save} noValidate className="mt-6 space-y-4">
          <Field label="الكود" error={err.code}><Input autoFocus dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(latinDigits(e.target.value).replace(/\D/g, '').slice(0, 6))} placeholder="••••••" className="text-center text-2xl font-bold tracking-[0.4em]" /></Field>
          <Field label="الباسورد الجديد" error={err.password} hint="8 حروف أو أكتر"><Input type="password" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className="text-start" /></Field>
          <Button type="submit" full size="lg" loading={busy}>غيّر الباسورد وادخل</Button>
          <div className="flex items-center justify-between text-sm font-semibold">
            <button type="button" onClick={() => { setSent(null); setErr({}); }} className="min-h-10 text-brand">غيّر الحساب</button>
            <button type="button" disabled={wait > 0 || busy} onClick={send} className="min-h-10 text-brand disabled:text-muted">{wait > 0 ? `كود جديد بعد ${wait} ث` : 'ابعت كود جديد'}</button>
          </div>
        </form>
      )}
      {err.all && <p role="alert" className="mt-4 rounded-xl bg-sale/10 px-4 py-3 text-sm font-medium text-sale">{err.all}</p>}
      <a href={wa} target="_blank" rel="noreferrer" className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-secondary px-4 text-sm font-semibold text-brand"><MessageCircle className="h-4 w-4" />{sent ? 'الكود موصلش؟ كلّمنا واتساب' : 'محتاج مساعدة؟ كلّمنا واتساب'}</a>
      <p className="mt-5 text-center text-sm"><Link to="/login" className="font-semibold text-brand hover:underline">ارجع لتسجيل الدخول</Link></p>
    </AuthShell>
  );
}
