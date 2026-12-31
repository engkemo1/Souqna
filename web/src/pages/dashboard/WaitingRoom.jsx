import { useEffect, useState } from 'react';
import { Check, Clock3, LogOut, MessageCircle, PencilLine, RefreshCw, Store, TriangleAlert } from 'lucide-react';
import { useAuth } from '../../lib/auth.jsx';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { relativeTime } from '../../lib/format.js';
import { PIECES, SELLS_FROM, cityName, hoursText, nameOf } from '../../lib/storeJoin.js';
import { SALES_WHATSAPP } from '../../config/contact.js';
import Brand from '../../components/market/Brand.jsx';
import AppAlertsCard from '../../components/dash/AppAlertsCard.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import JoinForm from '../../components/dash/JoinForm.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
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
  const rows = [['المحل', d.storeName], ['صاحب المحل', d.owner], ['بتدخل بـ', d.login], ['الموبايل', d.phone], ['بيبيع', d.kind], ['عدد القطع', nameOf(PIECES, d.pieces)], ['بيبيع من', nameOf(SELLS_FROM, d.sellsFrom)], ['المدينة', cityName(d.city)],
    ...(d.sellsFrom === 'online' ? [] : [['العنوان', d.address]]), ...(d.sellsFrom === 'street' ? [...(d.mapUrl ? [['الخريطة', 'المكان متحدد']] : []), ...(d.hours ? [['المواعيد', hoursText(d.hours)]] : [])] : []),
    ...(d.instagram || d.sellsFrom === 'online' ? [['صفحة المحل', d.instagram]] : []), ...(d.phone2 ? [['رقم تاني', d.phone2]] : []), ...(d.note ? [['ملاحظة', d.note]] : [])];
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

export default function WaitingRoom() {
  const { store, user, logout, refreshSession } = useAuth();
  const { lang } = useI18n();
  const toast = useToast();
  const { data, error, reload } = useApi('/owner/application');
  const [fresh, setFresh] = useState(null);
  const [edit, setEdit] = useState(false);
  const [later, setLater] = useState(false);
  const [checking, setChecking] = useState(false);
  const rejected = store.status === 'rejected';
  const d = fresh?.status === store.status ? fresh : data;
  const canEdit = !user.staffPerm;
  const missing = d?.missing || [];
  const steps = canEdit && !rejected && !edit && !later && missing.length > 0; // just signed up, or left it for later: two small steps
  const editing = canEdit && (rejected || edit);
  useEffect(() => { document.title = 'طلب محلك · Twist'; }, []);
  useEffect(() => { reload(); }, [store.status, store.reviewNote]); // eslint-disable-line react-hooks/exhaustive-deps

  const check = async () => {
    setChecking(true);
    const r = await refreshSession();
    setChecking(false);
    if (r?.store?.status === store.status) toast({ title: rejected ? 'الطلب لسه محتاج تعديل' : 'لسه بنراجع الطلب', description: rejected ? 'عدّل البيانات وابعته تاني.' : 'الصفحة دي هتفتح لوحة محلك لوحدها أول ما نوافق.' });
  };
  const saved = async (r) => {
    setFresh(r); setEdit(false); setLater(true);
    toast({ title: rejected ? 'طلبك اتبعت تاني' : r.missing.length ? 'البيانات اتحفظت' : 'تمام، بياناتك كاملة', description: rejected || !r.missing.length ? 'هنراجعه ونبلغك.' : undefined, tone: 'success' });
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
        <section className={cx('rounded-3xl border border-line bg-elevated p-5 sm:p-7', (steps || editing) && 'order-first lg:order-none')}>
          {steps && <p className="mb-4 rounded-2xl bg-[#EAF7EF] px-4 py-3 text-sm font-semibold leading-relaxed text-[#115E2D]">طلبك وصلنا. سؤالين كمان ونوافق أسرع.</p>}
          {!steps && <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">بيانات الطلب</h2>
            {d && canEdit && !edit && !rejected && <Button size="sm" variant="ghost" icon={PencilLine} onClick={() => (missing.length ? setLater(false) : setEdit(true))}>{missing.length ? 'كمّلها' : 'عدّلها'}</Button>}
          </div>}
          {error && !d ? <ErrorState error={error} onRetry={reload} /> : !d ? <Skeleton className="h-64 w-full rounded-2xl" /> : steps ? (
            <JoinForm steps d={d} onSaved={saved} onCancel={() => { setLater(true); setFresh(null); reload(); }} />
          ) : editing ? (
            <JoinForm key={`${d.status}-${d.times}`} d={d} rejected={rejected} onSaved={saved} onCancel={edit && !rejected ? () => setEdit(false) : null} />
          ) : (
            <>
              {missing.length > 0 && canEdit && <p className="mb-2 rounded-2xl bg-[#FFF1E6] px-4 py-3 text-sm font-medium leading-relaxed text-[#9A3412]">ناقص: {missing.map((m) => m.label).join('، ')}. كمّلهم عشان نوافق أسرع.</p>}
              <Details d={d} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
