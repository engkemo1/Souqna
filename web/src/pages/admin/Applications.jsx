import { useState } from 'react';
import { MessageCircle, Phone, MapPin, Package, CheckCircle2, XCircle, Instagram, UserRound } from 'lucide-react';
import { PageHeader, Panel, FilterTabs } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { usePicker, PickAll, PickBar, PickBox } from '../../components/dash/Picker.jsx';
import { adminApi, useAdminApi, fmtDateTime } from './adminApi.js';

/*
 * Admin → طلبات الانضمام.
 * Shops that signed up by themselves. They can already set up their catalogue, but shoppers can't see them
 * until you press «قبول وتفعيل». A rejection needs a short reason, which the shop sees on its dashboard.
 */

const errMsg = (x) => x?.message || 'حصل خطأ';
const wa = (phone) => `https://wa.me/20${String(phone || '').replace(/^0/, '')}?text=${encodeURIComponent('أهلاً، معاك فريق Twist بخصوص طلب انضمام محلك.')}`;

function Card({ a, pick, onDone }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const act = async (kind) => {
    let body = {};
    if (kind === 'reject') {
      const reason = (window.prompt('اكتب سبب الرفض (هيظهر لصاحب المحل):', 'محتاجين بيانات أوضح عن المحل. كلّمنا على واتساب.') || '').trim();
      if (reason.length < 3) return;
      body = { reason };
    } else if (!window.confirm(`تفعيل محل «${a.name}» وإظهاره للزباين؟`)) return;
    setBusy(true);
    try {
      await adminApi(`/applications/${a.id}/${kind}`, { method: 'POST', body });
      toast({ title: kind === 'approve' ? 'اتفعّل المحل وصاحبه اتبلّغ' : 'اترفض الطلب وصاحب المحل اتبلّغ', tone: 'success' });
      onDone();
    } catch (x) { toast({ title: errMsg(x), tone: 'error' }); }
    setBusy(false);
  };
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PickBox pick={pick} id={a.id} label={a.name} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold">{a.name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted"><UserRound className="h-3.5 w-3.5" />{a.owner} · {fmtDateTime(a.appliedAt)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${a.status === 'rejected' ? 'bg-sale/10 text-sale' : 'bg-[#FFF1E6] text-[#B54708]'}`}>{a.status === 'rejected' ? 'مرفوض' : 'في الانتظار'}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        <span className="flex items-center gap-1.5" dir="ltr"><Phone className="h-3.5 w-3.5 text-muted" />{a.phone}</span>
        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-muted" />{a.city}{a.address ? ` · ${a.address}` : ''}</span>
        {a.kind && <span>بيبيع: <b>{a.kind}</b></span>}
        {a.instagram && <span className="flex items-center gap-1.5" dir="ltr"><Instagram className="h-3.5 w-3.5 text-muted" />{a.instagram}</span>}
        <span className="flex items-center gap-1.5"><Package className="h-3.5 w-3.5 text-muted" />{a.products} منتج مضاف</span>
      </div>
      {a.reviewNote && <p className="mt-3 rounded-xl bg-sale/10 px-3 py-2 text-sm text-sale">سبب الرفض: {a.reviewNote}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => act('approve')} loading={busy}><CheckCircle2 className="h-4 w-4" />قبول وتفعيل</Button>
        {a.status !== 'rejected' && <Button variant="danger-ghost" onClick={() => act('reject')} disabled={busy}><XCircle className="h-4 w-4" />رفض</Button>}
        <a href={wa(a.phone)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold text-brand hover:bg-secondary"><MessageCircle className="h-4 w-4" />واتساب</a>
      </div>
    </div>
  );
}

export default function AdminApplications() {
  const [tab, setTab] = useState('pending');
  const { data, error, loading, reload } = useAdminApi(`/applications?status=${tab}`, { every: 30000 });
  const c = data?.counts || {};
  const pick = usePicker(data?.items);
  const actions = [
    { key: 'yes', label: 'قبول وتفعيل', icon: CheckCircle2, variant: 'primary', confirm: 'المحلات دي هتظهر للزباين، وكل صاحب محل هيوصله إشعار.', run: (a) => adminApi(`/applications/${a.id}/approve`, { method: 'POST', body: {} }), done: 'اتفعّلوا وأصحابهم اتبلّغوا' },
    { key: 'no', label: 'رفض', icon: XCircle, danger: true, only: (a) => a.status !== 'rejected', ask: { title: 'سبب الرفض', text: 'محتاجين بيانات أوضح عن المحل. كلّمنا على واتساب.', hint: 'نفس السبب هيظهر لكل المحلات المحددة.' }, run: (a, reason) => adminApi(`/applications/${a.id}/reject`, { method: 'POST', body: { reason } }), done: 'اترفضوا وأصحابهم اتبلّغوا' },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="طلبات الانضمام" subtitle="المحلات اللي سجّلت بنفسها. راجع الطلب وفعّله بضغطة، وصاحب المحل بيوصله إشعار." />
      <FilterTabs value={tab} onChange={setTab} options={[{ value: 'pending', label: `في الانتظار${c.pending ? ` (${c.pending})` : ''}` }, { value: 'rejected', label: `المرفوضة${c.rejected ? ` (${c.rejected})` : ''}` }]} />
      <PickBar pick={pick} actions={actions} onDone={reload} />
      {error ? <ErrorState error={error} onRetry={reload} />
        : loading ? <Skeleton className="h-40 w-full" />
        : !data?.items?.length ? <EmptyState title={tab === 'pending' ? 'مفيش طلبات جديدة' : 'مفيش طلبات مرفوضة'} />
        : <Panel title={`${data.items.length} طلب`}><PickAll pick={pick} /><div className="space-y-3">{data.items.map((a) => <Card key={a.id} a={a} pick={pick} onDone={reload} />)}</div></Panel>}
    </div>
  );
}
