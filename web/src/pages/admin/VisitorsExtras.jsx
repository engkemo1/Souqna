import { useState } from 'react';
import { Phone, Repeat, Store, TrendingDown, BarChart3 } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum, fmtMoney, waLink } from './adminApi.js';
import { pageLabel } from './visitorParts.jsx';
import { CommissionImpact } from './economics.jsx';

const short = (id) => (id || '').slice(0, 4).toUpperCase();
const ago = (s) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(s)) / 60000));
  if (m < 1) return 'دلوقتي';
  if (m < 60) return `من ${fmtNum(m)} د`;
  if (m < 1440) return `من ${fmtNum(Math.round(m / 60))} س`;
  return `من ${fmtNum(Math.round(m / 1440))} يوم`;
};
const HEAT = { hot: ['سخن 🔥', 'bg-red-50 text-red-700'], warm: ['دافي', 'bg-amber-50 text-amber-800'], cold: ['بارد', 'bg-fg/[0.07] text-muted'] };
const SRC = { app: 'الأبلكيشن', push: 'إشعار', whatsapp: 'واتساب', instagram: 'إنستجرام', facebook: 'فيسبوك', tiktok: 'تيك توك', youtube: 'يوتيوب', google: 'جوجل', direct: 'مباشر', other: 'تاني' };
const Empty = ({ children }) => <p className="py-4 text-center text-sm text-muted">{children}</p>;

/* ───────── automatic reminder settings ───────── */
function AutoCard({ auto, reload }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (patch) => {
    setBusy(true);
    try { await adminApi('/visitors/auto', { method: 'PUT', body: patch }); reload(); toast({ title: 'اتحفظ' }); } catch (e) { toast({ tone: 'error', title: e.message }); } finally { setBusy(false); }
  };
  const Toggle = ({ on, onClick, label }) => <button type="button" disabled={busy} onClick={onClick} role="switch" aria-checked={on} className="flex w-full items-center justify-between gap-3 rounded-xl border border-line p-3 text-start"><span className="text-sm font-semibold">{label}</span><span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-emerald-600' : 'bg-fg/20'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'end-0.5' : 'start-0.5'}`} /></span></button>;
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">النظام يبعت إشعار لوحده لكل زائر سايب سلة وكان مفعّل الإشعارات (ومفيش طلب بعدها)، من غير ما تدوس. مبيشتغلش من ١١ بالليل لـ ٩ الصبح، وأقصى ٦٠ إشعار في اليوم. دلوقتي <b className="text-fg">{fmtNum(auto.pushReady)}</b> جهاز مفعّل.</p>
      <Toggle on={!!auto.auto_on} onClick={() => save({ auto_on: !auto.auto_on })} label="تذكير تلقائي بالسلة المتروكة (من غير خصم)" />
      {!!auto.auto_on && (
        <>
          <label className="block text-sm">يتبعت بعد كام دقيقة من ما يسيب السلة<input type="number" min={20} max={720} defaultValue={auto.auto1_min} onBlur={(e) => Number(e.target.value) !== auto.auto1_min && save({ auto1_min: Number(e.target.value) })} className="mt-1 h-11 w-full rounded-xl border border-line bg-elevated px-3 tabular" /></label>
          <Toggle on={!!auto.auto2_on} onClick={() => save({ auto2_on: !auto.auto2_on })} label="لو لسه مشتراش: ابعتله كود خصم تاني" />
          {!!auto.auto2_on && (
            <>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <label>بعد كام ساعة<input type="number" min={6} max={72} defaultValue={auto.auto2_hours} onBlur={(e) => Number(e.target.value) !== auto.auto2_hours && save({ auto2_hours: Number(e.target.value) })} className="mt-1 h-11 w-full rounded-xl border border-line bg-elevated px-3 tabular" /></label>
              <label>صالح كام يوم<input type="number" min={1} max={30} defaultValue={auto.auto2_days} onBlur={(e) => Number(e.target.value) !== auto.auto2_days && save({ auto2_days: Number(e.target.value) })} className="mt-1 h-11 w-full rounded-xl border border-line bg-elevated px-3 tabular" /></label>
              <label>نوع الخصم<select defaultValue={auto.auto2_kind} onChange={(e) => save({ auto2_kind: e.target.value })} className="mt-1 h-11 w-full rounded-xl border border-line bg-elevated px-2"><option value="percentage">نسبة %</option><option value="fixed">مبلغ ج.م</option><option value="free_shipping">شحن مجاني</option></select></label>
              {auto.auto2_kind !== 'free_shipping' && <label>القيمة<input type="number" min={1} defaultValue={auto.auto2_value} onBlur={(e) => Number(e.target.value) !== auto.auto2_value && save({ auto2_value: Number(e.target.value) })} className="mt-1 h-11 w-full rounded-xl border border-line bg-elevated px-3 tabular" /></label>}
            </div>

            <CommissionImpact spec={{ type: auto.auto2_kind, value: auto.auto2_value, max_discount: null, min_subtotal: 0 }} title="خسارة كود التذكير التاني قصاد عمولتك" />
            </>
          )}
          <p className="text-xs text-muted">اتبعت النهارده تلقائيًا: {fmtNum(auto.sentToday)}. نصيحة: سيب الخصم مقفول في الأول وشوف التذكير لوحده بيرجّع كام واحد (قارن في «مقارنة العروض»).</p>
        </>
      )}
    </div>
  );
}

