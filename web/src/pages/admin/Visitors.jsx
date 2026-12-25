import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, SlidersHorizontal, Star, Download, Send, X, Bookmark, Bell, Smartphone, Monitor, Tablet, MessageCircle, Users, Compass, CalendarClock, StickyNote } from 'lucide-react';
import { SearchInput, Pagination, Delta } from '../../components/dash/Kit.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { useDebounced } from '../../lib/hooks.js';
import { adminApi, adminBlobUrl, useAdminApi, fmtNum, fmtMoney, waLink } from './adminApi.js';
import { AlertsBar, LiveFeed, Insights, Abandoned } from './VisitorsInsights.jsx';
import SilentVisitors, { GroupSheet } from './SilentVisitors.jsx';
import VisitorChart from './VisitorChart.jsx';
import VisitorDetail, { CRM } from './VisitorDetail.jsx';
import VisitorSummary from './VisitorSummary.jsx';
import { SOURCE_AR, DEVICE_AR, HeatTag, Stages, placeOf, stamp } from './visitorParts.jsx';

const RANGES = [['today', 'النهاردة'], ['yesterday', 'امبارح'], ['7d', '7 أيام'], ['30d', '30 يوم']];
const TABS = [['visitors', 'الزوار'], ['carts', 'السلات المتروكة'], ['silent', 'من غير إشعارات'], ['insights', 'التحليلات']];
const STAGES = [['all', 'الكل', 'sessions'], ['live', 'دلوقتي', 'live'], ['abandoned', 'سابوا السلة', 'abandoned'], ['checkout', 'وقفوا في الدفع', 'checkout'], ['ordered', 'طلبوا', 'ordered'], ['zero', 'بحثوا ومالقوش', 'zero'], ['error', 'حصلتلهم مشكلة', 'errors'], ['bounced', 'مشيوا على طول', 'bounced']];
const SORTS = { recent: 'الأحدث', score: 'الأكثر اهتمامًا', cart: 'أكبر سلة', long: 'الأطول وقتًا', pages: 'الأكثر تصفحًا', follow: 'ميعاد المتابعة' };
const FILTERS = [
  ['heat', 'الاهتمام', { hot: 'مهتم جدًا', warm: 'مهتم' }],
  ['crm', 'المتابعة', { due: 'ميعادها جه', none: 'محدش كلمهم', ...Object.fromEntries(CRM), starred: 'مهمين', note: 'عليهم ملاحظة' }],
  ['contact', 'التواصل', { phone: 'ليه رقم', none: 'من غير رقم' }],
  ['push', 'الإشعارات', { yes: 'مفعّلها', no: 'مش مفعّلها' }],
  ['kind', 'الزائر', { new: 'أول مرة', back: 'راجع تاني' }],
  ['source', 'جاي من', SOURCE_AR],
  ['device', 'الجهاز', DEVICE_AR],
  ['min_cart', 'قيمة السلة', { 300: 'من 300 ج.م', 1000: 'من 1000 ج.م', 2000: 'من 2000 ج.م' }],
];
const KEYS = ['filter', 'q', 'sort', 'people', ...FILTERS.map((f) => f[0])];
const VIEWS = [ // ready-made questions the team asks every day
  { name: 'محتاجين مكالمة', v: { contact: 'phone', filter: 'abandoned', crm: 'none', sort: 'cart', people: '1' } },
  { name: 'مهتمين جدًا', v: { heat: 'hot', sort: 'score', people: '1' } },
  { name: 'متابعات النهاردة', v: { crm: 'due', sort: 'follow', people: '1' }, due: true },
];
const SAVED = 'bo.visitorViews';
const readSaved = () => { try { const x = JSON.parse(localStorage.getItem(SAVED) || '[]'); return Array.isArray(x) ? x.filter((y) => y?.name && y?.v).slice(0, 8) : []; } catch { return []; } };
const DEV = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };
const change = (now, was, min = 5) => (was >= min ? Math.round(((now - was) / was) * 100) : null);
const ago = (iso) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 1 ? 'دلوقتي' : m < 60 ? `من ${fmtNum(m)} د` : m < 1440 ? `من ${fmtNum(m / 60)} س` : `من ${fmtNum(m / 1440)} يوم`; };

