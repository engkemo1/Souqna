import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, PhoneCall, MessageCircle, GraduationCap, Building2, UtensilsCrossed, Trophy, Baby, Sparkles, Shirt, PartyPopper, Wand2, PenTool, ImagePlus, X, ChevronLeft, BadgeCheck, Send, Users } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import ServiceGuide, { useServiceTitle } from '../../components/market/ServiceGuide.jsx';
import { useI18n } from '../../lib/i18n.jsx';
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
const CK = 'bo.custom.contact';
const loadContact = () => { try { return JSON.parse(localStorage.getItem(CK) || '{}'); } catch { return {}; } };
const KINDS = [['graduation', 'تخرّج / دفعة', GraduationCap], ['company', 'شركة / موظفين', Building2], ['restaurant', 'مطعم / كافيه', UtensilsCrossed], ['team', 'مدرسة / فريق', Trophy], ['dress', 'فستان بتصميمك', Sparkles], ['suit', 'بدلة بتصميمك', BadgeCheck], ['baby', 'طقم سبوع', Baby], ['event', 'فرح / مناسبة', PartyPopper], ['other', 'براند أو حاجة تانية', Wand2]];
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

const Num = ({ n }) => <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#03244D] text-xs text-white">{n}</span>;
const chip = (on) => cx('rounded-full border px-3.5 py-2 text-[13px] font-semibold transition', on ? 'border-[#03244D] bg-[#03244D] text-white' : 'border-line-strong bg-elevated hover:border-fg');

