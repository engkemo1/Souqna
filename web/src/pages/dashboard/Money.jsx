import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet, Download, Truck, Store, ScanBarcode, HandCoins, CheckCircle2, Clock3 } from 'lucide-react';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney, formatNumber, formatDate } from '../../lib/format.js';
import { downloadSheet } from '../../lib/ownerDesk.js';
import { PageHeader, Panel, ListSkeleton } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import { Select } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState, errorMessage } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import PageTransition from '../../components/PageTransition.jsx';
import { cx } from '../../components/ui/cx.js';

function lastMonths(n, lang) {
  const now = new Date(Date.now() + 3 * 3600e3);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    return { value: d.toISOString().slice(0, 7), label: new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d) };
  });
}

/** «حسابي مع تويست»: one month's delivered orders, commission, the shop's net and what was recorded as paid. */
export default function Money() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const months = useMemo(() => lastMonths(12, lang), [lang]);
  const [month, setMonth] = useState(months[0].value);
  const [saving, setSaving] = useState(false);
  const { data: d, error, loading, reload } = useApi(`/owner/money?month=${month}`);
  const money = (n) => formatMoney(n, lang);
  const save = async () => {
    setSaving(true);
    try { await downloadSheet(`/owner/money/export?month=${month}`); } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    setSaving(false);
  };
  const w = d?.twist;
  const other = d ? [
    [Truck, L('وصّلتها بنفسك', 'You delivered'), d.own, L('الفلوس معاك', 'Cash is with you')],
    [Store, L('استلام من المحل', 'Collected in store'), d.pickup, L('اتدفعت في المحل', 'Paid in store')],
    [ScanBarcode, L('الكاشير', 'Cashier'), d.cashier, L('بعد المرتجع', 'After returns')],
  ].filter((x) => x[2].orders > 0) : [];
  return (
    <PageTransition>
      <PageHeader title={L('حسابي مع تويست', 'My account with Twist')} subtitle={L('الطلبات اللي تويست وصّلتها واتسلّمت في الشهر', 'Orders Twist delivered in the month')}
        actions={<><Select size="sm" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44 [&_select]:h-11" aria-label={L('الشهر', 'Month')}>{months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</Select>
          <Button variant="outline" icon={Download} loading={saving} disabled={!d?.count} onClick={save}>{L('ملف إكسل', 'Spreadsheet')}</Button></>} />
      {error && !d ? <ErrorState error={error} onRetry={reload} /> : !d ? <ListSkeleton /> : (
        <div className={cx('space-y-4 transition-opacity', loading && 'opacity-60')}>
          <Panel>
            <p className="text-sm text-muted">{L('صافي المحل', 'Shop\'s net')}</p>
            <p className="mt-1 text-3xl font-semibold tabular">{money(w.net)}</p>
            <dl className="mt-4 max-w-md space-y-2 text-[15px]">
              <div className="flex justify-between"><dt className="text-muted">{L(`منتجات ${formatNumber(w.orders, lang)} طلب بعد خصمك والمرتجع`, `Products of ${w.orders} orders after your discounts and returns`)}</dt><dd className="font-semibold tabular">{money(w.sales)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{L('عمولة تويست', 'Twist commission')}</dt><dd className="font-semibold tabular">− {money(w.commission)}</dd></div>
            </dl>
            {w.orders > 0 && (
              <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                <p className="flex items-start gap-2.5 text-sm"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" /><span><b className="tabular">{money(w.paid)}</b> {L('متسجّل إنها اتدفعت لك', 'recorded as paid to you')}</span></p>
                {w.unrecorded > 0 && <p className="flex items-start gap-2.5 text-sm"><Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" /><span><b className="tabular">{money(w.unrecorded)}</b> {L('لسه متسجّلش دفعها. لو استلمتها كاش من المندوب، ابعت لتويست يسجّلها.', 'not recorded yet. If the courier already paid you in cash, ask Twist to record it.')}</span></p>}
                {w.owedBack > 0 && <p className="flex items-start gap-2.5 text-sm"><HandCoins className="mt-0.5 h-5 w-5 shrink-0 text-red-700" /><span><b className="tabular">{money(w.owedBack)}</b> {L('اتدفعت لك زيادة بسبب مرتجع، وهتتخصم.', 'paid over because of a return, to be deducted.')}</span></p>}
              </div>
            )}
            {d.open.orders > 0 && <p className="mt-4 rounded-xl bg-secondary px-4 py-3 text-sm">{L(`في السكة: ${formatNumber(d.open.orders, lang)} طلب بمنتجات ${money(d.open.sales)}، هيدخلوا الحساب لما يتسلّموا.`, `On the way: ${d.open.orders} orders worth ${money(d.open.sales)}; they count once delivered.`)}</p>}
          </Panel>
          {other.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {other.map(([Icon, label, x, hint]) => <div key={label} className="flex items-center gap-3 rounded-2xl border border-line bg-elevated p-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-fg/[0.05]"><Icon className="h-5 w-5" /></span><div className="min-w-0"><p className="font-semibold tabular">{money(x.sales)}</p><p className="text-xs text-muted">{label} · {formatNumber(x.orders, lang)} · {hint}</p></div></div>)}
            </div>
          )}
          {!d.items.length ? <EmptyState icon={Wallet} title={L('مفيش طلبات اتسلّمت مع تويست في الشهر ده', 'Twist delivered no orders this month')} /> : (
            <Panel title={L('كل طلب', 'Order by order')} bodyClassName="!px-0 !pb-0">
              <ul className="divide-y divide-line border-t border-line">
                {d.items.map((x) => (
                  <li key={x.id}><Link to={`/dashboard/orders/${x.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-fg/[0.03] sm:px-6">
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold"><span dir="ltr">#{x.number}</span> · {x.customer}</p>
                      <p className="text-xs text-muted">{formatDate(x.doneAt, lang, { day: 'numeric', month: 'short' })} · {money(x.sales)} − {money(x.commission)} ({x.rate}%){x.returned > 0 && ` · ${L('مرتجع', 'returned')} ${money(x.returned)}`}</p></div>
                    <div className="text-end"><p className="text-sm font-semibold tabular">{money(x.net)}</p><p className={cx('text-xs', x.paidAt ? 'text-emerald-700' : 'text-muted')}>{x.paidAt ? L('اتسجّل دفعه', 'Paid') : L('متسجّلش', 'Not recorded')}</p></div>
                  </Link></li>
                ))}
              </ul>
              {d.count > d.items.length && <p className="px-6 py-3 text-xs text-muted">{L(`ظاهر آخر ${formatNumber(d.items.length, lang)} طلب. الباقي في ملف الإكسل.`, `Showing the last ${d.items.length}. The rest is in the spreadsheet.`)}</p>}
            </Panel>
          )}
        </div>
      )}
    </PageTransition>
  );
}
