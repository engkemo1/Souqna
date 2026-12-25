import { Panel } from '../../components/dash/Kit.jsx';
import { fmtNum } from './adminApi.js';
import { SOURCE_AR, DEVICE_AR, groupNetErrors, hintOf, pageLabel, stamp } from './visitorParts.jsx';

/** What people searched for, what broke, where they came from and where they left, for the chosen period. Tap a line to see those visitors. */
export default function VisitorSummary({ st, onPick }) {
  return (
    <div className="mb-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="بيدوّروا على إيه؟" subtitle="الأحمر: ملقوش نتيجة — فرصة تضيف المنتج ده">
              {!st.topSearches.length ? <p className="py-4 text-center text-sm text-muted">مفيش عمليات بحث لسه.</p> : (
                <ul className="divide-y divide-line">
                  {st.topSearches.map((x) => (
                    <li key={x.term}><button type="button" onClick={() => { onPick({ q: x.term }); }} className="flex w-full items-center justify-between gap-3 py-2.5 text-start">
                      <span className={`min-w-0 truncate font-medium ${x.results === 0 ? 'text-red-700' : ''}`}>{x.term}</span>
                      <span className="shrink-0 text-xs text-muted">{fmtNum(x.visitors)} زائر · {x.results === 0 ? <b className="text-red-700">مفيش نتايج</b> : `${fmtNum(x.results)} نتيجة`}</span>
                    </button></li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="المشاكل اللي حصلت" subtitle="الأكتر تكراراً أولاً">
              {!st.topErrors.length ? <p className="py-4 text-center text-sm text-emerald-700">ولا مشكلة اتسجلت في الفترة دي 👌</p> : (
                <ul className="divide-y divide-line">
                  {groupNetErrors(st.topErrors).map((x) => (
                    <li key={x.label + x.type} className="py-2.5">
                      <p className="break-words text-[13px] font-medium text-red-800" dir="auto">{x.label}</p>
                      <p className="text-xs text-muted">{fmtNum(x.visitors)} زائر · {fmtNum(x.times)} مرة · آخرها {stamp(x.last_at)}{(x.hint || hintOf(x.label)) ? ` — ${x.hint || hintOf(x.label)}` : ''}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="دخلوا الموقع منين؟" subtitle="واتساب، إنستجرام، فيسبوك، جوجل... (اضغط على مصدر تشوف زواره)">
              {!st.sources?.length ? <p className="py-4 text-center text-sm text-muted">لسه مفيش بيانات.</p> : (
                <ul className="divide-y divide-line">
                  {st.sources.map((x) => { const tot = st.sources.reduce((a, b) => a + b.n, 0) || 1; return (
                    <li key={x.source}><button type="button" onClick={() => { onPick({ source: x.source }); }} className="block w-full py-2.5 text-start">
                      <span className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{SOURCE_AR[x.source] || x.source}</span><span className="text-xs text-muted tabular">{fmtNum(x.n)} زيارة · {fmtNum(Math.round((x.n / tot) * 100))}٪</span></span>
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-fg/[0.07]"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(3, (x.n / tot) * 100)}%` }} /></span>
                    </button></li>); })}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted">عشان المصدر يبقى دقيق، حط في اللينكات اللي بتنشرها <b dir="ltr">?src=whatsapp</b> أو <b dir="ltr">?src=instagram</b> (وللحملات <b dir="ltr">&camp=اسم</b>).</p>
            </Panel>
            <Panel title="بيسيبوا الموقع فين؟" subtitle="آخر صفحة كانوا فيها (من غير ما يطلبوا)">
              {!st.topExits.length ? <p className="py-4 text-center text-sm text-muted">لسه مفيش بيانات.</p> : (
                <ul className="divide-y divide-line">
                  {st.topExits.map((x) => <li key={x.path} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0 truncate text-sm font-medium">{pageLabel(x.path)}</span><span className="shrink-0 text-xs text-muted tabular">{fmtNum(x.n)}</span></li>)}
                </ul>
              )}
            </Panel>
            <Panel title="جايين منين؟" subtitle="«مؤكد» = المنطقة اللي العميل كتبها في الدفع. الباقي تقريبي من الإنترنت.">
              {!st.places.length ? <p className="py-4 text-center text-sm text-muted">لسه مفيش بيانات.</p> : (
                <ul className="divide-y divide-line">
                  {st.places.map((x) => <li key={x.place + x.region}><button type="button" onClick={() => { onPick({ q: x.place }); }} className="flex w-full items-center justify-between gap-3 py-2.5 text-start"><span className="min-w-0 truncate text-sm font-medium">{x.place}{x.region && x.region !== x.place ? <span className="text-muted"> — {x.region}</span> : ''}</span><span className="shrink-0 text-xs text-muted tabular">{fmtNum(x.n)}{x.sure > 0 ? <b className="text-emerald-700"> · {fmtNum(x.sure)} مؤكد</b> : ''}</span></button></li>)}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted">الأجهزة: {st.devices.map((d) => `${DEVICE_AR[d.device] || d.device} ${fmtNum(d.n)}`).join(' · ') || '—'}</p>
            </Panel>
          </div>
    </div>
  );
}