export default function CustomDesign({ draw = false }) {
  const { t } = useI18n();
  useServiceTitle('/custom-design');
  const toast = useToast(); const navigate = useNavigate();
  const saved = useRef(loadContact()).current;
  const [sp] = useSearchParams();
  const startKind = KINDS.some(([k]) => k === sp.get('kind')) ? sp.get('kind') : '';
  const [f, setF] = useState({ kind: startKind, item: '', qty: '', details: '', budget: '', needed_by: '', contact_pref: 'whatsapp', name: saved.name || '', phone: saved.phone || '' });
  const [photos, setPhotos] = useState([]);
  const [designing, setDesigning] = useState(draw);
  const [design, setDesign] = useState(blankDesign);
  const [logos, setLogos] = useState({ front: null, back: null });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const tailored = f.kind === 'dress' || f.kind === 'suit';
  const showDesigner = designing && !tailored;
  const img = (s) => (logos[s] ? (logos[s].cut && logos[s].clear ? logos[s].cut : logos[s].plain) : null);
  const drawn = showDesigner && (['front', 'back'].some((s) => hasArt(design[s], img(s))) || design.color !== blankDesign.color || design.garment !== blankDesign.garment);

  const submit = async (e) => {
    e.preventDefault();
    if (!drawn && f.details.trim().length < 5) { setErrors({ details: 'اكتب لنا عاوز إيه في سطر واحد على الأقل' }); document.getElementById('cd-details')?.focus(); return; }
    // said in plain words here, before anything is sent: an empty name used to come back from the server as a refused request
    const miss = {};
    if (f.name.trim().length < 2) miss.name = 'اكتب اسمك';
    if (!isEgMobile(f.phone)) miss.phone = 'رقم الموبايل ناقص أو مش صحيح (١١ رقم)';
    if (Object.keys(miss).length) { setErrors(miss); document.querySelector(`[autocomplete="${miss.name ? 'name' : 'tel'}"]`)?.focus(); return; }
    setBusy(true); setErrors({});
    const g = GARMENTS[design.garment].label; const fd = new FormData();
    const body = { ...f, kind: f.kind || 'other', item: f.item || (drawn ? g : ''), details: f.details.trim().length >= 5 ? f.details : `${g} ${fabricName(design.color)} بالتصميم المرفق. ${f.details}` };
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
      try { localStorage.setItem(CK, JSON.stringify({ name: f.name, phone: f.phone })); } catch { /* ignore */ }
      rememberRequest({ number: r.number, token: r.token, kind: body.kind, item: body.item });
      navigate(`/custom/${r.token}?new=1`, { replace: true });
    } catch (x) { setErrors(fieldErrors(t, x)); toast({ tone: 'error', title: errorMessage(t, x) }); setBusy(false); }
  };

  return (
    <CustomShell wide>
      <header className="mb-6 rounded-3xl bg-[#03244D] p-5 text-white sm:p-7">
        <h1 className="font-display text-2xl font-bold leading-snug sm:text-3xl">اللي في دماغك.. بيتنفّذ</h1>
        <p className="mt-1.5 max-w-xl text-[15px] leading-7 text-white/80">يونيفورم، دفعة تخرّج، فستان، براند بتاعك، أو قطعة واحدة ليك. ابعت الفكرة وهيوصلك عرض بالسعر تشوفه وتوافق عليه.</p>
        <ol className="mt-4 grid gap-2 text-sm sm:grid-cols-3">{[[Send, 'ابعت فكرتك مجانًا'], [BadgeCheck, 'يوصلك السعر وتوافق أو تعدّل'], [Shirt, 'ننفّذ وتتابع كل خطوة']].map(([Icon, text]) => <li key={text} className="flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2.5 font-medium"><Icon className="h-[18px] w-[18px] shrink-0 text-[#FF9A5C]" />{text}</li>)}</ol>
      </header>
      <MyRequests />
      <form onSubmit={submit} noValidate className="space-y-5">
        <section className="rounded-3xl border border-line bg-elevated p-4 sm:p-6">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Num n={1} />بتعمل إيه؟</h2>
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">{KINDS.map(([k, label, Icon]) => { const on = f.kind === k; return <button key={k} type="button" aria-pressed={on} onClick={() => setF({ ...f, kind: on ? '' : k })} className={cx('flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border px-1.5 py-3 text-center text-[13px] font-semibold leading-tight transition sm:text-sm', on ? 'border-[#F8620A] bg-[#FFF3EB] text-[#B03A00] ring-1 ring-[#F8620A]' : 'border-line bg-elevated hover:border-line-strong')}><Icon className={cx('h-6 w-6', on ? 'text-[#F8620A]' : 'text-[#03244D]')} strokeWidth={1.75} />{label}</button>; })}</div>
        </section>

        <section className="rounded-3xl border border-line bg-elevated p-4 sm:p-6">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Num n={2} />ورّينا التصميم</h2>
          {!tailored && (showDesigner ? (
            <div className="mb-5">
              <div className="mb-3 flex items-center justify-between gap-2"><p className="text-sm font-semibold text-[#B03A00]">صمّمها بنفسك</p><button type="button" onClick={() => setDesigning(false)} className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-surface"><X className="h-4 w-4" />من غير تصميم</button></div>
              <Suspense fallback={<Skeleton className="h-80 w-full rounded-3xl" />}><GarmentDesigner design={design} onDesign={setDesign} logos={logos} onLogos={setLogos} /></Suspense>
            </div>
          ) : (
            <button type="button" onClick={() => setDesigning(true)} className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-[#F8620A] bg-[#FFF3EB] p-3.5 text-start transition hover:brightness-[.98]"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#F8620A] text-white"><PenTool className="h-6 w-6" /></span><span className="min-w-0 flex-1"><b className="block text-[15px] text-[#03244D]">صمّمها دلوقتي وشوف شكلها</b><span className="block text-[13px] text-[#43516a]">تيشيرت، هودي، بولو، كاب.. حط اللوجو والكلام عليها بنفسك</span></span><ChevronLeft className="h-5 w-5 shrink-0 text-[#B03A00]" /></button>
          ))}
          <p className="mb-2 text-sm font-semibold">صور <span className="font-normal text-muted">(اختياري)</span></p>
          <PhotosField files={photos} setFiles={setPhotos} />
          <div className="mt-4"><Field label="احكيلنا عاوز إيه" optional={drawn ? 'اختياري' : undefined} error={errors.details} id="cd-details"><Textarea rows={4} value={f.details} onChange={set('details')} placeholder={HINT[f.kind] || HINT.graduation} maxLength={1500} /></Field></div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="العدد" optional="اختياري" error={errors.qty}><Input dir="ltr" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: typePhone(e.target.value).replace(/\D/g, '').slice(0, 6) })} placeholder={tailored ? '1' : '50'} className="text-start" /></Field>
            <Field label="الميزانية (ج.م)" optional="اختياري" error={errors.budget}><Input dir="ltr" inputMode="numeric" value={f.budget} onChange={(e) => setF({ ...f, budget: typePhone(e.target.value).replace(/\D/g, '').slice(0, 7) })} className="text-start" /></Field>
          </div>
          <p className="mb-2 mt-4 text-sm font-medium">محتاجه إمتى؟</p>
          <div className="flex flex-wrap gap-2">{WHEN.map((w) => <button key={w} type="button" aria-pressed={f.needed_by === w} onClick={() => setF({ ...f, needed_by: f.needed_by === w ? '' : w })} className={chip(f.needed_by === w)}>{w}</button>)}</div>
          {GROUP_KINDS.includes(f.kind) && <p className="mt-4 flex items-start gap-2 rounded-2xl bg-surface px-3.5 py-3 text-[13px] leading-6 text-muted"><Users className="mt-1 h-4 w-4 shrink-0 text-[#F8620A]" />متجمّعش المقاسات بنفسك: بعد ما تبعت هتاخد لينك تحطه في الجروب، وكل واحد يكتب مقاسه.</p>}
        </section>

        <section className="rounded-3xl border border-line bg-elevated p-4 sm:p-6">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Num n={3} />نوصلك إزاي؟</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="اسمك" error={errors.name}><Input value={f.name} onChange={set('name')} autoComplete="name" /></Field>
            <Field label="رقم الموبايل" error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="01XXXXXXXXX" className="text-start" autoComplete="tel" /></Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">{[['whatsapp', 'واتساب', MessageCircle], ['call', 'مكالمة', PhoneCall]].map(([k, label, Icon]) => <button key={k} type="button" aria-pressed={f.contact_pref === k} onClick={() => setF({ ...f, contact_pref: k })} className={cx(chip(f.contact_pref === k), 'inline-flex items-center gap-2')}><Icon className="h-4 w-4" />{label}</button>)}</div>
          <Button type="submit" size="lg" full loading={busy} icon={Send} className="mt-5">ابعت الطلب</Button>
          <p className="mt-2.5 text-center text-[13px] text-muted">مفيش دفع دلوقتي ولا التزام. بتوافق على السعر الأول.</p>
        </section>
      </form>
      <ServiceGuide path="/custom-design" />
    </CustomShell>
  );
}
