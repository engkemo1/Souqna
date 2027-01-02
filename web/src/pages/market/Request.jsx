import ContactBubbles from '../../components/market/ContactBubbles.jsx';
import Extras from '../../components/market/Extras.jsx';
import PageHero from '../../components/market/PageHero.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { PackagePlus, Eye, Send, ImagePlus, X, Check, Copy, MessageCircle, ArrowRight, PencilLine, Tag, ExternalLink } from 'lucide-react';
import { GOVERNORATES } from '@souqna/shared';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useTitle } from '../../lib/useTitle.js';
import ServiceGuide, { useServiceTitle } from '../../components/market/ServiceGuide.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { shrinkPhoto } from '../../lib/imageTools.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import OrderPushBanner from '../../components/track/OrderPushBanner.jsx';
import Button from '../../components/ui/Button.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Field, Input, Textarea, Select } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState, errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { SALES_WHATSAPP } from '../../config/contact.js';
import { visualHandoff } from '../../lib/visualHandoff.js';
import { cx } from '../../components/ui/cx.js';
import { typePhone, isEgMobile } from '../../lib/phone.js';
import { PhotosField } from './CustomDesign.jsx';
import { Card, Messages, StepLine } from './CustomTrack.jsx';

const CK = 'bo.request.contact';
const loadContact = () => { try { return JSON.parse(localStorage.getItem(CK) || '{}'); } catch { return {}; } };
/** The requests sent from this browser: he has no account, and a lost link would be a lost request. */
const RK = 'bo.request.mine';
const mineList = () => { try { const l = JSON.parse(localStorage.getItem(RK) || '[]'); return Array.isArray(l) ? l.filter((x) => x?.token) : []; } catch { return []; } };
const saveMine = (l) => { try { localStorage.setItem(RK, JSON.stringify(l.slice(0, 10))); } catch { /* private mode */ } };
const remember = (x) => saveMine([{ token: x.token, title: x.title, number: x.number }, ...mineList().filter((y) => y.token !== x.token)]);
const digits = (v) => v.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660).replace(/\D/g, '');
/** What the item is and who wears it: [value, Arabic, English]. */
const KINDS = [['clothes', 'لبس', 'Clothes'], ['shoes', 'جزمة', 'Shoes'], ['bags', 'شنطة', 'Bag'], ['beauty', 'تجميل', 'Beauty'], ['accessories', 'إكسسوار', 'Accessory'], ['other', 'حاجة تانية', 'Other']];
const AUDIENCES = [['women', 'حريمي', 'Women'], ['men', 'رجالي', 'Men'], ['girls', 'بناتي', 'Girls'], ['boys', 'ولادي', 'Boys'], ['baby', 'بيبي', 'Baby']];
const ASK_EN = { photo: 'A clearer photo', link: 'A link, if you saw it online', details: 'More description: material or model', brand: 'The brand', size: 'The size', color: 'The colour', audience: 'Who it is for', qty: 'How many pieces', budget: 'Your budget' };
const useL = () => { const { lang } = useI18n(); return (ar, en) => (lang === 'ar' ? ar : en); };

function Shell({ children, noBack }) {
  const { t } = useI18n();
  return <div className="min-h-dvh bg-canvas"><MarketHeader /><main className="container max-w-xl pb-16 pt-5 sm:pt-10">{!noBack && <Link to="/" className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-elevated px-3.5 py-2 text-sm font-semibold hover:border-fg"><ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />{t('req.backMarket')}</Link>}{children}</main></div>;
}

/** One tap instead of typing. Tapping the chosen one again clears it. */
function Chips({ label, options, value, onChange }) {
  const L = useL();
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className="flex flex-wrap gap-2">{options.map(([v, ar, en]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(value === v ? '' : v)} className={cx('min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors', value === v ? 'border-[#03244D] bg-[#03244D] text-white' : 'border-line-strong bg-elevated hover:border-fg')}>{L(ar, en)}</button>)}</div>
    </div>
  );
}

