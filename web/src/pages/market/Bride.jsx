import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, X, Send, Check, ListChecks, Images, MousePointerClick, Gem, ChevronLeft, ChevronDown, MessageCircle, PhoneCall, StickyNote } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import ServiceGuide, { useServiceTitle } from '../../components/market/ServiceGuide.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import Button from '../../components/ui/Button.jsx';
import { Field, Input, Textarea, Select } from '../../components/ui/Field.jsx';
import { errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { typePhone, isEgMobile } from '../../lib/phone.js';
import { GROUPS, GROUP_AR, GROUP_ORDER, STARTER, BRIDE_STATUS_AR, monthLabel, nextMonths, myBrides, rememberBride, readDraft, saveDraft } from '../../lib/bride.js';
import StepFlow, { Ask, chip, useSteps } from '../../components/market/StepFlow.jsx';
import { CustomShell, PhotosField } from './CustomDesign.jsx';

const BUDGETS = [10000, 20000, 30000, 50000, 80000];
const contact = () => { for (const k of ['bo.bride.contact', 'bo.custom.contact', 'souqna.customer']) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); if (v?.name || v?.phone) return v; } catch { /* next */ } } return {}; };
const digits = (v) => typePhone(v).replace(/\D/g, '').slice(0, 8);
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
  const [f, setF] = useState(start.current); const [photos, setPhotos] = useState([]); const [own, setOwn] = useState(''); const [noteOf, setNoteOf] = useState(''); const [busy, setBusy] = useState(false); const [errors, setErrors] = useState({});
  const sent = useRef(false); useEffect(() => { if (!sent.current) saveDraft(f); }, [f]);
  const items = f.items; const setItems = (fn) => setF((x) => ({ ...x, items: fn(x.items) }));
  const has = (name) => items.find((i) => i.name === name);
  const toggle = (group, name, qty) => setItems((l) => (l.some((i) => i.name === name) ? l.filter((i) => i.name !== name) : [...l, { name, qty, group, note: '' }]));
  const change = (name, patch) => setItems((l) => l.map((i) => (i.name === name ? { ...i, ...patch } : i)));
  const addOwn = () => { const name = own.trim().slice(0, 80); if (name.length < 2) return; if (has(name)) { toast({ title: 'مكتوبة عندك في القايمة' }); return; } setItems((l) => [...l, { name, qty: 1, group: 'other', note: '' }]); setOwn(''); };
  const starter = () => setItems((l) => [...l, ...STARTER.filter(([, n]) => !l.some((i) => i.name === n)).map(([group, name, qty]) => ({ group, name, qty, note: '' }))]);
  const pieces = items.reduce((s, i) => s + i.qty, 0); const months = useMemo(() => nextMonths(), []);
  const [more, setMore] = useState(!!(start.current.sizes || start.current.notes));
  const { step, go, back } = useSteps(0, items.length ? 4 : 1);
  const submit = async (e) => {
    e.preventDefault();
    const miss = {}; if (f.name.trim().length < 2) miss.name = 'اكتبي اسمك'; if (!isEgMobile(f.phone)) miss.phone = 'رقم الموبايل ناقص أو مش صحيح (١١ رقم)';
    if (Object.keys(miss).length) { setErrors(miss); document.querySelector(`[autocomplete="${miss.name ? 'name' : 'tel'}"]`)?.focus(); return; }
    setBusy(true); setErrors({}); const fd = new FormData();
    for (const k of ['name', 'phone', 'budget', 'wedding_date', 'sizes', 'notes', 'contact_pref']) if (String(f[k] || '').trim()) fd.set(k, String(f[k]).trim());
    fd.set('items', JSON.stringify(items.map(({ name, qty, group: g, note }) => ({ name, qty, group: g, ...(note?.trim() ? { note: note.trim() } : {}) })))); photos.forEach((p) => fd.append('photos', p));
    try {
      const r = await api('/brides', { method: 'POST', body: fd }); sent.current = true; saveDraft(null); rememberBride({ number: r.number, token: r.token });
      try { localStorage.setItem('bo.bride.contact', JSON.stringify({ name: f.name, phone: f.phone })); } catch { /* ignore */ }
      navigate(`/bride/${r.token}?new=1`, { replace: true });
    } catch (x) { setErrors(fieldErrors(t, x)); toast({ tone: 'error', title: errorMessage(t, x) }); setBusy(false); }
  };
  const extra = items.filter((i) => i.group === 'other' || !GROUPS.some((g) => g.items.some(([n]) => n === i.name)));
  if (step === 0) {
    return (
      <CustomShell wide>
        <header className="overflow-hidden rounded-3xl bg-[#03244D] text-white sm:flex sm:items-end sm:justify-between">
          <div className="p-5 sm:p-8"><h1 className="font-display text-2xl font-bold sm:text-3xl">جهاز العروسة</h1><p className="mt-1.5 max-w-md text-[15px] leading-7 text-white/85">قوليلنا محتاجة إيه وميزانيتك كام، وإحنا نجهّزلك اختيارات بالصور والأسعار تختاري منها.</p>
            <div className="mt-5 flex flex-col gap-2.5 sm:max-w-sm">
              {items.length > 0 ? <button type="button" onClick={() => go(1)} className="h-[52px] rounded-2xl bg-[#ff8a3d] px-5 text-base font-bold text-white">كمّلي قايمتك ({items.length} حاجة)</button> : <>
                <button type="button" onClick={() => { starter(); go(1); }} className="h-[52px] rounded-2xl bg-[#ff8a3d] px-5 text-base font-bold text-white">ابدأي بقايمة جاهزة</button>
                <button type="button" onClick={() => go(1)} className="h-[52px] rounded-2xl border border-white/40 px-5 text-base font-bold text-white hover:bg-white/10">هختار بنفسي</button></>}
            </div></div>
          <img src="/brand/bride-art.webp" alt="" width="640" height="560" className="mx-auto hidden h-64 w-auto sm:block" />
        </header>
        <div className="mt-5"><Mine /></div>
        <ol className="mt-5 space-y-4">{[[ListChecks, 'تكتبي قايمتك وميزانيتك'], [Images, 'نبعتلك اختيارات بالصور والأسعار'], [MousePointerClick, 'تختاري اللي يعجبك، وإحنا نكمّل']].map(([Icon, text], i) => <li key={text} className="flex items-center gap-3 text-[15px] font-semibold"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#FFF3EB] text-[#F8620A]"><Icon className="h-5 w-5" /></span><span>{i + 1}. {text}</span></li>)}</ol>
        <ServiceGuide path="/jihaz" />
      </CustomShell>
    );
  }
  const flow = { name: 'جهاز العروسة', home: '/', labels: ['اختاري', 'العدد', 'الميزانية', 'الإرسال'], step, onBack: back };
  const next = <Button size="lg" full disabled={!items.length} onClick={() => go(step + 1)}>{!items.length ? 'اختاري حاجة واحدة على الأقل' : step === 1 ? `التالي (${items.length} حاجة)` : 'التالي'}</Button>;
  if (step === 1) {
    return (
      <StepFlow {...flow} title="محتاجة إيه في جهازك؟" hint="دوسي على كل حاجة محتاجاها. العدد بعدين." footer={next}>
        {GROUPS.map((g) => <Ask key={g.key} label={g.label}><div className="flex flex-wrap gap-2">{g.items.map(([name, qty]) => { const on = !!has(name); return <button key={name} type="button" aria-pressed={on} onClick={() => toggle(g.key, name, qty)} className={chip(on)}>{on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4 text-[#F8620A]" />}{name}</button>; })}</div></Ask>)}
        <Ask label="حاجة مش مكتوبة هنا؟">
          {extra.length > 0 && <div className="mb-2.5 flex flex-wrap gap-2">{extra.map((i) => <button key={i.name} type="button" aria-label={`شيلي ${i.name}`} onClick={() => toggle(i.group, i.name)} className={chip(true)}><X className="h-4 w-4" />{i.name}</button>)}</div>}
          <div className="flex gap-2"><Input value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } }} placeholder="اكتبيها هنا" aria-label="حاجة تانية" maxLength={80} /><Button variant="secondary" disabled={own.trim().length < 2} onClick={addOwn} className="!h-12">ضيفيها</Button></div>
        </Ask>
      </StepFlow>
    );
  }
  if (step === 2) {
    return (
      <StepFlow {...flow} title="ظبطي العدد" hint={`${items.length} حاجة، ${pieces} قطعة. حطّينالك أعداد مناسبة، غيّريها زي ما تحبي.`} footer={next}>
        {GROUP_ORDER.filter((k) => items.some((i) => i.group === k)).map((k) => (
          <section key={k} className="mt-6 first:mt-0"><h2 className="mb-1 text-[15px] font-bold">{GROUP_AR[k]}</h2><ul className="divide-y divide-line">{items.filter((i) => i.group === k).map((i) => (
            <li key={i.name} className="py-3"><div className="flex items-center gap-2"><span className="min-w-0 flex-1"><b className="block text-[15px] font-semibold">{i.name}</b><button type="button" aria-expanded={noteOf === i.name} onClick={() => setNoteOf(noteOf === i.name ? '' : i.name)} className={cx('inline-flex min-h-8 max-w-full items-center gap-1 text-[13px]', i.note ? 'text-[#B03A00]' : 'text-muted')}><StickyNote className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{i.note || 'لون أو مقاس؟'}</span></button></span><Stepper value={i.qty} onChange={(qty) => change(i.name, { qty })} label={i.name} /><button type="button" aria-label={`شيلي ${i.name}`} onClick={() => toggle(k, i.name)} className="-me-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-sale"><X className="h-[18px] w-[18px]" /></button></div>
              {noteOf === i.name && <Input autoFocus size="sm" className="mt-2" value={i.note} onChange={(e) => change(i.name, { note: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setNoteOf(''); } }} placeholder="اللون، الخامة، المقاس…" aria-label={`ملاحظة على ${i.name}`} maxLength={200} />}</li>
          ))}</ul></section>
        ))}
      </StepFlow>
    );
  }
  if (step === 3) {
    return (
      <StepFlow {...flow} title="ميزانيتك كام للحاجات دي؟" hint="هنجيبلك كل حاجة على قدها أو قريب منها." footer={next}>
        <div className="flex flex-wrap gap-2">{BUDGETS.map((b) => <button key={b} type="button" aria-pressed={Number(f.budget) === b} onClick={() => setF({ ...f, budget: Number(f.budget) === b ? '' : String(b) })} className={chip(Number(f.budget) === b)}>{b / 1000} ألف</button>)}</div>
        <Field className="mt-3" error={errors.budget}><Input inputMode="numeric" aria-label="مبلغ تاني" placeholder="أو اكتبي مبلغ تاني" value={BUDGETS.includes(Number(f.budget)) ? '' : f.budget} onChange={(e) => setF({ ...f, budget: digits(e.target.value) })} suffix="ج.م" /></Field>
        <Ask label="الفرح إمتى؟"><Select aria-label="الفرح إمتى؟" value={f.wedding_date} onChange={(e) => setF({ ...f, wedding_date: e.target.value })}><option value="">لسه متحددش</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</Select></Ask>
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="mt-6 flex min-h-12 w-full items-center justify-between gap-2 border-t border-line pt-3 text-start text-[15px] font-bold">مقاساتك وذوقك وصور عجبتك <span className="ms-auto text-[13px] font-normal text-muted">اختياري</span><ChevronDown className={cx('h-5 w-5 text-muted transition', more && 'rotate-180')} /></button>
        {more && <div className="mt-3 space-y-4">
          <Field label="مقاساتك"><Input value={f.sizes} onChange={(e) => setF({ ...f, sizes: e.target.value })} placeholder="لبس L، جزمة 38" maxLength={300} /></Field>
          <Field label="ذوقك وألوانك"><Textarea rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="مثلاً: بحب الأوف وايت والبيبي بلو، ومش بحب الستان" maxLength={1500} /></Field>
          <PhotosField files={photos} setFiles={setPhotos} label="ارفعي صور عجبتك (لحد 5)" />
        </div>}
      </StepFlow>
    );
  }
  return (
    <form onSubmit={submit} noValidate>
      <StepFlow {...flow} title="نبعتلك الاختيارات فين؟" footer={<><Button type="submit" size="lg" full icon={Send} loading={busy}>ابعتي القايمة</Button><p className="mt-2 text-center text-[13px] text-muted">مفيش دفع دلوقتي. بتشوفي وتختاري الأول.</p></>}>
        <div className="mb-6 flex items-center gap-3 rounded-3xl border border-line bg-elevated p-3"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#FFF3EB] text-[#F8620A]"><Gem className="h-6 w-6" /></span><p className="min-w-0 flex-1"><b className="block text-[15px] text-[#03244D]">{items.length} حاجة، {pieces} قطعة</b><span className="text-[13px] text-muted">{[f.budget ? `الميزانية ${Number(f.budget).toLocaleString('en-US')} ج.م` : 'من غير ميزانية محددة', f.wedding_date && `الفرح ${monthLabel(f.wedding_date)}`].filter(Boolean).join(' · ')}</span></p><button type="button" onClick={() => go(1)} className="h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#B03A00] hover:bg-[#FFF3EB]">عدّلي</button></div>
        <div className="space-y-4"><Field label="اسمك" error={errors.name}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field><Field label="رقم الموبايل" error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="01XXXXXXXXX" className="text-start" autoComplete="tel" /></Field></div>
        <Ask label="تحبي نكلمك إزاي؟"><div className="flex flex-wrap gap-2">{[['whatsapp', 'واتساب', MessageCircle], ['call', 'مكالمة', PhoneCall]].map(([k, label, Icon]) => <button key={k} type="button" aria-pressed={f.contact_pref === k} onClick={() => setF({ ...f, contact_pref: k })} className={chip(f.contact_pref === k)}><Icon className="h-4 w-4" />{label}</button>)}</div></Ask>
      </StepFlow>
    </form>
  );
}
