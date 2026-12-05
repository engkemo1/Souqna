import { useState } from 'react';
import Button from '../ui/Button.jsx';
import { Input } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum } from '../../pages/admin/adminApi.js';

/** End-of-day account per courier: collected - paid to shops - their wage + Twist's % of that wage = what they hand over. */
export default function CourierSettlement() {
  const toast = useToast();
  const [date, setDate] = useState('');
  const [pct, setPct] = useState(null);
  const { data, error, reload } = useAdminApi(`/deliveries/settlement${date ? `?date=${date}` : ''}`);
  const couriers = data?.couriers || [];
  const run = async (fn, ok) => { try { await fn(); toast({ title: ok }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); } };
  const settle = (c, undo) => run(() => adminApi('/deliveries/settle', { method: 'POST', body: { orderIds: c.orders.map((x) => x.id), undo } }), undo ? 'اتلغى تسجيل الاستلام' : 'اتسجّل إنك استلمت فلوس المندوب');
  const savePct = () => run(async () => { await adminApi('/deliveries/commission', { method: 'PUT', body: { pct: Number(pct) } }); setPct(null); }, 'اتحفظت النسبة');
  const money = (n) => `${new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(n || 0)} ج.م`;
  return (
    <section className="mb-6 rounded-2xl border border-line bg-elevated p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-base font-semibold">تسوية فلوس المناديب</h2><p className="text-xs text-muted">آخر اليوم: كل مندوب حصّل كام، دفع للمحلات كام، وهيسلّمك كام.</p></div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto"><Input type="date" size="sm" className="w-44" value={date || data?.date || ''} onChange={(e) => setDate(e.target.value)} aria-label="اليوم" />
          {pct === null ? <Button size="xs" variant="outline" onClick={() => setPct(String(data?.pct ?? 7))}>نسبتنا {data?.pct ?? 7}% · غيّرها</Button> : <span className="flex items-center gap-1.5"><Input size="sm" inputMode="decimal" suffix="%" value={pct} onChange={(e) => setPct(e.target.value.replace(/[^\d.]/g, ''))} className="w-24" aria-label="النسبة" /><Button size="xs" onClick={savePct}>حفظ</Button><Button size="xs" variant="ghost" onClick={() => setPct(null)}>إلغاء</Button></span>}</div>
      </div>
      {error ? <p className="mt-3 text-sm text-sale">{error.message}</p> : !couriers.length ? <p className="mt-3 rounded-lg bg-canvas px-3 py-3 text-sm text-muted">مفيش أوردرات اتسلّمت في اليوم ده.</p> : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {couriers.map((c) => (
            <li key={c.id} className={`rounded-xl border p-3 ${c.settled ? 'border-success/40 bg-success/5' : 'border-line bg-canvas'}`}>
              <div className="flex items-center justify-between gap-2"><p className="font-semibold">{c.name}</p><span className="text-xs text-muted">{fmtNum(c.orders.length)} أوردر{c.settled ? ' · اتسوّى ✅' : ''}</span></div>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-muted">حصّل من العملاء</dt><dd className="tabular">{money(c.collected)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">− دفعه للمحلات</dt><dd className="tabular">{money(c.paidShops)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">− أجرته{!c.wage ? ' (لسه متسجلتش)' : ''}</dt><dd className="tabular">{money(c.wage)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">+ نسبتنا ({data.pct}% من أجرته)</dt><dd className="tabular">{money(c.twistShare)}</dd></div>
                <div className="flex justify-between border-t border-line pt-1.5 text-base font-bold"><dt>هيسلّمك</dt><dd className="tabular">{money(c.handover)}</dd></div>
              </dl>
              <details className="mt-2 text-xs text-muted"><summary className="cursor-pointer">الأوردرات</summary><ul className="mt-1 space-y-0.5">{c.orders.map((x) => <li key={x.id} className="flex justify-between gap-2"><span dir="ltr">#{x.number}</span><span className="truncate">{x.customer}</span><span className="tabular">{money(x.collected)}</span></li>)}</ul></details>
              {c.id > 0 && (c.settled ? <Button className="mt-3" size="xs" variant="outline" onClick={() => settle(c, true)}>إلغاء تسجيل الاستلام</Button> : <Button className="mt-3" size="sm" onClick={() => settle(c, false)}>استلمت الفلوس من المندوب</Button>)}
              {!c.id && <p className="mt-2 text-xs text-amber-800">أوردرات اتسلّمت من غير مندوب متسجّل: مش هتتسوّى.</p>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[12px] leading-5 text-muted">«أجرته» بتتسجل من «حساب الرحلة» في كارت الأوردر. «دفعه للمحلات» بيشمل بس الأوردرات اللي المحل ما اتدفعلوش فيها من تويست قبل كده.</p>
    </section>
  );
}
