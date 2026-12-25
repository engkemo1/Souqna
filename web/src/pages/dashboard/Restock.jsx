import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PackageCheck, Copy, MessageCircle, Check } from 'lucide-react';
import { useApi, invalidate } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { ageLabel } from '../../lib/childSize.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatNumber } from '../../lib/format.js';
import { waLink } from '../../lib/ownerDesk.js';
import { PageHeader, FilterTabs, ListSkeleton } from '../../components/dash/Kit.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import { QtyStepper } from '../../components/ui/Commerce.jsx';
import { EmptyState, ErrorState, errorMessage } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import PageTransition from '../../components/PageTransition.jsx';

/** One product: what is left of each size, and the new quantity typed right here when the goods arrive. */
function Row({ p, onSaved }) {
  const { t, tr, lang } = useI18n();
  const toast = useToast();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const start = () => (p.variants.length ? Object.fromEntries(p.variants.map((v) => [v.id, v.stock])) : { one: Math.max(0, p.stock) });
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(start);
  const [busy, setBusy] = useState(false);
  const gone = p.variants.filter((v) => v.stock <= 0);
  const vName = (v) => [v.colorName, v.size && ageLabel(v.size, lang)].filter(Boolean).join(' ') || L('قطعة', 'Piece');
  const save = async () => {
    setBusy(true);
    try {
      if (p.variants.length) { for (const v of p.variants) if (qty[v.id] !== v.stock) await api(`/owner/variants/${v.id}`, { method: 'PATCH', body: { stock: qty[v.id] } }); } else await api(`/owner/products/${p.id}`, { method: 'PATCH', body: { stock: qty.one } });
      invalidate('/owner/products'); invalidate('/owner/overview'); invalidate('/owner/desk');
      toast({ title: L('اتحدّث المخزون', 'Stock updated') });
      setOpen(false); onSaved();
    } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    setBusy(false);
  };
  return (
    <li className="rounded-2xl border border-line bg-elevated p-3.5">
      <div className="flex items-center gap-3.5">
        <Link to={`/dashboard/products/${p.id}`} className="shrink-0"><SmartImage media={p.image} ratio="4 / 5" sizes="64px" className="w-14 rounded-xl" /></Link>
        <div className="min-w-0 flex-1">
          <Link to={`/dashboard/products/${p.id}`} className="block truncate font-medium hover:text-brand">{tr(p.name)}</Link>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <Badge size="sm" dot tone={p.state === 'out' ? 'danger' : 'warning'}>{p.state === 'out' ? L('خلص', 'Out') : p.state === 'low' ? L(`باقي ${formatNumber(p.stock, lang)}`, `${p.stock} left`) : L('مقاسات خلصت', 'Sizes out')}</Badge>
            <span>{p.sold30 > 0 ? L(`اتباع ${formatNumber(p.sold30, lang)} في 30 يوم`, `${p.sold30} sold in 30 days`) : L('متباعش في 30 يوم', 'None sold in 30 days')}</span>
          </p>
          {gone.length > 0 && <p className="mt-1 truncate text-xs text-red-700">{L('ناقص: ', 'Missing: ')}{gone.map(vName).join('، ')}</p>}
        </div>
        <div className="shrink-0 text-center"><p className="text-xs text-muted">{L('هات حوالي', 'Bring about')}</p><p className="text-lg font-bold tabular">{formatNumber(p.suggest, lang)}</p></div>
      </div>
      {open ? (
        <div className="mt-3 border-t border-line pt-3">
          <ul className="grid gap-2 sm:grid-cols-2">
            {p.variants.length ? p.variants.map((v) => <li key={v.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface px-3 py-2 text-sm"><span className="flex min-w-0 items-center gap-2">{v.color && <span className="h-4 w-4 shrink-0 rounded-full ring-1 ring-inset ring-black/10" style={{ background: v.color }} />}<span className="truncate">{vName(v)}</span></span><QtyStepper size="sm" min={0} max={9999} value={qty[v.id] ?? 0} onChange={(n) => setQty((s) => ({ ...s, [v.id]: n }))} /></li>)
              : <li className="flex items-center justify-between gap-3 rounded-xl bg-surface px-3 py-2 text-sm"><span>{L('الكمية دلوقتي', 'Quantity now')}</span><QtyStepper size="sm" min={0} max={9999} value={qty.one} onChange={(n) => setQty({ one: n })} /></li>}
          </ul>
          <div className="mt-3 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => { setQty(start()); setOpen(false); }}>{t('common.cancel')}</Button><Button size="sm" icon={Check} loading={busy} onClick={save}>{t('common.save')}</Button></div>
        </div>
      ) : <button type="button" onClick={() => { setQty(start()); setOpen(true); }} className="mt-3 h-10 w-full rounded-xl bg-secondary text-sm font-semibold text-brand">{L('وصلت؟ عدّل الكمية', 'Arrived? Update the quantity')}</button>}
    </li>
  );
}

/** «النواقص»: what ran out or is about to, ordered by how fast it sells, ready to send to the supplier. */
export default function Restock() {
  const { tr, lang } = useI18n();
  const toast = useToast();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const { data, error, reload } = useApi('/owner/products/restock');
  const [tab, setTab] = useState('all');
  const all = data?.items || [];
  const list = useMemo(() => all.filter((p) => tab === 'all' || (tab === 'selling' ? p.sold30 > 0 : p.state === tab)), [all, tab]);
  const text = () => [L('طلب بضاعة:', 'Restock list:'), ...list.slice(0, 60).map((p) => `- ${tr(p.name)}${p.sku ? ` (${p.sku})` : ''}: ${p.suggest}${p.variants.some((v) => v.stock <= 0) ? ` [${p.variants.filter((v) => v.stock <= 0).map((v) => [v.colorName, v.size].filter(Boolean).join(' ')).filter(Boolean).join('، ')}]` : ''}`)].join('\n');
  const n = (f) => all.filter(f).length;
  return (
    <PageTransition>
      <PageHeader title={L('النواقص', 'Restock')} subtitle={L('الأسرع بيعًا في الأول', 'Fastest sellers first')}
        actions={list.length > 0 && <><Button variant="outline" icon={Copy} onClick={async () => { try { await navigator.clipboard.writeText(text()); toast({ title: L('اتنسخت القايمة', 'List copied') }); } catch { toast({ tone: 'error', title: L('مقدرتش أنسخ', 'Could not copy') }); } }}>{L('انسخ', 'Copy')}</Button><Button variant="outline" icon={MessageCircle} href={waLink('', text())} target="_blank" rel="noreferrer">{L('ابعتها للمورد', 'Send to supplier')}</Button></>} />
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : !data ? <ListSkeleton /> : !all.length ? <EmptyState icon={PackageCheck} title={L('مفيش نواقص', 'Nothing to restock')} body={L('كل منتجاتك ومقاساتها متوفرة.', 'Every product and size is in stock.')} /> : (
        <>
          <FilterTabs value={tab} onChange={setTab} options={[{ value: 'all', label: L('الكل', 'All'), count: all.length }, { value: 'selling', label: L('بيتباع', 'Selling'), count: n((p) => p.sold30 > 0) }, { value: 'out', label: L('خلص', 'Out'), count: n((p) => p.state === 'out') }, { value: 'low', label: L('قرّب يخلص', 'Low'), count: n((p) => p.state === 'low') }, { value: 'sizes', label: L('مقاسات ناقصة', 'Sizes missing'), count: n((p) => p.state === 'sizes') }]} />
          <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[repeat(2,minmax(0,1fr))]">{list.map((p) => <Row key={p.id} p={p} onSaved={reload} />)}</ul>
          {!list.length && <p className="py-10 text-center text-sm text-muted">{L('مفيش حاجة في الفلتر ده.', 'Nothing in this filter.')}</p>}
          <p className="mt-4 text-xs text-muted">{L('«هات حوالي» رقم تقريبي من مبيعات آخر 30 يوم، راجعه قبل ما تطلب.', '“Bring about” is an estimate from the last 30 days; check it before you order.')}</p>
        </>
      )}
    </PageTransition>
  );
}
