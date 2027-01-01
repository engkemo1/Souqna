import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, PhoneCall, MessageCircle, GraduationCap, Building2, UtensilsCrossed, Trophy, Baby, Sparkles, Shirt, PartyPopper, Wand2, PenTool, ImagePlus, X, ChevronLeft, BadgeCheck, Send, Users, User, Camera } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import ServiceGuide, { useServiceTitle } from '../../components/market/ServiceGuide.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import StepFlow, { Ask, chip, useSteps } from '../../components/market/StepFlow.jsx';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Field, Input, Textarea } from '../../components/ui/Field.jsx';
import { errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { typePhone, isEgMobile } from '../../lib/phone.js';
import { GARMENTS, fabricName, hasArt, renderSide, sidesOf } from '../../lib/garments.js';
import { shrinkPhoto, canvasFile } from '../../lib/imageTools.js';
import { KIND_AR, GROUP_KINDS, STATUS_AR, myRequests, rememberRequest } from '../../lib/customDesign.js';

const GarmentDesigner = lazy(() => import('../../components/market/GarmentDesigner.jsx'));
const DrawnPicture = lazy(() => import('../../components/market/GarmentDesigner.jsx').then((m) => ({ default: m.DrawnPicture })));
const CK = 'bo.custom.contact';
const loadContact = () => { try { return JSON.parse(localStorage.getItem(CK) || '{}'); } catch { return {}; } };
/** Who the printed pieces are for. «ليا» goes to the team as «other»: the drawing already says what it is. */
const WHO = [['other', 'ليا أو هدية', User], ['graduation', 'دفعة تخرّج', GraduationCap], ['company', 'شركة', Building2], ['restaurant', 'مطعم أو كافيه', UtensilsCrossed], ['team', 'مدرسة أو فريق', Trophy], ['event', 'فرح أو مناسبة', PartyPopper]];
const PRINT_KINDS = GROUP_KINDS;
/** The start page: what is it? Everything after this fits the answer. */
const PATHS = [['dress', 'فستان', 'بالشكل والقماش اللي تحبيه', Sparkles], ['suit', 'بدلة', 'مقاسك ولونك وقصّتك', BadgeCheck], ['baby', 'طقم سبوع', 'باسم المولود', Baby], ['other', 'حاجة تانية', 'براند أو فكرة مختلفة', Wand2]];
const ASK = { dress: 'احكيلنا عن الفستان', suit: 'احكيلنا عن البدلة', baby: 'احكيلنا عن طقم السبوع', other: 'احكيلنا عن فكرتك', print: 'ورّينا التصميم' };
const QTY = [1, 10, 20, 50, 100];
const DRAFT = 'bo.custom.draft';
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); } catch { return null; } };
const keepDraft = (v) => { try { if (v) sessionStorage.setItem(DRAFT, JSON.stringify(v)); else sessionStorage.removeItem(DRAFT); } catch { /* private mode */ } };
const HINT = {
  graduation: 'مثلاً: 80 تيشيرت أسود عليهم اسم الدفعة قدّام واسم كل واحد على الضهر', company: 'مثلاً: 30 بولو كحلي بلوجو الشركة على الصدر', restaurant: 'مثلاً: 12 مريلة و12 تيشيرت بلوجو الكافيه', team: 'مثلاً: 22 طقم رياضي بأرقام وأسماء اللعيبة',
  dress: 'مثلاً: فستان خطوبة موف بكم طويل ودانتيل من فوق، وطول الفستان لحد الأرض', suit: 'مثلاً: بدلة كحلي سليم فيت 3 قطع للفرح', baby: 'مثلاً: طقم سبوع ولد أبيض وذهبي، 3 شهور، ومكتوب عليه اسم المولود', event: 'مثلاً: تيشيرتات متشابهة للعيلة في عيد ميلاد', other: 'مثلاً: عاوز أعمل براند هوديز، 50 قطعة بلوجو بتاعي وتيكت باسمي',
};
const WHEN = ['خلال أسبوع', 'خلال أسبوعين', 'خلال شهر', 'براحتكم'];
const MAX_PHOTOS = 5;
const blankDesign = { garment: 'tshirt', color: '#FFFFFF', front: null, back: null };

