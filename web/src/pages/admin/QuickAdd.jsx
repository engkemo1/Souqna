import { useEffect, useMemo, useState } from 'react';
import { PageHeader, SearchInput } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import { Segmented, Switch } from '../../components/ui/Field.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum } from './adminApi.js';

const time = (s) => (s == null ? '—' : s < 60 ? `${fmtNum(s)} ث` : `${fmtNum(Math.floor(s / 60))} د ${fmtNum(s % 60)} ث`);
const Fact = ({ label, value }) => <div className="rounded-2xl border border-line bg-elevated p-4"><p className="text-[13px] text-muted">{label}</p><p className="mt-1 text-2xl font-extrabold tabular">{value}</p></div>;
const Names = ({ list }) => <p className="mt-2 text-sm leading-7 text-muted">{list.map((s) => (s.path ? `${s.name} (${s.path})` : s.name)).join('، ')}</p>;

/** Switch «الإضافة السريعة» on for chosen shops, see whether it really saves time, and see what is wrong with the sections. */
export default function AdminQuickAdd() {
  const { data, error, reload } = useAdminApi('/products/quick-add'); const toast = useToast();
  const [mode, setMode] = useState('off'); const [on, setOn] = useState(new Set()); const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [saved, setSaved] = useState(null);
  const now = saved || data;
  useEffect(() => { if (now) { setMode(now.mode); setOn(new Set(now.stores)); } }, [now]);
  const list = useMemo(() => (now?.items || []).filter((s) => !q.trim() || s.name.includes(q.trim()) || s.slug.includes(q.trim().toLowerCase())).sort((a, b) => Number(b.picked) - Number(a.picked) || b.added - a.added), [now, q]);
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!now) return <Skeleton className="h-64" />;
  const dirty = mode !== now.mode || on.size !== now.stores.length || now.stores.some((x) => !on.has(x));
  const save = async () => { setBusy(true); try { setSaved(await adminApi('/products/quick-add', { method: 'PUT', body: { mode, stores: [...on] } })); toast({ title: 'اتحفظ' }); } catch (e) { toast({ tone: 'error', title: e.message }); } finally { setBusy(false); } };
  const h = now.sections;
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="الإضافة السريعة" subtitle="شاشة أقصر لإضافة المنتجات. مقفولة لحد ما تفتحها، والشاشة القديمة موجودة زي ما هي." actions={<Button loading={busy} disabled={!dirty || (mode === 'some' && !on.size)} onClick={save}>حفظ</Button>} className="!mb-0" />
      <Segmented value={mode} onChange={setMode} ariaLabel="مين يشوفها" options={[{ value: 'off', label: 'مقفولة' }, { value: 'some', label: `محلات محددة (${fmtNum(on.size)})` }, { value: 'all', label: 'كل المحلات' }]} />
      <div className="grid grid-cols-3 gap-3"><Fact label="منتجات اتضافت بيها" value={fmtNum(now.added)} /><Fact label="وقت المنتج الواحد" value={time(now.seconds)} /><Fact label="مرات الفتح" value={fmtNum(now.opens)} /></div>
      {mode === 'some' && (
        <div className="space-y-3"><SearchInput value={q} onChange={setQ} placeholder="دوّر على محل" />
          <ul className="divide-y divide-line rounded-2xl border border-line bg-elevated">
            {list.map((s) => <li key={s.id} className="px-4 py-3"><Switch checked={on.has(s.id)} onChange={(v) => setOn((o) => { const n = new Set(o); if (v) n.add(s.id); else n.delete(s.id); return n; })} label={s.name} description={`${fmtNum(s.products)} منتج${s.added ? ` · ضاف بيها ${fmtNum(s.added)} · ${time(s.seconds)} للمنتج` : s.opens ? ' · فتحها ولسه ماضافش' : ''}`} /></li>)}
          </ul></div>
      )}
      <section className="rounded-2xl border border-line bg-elevated p-5">
        <h2 className="text-lg font-bold">حالة الأقسام</h2>
        <p className="mt-1 text-sm text-muted">{fmtNum(h.leaves)} قسم المحل بيختار منهم: {fmtNum(h.empty.length)} فاضي، و{fmtNum(h.thin)} فيه أقل من {fmtNum(h.min)} منتجات.</p>
        {h.twins.length > 0 && <div className="mt-4"><h3 className="font-semibold">أقسام مكررة</h3><ul className="mt-2 space-y-1.5 text-sm text-muted">{h.twins.map((g) => <li key={g[0].slug}>{g.map((s) => `${s.name} (${fmtNum(s.n)})`).join('  =  ')}</li>)}</ul></div>}
        {h.blocked.length > 0 && <div className="mt-4"><h3 className="font-semibold">أقسام فيها منتجات والمحل مش قادر يختارها من الشاشة القديمة</h3><p className="mt-1 text-[13px] text-muted">السبب إن اتضاف تحتها قسم فرعي.</p><Names list={h.blocked} /></div>}
        {h.empty.length > 0 && <details className="mt-4"><summary className="cursor-pointer font-semibold">الأقسام الفاضية ({fmtNum(h.empty.length)})</summary><Names list={h.empty} /></details>}
      </section>
    </div>
  );
}
