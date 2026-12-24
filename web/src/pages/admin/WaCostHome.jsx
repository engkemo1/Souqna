import { useState } from 'react';
import { MessageCircle, Settings2 } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum } from './adminApi.js';

const CAT = { utility: 'تحديثات وتنبيهات (Utility)', marketing: 'تسويقية (Marketing)', authentication: 'رموز تحقق', service: 'محادثات رد (مجانية)', unknown: 'لسه Meta مبعتتش تصنيفها' };
const ORDER = ['marketing', 'utility', 'authentication', 'service', 'unknown'];
const usd = (n) => `$${Number(n || 0).toFixed(2)}`;
const egp = (n) => `${fmtNum(Math.round(Number(n || 0)))} ج.م`;

/** «تكلفة رسايل واتساب»: what Meta billed for template messages (counts come from Meta's delivery receipts × the rates typed here). */
export default function WaCostHome() {
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  const { data, loading, reload } = useAdminApi(`/whatsapp/usage?days=${days}`, { every: 300000 });
  if (loading && !data) return <Skeleton className="mb-4 h-32 w-full rounded-2xl" />;
  if (!data) return null;
  const r = data.rates || {};
  const noRates = !r.fx && ORDER.every((c) => !r[c]);
  const rows = ORDER.map((c) => data.byCategory.find((x) => x.category === c)).filter(Boolean);
  const open = () => { setF({ marketing: r.marketing || '', utility: r.utility || '', authentication: r.authentication || '', service: r.service || 0, fx: r.fx || '' }); setEdit(true); };
  const save = async () => {
    setBusy(true);
    try {
      const body = {}; for (const k of ['marketing', 'utility', 'authentication', 'service', 'fx']) if (f[k] !== '' && f[k] != null) body[k] = Number(f[k]);
      await adminApi(`/whatsapp/rates?days=${days}`, { method: 'PUT', body });
      setEdit(false); reload();
    } catch (e) { toast({ tone: 'error', title: e.message }); } finally { setBusy(false); }
  };
  return (
    <Panel
      className="mb-4"
      title={<span className="inline-flex items-center gap-2"><MessageCircle className="h-4 w-4 text-emerald-600" />تكلفة رسايل واتساب</span>}
      subtitle={`آخر ${days} يوم · ${fmtNum(data.totals.messages)} رسالة، المحاسَب عليها ${fmtNum(data.totals.billable)}`}
      action={<div className="flex items-center gap-2 text-xs"><button type="button" onClick={() => setDays(days === 30 ? 7 : 30)} className="rounded-full border border-line px-3 py-1 font-semibold">{days === 30 ? '7 أيام' : '30 يوم'}</button><button type="button" onClick={open} aria-label="ضبط الأسعار" className="grid h-8 w-8 place-items-center rounded-full border border-line"><Settings2 className="h-4 w-4" /></button></div>}
    >
      {noRates ? (
        <p className="mb-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">اكتب سعر الرسالة من فاتورة Meta (الترس فوق) عشان التكلفة تظهر بالدولار والجنيه. العدد تحت من Meta نفسها.</p>
      ) : (
        <div className="mb-3 flex items-end gap-4">
          <div><p className="text-xs text-muted">استهلكت</p><p className="text-2xl font-extrabold tabular">{usd(data.totals.usd)}</p></div>
          {data.totals.egp != null && <div><p className="text-xs text-muted">بالجنيه</p><p className="text-2xl font-extrabold tabular text-emerald-700">{egp(data.totals.egp)}</p></div>}
        </div>
      )}
      {rows.length ? (
        <ul className="divide-y divide-line text-sm">
          {rows.map((x) => (
            <li key={x.category} className="flex items-center justify-between gap-3 py-2">
              <span>{CAT[x.category] || x.category}</span>
              <span className="text-end tabular text-muted">{fmtNum(x.billable)} محاسَب من {fmtNum(x.total)}{x.failed ? ` · ${fmtNum(x.failed)} فشلت` : ''}{r[x.category] ? ` · ${usd(x.usd)}` : ''}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">لسه مفيش رسايل اتسجلت. بتظهر أول ما Meta تبعت إيصالات التسليم.</p>}
      {edit && (
        <div className="mt-3 space-y-2 rounded-xl border border-line p-3 text-sm">
          <p className="text-xs text-muted">سعر الرسالة الواحدة بالدولار (من فاتورة Meta أو قائمة الأسعار؛ بتتغير) وسعر الدولار بالجنيه.</p>
          <div className="grid grid-cols-2 gap-2">
            {[['marketing', 'تسويقية'], ['utility', 'تحديثات'], ['authentication', 'تحقق'], ['fx', 'جنيه لكل دولار']].map(([k, l]) => (
              <label key={k} className="block text-xs">{l}<input type="number" inputMode="decimal" step="0.0001" min="0" value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-line bg-elevated px-2 text-sm" dir="ltr" /></label>
            ))}
          </div>
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={save} className="h-10 flex-1 rounded-full bg-brand text-sm font-bold text-white disabled:opacity-60">{busy ? 'بيتحفظ…' : 'احفظ'}</button><button type="button" onClick={() => setEdit(false)} className="h-10 rounded-full border border-line px-5 text-sm font-semibold">إلغاء</button></div>
        </div>
      )}
    </Panel>
  );
}