/** Up to `max` photos: the front, the label, the sole… the more he shows, the surer we are it is the same item. */
function Photos({ files, onChange, max = 4, required }) {
  const L = useL(); const { t } = useI18n(); const [urls, setUrls] = useState([]);
  useEffect(() => { const u = files.map((f) => URL.createObjectURL(f)); setUrls(u); return () => u.forEach((x) => URL.revokeObjectURL(x)); }, [files]);
  const add = async (e) => { const picked = [...(e.target.files || [])].slice(0, max - files.length); e.target.value = ''; const ready = await Promise.all(picked.map((f) => shrinkPhoto(f))); if (ready.length) onChange([...files, ...ready].slice(0, max)); };
  return (
    <div>
      <p className="text-sm font-medium">{L('صور المنتج', 'Photos of the item')} {!required && <span className="font-normal text-muted">({t('req.optional')})</span>}</p>
      <p className="mb-2 mt-0.5 text-[13px] text-muted">{L('سكرين شوت من النت ينفع. وصورة الماركة أو التيكت بتفرق.', 'A screenshot works. A photo of the label helps a lot.')}</p>
      <div className="grid grid-cols-4 gap-2">
        {urls.map((u, i) => <span key={u} className="relative aspect-square overflow-hidden rounded-xl bg-surface"><img src={u} alt="" className="h-full w-full object-cover" /><button type="button" aria-label={L('شيل الصورة', 'Remove photo')} onClick={() => onChange(files.filter((_, n) => n !== i))} className="absolute end-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white"><X className="h-4 w-4" /></button></span>)}
        {files.length < max && <label className={cx('flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong text-center text-sm font-semibold focus-within:shadow-ring hover:bg-fg/[0.04]', files.length ? 'aspect-square' : 'col-span-4 min-h-24')}><ImagePlus className="h-6 w-6 text-[#F8620A]" />{files.length ? L('كمان', 'More') : L('ضيف صور', 'Add photos')}<input type="file" accept="image/*" multiple className="sr-only" onChange={add} /></label>}
      </div>
    </div>
  );
}

const sizeWords = (kind, L) => ({
  shoes: [L('المقاس', 'Size'), '42'], beauty: [L('الحجم', 'Volume'), '50 ml'], bags: [L('الحجم', 'Size'), L('وسط', 'Medium')], accessories: [L('المقاس', 'Size'), ''],
}[kind] || [L('المقاس', 'Size'), 'L']);

