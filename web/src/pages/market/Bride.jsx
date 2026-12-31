import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, X, Send, ListChecks, Images, MousePointerClick, Gem, ChevronLeft, MessageCircle, PhoneCall, StickyNote } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import ServiceGuide, { useServiceTitle } from '../../components/market/ServiceGuide.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import Button from '../../components/ui/Button.jsx';
import { Field, Input, Textarea, Select } from '../../components/ui/Field.jsx';
import { errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { typePhone } from '../../lib/phone.js';
import { GROUPS, GROUP_AR, GROUP_ORDER, STARTER, BRIDE_STATUS_AR, monthLabel, nextMonths, myBrides, rememberBride, readDraft, saveDraft } from '../../lib/bride.js';
import { CustomShell, PhotosField } from './CustomDesign.jsx';

const BUDGETS = [10000, 20000, 30000, 50000, 80000];
const contact = () => { for (const k of ['bo.bride.contact', 'bo.custom.contact', 'souqna.customer']) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); if (v?.name || v?.phone) return v; } catch { /* next */ } } return {}; };
const digits = (v) => typePhone(v).replace(/\D/g, '').slice(0, 8);
const Num = ({ n }) => <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#03244D] text-xs text-white">{n}</span>;
export const Stepper = ({ value, onChange, min = 1, label }) => (
  <span className="inline-flex h-10 shrink-0 items-center rounded-full border border-line-strong bg-elevated"><button type="button" aria-label={`قلّل ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid h-10 w-10 place-items-center rounded-full disabled:opacity-35"><Minus className="h-4 w-4" /></button><b className="min-w-6 text-center text-[15px] tabular">{value}</b><button type="button" aria-label={`زوّد ${label}`} disabled={value >= 500} onClick={() => onChange(value + 1)} className="grid h-10 w-10 place-items-center rounded-full"><Plus className="h-4 w-4" /></button></span>
);

function Mine() {
  const [local] = useState(myBrides); const { data } = useApi('/bride-mine');
  const all = [...(data?.items || []), ...local.filter((x) => !(data?.items || []).some((y) => y.token === x.token))];
  if (!all.length) return null;
  return <section className="mb-5 space-y-2">{all.slice(0, 3).map((x) => <Link key={x.token} to={`/bride/${x.token}`} className="flex items-center gap-3 rounded-3xl border border-[#F8620A] bg-[#FFF3EB] p-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F8620A] text-white"><Gem className="h-5 w-5" /></span><span className="min-w-0 flex-1"><b className="block text-[15px] text-[#03244D]">افتحي جهازك</b><span className="block text-[13px] text-[#43516a]"><span dir="ltr">{x.number}</span>{x.status ? ` · ${BRIDE_STATUS_AR[x.status]}` : ''}</span></span><ChevronLeft className="h-5 w-5 text-[#B03A00]" /></Link>)}</section>;
}

export default function Bride() {
  const { t } = useI18n(); useServiceTitle('/jihaz'); const toast = useToast(); const navigate = useNavigate();
  const start = useRef(null); if (!start.current) { const c = contact(); start.current = { items: [], budget: '', wedding_date: '', sizes: '', notes: '', contact_pref: 'whatsapp', name: c.name || '', phone: c.phone || '', ...(readDraft() || {}) }; }
  const [f, setF] = useState(start.current); const [photos, setPhotos] = useState([]); const [tab, setTab] = useState('home'); const [own, setOwn] = useState(''); const [noteOf, setNoteOf] = useState(''); const [busy, setBusy] = useState(false); const [errors, setErrors] = useState({});
  const sent = useRef(false); useEffect(() => { if (!sent.current) saveDraft(f); }, [f]);
  const items = f.items; const setItems = (fn) => setF((x) => ({ ...x, items: fn(x.items) }));
  const has = (name) => items.find((i) => i.name === name);
  const toggle = (group, name, qty) => setItems((l) => (l.some((i) => i.name === name) ? l.filter((i) => i.name !== name) : [...l, { name, qty, group, note: '' }]));
  const change = (name, patch) => setItems((l) => l.map((i) => (i.name === name ? { ...i, ...patch } : i)));
  const addOwn = () => { const name = own.trim().slice(0, 80); if (name.length < 2) return; if (has(name)) { toast({ title: 'مكتوبة عندك في القايمة' }); return; } setItems((l) => [...l, { name, qty: 1, group: tab, note: '' }]); setOwn(''); };
  const starter = () => setItems((l) => [...l, ...STARTER.filter(([, n]) => !l.some((i) => i.name === n)).map(([group, name, qty]) => ({ group, name, qty, note: '' }))]);
  const group = GROUPS.find((g) => g.key === tab); const pieces = items.reduce((s, i) => s + i.qty, 0); const months = useMemo(() => nextMonths(), []);
  const submit = async (e) => {
    e.preventDefault();
    if (!items.length) { setErrors({ items: 'اختاري حاجة واحدة على الأقل' }); document.getElementById('br-list')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    setBusy(true); setErrors({}); const fd = new FormData();
    for (const k of ['name', 'phone', 'budget', 'wedding_date', 'sizes', 'notes', 'contact_pref']) if (String(f[k] || '').trim()) fd.set(k, String(f[k]).trim());
    fd.set('items', JSON.stringify(items.map(({ name, qty, group: g, note }) => ({ name, qty, group: g, ...(note?.trim() ? { note: note.trim() } : {}) })))); photos.forEach((p) => fd.append('photos', p));
    try {
      const r = await api('/brides', { method: 'POST', body: fd }); sent.current = true; saveDraft(null); rememberBride({ number: r.number, token: r.token });
      try { localStorage.setItem('bo.bride.contact', JSON.stringify({ name: f.name, phone: f.phone })); } catch { /* ignore */ }
      navigate(`/bride/${r.token}?new=1`, { replace: true });
    } catch (x) { setErrors(fieldErrors(t, x)); toast({ tone: 'error', title: errorMessage(t, x) }); setBusy(false); }
  };
  const box = 'rounded-3xl border border-line bg-elevated p-4 sm:p-6';
  return (
    <CustomShell wide>
      <header className="relative mb-5 overflow-hidden rounded-3xl bg-[#03244D] p-5 text-white sm:p-7">
        <img src="/brand/bride-art.webp" alt="" width="640" height="560" className="pointer-events-none absolute -bottom-2 end-0 hidden h-[86%] w-auto sm:block" />
        <h1 className="font-display text-2xl font-bold sm:text-3xl">جهاز العروسة</h1>
        <p className="mt-1.5 max-w-md text-[15px] leading-7 text-white/80">اكتبي كل اللي محتاجاه وميزانيتك، وإحنا نجهّزلك اختيارات على قدها، وانتي قاعدة في بيتك تختاري.</p>
        <ol className="mt-4 grid max-w-md gap-2 text-sm">{[[ListChecks, 'اكتبي قايمتك وميزانيتك'], [Images, 'نجهّزلك اختيارات بالصور والأسعار'], [MousePointerClick, 'اختاري اللي يعجبك، وإحنا نكمّل']].map(([Icon, text]) => <li key={text} className="flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2.5 font-medium"><Icon className="h-[18px] w-[18px] shrink-0 text-[#FF9A5C]" />{text}</li>)}</ol>
      </header>
      <Mine />
      <form onSubmit={submit} noValidate className="space-y-5">
        <section className={box}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold"><Num n={1} />محتاجة إيه في جهازك؟</h2>{!items.length && <button type="button" onClick={starter} className="h-9 rounded-full bg-[#FFF3EB] px-3.5 text-[13px] font-semibold text-[#B03A00]">ابدأي بقايمة جاهزة</button>}</div>
          <div className="scroll-x -mx-4 gap-2 px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist">{GROUPS.map((g) => { const n = items.filter((i) => i.group === g.key).length; return <button key={g.key} type="button" role="tab" aria-selected={tab === g.key} onClick={() => setTab(g.key)} className={cx('inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold', tab === g.key ? 'border-[#03244D] bg-[#03244D] text-white' : 'border-line-strong')}>{g.label}{n > 0 && <span className={cx('grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs', tab === g.key ? 'bg-white/25' : 'bg-[#F8620A] text-white')}>{n}</span>}</button>; })}</div>
          <div className="mt-3 flex flex-wrap gap-2">{group.items.map(([name, qty]) => { const on = !!has(name); return <button key={name} type="button" aria-pressed={on} onClick={() => toggle(group.key, name, qty)} className={cx('inline-flex h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-sm font-semibold transition', on ? 'border-[#F8620A] bg-[#FFF3EB] text-[#B03A00]' : 'border-line-strong hover:border-fg')}>{on ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4 text-[#F8620A]" />}{name}</button>; })}</div>
          <div className="mt-3 flex gap-2"><Input value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } }} placeholder="حاجة تانية؟ اكتبيها" aria-label="حاجة تانية" maxLength={80} /><Button variant="secondary" icon={Plus} disabled={own.trim().length < 2} onClick={addOwn} className="!h-12">ضيفيها</Button></div>
        </section>

        <section id="br-list" className={box}>
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><Num n={2} />قايمتك {items.length > 0 && <span className="text-sm font-normal text-muted">{items.length} حاجة · {pieces} قطعة</span>}</h2>
          {!items.length ? <p className={cx('rounded-2xl bg-surface p-4 text-center text-sm', errors.items ? 'font-semibold text-sale' : 'text-muted')} role={errors.items ? 'alert' : undefined}>{errors.items || 'اختاري من فوق وهتلاقي كل حاجة هنا، تظبطي عددها وتكتبي ملاحظتك.'}</p>
            : GROUP_ORDER.filter((k) => items.some((i) => i.group === k)).map((k) => (
              <div key={k} className="mt-3 first:mt-0"><p className="text-[13px] font-semibold text-[#B03A00]">{GROUP_AR[k]}</p><ul className="divide-y divide-line">{items.filter((i) => i.group === k).map((i) => (
                <li key={i.name} className="py-2.5"><div className="flex items-center gap-2"><span className="min-w-0 flex-1 text-[15px] font-semibold">{i.name}</span><Stepper value={i.qty} onChange={(qty) => change(i.name, { qty })} label={i.name} /><button type="button" aria-label={`ملاحظة على ${i.name}`} aria-expanded={noteOf === i.name} onClick={() => setNoteOf(noteOf === i.name ? '' : i.name)} className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-surface', i.note ? 'text-[#F8620A]' : 'text-muted')}><StickyNote className="h-[18px] w-[18px]" /></button><button type="button" aria-label={`شيلي ${i.name}`} onClick={() => toggle(k, i.name)} className="-ms-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-sale"><X className="h-[18px] w-[18px]" /></button></div>
                  {noteOf === i.name ? <Input autoFocus size="sm" className="mt-2" value={i.note} onChange={(e) => change(i.name, { note: e.target.value })} placeholder="اللون، الخامة، المقاس…" aria-label={`ملاحظة على ${i.name}`} maxLength={200} /> : i.note && <p className="mt-0.5 text-[13px] text-muted">{i.note}</p>}</li>
              ))}</ul></div>
            ))}
        </section>

        <section className={box}>
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Num n={3} />الميزانية والتفاصيل</h2>
          <Field label="ميزانيتك للحاجات دي كلها (ج.م)" error={errors.budget} hint="هنحاول نجيبلك كل حاجة على قدها أو قريب منها."><Input dir="ltr" inputMode="numeric" value={f.budget} onChange={(e) => setF({ ...f, budget: digits(e.target.value) })} className="text-start" /></Field>
          <div className="mt-2 flex flex-wrap gap-2">{BUDGETS.map((b) => <button key={b} type="button" aria-pressed={Number(f.budget) === b} onClick={() => setF({ ...f, budget: String(b) })} className={cx('h-9 rounded-full border px-3.5 text-[13px] font-semibold', Number(f.budget) === b ? 'border-[#03244D] bg-[#03244D] text-white' : 'border-line-strong')}>{b / 1000} ألف</button>)}</div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="الفرح إمتى؟" optional="اختياري"><Select value={f.wedding_date} onChange={(e) => setF({ ...f, wedding_date: e.target.value })}><option value="">لسه متحددش</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</Select></Field>
            <Field label="مقاساتك" optional="اختياري"><Input value={f.sizes} onChange={(e) => setF({ ...f, sizes: e.target.value })} placeholder="لبس L، جزمة 38" maxLength={300} /></Field>
          </div>
          <div className="mt-4"><Field label="ذوقك وألوانك" optional="اختياري"><Textarea rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="مثلاً: بحب الأوف وايت والبيبي بلو، ومش بحب الستان" maxLength={1500} /></Field></div>
          <p className="mb-2 mt-4 text-sm font-medium">صور لحاجات عجبتك <span className="font-normal text-muted">(اختياري)</span></p><PhotosField files={photos} setFiles={setPhotos} label="ارفعي صور (لحد 5)" />
        </section>

        <section className={box}>
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Num n={4} />نوصلك إزاي؟</h2>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="اسمك" error={errors.name}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field><Field label="رقم الموبايل" error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="01XXXXXXXXX" className="text-start" autoComplete="tel" /></Field></div>
          <div className="mt-3 flex flex-wrap gap-2">{[['whatsapp', 'واتساب', MessageCircle], ['call', 'مكالمة', PhoneCall]].map(([k, label, Icon]) => <button key={k} type="button" aria-pressed={f.contact_pref === k} onClick={() => setF({ ...f, contact_pref: k })} className={cx('inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold', f.contact_pref === k ? 'border-[#03244D] bg-[#03244D] text-white' : 'border-line-strong')}><Icon className="h-4 w-4" />{label}</button>)}</div>
          <Button type="submit" size="lg" full icon={Send} loading={busy} className="mt-5">ابعتي الطلب</Button>
          <p className="mt-2.5 text-center text-[13px] text-muted">مفيش دفع دلوقتي ولا التزام. بتشوفي وتختاري الأول.</p>
        </section>
      </form>
      <ServiceGuide path="/jihaz" />
    </CustomShell>
  );
}
