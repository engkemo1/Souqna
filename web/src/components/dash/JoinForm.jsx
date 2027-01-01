import { useEffect, useRef, useState } from 'react';
import { Check, Globe, House, ImagePlus, LocateFixed, Send, Store } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { shrinkPhoto } from '../../lib/shrinkPhoto.js';
import { typePhone } from '../../lib/phone.js';
import { CITIES, DAYS, KINDS, PIECES, SELLS_FROM, splitKinds, timeName, toggleKind } from '../../lib/storeJoin.js';
import Button from '../ui/Button.jsx';
import SmartImage from '../ui/SmartImage.jsx';
import { Field, Input, Select, Textarea } from '../ui/Field.jsx';
import { errorMessage, fieldErrors } from '../ui/States.jsx';
import { cx } from '../ui/cx.js';

/*
 * The details of a shop's join request. `steps`: two small screens, mostly taps, each saved by itself and each can be left for later. They ask only what we need to answer.
 * Without it: everything on one page (to fix a request, or to send it again), with the extras: map link, hours, page, logo, second number.
 */

const ICON = { street: Store, home: House, online: Globe };
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const STEPS = [['بتبيع إيه؟', ['kind', 'pieces']], ['بتبيع منين؟', ['where', 'address', 'page']]];
const ERR = { map_url_invalid: 'انسخ اللينك من خرائط جوجل: «مشاركة» وبعدها «نسخ الرابط».', phone_invalid: 'الرقم ناقص. راجعه.', name_taken: 'فيه محل بنفس الاسم ده. غيّر الاسم شوية.' };

