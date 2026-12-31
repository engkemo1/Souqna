import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useI18n } from '../../lib/i18n.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import Button from '../../components/ui/Button.jsx';
import { errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import AuthShell from './AuthShell.jsx';
import { cleanPhone, isEgMobile, typePhone } from '../../lib/phone.js';
import { lastLogin } from '../../lib/ownerLogin.js';

/* Shop sign-up: four boxes, and the request is with the team. The rest (what it sells, where, its page) is asked right after, in three small
   steps on the waiting page (components/dash/JoinForm.jsx), so somebody who stops half way has still sent a request we can call about. */

const DRAFT = 'souqna.join'; // what was typed (never the password), in case the page is closed or reloaded
const draft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT)) || {}; } catch { return {}; } };

export default function Register() {
  const { t } = useI18n();
  const { register, user, store } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => ({ name: '', store_name: '', phone: '', email: '', ...draft(), password: '' }));
  const [byEmail, setByEmail] = useState(!!form.email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [local, setLocal] = useState({});
  useEffect(() => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ name: form.name, store_name: form.store_name, phone: form.phone, email: form.email })); } catch { /* private mode */ } }, [form]);
  if (user && store && !busy) return <Navigate to="/dashboard" replace />;

  const set = (k) => (e) => { setForm({ ...form, [k]: k === 'phone' ? typePhone(e.target.value) : e.target.value }); setLocal(({ [k]: _gone, ...rest }) => rest); };
  const submit = async (e) => {
    e.preventDefault();
    const l = {}; const email = byEmail ? form.email.trim() : '';
    if (form.name.trim().length < 2) l.name = 'اكتب اسمك';
    if (form.store_name.trim().length < 2) l.store_name = 'اكتب اسم المحل';
    if (!isEgMobile(form.phone)) l.phone = t('field.phone_invalid');
    if (byEmail && !/^\S+@\S+\.\S+$/.test(email)) l.email = t('field.email_invalid');
    if (form.password.trim().length < 8) l.password = t('field.password_short');
    setLocal(l); setError(null);
    if (Object.keys(l).length) return;
    setBusy(true);
    try {
      await register({ name: form.name.trim(), store_name: form.store_name.trim(), phone: cleanPhone(form.phone), password: form.password, ...(email ? { email } : {}) });
      try { sessionStorage.removeItem(DRAFT); } catch { /* private mode */ }
      lastLogin.set(email || cleanPhone(form.phone));
      navigate('/dashboard', { replace: true });
    } catch (err) { setError(err); setBusy(false); }
  };
  const fe = { ...fieldErrors(t, error), ...local };
  const known = ['phone_taken', 'email_taken'].some((x) => Object.values(error?.fields || {}).includes(x));

  return (
    <AuthShell>
      <h1 className="font-display text-3xl font-bold">سجّل محلك على Twist</h1>
      <p className="mt-2 text-muted">4 خانات بس وطلبك يوصلنا. مجانًا، ومن غير بطاقة بنكية.</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Field label="اسمك" error={fe.name}><Input autoComplete="name" enterKeyHint="next" value={form.name} maxLength={60} onChange={set('name')} /></Field>
        <Field label="اسم المحل" error={fe.store_name} hint="زي ما الزباين تعرفه"><Input autoComplete="organization" enterKeyHint="next" value={form.store_name} maxLength={60} onChange={set('store_name')} /></Field>
        <Field label="رقم الموبايل (واتساب)" error={fe.phone} hint={byEmail ? 'هنكلمك عليه لو احتجنا حاجة' : 'هتدخل بيه لوحة المحل، وعليه هنكلمك'}><Input type="tel" inputMode="tel" autoComplete="tel" enterKeyHint="next" dir="ltr" placeholder="01xxxxxxxxx" value={form.phone} onChange={set('phone')} className="text-start" /></Field>
        {byEmail && <Field label="الإيميل" error={fe.email} hint="هتدخل بيه لوحة المحل بدل الرقم"><Input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" dir="ltr" value={form.email} onChange={set('email')} className="text-start" /></Field>}
        <Field label="كلمة السر" error={fe.password} hint="8 حروف أو أكتر"><Input type="password" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} dir="ltr" value={form.password} onChange={set('password')} className="text-start" /></Field>
        <button type="button" onClick={() => setByEmail((v) => !v)} className="min-h-10 text-sm font-semibold text-brand hover:underline">{byEmail ? 'أدخل برقم الموبايل أسهل' : 'عايز تدخل بإيميل بدل الرقم؟'}</button>
        {known && <Link to="/login" className="flex min-h-12 items-center justify-center rounded-xl bg-secondary px-4 text-sm font-bold text-brand">عندك حساب قبل كده. ادخل منه</Link>}
        {error && !Object.keys(fieldErrors(t, error)).length && <p role="alert" className="rounded-xl bg-sale/10 px-4 py-3 text-sm font-medium text-sale">{errorMessage(t, error)}</p>}
        <Button type="submit" full size="lg" loading={busy}>ابعت طلب الانضمام</Button>
        <p className="text-center text-[13px] text-muted">هنرد عليك خلال ساعات. أول ما نوافق تضيف منتجاتك.</p>
      </form>
      <p className="mt-6 text-center text-sm text-muted">{t('auth.haveAccount')} <Link to="/login" className="font-semibold text-brand hover:underline">{t('auth.login')}</Link></p>
    </AuthShell>
  );
}
