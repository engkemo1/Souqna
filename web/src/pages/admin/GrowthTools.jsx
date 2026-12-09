import { useEffect, useState } from 'react';
import { Clock, Gift, HeartHandshake, Timer, Users, Wallet, Zap } from 'lucide-react';
import { PageHeader, Panel } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Field, Input, Switch, Segmented } from '../../components/ui/Field.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum, fmtMoney, fmtDateTime } from './adminApi.js';
import { CommissionImpact } from './economics.jsx';

/*
 * Admin → النمو: referral, Twist cashback, hour deal, 90-day win-back.
 * Every tool starts OFF. Each card shows its numbers, what it really costs so far, the worst case,
 * and the loss/profit against the 8% / 5% commission (same calculator as coupons, wheel and campaigns).
 */

const errMsg = (x) => {
  const f = Object.entries(x?.fields || {})[0];
  if (!f) return x?.message || 'حصل خطأ';
  const m = /^between_(\d+)_(\d+)$/.exec(f[1]);
  return m ? `القيمة لازم تكون من ${fmtNum(m[1])} إلى ${fmtNum(m[2])}` : f[1] === 'off' ? 'شغّل العرض الأول' : String(f[1]);
};

function Stat({ label, value, hint }) {
  return <div className="rounded-xl bg-surface p-3"><p className="text-[12px] text-muted">{label}</p><p className="text-lg font-bold tabular-nums">{value}</p>{hint && <p className="text-[11px] text-muted">{hint}</p>}</div>;
}

function NumField({ label, hint, value, onChange, suffix, min, max }) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <Input type="number" dir="ltr" min={min} max={max} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className="text-start" />
        {suffix && <span className="shrink-0 text-[13px] text-muted">{suffix}</span>}
      </div>
    </Field>
  );
}

/** Plain-language explanation shown inside every tool: what it is, how it runs, an example, where the money goes and what protects you. */
function How({ how }) {
  if (!how) return null;
  return (
    <details className="mt-4 rounded-xl border border-line bg-surface p-3 text-[13px] leading-6">
      <summary className="cursor-pointer font-bold">شرح الأداة وإزاي بتشتغل</summary>
      <div className="mt-2 space-y-2">
        <p>{how.what}</p>
        <ol className="list-decimal space-y-1 ps-5">{how.steps.map((t) => <li key={t}>{t}</li>)}</ol>
        {how.example && <p className="rounded-lg bg-elevated p-2"><b>مثال: </b>{how.example}</p>}
        <p><b>الفلوس بتروح فين: </b>{how.money}</p>
        <p><b>اللي بيحميك: </b>{how.safety}</p>
      </div>
    </details>
  );
}