function Chip({ on, onClick, children }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={cx('inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] font-medium transition', on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-elevated text-fg hover:bg-secondary')}>{on && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}{children}</button>;
}
const Title = ({ children, hint }) => <p className="mb-2 text-sm font-medium">{children}{hint && <span className="ms-1 font-normal text-muted">{hint}</span>}</p>;

export default function JoinForm({ d, steps = false, rejected = false, onSaved, onCancel }) {
  const { t } = useI18n();
  const [f, setF] = useState({ store_name: d.storeName, kind: d.kind, pieces: d.pieces, sells_from: d.sellsFrom, city: d.city, address: d.address, map_url: d.mapUrl, hours: d.hours, instagram: d.instagram, phone2: d.phone2, note: d.note });
  const [at, setAt] = useState(() => { const keys = d.missing.map((m) => m.key); const i = STEPS.findIndex(([, need]) => need.some((k) => keys.includes(k))); return Math.max(0, i); });
  const [logo, setLogo] = useState(d.logo);
  const [busy, setBusy] = useState(''); // '' | save | logo | place
  const [error, setError] = useState(null);
  const [say, setSay] = useState('');
  const [more, setMore] = useState(false); // the extras, on the one-page form
  const file = useRef(null);
  const top = useRef(null); const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [at]); // the next step starts at its title, not where the button was
  const put = (patch) => setF((v) => ({ ...v, ...patch }));
  const raw = error?.fields || {};
  const fe = { ...fieldErrors(t, error), ...Object.fromEntries(Object.entries(raw).filter(([, v]) => ERR[v]).map(([k, v]) => [k, ERR[v]])) };
  const street = f.sells_from === 'street';
  const cities = !f.city || CITIES.some(([v]) => v === f.city) ? CITIES : [[f.city, f.city], ...CITIES];

  const bodyOf = (step) => {
    const { store_name, kind, pieces, sells_from, city, address, map_url, hours, instagram, phone2, note } = f;
    const place = { sells_from, city, address, ...(street ? { map_url, hours: hours?.open && hours?.close ? hours : null } : {}) };
    return step === 0 ? { kind, pieces } : step === 1 ? { ...place, ...(sells_from === 'online' ? { instagram } : {}) } : { store_name, kind, pieces, ...place, instagram, phone2, note };
  };
  const save = async (e) => {
    e.preventDefault();
    if (!steps && f.store_name.trim().length < 2) { setError({ fields: { store_name: 'required' } }); return; }
    setBusy('save'); setError(null);
    try {
      const r = await api('/owner/application', { method: 'PUT', body: bodyOf(steps ? at : null) });
      const last = !steps || at === STEPS.length - 1;
      if (last) { onSaved(r); return; }
      setAt(at + 1); setBusy('');
    } catch (x) { setError(x); setBusy(''); if (x.fields?.map_url || x.fields?.phone2) setMore(true); }
  };
  const skip = () => { setError(null); if (at < STEPS.length - 1) setAt(at + 1); else onCancel?.(); };
  const pickLogo = async (e) => {
    const chosen = e.target.files?.[0]; e.target.value = ''; if (!chosen) return;
    setBusy('logo'); setSay('');
    try { const form = new FormData(); form.append('file', await shrinkPhoto(chosen, 1200)); setLogo((await api('/owner/application/logo', { method: 'POST', body: form })).logo); } catch { setSay('الصورة مترفعتش. جرّب صورة تانية.'); }
    setBusy('');
  };
  const here = () => {
    if (!navigator.geolocation) { setSay('المتصفح ده مش بيحدد المكان. الصق لينك الخريطة.'); return; }
    setBusy('place'); setSay('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { put({ map_url: `https://www.google.com/maps?q=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}` }); setBusy(''); },
      () => { setSay(steps ? 'مقدرناش نحدد مكانك. مش مشكلة، كمّل والعنوان كفاية.' : 'مقدرناش نحدد مكانك. افتح إذن الموقع، أو الصق لينك الخريطة.'); setBusy(''); }, { enableHighAccuracy: true, timeout: 12000 });
  };

  const sell = (
    <div className="space-y-5">
      <div><Title hint="(اختار كل اللي ينطبق)">{steps ? 'نوع البضاعة' : 'بتبيع إيه؟'}</Title><div className="flex flex-wrap gap-2">{KINDS.map((k) => <Chip key={k} on={splitKinds(f.kind).includes(k)} onClick={() => put({ kind: toggleKind(f.kind, k) })}>{k}</Chip>)}</div></div>
      <div><Title>عندك كام قطعة تقريبًا؟</Title><div className="flex flex-wrap gap-2">{PIECES.map(([k, l]) => <Chip key={k} on={f.pieces === k} onClick={() => put({ pieces: k })}>{l}</Chip>)}</div></div>
    </div>
  );
  const place = (
    <div className="space-y-5">
      {!steps && <Title>بتبيع منين؟</Title>}
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="بتبيع منين؟">
        {SELLS_FROM.map(([k, l, sub]) => { const I = ICON[k]; const on = f.sells_from === k; return (
          <button key={k} type="button" aria-pressed={on} onClick={() => put({ sells_from: k })} className={cx('flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1.5 py-3 text-center transition', on ? 'border-brand bg-brand/[0.06]' : 'border-line bg-elevated hover:border-line-strong')}>
            <I className={cx('h-6 w-6', on ? 'text-brand' : 'text-muted')} aria-hidden="true" /><span className="text-sm font-bold leading-tight">{l}</span><span className="text-xs leading-tight text-muted">{sub}</span>
          </button>); })}
      </div>
      {f.sells_from && <>
        <Field label="المدينة"><Select value={f.city} onChange={(e) => put({ city: e.target.value })}>{cities.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        {f.sells_from !== 'online' && <Field label={street ? 'عنوان المحل' : 'المنطقة'} error={fe.address} hint={street ? 'الشارع وأقرب علامة' : 'المنطقة بس، من غير رقم البيت. العنوان بيظهر في صفحة محلك.'}><Input value={f.address} maxLength={200} onChange={(e) => put({ address: e.target.value })} placeholder={street ? 'شارع المحطة، جنب البنك الأهلي' : 'الفلل'} /></Field>}
        {(steps || !more) && f.sells_from === 'online' && <Field label="اسم صفحتك" hint="زي ما هو مكتوب على فيسبوك أو انستجرام"><Input value={f.instagram} maxLength={400} onChange={(e) => put({ instagram: e.target.value })} autoCapitalize="none" autoCorrect="off" spellCheck={false} /></Field>}
        {street && steps && <Button type="button" variant="outline" full icon={f.map_url ? Check : LocateFixed} loading={busy === 'place'} onClick={here}>{f.map_url ? 'المكان اتحدد' : 'أنا في المحل، حدد مكاني'}</Button>}
        {street && !steps && more && <>
          <div>
            <Title hint="(اختياري)">المكان على الخريطة</Title>
            <Button type="button" variant="outline" full icon={f.map_url ? Check : LocateFixed} loading={busy === 'place'} onClick={here}>{f.map_url ? 'المكان اتحدد. حدده تاني' : 'أنا في المحل دلوقتي، حدد مكاني'}</Button>
            <Field className="mt-2" error={fe.map_url} hint="أو الصق لينك المحل من خرائط جوجل"><Input dir="ltr" type="url" inputMode="url" aria-label="لينك الخريطة" value={f.map_url} onChange={(e) => put({ map_url: e.target.value.trim() })} placeholder="https://maps.app.goo.gl/..." className="text-start" /></Field>
          </div>
          <div>
            <Title hint="(اختياري)">المواعيد</Title>
            <div className="grid grid-cols-3 gap-2">
              {[['open', 'بيفتح'], ['close', 'بيقفل']].map(([k, l]) => <Select key={k} aria-label={l} value={f.hours?.[k] || ''} onChange={(e) => put({ hours: { off: null, ...(k === 'open' ? { close: '22:00' } : { open: '10:00' }), ...(f.hours || {}), [k]: e.target.value } })}><option value="">{l}</option>{TIMES.map((x) => <option key={x} value={x}>{timeName(x)}</option>)}</Select>)}
              <Select aria-label="يوم الإجازة" disabled={!f.hours?.open} value={f.hours?.off ?? ''} onChange={(e) => put({ hours: { ...f.hours, off: e.target.value === '' ? null : Number(e.target.value) } })}><option value="">الإجازة</option>{[6, 0, 1, 2, 3, 4, 5].map((i) => <option key={i} value={i}>{DAYS[i]}</option>)}</Select>
            </div>
          </div>
        </>}
      </>}
    </div>
  );
  const show = (
    <div className="space-y-5">
      <Field label="صفحة المحل" optional="اختياري" hint="الاسم أو اللينك"><Input value={f.instagram} maxLength={400} onChange={(e) => put({ instagram: e.target.value })} autoCapitalize="none" autoCorrect="off" spellCheck={false} /></Field>
      <div className="flex items-center gap-4">
        {logo ? <SmartImage media={logo} alt="" ratio="1 / 1" sizes="72px" className="h-[72px] w-[72px] shrink-0 rounded-2xl border border-line" /> : <span className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-2xl border-2 border-dashed border-line-strong text-muted"><ImagePlus className="h-6 w-6" aria-hidden="true" /></span>}
        <div className="min-w-0"><Title hint="(اختياري)">اللوجو أو صورة المحل</Title><Button type="button" size="sm" variant="outline" loading={busy === 'logo'} onClick={() => file.current?.click()}>{logo ? 'غيّر الصورة' : 'اختار صورة'}</Button><input ref={file} type="file" accept="image/*" className="hidden" onChange={pickLogo} /></div>
      </div>
      <Field label="رقم تاني نكلمك عليه" optional="اختياري" error={fe.phone2} hint="لفريق تويست بس، مش بيظهر للزباين"><Input type="tel" inputMode="tel" dir="ltr" value={f.phone2} onChange={(e) => put({ phone2: typePhone(e.target.value) })} placeholder="01xxxxxxxxx" className="text-start" /></Field>
      <Field label="حاجة تحب نعرفها؟" optional="اختياري"><Textarea rows={2} value={f.note} maxLength={400} onChange={(e) => put({ note: e.target.value })} /></Field>
    </div>
  );
  const blocks = [sell, place];
  const problem = say || (error && !Object.keys(fe).length ? errorMessage(t, error) : '');

  return (
    <form ref={top} onSubmit={save} noValidate className="scroll-mt-6">
      {steps ? (
        <>
          <div className="mb-1 flex items-center justify-between text-[13px] text-muted"><span>خطوة {at + 1} من {STEPS.length}</span>{at > 0 && <button type="button" onClick={() => { setError(null); setAt(at - 1); }} className="min-h-10 px-2 font-semibold text-brand">رجوع</button>}</div>
          <div className="mb-5 grid grid-cols-2 gap-1.5" aria-hidden="true">{STEPS.map((s, i) => <span key={s[0]} className={cx('h-1.5 rounded-full', i <= at ? 'bg-[#F8620A]' : 'bg-fg/10')} />)}</div>
          <h2 className="mb-4 text-xl font-bold">{STEPS[at][0]}</h2>
          {blocks[at]}
        </>
      ) : (
        <div className="space-y-7">
          <Field label="اسم المحل" error={raw.store_name === 'required' ? 'اكتب اسم المحل' : fe.store_name}><Input value={f.store_name} maxLength={60} onChange={(e) => put({ store_name: e.target.value })} /></Field>
          <div>{sell}</div><div>{place}</div>
          {!steps && <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="min-h-11 text-sm font-semibold text-brand hover:underline">{more ? 'اخفي الإضافات' : street ? 'ضيف الخريطة والمواعيد واللوجو (اختياري)' : 'ضيف الصفحة واللوجو (اختياري)'}</button>}
          {more && show}
        </div>
      )}
      {problem && <p role="alert" className="mt-4 rounded-xl bg-sale/10 px-4 py-3 text-sm font-medium text-sale">{problem}</p>}
      <div className="mt-6 flex gap-2">
        <Button type="submit" size="lg" className="flex-1" loading={busy === 'save'} disabled={busy === 'logo'} icon={rejected ? Send : undefined}>{rejected ? 'ابعت الطلب تاني' : !steps ? 'احفظ البيانات' : at === STEPS.length - 1 ? 'خلصت' : 'التالي'}</Button>
        {steps ? <Button type="button" size="lg" variant="ghost" onClick={skip}>بعدين</Button> : onCancel && <Button type="button" size="lg" variant="outline" onClick={onCancel}>إلغاء</Button>}
      </div>
    </form>
  );
}
