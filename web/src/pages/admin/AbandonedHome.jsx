import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, ArrowLeft } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useAdminApi, fmtMoney, fmtNum } from './adminApi.js';
import { Abandoned } from './VisitorsInsights.jsx';

const KIND = { percentage: 'خصم نسبة', fixed: 'خصم مبلغ', free_shipping: 'شحن مجاني', none: 'رسالة بس' };

/** How the come-back offers did in the last 30 days: sent, who came back and bought, the money, and which kind works. */
function RecoveryLine() {
  const { data } = useAdminApi('/visitors/recovery-stats?days=30', { every: 300000 });
  if (!data || !data.sent) return null;
  const best = Object.entries(data.by_kind || {}).filter(([k, v]) => k !== 'none' && v.sent >= 2).sort((a, b) => b[1].used / b[1].sent - a[1].used / a[1].sent)[0];
  return (
    <div className="mb-3 rounded-xl bg-emerald-50 p-3 text-[13px] text-emerald-900">
      <b>آخر 30 يوم:</b> بعتنا {fmtNum(data.sent)} عرض · {fmtNum(data.used)} رجعوا واشتروا{data.rate != null ? ` (${fmtNum(data.rate)}٪ من اللي ليهم كود)` : ''} · إيراد راجع <b>{fmtMoney(data.revenue)}</b>
      {best && <span> · الأنجح: {KIND[best[0]] || best[0]} ({fmtNum(Math.round((best[1].used / best[1].sent) * 100))}٪)</span>}
      {data.followups > 0 && <span> · {fmtNum(data.followups)} متابعة تانية</span>}
    </div>
  );
}

const RANGES = [['today', 'النهاردة'], ['7d', '7 أيام'], ['30d', '30 يوم']];

/** «سلات متروكة»: always on the admin home (also when empty or failing, so it never just disappears), refreshed every minute. */
export default function AbandonedHome() {
  const [range, setRange] = useState('7d');
  const [all, setAll] = useState(false);
  const { data, error, loading, reload } = useAdminApi(`/visitors/abandoned?range=${range}&limit=${all ? 40 : 5}`, { every: 60000 });
  if (error?.status === 403) return null; // a team member without access to visitors
  if (loading && !data) return <Skeleton className="mb-4 h-40 w-full rounded-2xl" />;
  const pct = data?.total ? Math.round((data.reachable / data.total) * 100) : 0;
  return (
    <Panel
      className="mb-4"
      title={<span className="inline-flex items-center gap-2"><ShoppingCart className="h-4 w-4 text-amber-600" />سلات متروكة محتاجة متابعة</span>}
      subtitle={data ? `${fmtNum(data.reachable)} من ${fmtNum(data.total)} (${fmtNum(pct)}٪) نقدر نكلمهم · بيتحدّث لوحده كل دقيقة` : undefined}
      action={<Link to="/admin/visitors" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">كل الزوار <ArrowLeft className="h-3.5 w-3.5" /></Link>}
    >
      <RecoveryLine />
      <div className="mb-3 flex gap-1.5">
        {RANGES.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={range === id} onClick={() => { setRange(id); setAll(false); }} className={`h-9 rounded-full border px-4 text-[13px] font-semibold ${range === id ? 'border-fg bg-fg text-canvas' : 'border-line hover:bg-fg/[0.05]'}`}>{label}</button>
        ))}
      </div>
      {!data ? (
        <p className="py-4 text-center text-sm text-red-700">مقدرناش نجيب السلات ({error?.message || 'خطأ'}). <button type="button" onClick={reload} className="font-bold underline">جرّب تاني</button></p>
      ) : <Abandoned ab={data} reload={reload} />}
      {data && !all && data.total > data.items.length && <button type="button" onClick={() => setAll(true)} className="mt-3 h-11 w-full rounded-xl border border-line text-sm font-bold hover:bg-fg/[0.04]">اعرض أكتر ({fmtNum(data.total)})</button>}
    </Panel>
  );
}
