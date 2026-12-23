import { useEffect, useMemo, useState } from 'react';
import { Bell, Send, Users, Store, UserRound, Clock, CheckCircle2 } from 'lucide-react';
import { PageHeader, Panel, FilterTabs } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import { Field, Input, Textarea, Select } from '../../components/ui/Field.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum, fmtDateTime } from './adminApi.js';

/*
 * Admin → مركز الإشعارات.
 * Send an alert to every shopper, a segment, one customer, every shop or one shop. Ready-made messages fill the
 * boxes (edit them freely). A preview shows how it looks on the phone, and the estimate says who it will reach.
 */

const AUDIENCES = [
  { type: 'customers_all', group: 'customers', label: 'كل العملاء', hint: 'كل اللي عندهم حساب أو نزّلوا التطبيق', icon: Users },
  { type: 'customers_recent', group: 'customers', label: 'اشتروا آخر ٣٠ يوم', hint: 'عملاء نشطين', icon: Users },
  { type: 'customers_inactive', group: 'customers', label: 'اختفوا أكتر من ٣٠ يوم', hint: 'رجّعهم بعرض أو رسالة', icon: Clock },
  { type: 'followers', group: 'customers', label: 'متابعين محل', hint: 'اللي بيتابعوا محل معيّن', icon: Users, needsStore: true },
  { type: 'customer', group: 'customers', label: 'عميل واحد', hint: 'برقم تليفونه', icon: UserRound, needsPhone: true },
  { type: 'stores_all', group: 'stores', label: 'كل المحلات', hint: 'كل المحلات النشطة', icon: Store },
  { type: 'store', group: 'stores', label: 'محل واحد', hint: 'اختار المحل', icon: Store, needsStore: true },
];

const errMsg = (x) => x?.message || 'حصل خطأ';

function Preview({ title, body, from }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <p className="mb-2 text-[11px] text-muted">شكلها على الموبايل</p>
      <div className="flex items-start gap-3 rounded-xl bg-white p-3 shadow-sm">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand text-white"><Bell className="h-4 w-4" /></span>
        <div className="min-w-0">
          <p className="text-[11px] text-muted">{from} · دلوقتي</p>
          <p className="font-semibold leading-5">{title || 'عنوان الإشعار'}</p>
          <p className="text-sm leading-5 text-muted">{body || 'نص الرسالة هيظهر هنا'}</p>
        </div>
      </div>
    </div>
  );
}