export function CustomShell({ children, back = '/', backLabel = 'الرئيسية', wide }) {
  return <div className="min-h-dvh bg-canvas"><MarketHeader /><main className={cx('container pb-20 pt-5 sm:pt-8', wide ? 'max-w-4xl' : 'max-w-2xl')}><Link to={back} className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-elevated px-3.5 py-2 text-sm font-semibold hover:border-fg"><ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />{backLabel}</Link>{children}</main></div>;
}

function MyRequests() {
  const [local] = useState(myRequests);
  const { data } = useApi('/custom-mine');
  const all = [...(data?.items || []), ...local.filter((x) => !(data?.items || []).some((y) => y.token === x.token))];
  if (!all.length) return null;
  return (
    <section className="mb-6 rounded-3xl border border-line bg-elevated p-4 sm:p-5">
      <h2 className="mb-2 font-semibold">طلباتك</h2>
      <ul className="divide-y divide-line">{all.slice(0, 5).map((x) => (
        <li key={x.token}><Link to={`/custom/${x.token}`} className="flex items-center gap-3 py-2.5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFF3EB] text-[#F8620A]"><Shirt className="h-5 w-5" /></span><span className="min-w-0 flex-1"><b className="block truncate text-[15px] font-semibold">{x.item || KIND_AR[x.kind] || 'تصميم خاص'}</b><span className="block text-[13px] text-muted"><span dir="ltr">{x.number}</span>{x.status ? ` · ${STATUS_AR[x.status]}` : ''}</span></span><ChevronLeft className="h-5 w-5 shrink-0 text-muted" /></Link></li>
      ))}</ul>
    </section>
  );
}

export function PhotosField({ files, setFiles, label = 'ارفع صور لشكل شبه اللي في دماغك (لحد 5)' }) {
  const [urls, setUrls] = useState([]); const [busy, setBusy] = useState(false);
  useEffect(() => { const u = files.map((f) => URL.createObjectURL(f)); setUrls(u); return () => u.forEach((x) => URL.revokeObjectURL(x)); }, [files]);
  const add = async (list) => { setBusy(true); const ok = []; for (const f of [...list].slice(0, MAX_PHOTOS - files.length)) ok.push(await shrinkPhoto(f)); setFiles((x) => [...x, ...ok].slice(0, MAX_PHOTOS)); setBusy(false); };
  return (
    <div className="flex flex-wrap gap-2.5">
      {urls.map((u, i) => <span key={u} className="relative h-24 w-24 overflow-hidden rounded-2xl border border-line"><img src={u} alt={`صورة ${i + 1}`} className="h-full w-full object-cover" /><button type="button" aria-label="شيل الصورة" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="absolute end-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"><X className="h-4 w-4" /></button></span>)}
      {files.length < MAX_PHOTOS && <label className={cx('grid h-24 cursor-pointer place-items-center rounded-2xl border border-dashed border-line-strong text-center text-[13px] font-semibold hover:bg-surface focus-within:shadow-ring', files.length ? 'w-24' : 'w-full', busy && 'opacity-60')}><span className="flex flex-col items-center gap-1.5"><ImagePlus className="h-6 w-6 text-[#F8620A]" />{busy ? 'لحظة…' : files.length ? 'كمان صورة' : label}</span><input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => { const l = [...e.target.files]; e.target.value = ''; add(l); }} /></label>}
    </div>
  );
}

const noLogos = (d) => ({ ...d, front: d.front ? { ...d.front, logo: null } : null, back: d.back ? { ...d.back, logo: null } : null }); // pictures are not kept with the draft
const PICS = [['hoodie', '#F8620A'], ['tshirt', '#03244D'], ['cap', '#16181D']];

