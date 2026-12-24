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

/** «سلات متروكة»: the newest left carts right on the admin home, with the one-tap offer / WhatsApp follow-up. */
export default function AbandonedHome() {
  const { data, loading, reload } = useAdminApi('/visitors/abandoned?range=7d&limit=5', { every: 60000 });
  if (loading && !data) return <Skeleton className="mb-4 h-40 w-full rounded-2xl" />;
  if (!data || !data.total) return null;
  const pct = data.total ? Math.round((data.reachable / data.total) * 100) : 0;
  return (
    <Panel
      className="mb-4"
      title={<span className="inline-flex items-center gap-2"><ShoppingCart className="h-4 w-4 text-amber-600" />سلات متروكة محتاجة متابعة</span>}
      subtitle={`${fmtNum(data.total)} زائر سابوا سلات بقيمة ${fmtMoney(data.value)} آخر 7 أيام · ${fmtNum(data.reachable)} (${fmtNum(pct)}٪) نقدر نكلمهم`}
      action={<Link to="/admin/visitors" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">كل الزوار <ArrowLeft className="h-3.5 w-3.5" /></Link>}
    >
      <RecoveryLine />
      <Abandoned ab={data} reload={reload} />
    </Panel>
  );
}
