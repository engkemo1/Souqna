import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ShoppingBag, RefreshCw, Clock3, CheckSquare, X, Download, ArrowUpFromLine, Printer } from 'lucide-react';
import { useApi, useDebounced, useIsDesktop, invalidate } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { formatNumber } from '../../lib/format.js';
import { downloadSheet, nextLabel, slipHtml } from '../../lib/ownerDesk.js';
import { printBlock } from '../../lib/printSheets.js';
import { PageHeader, FilterTabs, Pagination, SearchInput, ListSkeleton } from '../../components/dash/Kit.jsx';
import { OrderCard, OrdersTable } from '../../components/dash/OrderItem.jsx';
import PullToRefresh from '../../components/dash/PullToRefresh.jsx';
import { Select } from '../../components/ui/Field.jsx';
import Button, { IconButton } from '../../components/ui/Button.jsx';
import BulkBar from '../../components/ui/BulkBar.jsx';
import { ConfirmDialog } from '../../components/ui/Sheet.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { EmptyState, ErrorState, errorMessage } from '../../components/ui/States.jsx';
import PageTransition from '../../components/PageTransition.jsx';
import { cx } from '../../components/ui/cx.js';

const STATUSES = ['all', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const cairoDay = (back = 0) => new Date(Date.now() + 3 * 3600e3 - back * 864e5).toISOString().slice(0, 10);
const PERIODS = { all: [null, null], today: [0, 0], yesterday: [1, 1], week: [6, 0], month: [29, 0] };
const REASONS = {
  invalid_transition: ['حالته اتغيّرت أو الخطوة دي مش متاحة', 'its status changed'], platform_delivers: ['تويست هي اللي بتوصّله', 'Twist delivers it'],
  swap_open: ['مستني العميل يختار بديل', 'waiting for the customer to pick a replacement'], not_found: ['مش موجود', 'not found'],
};

export default function Orders() {
  const { t, tr, lang } = useI18n();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const { store, user } = useAuth();
  const toast = useToast();
  const desktop = useIsDesktop();
  const [params, setParams] = useSearchParams();
  const late = params.get('late') === '1';
  const status = late ? 'late' : params.get('status') || 'all';
  const [term, setTerm] = useState(params.get('q') || '');
  const [sort, setSort] = useState('newest');
  const [period, setPeriod] = useState('all');
  const [delivery, setDelivery] = useState('');
  const [page, setPage] = useState(1);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState([]);
  const [ask, setAsk] = useState(null); // { orders } waiting for a yes
  const [busy, setBusy] = useState(null);
  const q = useDebounced(term.trim(), 300);
  useEffect(() => { setPage(1); setSel([]); }, [status, q, sort, period, delivery]);
  const range = useMemo(() => { const [a, b] = PERIODS[period]; return a == null ? {} : { from: cairoDay(a), to: cairoDay(b) }; }, [period]);
  const path = useMemo(() => `/owner/orders?${new URLSearchParams({ status: late ? 'all' : status, ...(late ? { late: '1' } : {}), q, sort: late && sort === 'newest' ? 'oldest' : sort, page, limit: 20, ...range, ...(delivery ? { delivery } : {}) })}`, [status, late, q, sort, page, range, delivery]);
  const { data, error, loading, reload } = useApi(path);
  const items = data?.items || [];
  const picked = items.filter((o) => sel.includes(o.id));
  const movable = picked.filter((o) => o.next);
  const refresh = () => { invalidate('/owner/orders'); invalidate('/owner/overview'); invalidate('/owner/desk'); reload(); };
  const stop = () => { setSelecting(false); setSel([]); };
  const pick = (id) => setSel((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  // every order goes to ITS next step, so orders in different states can be moved together
  const move = async (orders) => {
    setBusy(orders.length === 1 ? orders[0].id : 'bulk');
    const groups = new Map();
    for (const o of orders) groups.set(o.next, [...(groups.get(o.next) || []), o.id]);
    let done = 0; const skipped = [];
    try {
      for (const [next, ids] of groups) { const r = await api('/owner/orders/bulk-status', { method: 'POST', body: { ids, status: next } }); done += r.done; skipped.push(...r.skipped); }
    } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    if (done) toast({ title: L(`اتحرّك ${formatNumber(done, lang)} طلب`, `${done} orders moved`) });
    if (skipped.length) toast({ tone: 'error', title: L(`${formatNumber(skipped.length, lang)} طلب متحرّكش`, `${skipped.length} not moved`), description: skipped.slice(0, 3).map((s) => `${s.number || ''}: ${(REASONS[s.reason] || [L('مش متاح دلوقتي', 'not possible now'), 'not possible now'])[lang === 'ar' ? 0 : 1]}`).join(' · '), duration: 8000 });
    setBusy(null); setAsk(null); setSel([]); refresh();
  };
  const printAll = async () => {
    setBusy('print');
    try {
      const full = [];
      for (const o of picked) full.push((await api(`/owner/orders/${o.id}`)).order);
      printBlock(full.map((o, i) => `<div style="${i ? 'break-before:page;' : ''}">${slipHtml(o, { store, lang, t, tr })}</div>`).join(''), { page: 'A5', margin: '8mm' });
    } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    setBusy(null);
  };
  const save = async () => {
    setBusy('csv');
    try { const n = await downloadSheet(`/owner/orders/export?${new URLSearchParams({ status: late ? 'all' : status, ...range })}`); toast({ title: L(`الملف فيه ${formatNumber(n, lang)} طلب`, `${n} orders in the file`) }); } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    setBusy(null);
  };
  const steps = (orders) => { const m = new Map(); for (const o of orders) { const k = nextLabel(o, t, lang); m.set(k, (m.get(k) || 0) + 1); } return [...m]; };
  const cardProps = (o) => ({ selecting, selected: sel.includes(o.id), onPick: () => pick(o.id), onNext: o.next && !selecting ? () => setAsk({ orders: [o] }) : null, busy: busy === o.id });
  const filtered = status !== 'all' || q || period !== 'all' || delivery;
  const allOnPage = items.length > 0 && items.every((o) => sel.includes(o.id));

  return (
    <PageTransition>
      <PageHeader title={t('orders.title')} subtitle={data ? `${formatNumber(data.counts.all || 0, lang)} ${t('orders.order')}` : ' '}
        actions={<>
          {items.length > 0 && <Button size="sm" variant={selecting ? 'secondary' : 'outline'} icon={selecting ? X : CheckSquare} onClick={() => (selecting ? stop() : setSelecting(true))}>{selecting ? t('common.cancel') : L('تحديد', 'Select')}</Button>}
          {user?.staffPerm !== 'orders' && <Button size="sm" variant="secondary" icon={Download} loading={busy === 'csv'} onClick={save}>{L('إكسل', 'Spreadsheet')}</Button>}
          <IconButton label={t('common.retry')} icon={RefreshCw} variant="outline" onClick={reload} iconClass={cx('h-5 w-5', loading && 'animate-spin')} />
        </>} />

      <FilterTabs value={status} onChange={(s) => setParams(s === 'all' ? {} : s === 'late' ? { late: '1' } : { status: s }, { replace: true })}
        options={[
          ...(data?.counts?.late > 0 || late ? [{ value: 'late', label: <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4" />{L('متأخرة', 'Late')}</span>, count: data?.counts?.late ?? 0 }] : []),
          ...STATUSES.map((s) => ({ value: s, label: s === 'all' ? t('common.all') : t(`status.${s}`), count: data?.counts?.[s] ?? (data ? 0 : undefined) })),
        ]} />

      <div className="mb-5 mt-4 flex flex-col gap-2 lg:flex-row">
        <SearchInput value={term} onChange={setTerm} placeholder={t('orders.search')} className="flex-1" />
        <div className="grid grid-cols-3 gap-2 lg:flex">
          <Select size="sm" value={period} onChange={(e) => setPeriod(e.target.value)} className="lg:w-36 [&_select]:h-11" aria-label={L('الفترة', 'Period')}>
            <option value="all">{L('كل الأيام', 'Any day')}</option><option value="today">{L('النهاردة', 'Today')}</option><option value="yesterday">{L('امبارح', 'Yesterday')}</option><option value="week">{L('آخر 7 أيام', 'Last 7 days')}</option><option value="month">{L('آخر 30 يوم', 'Last 30 days')}</option>
          </Select>
          <Select size="sm" value={delivery} onChange={(e) => setDelivery(e.target.value)} className="lg:w-40 [&_select]:h-11" aria-label={L('التوصيل', 'Delivery')}>
            <option value="">{L('كل التوصيل', 'Any delivery')}</option><option value="platform">{L('توصيل تويست', 'Twist')}</option><option value="store">{L('توصيل المحل', 'The shop')}</option><option value="pickup">{L('قياس في المحل', 'Try in store')}</option>
          </Select>
          <Select size="sm" value={sort} onChange={(e) => setSort(e.target.value)} className="lg:w-40 [&_select]:h-11" aria-label={t('common.sort')}>
            <option value="newest">{t('shop.sort.newest')}</option>
            <option value="oldest">{L('الأقدم', 'Oldest')}</option>
            <option value="total_desc">{L('الأعلى قيمة', 'Highest total')}</option>
            <option value="total_asc">{L('الأقل قيمة', 'Lowest total')}</option>
          </Select>
        </div>
      </div>

      <PullToRefresh onRefresh={reload}>
        {error ? <ErrorState error={error} onRetry={reload} /> : !data ? <ListSkeleton /> : !data.items.length ? (
          <EmptyState icon={ShoppingBag} title={!filtered ? t('orders.empty') : t('orders.emptyFilter')} body={!filtered ? t('orders.emptyBody') : null} />
        ) : (
          <div className={cx('transition-opacity', loading && 'opacity-60')}>
            {desktop ? <OrdersTable orders={items} rowProps={cardProps} /> : <div className="grid gap-3 sm:grid-cols-2">{items.map((o) => <OrderCard key={o.id} o={o} {...cardProps(o)} />)}</div>}
            <Pagination page={data.page} pages={data.pages} onChange={(p) => { setPage(p); setSel([]); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
          </div>
        )}
      </PullToRefresh>

      {selecting && (
        <div className="fixed inset-x-2 top-[3.75rem] z-40 mx-auto max-w-3xl md:top-3">
          <BulkBar className="!mb-0" count={formatNumber(sel.length, lang)} selected={sel.length}
            label={sel.length ? L(`${formatNumber(sel.length, lang)} طلب محدد`, `${sel.length} selected`) : L('اضغط على الطلبات اللي عايزها', 'Tap the orders you want')} onClear={stop}
            lead={<button type="button" onClick={() => setSel(allOnPage ? [] : items.map((o) => o.id))} className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs font-semibold hover:border-brand">{allOnPage ? L('شيل الكل', 'Clear') : L('حدد الكل', 'Select all')}</button>}
            primary={[
              { key: 'next', label: L('الخطوة الجاية', 'Next step'), icon: ArrowUpFromLine, variant: 'primary', disabled: !movable.length || busy === 'bulk', onClick: () => setAsk({ orders: movable }) },
              { key: 'print', label: L('اطبع البوالص', 'Print slips'), icon: Printer, loading: busy === 'print', onClick: printAll },
            ]} />
        </div>
      )}
      <ConfirmDialog open={!!ask} onClose={() => setAsk(null)} loading={busy != null} onConfirm={() => move(ask.orders)}
        title={ask?.orders.length === 1 ? `${nextLabel(ask.orders[0], t, lang)}؟` : L('انقل كل طلب لخطوته الجاية؟', 'Move each order to its next step?')} confirmLabel={L('أيوه', 'Yes')}>
        {ask && (ask.orders.length === 1
          ? <p>{L('طلب', 'Order')} <b dir="ltr">#{ask.orders[0].number}</b> · {ask.orders[0].customer}. {L('العميل هيوصله إشعار.', 'The customer is notified.')}</p>
          : <><ul className="space-y-1.5">{steps(ask.orders).map(([k, n]) => <li key={k} className="flex justify-between gap-3 text-fg"><span>{k}</span><b className="tabular">{formatNumber(n, lang)}</b></li>)}</ul><p className="mt-3 text-sm">{picked.length > movable.length && L(`${formatNumber(picked.length - movable.length, lang)} طلب مالهمش خطوة عندك وهيفضلوا زي ما هما. `, `${picked.length - movable.length} have no step for you and stay as they are. `)}{L('كل عميل هيوصله إشعار بحالة طلبه.', 'Each customer is notified.')}</p></>)}
      </ConfirmDialog>
    </PageTransition>
  );
}
