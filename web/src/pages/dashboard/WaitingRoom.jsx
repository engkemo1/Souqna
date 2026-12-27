import { useEffect, useState } from 'react';
import { Check, Clock3, LogOut, MessageCircle, PencilLine, RefreshCw, Send, Store, TriangleAlert } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { relativeTime } from '../../lib/format.js';
import { CITIES, KINDS, cityName } from '../../lib/storeJoin.js';
import { SALES_WHATSAPP } from '../../config/contact.js';
import Brand from '../../components/market/Brand.jsx';
import AppAlertsCard from '../../components/dash/AppAlertsCard.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Field, Input, Textarea } from '../../components/ui/Field.jsx';
import { ErrorState, errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';

/*
 * What a shop sees until the Twist team approves it: where the request stands, its details (to complete or fix), and a way to reach us.
 * Nothing can be added from here. It opens the dashboard by itself the moment the shop is approved (see DashboardLayout).
 */

function Steps({ rejected }) {
  const steps = [['الطلب وصلنا', 'done'], [rejected ? 'محتاج تعديل' : 'بنراجعه', rejected ? 'bad' : 'now'], ['محلك يتفعّل', 'next']];
  return (
    <ol className="mt-6 grid grid-cols-3">
      {steps.map(([label, state], i) => (
        <li key={label} aria-current={state === 'now' || state === 'bad' ? 'step' : undefined} className="relative flex flex-col items-center gap-2 text-center">
          {i > 0 && <span aria-hidden className={cx('absolute end-1/2 top-[17px] h-0.5 w-full', i === 1 ? 'bg-[#157337]' : 'bg-line')} />}
          <span className={cx('relative z-[1] grid h-9 w-9 place-items-center rounded-full ring-4 ring-elevated', state === 'done' ? 'bg-[#157337] text-white' : state === 'now' ? 'bg-[#F8620A] text-white' : state === 'bad' ? 'bg-sale text-on-sale' : 'bg-secondary text-muted')}>
            {state === 'done' ? <Check className="h-4 w-4" strokeWidth={3} /> : state === 'now' ? <Clock3 className="h-4 w-4" /> : state === 'bad' ? <TriangleAlert className="h-4 w-4" /> : <Store className="h-4 w-4" />}
          </span>
          <span className={cx('text-[13px] font-semibold', state === 'next' && 'text-muted')}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

function Details({ d }) {
  const rows = [['المحل', d.storeName], ['صاحب المحل', d.owner], ['الموبايل', d.phone], ['بيبيع', d.kind], ['المدينة', cityName(d.city)], ['العنوان', d.address], ['انستجرام أو فيسبوك', d.instagram], ['ملاحظة', d.note]];
  return (
    <dl className="divide-y divide-line">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-4 py-2.5 text-sm">
          <dt className="shrink-0 text-muted">{k}</dt>
          <dd className={cx('min-w-0 break-words text-end font-medium', !v && 'text-muted/80')}><bdi>{v || 'لسه مش مكتوب'}</bdi></dd>
        </div>
      ))}
    </dl>
  );
}

function RequestForm({ d, rejected, onSaved, onCancel }) {
  const { t } = useI18n();
  const [f, setF] = useState({ store_name: d.storeName, kind: d.kind, city: d.city, address: d.address, instagram: d.instagram, note: d.note });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const fe = { ...fieldErrors(t, error), ...(f.store_name.trim().length < 2 ? { store_name: 'اكتب اسم المحل' } : {}) };
  const cities = !f.city || CITIES.some(([v]) => v === f.city) ? CITIES : [[f.city, f.city], ...CITIES];
  const save = async (e) => {
    e.preventDefault();
    if (f.store_name.trim().length < 2) return;
    setBusy(true); setError(null);
    try { onSaved(await api('/owner/application', { method: 'PUT', body: f })); } catch (x) { setError(x); setBusy(false); }
  };
  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="اسم المحل" error={fe.store_name}><Input value={f.store_name} maxLength={60} onChange={set('store_name')} /></Field>
        <Field label="المدينة">
          <select value={f.city} onChange={set('city')} className="h-12 w-full rounded-xl border border-line-strong bg-elevated px-3 text-base">
            {cities.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">بتبيع إيه؟</p>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: f.kind === k ? '' : k })}
              className={cx('min-h-10 rounded-full border px-3.5 text-sm font-medium transition', f.kind === k ? 'border-brand bg-brand text-white' : 'border-line bg-elevated text-fg/80 hover:bg-secondary')}>{k}</button>
          ))}
        </div>
      </div>
      <Field label="العنوان" hint="الشارع وأقرب علامة، عشان نعرف نوصلك"><Input value={f.address} maxLength={200} onChange={set('address')} /></Field>
      <Field label="انستجرام أو فيسبوك المحل"><Input dir="ltr" placeholder="instagram.com/..." value={f.instagram} maxLength={120} onChange={set('instagram')} className="text-start" /></Field>
      <Field label="حاجة تحب نعرفها؟"><Textarea rows={3} value={f.note} maxLength={400} onChange={set('note')} placeholder="عندك كام قطعة تقريبًا، ومواعيد المحل" /></Field>
      {error && !Object.keys(fieldErrors(t, error)).length && <p role="alert" className="rounded-xl bg-sale/10 px-4 py-3 text-sm font-medium text-sale">{errorMessage(t, error)}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy} icon={rejected ? Send : Check}>{rejected ? 'ابعت الطلب تاني' : 'احفظ البيانات'}</Button>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>إلغاء</Button>}
      </div>
    </form>
  );
}