function Seg({ options, value, onChange, label }) {
  return <div role="group" aria-label={label} className="scroll-x no-scrollbar flex gap-1 rounded-full bg-fg/[0.05] p-1">{options.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold ${value === k ? 'bg-elevated shadow-sm' : 'text-muted hover:text-fg'}`}>{l}</button>)}</div>;
}

function Kpis({ c, prev, compare, onPick }) {
  const list = [
    ['الزيارات', fmtNum(c.sessions), change(c.sessions, prev.sessions), false, { filter: 'all' }, `${fmtNum(c.visitors)} شخص · ${fmtNum(c.returning)} راجعين`],
    ['سابوا سلة', fmtNum(c.abandoned), change(c.abandoned, prev.abandoned), true, { filter: 'abandoned', sort: 'cart' }, `بقيمة ${fmtMoney(c.lostValue)}`],
    ['طلبوا', fmtNum(c.ordered), change(c.ordered, prev.ordered), false, { filter: 'ordered' }, c.realOrders != null ? `${fmtNum(c.realOrders)} طلب فعلي في النظام` : ''],
    ['نسبة الشراء', c.convRate == null ? '—' : `${c.convRate.toLocaleString('ar-EG')}٪`, prev.ordered >= 3 ? change(c.convRate, prev.convRate, 0.1) : null, false, null, `متوسط ${c.avgSeconds < 60 ? `${fmtNum(c.avgSeconds)} ث` : `${fmtNum(c.avgSeconds / 60)} د`} · ${c.avgPages.toLocaleString('ar-EG')} صفحة`],
    ['حصلتلهم مشكلة', fmtNum(c.errors), change(c.errors, prev.errors), true, { filter: 'error' }, 'خطأ في صفحة أو طلب فشل'],
  ];
  return (
    <div className="scroll-x no-scrollbar -mx-4 flex gap-3 px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 xl:grid-cols-5">
      {list.map(([label, v, d, inverse, pick, hint]) => {
        const Tag = pick ? 'button' : 'div';
        return <Tag key={label} {...(pick ? { type: 'button', onClick: () => onPick(pick) } : {})} className={`w-[168px] shrink-0 rounded-2xl border border-line bg-elevated p-3.5 text-start sm:w-auto ${pick ? 'transition hover:border-line-strong' : ''}`}>
          <p className="flex items-center justify-between gap-1 text-xs font-medium text-muted">{label}<span title={compare}><Delta value={d} inverse={inverse} /></span></p>
          <p className="mt-1 text-2xl font-bold tabular">{v}</p><p className="mt-0.5 truncate text-[11px] text-muted" title={hint}>{hint}</p>
        </Tag>;
      })}
    </div>
  );
}

function Row({ s, active, checked, onOpen, onCheck }) {
  const Dev = DEV[s.device] || Smartphone;
  const crm = CRM.find(([k]) => k === s.crm_status)?.[1];
  const what = s.orders > 0 ? `طلب ${s.order_numbers || ''}` : s.cart_items || (s.queries ? `بحث: ${s.queries}` : '');
  return (
    <li className={`flex items-stretch border-b border-line last:border-0 ${active ? 'bg-secondary/60' : 'hover:bg-fg/[0.025]'}`}>
      <label className="grid w-10 shrink-0 cursor-pointer place-items-center"><input type="checkbox" checked={checked} onChange={onCheck} aria-label={`اختار ${s.name || 'الزائر'}`} className="h-4 w-4 accent-[#F8620A]" /></label>
      <button type="button" onClick={onOpen} aria-current={active || undefined} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-start">
        <span className={`relative hidden h-10 w-10 shrink-0 place-items-center rounded-xl sm:grid ${s.live ? 'bg-emerald-50 text-emerald-700' : 'bg-fg/[0.06] text-muted'}`}><Dev className="h-[18px] w-[18px]" />{s.live && <span className="absolute -end-0.5 -top-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-elevated" />}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-bold">{!!s.starred && <Star className="h-3.5 w-3.5 shrink-0 fill-[#F8620A] text-[#F8620A]" aria-label="مهم" />}<span className="truncate">{s.name || <>زائر <span dir="ltr">#{s.vid.slice(0, 4).toUpperCase()}</span></>}</span><HeatTag s={s} />{s.errors > 0 && <span className="hidden shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 sm:inline">مشكلة</span>}</span>
          <span className={`mt-0.5 block truncate text-xs ${s.live ? 'text-emerald-700' : 'text-muted'}`}>{[s.live ? 'على الموقع دلوقتي' : ago(s.last_seen), SOURCE_AR[s.source] || s.source, placeOf(s), s.prior > 0 ? `زيارة ${fmtNum(s.prior + 1)}` : 'أول زيارة'].filter(Boolean).join(' · ')}</span>
          {(what || crm || s.follow_at) && <span className="mt-1 flex items-center gap-2 text-xs"><span className="truncate">{what}</span>{crm && <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">{crm}</span>}{s.follow_at && <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-amber-800"><CalendarClock className="h-3 w-3" />{s.follow_at.slice(5).split('-').reverse().join('/')}</span>}{s.crm_note && <StickyNote className="h-3 w-3 shrink-0 text-muted" aria-label="عليه ملاحظة" />}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5 pe-1"><span className={`text-sm font-bold tabular ${s.orders ? 'text-emerald-700' : 'text-amber-700'}`}>{s.cart_value > 0 ? fmtMoney(s.cart_value) : ''}</span><Stages s={s} /></span>
      </button>
      <span className="grid w-12 shrink-0 place-items-center">{s.phone && <a href={waLink(s.phone)} target="_blank" rel="noreferrer" aria-label={`واتساب ${s.name || ''}`} title="واتساب" className="grid h-9 w-9 place-items-center rounded-full text-[#128C4A] hover:bg-emerald-50"><MessageCircle className="h-[18px] w-[18px]" /></a>}</span>
    </li>
  );
}

function CartsTab({ range, onOpen }) {
  const { data, error, loading, reload } = useAdminApi(`/visitors/abandoned?range=${range}&limit=40`, { every: 60000 });
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <Skeleton className="h-64 w-full rounded-2xl" />;
  return <Abandoned ab={data} reload={reload} onOpen={onOpen} />;
}

const useWide = () => { const q = '(min-width: 1180px)'; const [w, setW] = useState(() => window.matchMedia(q).matches); useEffect(() => { const m = window.matchMedia(q); const f = () => setW(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return w; };

/** The visitors desk: numbers against the period before, a filtered and sortable list, and the whole visitor beside it with the follow-up. The view lives in the address, so it can be bookmarked or shared. */
export default function Visitors() {
  const toast = useToast();
  const wide = useWide();
  const [params, setParams] = useSearchParams();
  const get = (k, d = '') => params.get(k) || d;
  const visit = /^[A-Za-z0-9]{10,32}$/.test(get('visit')) ? get('visit') : '';
  const tab = TABS.some(([k]) => k === get('tab')) ? get('tab') : 'visitors';
  const range = RANGES.some(([k]) => k === get('range')) ? get('range') : 'today';
  const filter = get('filter', 'all'); const sort = get('sort', 'recent'); const page = Math.max(1, Number(get('page')) || 1);
  const [term, setTerm] = useState(get('q'));
  const dq = useDebounced(term.trim(), 350);
  const [sheet, setSheet] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [msg, setMsg] = useState(false);
  const [saved, setSaved] = useState(readSaved);
  const [alerts, setAlerts] = useState(null);
  const [showAlerts, setShowAlerts] = useState(false);
  const [exporting, setExporting] = useState(false);

  const patch = (p, { keepPage = false } = {}) => setParams((cur) => { const n = new URLSearchParams(cur); if (!keepPage) n.delete('page'); for (const [k, v] of Object.entries(p)) { if (v === '' || v == null || (k === 'filter' && v === 'all') || (k === 'sort' && v === 'recent') || (k === 'tab' && v === 'visitors') || (k === 'range' && v === 'today')) n.delete(k); else n.set(k, v); } return n; }, { replace: true });
  const setView = (v) => { setTerm(v.q || ''); setPicked(new Set()); patch({ ...Object.fromEntries(KEYS.map((k) => [k, ''])), tab: '', ...v }); };
  useEffect(() => { if (dq !== get('q')) patch({ q: dq }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = new URLSearchParams({ range });
  for (const k of KEYS) if (get(k)) query.set(k, get(k));
  const { data, error, loading, reload } = useAdminApi(tab === 'visitors' || tab === 'insights' ? `/visitors?${query}&page=${page}` : null, { every: 30000 });
  const [stats, setStats] = useState(null); // comes with page 1 only
  useEffect(() => { if (data?.stats) setStats(data.stats); if (data?.alerts) setAlerts(data.alerts); }, [data]);
  const st = stats?.range === range ? stats : null; const c = st?.cards;
  const open = (sid) => patch({ visit: sid, tab: '' }, { keepPage: true });
  const close = () => patch({ visit: '' }, { keepPage: true });
  const seen = () => adminApi('/visitors/alerts/seen', { method: 'POST' }).then(() => setAlerts((a) => a && { ...a, unseen: 0, items: a.items.map((x) => ({ ...x, seen: 1 })) })).catch(() => {});
  const active = FILTERS.filter(([k, , o]) => o[get(k)]);
  const canSave = active.length > 0 || filter !== 'all' || sort !== 'recent' || !!get('q') || get('people') === '1';
  const store = (list) => { setSaved(list); try { localStorage.setItem(SAVED, JSON.stringify(list)); } catch { /* this visit only */ } };
  const [naming, setNaming] = useState(null);
  const saveView = (e) => { e.preventDefault(); const name = naming.trim().slice(0, 24); if (!name) return; store([...saved.filter((x) => x.name !== name), { name, v: Object.fromEntries(KEYS.filter((k) => get(k)).map((k) => [k, get(k)])) }].slice(-8)); setNaming(null); toast({ tone: 'success', title: `اتحفظ «${name}»` }); };
  const isView = (v) => KEYS.every((k) => (v[k] || '') === get(k));
  const download = async () => { setExporting(true); try { const url = await adminBlobUrl(`/visitors/export?${query}`); const a = document.createElement('a'); a.href = url; a.download = `twist-visitors-${range}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); } catch (e) { toast({ tone: 'error', title: e.message }); } finally { setExporting(false); } };
  const rows = data?.sessions || [];
  const allOn = rows.length > 0 && rows.every((s) => picked.has(s.id));
  const toggle = (id) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; });
  const compare = range === 'today' ? 'مقارنة بامبارح لحد نفس الوقت' : range === 'yesterday' ? 'مقارنة باليوم اللي قبله' : 'مقارنة بالفترة اللي قبلها';
  const views = useMemo(() => [...VIEWS, ...saved.map((x) => ({ ...x, mine: true }))], [saved]);
  const icon = 'grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-elevated hover:border-line-strong disabled:opacity-50';
  const chip = (on) => `inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold ${on ? 'border-fg bg-fg text-canvas' : 'border-line bg-elevated hover:border-line-strong'}`;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <div className="me-auto flex items-center gap-3"><h1 className="text-2xl font-bold">الزوار</h1>
          {c && <button type="button" onClick={() => patch({ filter: 'live', tab: '' })} className="inline-flex h-8 items-center gap-2 rounded-full bg-emerald-50 px-3 text-[13px] font-bold text-emerald-800"><span className="relative flex h-2 w-2">{c.live > 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60 motion-reduce:hidden" />}<span className="relative h-2 w-2 rounded-full bg-emerald-600" /></span>{fmtNum(c.live)} على الموقع دلوقتي</button>}
        </div>
        <div className="max-sm:order-2 max-sm:w-full"><Seg label="الفترة" options={RANGES} value={range} onChange={(v) => patch({ range: v })} /></div>
        <div className="flex gap-2 max-sm:order-1">
          {alerts?.items?.length > 0 && <button type="button" onClick={() => setShowAlerts((x) => !x)} aria-expanded={showAlerts} aria-label={`التنبيهات (${alerts.unseen || 0} جديد)`} title="التنبيهات" className={`${icon} relative`}><Bell className="h-[18px] w-[18px]" />{alerts.unseen > 0 && <span className="absolute -end-1 -top-1 rounded-full bg-sale px-1.5 text-[11px] font-bold text-on-sale">{fmtNum(alerts.unseen)}</span>}</button>}
          <button type="button" onClick={download} disabled={exporting} aria-label="نزّل القائمة Excel" title="نزّل القائمة Excel" className={icon}><Download className="h-[18px] w-[18px]" /></button>
          <button type="button" onClick={reload} aria-label="تحديث" title="تحديث" className={icon}><RefreshCw className={`h-[18px] w-[18px] ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
      </header>

      <nav className="scroll-x no-scrollbar flex gap-5 border-b border-line" aria-label="أقسام الزوار">{TABS.map(([k, l]) => <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => patch({ tab: k, visit: '' })} className={`-mb-px h-11 shrink-0 border-b-2 text-sm font-semibold ${tab === k ? 'border-[#F8620A] text-fg' : 'border-transparent text-muted hover:text-fg'}`}>{l}</button>)}</nav>
      {showAlerts && <AlertsBar alerts={alerts} onSeen={seen} onOpen={open} />}

      {tab === 'silent' && <SilentVisitors range={range} onOpen={open} />}
      {tab === 'carts' && <CartsTab range={range} onOpen={open} />}
      {tab === 'insights' && <>{st && <VisitorSummary st={st} onPick={(v) => setView(v)} />}<Insights range={range} onSearch={(q) => setView({ q })} onOpen={open} /></>}

      {tab === 'visitors' && (error && !data ? <ErrorState error={error} onRetry={reload} /> : <>
        {!c ? <Skeleton className="h-60 w-full rounded-2xl" /> : <><Kpis c={c} prev={st.prev} compare={compare} onPick={(v) => patch(v)} /><VisitorChart key={range} series={st.series} /></>}

        <div className="scroll-x no-scrollbar -mx-4 flex gap-2 px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {views.map((x) => <span key={x.name} className="inline-flex shrink-0 items-center"><button type="button" aria-pressed={isView(x.v)} onClick={() => setView(isView(x.v) ? {} : x.v)} className={chip(isView(x.v))}><Bookmark className="h-3.5 w-3.5" />{x.name}{x.due && c?.due > 0 && <span className="rounded-full bg-sale px-1.5 text-[11px] font-bold text-on-sale">{fmtNum(c.due)}</span>}</button>{x.mine && <button type="button" onClick={() => store(saved.filter((y) => y.name !== x.name))} aria-label={`امسح ${x.name}`} className="grid h-8 w-7 place-items-center text-muted hover:text-fg"><X className="h-3.5 w-3.5" /></button>}</span>)}
          {canSave && (naming == null ? <button type="button" onClick={() => setNaming('')} className="h-9 shrink-0 px-2 text-[13px] font-semibold text-brand">+ احفظ الفلتر ده</button>
            : <form onSubmit={saveView} className="flex shrink-0 gap-1.5"><input autoFocus value={naming} maxLength={24} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setNaming(null)} placeholder="اسم الفلتر" aria-label="اسم الفلتر" className="h-9 w-36 rounded-full border border-line bg-elevated px-3 text-sm" /><button type="submit" className="h-9 rounded-full bg-fg px-4 text-[13px] font-bold text-canvas">احفظ</button></form>)}
        </div>

        <div className={wide ? 'grid grid-cols-[minmax(0,1fr)_400px] items-start gap-4' : ''}>
          <section className="min-w-0 rounded-2xl border border-line bg-elevated" aria-label="قائمة الزوار">
            <div className="space-y-2.5 border-b border-line p-3">
              <div className="flex flex-wrap gap-2">
                <SearchInput value={term} onChange={setTerm} placeholder="اسم، رقم، منتج، مدينة، رقم طلب، ملاحظة" className="min-w-[200px] flex-1" />
                <select value={sort} onChange={(e) => patch({ sort: e.target.value })} aria-label="الترتيب" className="h-11 rounded-xl border border-line-strong bg-elevated px-3 text-sm font-medium">{Object.entries(SORTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <button type="button" onClick={() => setSheet(true)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong px-3.5 text-sm font-semibold"><SlidersHorizontal className="h-4 w-4" />فلاتر{active.length > 0 && <span className="rounded-full bg-[#F8620A] px-1.5 text-xs font-bold text-white">{fmtNum(active.length)}</span>}</button>
                <button type="button" aria-pressed={get('people') === '1'} onClick={() => patch({ people: get('people') === '1' ? '' : '1' })} title="كل شخص مرة واحدة بدل كل زيارة لوحدها" className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold ${get('people') === '1' ? 'border-fg bg-fg text-canvas' : 'border-line-strong'}`}><Users className="h-4 w-4" />شخص مرة واحدة</button>
              </div>
              <div className="scroll-x no-scrollbar flex gap-1.5">{STAGES.map(([k, l, n]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => patch({ filter: k })} className={chip(filter === k)}>{l}{c && <span className={`text-xs tabular ${filter === k ? 'opacity-80' : 'text-muted'}`}>{fmtNum(c[n])}</span>}</button>)}</div>
              {active.length > 0 && <div className="flex flex-wrap items-center gap-1.5">{active.map(([k, l, o]) => <button key={k} type="button" onClick={() => patch({ [k]: '' })} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-secondary px-3 text-xs font-semibold">{l}: {o[get(k)]}<X className="h-3 w-3" aria-label="شيل" /></button>)}<button type="button" onClick={() => patch(Object.fromEntries(FILTERS.map((f) => [f[0], ''])))} className="px-2 text-xs font-semibold text-brand">امسح الكل</button></div>}
            </div>
            <div className="flex h-11 items-center gap-2 border-b border-line pe-3 text-xs text-muted">
              <label className="grid h-full w-10 cursor-pointer place-items-center"><input type="checkbox" checked={allOn} onChange={() => setPicked((p) => { const n = new Set(p); rows.forEach((s) => (allOn ? n.delete(s.id) : n.add(s.id))); return n; })} aria-label="اختار كل الصفحة" className="h-4 w-4 accent-[#F8620A]" /></label>
              {picked.size ? <><b className="text-fg">{fmtNum(picked.size)} متحددين</b><button type="button" onClick={() => setMsg(true)} disabled={picked.size > 200} className="ms-auto inline-flex h-8 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-bold text-white disabled:opacity-50"><Send className="h-3.5 w-3.5" />ابعتلهم رسالة على الموقع</button><button type="button" onClick={() => setPicked(new Set())} className="px-2 font-semibold text-fg">إلغاء</button></> : <span>{data ? `${fmtNum(data.total)} ${get('people') === '1' ? 'شخص' : 'زيارة'}` : ''}</span>}
            </div>
            {loading && !data ? <div className="space-y-2 p-3">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
              : !rows.length ? <EmptyState icon={Compass} title={canSave ? 'مفيش حد بالفلتر ده' : 'لسه مفيش زيارات في الفترة دي'} body={canSave ? 'جرّب فترة أطول أو شيل فلتر.' : 'أول ما حد يفتح الموقع هيظهر هنا.'} />
                : <ul>{rows.map((s) => <Row key={s.id} s={s} active={visit === s.id} checked={picked.has(s.id)} onOpen={() => open(s.id)} onCheck={() => toggle(s.id)} />)}</ul>}
            {data?.pages > 1 && <div className="px-4 pb-4"><Pagination page={page} pages={data.pages} onChange={(p) => { patch({ page: p }, { keepPage: true }); }} /></div>}
          </section>
          {wide && <aside className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-2xl border border-line bg-elevated" aria-label="تفاصيل الزائر">
            {visit ? <VisitorDetail key={visit} sid={visit} onClose={close} onOpen={open} onChanged={reload} /> : <div className="p-4"><p className="mb-3 text-sm text-muted">اختار زائر من القائمة تشوف سلته ورحلته وتسجّل المتابعة.</p><LiveFeed onOpen={open} /></div>}
          </aside>}
        </div>
        <p className="text-center text-xs text-muted">الزيارات بتتحفظ 45 يوم. أرقام التليفونات المكتوبة في البحث بتتخفى. {st && `آخر تحديث ${stamp(new Date().toISOString())}`}</p>
      </>)}

      {!wide && visit && tab === 'visitors' && <Sheet open onClose={close} hideHeader desktop="end" size="md" bodyClassName="!p-0"><VisitorDetail key={visit} sid={visit} onClose={close} onOpen={open} onChanged={reload} /></Sheet>}
      {sheet && <Sheet open onClose={() => setSheet(false)} title="فلاتر الزوار" description={data ? `${fmtNum(data.total)} نتيجة` : ''} footer={<div className="flex gap-2"><button type="button" onClick={() => patch(Object.fromEntries(FILTERS.map((f) => [f[0], ''])))} className="h-12 flex-1 rounded-full border border-line text-sm font-bold">امسح الكل</button><button type="button" onClick={() => setSheet(false)} className="h-12 flex-[2] rounded-full bg-fg text-sm font-bold text-canvas">اعرض {data ? fmtNum(data.total) : ''}</button></div>}>
        <div className="space-y-4">{FILTERS.map(([k, l, o]) => <fieldset key={k}><legend className="mb-1.5 text-sm font-bold">{l}</legend><div className="flex flex-wrap gap-1.5">{Object.entries(o).map(([v, t]) => <button key={v} type="button" aria-pressed={get(k) === v} onClick={() => patch({ [k]: get(k) === v ? '' : v })} className={chip(get(k) === v)}>{t}</button>)}</div></fieldset>)}</div>
      </Sheet>}
      {msg && <GroupSheet sids={[...picked]} segment="all" count={picked.size} onClose={() => setMsg(false)} onSent={() => { setPicked(new Set()); reload(); }} />}
    </div>
  );
}
