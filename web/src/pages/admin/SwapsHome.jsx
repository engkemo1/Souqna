import { Link } from 'react-router-dom';
import { Repeat2, MessageCircle, ExternalLink } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import { useAdminApi, fmtMoney, fmtNum, fmtDateTime, waLink } from './adminApi.js';

const text = (x) => `أهلاً ${String(x.customer_name || '').split(' ')[0]} 👋 معاك Twist. للأسف «${x.name_ar}» في طلبك ${x.number} خلصت من المحل.\nاختار بديل بنفس مقاسك أو كمّل من غيرها من هنا: ${window.location.origin}/track/${x.track_token}`;

/** «قطع خلصت»: customers who still have to choose a replacement. Only on the home page while somebody is waiting. */
export default function SwapsHome() {
  const { data } = useAdminApi('/orders/swaps', { every: 60000 });
  if (!data?.total) return null;
  const s = data.stats;
  return (
    <Panel className="mb-4" title={<span className="inline-flex items-center gap-2"><Repeat2 className="h-4 w-4 text-brand" />قطع خلصت ومستنية رد العميل</span>}
      subtitle={s.savedOrders > 0 ? `آخر ${fmtNum(s.days)} يوم أنقذنا ${fmtNum(s.savedOrders)} طلب بقيمة ${fmtMoney(s.savedValue)}` : 'ابعت اللينك للعميل واتساب لو ماردّش'}>
      <ul className="no-scrollbar -mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1">
        {data.items.map((x) => (
          <li key={x.id} className="flex w-[230px] shrink-0 snap-start flex-col rounded-2xl border border-line bg-elevated p-3">
            <p className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-bold">{x.customer_name}</span><span className="shrink-0 text-[11px] text-muted">{fmtDateTime(x.created_at)}</span></p>
            <p className="truncate text-[13px] font-medium" title={x.name_ar}>{x.name_ar}{x.size ? ` · ${x.size}` : ''}</p>
            <p className="truncate text-xs text-muted">{x.store_name} · {fmtMoney(x.total)}</p>
            <div className="mt-2 flex items-center gap-2">
              <a href={waLink(x.phone, text(x))} target="_blank" rel="noreferrer" title="ابعت اللينك واتساب" aria-label={`ابعت اللينك واتساب لـ ${x.customer_name}`} className="grid h-9 w-9 place-items-center rounded-full bg-[#25D366] text-white"><MessageCircle className="h-4 w-4" /></a>
              <a href={`/track/${x.track_token}`} target="_blank" rel="noreferrer" title="افتح صفحة العميل واختار معاه بالتليفون" aria-label="افتح صفحة العميل" className="grid h-9 w-9 place-items-center rounded-full border border-line"><ExternalLink className="h-4 w-4" /></a>
              <Link to={`/admin/orders?open=${x.order_id}`} className="ms-auto text-[13px] font-semibold text-brand hover:underline" dir="ltr">#{x.number}</Link>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
