import { useState } from 'react';
import { fmtNum } from './adminApi.js';

const METRICS = [['sessions', 'الزيارات'], ['abandoned', 'سابوا سلة'], ['ordered', 'طلبوا']];
const hour = (k) => { const h = Number(k); return `${fmtNum(h % 12 || 12)} ${h < 12 ? 'ص' : 'م'}`; };
const day = (k, long) => new Date(`${k}T12:00:00Z`).toLocaleDateString('ar-EG', long ? { weekday: 'long', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'numeric' });

/** Visits over the period, one measure at a time. Hover, tap or focus a column for all three numbers of that hour / day. */
export default function VisitorChart({ series }) {
  const [metric, setMetric] = useState('sessions');
  const [on, setOn] = useState(null);
  const pts = series.points; const isHour = series.unit === 'hour';
  const max = Math.max(1, ...pts.map((p) => p[metric]));
  const peak = pts.reduce((a, b) => (b[metric] > a[metric] ? b : a), pts[0]);
  const shown = on != null ? pts[on] : null;
  const name = (p, long) => (isHour ? hour(p.key) : day(p.key, long));
  const every = Math.ceil(pts.length / 8);
  return (
    <section className="rounded-2xl border border-line bg-elevated p-4" aria-label="حركة الزوار">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-full bg-fg/[0.05] p-1" role="group" aria-label="المقياس">{METRICS.map(([k, l]) => <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)} className={`h-8 rounded-full px-3 text-xs font-semibold ${metric === k ? 'bg-elevated shadow-sm' : 'text-muted'}`}>{l}</button>)}</div>
        <p className="text-xs text-muted" aria-live="polite">{shown ? <><b className="text-fg">{name(shown, true)}</b> · {fmtNum(shown.sessions)} زيارة · {fmtNum(shown.abandoned)} سابوا سلة · {fmtNum(shown.ordered)} طلبوا</> : peak[metric] > 0 ? <>الذروة <b className="text-fg">{name(peak, true)}</b> ({fmtNum(peak[metric])})</> : 'مفيش حركة في الفترة دي'}</p>
      </div>
      <div className="mt-3 flex h-20 items-end sm:h-28 gap-[2px] border-b border-line" onMouseLeave={() => setOn(null)}>
        {pts.map((p, i) => (
          <button key={p.key} type="button" onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} onClick={() => setOn(i)} aria-label={`${name(p, true)}: ${p.sessions} زيارة، ${p.abandoned} سابوا سلة، ${p.ordered} طلبوا`} className="flex h-full min-w-0 flex-1 items-end justify-center outline-none">
            <span className={`w-full max-w-[26px] rounded-t transition-colors ${on === i ? 'bg-[#F8620A]' : 'bg-[#2F5D93]'}`} style={{ height: p[metric] ? `${Math.max(4, (p[metric] / max) * 100)}%` : 0 }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-[10px] text-muted" aria-hidden="true">{pts.map((p, i) => <span key={p.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{i % every === 0 ? name(p) : ''}</span>)}</div>
    </section>
  );
}
