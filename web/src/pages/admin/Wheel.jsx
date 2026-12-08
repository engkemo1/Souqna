import { useMemo, useState } from 'react';
import { Ban, Gift, Pencil, Plus, RotateCcw, Search, ShieldAlert, Ticket, Trash2, Users, Wallet } from 'lucide-react';
import { PageHeader, Panel, KpiCard } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { Field, Input, Switch, Segmented } from '../../components/ui/Field.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum, fmtMoney, fmtDateTime } from './adminApi.js';

const COLORS = ['#F8620A', '#03244D', '#FF8A3D', '#0B3D91', '#C2410C', '#1D4ED8', '#EA580C', '#1E3A8A'];
const NONE_COLOR = '#94A3B8';
const TYPE_AR = { percentage: 'نسبة %', fixed: 'مبلغ ثابت', free_shipping: 'شحن مجاني' };
const EMPTY = { type: 'percentage', value: 5, max_discount: 40, min_subtotal: 500, days: 7, daily: 30, weight: 10, active: true };
const ERR = {
  percent_range: 'النسبة من 1 إلى 100', value_required: 'اكتب قيمة صحيحة', daily_required: 'لازم حد يومي (بيحميك من التكلفة المفتوحة)', weight_range: 'الوزن من 0 إلى 1000',
  days_range: 'الصلاحية من 1 إلى 60 يوم', type_invalid: 'اختار النوع', too_many: 'أقصى عدد جوايز شغالة على العجلة 12', last_prize: 'لازم تفضل جايزة حقيقية واحدة شغالة على الأقل',
  none_permanent: 'شريحة «حظ أفضل» ثابتة ومينفعش تتحذف', already_used: 'الكوبون اتستخدم في طلب فعلًا، مينفعش يتلغى', phone_invalid: 'رقم موبايل مصري غير صحيح', no_coupon: 'مفيش كوبون لللفّة دي',
};
const num = (v) => (v === '' || v == null ? null : Number(v));
const today = () => new Date().toISOString().slice(0, 10);
const errText = (x) => { const first = Object.values(x?.fields || {})[0]; return ERR[first] || x?.message || 'حصل خطأ'; };

const describe = (p) => (p.type === 'none' ? 'حظ أفضل المرة الجاية' : p.type === 'free_shipping' ? 'شحن مجاني' : p.type === 'fixed' ? `خصم ${fmtMoney(p.value)}` : `خصم ${fmtNum(p.value)}٪${p.max_discount ? ` (حتى ${fmtMoney(p.max_discount)})` : ''}`);

/** What the customer will read for this prize (same wording the server prints on the wheel). */
function preview(f) {
  const parts = [];
  if (Number(f.min_subtotal) > 0) parts.push(`للطلبات من ${fmtMoney(f.min_subtotal)}`);
  if (f.type === 'percentage' && Number(f.max_discount) > 0) parts.push(`بحد أقصى خصم ${fmtMoney(f.max_discount)}`);
  parts.push('استخدام واحد', `صالح ${fmtNum(f.days || 7)} أيام`);
  return parts.join(' · ');
}