/** One box: write it, or add its photo, and a number to answer on. The address is asked for when he accepts the price, not before. */
function RequestForm() {
  const { t } = useI18n(); const L = useL();
  const [sp] = useSearchParams();
  const toast = useToast();
  const saved = useRef(loadContact()).current;
  const [f, setF] = useState({ text: sp.get('title') || '', brand: '', link: '', size: '', color: '', qty: '', budget: '', name: saved.name || '', phone: saved.phone || '' });
  const [photos, setPhotos] = useState(() => {
    // coming from «صوّرها ولاقيها»: reuse the customer's search photo so they don't have to upload it again
    const b = sp.get('from') === 'visual' ? visualHandoff.blob : null; visualHandoff.blob = null;
    return b ? [new File([b], 'item.jpg', { type: 'image/jpeg' })] : [];
  });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(null);
  const [before] = useState(mineList); const [open, setOpen] = useState('');
  const set = (k) => (e) => { if (errors[k]) setErrors({ ...errors, [k]: undefined }); setF({ ...f, [k]: e.target.value }); };

  const submit = async (e) => {
    e.preventDefault();
    const said = f.text.trim(); const miss = {};
    // A name alone («جاكيت») cannot be found by anybody: a photo, a link or a few words have to say which one.
    if (!photos.length && !f.link.trim() && said.length < 8) miss.text = said ? L('اكتب كمان شوية: شكلها أو لونها، أو ضيف صورتها.', 'A little more: how it looks or its colour, or add a photo.') : L('اكتب عاوز إيه أو ضيف صورته.', 'Write what you want or add its photo.');
    if (f.name.trim().length < 2) miss.name = L('اكتب اسمك', 'Your name');
    if (!isEgMobile(f.phone)) miss.phone = L('الرقم ناقص أو مش صحيح', 'Check the number');
    if (Object.keys(miss).length) { setErrors(miss); document.querySelector(miss.text ? '#rq-text' : `main [autocomplete="${miss.name ? 'name' : 'tel'}"]`)?.focus(); return; }
    setErrors({});
    const first = said.split('\n')[0].trim().slice(0, 120);
    const title = first.length >= 3 ? first : photos.length ? L('زي الصورة', 'As in the photo') : L('زي اللينك', 'As in the link');
    setBusy(true);
    const fd = new FormData();
    Object.entries({ title, details: said.length >= 8 ? said : '', brand: f.brand, link: f.link, size: f.size, color: f.color, qty: f.qty, budget: f.budget, name: f.name, phone: f.phone, source: sp.get('from') || '' }).forEach(([k, v]) => { if (String(v).trim()) fd.set(k, String(v).trim()); });
    photos.forEach((p) => fd.append('photos', p));
    try {
      const r = await api('/sourcing', { method: 'POST', body: fd });
      try { localStorage.setItem(CK, JSON.stringify({ ...saved, name: f.name, phone: f.phone })); } catch { /* ignore */ }
      remember({ ...r, title }); setSent(r); window.scrollTo(0, 0);
    } catch (x) { const bad = fieldErrors(t, x); setErrors(bad); if (bad.link) setOpen('link'); toast({ tone: 'error', title: errorMessage(t, x) }); }
    setBusy(false);
  };

  if (sent) {
    const link = `${window.location.origin}/request/${sent.token}`;
    return (
      <Shell>
        <div className="rounded-3xl border border-line bg-elevated p-6 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-7 w-7" /></span>
          <h1 className="mt-4 font-display text-2xl font-bold">{t('req.sentTitle')}</h1>
          <p className="mt-2 text-muted">{t('req.sentBody', { n: sent.number })}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button to={`/request/${sent.token}`}>{t('req.trackLink')}</Button>
            <Button variant="outline" icon={Copy} onClick={() => navigator.clipboard?.writeText(link).then(() => toast({ title: t('common.copied') })).catch(() => {})}>{t('req.copy')}</Button>
          </div>
        </div>
        <div className="mt-4"><OrderPushBanner tokens={[sent.token]} text={L('عاوز يوصلك إشعار أول ما السعر يجهز؟', 'Get a notification when the price is ready?')} /></div>
      </Shell>
    );
  }
  const small = (k, ph, max, extra = {}) => <Input key={k} aria-label={extra.label || k} value={f[k]} onChange={set(k)} placeholder={ph} maxLength={max} {...extra} />;
  const count = (k, max) => (e) => setF({ ...f, [k]: digits(e.target.value).slice(0, max).replace(/^0+/, '') });
  const extras = [
    ['size', L('المقاس', 'Size'), f.size, small('size', L('مثلاً: L أو 42', 'e.g. L or 42'), 30)],
    ['color', L('اللون', 'Colour'), f.color, small('color', L('مثلاً: أسود', 'e.g. black'), 40)],
    ['qty', L('الكمية', 'Quantity'), f.qty, <Input key="qty" inputMode="numeric" aria-label={L('الكمية', 'Quantity')} value={f.qty} onChange={count('qty', 3)} placeholder="1" />],
    ['brand', L('الماركة', 'Brand'), f.brand, small('brand', L('مثلاً: زارا', 'e.g. Zara'), 60)],
    ['budget', L('الميزانية', 'Budget'), f.budget && L(`${f.budget} ج.م`, `EGP ${f.budget}`), <Input key="budget" inputMode="numeric" aria-label={L('الميزانية', 'Budget')} value={f.budget} onChange={count('budget', 6)} placeholder={L('مثلاً: 500 ج.م', 'e.g. 500')} />],
    ['link', L('لينك', 'Link'), f.link && L('اتضاف', 'added'), <Field key="link" error={errors.link}><Input dir="ltr" inputMode="url" aria-label={L('لينك المنتج', 'Link of the item')} value={f.link} onChange={set('link')} placeholder="https://" className="text-start" /></Field>],
  ];
  return (
    <Shell noBack>
      <PageHero className="mb-4" tone="navy" art="request" title={t('req.title')} sub={t('req.sub')} />
      <form onSubmit={submit} noValidate className="rounded-3xl border border-line bg-elevated p-4 sm:p-6">
        <Field error={errors.text} id="rq-text"><Textarea rows={3} aria-label={t('req.what')} value={f.text} onChange={set('text')} placeholder={L('مثلاً: جاكيت جلد أسود حريمي قصير، زي اللي في الصورة', 'e.g. a short black leather jacket for women')} maxLength={800} /></Field>
        <div className="mt-2.5"><PhotosField big={L('ضيف صورة أو سكرين شوت', 'Add a photo or screenshot')} max={4} files={photos} setFiles={(x) => { setErrors({ ...errors, text: undefined }); setPhotos(x); }} /></div>
        <Extras title={L('عاوز تزوّد حاجة؟ (اختياري)', 'Anything to add? (optional)')} items={extras} open={open} onOpen={setOpen} />
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Field label={t('req.name')} error={errors.name}><Input value={f.name} onChange={set('name')} autoComplete="name" /></Field>
          <Field label={L('رقم الواتساب', 'WhatsApp number')} error={errors.phone}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => { setErrors({ ...errors, phone: undefined }); setF({ ...f, phone: typePhone(e.target.value) }); }} placeholder="01XXXXXXXXX" className="!px-3 text-start" autoComplete="tel" /></Field>
        </div>
        <Button type="submit" size="lg" full loading={busy} icon={Send} className="mt-4">{L('ابعت واعرف السعر', 'Send and get the price')}</Button>
        <p className="mt-2 text-center text-[13px] text-muted">{L('مفيش دفع دلوقتي. بتوافق على السعر الأول.', 'Nothing to pay now. You accept the price first.')}</p>
      </form>
      {before.length > 0 && <Card title={L('طلباتك', 'Your requests')} icon={PackagePlus} className="mt-5"><ul className="divide-y divide-line">{before.slice(0, 5).map((x) => <li key={x.token}><Link to={`/request/${x.token}`} className="flex min-h-12 items-center justify-between gap-3 font-semibold hover:text-[#B03A00]"><span className="truncate">{x.title}</span><span className="shrink-0 text-sm text-muted">{L('تابعه', 'Track')}</span></Link></li>)}</ul></Card>}
      <ContactBubbles hello={L('أهلاً Twist', 'Hi Twist')} intro={L('بدوّر على حاجة ومش لاقيها', 'I am looking for something I cannot find')} said={f.text} answers={extras.map(([k, name, v]) => [name, k === 'link' ? f.link : v])} ask={L('ممكن توفّروهالي وبكام؟', 'Can you get it for me, and for how much?')} />
      <ArGuide />
    </Shell>
  );
}