export default function WaitingRoom() {
  const { store, user, logout, refreshSession } = useAuth();
  const { lang } = useI18n();
  const toast = useToast();
  const { data, error, reload } = useApi('/owner/application');
  const [fresh, setFresh] = useState(null);
  const [edit, setEdit] = useState(false);
  const [checking, setChecking] = useState(false);
  const rejected = store.status === 'rejected';
  const d = fresh?.status === store.status ? fresh : data;
  const thin = d && (!d.kind || !d.address);
  const canEdit = !user.staffPerm;
  useEffect(() => { document.title = 'طلب محلك · Twist'; }, []);
  useEffect(() => { reload(); }, [store.status, store.reviewNote]); // eslint-disable-line react-hooks/exhaustive-deps

  const check = async () => {
    setChecking(true);
    const r = await refreshSession();
    setChecking(false);
    if (r?.store?.status === store.status) toast({ title: rejected ? 'الطلب لسه محتاج تعديل' : 'لسه بنراجع الطلب', description: rejected ? 'عدّل البيانات وابعته تاني.' : 'الصفحة دي هتفتح لوحة محلك لوحدها أول ما نوافق.' });
  };
  const saved = async (r) => {
    setFresh(r); setEdit(false);
    toast({ title: rejected ? 'طلبك اتبعت تاني' : 'البيانات اتحفظت', description: rejected ? 'هنراجعه ونبلغك.' : undefined, tone: 'success' });
    await refreshSession();
  };
  const name = d?.storeName || store.name?.ar || '';
  const wa = `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(`أهلاً Twist، بخصوص طلب محل «${name}» (${store.phone || ''}).`)}`;

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-elevated">
        <div className="mx-auto flex h-[68px] max-w-5xl items-center justify-between px-4 sm:px-6">
          <Brand />
          <Button variant="ghost" size="sm" icon={LogOut} onClick={logout}>تسجيل خروج</Button>
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-4 px-4 pb-16 pt-5 sm:px-6 sm:pt-8 lg:grid-cols-[1fr_1.1fr] lg:items-start lg:gap-6">
        <div className="space-y-4">
          <section aria-live="polite" className="rounded-3xl border border-line bg-elevated p-5 sm:p-7">
            <p className="text-sm font-medium text-muted"><bdi>{name}</bdi></p>
            <h1 className="mt-1 text-2xl font-bold sm:text-[28px]">{rejected ? 'طلبك محتاج تعديل بسيط' : 'طلبك وصلنا وبنراجعه'}</h1>
            <p className="mt-2 leading-relaxed text-muted">{rejected ? 'عدّل المطلوب وابعت الطلب تاني، وهنراجعه من جديد.' : 'هنرد عليك خلال ساعات. أول ما نوافق، لوحة محلك هتفتح وتقدر تضيف منتجاتك.'}</p>
            {rejected && store.reviewNote && <p role="alert" className="mt-4 rounded-2xl bg-sale/10 px-4 py-3 text-sm font-semibold leading-relaxed text-sale">رد فريق Twist: {store.reviewNote}</p>}
            <Steps rejected={rejected} />
            {d?.appliedAt && !rejected && <p className="mt-5 text-center text-[13px] text-muted">اتبعت {relativeTime(d.appliedAt, lang)}</p>}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button variant="outline" icon={RefreshCw} loading={checking} onClick={check}>شوف الحالة</Button>
              <Button variant="outline" icon={MessageCircle} href={wa} target="_blank" rel="noreferrer">كلّمنا واتساب</Button>
            </div>
          </section>
          <AppAlertsCard hideWhenDone title="نبلغك أول ما نرد" body="فعّل الإشعارات عشان يوصلك الرد على طلبك، وبعدها كل أوردر جديد، حتى لو الصفحة مقفولة." />
        </div>
        <section className="rounded-3xl border border-line bg-elevated p-5 sm:p-7">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">بيانات الطلب</h2>
            {d && canEdit && !edit && !rejected && <Button size="sm" variant="ghost" icon={PencilLine} onClick={() => setEdit(true)}>{thin ? 'كمّلها' : 'عدّلها'}</Button>}
          </div>
          {error && !d ? <ErrorState error={error} onRetry={reload} /> : !d ? <Skeleton className="h-64 w-full rounded-2xl" /> : (rejected || edit) && canEdit ? (
            <RequestForm key={`${d.status}-${d.times}`} d={d} rejected={rejected} onSaved={saved} onCancel={edit && !rejected ? () => setEdit(false) : null} />
          ) : (
            <>
              {thin && canEdit && <p className="mb-2 rounded-2xl bg-[#FFF1E6] px-4 py-3 text-sm font-medium leading-relaxed text-[#9A3412]">كمّل نوع البضاعة والعنوان عشان نوافق أسرع.</p>}
              <Details d={d} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