function PrizeSheet({ prize, prizes, onClose, onSaved }) {
  const toast = useToast();
  const isNew = prize === 'new';
  const [f, setF] = useState(null);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(null);
  if (prize !== last) {
    setLast(prize);
    setF(prize ? (isNew ? { ...EMPTY } : { ...EMPTY, ...prize, max_discount: prize.max_discount ?? '', daily: prize.daily ?? '' }) : null);
    setErrs({});
  }
  const isNone = !isNew && prize?.type === 'none';
  // The chance this prize would have, given the other prizes that are on
  const chance = useMemo(() => {
    if (!f) return 0;
    const others = (prizes || []).filter((p) => p.active && p.id !== prize?.id).reduce((s, p) => s + (p.weight > 0 ? p.weight : 0), 0);
    const w = f.active || isNone ? Math.max(0, Number(f.weight) || 0) : 0;
    return others + w > 0 ? Math.round((w / (others + w)) * 1000) / 10 : 0;
  }, [f, prizes, prize, isNone]);
  const save = async (e) => {
    e?.preventDefault(); setBusy(true); setErrs({});
    const body = isNone ? { weight: Number(f.weight) || 0 } : { type: f.type, value: Number(f.value) || 0, max_discount: f.type === 'percentage' ? num(f.max_discount) : null, min_subtotal: Number(f.min_subtotal) || 0, days: Number(f.days) || 7, daily: num(f.daily), weight: Number(f.weight) || 0, active: f.active };
    try {
      await (isNew ? adminApi('/wheel/prizes', { method: 'POST', body }) : adminApi(`/wheel/prizes/${prize.id}`, { method: 'PUT', body }));
      toast({ title: isNew ? 'اتضافت الجايزة' : 'اتحفظت' }); onSaved(); onClose();
    } catch (x) {
      setErrs(Object.fromEntries(Object.entries(x.fields || {}).map(([k, v]) => [k, ERR[v] || 'قيمة غير صحيحة'])));
      toast({ tone: 'error', title: errText(x) });
    }
    setBusy(false);
  };
  return (
    <Sheet open={!!prize} onClose={onClose} title={isNew ? 'جايزة جديدة' : isNone ? 'شريحة «حظ أفضل»' : `تعديل: ${describe(prize || {})}`} side="end" size="lg"
      footer={<div className="flex gap-2"><Button full loading={busy} onClick={save}>{isNew ? 'إضافة الجايزة' : 'حفظ'}</Button><Button variant="outline" onClick={onClose}>إلغاء</Button></div>}>
      {f && (
        <form onSubmit={save} className="space-y-5 py-4">
          {isNone ? (
            <p className="rounded-xl bg-surface p-3 text-[13px] text-muted">دي الشريحة اللي مفيهاش جايزة. بتفضل موجودة دايمًا، وبتطلع للعميل لما كل الجوايز تخلص حدّها اليومي. تقدر تغيّر وزنها بس: كل ما زاد، قلّت فرص باقي الجوايز.</p>
          ) : (
            <>
              <Field label="نوع الجايزة"><Segmented value={f.type} onChange={(v) => setF({ ...f, type: v })} className="w-full [&>button]:flex-1" options={Object.entries(TYPE_AR).map(([value, label]) => ({ value, label }))} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                {f.type !== 'free_shipping' && <Field label={f.type === 'percentage' ? 'النسبة %' : 'قيمة الخصم (ج.م)'} error={errs.value}><Input type="number" dir="ltr" min={1} max={f.type === 'percentage' ? 100 : 5000} value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} className="text-start" /></Field>}
                {f.type === 'percentage' && <Field label="أقصى خصم (ج.م)" error={errs.max_discount} hint="مهم: من غيره مفيش سقف لتكلفة الجايزة"><Input type="number" dir="ltr" min={1} value={f.max_discount} onChange={(e) => setF({ ...f, max_discount: e.target.value })} className="text-start" /></Field>}
                <Field label="أقل قيمة للطلب (ج.م)" error={errs.min_subtotal}><Input type="number" dir="ltr" min={0} value={f.min_subtotal} onChange={(e) => setF({ ...f, min_subtotal: e.target.value })} className="text-start" /></Field>
                <Field label="صلاحية الكوبون (أيام)" error={errs.days}><Input type="number" dir="ltr" min={1} max={60} value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} className="text-start" /></Field>
                <Field label="الحد اليومي (كوبونات في اليوم)" error={errs.daily} hint="لما يخلص، الجايزة بتختفي من السحب لحد بكرة"><Input type="number" dir="ltr" min={1} value={f.daily} onChange={(e) => setF({ ...f, daily: e.target.value })} className="text-start" /></Field>
              </div>
            </>
          )}
          <Field label="الوزن (قد إيه الفرصة)" error={errs.weight} hint={`رقم نسبي بين الجوايز. بالأوزان الحالية فرصتها حوالي ${fmtNum(chance)}٪ (لحد ما يخلص حدها اليومي)`}>
            <Input type="number" dir="ltr" min={0} max={1000} value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} className="text-start" />
          </Field>
          {!isNone && <Switch checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="الجايزة شغالة على العجلة" description="لو وقّفتها بتختفي من العجلة ومش بتتسحب، والكوبونات اللي اتوزعت قبل كده بتفضل شغالة" />}
          {errs.active && <p className="text-sm font-semibold text-red-700">{errs.active}</p>}
          {!isNone && (
            <div className="rounded-xl bg-[#03244D] p-3 text-white">
              <p className="text-[11px] text-white/70">العميل هيشوف:</p>
              <p className="mt-0.5 font-bold">{describe({ ...f, value: Number(f.value) || 0, max_discount: f.type === 'percentage' ? Number(f.max_discount) || null : null })}</p>
              <p className="text-[12.5px] text-white/80">{preview(f)}</p>
            </div>
          )}
          <p className="rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">الخصم ده على حساب Twist (زي كوبونات المنصة): المحل بياخد حقه كامل وإنت بتعوّضه.</p>
        </form>
      )}
    </Sheet>
  );
}