/** The team asked for something (or he wants to add): the answers go straight into the product's own details. */
function Complete({ x, act }) {
  const { t } = useI18n(); const L = useL(); const asked = x.asks.map((a) => a.key); const wants = (k) => asked.includes(k);
  const start = () => ({ kind: x.kind || '', audience: x.audience || '', brand: x.brand || '', details: x.details || '', link: x.link || '', size: x.size || '', color: x.color || '', qty: x.qty ?? '', budget: x.budget ?? '' });
  const [f, setF] = useState(start); const [photos, setPhotos] = useState([]); const [busy, setBusy] = useState(false); const [open, setOpen] = useState(asked.length > 0);
  useEffect(() => { if (asked.length) setOpen(true); }, [asked.length]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    const before = start(); const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => { if (String(v).trim() && String(v) !== String(before[k])) fd.set(k, String(v).trim()); });
    photos.forEach((p) => fd.append('photos', p));
    const ok = await act('/details', fd, L('وصلنا، شكراً', 'Got it, thanks'));
    setBusy(false); if (ok) { setPhotos([]); setOpen(false); }
  };
  const dirty = photos.length > 0 || Object.entries(start()).some(([k, v]) => String(v) !== String(f[k]) && String(f[k]).trim());
  const show = (k) => !asked.length || wants(k); // when we asked for three things, show three boxes, not nine
  if (!open) return <Button variant="outline" full icon={PencilLine} onClick={() => { setF(start()); setOpen(true); }}>{L('ضيف صورة أو تفاصيل', 'Add a photo or details')}</Button>;
  const room = Math.max(0, 6 - x.photos.length);
  return (
    <Card title={asked.length ? L('محتاجين منك', 'We need from you') : L('ضيف تفاصيل', 'Add details')} icon={PencilLine} className={asked.length ? '!border-[#F8620A]' : ''}>
      {asked.length > 0 && <ul className="mb-4 space-y-1.5 text-[15px]">{x.asks.map((a) => <li key={a.key} className="flex items-start gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F8620A]" />{L(a.label, ASK_EN[a.key])}</li>)}</ul>}
      <form onSubmit={submit} className="space-y-4">
        {show('photo') && room > 0 && <Photos files={photos} onChange={setPhotos} max={Math.min(4, room)} required={wants('photo')} />}
        {show('audience') && <Chips label={L('لمين؟', 'Who is it for?')} options={AUDIENCES} value={f.audience} onChange={(audience) => setF({ ...f, audience })} />}
        <div className="grid grid-cols-2 gap-3">
          {show('size') && <Field label={sizeWords(x.kind, L)[0]}><Input value={f.size} onChange={set('size')} maxLength={30} /></Field>}
          {show('color') && <Field label={t('req.color')}><Input value={f.color} onChange={set('color')} maxLength={40} /></Field>}
          {show('brand') && <Field label={L('الماركة', 'Brand')}><Input value={f.brand} onChange={set('brand')} maxLength={60} /></Field>}
          {show('qty') && <Field label={L('كام قطعة', 'Quantity')}><Input dir="ltr" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: digits(e.target.value).slice(0, 3).replace(/^0+/, '') })} className="text-start" /></Field>}
          {show('budget') && <Field label={t('req.budget')}><Input dir="ltr" inputMode="numeric" value={f.budget} onChange={(e) => setF({ ...f, budget: digits(e.target.value).slice(0, 6) })} className="text-start" /></Field>}
        </div>
        {show('link') && <Field label={t('req.link')}><Input dir="ltr" type="url" value={f.link} onChange={set('link')} placeholder="https://" className="text-start" /></Field>}
        {show('details') && <Field label={t('req.details')}><Textarea rows={3} value={f.details} onChange={set('details')} maxLength={800} /></Field>}
        <div className="flex gap-2"><Button type="submit" full loading={busy} disabled={!dirty}>{L('ابعت التفاصيل', 'Send details')}</Button>{!asked.length && <Button variant="ghost" onClick={() => setOpen(false)}>{L('إلغاء', 'Cancel')}</Button>}</div>
      </form>
    </Card>
  );
}