export default function CustomDesign({ draw = false }) {
  const { t } = useI18n();
  useServiceTitle('/custom-design');
  const toast = useToast(); const navigate = useNavigate();
  const [sp] = useSearchParams(); const asked = sp.get('kind') || '';
  const start = useRef(null);
  if (!start.current) {
    const c = loadContact(); const d = readDraft();
    const path = draw || PRINT_KINDS.includes(asked) ? 'print' : PATHS.some(([k]) => k === asked) ? asked : '';
    const f = { path: '', kind: '', qty: '', details: '', budget: '', needed_by: '', contact_pref: 'whatsapp', ...(d?.f || {}), name: d?.f?.name || c.name || '', phone: d?.f?.phone || c.phone || '' };
    start.current = { direct: !!path, f: path ? { ...f, path, kind: path === 'print' ? (PRINT_KINDS.includes(asked) ? asked : f.path === 'print' ? f.kind : '') : path } : f, design: d?.design || blankDesign, drawing: draw || (d?.drawing ?? true), lost: !!d?.hadLogo };
  }
  const [f, setF] = useState(start.current.f);
  const [photos, setPhotos] = useState([]);
  const [drawing, setDrawing] = useState(start.current.drawing);
  const [design, setDesign] = useState(start.current.design);
  const [logos, setLogos] = useState({ front: null, back: null });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [money, setMoney] = useState(!!start.current.f.budget);
  const [lost, setLost] = useState(start.current.lost); // the page was reloaded: the drawing is back, the picture on it is not
  const sent = useRef(false);
  useEffect(() => { if (!sent.current) keepDraft({ f, drawing, design: noLogos(design), hadLogo: lost || !!(logos.front || logos.back) }); }, [f, drawing, design, logos, lost]);
  const print = f.path === 'print'; const tailored = f.path === 'dress' || f.path === 'suit'; const drawn = print && drawing;
  const told = f.details.trim().length >= 5 || photos.length > 0;
  const { step, go, back } = useSteps(start.current.direct ? 1 : 0, !f.path ? 0 : (drawn && !lost) || (!drawn && told) ? 3 : 1);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const num = (k, max) => (e) => setF({ ...f, [k]: typePhone(e.target.value).replace(/\D/g, '').slice(0, max) });
  const img = (s) => (logos[s] ? (logos[s].cut && logos[s].clear ? logos[s].cut : logos[s].plain) : null);
  const g = GARMENTS[design.garment].label;
  const marked = ['front', 'back'].some((s) => hasArt(design[s], img(s)));
  const label = drawn ? `${g} ${fabricName(design.color)}` : KIND_AR[f.kind] && f.kind !== 'other' ? KIND_AR[f.kind] : 'تصميم خاص';
  const pick = (path) => { setErrors({}); setF({ ...f, path, kind: path === 'print' ? (PRINT_KINDS.includes(f.kind) ? f.kind : '') : path }); if (path === 'print') setDrawing(true); go(1); };
  const next = () => {
    if (step === 1 && !drawn && !told) { setErrors({ details: 'اكتب سطر واحد أو ارفع صورة، عشان نعرف نسعّرلك' }); document.getElementById('cd-details')?.focus(); return; }
    setErrors({}); setLost(false); go(step + 1);
  };

  const submit = async (e) => {
    e.preventDefault();
    const miss = {};
    if (f.name.trim().length < 2) miss.name = 'اكتب اسمك';
    if (!isEgMobile(f.phone)) miss.phone = 'رقم الموبايل ناقص أو مش صحيح (١١ رقم)';
    if (Object.keys(miss).length) { setErrors(miss); document.querySelector(`[autocomplete="${miss.name ? 'name' : 'tel'}"]`)?.focus(); return; }
    setBusy(true); setErrors({});
    const fd = new FormData(); const said = f.details.trim();
    const body = { kind: f.kind || 'other', item: drawn ? g : '', qty: f.qty, budget: money ? f.budget : '', needed_by: f.needed_by, contact_pref: f.contact_pref, name: f.name, phone: f.phone,
      details: drawn ? `${label} ${marked ? 'بالتصميم المرفق' : 'سادة'}. ${said}` : said.length >= 5 ? said : `زي الصور المرفقة. ${said}` };
    Object.entries(body).forEach(([k, v]) => { if (String(v).trim()) fd.set(k, String(v).trim()); });
    photos.forEach((p) => fd.append('photos', p));
    try {
      if (drawn) {
        const clean = (s) => { const a = design[s]; if (!a || !sidesOf(design.garment).includes(s)) return null; return { logo: a.logo && img(s) ? a.logo : null, text: a.text?.value.trim() ? { ...a.text, value: a.text.value.trim() } : null }; };
        const out = { garment: design.garment, color: design.color, front: clean('front'), back: clean('back') };
        fd.set('design', JSON.stringify(out));
        for (const s of sidesOf(design.garment)) {
          if (s === 'back' && !hasArt(out.back, img('back'))) continue;
          const shot = await renderSide({ garment: design.garment, color: design.color, side: s, art: out[s], logoImg: img(s) }); if (shot) fd.set(`preview_${s}`, shot);
          if (out[s]?.logo) { const file = await canvasFile(img(s), `logo-${s}.png`); if (file) fd.set(`logo_${s}`, file); }
        }
      }
      const r = await api('/custom-requests', { method: 'POST', body: fd });
      sent.current = true; keepDraft(null);
      try { localStorage.setItem(CK, JSON.stringify({ name: f.name, phone: f.phone })); } catch { /* ignore */ }
      rememberRequest({ number: r.number, token: r.token, kind: body.kind, item: body.item });
      navigate(`/custom/${r.token}?new=1`, { replace: true });
    } catch (x) { setErrors(fieldErrors(t, x)); toast({ tone: 'error', title: errorMessage(t, x) }); setBusy(false); }
  };

  if (step === 0) {
    return (
      <CustomShell wide>
        <h1 className="font-display text-2xl font-bold leading-snug text-[#03244D] sm:text-3xl">عاوز تعمل إيه؟</h1>
        <p className="mb-5 mt-1 text-[15px] leading-7 text-muted">اختار، ورّينا فكرتك، ويوصلك السعر. مفيش دفع دلوقتي.</p>
        <button type="button" onClick={() => pick('print')} className="flex w-full flex-col overflow-hidden rounded-3xl border border-line bg-elevated text-start transition hover:border-[#F8620A] sm:flex-row-reverse sm:items-center">
          <span className="flex w-full items-end justify-center gap-1 bg-surface px-4 pb-3 pt-4 sm:w-1/2 sm:py-6" aria-hidden="true"><Suspense fallback={<span className="h-28" />}>{PICS.map(([k, color], i) => <DrawnPicture key={k} design={{ ...blankDesign, garment: k, color }} logos={{ front: null, back: null }} className={i === 1 ? 'h-32 w-auto' : 'h-24 w-auto'} />)}</Suspense></span>
          <span className="flex w-full items-center gap-3 p-4 sm:w-1/2 sm:p-6"><span className="min-w-0 flex-1"><b className="block text-lg font-bold text-[#03244D]">صمّم تيشيرت أو هودي</b><span className="mt-0.5 block text-sm leading-6 text-muted">حط لوجو أو كلام وشوف شكلها. قطعة واحدة أو مية.</span></span><span className="shrink-0 rounded-xl bg-[#03244D] px-4 py-3 text-sm font-bold text-white">ابدأ</span></span>
        </button>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{PATHS.map(([k, name, sub, Icon]) => <button key={k} type="button" onClick={() => pick(k)} className="flex flex-col items-start gap-2 rounded-3xl border border-line bg-elevated p-4 text-start transition hover:border-[#F8620A]"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#FFF3EB] text-[#F8620A]"><Icon className="h-6 w-6" strokeWidth={1.75} /></span><b className="text-base font-bold text-[#03244D]">{name}</b><span className="-mt-1.5 text-[13px] leading-5 text-muted">{sub}</span></button>)}</div>
        <div className="mt-6"><MyRequests /></div>
        <ServiceGuide path="/custom-design" />
      </CustomShell>
    );
  }

  const flow = { name: 'تصميم خاص', home: '/', labels: ['التصميم', 'التفاصيل', 'الإرسال'], step, onBack: back };
  if (step === 1) {
    return (
      <StepFlow {...flow} wide={drawn} title={drawn ? 'صمّمها زي ما تحب' : ASK[f.path]} hint={drawn ? undefined : 'صورة لحاجة شبهها، أو سطر واحد. أي حاجة منهم تكفي.'} footer={<Button size="lg" full onClick={next}>التالي</Button>}>
        {drawn ? (
          <>
            {lost && !logos.front && !logos.back && <p role="status" className="mb-3 rounded-2xl bg-[#FFF3EB] p-3 text-sm font-semibold text-[#B03A00]">الصفحة اتفتحت من جديد. تصميمك موجود، بس ارفع الصورة تاني من «صورة».</p>}
            <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}><GarmentDesigner design={design} onDesign={setDesign} logos={logos} onLogos={setLogos} /></Suspense>
            <button type="button" onClick={() => setDrawing(false)} className="mx-auto mt-3 flex min-h-11 items-center gap-2 px-3 text-sm font-semibold text-[#B03A00] hover:underline"><Camera className="h-4 w-4" />عندي صورة بالتصميم، هرفعها بدل ما أرسم</button>
          </>
        ) : (
          <>
            <Ask label="صور"><PhotosField files={photos} setFiles={(x) => { setErrors({}); setPhotos(x); }} label="ارفع صور (لحد 5)" /></Ask>
            <Ask label="اكتب عاوز إيه"><Field error={errors.details} id="cd-details"><Textarea rows={4} aria-label="اكتب عاوز إيه" value={f.details} onChange={set('details')} placeholder={HINT[f.kind] || HINT.graduation} maxLength={1500} /></Field></Ask>
            {print && <button type="button" onClick={() => { setErrors({}); setDrawing(true); }} className="mx-auto mt-3 flex min-h-11 items-center gap-2 px-3 text-sm font-semibold text-[#B03A00] hover:underline"><PenTool className="h-4 w-4" />أصمّمها هنا بنفسي</button>}
          </>
        )}
      </StepFlow>
    );
  }
  if (step === 2) {
    return (
      <StepFlow {...flow} title="كام سؤال سريع" hint="عشان السعر يطلع مظبوط. اللي مش عارفه عدّيه." footer={<Button size="lg" full onClick={next}>التالي</Button>}>
        {print && <Ask label="لمين؟"><div className="flex flex-wrap gap-2">{WHO.map(([k, name, Icon]) => <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: f.kind === k ? '' : k })} className={chip(f.kind === k)}><Icon className="h-4 w-4" />{name}</button>)}</div></Ask>}
        {!tailored && <Ask label="كام قطعة؟"><div className="flex flex-wrap items-center gap-2">{QTY.map((n) => <button key={n} type="button" aria-pressed={f.qty === String(n)} onClick={() => setF({ ...f, qty: String(n) })} className={cx(chip(f.qty === String(n)), 'min-w-14 justify-center')}>{n}</button>)}<Input inputMode="numeric" aria-label="عدد تاني" placeholder="عدد تاني" value={QTY.includes(Number(f.qty)) ? '' : f.qty} onChange={num('qty', 6)} className="!h-11 !w-28 !rounded-full text-center" /></div>
          {GROUP_KINDS.includes(f.kind) && <p className="mt-3 flex items-start gap-2 text-[13px] leading-6 text-muted"><Users className="mt-1 h-4 w-4 shrink-0 text-[#F8620A]" />متشيلش هم المقاسات: هتاخد لينك تحطه في الجروب وكل واحد يكتب مقاسه.</p>}</Ask>}
        <Ask label="محتاجه إمتى؟"><div className="flex flex-wrap gap-2">{WHEN.map((w) => <button key={w} type="button" aria-pressed={f.needed_by === w} onClick={() => setF({ ...f, needed_by: f.needed_by === w ? '' : w })} className={chip(f.needed_by === w)}>{w}</button>)}</div></Ask>
        {drawn && <Ask label="حاجة تانية نعرفها؟" optional><Textarea rows={2} aria-label="ملاحظات" value={f.details} onChange={set('details')} placeholder="مثلاً: اسم كل واحد على الضهر" maxLength={1300} /></Ask>}
        {money ? <Ask label="ميزانيتك كام؟" optional><Input autoFocus={!f.budget} dir="ltr" inputMode="numeric" aria-label="الميزانية" value={f.budget} onChange={num('budget', 7)} suffix="ج.م" className="max-w-52" /></Ask>
          : <button type="button" onClick={() => setMoney(true)} className="mt-5 min-h-11 text-sm font-semibold text-[#B03A00] hover:underline">+ حاطط ميزانية معيّنة؟</button>}
      </StepFlow>
    );
  }
  return (
    <form onSubmit={submit} noValidate>
      <StepFlow {...flow} title="نبعتلك السعر فين؟" footer={<><Button type="submit" size="lg" full loading={busy} icon={Send}>ابعت واعرف السعر</Button><p className="mt-2 text-center text-[13px] text-muted">مفيش دفع دلوقتي. بتوافق على السعر الأول.</p></>}>
        <div className="mb-6 flex items-center gap-3 rounded-3xl border border-line bg-elevated p-3">
          {drawn ? <Suspense fallback={<span className="h-20 w-[72px]" />}><DrawnPicture design={design} logos={logos} className="h-20 w-auto shrink-0 rounded-xl bg-surface" /></Suspense> : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[#FFF3EB] text-[#F8620A]"><Shirt className="h-7 w-7" /></span>}
          <p className="min-w-0 flex-1"><b className="block text-[15px] text-[#03244D]">{label}</b><span className="line-clamp-2 text-[13px] leading-5 text-muted">{[f.qty && !tailored && (f.qty === '1' ? 'قطعة واحدة' : `العدد: ${f.qty}`), f.needed_by, photos.length > 0 && (photos.length === 1 ? 'صورة مرفقة' : `الصور: ${photos.length}`), !drawn && f.details.trim()].filter(Boolean).join(' · ')}</span></p>
          <button type="button" onClick={() => go(1)} className="h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#B03A00] hover:bg-[#FFF3EB]">عدّل</button>
        </div>
        <div className="space-y-4">
          <Field label="اسمك" error={errors.name}><Input value={f.name} onChange={set('name')} autoComplete="name" /></Field>
          <Field label="رقم الموبايل" error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="01XXXXXXXXX" className="text-start" autoComplete="tel" /></Field>
        </div>
        <Ask label="تحب نكلمك إزاي؟"><div className="flex flex-wrap gap-2">{[['whatsapp', 'واتساب', MessageCircle], ['call', 'مكالمة', PhoneCall]].map(([k, name, Icon]) => <button key={k} type="button" aria-pressed={f.contact_pref === k} onClick={() => setF({ ...f, contact_pref: k })} className={chip(f.contact_pref === k)}><Icon className="h-4 w-4" />{name}</button>)}</div></Ask>
      </StepFlow>
    </form>
  );
}
