import { useState } from 'react';
import { MessageCircle, Phone, MapPin, Package, CheckCircle2, XCircle, Instagram, UserRound, LogIn, RotateCcw } from 'lucide-react';
import { PageHeader, Panel, FilterTabs } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { usePicker, PickAll, PickBar, PickBox } from '../../components/dash/Picker.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { PIECES, SELLS_FROM, cityName, hoursText, nameOf } from '../../lib/storeJoin.js';
import { tokenStore } from '../../lib/api.js';
import { adminApi, useAdminApi, fmtDateTime, fmtNum, waLink } from './adminApi.js';
import { JoinButtons, REASONS, useJoinAnswer, waitedFor } from './joinParts.jsx';

/*
 * Admin → طلبات الانضمام.
 * Shops that signed up by themselves. Until you approve one, shoppers can't see it and its owner can't add anything:
 * he only sees his request. «محتاج تعديل» needs a short reason; he fixes the request and sends it again.
 */

const pageLink = (v) => { const s = String(v || '').trim(); return /^https?:\/\//i.test(s) ? s : /^[\w.-]+\.[a-z]{2,}\//i.test(s) ? `https://${s}` : /^@?[\w.]+$/.test(s) ? `https://instagram.com/${s.replace('@', '')}` : null; };

function Card({ a, pick, answer }) {
  const toast = useToast();
  const page = pageLink(a.instagram);
  const missing = (a.missing || []).map((m) => m.label);
  const enter = async () => {
    try { const { token } = await adminApi(`/stores/${a.slug}/login-as`, { method: 'POST', body: {} }); tokenStore.set(token); window.open('/dashboard', '_blank'); } catch (x) { toast({ title: x?.message || 'حصل خطأ', tone: 'error' }); }
  };
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-elevated p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PickBox pick={pick} id={a.id} label={a.name} />
        {a.logo && <SmartImage media={a.logo} alt="" ratio="1 / 1" sizes="48px" className="h-12 w-12 shrink-0 rounded-xl border border-line" />}
        <div className="min-w-0 flex-1">
          <p className="break-words text-lg font-bold">{a.name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted" title={fmtDateTime(a.appliedAt)}><UserRound className="h-3.5 w-3.5 shrink-0" />{a.owner} · {waitedFor(a.appliedAt)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${a.status === 'rejected' ? 'bg-sale/10 text-sale' : 'bg-[#FFF1E6] text-[#B54708]'}`}>{a.status === 'rejected' ? 'مستنيين تعديله' : 'مستني ردك'}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        <a href={`tel:${a.phone}`} className="flex items-center gap-1.5 hover:underline" dir="ltr"><Phone className="h-3.5 w-3.5 text-muted" />{a.phone}</a>
        <span className="flex min-w-0 items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0 text-muted" /><span className="break-words">{[cityName(a.city), a.address].filter(Boolean).join(' · ')}</span></span>
        {a.phone2 && <a href={`tel:${a.phone2}`} className="flex items-center gap-1.5 hover:underline" dir="ltr"><Phone className="h-3.5 w-3.5 text-muted" />{a.phone2}</a>}
        {a.mapUrl && <a href={a.mapUrl} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">افتح الخريطة</a>}
        {a.kind && <span>بيبيع: <b>{a.kind}</b></span>}
        {a.sellsFrom && <span>من: <b>{nameOf(SELLS_FROM, a.sellsFrom)}</b></span>}
        {a.pieces && <span>القطع: <b>{nameOf(PIECES, a.pieces)}</b></span>}
        {a.hours && <span>{hoursText(a.hours)}</span>}
        {a.instagram && <span className="flex min-w-0 items-center gap-1.5" dir="ltr"><Instagram className="h-3.5 w-3.5 shrink-0 text-muted" />{page ? <a href={page} target="_blank" rel="noreferrer" className="break-all text-brand hover:underline">{a.instagram}</a> : <span className="break-all">{a.instagram}</span>}</span>}
        {a.products > 0 && <span className="flex items-center gap-1.5"><Package className="h-3.5 w-3.5 text-muted" />{fmtNum(a.products)} منتج مضاف قبل كده</span>}
      </div>
      {a.note && <p className="mt-3 break-words rounded-xl bg-surface px-3 py-2 text-sm">«{a.note}»</p>}
      {a.status === 'pending' && a.times > 1 && <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#FFF1E6] px-3 py-2 text-sm text-[#9A3412]"><RotateCcw className="mt-0.5 h-4 w-4 shrink-0" />عدّل وبعت تاني{a.lastReason ? `. كنت طلبت: ${a.lastReason}` : ''}</p>}
      {a.reviewNote && <p className="mt-3 rounded-xl bg-sale/10 px-3 py-2 text-sm text-sale">طلبت منه: {a.reviewNote}</p>}
      <p className={`mt-3 text-[13px] ${missing.length ? 'text-muted' : 'font-semibold text-[#157337]'}`}>{missing.length ? `ناقص: ${missing.join('، ')}` : 'بياناته كاملة'}</p>
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <JoinButtons a={a} answer={answer} />
        <Button variant="ghost" icon={MessageCircle} href={waLink(a.phone, `أهلاً ${String(a.owner || '').split(' ')[0]}، معاك فريق Twist بخصوص طلب انضمام محل «${a.name}».${missing.length ? ` محتاجين نعرف: ${missing.join('، ')}.` : ''}`)} target="_blank" rel="noreferrer">واتساب</Button>
        <Button variant="ghost" icon={LogIn} onClick={enter} title="تقدر تجهّز المحل قبل ما توافق عليه">ادخل لوحته</Button>
      </div>
    </div>
  );
}

export default function AdminApplications() {
  const [tab, setTab] = useState('pending');
  const { data, error, loading, reload } = useAdminApi(`/applications?status=${tab}`, { every: 30000 });
  const c = data?.counts || {};
  const pick = usePicker(data?.items);
  const { answer, sheets } = useJoinAnswer(reload);
  const actions = [
    { key: 'yes', label: 'وافق عليهم', icon: CheckCircle2, variant: 'primary', confirm: 'المحلات دي هتقدر تضيف منتجات وهتظهر للزباين، وكل صاحب محل هيوصله إشعار.', run: (a) => adminApi(`/applications/${a.id}/approve`, { method: 'POST', body: {} }), done: 'اتفعّلوا وأصحابهم اتبلّغوا' },
    { key: 'no', label: 'محتاج تعديل', icon: XCircle, danger: true, only: (a) => a.status !== 'rejected', ask: { title: 'إيه اللي محتاج يتعدّل؟', text: REASONS[0], hint: 'نفس الكلام هيظهر لكل المحلات المحددة.' }, run: (a, reason) => adminApi(`/applications/${a.id}/reject`, { method: 'POST', body: { reason } }), done: 'الرد وصل لأصحابهم' },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="طلبات الانضمام" subtitle="المحلات اللي سجّلت بنفسها. مش بيقدروا يضيفوا أي حاجة غير لما توافق عليهم." />
      <FilterTabs value={tab} onChange={setTab} options={[{ value: 'pending', label: `مستنية ردك${c.pending ? ` (${fmtNum(c.pending)})` : ''}` }, { value: 'rejected', label: `مستنيين تعديلها${c.rejected ? ` (${fmtNum(c.rejected)})` : ''}` }]} />
      <PickBar pick={pick} actions={actions} onDone={reload} />
      {error ? <ErrorState error={error} onRetry={reload} />
        : loading ? <Skeleton className="h-40 w-full" />
        : !data?.items?.length ? <EmptyState title={tab === 'pending' ? 'مفيش طلبات جديدة' : 'مفيش طلبات مستنية تعديل'} />
        : <Panel title={`${fmtNum(data.items.length)} طلب`}><PickAll pick={pick} /><div className="grid gap-3 xl:grid-cols-2">{data.items.map((a) => <Card key={a.id} a={a} pick={pick} answer={answer} />)}</div></Panel>}
      {sheets}
    </div>
  );
}