function SendTab() {
  const toast = useToast();
  const tpl = useAdminApi('/notify/templates');
  const stores = useAdminApi('/notify/stores');
  const [type, setType] = useState('customers_all');
  const [storeId, setStoreId] = useState('');
  const [phone, setPhone] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [est, setEst] = useState(null);
  const [estErr, setEstErr] = useState('');
  const [busy, setBusy] = useState(false);
  const aud = AUDIENCES.find((a) => a.type === type);
  const audience = useMemo(() => ({ type, ...(storeId ? { storeId: Number(storeId) } : {}), ...(phone ? { phone } : {}) }), [type, storeId, phone]);
  const ready = (!aud.needsStore || storeId) && (!aud.needsPhone || phone.replace(/\D/g, '').length >= 8);

  useEffect(() => {
    setEst(null); setEstErr('');
    if (!ready) return undefined;
    const t = setTimeout(async () => {
      try { setEst(await adminApi('/notify/estimate', { method: 'POST', body: { audience } })); } catch (x) { setEstErr(errMsg(x)); }
    }, 350);
    return () => clearTimeout(t);
  }, [audience, ready]);

  const list = tpl.data ? (aud.group === 'stores' ? tpl.data.stores : tpl.data.customers) : [];
  const send = async () => {
    const bulk = ['customers_all', 'customers_recent', 'customers_inactive', 'followers', 'stores_all'].includes(type);
    const who = est ? `${est.label}${est.kind === 'stores' ? ` (${fmtNum(est.stores)} محل)` : ` (${fmtNum(est.accounts)} حساب · ${fmtNum(est.phones)} موبايل)`}` : aud.label;
    if (!window.confirm(`هتبعت الإشعار ده إلى: ${who}\n\n«${title}»\n\nمتأكد؟`)) return;
    setBusy(true);
    try {
      const r = await adminApi('/notify/send', { method: 'POST', body: { audience, title, body, confirm: bulk } });
      toast({ title: r.stores ? `اتبعت لـ ${fmtNum(r.stores)} محل` : `اتبعت لـ ${fmtNum(r.accounts)} حساب و${fmtNum(r.phones)} موبايل`, tone: 'success' });
      setTitle(''); setBody('');
    } catch (x) { toast({ title: errMsg(x), tone: 'error' }); }
    setBusy(false);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        <Panel title="١. هتبعت لمين؟">
          {['customers', 'stores'].map((g) => (
            <div key={g} className="mb-3">
              <p className="mb-2 text-[13px] font-semibold text-muted">{g === 'customers' ? 'العملاء' : 'المحلات'}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {AUDIENCES.filter((a) => a.group === g).map((a) => (
                  <button key={a.type} type="button" onClick={() => setType(a.type)} className={`flex items-center gap-3 rounded-xl border p-3 text-start ${type === a.type ? 'border-brand bg-brand/5' : 'border-line'}`}>
                    <a.icon className="h-5 w-5 shrink-0" />
                    <span><span className="block text-sm font-semibold">{a.label}</span><span className="block text-[12px] text-muted">{a.hint}</span></span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {aud.needsStore && (
            <Field label="المحل">
              <Select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
                <option value="">اختار المحل…</option>
                {(stores.data?.stores || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
          )}
          {aud.needsPhone && <Field label="تليفون العميل"><Input dir="ltr" className="text-start" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" /></Field>}
          <p className="mt-3 text-sm">{estErr ? <span className="text-red-600">{estErr}</span> : est ? (est.kind === 'stores'
            ? <span>هيوصل لـ <b>{fmtNum(est.stores)}</b> محل ({fmtNum(est.storePhones)} موبايل)</span>
            : <span>هيوصل لـ <b>{fmtNum(est.accounts)}</b> حساب و<b>{fmtNum(est.phones)}</b> موبايل{est.guest ? ' (عميل من غير حساب)' : ''}</span>) : <span className="text-muted">{ready ? 'بنحسب…' : 'كمّل البيانات عشان نعرف هيوصل لكام واحد.'}</span>}</p>
        </Panel>

        <Panel title="٢. اكتب الرسالة" subtitle="اختار قالب جاهز وعدّل عليه، أو اكتب من عندك.">
          {tpl.loading ? <Skeleton className="h-10 w-full rounded-xl" /> : (
            <div className="mb-3 flex flex-wrap gap-2">
              {list.map((t) => <button key={t.id} type="button" onClick={() => { setTitle(t.title); setBody(t.body); }} className="rounded-full border border-line px-3 py-1.5 text-sm hover:border-brand">{t.icon} {t.name}</button>)}
            </div>
          )}
          <Field label="العنوان" hint={`${title.length}/65`}><Input value={title} maxLength={65} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: عروض جديدة على Twist 🛍️" /></Field>
          <Field label="الرسالة" hint={`${body.length}/220`}><Textarea rows={3} value={body} maxLength={220} onChange={(e) => setBody(e.target.value)} placeholder="اكتب رسالة قصيرة وواضحة" /></Field>
          <Button icon={Send} loading={busy} disabled={!ready || title.trim().length < 2 || body.trim().length < 2} onClick={send}>ابعت الإشعار</Button>
          <p className="mt-2 text-[12px] text-muted">من غير ما تزعج العملاء: لازم تستنى ٥ دقايق قبل ما تبعت لنفس الجمهور تاني.</p>
        </Panel>
      </div>
      <div className="space-y-5">
        <Preview title={title} body={body} from={aud.group === 'stores' ? 'Twist للمحلات' : 'Twist'} />
        <Panel title="نصايح">
          <ul className="list-disc space-y-1 ps-5 text-sm text-muted">
            <li>العنوان أقل من ٤٠ حرف يظهر كامل على أغلب الموبايلات.</li>
            <li>رسالة واحدة في اليوم كفاية للعملاء. الأكتر بيخليهم يقفلوا الإشعارات.</li>
            <li>للعميل الواحد: من صفحة الطلبات، زر «ابعت إشعار».</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function HistoryTab() {
  const { data, error, loading, reload } = useAdminApi('/notify/history');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading) return <Skeleton className="h-64 w-full rounded-2xl" />;
  if (!data?.items?.length) return <EmptyState title="لسه ما بعتّش أي إشعار" />;
  return (
    <Panel title="آخر الإشعارات اللي اتبعتت">
      <ul className="divide-y divide-line">
        {data.items.map((n) => (
          <li key={n.id} className="py-3">
            <div className="flex items-center justify-between gap-3"><p className="font-semibold">{n.title}</p><span className="shrink-0 text-[12px] text-muted">{fmtDateTime(n.createdAt)}</span></div>
            <p className="text-sm text-muted">{n.body}</p>
            <p className="mt-1 flex items-center gap-1 text-[12px] text-muted"><CheckCircle2 className="h-3.5 w-3.5" />{n.label} · {n.stores ? `${fmtNum(n.stores)} محل` : `${fmtNum(n.buyers)} حساب${n.devices ? ` · ${fmtNum(n.devices)} موبايل` : ''}`}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export default function Notifications() {
  const [tab, setTab] = useState('send');
  return (
    <div className="space-y-5">
      <PageHeader title="مركز الإشعارات" subtitle="ابعت إشعار للعملاء أو المحلات: كلهم، مجموعة، أو واحد بس." />
      <FilterTabs value={tab} onChange={setTab} options={[{ value: 'send', label: 'إرسال' }, { value: 'history', label: 'السجل' }]} />
      {tab === 'send' ? <SendTab /> : <HistoryTab />}
    </div>
  );
}