function spinStatus(s) {
  if (!s.code) return { tone: 'neutral', text: 'مفيش جايزة' };
  if (s.voided) return { tone: 'danger', text: 'اتلغى' };
  if (s.usage_count > 0) return { tone: 'success', text: 'اتستخدم' };
  if (s.ends_at && s.ends_at < today()) return { tone: 'neutral', text: 'انتهى' };
  return { tone: 'info', text: 'لسه صالح' };
}

function Spins({ onChanged }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const { data, error, loading, reload } = useAdminApi(`/wheel/spins?limit=100${applied ? `&phone=${encodeURIComponent(applied)}` : ''}`);
  const act = async (label, call, confirm) => {
    if (confirm && !window.confirm(confirm)) return;
    try { await call(); toast({ title: label }); reload(); onChanged(); } catch (x) { toast({ tone: 'error', title: errText(x) }); }
  };
  const items = data?.items || [];
  return (
    <Panel title="آخر اللفّات" subtitle="كل لفّة: الرقم والجايزة والكود وحالته. تقدر تلغي كوبون لسه ما اتستخدمش، أو تسمح لرقم يلف تاني، أو تحظره."
      action={<form onSubmit={(e) => { e.preventDefault(); setApplied(q.trim()); }} className="flex gap-2"><div className="w-44"><Input dir="ltr" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث برقم الموبايل" size="sm" className="text-start text-sm" /></div><Button size="sm" variant="secondary" icon={Search} type="submit">بحث</Button></form>}>
      {error && !data ? <ErrorState error={error} onRetry={reload} compact /> : loading && !data ? <Skeleton className="h-40 w-full rounded-xl" /> : !items.length ? <EmptyState compact icon={Gift} title="مفيش لفّات" body={applied ? 'مفيش لفّة بالرقم ده.' : 'لما العملاء يبدأوا يلفوا العجلة هتظهر هنا.'} /> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b border-line text-start text-[12px] text-muted"><th className="py-2 text-start font-medium">الموبايل</th><th className="text-start font-medium">الجايزة</th><th className="text-start font-medium">الكود</th><th className="text-start font-medium">الحالة</th><th className="text-start font-medium">الوقت</th><th /></tr></thead>
            <tbody>
              {items.map((s) => {
                const st = spinStatus(s);
                return (
                  <tr key={s.id} className="border-b border-line/60 last:border-0">
                    <td className="py-2.5 font-mono" dir="ltr">{s.phone}</td>
                    <td className="font-semibold">{s.label}</td>
                    <td className="font-mono text-[13px]" dir="ltr">{s.code || '—'}</td>
                    <td><Badge tone={st.tone} size="sm">{st.text}</Badge></td>
                    <td className="text-[12px] text-muted">{fmtDateTime(s.created_at)}</td>
                    <td>
                      <div className="flex justify-end gap-1">
                        {s.code && !s.voided && !(s.usage_count > 0) && <Button size="xs" variant="outline" icon={Ban} onClick={() => act('اتلغى الكوبون', () => adminApi(`/wheel/spins/${s.id}/void`, { method: 'POST' }), `إلغاء كوبون ${s.code}؟ هيبطّل يشتغل.`)}>إلغاء</Button>}
                        {!(s.usage_count > 0) && <Button size="xs" variant="outline" icon={RotateCcw} onClick={() => act('الرقم يقدر يلف تاني', () => adminApi(`/wheel/spins/${s.id}/reset`, { method: 'POST' }), `السماح للرقم ${s.phone} يلف مرة تانية؟ ${s.code ? 'الكوبون الحالي هيتلغى.' : ''}`)}>لفّة جديدة</Button>}
                        <Button size="xs" variant="danger-ghost" icon={ShieldAlert} onClick={() => act('اتحظر الرقم', () => adminApi('/wheel/blocked', { method: 'POST', body: { phone: s.phone, note: 'من سجل اللفّات' } }), `حظر ${s.phone} من العجلة؟`)}>حظر</Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export default function Wheel() {
  const { data, error, loading, reload } = useAdminApi('/wheel');
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const prizes = data?.prizes || [];
  const active = prizes.filter((p) => p.active && p.chance > 0);
  const colorOf = (p) => (p.type === 'none' ? NONE_COLOR : COLORS[prizes.filter((x) => x.type !== 'none').indexOf(p) % COLORS.length]);

  const toggle = async (v) => {
    setBusy(true);
    try { await adminApi('/wheel/enabled', { method: 'PUT', body: { enabled: v } }); toast({ title: v ? 'العجلة شغالة دلوقتي' : 'العجلة اتقفلت' }); reload(); } catch (x) { toast({ tone: 'error', title: errText(x) }); }
    setBusy(false);
  };
  const remove = async (p) => {
    if (!window.confirm(`حذف جايزة «${describe(p)}»؟ اللفّات اللي حصلت قبل كده بتفضل في السجل.`)) return;
    try { await adminApi(`/wheel/prizes/${p.id}`, { method: 'DELETE' }); toast({ title: 'اتحذفت' }); reload(); } catch (x) { toast({ tone: 'error', title: errText(x) }); }
  };
  const quickActive = async (p, v) => {
    try { await adminApi(`/wheel/prizes/${p.id}`, { method: 'PUT', body: { type: p.type, value: p.value, max_discount: p.max_discount, min_subtotal: p.min_subtotal, days: p.days, daily: p.daily, weight: p.weight, active: v } }); reload(); } catch (x) { toast({ tone: 'error', title: errText(x) }); }
  };
  const block = async (e) => {
    e.preventDefault();
    try { await adminApi('/wheel/blocked', { method: 'POST', body: { phone } }); toast({ title: 'اتحظر الرقم' }); setPhone(''); reload(); } catch (x) { toast({ tone: 'error', title: errText(x) }); }
  };
  const unblock = async (ph) => { try { await adminApi(`/wheel/blocked/${ph}`, { method: 'DELETE' }); toast({ title: 'اتفك الحظر' }); reload(); } catch (x) { toast({ tone: 'error', title: errText(x) }); } };

  return (
    <div className="space-y-6">
      <PageHeader title="عجلة الحظ" subtitle="العميل بيلف العجلة مرة واحدة لكل رقم موبايل ويكسب كوبون حقيقي بشروطه. من هنا بتشغّلها وتتحكم في الجوايز وفرصها وتكلفتها." actions={<Button icon={Plus} onClick={() => setEdit('new')}>جايزة جديدة</Button>} />

      <div className={`rounded-2xl border p-4 sm:p-5 ${data?.enabled ? 'border-emerald-300 bg-emerald-50' : 'border-line bg-elevated'}`}>
        {loading && !data ? <Skeleton className="h-12 w-full" /> : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className={`grid h-11 w-11 place-items-center rounded-2xl ${data?.enabled ? 'bg-emerald-600 text-white' : 'bg-fg/[0.08] text-muted'}`}><Gift className="h-5 w-5" /></span>
              <div>
                <p className="font-bold">{data?.enabled ? 'العجلة شغالة وبتظهر للعملاء في الصفحة الرئيسية' : 'العجلة مقفولة ومش ظاهرة للعملاء'}</p>
                <p className="text-[13px] text-muted">{data?.enabled ? 'قفلها في أي وقت: الكوبونات اللي اتوزعت بتفضل شغالة.' : 'جهّز الجوايز تحت وبعدين شغّلها.'}</p>
              </div>
            </div>
            <Switch checked={!!data?.enabled} onChange={toggle} disabled={busy} label={data?.enabled ? 'شغالة' : 'مقفولة'} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label="لفّات النهارده" value={data?.stats.today || 0} icon={Gift} tone="accent" loading={loading && !data} />
        <KpiCard label="إجمالي اللفّات" value={data?.stats.total || 0} icon={Users} tone="brand" loading={loading && !data} />
        <KpiCard label="كوبونات اتوزعت" value={data?.stats.coupons || 0} icon={Ticket} tone="sky" loading={loading && !data} />
        <KpiCard label="اتستخدمت في طلبات" value={data?.stats.used || 0} icon={Ticket} tone="violet" loading={loading && !data} hint={data?.stats.coupons ? `${fmtNum(Math.round((data.stats.used / data.stats.coupons) * 100))}٪ من الموزّع` : undefined} />
        <KpiCard label="التكلفة الفعلية (خصم)" value={data?.stats.cost || 0} format={(n) => fmtMoney(n)} icon={Wallet} tone="accent" loading={loading && !data} />
      </div>

      <Panel title="الجوايز وفرصها" subtitle="الشرايح بتظهر للعميل متساوية على العجلة، لكن الفرص الحقيقية بتتحدد بالوزن. كل جايزة ليها حد يومي، ولما يخلص بتختفي من السحب.">
        {data && (
          <>
            <div className="mb-1 flex h-4 overflow-hidden rounded-full bg-fg/[0.06]" role="img" aria-label="توزيع الفرص">
              {active.map((p) => <div key={p.id} style={{ width: `${p.chance}%`, background: colorOf(p) }} title={`${describe(p)}: ${p.chance}٪`} />)}
            </div>
            <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">
              {active.map((p) => <span key={p.id} className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: colorOf(p) }} />{describe(p)} <b className="text-fg">{fmtNum(p.chance)}٪</b></span>)}
            </div>
            <div className={`mb-4 rounded-xl p-3 text-[13px] ${data.odds.unbounded ? 'bg-red-50 text-red-900' : 'bg-amber-50 text-amber-900'}`}>
              {data.odds.unbounded
                ? 'تنبيه: فيه جايزة من غير سقف خصم أو من غير حد يومي، فالتكلفة اليومية ممكن تبقى مفتوحة. حط سقف لكل جايزة.'
                : <>أقصى تكلفة نظرية في اليوم لو كل الحدود اتسحبت واتستخدمت بالحد الأقصى: <b>{fmtMoney(data.odds.discountMax)}</b>{data.odds.shippingCoupons ? <> + <b>{fmtNum(data.odds.shippingCoupons)}</b> كوبون شحن مجاني (تكلفتها رسوم الشحن)</> : null}. الفعلي أقل بكتير لأن مش كل الفايزين بيشتروا.</>}
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {prizes.map((p) => (
                <li key={p.id} className={`flex flex-col rounded-2xl border bg-elevated p-4 ${p.active ? 'border-line' : 'border-dashed border-line opacity-70'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5"><i className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: colorOf(p) }} /><div className="min-w-0"><p className="truncate text-base font-bold">{describe(p)}</p><p className="truncate text-[12.5px] text-muted">{p.type === 'none' ? 'شريحة ثابتة، مفيش كوبون' : TYPE_AR[p.type]}</p></div></div>
                    <div className="text-end"><p className="text-lg font-bold">{fmtNum(p.chance)}٪</p><p className="text-[11px] text-muted">فرصتها</p></div>
                  </div>
                  {p.type !== 'none' && <p className="mt-2 text-[13px] text-muted">{p.conditions}</p>}
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
                    <div className="rounded-xl bg-surface p-2"><p className="text-muted">اليوم</p><p className="font-semibold">{fmtNum(p.stats.today)}{p.daily ? ` / ${fmtNum(p.daily)}` : ''}</p></div>
                    <div className="rounded-xl bg-surface p-2"><p className="text-muted">الإجمالي</p><p className="font-semibold">{fmtNum(p.stats.total)}</p></div>
                    <div className="rounded-xl bg-surface p-2"><p className="text-muted">اتستخدم</p><p className="font-semibold">{p.type === 'none' ? '—' : fmtNum(p.stats.used)}</p></div>
                  </div>
                  {p.daily > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fg/[0.08]"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (p.stats.today / p.daily) * 100)}%`, background: p.stats.today >= p.daily ? '#DC2626' : colorOf(p) }} /></div>}
                  <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                    {p.type !== 'none' && <Switch checked={p.active} onChange={(v) => quickActive(p, v)} label={p.active ? 'شغالة' : 'موقوفة'} />}
                    <div className="ms-auto flex gap-1.5">
                      <Button size="xs" variant="outline" icon={Pencil} onClick={() => setEdit(p)}>تعديل</Button>
                      {p.type !== 'none' && <Button size="xs" variant="danger-ghost" icon={Trash2} onClick={() => remove(p)}>حذف</Button>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <Spins onChanged={reload} />

      <Panel title="أرقام محظورة من العجلة" subtitle="الرقم المحظور مش بيقدر يلف. استخدمه لو حد بيستغل العجلة.">
        <form onSubmit={block} className="mb-3 flex flex-wrap gap-2">
          <div className="w-full sm:w-52"><Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className="text-start" /></div>
          <Button type="submit" variant="secondary" icon={ShieldAlert} disabled={!phone.trim()}>حظر الرقم</Button>
        </form>
        {!data?.blocked?.length ? <p className="text-sm text-muted">مفيش أرقام محظورة.</p> : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {data.blocked.map((b) => <li key={b.phone} className="flex items-center justify-between gap-3 px-3 py-2 text-sm"><span className="font-mono" dir="ltr">{b.phone}</span><span className="min-w-0 flex-1 truncate text-muted">{b.note}</span><Button size="xs" variant="outline" onClick={() => unblock(b.phone)}>فك الحظر</Button></li>)}
          </ul>
        )}
      </Panel>

      <PrizeSheet prize={edit} prizes={prizes} onClose={() => setEdit(null)} onSaved={reload} />
    </div>
  );
}
