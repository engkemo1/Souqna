import { useEffect, useState } from 'react';
import { OCCASIONS, occasionTitle } from '@souqna/shared';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import MobileBottomNav from '../../components/market/MobileBottomNav.jsx';
import ProductRail from '../../components/market/ProductRail.jsx';
import ServiceGuide from '../../components/market/ServiceGuide.jsx';
import Button from '../../components/ui/Button.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { cx } from '../../components/ui/cx.js';
import { useApi } from '../../lib/hooks.js';
import { formatMoney } from '../../lib/format.js';

/** «لبس رمضان» and «لبس العيد»: a budget first, then a row for each person or kind of clothes. */
export default function Occasion({ which }) {
  const o = OCCASIONS[which]; const [max, setMax] = useState(0);
  const { data, error, loading, reload } = useApi(`/occasions/${which}${max ? `?max=${max}` : ''}`);
  useEffect(() => { document.title = occasionTitle(which); window.scrollTo(0, 0); }, [which]);
  const jump = (key) => document.getElementById(`row-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <div className="min-h-dvh bg-canvas text-fg" dir="rtl">
      <MarketHeader />
      <main className="pb-28">
        <div className="container pt-4 sm:pt-6">
          <img src={o.banner} alt={o.name} width="1376" height="768" fetchpriority="high" className="aspect-[1376/768] w-full rounded-3xl object-cover sm:aspect-[3/1] sm:object-[50%_30%]" />
          <h1 className="mt-5 font-display text-2xl font-bold sm:text-4xl">{o.h1}</h1>
          <p className="mt-1.5 max-w-2xl text-[15px] leading-7 text-muted">{o.intro}</p>
          <p className="mt-5 text-sm font-semibold">ميزانيتك للقطعة؟</p>
          <div className="mt-2 flex flex-wrap gap-2">{[0, ...(data?.budgets || [])].map((b) => <button key={b} type="button" aria-pressed={max === b} onClick={() => setMax(b)} className={cx('min-h-11 rounded-full border px-4 text-sm font-semibold', max === b ? 'border-brand bg-brand text-white' : 'border-line-strong bg-elevated')}>{b ? `لحد ${formatMoney(b, 'ar')}` : 'كله'}</button>)}</div>
          {data?.rows.length > 2 && <nav aria-label="أقسام الصفحة" className="scroll-x -mx-4 mt-4 gap-2 px-4 sm:mx-0 sm:px-0">{data.rows.map((r) => <button key={r.key} type="button" onClick={() => jump(r.key)} className="min-h-11 shrink-0 rounded-full bg-secondary px-4 text-sm font-semibold text-on-secondary">{r.title}</button>)}</nav>}
        </div>
        {error && !data ? <div className="container mt-8"><ErrorState error={error} onRetry={reload} /></div> : !data ? <ProductRail title={o.rows[0].title} loading />
          : data.rows.length ? <div className={cx('transition-opacity', loading && 'opacity-60')}>{data.rows.map((r) => <div key={r.key} id={`row-${r.key}`} className="scroll-mt-28"><ProductRail title={r.title} items={r.items} to={r.href} /></div>)}</div>
            : <div className="container mt-8"><EmptyState compact title="مفيش قطع في الميزانية دي دلوقتي" action={<Button variant="outline" onClick={() => setMax(0)}>شوف كل الأسعار</Button>} /></div>}
        <div className="container max-w-3xl"><ServiceGuide path={o.path} page={o} /></div>
      </main>
      <MobileBottomNav />
    </div>
  );
}
