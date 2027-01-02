import ContactBubbles from '../../components/market/ContactBubbles.jsx';
import Extras from '../../components/market/Extras.jsx';
import PageHero from '../../components/market/PageHero.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Send, Gem, ChevronLeft, ListChecks } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import ServiceGuide, { useServiceTitle } from '../../components/market/ServiceGuide.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import Button from '../../components/ui/Button.jsx';
import { Field, Input, Textarea, Select } from '../../components/ui/Field.jsx';
import { errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { typePhone, isEgMobile } from '../../lib/phone.js';
import { GROUPS, STARTER, BRIDE_STATUS_AR, monthLabel, nextMonths, myBrides, rememberBride, readDraft, readList, saveDraft, writeList } from '../../lib/bride.js';
import { chip } from '../../components/market/StepFlow.jsx';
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

/** One screen: her list as she would write it on paper (or its photo), and a number. The sections and the ready list only write into the same box. */
export default function Bride() {
  const { t } = useI18n(); useServiceTitle('/jihaz'); const toast = useToast(); const navigate = useNavigate();
  const start = useRef(null); if (!start.current) { const c = contact(); const d = readDraft() || {}; start.current = { budget: '', wedding_date: '', sizes: '', notes: '', name: c.name || '', phone: c.phone || '', ...d, text: d.text ?? writeList(d.items || []), items: undefined }; }
  const [f, setF] = useState(start.current); const [photos, setPhotos] = useState([]); const [open, setOpen] = useState(''); const [busy, setBusy] = useState(false); const [errors, setErrors] = useState({});
  const sent = useRef(false); useEffect(() => { if (!sent.current) saveDraft(f); }, [f]);
  const items = useMemo(() => readList(f.text), [f.text]); const pieces = items.reduce((s, i) => s + i.qty, 0); const months = useMemo(() => nextMonths(), []);
  const put = (k, v) => { if (errors[k]) setErrors({ ...errors, [k]: undefined }); setF((x) => ({ ...x, [k]: v })); };
  const has = (name) => items.some((i) => i.name === name);
  const toggle = (name, qty) => put('text', writeList(has(name) ? items.filter((i) => i.name !== name) : [...items, { name, qty }]));
  const submit = async (e) => {
    e.preventDefault();
    const miss = {}; if (!items.length && !photos.length) miss.text = 'اكتبي حاجة واحدة على الأقل، أو صوّري قايمتك'; if (f.name.trim().length < 2) miss.name = 'اكتبي اسمك'; if (!isEgMobile(f.phone)) miss.phone = 'رقم الموبايل ناقص أو مش صحيح (١١ رقم)';
    if (Object.keys(miss).length) { setErrors(miss); document.querySelector(miss.text ? '#br-text' : `main [autocomplete="${miss.name ? 'name' : 'tel'}"]`)?.focus(); return; }
    setBusy(true); setErrors({}); const fd = new FormData();
    for (const k of ['name', 'phone', 'budget', 'wedding_date', 'sizes', 'notes']) if (String(f[k] || '').trim()) fd.set(k, String(f[k]).trim());
    fd.set('items', JSON.stringify((items.length ? items : [{ name: 'زي القايمة اللي في الصورة', qty: 1, group: 'other' }]).map(({ name, qty, group: g, note }) => ({ name, qty, group: g, ...(note?.trim() ? { note: note.trim() } : {}) })))); photos.forEach((p) => fd.append('photos', p));
    try {
      const r = await api('/brides', { method: 'POST', body: fd }); sent.current = true; saveDraft(null); rememberBride({ number: r.number, token: r.token });
      try { localStorage.setItem('bo.bride.contact', JSON.stringify({ name: f.name, phone: f.phone })); } catch { /* ignore */ }
      navigate(`/bride/${r.token}?new=1`, { replace: true });
    } catch (x) { setErrors(fieldErrors(t, x)); toast({ tone: 'error', title: errorMessage(t, x) }); setBusy(false); }
  };
  const groups = GROUPS.map((g) => { const n = g.items.filter(([name]) => has(name)).length; return [g.key, g.label, n ? String(n) : '', <div key={g.key} className="flex flex-wrap gap-2">{g.items.map(([name, qty]) => <button key={name} type="button" aria-pressed={has(name)} onClick={() => toggle(name, qty)} className={chip(has(name))}>{name}</button>)}</div>]; });
  const extras = [
    ['budget', 'الميزانية', f.budget && `${Number(f.budget).toLocaleString('en-US')} ج.م`, <div key="b" className="space-y-2.5"><div className="flex flex-wrap gap-2">{BUDGETS.map((b) => <button key={b} type="button" aria-pressed={Number(f.budget) === b} onClick={() => { put('budget', Number(f.budget) === b ? '' : String(b)); setOpen(''); }} className={chip(Number(f.budget) === b)}>{b / 1000} ألف</button>)}</div><Input inputMode="numeric" aria-label="مبلغ تاني" placeholder="أو اكتبي مبلغ تاني" value={f.budget} onChange={(e) => put('budget', digits(e.target.value))} /></div>],
    ['when', 'ميعاد الفرح', monthLabel(f.wedding_date), <Select key="w" aria-label="الفرح إمتى؟" value={f.wedding_date} onChange={(e) => { put('wedding_date', e.target.value); setOpen(''); }}><option value="">لسه متحددش</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</Select>],
    ['sizes', 'مقاساتك', f.sizes, <Input key="s" aria-label="مقاساتك" value={f.sizes} onChange={(e) => put('sizes', e.target.value)} placeholder="لبس L، جزمة 38" maxLength={300} />],
    ['notes', 'ذوقك', f.notes, <Textarea key="n" rows={2} aria-label="ذوقك وألوانك" value={f.notes} onChange={(e) => put('notes', e.target.value)} placeholder="مثلاً: بحب الأوف وايت، ومش بحب الستان" maxLength={1500} />],
  ];
  return (
    <CustomShell noBack>
      <PageHero className="mb-4" tone="navy" art="bride" title="جهاز العروسة" sub="اكتبي قايمتك أو صوّريها، ونبعتلك اختيارات بالصور والأسعار." />
      <form onSubmit={submit} noValidate className="rounded-3xl border border-line bg-elevated p-4 sm:p-6">
        <Field error={errors.text} id="br-text"><Textarea rows={Math.min(12, Math.max(4, f.text.split('\n').length + 1))} aria-label="اكتبي قايمتك" value={f.text} onChange={(e) => put('text', e.target.value)} placeholder={'كل حاجة في سطر، مثلاً:\n6 بيجامات\n12 فوطة\nلحاف'} maxLength={4000} /></Field>
        {items.length > 0 ? <p className="mt-1.5 text-[13px] font-semibold text-[#B03A00]">{items.length} حاجة، {pieces} قطعة</p>
          : <button type="button" onClick={() => put('text', writeList(STARTER.map(([, name, qty]) => ({ name, qty }))))} className="mt-1 inline-flex min-h-11 items-center gap-2 text-[14.5px] font-bold text-[#B03A00] hover:underline"><ListChecks className="h-5 w-5" />مش عارفة تبدئي؟ حطّيلي قايمة جاهزة</button>}
        <div className="mt-2"><PhotosField big="صوّري قايمتك أو حاجات عجبتك" files={photos} setFiles={(x) => { setErrors({ ...errors, text: undefined }); setPhotos(x); }} /></div>
        <Extras title="أو اختاري من هنا، وتتكتب لوحدها" items={groups} open={open} onOpen={setOpen} />
        <Extras title="عاوزة تزوّدي حاجة؟ (اختياري)" items={extras} open={open} onOpen={setOpen} />
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Field label="اسمك" error={errors.name}><Input value={f.name} onChange={(e) => put('name', e.target.value)} autoComplete="name" /></Field>
          <Field label="رقم الواتساب" error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => put('phone', typePhone(e.target.value))} placeholder="01XXXXXXXXX" className="!px-3 text-start" autoComplete="tel" /></Field>
        </div>
        <Button type="submit" size="lg" full icon={Send} loading={busy} className="mt-4">ابعتي القايمة</Button>
        <p className="mt-2 text-center text-[13px] text-muted">مفيش دفع دلوقتي. بتشوفي وتختاري الأول.</p>
      </form>
      <div className="mt-5"><Mine /></div>
      <ContactBubbles intro="عاوزة أجهّز جهاز العروسة" said={f.text} answers={extras.map(([, name, v]) => [name, v])} ask="ممكن تبعتولي اختيارات بالصور والأسعار؟" />
      <ServiceGuide path="/jihaz" />
    </CustomShell>
  );
}