/** One tool: switch, numbers (saved with the button), cost so far, worst case and the commission calculator. */
function ToolCard({ id, icon: Icon, title, desc, how, cfg, fields, stats, worst, spec, specTitle, extra, onChanged }) {
  const toast = useToast();
  const [draft, setDraft] = useState(cfg);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDraft(cfg); }, [JSON.stringify(cfg)]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = fields.some((f) => String(draft[f.key] ?? '') !== String(cfg[f.key] ?? ''));
  const put = async (body, ok) => {
    setBusy(true);
    try { const r = await adminApi(`/growth-tools/${id}`, { method: 'PUT', body }); onChanged(r); if (ok) toast({ title: ok, tone: 'success' }); }
    catch (e) { toast({ title: errMsg(e), tone: 'error' }); }
    finally { setBusy(false); }
  };
  const specNow = spec ? spec(draft) : null;
  return (
    <section className={`rounded-2xl border p-4 sm:p-5 ${cfg.on ? 'border-emerald-300 bg-emerald-50/40' : 'border-line bg-elevated'}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${cfg.on ? 'bg-emerald-600 text-white' : 'bg-fg/[0.08] text-muted'}`}><Icon className="h-5 w-5" /></span>
          <div><h2 className="font-bold">{title} {cfg.on ? <Badge tone="success">شغّال</Badge> : <Badge>مقفول</Badge>}</h2><p className="mt-0.5 max-w-xl text-[13px] leading-6 text-muted">{desc}</p></div>
        </div>
        <Switch checked={!!cfg.on} disabled={busy} onChange={(v) => put({ on: v }, v ? 'اتشغّل' : 'اتقفل')} label={cfg.on ? 'شغّال' : 'مقفول'} />
      </div>

      <How how={how} />
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((f) => f.options
          ? <Field key={f.key} label={f.label}><Segmented value={draft[f.key]} onChange={(v) => setDraft({ ...draft, [f.key]: v })} options={f.options} /></Field>
          : <NumField key={f.key} label={f.label} hint={f.hint} suffix={f.suffix} min={f.min} max={f.max} value={draft[f.key]} onChange={(v) => setDraft({ ...draft, [f.key]: v })} />)}
      </div>
      {dirty && <div className="mt-3 flex gap-2"><Button size="sm" loading={busy} onClick={() => put(Object.fromEntries(fields.map((f) => [f.key, draft[f.key]])), 'اتحفظ')}>حفظ الأرقام</Button><Button size="sm" variant="outline" onClick={() => setDraft(cfg)}>تراجع</Button></div>}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="كوبونات اتوزعت" value={fmtNum(stats.minted)} />
        <Stat label="اتستخدمت في طلبات" value={fmtNum(stats.used)} hint={stats.minted ? `${fmtNum(Math.round((stats.used / stats.minted) * 100))}٪ من الموزّع` : undefined} />
        <Stat label="التكلفة الفعلية لحد دلوقتي" value={fmtMoney(stats.cost)} />
        <Stat label="كوبونات لسه مفتوحة (ممكن تتكلف)" value={fmtMoney(stats.open)} hint="قيمتها لو كلها اتستخدمت" />
      </div>
      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[13px] leading-6 text-amber-900">أسوأ حالة: {worst}</p>
      {specNow && <div className="mt-3"><CommissionImpact spec={specNow} title={specTitle} /></div>}
      {extra}
    </section>
  );
}

function HourDealControls({ deal, enabled, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  const act = async (path) => {
    setBusy(true);
    try { onChanged(await adminApi(`/growth-tools/hour-deal/${path}`, { method: 'POST' })); } catch (e) { toast({ title: errMsg(e), tone: 'error' }); } finally { setBusy(false); }
  };
  const left = deal ? Math.max(0, Math.round((deal.endsAt - now) / 60000)) : 0;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3">
      {deal ? (
        <>
          <Timer className="h-5 w-5 text-brand" />
          <div className="flex-1 text-[13px]"><b>عرض شغّال بالكود {deal.code}</b><br />فاضل {fmtNum(left)} دقيقة{deal.left != null ? ` · فاضل ${fmtNum(deal.left)} استخدام` : ''}</div>
          <Button size="sm" variant="danger" loading={busy} onClick={() => act('stop')}>وقّف العرض</Button>
        </>
      ) : (
        <>
          <Clock className="h-5 w-5 text-muted" />
          <p className="flex-1 text-[13px] text-muted">مفيش عرض شغّال دلوقتي. لما تبدأ واحد، بيظهر للعملاء شريط بعدّاد تنازلي وينتهي لوحده في الموعد.</p>
          <Button size="sm" disabled={!enabled} loading={busy} onClick={() => act('start')}>ابدأ عرض الساعة</Button>
        </>
      )}
    </div>
  );
}

function DormantControls({ onChanged, enabled }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { const r = await adminApi('/growth-tools/dormant/run', { method: 'POST' }); onChanged(r); toast({ title: `اتبعت لـ${fmtNum(r.sent)} عميل`, tone: 'success' }); } catch (e) { toast({ title: errMsg(e), tone: 'error' }); } finally { setBusy(false); }
  };
  return <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3"><p className="flex-1 text-[13px] text-muted">بيشتغل لوحده كل نص ساعة، ولا بيبعت لنفس العميل مرتين في نفس الفترة. العميل لازم يكون عنده حساب عشان يوصله الإشعار.</p><Button size="sm" variant="outline" disabled={!enabled} loading={busy} onClick={run}>ابعت دلوقتي</Button></div>;
}