/** The price: yes, no, or «not quite» with a word on what to change, so a high price is not the end of the request. */
function Quote({ x, act }) {
  const { t, lang } = useI18n(); const L = useL(); const [busy, setBusy] = useState(''); const [changing, setChanging] = useState(false); const [note, setNote] = useState('');
  const old = useRef(loadContact()).current; const [where, setWhere] = useState(false); const [gov, setGov] = useState(old.governorate || ''); const [address, setAddress] = useState([old.city, old.address].filter(Boolean).join('، '));
  const answer = async (a) => { setBusy(a); await act('/respond', { answer: a, ...(a === 'accept' && x.needsAddress ? { address: address.trim(), governorate: gov } : {}), note: a === 'changes' ? note.trim() || undefined : undefined }, t('req.answered')); setBusy(''); };
  return (
    <Card className="!border-[#F8620A]">
      <p className="text-sm text-muted">{L('السعر', 'Price')}</p>
      <p className="font-display text-3xl font-bold tabular">{formatMoney(x.quotePrice, lang)}</p>
      {x.quoteDays > 0 && <p className="mt-1 text-[15px]">{L(`يوصلك خلال ${x.quoteDays} ${x.quoteDays > 2 && x.quoteDays < 11 ? 'أيام' : 'يوم'} من موافقتك`, `Arrives within ${x.quoteDays} days of your approval`)}</p>}
      {x.note && <p className="mt-2 whitespace-pre-line text-[15px] text-muted">{x.note}</p>}
      {where ? (
        <div className="mt-4 space-y-3">
          <p className="font-semibold">{L('نوصّلهولك فين؟', 'Where do we deliver it?')}</p>
          <Select aria-label={t('req.gov')} value={gov} onChange={(e) => setGov(e.target.value)}><option value="">{L('اختار المحافظة', 'Choose the governorate')}</option>{GOVERNORATES.map((g) => <option key={g} value={g}>{t(`gov.${g}`)}</option>)}</Select>
          <Textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={L('المدينة والشارع وأي علامة مميزة', 'City, street and a landmark')} aria-label={t('req.address')} maxLength={200} autoComplete="street-address" />
          <div className="flex gap-2"><Button full loading={busy === 'accept'} disabled={!gov || address.trim().length < 6} onClick={() => answer('accept')}>{L('أكّد الطلب', 'Confirm')}</Button><Button variant="ghost" onClick={() => setWhere(false)}>{L('رجوع', 'Back')}</Button></div>
        </div>
      ) : changing ? (
        <div className="mt-4 space-y-2">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('مثال: السعر غالي، أقصى حاجة 700. أو: عاوزها أسود.', 'e.g. too expensive, 700 at most. Or: in black.')} aria-label={L('عاوز تغيّر إيه؟', 'What should change?')} maxLength={600} />
          <div className="flex gap-2"><Button full loading={busy === 'changes'} disabled={!note.trim()} onClick={() => answer('changes')}>{L('ابعت', 'Send')}</Button><Button variant="ghost" onClick={() => setChanging(false)}>{L('رجوع', 'Back')}</Button></div>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          <Button size="lg" full loading={busy === 'accept'} disabled={!!busy} onClick={() => (x.needsAddress ? setWhere(true) : answer('accept'))}>{L('موافق، هاتوه', 'Accept, get it for me')}</Button>
          <div className="grid grid-cols-2 gap-2"><Button variant="outline" disabled={!!busy} onClick={() => setChanging(true)}>{L('اطلب تعديل', 'Ask for a change')}</Button><Button variant="ghost" loading={busy === 'decline'} disabled={!!busy} onClick={() => answer('decline')}>{L('مش محتاجه', 'No thanks')}</Button></div>
        </div>
      )}
      <p className="mt-4 flex items-start gap-2 text-sm text-muted"><Eye className="mt-0.5 h-4 w-4 shrink-0" />{t('req.inspect')}</p>
    </Card>
  );
}

