import Extras from '../../components/market/Extras.jsx';
import ContactBubbles from '../../components/market/ContactBubbles.jsx';
import PageHero from '../../components/market/PageHero.jsx';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, PhoneCall, MessageCircle, GraduationCap, Building2, UtensilsCrossed, Trophy, Shirt, PartyPopper, PenTool, ImagePlus, X, ChevronLeft, Send, Minus, Plus, Users, User, Camera } from 'lucide-react';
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
/** What people ask for, as one tap above the box: [key, name, the kind the team sees, the piece]. Nobody has to choose. */
const TYPES = [['dress', 'فستان', 'dress'], ['suit', 'بدلة', 'suit'], ['tshirt', 'تيشيرت أو هودي', 'other', 'تيشيرت أو هودي'], ['company', 'يونيفورم', 'company'], ['baby', 'طقم سبوع', 'baby'], ['graduation', 'دفعة تخرّج', 'graduation']];
const MORE_TYPES = [['restaurant', 'مطعم أو كافيه', 'restaurant'], ['team', 'مدرسة أو فريق', 'team'], ['event', 'فرح أو مناسبة', 'event']]; // shown when a link asked for one
const TYPE = (k) => [...TYPES, ...MORE_TYPES].find(([x]) => x === k);

const DRAFT = 'bo.custom.draft';
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); } catch { return null; } };
const keepDraft = (v) => { try { if (v) sessionStorage.setItem(DRAFT, JSON.stringify(v)); else sessionStorage.removeItem(DRAFT); } catch { /* private mode */ } };
const HINT = {
  tshirt: 'مثلاً: هودي أسود مقاس XL، وعليه اسمي على الضهر بخط أبيض',
  graduation: 'مثلاً: 80 تيشيرت أسود عليهم اسم الدفعة قدّام واسم كل واحد على الضهر', company: 'مثلاً: 30 بولو كحلي بلوجو الشركة على الصدر', restaurant: 'مثلاً: 12 مريلة و12 تيشيرت بلوجو الكافيه', team: 'مثلاً: 22 طقم رياضي بأرقام وأسماء اللعيبة',
  dress: 'مثلاً: فستان خطوبة موف بكم طويل ودانتيل من فوق، وطول الفستان لحد الأرض', suit: 'مثلاً: بدلة كحلي سليم فيت 3 قطع للفرح', baby: 'مثلاً: طقم سبوع ولد أبيض وذهبي، 3 شهور، ومكتوب عليه اسم المولود', event: 'مثلاً: تيشيرتات متشابهة للعيلة في عيد ميلاد', '': 'مثلاً: فستان خطوبة موف بكم طويل ودانتيل من فوق، مقاس 40',
};
const WHEN = ['خلال أسبوع', 'خلال أسبوعين', 'خلال شهر', 'براحتكم'];
const COLORS = [['أسود', '#16181D'], ['أبيض', '#FFFFFF'], ['كحلي', '#12264F'], ['رمادي', '#9AA1AC'], ['بيج', '#DCC7A6'], ['بني', '#6B4630'], ['أحمر', '#C8202F'], ['وردي', '#F2A7BE'], ['موف', '#8C6BB8'], ['أزرق', '#2F6FD6'], ['زيتي', '#5B6236'], ['أخضر', '#1F8A54']];
const FABRICS = ['على ذوقكم', 'قطن', 'ميلتون', 'كتان', 'جينز', 'ستان', 'دانتيل', 'شيفون'];
/** What was answered in the small questions goes to the team under the customer's own words, one on a line. */
const answers = (f) => [['المقاس', f.size], ['اللون', f.color], ['الخامة', f.fabric]].filter(([, v]) => String(v || '').trim()).map(([k, v]) => `${k}: ${String(v).trim()}`).join('\n');
const MAX_PHOTOS = 5;
const blankDesign = { garment: 'tshirt', color: '#FFFFFF', front: null, back: null };