/** Proof that invited friends really arrive: link opens → numbers registered → friends whose order was delivered. */
function Funnel({ r }) {
  if (!r) return null;
  const pct = (a, b) => (b ? `${fmtNum(Math.round((a / b) * 100))}٪` : '—');
  return (
    <Panel title="قمع الدعوات" subtitle="بيوريك إن الصحاب فعلًا دخلوا: كام واحد فتح الرابط، وكام سجّل رقمه، وكام استلم طلبه. التسجيل مبيتقبلش من غير فتح الرابط فعليًا من نفس الجهاز.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="عملاء معاهم رابط دعوة" value={fmtNum(r.joined)} />
        <Stat label="فتحوا رابط الدعوة" value={fmtNum(r.opened)} />
        <Stat label="سجّلوا رقمهم" value={fmtNum(r.invites)} hint={`${pct(r.invites, r.opened)} من اللي فتحوا`} />
        <Stat label="استلموا طلبهم (الداعي اتكافأ)" value={fmtNum(r.rewarded)} hint={`${pct(r.rewarded, r.invites)} من اللي سجّلوا`} />
      </div>
    </Panel>
  );
}

function Invites() {
  const { data, error, loading, reload } = useAdminApi('/growth-tools/invites');
  const toast = useToast();
  const ST = { pending: ['منتظر أول طلب', 'default'], rewarded: ['اتكافأ', 'success'], capped: ['وصل الحد', 'warning'], void: ['ملغي', 'danger'] };
  const voidIt = async (id) => { try { await adminApi(`/growth-tools/invites/${id}/void`, { method: 'POST' }); reload(); } catch (e) { toast({ title: errMsg(e), tone: 'error' }); } };
  return (
    <Panel title="آخر الدعوات" subtitle="الداعي بيتكافأ بس لما صاحبه يستلم طلبه فعلًا. لو شككت في دعوة (نفس الشخص بأرقام مختلفة مثلًا) الغيها قبل ما تتكافأ.">
      {error ? <ErrorState onRetry={reload} /> : loading && !data ? <Skeleton className="h-24 w-full" /> : !data?.items?.length ? <EmptyState title="لسه مفيش دعوات" /> : (
        <div className="divide-y divide-line">
          {data.items.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[13px]">
              <span dir="ltr" className="tabular-nums">{i.inviter_phone} → {i.invitee_phone}</span>
              <Badge tone={ST[i.status]?.[1] || 'default'}>{ST[i.status]?.[0] || i.status}</Badge>
              <span className="text-muted">{fmtDateTime(i.created_at)}</span>
              {i.status === 'pending' && <Button size="sm" variant="danger-ghost" className="ms-auto" onClick={() => voidIt(i.id)}>إلغاء</Button>}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

export default function GrowthTools() {
  const { data, error, loading, reload } = useAdminApi('/growth-tools');
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('referral');
  useEffect(() => { if (data) setD(data); }, [data]);
  if (error && !d) return <ErrorState onRetry={reload} />;
  if (!d) return <div className="space-y-4"><Skeleton className="h-40 w-full" /><Skeleton className="h-40 w-full" /></div>;
  const { cfg, stats, exposure: ex } = d;
  const on = (r) => setD((p) => ({ ...p, ...r }));
  const rf = cfg.referral;
  return (
    <div className="space-y-6">
      <PageHeader title="النمو" subtitle="أدوات تجيبلك عملاء وتخليهم يرجعوا. كلها مقفولة لحد ما تشغّلها، وكل أداة بتوريك تكلفتها الفعلية وأسوأ حالة وخسارتها قصاد عمولتك 8٪ و5٪." />
      <p className="rounded-2xl bg-secondary p-3 text-[13px] leading-6">كل المكافآت كوبونات لمرة واحدة بتتخصم من عمولتك، والمحل بياخد حقه كامل. الأرقام اللي تحت بتتحسب على متوسط طلباتك الفعلي والنسبتين المضبوطتين في إعدادات العمولة.</p>

      <div role="tablist" className="sticky top-0 z-10 -mx-1 flex gap-2 overflow-x-auto bg-canvas/95 px-1 py-2 backdrop-blur">
        {[['referral', 'ادعُ صاحبك', cfg.referral], ['cashback', 'رصيد تويست', cfg.cashback], ['hourDeal', 'عرض الساعة', cfg.hourDeal], ['dormant', 'وحشتنا', cfg.dormant]].map(([k, label, c]) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-bold transition ${tab === k ? 'bg-fg text-white' : 'bg-elevated text-fg ring-1 ring-line hover:bg-secondary'}`}>
            <span className={`h-2 w-2 rounded-full ${c?.on ? 'bg-emerald-500' : 'bg-fg/25'}`} aria-hidden="true" />{label}
          </button>
        ))}
      </div>

      {tab === 'referral' && (<>
      <ToolCard
        how={{
          what: 'كل عميل يقدر ياخد رابط دعوة يبعته لصحابه. لما صاحبه ده (عميل جديد) يطلب ويستلم طلبه، العميل اللي دعاه بياخد كوبون خصم.',
          steps: [
            'العميل بيدخل صفحة /invite ويكتب رقمه، فبياخد رابط خاص بيه يبعته على واتساب.',
            'صاحبه بيفتح الرابط ويكتب رقمه (لازم يكون عميل جديد ومطلبش قبل كده، ومش نفس رقم الداعي).',
            'صاحبه بيطلب ويستلم الطلب، وقيمته على الأقل «أقل طلب للصاحب».',
            'أول ما الطلب يتسلّم، الداعي بياخد كوبون لمرة واحدة بالقيمة اللي حاططها، وبيوصله إشعار لو عنده حساب. الكوبون بيظهر كمان في صفحة الدعوة عنده.',
            'لو شغّلت «المكافأة الإضافية»، الداعي بياخد كوبون زيادة كل عدد دعوات ناجحة تحدده.',
            'لو كتبت خصم للصاحب الجديد، هو كمان بياخد كوبون على أول طلب ليه.',
          ],
          example: 'مكافأة الداعي 30 جنيه، وإضافية 100 جنيه كل 5 دعوات. داعي جاب 5 أصحاب واستلموا: بياخد 5 كوبونات × 30 + كوبون واحد 100 = 250 جنيه خصم على طلباته الجاية.',
          money: 'الكوبونات خصم على حساب تويست (من عمولتك) والمحل بياخد حقه كامل. مفيش تحويل فلوس للعميل. التكلفة بتحصل لما الداعي يستخدم الكوبون في طلب فعلي.',
          safety: 'المكافأة بعد التسليم بس (مفيش مكافأة على طلب اتلغى)، وللعميل الجديد بس، وفيه حد أقصى للدعوات لكل داعي، وتقدر تلغي أي دعوة مشكوك فيها قبل ما تتكافأ.',
        }}
        id="referral" icon={Users} title="ادعُ صاحبك" cfg={rf} stats={['minted', 'used', 'cost', 'open'].reduce((a, k) => ({ ...a, [k]: (stats.referral_invitee?.[k] || 0) + (stats.referral_inviter?.[k] || 0) + (stats.referral_milestone?.[k] || 0) }), {})}
        desc="العميل بياخد رابط يبعته لصحابه، وبياخد كوبون لما صاحبه (عميل جديد) يستلم أول طلب فعلًا. مفيش مكافأة على طلب اتلغى. لو عايز تدّي الصاحب هدية كمان اكتب قيمتها، ولو اكتب صفر المكافأة للداعي بس."
        fields={[
          { key: 'inviteeValue', label: 'خصم الصاحب الجديد (صفر = مفيش)', suffix: 'ج.م', min: 0, max: 500 },
          { key: 'inviteeMin', label: 'أقل طلب للصاحب عشان الداعي يتكافأ', suffix: 'ج.م', min: 0, max: 5000 },
          { key: 'inviterValue', label: 'مكافأة الداعي عن كل دعوة (صفر = مفيش)', suffix: 'ج.م', min: 0, max: 500 },
          { key: 'inviterMin', label: 'أقل طلب لمكافأة الداعي', suffix: 'ج.م', min: 0, max: 5000 },
          { key: 'days', label: 'صلاحية الكوبون', suffix: 'يوم', min: 1, max: 90 },
          { key: 'milestoneCount', label: 'مكافأة إضافية كل كام دعوة ناجحة (صفر = مقفولة)', hint: 'مثلًا 5 = مكافأة عند الدعوة 5 و10 و15...', suffix: 'دعوة', min: 0, max: 50 },
          { key: 'milestoneValue', label: 'قيمة المكافأة الإضافية', suffix: 'ج.م', min: 0, max: 1000 },
          { key: 'maxPerInviter', label: 'أقصى مكافآت للداعي الواحد', hint: 'بيحميك من الاحتيال', min: 1, max: 100 },
        ]}
        worst={`كل دعوة ناجحة بتكلّفك ${fmtMoney(ex.referralPerSuccess)}${rf.inviteeValue > 0 ? ' (الاتنين مع بعض)' : ''}، وكل داعي لحد ${fmtNum(rf.maxPerInviter)} دعوة ناجحة${rf.milestoneCount > 0 && rf.milestoneValue > 0 ? `، ومعاها ${fmtMoney(rf.milestoneValue)} إضافية كل ${fmtNum(rf.milestoneCount)} دعوات${rf.milestoneCount > rf.maxPerInviter ? ' (بس الحد الأقصى أقل من كده، فالمكافأة الإضافية عمرها ما هتتحقق)' : ''}` : ''}. اللي بيستخدم الكوبون فعلًا بس هو اللي بيتكلّف.`}
        spec={(x) => ({ type: 'fixed', value: (Number(x.inviteeValue) || 0) + (Number(x.inviterValue) || 0), min_subtotal: Math.max(Number(x.inviteeMin) || 0, Number(x.inviterMin) || 0) })}
        specTitle={rf.inviteeValue > 0 ? "دعوة ناجحة: كوبون الصاحب + مكافأة الداعي" : "مكافأة الداعي لما صاحبه يستلم طلبه"}
        onChanged={on}
      />
      </>)}

      {tab === 'cashback' && (<>
      <ToolCard
        how={{
          what: 'بعد ما العميل يستلم طلبه، بياخد «رصيد» على شكل كوبون بنسبة من قيمة الطلب يستخدمه في طلبه الجاي. هدفه إن العميل يرجع يشتري تاني.',
          steps: [
            'بتشغّل الأداة وتحدد النسبة وأقصى رصيد وأقل طلب.',
            'الطلبات اللي اتعملت قبل التشغيل مبتاخدش رصيد، بس الطلبات من لحظة التشغيل.',
            'أول ما الطلب يتسلّم (وقيمته على الأقل «أقل طلب») بيتعمل للعميل كوبون بالرصيد، وبيوصله إشعار لو عنده حساب.',
            'العميل يكتب الكوبون في سلته على طلب جاي قبل ما يخلص.',
            'الطلب اللي استخدم فيه العميل كوبون (عجلة أو دعوة أو غيره) مبياخدش رصيد، عشان الخصومات متتراكمش.',
          ],
          example: 'النسبة 2٪ وأقصى رصيد 30 جنيه. طلب 600 جنيه = رصيد 12 جنيه. طلب 3000 جنيه = رصيد 30 جنيه (السقف).',
          money: 'الرصيد خصم من عمولتك. بما إن قيمته أقل من العمولة على الطلب، الطلب اللي بيستخدمه غالبًا بيفضل فيه ربح (الجدول تحت بيوريك الرقم).',
          safety: 'سقف للرصيد على الطلب، وصلاحية للكوبون، ولمرة واحدة، ولا بيتحسب على طلبات قبل التشغيل.',
        }}
        id="cashback" icon={Wallet} title="رصيد تويست (كاش باك)" cfg={cfg.cashback} stats={stats.cashback}
        desc="بعد ما العميل يستلم طلبه، بياخد كوبون بنسبة من قيمة الطلب يستخدمه في الطلب الجاي. بيشتغل على الطلبات من لحظة التشغيل بس، ومش على الطلبات اللي اتخصم عليها كوبون."
        fields={[
          { key: 'pct', label: 'نسبة الرصيد', suffix: '٪ من الطلب', min: 1, max: 10 },
          { key: 'cap', label: 'أقصى رصيد للطلب', suffix: 'ج.م', min: 5, max: 200 },
          { key: 'min', label: 'أقل طلب يستحق رصيد', suffix: 'ج.م', min: 0, max: 5000 },
          { key: 'days', label: 'صلاحية الرصيد', suffix: 'يوم', min: 1, max: 90 },
        ]}
        worst={`الرصيد على الطلب الواحد مش هيعدّي ${fmtMoney(ex.cashbackPerOrderMax)}. لو كل الطلبات استحقت وكل الأرصدة اتستخدمت، التكلفة = نسبة الرصيد من مبيعاتك.`}
        spec={(x) => ({ type: 'percentage', value: Number(x.pct) || 0, max_discount: Number(x.cap) || 0, min_subtotal: Number(x.min) || 0 })}
        specTitle="الرصيد لما يتستخدم في الطلب الجاي"
        onChanged={on}
      />
      </>)}

      {tab === 'hourDeal' && (<>
      <ToolCard
        how={{
          what: 'خصم قصير المدة بيظهر لكل زوار الموقع في شريط فوق الصفحة الرئيسية فيه كود وعدّاد تنازلي. بيخلق إحساس بالاستعجال.',
          steps: [
            'بتظبط نوع الخصم وقيمته ومدة العرض وأقصى عدد استخدامات.',
            'بتدوس «ابدأ عرض الساعة»، فبيتعمل كود وبيظهر الشريط للزوار.',
            'العرض بيقف لوحده لما الوقت يخلص أو عدد الاستخدامات يخلص، أو تقفله إنت بإيدك. (الإيقاف بالوقت ممكن يتأخر لحد دقيقة).',
            'لو بدأت عرض جديد، العرض القديم بيتلغي.',
          ],
          example: 'خصم 10٪ بسقف 50 جنيه، لمدة ساعة، وأقصى 50 استخدام، للطلبات من 300 جنيه. أقصى تكلفة للعرض 50 × 50 = 2,500 جنيه.',
          money: 'الخصم على حساب تويست من عمولتك، والمحل بياخد كامل. التكلفة بتتحسب على الاستخدامات الفعلية بس.',
          safety: 'عدد الاستخدامات هو اللي بيحدد أقصى تكلفة، وكل عميل يستخدمه مرة واحدة، وبيبدأ بس لما تدوس إنت.',
        }}
        id="hourDeal" icon={Zap} title="عرض الساعة" cfg={cfg.hourDeal} stats={stats.hour_deal}
        desc="إنت بتبدأ عرض بخصم محدود لمدة قصيرة، وبيظهر للعملاء شريط بعدّاد تنازلي. بيقف لوحده لما الوقت أو عدد الاستخدامات يخلص."
        fields={[
          { key: 'type', label: 'نوع الخصم', options: [{ value: 'percentage', label: 'نسبة %' }, { value: 'fixed', label: 'مبلغ ثابت' }] },
          { key: 'value', label: cfg.hourDeal.type === 'fixed' ? 'قيمة الخصم (ج.م)' : 'النسبة %', min: 1, max: cfg.hourDeal.type === 'fixed' ? 500 : 90 },
          ...(cfg.hourDeal.type === 'percentage' ? [{ key: 'max_discount', label: 'أقصى خصم للطلب', suffix: 'ج.م', min: 0, max: 1000 }] : []),
          { key: 'min_subtotal', label: 'أقل طلب', suffix: 'ج.م', min: 0, max: 5000 },
          { key: 'minutes', label: 'مدة العرض', suffix: 'دقيقة', min: 15, max: 360 },
          { key: 'maxUses', label: 'أقصى عدد استخدامات', hint: 'بيحدد أقصى تكلفة', min: 1, max: 500 },
        ]}
        worst={`أقصى تكلفة للعرض الواحد ${fmtMoney(ex.hourDealMax)} (عدد الاستخدامات × أقصى خصم). بعد كده العرض بيقف حتى لو لسه الوقت ما خلصش.`}
        spec={(x) => ({ type: x.type, value: Number(x.value) || 0, max_discount: Number(x.max_discount) || 0, min_subtotal: Number(x.min_subtotal) || 0 })}
        specTitle="الخسارة قصاد عمولتك على الطلب الواحد من العرض"
        extra={<HourDealControls deal={d.hourDeal} enabled={cfg.hourDeal.on} onChanged={on} />}
        onChanged={on}
      />
      </>)}

      {tab === 'dormant' && (<>
      <ToolCard
        how={{
          what: 'بيدوّر على العملاء اللي طلبوا قبل كده وبطّلوا يطلبوا من فترة (90 يوم مثلًا)، وبيبعتلهم إشعار في حسابهم بكوبون يرجّعهم.',
          steps: [
            'كل نص ساعة السيستم بيدوّر على عملاء عندهم حساب وآخر طلب ليهم أقدم من المدة اللي حاططها.',
            'بيعملهم كوبون لمرة واحدة بالقيمة والصلاحية اللي حددتهم، وبيبعتلهم إشعار.',
            'العميل مبيتبعتلوش تاني في نفس الفترة، والعدد في اليوم محدود.',
            'تقدر تدوس «ابعت دلوقتي» عشان يشتغل في الحال.',
          ],
          example: 'مدة 90 يوم، كوبون 50 جنيه صالح 14 يوم، وأقصى 30 عميل في اليوم. عميل ما طلبش من 100 يوم بيوصله إشعار بالكوبون.',
          money: 'الكوبون على حساب تويست، والتكلفة الفعلية بس للي يرجع ويطلب. لو العميل مكنش هيرجع من نفسه، فالطلب ده مكسب جديد ليك حتى لو عمولته قريبة من قيمة الكوبون.',
          safety: 'حد يومي للإرسال، ولا بيتبعت لنفس العميل مرتين في نفس الفترة، وللعملاء اللي عندهم حساب بس.',
        }}
        id="dormant" icon={HeartHandshake} title="وحشتنا (العملاء اللي اختفوا)" cfg={cfg.dormant} stats={stats.dormant}
        desc="العميل اللي ما طلبش من 90 يوم (أو المدة اللي تحددها) بيوصله إشعار في حسابه بكوبون يرجّعه. مرة واحدة في الفترة، وبحد يومي."
        fields={[
          { key: 'days', label: 'ما طلبش من', suffix: 'يوم', min: 30, max: 365 },
          { key: 'value', label: 'قيمة الكوبون', suffix: 'ج.م', min: 5, max: 300 },
          { key: 'min', label: 'أقل طلب', suffix: 'ج.م', min: 0, max: 5000 },
          { key: 'validDays', label: 'صلاحية الكوبون', suffix: 'يوم', min: 3, max: 60 },
          { key: 'perDay', label: 'أقصى عدد في اليوم', min: 1, max: 200 },
        ]}
        worst={`أقصى كوبونات بتتوزع في اليوم ${fmtNum(cfg.dormant.perDay)} بقيمة ${fmtMoney(ex.dormantPerDayMax)}، والتكلفة الفعلية بس للي بيرجعوا ويستخدموه. العميل اللي مش مسجّل بحساب مش بيوصله حاجة.`}
        spec={(x) => ({ type: 'fixed', value: Number(x.value) || 0, min_subtotal: Number(x.min) || 0 })}
        specTitle="الخسارة قصاد عمولتك لما العميل يرجع ويطلب"
        extra={<DormantControls onChanged={on} enabled={cfg.dormant.on} />}
        onChanged={on}
      />
      </>)}

      {tab === 'referral' && (<><Funnel r={d.referral} /><Invites /></>)}
      <p className="flex items-center gap-2 text-[12px] text-muted"><Gift className="h-4 w-4" />لو عايز تقفل أي أداة فجأة، اقفل مفتاحها: الكوبونات اللي اتوزعت بتفضل شغالة لحد ما تنتهي، ومن الأدمن في صفحة الكوبونات تقدر توقفها لو لزم.</p>
    </div>
  );
}
