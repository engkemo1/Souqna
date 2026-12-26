import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, Eye, EyeOff, ShoppingBag, Sparkles } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { api } from '../../lib/api.js';
import { Field, Input } from '../../components/ui/Field.jsx';
import Button from '../../components/ui/Button.jsx';
import { errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import AuthShell from './AuthShell.jsx';
import InstallStoreApp from '../../components/auth/InstallStoreApp.jsx';
import { useStoreAppManifest } from '../../lib/pwa.js';
import { readLoginName, safeNext, lastLogin, hasArabic } from '../../lib/ownerLogin.js';

// The demo account only exists on a seeded dev database. On the live site it is not shown (and the old demo shops are gone).
const PLATFORM_WA = '201206928670'; // Twist team WhatsApp (same default as the server's PLATFORM_WA)
const SHOW_DEMO = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO === '1';

export default function Login() {
  useStoreAppManifest();
  const { t, lang } = useI18n();
  const ar = lang === 'ar';
  const { login, user, store, notice } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState(() => ({ email: lastLogin.get(), password: '' }));
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [hint, setHint] = useState({}); // what is missing, told before asking the server

  const submit = async (e, creds = form) => {
    e?.preventDefault();
    const name = readLoginName(creds.email);
    const say = {};
    if (name.problem === 'empty') say.email = ar ? 'اكتب إيميل المحل أو رقم موبايله' : 'Enter the shop email or mobile';
    else if (name.problem === 'phone') say.email = ar ? 'رقم الموبايل ناقص أو مش صحيح (١١ رقم)' : 'The mobile number is not complete (11 digits)';
    else if (name.problem) say.email = ar ? 'الإيميل بيتكتب إنجليزي ومن غير مسافات، زي store-name@twist.com' : 'The email is in English letters with no spaces';
    if (!creds.password) say.password = ar ? 'اكتب كلمة السر' : 'Enter the password';
    setHint(say); setError(null);
    if (Object.keys(say).length) return;
    setBusy(true);
    try {
      await login(name.email, creds.password);
      lastLogin.set(name.email);
      navigate(safeNext(params.get('next')), { replace: true });
    } catch (err) {
      setError(err);
      if (name.phone && err?.status === 401) setHint({ email: ar ? 'مفيش محل بالرقم والباسورد دول. لو إنت عميل، ادخل من «حسابي» فوق.' : 'No shop with this number and password. Shoppers: use «My account» above.' });
      setBusy(false);
    }
  };
  const [waUrl, setWaUrl] = useState('');
  const forgot = async () => {
    const email = readLoginName(form.email).email || '';
    const hasEmail = !!email;
    const text = `أهلاً Twist، نسيت باسورد لوحة المحل.${hasEmail ? ` الإيميل: ${email}.` : ''} محتاج لينك باسورد جديد.`;
    let url = `https://wa.me/${PLATFORM_WA}?text=${encodeURIComponent(text)}`;
    if (hasEmail) { try { const r = await api('/auth/forgot', { method: 'POST', body: { email } }); if (r?.wa) url = r.wa; } catch { /* the plain WhatsApp link below still works */ } }
    setError(null);
    setWaUrl(url);
    window.location.href = url; // a normal navigation: pop-ups opened after an await are blocked on phones
  };
  const demo = () => { const c = { email: 'ahmed@banhalook.app', password: 'demo1234' }; setForm(c); submit(null, c); };

  useEffect(() => { if (SHOW_DEMO && params.get('demo') === '1' && !user) demo(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (user && store && !busy) return <Navigate to={safeNext(params.get('next'))} replace />;
  const fe = { ...fieldErrors(t, error), ...hint };

  return (
    <AuthShell>
      <h1 className="font-display text-3xl font-bold">{t('auth.loginTitle')}</h1>
      <p className="mt-2 text-muted">{t('auth.loginBody')}</p>

      {SHOW_DEMO && (
      <button type="button" onClick={demo} disabled={busy}
        className="group mt-8 flex w-full items-center gap-4 rounded-2xl border border-dashed border-primary/40 bg-secondary p-4 text-start transition hover:border-primary active:scale-[.99] disabled:opacity-60">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-on-primary"><Sparkles className="h-5 w-5" /></span>
        <span><span className="block font-semibold text-brand">{t('auth.demo')}</span><span className="block text-sm text-muted">{t('auth.demoHint')}</span></span>
      </button>
      )}

      {/* shoppers land here from «دخول المحلات» looking for their own account: 1 visitor in 20 ended the visit on this page */}
      <Link to="/account" className="mt-6 flex items-center gap-3 rounded-2xl border border-line bg-secondary px-4 py-3.5 transition hover:border-fg/30">
        <ShoppingBag className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{ar ? 'إنت عميل وعايز تشوف طلباتك؟' : 'A shopper looking for your orders?'}</span><span className="block text-[13px] text-muted">{ar ? 'ادخل من «حسابي» برقم موبايلك' : 'Open «My account» with your mobile number'}</span></span>
        <ChevronLeft className="h-4 w-4 shrink-0 text-muted ltr:rotate-180" aria-hidden="true" />
      </Link>
      <p className="mb-4 mt-7 text-sm font-semibold">{ar ? 'دخول أصحاب المحلات' : 'Shop owners'}</p>
      {notice && !error && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">{errorMessage(t, { code: notice })}</p>}

      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label={ar ? 'إيميل المحل أو رقم الموبايل' : 'Shop email or mobile'} error={fe.email} hint={ar ? 'لو إيميلك على تويست، اكتب الاسم اللي قبل ⁦@twist.com⁩ بس' : 'For a @twist.com email the name before @ is enough'}><Input type="text" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} dir="ltr" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setHint(({ email: _gone, ...rest }) => rest); }} placeholder="store-name@twist.com" className="text-start" /></Field>
        <Field label={t('auth.password')} error={fe.password} hint={hasArabic(form.password) ? (ar ? 'الكيبورد عربي. غيّره لإنجليزي لو كلمة السر إنجليزي.' : 'Your keyboard is in Arabic.') : caps ? (ar ? 'زرار Caps Lock شغال' : 'Caps Lock is on') : undefined}>
          <div dir="ltr" className="relative">
            <Input reveal={false} onKeyUp={(e) => setCaps(!!e.getModifierState?.('CapsLock'))} type={show ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} dir="ltr" value={form.password} onChange={(e) => { setForm({ ...form, password: e.target.value }); setHint(({ password: _gone, ...rest }) => rest); }} className="pe-12 text-start" />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={t('auth.showPassword')} className="absolute end-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-fg">{show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
          </div>
        </Field>
        {error && !Object.keys(fe).length && <p role="alert" className="rounded-xl bg-sale/10 px-4 py-3 text-sm font-medium text-sale">{errorMessage(t, error)}</p>}
        <Button type="submit" full size="lg" loading={busy}>{t('auth.signIn')}</Button>
        <button type="button" onClick={forgot} className="w-full text-center text-sm font-medium text-brand hover:underline">نسيت الباسورد؟ كلّم Twist على واتساب</button>
        {waUrl && <a href={waUrl} target="_blank" rel="noopener noreferrer" className="block w-full rounded-xl bg-secondary px-4 py-3 text-center text-sm font-semibold text-brand">لو واتساب مفتحش، اضغط هنا لفتحه</a>}
      </form>
      <p className="mt-6 text-center text-sm text-muted">معندكش محل على Twist؟ <Link to="/register" className="font-semibold text-brand hover:underline">افتح محلك مجاناً</Link></p>
      <InstallStoreApp className="mt-8" />
      <p className="mt-8 text-center text-sm text-muted">{t('app.name')} · {t('app.tagline')}</p>
    </AuthShell>
  );
}
