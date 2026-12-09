import { useState } from 'react';
import { Wallet, Pencil, Check } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Field.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtMoney, fmtNum } from './adminApi.js';

const money = (n) => fmtMoney(Math.round((n || 0) * 100) / 100);

/** كارت الصفحة الرئيسية: كل مندوب لسه معاه كام من فلوسنا (نسبة المحلات + نسبة الشحن)، وتسجيل الاستلام بضغطة. */
export default function CourierOwed() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/deliveries/owed', { every: 60000 });
  const [pct, setPct] = useState(null);
  const [busy, setBusy] = useState(null);
  if (!data || !data.couriers.length) return null;
  const savePct = async () => {
    setBusy('pct');
    try { await adminApi('/deliveries/commission', { method: 'PUT', body: { pct: Number(pct) } }); toast({ title: 'اتحفظت نسبة الشحن' }); setPct(null); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  const settle = async (c) => {
    setBusy(c.id);
    try { await adminApi(`/deliveries/settle-courier/${c.id}`, { method: 'POST' }); toast({ title: `اتسجّل إنك استلمت من ${c.name}` }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  return (
    <section className="mb-4 rounded-2xl border border-line bg-elevated p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand/10 text-brand"><Wallet className="h-5 w-5" /></span>
          <div><h2 className="text-base font-bold">فلوسنا عند المناديب</h2><p className="text-xs text-muted">اللي لسه ماستلمتوش منهم</p></div>
        </div>
        <div className="text-end"><p className="text-xs text-muted">الإجمالي</p><p className="text-2xl font-black tabular text-brand">{money(data.total)}</p></div>
      </div>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {data.couriers.map((c) => (
          <li key={c.id} className="rounded-xl border border-line bg-canvas p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{c.name} <span className="text-xs font-normal text-muted">· {fmtNum(c.orders)} أوردر</span></p>
              <p className="text-lg font-black tabular">{money(c.owes)}</p>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-center text-[13px]">
              <div className="rounded-lg bg-white p-2 ring-1 ring-line"><p className="text-muted">نسبة المحلات</p><p className="font-bold tabular">{money(c.commission)}</p></div>
              <div className="rounded-lg bg-white p-2 ring-1 ring-line"><p className="text-muted">الشحن ({fmtNum(data.pct)}٪)</p><p className="font-bold tabular">{money(c.shipShare)}</p></div>
            </div>
            <details className="mt-2 text-[13px]">
              <summary className="cursor-pointer text-brand">إزاي اتحسبت؟</summary>
              <dl className="mt-2 space-y-1">
                <div className="flex justify-between"><dt className="text-muted">حصّل من العملاء</dt><dd className="tabular">{money(c.collected)}</dd></div>
                {c.discount > 0 && <div className="flex justify-between"><dt className="text-muted">منها خصومات اتحسبت</dt><dd className="tabular">{money(c.discount)}</dd></div>}
                <div className="flex justify-between"><dt className="text-muted">− دفعه للمحلات</dt><dd className="tabular">{money(c.paidShops)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">− أجرته{!c.wage ? ' (لسه متسجلتش)' : ''}</dt><dd className="tabular">{money(c.wage)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">+ نسبتنا من أجرته</dt><dd className="tabular">{money(c.shipShare)}</dd></div>
                <div className="flex justify-between border-t border-line pt-1 font-bold"><dt>عليه يسلّمك</dt><dd className="tabular">{money(c.owes)}</dd></div>
              </dl>
            </details>
            <Button className="mt-3" size="sm" full loading={busy === c.id} onClick={() => settle(c)}>استلمت الفلوس من {c.name}</Button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
        {pct === null
          ? <Button size="xs" variant="outline" icon={Pencil} onClick={() => setPct(String(data.pct))}>نسبة الشحن: {fmtNum(data.pct)}٪ · تعديل</Button>
          : <span className="flex items-center gap-1.5"><Input size="sm" inputMode="decimal" suffix="%" value={pct} onChange={(e) => setPct(e.target.value)} className="w-24" aria-label="نسبة الشحن" /><Button size="xs" icon={Check} loading={busy === 'pct'} onClick={savePct}>حفظ</Button><Button size="xs" variant="ghost" onClick={() => setPct(null)}>إلغاء</Button></span>}
        <span className="text-muted">نسبة المحلات بتتظبط من إعدادات العمولة (٨٪ / ٥٪ أو لكل محل).</span>
      </div>
    </section>
  );
}