export function CustomShell({ children, back = '/', backLabel = 'الرئيسية', wide, noBack }) {
  return <div className="min-h-dvh bg-canvas"><MarketHeader /><main className={cx('container pb-20 pt-5 sm:pt-8', wide ? 'max-w-4xl' : 'max-w-2xl')}>{!noBack && <Link to={back} className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-elevated px-3.5 py-2 text-sm font-semibold hover:border-fg"><ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />{backLabel}</Link>}{children}</main></div>;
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

export function PhotosField({ files, setFiles, label = 'ارفع صور لشكل شبه اللي في دماغك (لحد 5)', big, max = MAX_PHOTOS }) {
  const [urls, setUrls] = useState([]); const [busy, setBusy] = useState(false);
  useEffect(() => { const u = files.map((f) => URL.createObjectURL(f)); setUrls(u); return () => u.forEach((x) => URL.revokeObjectURL(x)); }, [files]);
  const add = async (list) => { setBusy(true); const ok = []; for (const f of [...list].slice(0, max - files.length)) ok.push(await shrinkPhoto(f)); setFiles((x) => [...x, ...ok].slice(0, max)); setBusy(false); };
  return (
    <div className="flex flex-wrap gap-2.5">
      {urls.map((u, i) => <span key={u} className="relative h-24 w-24 overflow-hidden rounded-2xl border border-line"><img src={u} alt={`صورة ${i + 1}`} className="h-full w-full object-cover" /><button type="button" aria-label="شيل الصورة" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="absolute end-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"><X className="h-4 w-4" /></button></span>)}
      {files.length < max && <label className={cx('grid cursor-pointer place-items-center rounded-2xl border border-dashed text-center text-[13px] font-semibold focus-within:shadow-ring', big && !files.length ? 'h-14 border-[#F8620A]/60 bg-[#FFF4EC] hover:bg-[#FFEBDD]' : 'h-24 border-line-strong hover:bg-surface', files.length ? 'w-24' : 'w-full', busy && 'opacity-60')}>
        {big && !files.length ? <span className="flex items-center gap-2.5 text-[15px] font-bold text-[#B03A00]"><Camera className="h-6 w-6 text-[#F8620A]" />{busy ? '…' : typeof big === 'string' ? big : 'ضيف صورة'}</span>
          : <span className="flex flex-col items-center gap-1.5"><ImagePlus className="h-6 w-6 text-[#F8620A]" />{busy ? 'لحظة…' : files.length ? 'كمان صورة' : label}</span>}<input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => { const l = [...e.target.files]; e.target.value = ''; add(l); }} /></label>}
    </div>
  );
}

const noLogos = (d) => ({ ...d, front: d.front ? { ...d.front, logo: null } : null, back: d.back ? { ...d.back, logo: null } : null }); // pictures are not kept with the draft
const PICS = [['hoodie', '#F8620A'], ['tshirt', '#03244D']];

export default function CustomDesign({ draw = false }) {
  const { t } = useI18n();
  useServiceTitle('/custom-design');
  const toast = useToast(); const navigate = useNavigate();
  const [sp] = useSearchParams(); const asked = sp.get('kind') || '';
  const start = useRef(null);
  if (!start.current) {
    const c = loadContact(); const d = readDraft();
    const f = { type: '', kind: '', qty: '', details: '', size: '', color: '', fabric: '', budget: '', needed_by: '', contact_pref: 'whatsapp', ...(d?.f || {}), name: d?.f?.name || c.name || '', phone: d?.f?.phone || c.phone || '' };
    if (draw) f.kind = PRINT_KINDS.includes(asked) ? asked : f.kind; else if (TYPE(asked)) f.type = asked;
    start.current = { f, design: d?.design || blankDesign, lost: !!d?.hadLogo };
  }
  const [f, setF] = useState(start.current.f);
  const [photos, setPhotos] = useState([]);
  const [design, setDesign] = useState(start.current.design);
  const [logos, setLogos] = useState({ front: null, back: null });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [money, setMoney] = useState(!!start.current.f.budget);
  const [lost, setLost] = useState(start.current.lost); // the page was reloaded: the drawing is back, the picture on it is not
  const sent = useRef(false);
  useEffect(() => { if (!sent.current) keepDraft({ f, design: noLogos(design), hadLogo: lost || !!(logos.front || logos.back) }); }, [f, design, logos, lost]);
  const told = f.details.trim().length >= 5 || photos.length > 0;
  // step 0: write it, add a photo, send. Steps 1-3: only for those who chose to draw the piece themselves.
  const { step, go, back } = useSteps(draw ? 1 : 0, lost ? 1 : 3);
  const drawn = step > 0; const type = TYPE(f.type);
  const clear = (k) => { if (errors[k]) setErrors({ ...errors, [k]: undefined }); };
  const set = (k) => (e) => { clear(k); setF({ ...f, [k]: e.target.value }); };
  const num = (k, max) => (e) => setF({ ...f, [k]: typePhone(e.target.value).replace(/\D/g, '').slice(0, max) });
  const img = (s) => (logos[s] ? (logos[s].cut && logos[s].clear ? logos[s].cut : logos[s].plain) : null);
  const g = GARMENTS[design.garment].label;
  const marked = ['front', 'back'].some((s) => hasArt(design[s], img(s)));
  const label = drawn ? `${g} ${fabricName(design.color)}` : type?.[1] || 'تصميم خاص';
  const toForm = () => navigate('/custom-design', { replace: true });
  const next = () => { setErrors({}); setLost(false); go(step + 1); };

  const submit = async (e) => {
    e.preventDefault();
    const miss = {};
    if (!drawn && !told) miss.details = 'اكتب سطر واحد أو ضيف صورة، عشان نعرف نسعّرلك';
    if (f.name.trim().length < 2) miss.name = 'اكتب اسمك';
    if (!isEgMobile(f.phone)) miss.phone = 'رقم الموبايل ناقص أو مش صحيح (١١ رقم)';
    if (Object.keys(miss).length) { setErrors(miss); (miss.details ? document.getElementById('cd-details') : document.querySelector(`[autocomplete="${miss.name ? 'name' : 'tel'}"]`))?.focus(); return; }
    setBusy(true); setErrors({});
    const more = answers(drawn ? { size: f.size } : f); const withAnswers = (x) => (more ? `${x.trim()}\n\n${more}` : x);
    const fd = new FormData(); const said = f.details.trim();
    const body = { kind: (drawn ? f.kind : type?.[2]) || 'other', item: drawn ? g : type?.[3] || '', qty: f.qty, budget: f.budget, needed_by: f.needed_by, contact_pref: f.contact_pref, name: f.name, phone: f.phone,
      details: withAnswers(drawn ? `${label} ${marked ? 'بالتصميم المرفق' : 'سادة'}. ${said}` : said.length >= 5 ? said : `زي الصور المرفقة. ${said}`) };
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


  const who = (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="اسمك" error={errors.name}><Input value={f.name} onChange={set('name')} autoComplete="name" /></Field>
        <Field label="رقم الموبايل" error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => { clear('phone'); setF({ ...f, phone: typePhone(e.target.value) }); }} placeholder="01XXXXXXXXX" className="text-start" autoComplete="tel" /></Field>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2"><span className="me-1 text-sm font-semibold">نكلمك</span>{[['whatsapp', 'واتساب', MessageCircle], ['call', 'مكالمة', PhoneCall]].map(([k, name, Icon]) => <button key={k} type="button" aria-pressed={f.contact_pref === k} onClick={() => setF({ ...f, contact_pref: k })} className={chip(f.contact_pref === k)}><Icon className="h-4 w-4" />{name}</button>)}</div>
    </>
  );
  const count = Number(f.qty) || 0; const setQty = (n) => setF({ ...f, qty: n > 0 ? String(Math.min(99999, n)) : '' });
  const step1 = 'grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line-strong bg-elevated text-[#03244D] transition hover:border-fg disabled:opacity-35';
  const qty = (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="زوّد" onClick={() => setQty(count + 1)} className={step1}><Plus className="h-5 w-5" /></button>
      <Input inputMode="numeric" aria-label="الكمية" placeholder="كام قطعة؟" value={f.qty} onChange={num('qty', 5)} className="text-center font-bold" />
      <button type="button" aria-label="قلّل" disabled={!count} onClick={() => setQty(count - 1)} className={step1}><Minus className="h-5 w-5" /></button>
    </div>
  );
  const [open, setOpen] = useState(''); // the one small question that is open
  const size = <Input aria-label="المقاس" value={f.size} onChange={set('size')} maxLength={120} placeholder={count > 1 ? 'مثلاً: 3 لارج و2 إكس لارج' : type?.[0] === 'baby' ? 'مثلاً: 3 شهور' : 'مثلاً: XL، أو طولك ووزنك'} />;
  const row = (list, k) => <div className="scroll-x -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">{list.map((v) => <button key={v} type="button" aria-pressed={f[k] === v} onClick={() => setF({ ...f, [k]: f[k] === v ? '' : v })} className={cx(chip(f[k] === v), 'shrink-0')}>{v}</button>)}</div>;
  const note = <p className="mt-2 text-center text-[13px] text-muted">مفيش دفع دلوقتي. بتوافق على السعر الأول.</p>;

  if (step === 0) {
    const types = [...TYPES, ...MORE_TYPES.filter(([k]) => k === f.type)];
    const pickOne = (k, v) => { setF({ ...f, [k]: f[k] === v ? '' : v }); setOpen(''); };
    const options = (list, k) => <div className="flex flex-wrap gap-2">{list.map((v) => <button key={v} type="button" aria-pressed={f[k] === v} onClick={() => pickOne(k, v)} className={chip(f[k] === v)}>{v}</button>)}</div>;
    // [key, its name, the answer as said on the button, what opens]
    const extras = [
      ['qty', 'الكمية', f.qty, qty],
      ['size', 'المقاس', f.size, size],
      ['color', 'اللون', f.color, <div key="c" className="flex flex-wrap gap-2.5">{COLORS.map(([name, hex]) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={f.color === name} onClick={() => pickOne('color', name)} className={cx('h-10 w-10 rounded-full border border-black/15 transition hover:scale-105', f.color === name && 'ring-[3px] ring-[#F8620A] ring-offset-2')} style={{ backgroundColor: hex }} />)}</div>],
      ...(type ? [['type', 'النوع', type[1], <div key="t" className="flex flex-wrap gap-2">{types.map(([k, name]) => <button key={k} type="button" aria-pressed={f.type === k} onClick={() => pickOne('type', k)} className={chip(f.type === k)}>{name}</button>)}</div>]] : []), // only when a link already said it
      ['fabric', 'الخامة', f.fabric, options(FABRICS, 'fabric')],
      ['needed_by', 'الميعاد', f.needed_by, options(WHEN, 'needed_by')],
      ['budget', 'الميزانية', f.budget && `${f.budget} ج.م`, <Input key="b" inputMode="numeric" aria-label="الميزانية" value={f.budget} onChange={num('budget', 7)} placeholder="مثلاً: 1500 ج.م" />],
    ];
    return (
      <CustomShell noBack>
        <PageHero className="mb-4" tone="navy" art="design" title="قولنا عاوز إيه" sub="اكتب سطر أو ابعت صورة، ونبعتلك السعر. بس كده." />
        <form onSubmit={submit} noValidate className="rounded-3xl border border-line bg-elevated p-4 sm:p-6">
          <Field error={errors.details} id="cd-details"><Textarea rows={3} aria-label="اكتب عاوز إيه" value={f.details} onChange={set('details')} placeholder={HINT[f.type] || HINT['']} maxLength={1000} /></Field>
          <div className="mt-2.5"><PhotosField big files={photos} setFiles={(x) => { setErrors({ ...errors, details: undefined }); setPhotos(x); }} /></div>

          <Extras title="عاوز تزوّد حاجة؟ (اختياري)" items={extras} open={open} onOpen={setOpen} />

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Field label="اسمك" error={errors.name}><Input value={f.name} onChange={set('name')} autoComplete="name" /></Field>
            <Field label="رقم الواتساب" error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => { clear('phone'); setF({ ...f, phone: typePhone(e.target.value) }); }} placeholder="01XXXXXXXXX" className="!px-3 text-start" autoComplete="tel" /></Field>
          </div>
          <Button type="submit" size="lg" full loading={busy} icon={Send} className="mt-4">ابعت واعرف السعر</Button>
          {note}
        </form>
        <button type="button" onClick={() => go(1)} className="mx-auto mt-3 flex min-h-11 items-center gap-2 px-3 text-sm font-semibold text-[#B03A00] hover:underline"><PenTool className="h-4 w-4" />{marked ? 'كمّل تصميمك' : 'أو صمّم تيشيرت أو هودي بنفسك'}</button>
        <div className="mt-4"><MyRequests /></div>
        <ContactBubbles intro="عاوز أعمل تصميم خاص" said={f.details} answers={extras.map(([, name, v]) => [name, v])} ask="ممكن أعرف السعر؟" />
        <ServiceGuide path="/custom-design" />
      </CustomShell>
    );
  }

  const flow = { name: 'تصميم خاص', home: '/', labels: ['التصميم', 'التفاصيل', 'الإرسال'], step, onBack: back };
  if (step === 1) {
    return (
      <StepFlow {...flow} wide title="صمّمها زي ما تحب" footer={<Button size="lg" full onClick={next}>التالي</Button>}>
            {lost && !logos.front && !logos.back && <p role="status" className="mb-3 rounded-2xl bg-[#FFF3EB] p-3 text-sm font-semibold text-[#B03A00]">الصفحة اتفتحت من جديد. تصميمك موجود، بس ارفع الصورة تاني من «صورة».</p>}
            <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}><GarmentDesigner design={design} onDesign={setDesign} logos={logos} onLogos={setLogos} /></Suspense>
            <button type="button" onClick={toForm} className="mx-auto mt-3 flex min-h-11 items-center gap-2 px-3 text-sm font-semibold text-[#B03A00] hover:underline"><Camera className="h-4 w-4" />أسهل؟ اكتب أو ابعت صورة بدل ما ترسم</button>
      </StepFlow>
    );
  }
  if (step === 2) {
    return (
      <StepFlow {...flow} title="كام سؤال سريع" hint="عشان السعر يطلع مظبوط. اللي مش عارفه عدّيه." footer={<Button size="lg" full onClick={next}>التالي</Button>}>
        <Ask label="لمين؟"><div className="flex flex-wrap gap-2">{WHO.map(([k, name, Icon]) => <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: f.kind === k ? '' : k })} className={chip(f.kind === k)}><Icon className="h-4 w-4" />{name}</button>)}</div></Ask>
        <Ask label="كام قطعة؟">{qty}
          {GROUP_KINDS.includes(f.kind) && <p className="mt-3 flex items-start gap-2 text-[13px] leading-6 text-muted"><Users className="mt-1 h-4 w-4 shrink-0 text-[#F8620A]" />متشيلش هم المقاسات: هتاخد لينك تحطه في الجروب وكل واحد يكتب مقاسه.</p>}</Ask>
        <Ask label="المقاس" optional>{size}</Ask>
        <Ask label="محتاجه إمتى؟">{row(WHEN, 'needed_by')}</Ask>
        <Ask label="حاجة تانية نعرفها؟" optional><Textarea rows={2} aria-label="ملاحظات" value={f.details} onChange={set('details')} placeholder="مثلاً: اسم كل واحد على الضهر" maxLength={1000} /></Ask>
        {money ? <Ask label="ميزانيتك كام؟" optional><Input autoFocus={!f.budget} dir="ltr" inputMode="numeric" aria-label="الميزانية" value={f.budget} onChange={num('budget', 7)} suffix="ج.م" className="max-w-52" /></Ask>
          : <button type="button" onClick={() => setMoney(true)} className="mt-5 min-h-11 text-sm font-semibold text-[#B03A00] hover:underline">+ حاطط ميزانية معيّنة؟</button>}
      </StepFlow>
    );
  }
  return (
    <form onSubmit={submit} noValidate>
      <StepFlow {...flow} title="نبعتلك السعر فين؟" footer={<><Button type="submit" size="lg" full loading={busy} icon={Send}>ابعت واعرف السعر</Button>{note}</>}>
        <div className="mb-6 flex items-center gap-3 rounded-3xl border border-line bg-elevated p-3">
          <Suspense fallback={<span className="h-20 w-[72px]" />}><DrawnPicture design={design} logos={logos} className="h-20 w-auto shrink-0 rounded-xl bg-surface" /></Suspense>
          <p className="min-w-0 flex-1"><b className="block text-[15px] text-[#03244D]">{label}</b><span className="line-clamp-2 text-[13px] leading-5 text-muted">{[f.qty && (f.qty === '1' ? 'قطعة واحدة' : `العدد: ${f.qty}`), f.needed_by].filter(Boolean).join(' · ')}</span></p>
          <button type="button" onClick={() => go(1)} className="h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#B03A00] hover:bg-[#FFF3EB]">عدّل</button>
        </div>
        {who}
      </StepFlow>
    </form>
  );
}