const Row = ({ children, onClick }) => <li><button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-3 py-2.5 text-start">{children}</button></li>;

export default function ExtrasSection({ range, onOpen, onSearch }) {
  const { data: x, error, reload } = useAdminApi(`/visitors/extras?range=${range}`, { every: 60000 });
  if (error && !x) return null;
  if (!x) return <Skeleton className="h-40 w-full rounded-2xl" />;
  const d = x.compare;
  const delta = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
  const dmax = Math.max(1, ...x.days.map((r) => r.visits));
  return (
    <div className="space-y-6">
      <Panel title="أسخن الزوار دلوقتي" subtitle="درجة الاهتمام من سلوكهم (مشاهدة، سلة، دفع، رقم، رجوع). كلّم دول الأول">
        {!x.hot.length ? <Empty>مفيش زوار سخنين حاليًا.</Empty> : (
          <ul className="divide-y divide-line">
            {x.hot.map((v) => (
              <Row key={v.id} onClick={() => onOpen(v.id)}>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2"><b>{v.name || `زائر #${short(v.vid)}`}</b><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${HEAT[v.heat][1]}`}>{HEAT[v.heat][0]} · {fmtNum(v.score)}</span>{v.prior > 0 && <span className="text-[11px] text-sky-700">راجع</span>}</span>
                  <span className="block truncate text-xs text-muted">{v.items || 'شاف منتجات'}{v.place ? ` · ${v.place}` : ''} · {ago(v.last_seen)}</span>
                </span>
                <span className="shrink-0 text-end text-sm font-bold tabular text-amber-700">{v.cart_value > 0 ? fmtMoney(v.cart_value) : ''}{v.phone && <a href={waLink(v.phone, '')} onClick={(e) => e.stopPropagation()} target="_blank" rel="noreferrer" className="ms-2 inline-grid h-8 w-8 place-items-center rounded-full bg-[#25D366] align-middle text-white" aria-label="واتساب"><Phone className="h-4 w-4" /></a>}</span>
              </Row>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="تذكير تلقائي للسلات المتروكة" subtitle="بيشتغل بالإشعارات بس ومقفول لحد ما تفتحه">
        <AutoCard auto={x.auto} reload={reload} />
      </Panel>

      <Panel title="ليه خسرنا الطلبات؟" subtitle="أسباب ضياع الزوار اللي كانوا قريبين من الشراء، والحل المقترح لكل سبب">
        {!x.lost.length ? <Empty>مفيش خسائر واضحة في الفترة دي 👌</Empty> : (
          <ul className="space-y-2.5">
            {x.lost.map((r) => (
              <li key={r.key} className="rounded-xl border border-line p-3">
                <p className="flex items-baseline justify-between gap-3 text-sm font-bold"><span className="flex items-center gap-1.5"><TrendingDown className="h-4 w-4 text-red-600" />{r.label}</span><span className="shrink-0 tabular">{fmtNum(r.n)} زائر{r.value > 0 ? ` · ${fmtMoney(r.value)}` : ''}</span></p>
                <p className="mt-1 text-[12.5px] leading-6 text-muted">{r.fix}</p>
              </li>
            ))}
          </ul>
        )}
        {x.lostProducts.length > 0 && <div className="mt-4"><p className="mb-1 text-xs font-semibold text-muted">أكتر منتجات اتحطت في السلة واتسابت (بقيمتها)</p><ul className="divide-y divide-line">{x.lostProducts.map((p) => <li key={p.label} className="flex justify-between gap-3 py-2 text-[13px]"><span className="truncate">{p.label}</span><span className="shrink-0 text-muted tabular">{fmtNum(p.carts)} سلة · {fmtMoney(p.value)}</span></li>)}</ul></div>}
      </Panel>

      <Panel title="مقارنة العروض" subtitle="أنهي عرض بيرجّع ناس فعلًا؟ «اشتروا» = رجعوا واشتروا بعد ما العرض اتبعت (بكود أو من غير)">
        {!x.offers.length ? <Empty>لسه محدش اتبعتله عرض في الفترة دي.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[340px] text-[12.5px]"><thead><tr className="text-muted"><th className="py-1 text-start font-medium">العرض</th><th className="font-medium">اتبعت</th><th className="font-medium">اشتروا</th><th className="font-medium">النسبة</th><th className="font-medium">إيراد بالكود</th></tr></thead>
            <tbody>{x.offers.map((o) => <tr key={o.label} className="border-t border-line text-center"><td className="py-2 text-start font-medium">{o.label}{o.auto > 0 && <span className="ms-1 text-[10px] text-sky-700">({fmtNum(o.auto)} تلقائي)</span>}</td><td className="tabular">{fmtNum(o.sent)}</td><td className="tabular">{fmtNum(o.bought)}</td><td className="tabular font-bold">{o.rate == null ? '—' : `${fmtNum(o.rate)}٪`}</td><td className="tabular">{o.revenue ? fmtMoney(o.revenue) : '—'}</td></tr>)}</tbody></table></div>
        )}
      </Panel>

      <Panel title="زوار راجعين ومشتروش" subtitle="رجعوا الموقع أكتر من مرة في آخر ٣٠ يوم من غير ما يطلبوا">
        {!x.returning.length ? <Empty>مفيش حد بالمواصفات دي.</Empty> : (
          <ul className="divide-y divide-line">
            {x.returning.map((v) => (
              <Row key={v.vid} onClick={() => onOpen(v.sid)}>
                <span className="min-w-0"><span className="flex items-center gap-2"><Repeat className="h-3.5 w-3.5 text-sky-700" /><b>{v.name || `زائر #${short(v.vid)}`}</b><span className="text-xs text-muted">{fmtNum(v.visits)} زيارات</span></span>
                  <span className="block truncate text-xs text-muted">{v.top ? `بيرجع لـ: ${pageLabel(v.top.path, v.top.title)} (${fmtNum(v.top.times)} مرة)` : 'بيتصفح'} · آخر زيارة {ago(v.last_seen)}</span></span>
                <span className="shrink-0 text-sm font-bold tabular text-amber-700">{v.cart_value > 0 ? fmtMoney(v.cart_value) : ''}</span>
              </Row>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="العملاء قالوا إيه اللي وقفهم؟" subtitle="سؤال بضغطة واحدة بيظهر للي رجع من الدفع للسلة">
        {!x.leftReasons?.length ? <Empty>لسه محدش جاوب.</Empty> : <ul className="space-y-2">{x.leftReasons.map((r) => <li key={r.key} className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{r.label}</span><b className="tabular">{fmtNum(r.n)}</b></li>)}</ul>}
      </Panel>
      <Panel title="فين بيقفلوا في صفحة الدفع؟" subtitle="كل خانة: كام واحد لمسها، كام كتب فيها، وكام قفل الصفحة وهو عندها">
        {!x.fields.checkouts ? <Empty>لسه محدش دخل صفحة الدفع في الفترة دي.</Empty> : (
          <>
            <p className="mb-2 text-[13px] text-muted"><b className="text-fg">{fmtNum(x.fields.checkouts)}</b> زائر دخلوا الدفع، طلب منهم <b className="text-emerald-700">{fmtNum(x.fields.ordered)}</b>.{x.fields.untouched > 0 && <> و<b className="text-amber-700">{fmtNum(x.fields.untouched)}</b> قفلوا من غير ما يلمسوا ولا خانة (غالبًا اتخضوا من الشحن أو السعر قبل الفورم).</>}</p>
            {!x.fields.items.length ? <Empty>تتبع الخانات بيبدأ من بعد النشر.</Empty> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[320px] text-[12.5px]"><thead><tr className="text-muted"><th className="py-1 text-start font-medium">الخانة</th><th className="font-medium">لمسوها</th><th className="font-medium">كتبوا</th><th className="font-medium">قفلوا عندها</th></tr></thead>
                <tbody>{x.fields.items.map((f) => { const worst = Math.max(...x.fields.items.map((i) => i.leftHere)); return <tr key={f.key} className="border-t border-line text-center"><td className="py-2 text-start font-medium">{f.label}</td><td className="tabular">{fmtNum(f.touched)}</td><td className="tabular">{fmtNum(f.filled)}</td><td className={`tabular font-bold ${f.leftHere > 0 && f.leftHere === worst ? 'text-red-700' : ''}`}>{fmtNum(f.leftHere)}</td></tr>; })}</tbody></table></div>
            )}
            <p className="mt-2 text-xs text-muted">«قفلوا عندها» = آخر خانة لمسها الزائر قبل ما يسيب الصفحة من غير طلب. الأحمر هو الأعلى: دي الخانة اللي محتاجة تتبسّط.</p>
          </>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="سرعة فتح الموقع" subtitle="الوقت لحد ما أول صفحة تفتح كاملة. أكتر من ٣ ثواني بتضيّع زوار">
          {!x.speed.total ? <Empty>القياس بيبدأ من بعد النشر.</Empty> : (
            <>
              <ul className="divide-y divide-line">{x.speed.byPage.map((p) => <li key={p.key} className="flex items-center justify-between gap-3 py-2 text-[13px]"><span className="font-medium">{p.key}</span><span className="shrink-0 tabular text-xs text-muted">{(p.median / 1000).toFixed(1)} ث وسيط · {p.slow ? `${fmtNum(p.slow)}٪ بطيئة` : 'سريعة'} · {fmtNum(p.n)}</span></li>)}</ul>
              <p className="mt-2 text-xs text-muted">الأجهزة: {x.speed.byDevice.map((d) => `${{ mobile: 'موبايل', tablet: 'تابلت', desktop: 'كمبيوتر' }[d.key] || d.key} ${(d.median / 1000).toFixed(1)} ث`).join(' · ') || '—'}</p>
            </>
          )}
        </Panel>
        <Panel title="أنسب وقت للإشعارات" subtitle="الساعات اللي الناس بترجع فيها فعلًا من الإشعارات (توقيت القاهرة)">
          {x.pushHours.total < 3 ? <Empty>لسه مفيش رجوع كفاية من الإشعارات. هتظهر لما أول إشعارات تتبعت وناس ترجع.</Empty> : (
            <>
              <div className="flex h-20 items-end gap-0.5">{x.pushHours.hours.map((n, h) => <div key={h} title={`${h}:00 — ${n}`} className={`flex-1 rounded-t ${h === x.pushHours.best ? 'bg-emerald-600' : 'bg-brand/60'}`} style={{ height: `${Math.max(4, (n / Math.max(1, ...x.pushHours.hours)) * 100)}%` }} />)}</div>
              <p className="mt-2 text-xs text-muted">أكتر وقت بيرجعوا فيه: الساعة {fmtNum(x.pushHours.best)}. ابعت الإشعارات قبلها بشوية.</p>
            </>
          )}
        </Panel>
      </div>

      <Panel title="أداء كل محل" subtitle="الزوار اللي دخلوا صفحات المحل، وكام حطوا في السلة واشتروا، والقيمة اللي ضاعت">
        {!x.shops.length ? <Empty>لسه مفيش بيانات كفاية.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-[12.5px]"><thead><tr className="text-muted"><th className="py-1 text-start font-medium">المحل</th><th className="font-medium">زوار</th><th className="font-medium">سلة</th><th className="font-medium">طلب</th><th className="font-medium">تحويل</th><th className="font-medium">ضايع</th></tr></thead>
            <tbody>{x.shops.map((s) => <tr key={s.slug} className="border-t border-line text-center"><td className="py-2 text-start font-medium"><button type="button" onClick={() => onSearch(`/s/${s.slug}`)} className="inline-flex items-center gap-1"><Store className="h-3 w-3 text-muted" />{s.name}</button></td><td className="tabular">{fmtNum(s.visitors)}</td><td className="tabular">{fmtNum(s.carted)}</td><td className="tabular">{fmtNum(s.ordered)}</td><td className="tabular font-bold">{s.rate == null ? '—' : `${fmtNum(s.rate)}٪`}</td><td className="tabular text-amber-700">{s.lost ? fmtMoney(s.lost) : '—'}</td></tr>)}</tbody></table></div>
        )}
      </Panel>

      <Panel title="الأيام والإعلانات" subtitle="آخر ١٤ يوم، ومقارنة النهارده بنفس اليوم الأسبوع اللي فات">
        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          {[['زيارات', 'visits'], ['سلات', 'carts'], ['طلبات', 'orders']].map(([l, k]) => { const dl = delta(d.today[k], d.lastWeek[k]); return (
            <div key={k} className="rounded-xl border border-line p-2.5"><p className="text-[11px] text-muted">{l} النهارده</p><p className="text-lg font-bold tabular">{fmtNum(d.today[k])}</p><p className={`text-[11px] tabular ${dl == null ? 'text-muted' : dl >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{dl == null ? `الأسبوع اللي فات ${fmtNum(d.lastWeek[k])}` : `${dl >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(dl))}٪ عن الأسبوع اللي فات (${fmtNum(d.lastWeek[k])})`}</p></div>); })}
        </div>
        <div className="flex h-24 items-end gap-1" aria-label="زيارات آخر ١٤ يوم">
          {x.days.map((r) => <div key={r.day} title={`${r.day}: ${r.visits} زيارة · ${r.orders} طلب`} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-0.5"><div className="w-full rounded-t bg-brand/70" style={{ height: `${Math.max(3, (r.visits / dmax) * 100)}%` }} />{r.orders > 0 && <div className="h-1.5 w-full rounded-full bg-emerald-500" />}</div>)}
        </div>
        <p className="mt-1 text-[11px] text-muted">العمود = زيارات اليوم · الخط الأخضر = كان فيه طلبات.</p>
        {x.campaigns.length > 0 && (
          <div className="mt-4 overflow-x-auto"><p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted"><BarChart3 className="h-3.5 w-3.5" />الحملات (camp) في الفترة المختارة</p>
            <table className="w-full min-w-[340px] text-[12.5px]"><thead><tr className="text-muted"><th className="py-1 text-start font-medium">الحملة</th><th className="font-medium">زيارات</th><th className="font-medium">سلة</th><th className="font-medium">طلب</th><th className="font-medium">تحويل</th></tr></thead>
              <tbody>{x.campaigns.map((c, i) => <tr key={i} className="border-t border-line text-center"><td className="py-2 text-start font-medium">{c.camp} <span className="text-[11px] font-normal text-muted">({SRC[c.source] || c.source})</span></td><td className="tabular">{fmtNum(c.visits)}</td><td className="tabular">{fmtNum(c.carts)}</td><td className="tabular">{fmtNum(c.orders)}</td><td className="tabular font-bold">{c.rate == null ? '—' : `${fmtNum(c.rate)}٪`}</td></tr>)}</tbody></table></div>
        )}
      </Panel>
    </div>
  );
}