const STEPS = ['new', 'quoted', 'approved', 'ordered', 'arrived', 'delivered'];

function RequestTrack({ token }) {
  const { t, lang } = useI18n(); const L = useL();
  const toast = useToast(); const path = `/sourcing/${token}`;
  const { data, error, reload, mutate } = useApi(path); const [zoom, setZoom] = useState('');
  // the price or a question can arrive while the page is open
  useEffect(() => { const id = setInterval(() => { if (document.visibilityState === 'visible') api(path).then(mutate).catch(() => {}); }, 30000); return () => clearInterval(id); }, [path, mutate]);
  const known = data?.request?.token;
  useEffect(() => { if (known) remember(data.request); }, [known]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (error?.status === 404) saveMine(mineList().filter((y) => y.token !== token)); }, [error, token]);
  const act = async (sub, body, done) => { try { mutate(await api(`${path}${sub}`, { method: 'POST', body })); if (done) toast({ title: done }); return true; } catch (x) { toast({ tone: 'error', title: errorMessage(t, x) }); if (x.status === 409) reload(); return false; } };
  if (error && !data) return <Shell>{error.status === 404 ? <EmptyState title={t('track.notFound')} action={<Button to="/request">{t('req.title')}</Button>} /> : <ErrorState error={error} onRetry={reload} compact />}</Shell>;
  if (!data) return <Shell><Skeleton className="h-72 w-full rounded-3xl" /></Shell>;
  const x = data.request; const cancelled = x.status === 'cancelled';
  const word = (list, v) => { const o = list.find(([k]) => k === v); return o && L(o[1], o[2]); };
  const facts = [[L('النوع', 'Type'), word(KINDS, x.kind)], [L('لمين', 'For'), word(AUDIENCES, x.audience)], [L('الماركة', 'Brand'), x.brand], [sizeWords(x.kind, L)[0], x.size], [t('req.color'), x.color], [L('الكمية', 'Quantity'), x.qty], [L('الميزانية', 'Budget'), x.budget != null && formatMoney(x.budget, lang)]].filter(([, v]) => v);
  const quoted = x.status === 'quoted' && x.quotePrice != null;
  return (
    <Shell>
      <div className="space-y-4">
        <Card>
          <div className="flex items-start gap-4">
            {x.photo && <button type="button" onClick={() => setZoom(x.photo)} className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-surface"><img src={x.photo} alt={x.title} className="h-full w-full object-cover" /></button>}
            <div className="min-w-0 flex-1"><p className="text-sm text-muted" dir="ltr">{x.number}</p><h1 className="mt-0.5 break-words font-display text-xl font-bold">{x.title}</h1>
              <p className={cx('mt-2 inline-flex rounded-full px-3 py-1 text-sm font-semibold', cancelled ? 'bg-red-100 text-red-700' : x.status === 'delivered' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900')}>{t(`req.s.${x.status}`)}</p></div>
          </div>
          {!cancelled && <StepLine steps={[L('مراجعة', 'Review'), L('السعر', 'Price'), L('وافقت', 'Approved'), L('اتطلب', 'Ordered'), L('وصل', 'Arrived'), L('اتسلّم', 'Delivered')]} at={Math.max(0, STEPS.indexOf(x.status))} done={x.status === 'delivered'} />}
        </Card>
        {!cancelled && x.status !== 'delivered' && <OrderPushBanner tokens={[x.token]} text={L('عاوز يوصلك إشعار أول ما السعر أو الرد ييجي؟', 'Get a notification when the price or a reply arrives?')} />}
        {quoted && <Quote x={x} act={act} />}
        {x.canComplete && x.asks.length > 0 && <Complete x={x} act={act} />}
        {!quoted && x.quotePrice != null && !cancelled && x.status !== 'new' && x.status !== 'info' && <Card title={L('السعر المتفق عليه', 'Agreed price')} icon={Tag}><p className="text-2xl font-bold tabular">{formatMoney(x.quotePrice, lang)}</p><p className="mt-2 text-sm text-muted">{t('req.inspect')}</p></Card>}
        {!quoted && x.note && <Card title={t('req.noteFrom')} icon={MessageCircle}><p className="whitespace-pre-line text-[15px]">{x.note}</p></Card>}
        <Messages x={x} act={act} onZoom={setZoom} title={L('كلّمنا على الطلب', 'Message us')} />
        <Card title={L('طلبك', 'Your request')} icon={PackagePlus}>
          {x.photos.length > 0 && <div className="mb-4 grid grid-cols-4 gap-2">{x.photos.map((u) => <button key={u} type="button" onClick={() => setZoom(u)} className="aspect-square overflow-hidden rounded-xl bg-surface"><img src={u} alt={L('صورة المنتج', 'Item photo')} loading="lazy" className="h-full w-full object-cover" /></button>)}</div>}
          {facts.length > 0 && <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[15px]">{facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[13px] text-muted">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}</dl>}
          {x.details && <p className="mt-3 whitespace-pre-line break-words text-[15px]">{x.details}</p>}
          {x.link && <a href={x.link} target="_blank" rel="noreferrer nofollow" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#B03A00]"><ExternalLink className="h-4 w-4" />{t('req.link')}</a>}
          {x.canComplete && !x.asks.length && <div className="mt-4"><Complete x={x} act={act} /></div>}
        </Card>
        <Button variant="ghost" icon={MessageCircle} href={`https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(`${x.number}`)}`} target="_blank" rel="noreferrer">{t('track.waUs')}</Button>
      </div>
      <Sheet open={!!zoom} onClose={() => setZoom('')} title={x.title} size="lg" side="auto" desktop="center">{zoom && <img src={zoom} alt={x.title} className="mx-auto max-h-[75dvh] rounded-2xl object-contain" />}</Sheet>
    </Shell>
  );
}

const ArGuide = () => (useI18n().lang === 'ar' ? <ServiceGuide path="/request" /> : null);

export default function Request() {
  const { lang } = useI18n();
  const { token } = useParams();
  useTitle(lang === 'ar' ? 'نوفرهالك' : 'Find it for me');
  useServiceTitle('/request', !token && lang === 'ar'); // the form is found from search engines; one shopper's own request is not
  return token ? <RequestTrack key={token} token={token} /> : <RequestForm />;
}
