import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PhoneCall, MessageCircle, Check, ShieldCheck, ArrowLeft } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { TrustBadge, trustText } from '../../components/admin/OrderTrust.jsx';
import { adminApi, useAdminApi, fmtMoney, fmtNum, fmtDateTime, waLink } from './adminApi.js';

const confirmText = (o) => `أهلاً ${String(o.customer_name || '').split(' ')[0]} 👋 معاك Twist. طلبك ${o.number} بإجمالي ${o.total} ج.م جاهز نبدأ فيه.\nأكّده أو عدّل بياناتك من هنا: ${window.location.origin}/track/${o.track_token}`;

function Bars({ title, rows, total }) {
  if (!rows.length) return null;
  return (
    <div>
      <p className="mb-2 text-sm font-bold">{title}</p>
      <ul className="space-y-2">
        {rows.slice(0, 6).map((x) => (
          <li key={x.key}>
            <div className="mb-1 flex justify-between gap-3 text-[13px]"><span className="truncate">{x.label}</span><span className="shrink-0 font-semibold tabular">{fmtNum(x.count)}{x.value > 0 && <span className="font-normal text-muted"> · {fmtMoney(x.value)}</span>}</span></div>
            <div className="h-1.5 rounded-full bg-fg/[0.06]"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(4, (x.count / Math.max(1, total)) * 100)}%` }} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Reasons() {
  const [days, setDays] = useState(30);
  const { data, error, reload } = useAdminApi(`/orders/reasons-report?days=${days}`);
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5">{[[7, '7 أيام'], [30, '30 يوم'], [90, '90 يوم']].map(([d, l]) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`h-9 rounded-full border px-4 text-[13px] font-semibold ${days === d ? 'border-fg bg-fg text-canvas' : 'border-line hover:bg-fg/[0.05]'}`}>{l}</button>)}</div>
      {error && !data ? <p className="text-sm text-red-700">مقدرناش نجيب التقرير. <button type="button" onClick={reload} className="font-bold underline">جرّب تاني</button></p> : !data ? <Skeleton className="h-28 w-full rounded-xl" /> : (
        <>
          <p className="text-sm">اتلغى <b>{fmtNum(data.cancelled)}</b> من {fmtNum(data.orders)} طلب (<b>{fmtNum(data.rate)}٪</b>) بقيمة <b className="text-red-700">{fmtMoney(data.value)}</b>{data.unspecified > 0 && <span className="text-muted"> · {fmtNum(data.unspecified)} من غير سبب مسجّل</span>}</p>
          {data.cancelled > 0 || data.attempts.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-3">
              <Bars title="أسباب الإلغاء" rows={data.reasons} total={data.cancelled} />
              <Bars title="أكتر محلات فيها إلغاء" rows={data.stores} total={data.cancelled} />
              <Bars title="ليه التوصيل فشل" rows={data.attempts} total={data.attempts.reduce((s, x) => s + x.count, 0)} />
            </div>
          ) : <p className="text-sm text-emerald-700">مفيش إلغاء في الفترة دي 👌</p>}
        </>
      )}
    </div>
  );
}

/** «طلبات محتاجة تأكيد»: who to call before the courier goes out, and why orders are lost. Always visible on the admin home. */
export default function ConfirmHome() {
  const toast = useToast();
  const [tab, setTab] = useState('calls');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(0);
  const { data, error, reload } = useAdminApi('/orders/to-confirm', { every: 60000 });
  if (error?.status === 403) return null; // a team member without access to orders
  const confirm = async (o) => {
    setBusy(o.id);
    try { await adminApi(`/orders/${o.id}/buyer-confirm`, { method: 'POST', body: {} }); toast({ title: `اتسجّل إن العميل أكّد ${o.number}` }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(0);
  };
  const items = data ? (all ? data.items : data.items.slice(0, 4)) : [];
  return (
    <Panel className="mb-4"
      title={<span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand" />طلبات محتاجة تأكيد</span>}
      subtitle={data?.total ? `${fmtNum(data.total)} طلب بقيمة ${fmtMoney(data.value)} العميل لسه ماأكدهمش${data.red ? ` · ${fmtNum(data.red)} خطر` : ''}` : 'كلّم العميل قبل ما المندوب يخرج'}
      action={<Link to="/admin/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">كل الطلبات <ArrowLeft className="h-3.5 w-3.5" /></Link>}
    >
      <div className="mb-3 flex gap-1.5">{[['calls', 'كلّمهم'], ['why', 'ليه الطلبات بتضيع؟']].map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`h-9 rounded-full border px-4 text-[13px] font-semibold ${tab === k ? 'border-fg bg-fg text-canvas' : 'border-line hover:bg-fg/[0.05]'}`}>{l}</button>)}</div>
      {tab === 'why' ? <Reasons /> : !data ? (error ? <p className="py-3 text-sm text-red-700">مقدرناش نجيب القائمة ({error.message}). <button type="button" onClick={reload} className="font-bold underline">جرّب تاني</button></p> : <Skeleton className="h-24 w-full rounded-xl" />) : !items.length ? (
        <p className="py-3 text-center text-sm text-emerald-700">كل الطلبات المفتوحة مؤكدة أو من عملاء موثوقين 👌</p>
      ) : (
        <ul className="space-y-3">
          {items.map((o) => (
            <li key={o.id} className={`rounded-2xl border p-3.5 ${o.trust.level === 'red' ? 'border-red-200' : 'border-line'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-bold">{o.customer_name}<TrustBadge trust={o.trust} /></p>
                  <p className="mt-1 text-[12.5px] text-muted"><span dir="ltr">#{o.number}</span> · {o.stores.join('، ')} · {[o.city, fmtDateTime(o.created_at)].filter(Boolean).join(' · ')}</p>
                  <p className="mt-0.5 text-[12.5px] font-medium">{trustText(o.trust)}</p>
                </div>
                <p className="shrink-0 font-bold tabular">{fmtMoney(o.total)}</p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="xs" icon={PhoneCall} href={`tel:${o.phone}`}>اتصل</Button>
                <Button size="xs" variant="outline" icon={MessageCircle} href={waLink(o.phone, confirmText(o))} target="_blank" rel="noreferrer">واتساب بلينك التأكيد</Button>
                <Button size="xs" variant="secondary" icon={Check} loading={busy === o.id} onClick={() => confirm(o)}>كلّمته وأكّد</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {tab === 'calls' && data && !all && data.items.length > 4 && <button type="button" onClick={() => setAll(true)} className="mt-3 h-11 w-full rounded-xl border border-line text-sm font-bold hover:bg-fg/[0.04]">اعرض أكتر ({fmtNum(data.total)})</button>}
    </Panel>
  );
}
