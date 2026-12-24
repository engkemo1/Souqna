import { Link } from 'react-router-dom';
import { ShoppingCart, ArrowLeft } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useAdminApi, fmtMoney, fmtNum } from './adminApi.js';
import { Abandoned } from './VisitorsInsights.jsx';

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
      <Abandoned ab={data} reload={reload} />
    </Panel>
  );
}
