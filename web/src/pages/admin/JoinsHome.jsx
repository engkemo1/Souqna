import { Link } from 'react-router-dom';
import { Store } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import { useAdminApi, fmtNum } from './adminApi.js';
import { JoinButtons, useJoinAnswer, waitedFor } from './joinParts.jsx';

/** Shops waiting for our answer: they cannot add anything until then. Only on the home page while somebody is waiting. */
export default function JoinsHome() {
  const { data, reload } = useAdminApi('/applications?status=pending', { every: 60000 });
  const { answer, sheets } = useJoinAnswer(reload);
  const items = data?.items || [];
  return (
    <>
      {items.length > 0 && (
        <Panel className="mb-4" title={<span className="inline-flex items-center gap-2"><Store className="h-4 w-4 text-brand" />محلات مستنية موافقتك ({fmtNum(data.counts?.pending || items.length)})</span>}
          subtitle="مش بيقدروا يضيفوا حاجة غير لما توافق" action={<Link to="/admin/applications" className="shrink-0 text-[13px] font-semibold text-brand hover:underline">كل الطلبات</Link>}>
          <ul className="no-scrollbar -mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1">
            {items.slice(0, 12).map((a) => (
              <li key={a.id} className="flex w-[270px] shrink-0 snap-start flex-col rounded-2xl border border-line bg-elevated p-3">
                <p className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-bold">{a.name}</span><span className="shrink-0 text-[11px] text-muted">{waitedFor(a.appliedAt)}</span></p>
                <p className="truncate text-[13px]">{a.owner} · <span dir="ltr">{a.phone}</span></p>
                <p className="truncate text-xs text-muted">{[a.kind, a.address].filter(Boolean).join(' · ') || 'من غير تفاصيل'}</p>
                <div className="mt-2 flex items-center gap-1"><JoinButtons a={a} answer={answer} size="sm" /></div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {sheets}
    </>
  );
}
