import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import Button from '../../components/ui/Button.jsx';
import { errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import AuthShell from './AuthShell.jsx';
import { typePhone } from '../../lib/phone.js';

/* Shop sign-up: one short screen (name, shop name, phone, password). The shop opens straight away, but stays hidden from
   shoppers until the Twist team approves it (usually within a few hours). */

const KINDS = ['ملابس حريمي', 'ملابس رجالي', 'ملابس أطفال', 'أحذية', 'شنط وإكسسوار', 'عبايات وحجاب', 'تجميل', 'غير كده'];
const CITIES = [['Banha', 'بنها'], ['طوخ', 'طوخ'], ['قليوب', 'قليوب'], ['شبرا الخيمة', 'شبرا الخيمة'], ['القاهرة', 'القاهرة'], ['أخرى', 'مدينة تانية']];

export default function Register() {
  const { t } = useI18n();
  const { register, user, store } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', store_name: '', phone: '', password: '', city: 'Banha', kind: '', instagram: '', email: '' });
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [local, setLocal] = useState({});
  if (user && store && !busy) return <Navigate to="/dashboard" replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    const l = {};
    if (form.name.trim().length < 2) l.name = t('field.required');
    if (form.store_name.trim().length < 2) l.store_name = t('field.required');
    if (!/^01[0125][0-9]{8}$/.test(form.phone)) l.phone = t('field.phone_invalid');
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) l.email = t('field.email_invalid');
    if (form.password.trim().length < 8) l.password = t('field.password_short');
    setLocal(l);
    if (Object.keys(l).length) { if (l.email) setMore(true); return; }
    setBusy(true);
    setError(null);
    try {
      const body = { ...form };
      Object.keys(body).forEach((k) => { if (body[k] === '') delete body[k]; });
      await register(body);
      navigate('/dashboard', { replace: true });
    } catch (err) { setError(err); setBusy(false); }
  };
  const fe = { ...fieldErrors(t, error), ...local };

  return (
    <AuthShell>
      <h1 className="font-display text-3xl font-bold">افتح محلك على Twist</h1>
      <p className="mt-2 text-muted">دقيقتين وتبقى جاهز. مجاناً، ومن غير بطاقة ائتمان.</p>
      <ul className="mt-4 grid gap-1.5 text-sm text-muted">
        {['تدخل لوحة محلك فوراً وتضيف منتجاتك', 'فريقنا بيراجع الطلب ويفعّل محلك خلال ساعات', 'أول ما يتفعّل يوصلك إشعار والزباين يشوفوك'].map((x) => (
          <li key={x} className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-brand" />{x}</li>
        ))}
      </ul>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="اسمك" error={fe.name}><Input autoComplete="name" value={form.name} onChange={set('name')} /></Field>
          <Field label="اسم المحل" error={fe.store_name}><Input value={form.store_name} onChange={set('store_name')} /></Field>
        </div>
        <Field label="رقم الموبايل (واتساب)" error={fe.phone} hint="هتدخل بيه لوحة المحل، وعليه هنكلمك لو احتجنا حاجة"><Input type="tel" inputMode="numeric" autoComplete="tel" dir="ltr" placeholder="01xxxxxxxxx" value={form.phone} onChange={(e) => setForm({ ...form, phone: typePhone(e.target.value).replace(/\D/g, '').slice(0, 14) })} className="text-start" /></Field>
        <Field label="كلمة السر" error={fe.password} hint={t('field.password_short')}><Input type="password" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} dir="ltr" value={form.password} onChange={set('password')} className="text-start" /></Field>

        <div>
          <p className="mb-2 text-sm font-medium">بتبيع إيه؟ <span className="text-muted">(اختياري)</span></p>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button key={k} type="button" onClick={() => setForm({ ...form, kind: form.kind === k ? '' : k })}
                className={`rounded-full border px-3.5 py-2 text-sm font-medium transition ${form.kind === k ? 'border-brand bg-brand text-white' : 'border-line bg-white text-fg/80 hover:bg-secondary'}`}>{k}</button>
            ))}
          </div>
        </div>

        <button type="button" onClick={() => setMore((v) => !v)} className="text-sm font-semibold text-brand hover:underline">{more ? 'اخفي التفاصيل' : 'ضيف تفاصيل أكتر (اختياري)'}</button>
        {more && (
          <div className="space-y-4 rounded-2xl border border-line bg-surface p-4">
            <Field label="المدينة">
              <select value={form.city} onChange={set('city')} className="h-12 w-full rounded-xl border border-line bg-white px-3 text-base">
                {CITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="انستجرام أو فيسبوك المحل"><Input dir="ltr" placeholder="instagram.com/..." value={form.instagram} onChange={set('instagram')} className="text-start" /></Field>
            <Field label="الإيميل" error={fe.email} hint="لو سبته فاضي هتدخل برقم الموبايل"><Input type="email" autoComplete="email" dir="ltr" value={form.email} onChange={set('email')} className="text-start" /></Field>
          </div>
        )}

        {error && !Object.keys(fieldErrors(t, error)).length && <p role="alert" className="rounded-xl bg-sale/10 px-4 py-3 text-sm font-medium text-sale">{errorMessage(t, error)}</p>}
        <Button type="submit" full size="lg" loading={busy}>افتح محلي</Button>
        <p className="text-center text-xs text-muted">بالضغط على الزر انت بتوافق إن بيانات محلك تتراجع من فريق Twist قبل ظهوره للزباين.</p>
      </form>
      <p className="mt-6 text-center text-sm text-muted">{t('auth.haveAccount')} <Link to="/login" className="font-semibold text-brand hover:underline">{t('auth.login')}</Link></p>
    </AuthShell>
  );
}
