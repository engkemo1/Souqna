import { useEffect, useState } from 'react';
import { Phone, MessageCircle, Shirt, ListChecks, Trash2, Send, ImagePlus, X, Users, Copy, Download, Tag, ExternalLink } from 'lucide-react';
import { PageHeader, FilterTabs } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Input, Textarea, Select } from '../../components/ui/Field.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import DeleteButton from './DeleteButton.jsx';
import { usePicker, PickAll, PickBar, PickBox } from '../../components/dash/Picker.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { cx } from '../../components/ui/cx.js';
import { shrinkPhoto } from '../../lib/imageTools.js';
import { GARMENTS, SIDE_AR, fabricName } from '../../lib/garments.js';
import { adminApi, useAdminApi, fmtNum, fmtDateTime, waLink } from './adminApi.js';

export const CUSTOM_STATUS_AR = { new: 'جديد', contacted: 'اتكلمنا معاه', quoted: 'اتبعت السعر', agreed: 'اتفقنا', in_progress: 'بيتنفّذ', done: 'اتسلّم', cancelled: 'ملغي' };
const KIND_AR = { graduation: 'دفعة تخرّج', company: 'شركة', restaurant: 'مطعم / كافيه', team: 'فريق / نادي / مدرسة', baby: 'طقم سبوع', dress: 'فستان خاص', suit: 'بدلة', event: 'مناسبة', other: 'أخرى' };
const TONE = { new: 'warning', contacted: 'info', quoted: 'info', agreed: 'success', in_progress: 'violet', done: 'success', cancelled: 'danger' };

const OFFER_AR = { sent: ['مستني رد العميل', 'info'], accepted: ['العميل وافق', 'success'], changes: ['العميل طلب تعديل', 'warning'], replaced: ['اتبدل بعرض أحدث', 'neutral'] };
export const digits = (v) => v.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660).replace(/\D/g, '');
const trackUrl = (r) => `${window.location.origin}/custom/${r.track_token}`;

export function PhotoPick({ file, onFile, label = 'صورة' }) {
  const [url, setUrl] = useState('');
  useEffect(() => { if (!file) { setUrl(''); return undefined; } const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  if (url) return <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg"><img src={url} alt="" className="h-full w-full object-cover" /><button type="button" aria-label="شيل الصورة" onClick={() => onFile(null)} className="absolute inset-0 grid place-items-center bg-black/45 text-white"><X className="h-4 w-4" /></button></span>;
  return <label title={label} className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line-strong px-3 text-[13px] font-semibold focus-within:shadow-ring hover:bg-surface"><ImagePlus className="h-4 w-4" />{label}<input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(await shrinkPhoto(f)); }} /></label>;
}

/** Everything the customer sent: his design, the clean logo files for the print shop, and his photos. */
function Pictures({ r, onZoom }) {
  const shots = [['front', r.previews.front], ['back', r.previews.back]].filter(([, u]) => u); const logos = [['front', r.logos.front], ['back', r.logos.back]].filter(([, u]) => u);
  if (!shots.length && !r.photos.length) return null;
  const words = ['front', 'back'].map((s) => r.design?.[s]?.text?.value && `${SIDE_AR[s]}: «${r.design[s].text.value}»`).filter(Boolean);
  return (
    <div className="mt-3">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {shots.map(([s, u]) => <button key={s} type="button" onClick={() => onZoom(u)} className="shrink-0 overflow-hidden rounded-xl border border-line"><img src={u} alt={`التصميم ${SIDE_AR[s]}`} loading="lazy" className="h-36 w-[131px] object-cover" /></button>)}
        {r.photos.map((u, i) => <button key={u} type="button" onClick={() => onZoom(u)} className="shrink-0"><img src={u} alt={`صورة ${i + 1}`} loading="lazy" className="h-36 w-28 rounded-xl border border-line object-cover" /></button>)}
      </div>
      {r.design && <p className="mt-1.5 text-sm"><b>{GARMENTS[r.design.garment]?.label} {fabricName(r.design.color)}</b>{words.length ? ` · ${words.join(' · ')}` : ''}</p>}
      {logos.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{logos.map(([s, u]) => <Button key={s} size="xs" variant="secondary" icon={Download} href={u} download={`${r.number}-${s}.webp`}>اللوجو {SIDE_AR[s]}</Button>)}</div>}
    </div>
  );
}

function OfferForm({ r, onChanged }) {
  const toast = useToast(); const last = r.offers[0];
  const [f, setF] = useState({ price: last ? String(last.price) : '', deposit: last?.deposit ? String(last.deposit) : '', days: last?.days ? String(last.days) : '', note: '' }); const [photo, setPhoto] = useState(null); const [busy, setBusy] = useState(false);
  const num = (k) => (e) => setF({ ...f, [k]: digits(e.target.value) });
  const send = async (e) => {
    e.preventDefault(); if (!Number(f.price)) return; setBusy(true);
    const fd = new FormData(); Object.entries(f).forEach(([k, v]) => { if (v.trim()) fd.set(k, v.trim()); }); if (photo) fd.set('photo', photo);
    try { await adminApi(`/custom-requests/${r.id}/offer`, { method: 'POST', body: fd }); toast({ title: 'العرض ظهر للعميل', body: 'ابعتله اللينك على واتساب عشان يشوفه.' }); setPhoto(null); setF({ ...f, note: '' }); onChanged(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  return (
    <form onSubmit={send} className="space-y-2.5">
      {r.offers.map((o) => <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm"><b className="tabular">{fmtNum(o.price)} ج.م</b>{o.deposit ? <span className="text-muted">عربون {fmtNum(o.deposit)}</span> : null}{o.days ? <span className="text-muted">{o.days} يوم</span> : null}<Badge tone={OFFER_AR[o.status]?.[1]} className="ms-auto">{OFFER_AR[o.status]?.[0]}</Badge></div>)}
      <div className="grid grid-cols-3 gap-2">
        <Input dir="ltr" inputMode="numeric" value={f.price} onChange={num('price')} placeholder="السعر كله" aria-label="السعر كله" className="!h-10 text-start" />
        <Input dir="ltr" inputMode="numeric" value={f.deposit} onChange={num('deposit')} placeholder="العربون" aria-label="العربون" className="!h-10 text-start" />
        <Input dir="ltr" inputMode="numeric" value={f.days} onChange={num('days')} placeholder="كام يوم" aria-label="كام يوم" className="!h-10 text-start" />
      </div>
      {r.qty > 1 && Number(f.price) > 0 && <p className="text-[13px] text-muted">القطعة تطلع حوالي {fmtNum(Math.round(Number(f.price) / r.qty))} ج.م</p>}
      <Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="تفاصيل للعميل: الخامة، نوع الطباعة، شامل إيه…" aria-label="تفاصيل العرض" maxLength={1000} />
      <div className="flex gap-2"><PhotoPick file={photo} onFile={setPhoto} label="صورة الشكل" /><Button type="submit" size="sm" icon={Send} loading={busy} disabled={!Number(f.price)}>{r.offers.length ? 'ابعت عرض جديد' : 'ابعت العرض'}</Button></div>
    </form>
  );
}

export function Chat({ r, path, onChanged, onZoom }) {
  const toast = useToast(); const [body, setBody] = useState(''); const [photo, setPhoto] = useState(null); const [busy, setBusy] = useState(false);
  const send = async (e) => { e.preventDefault(); setBusy(true); const fd = new FormData(); if (body.trim()) fd.set('body', body.trim()); if (photo) fd.set('photo', photo); try { await adminApi(`${path}/message`, { method: 'POST', body: fd }); setBody(''); setPhoto(null); onChanged(); } catch (x) { toast({ tone: 'error', title: x.message }); } setBusy(false); };
  return (
    <div>
      {r.messages.length > 0 && <ul className="mb-3 max-h-72 space-y-2 overflow-y-auto">{r.messages.map((m) => <li key={m.id} className={cx('max-w-[90%] rounded-xl px-3 py-2 text-sm', m.who === 'customer' ? 'bg-amber-50 text-amber-950' : 'ms-auto bg-surface')}><b className="text-[13px]">{m.who === 'customer' ? r.name : 'إحنا'}</b> <span className="text-xs text-muted">{fmtDateTime(m.createdAt)}</span>{m.image && <button type="button" onClick={() => onZoom(m.image)} className="mt-1 block"><img src={m.image} alt="صورة مرفقة" loading="lazy" className="max-h-32 rounded-lg" /></button>}{m.body && <p className="whitespace-pre-line break-words">{m.body}</p>}</li>)}</ul>}
      <form onSubmit={send} className="flex items-end gap-2"><PhotoPick file={photo} onFile={setPhoto} /><Textarea rows={1} value={body} onChange={(e) => setBody(e.target.value)} placeholder="رد على العميل، هيشوفه في صفحة طلبه" aria-label="الرد" maxLength={1000} /><Button type="submit" size="sm" loading={busy} disabled={!body.trim() && !photo} icon={Send}>رد</Button></form>
    </div>
  );
}

function SizesBox({ r }) {
  const toast = useToast(); const { people, totals } = r.sizes;
  const text = [`${r.number} · المقاسات (${people.length}${r.qty ? ` من ${r.qty}` : ''})`, totals.map((x) => `${x.size}: ${x.n}`).join(' | '), '', ...people.map((p, i) => `${i + 1}. ${p.name} - ${p.size}${p.note ? ` (${p.note})` : ''}`)].join('\n');
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">{totals.map((x) => <span key={x.size} className="rounded-lg bg-surface px-2.5 py-1 text-sm"><b dir="ltr">{x.size}</b> × {x.n}</span>)}<Button size="xs" variant="secondary" icon={Copy} className="ms-auto" onClick={() => navigator.clipboard?.writeText(text).then(() => toast({ title: 'الكشف اتنسخ، ابعته للورشة' })).catch(() => {})}>نسخ الكشف</Button></div>
      <ul className="mt-2 max-h-56 divide-y divide-line overflow-y-auto text-sm">{people.map((p) => <li key={p.id} className="flex gap-2 py-1.5"><span className="min-w-0 flex-1">{p.name}{p.note && <span className="text-muted"> · {p.note}</span>}</span><b dir="ltr">{p.size}</b></li>)}</ul>
    </div>
  );
}

export const Fold = ({ title, open, onOpen, children }) => <details open={open} onToggle={(e) => e.currentTarget.open && onOpen?.()} className="mt-2 rounded-xl border border-line"><summary className="cursor-pointer select-none px-3 py-2.5 text-sm font-semibold">{title}</summary><div className="border-t border-line p-3">{children}</div></details>;

function Row({ r, pick, stores, onChanged, onZoom }) {
  const toast = useToast();
  const [price, setPrice] = useState(r.agreed_price ?? '');
  const [deposit, setDeposit] = useState(r.deposit ?? '');
  const [note, setNote] = useState(r.admin_note || '');
  const [busy, setBusy] = useState('');
  useEffect(() => { setPrice(r.agreed_price ?? ''); setDeposit(r.deposit ?? ''); }, [r.agreed_price, r.deposit]); // the customer accepted an offer while the page was open
  const patch = async (body, label) => {
    setBusy(label);
    try { await adminApi(`/custom-requests/${r.id}`, { method: 'PATCH', body }); toast({ title: 'اتحفظ' }); onChanged(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const seen = () => { if (r.unread) adminApi(`/custom-requests/${r.id}/seen`, { method: 'POST' }).then(onChanged).catch(() => {}); };
  const num = (v) => (v === '' ? null : Number(v));
  const moneyDirty = num(price) !== (r.agreed_price ?? null) || num(deposit) !== (r.deposit ?? null);
  const offered = r.offers[0]?.status === 'sent';
  const hello = offered ? `أهلاً ${r.name}، عرض السعر لطلب التصميم جاهز. شوفه ووافق أو اطلب تعديل من هنا:\n${trackUrl(r)}` : `أهلاً ${r.name}، بخصوص طلب التصميم (${r.number}) من Twist.\nتابع طلبك من هنا: ${trackUrl(r)}`;
  const forShop = [`أهلاً ${r.store_name}، عندنا طلب تصميم مخصص (${r.number}):`, `${KIND_AR[r.kind] || ''}${r.item ? ` · ${r.item}` : ''}${r.qty ? ` · ${r.qty} قطعة` : ''}`, r.details, r.sizes.totals.length ? `المقاسات: ${r.sizes.totals.map((x) => `${x.size}×${x.n}`).join('، ')}` : '', r.needed_by ? `محتاجينه: ${r.needed_by}` : ''].filter(Boolean).join('\n');
  return (
    <li className={cx('rounded-2xl border bg-elevated p-4', r.unread ? 'border-[#F8620A]' : 'border-line')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PickBox pick={pick} id={r.id} label={r.number} />
        <p className="flex min-w-0 flex-1 items-center gap-2 text-lg font-semibold"><Shirt className="h-4 w-4 shrink-0 text-brand" />{KIND_AR[r.kind] || r.kind}{r.item ? ` · ${r.item}` : ''}{r.qty ? ` · ${fmtNum(r.qty)} قطعة` : ''}</p>
        {r.unread && <Badge tone="warning">رسالة جديدة</Badge>}
        <Badge tone={TONE[r.status]} dot>{CUSTOM_STATUS_AR[r.status]}</Badge>
      </div>
      <p className="mt-1 text-sm text-muted"><span dir="ltr">{r.number}</span> · {fmtDateTime(r.created_at)} · يفضّل {r.contact_pref === 'whatsapp' ? 'واتساب' : 'مكالمة'}</p>
      <Pictures r={r} onZoom={onZoom} />
      <div className="mt-3 space-y-1 text-sm">
        <p className="whitespace-pre-line break-words">{r.details}</p>
        <p className="text-muted">{[r.budget != null && `الميزانية: ${fmtNum(r.budget)} ج.م`, r.needed_by && `محتاجه: ${r.needed_by}`].filter(Boolean).join(' · ')}</p>
        <p className="rounded-lg bg-amber-50 p-2.5 text-amber-900">{r.name} · <span dir="ltr">{r.phone}</span></p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="xs" variant="outline" icon={Phone} href={`tel:${r.phone}`}><span dir="ltr">{r.phone}</span></Button>
        <Button size="xs" variant="outline" icon={MessageCircle} href={waLink(r.phone, hello)} target="_blank" rel="noreferrer">{offered ? 'ابعتله العرض واتساب' : 'واتساب'}</Button>
        <Button size="xs" variant="secondary" icon={ExternalLink} href={`/custom/${r.track_token}`} target="_blank" rel="noreferrer">صفحة العميل</Button>
        <select value={r.status} onChange={(e) => patch({ status: e.target.value }, 'status')} disabled={busy === 'status'} aria-label="حالة الطلب" className="h-8 rounded-lg border border-line bg-elevated px-2 text-[13px] font-semibold text-fg">
          {Object.entries(CUSTOM_STATUS_AR).map(([s, label]) => <option key={s} value={s}>الحالة: {label}</option>)}
        </select>
        <DeleteButton path={`/custom-requests/${r.id}`} what="الطلب ده" onDone={onChanged} className="ms-auto" />
      </div>
      <div className="mt-3">
        {!['done', 'cancelled'].includes(r.status) && <Fold title={<span className="inline-flex items-center gap-2"><Tag className="h-4 w-4 text-[#F8620A]" />عرض السعر {r.offers.length ? `· ${fmtNum(r.offers[0].price)} ج.م · ${OFFER_AR[r.offers[0].status]?.[0]}` : '· لسه'}</span>}><OfferForm key={r.offers[0]?.id || 0} r={r} onChanged={onChanged} /></Fold>}
        <Fold onOpen={seen} title={<span className="inline-flex items-center gap-2"><MessageCircle className="h-4 w-4 text-[#F8620A]" />الرسايل {r.messages.length ? `· ${r.messages.length}` : ''}</span>}><Chat r={r} path={`/custom-requests/${r.id}`} onChanged={onChanged} onZoom={onZoom} /></Fold>
        {r.sizes.people.length > 0 && <Fold title={<span className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-[#F8620A]" />المقاسات · {r.sizes.people.length}{r.qty ? ` من ${r.qty}` : ''}</span>}><SizesBox r={r} /></Fold>}
        <Fold title={`المنفّذ والملاحظات ${r.agreed_price != null ? `· ${fmtNum(r.agreed_price)} ج.م` : ''}`}>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={r.store_id || ''} onChange={(e) => patch({ store_id: e.target.value ? Number(e.target.value) : null }, 'store')} aria-label="المنفّذ" className="!h-10 w-56">
                <option value="">المنفّذ: لسه (محل / ورشة)</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
              </Select>
              {r.store_id && r.store_whatsapp && <Button size="xs" variant="outline" icon={MessageCircle} href={waLink(r.store_whatsapp, forShop)} target="_blank" rel="noreferrer">ابعت للمنفّذ</Button>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Input dir="ltr" inputMode="numeric" value={price} onChange={(e) => setPrice(digits(e.target.value))} placeholder="السعر المتفق عليه" aria-label="السعر المتفق عليه" className="!h-10 w-44 text-start" />
              <Input dir="ltr" inputMode="numeric" value={deposit} onChange={(e) => setDeposit(digits(e.target.value))} placeholder="العربون" aria-label="العربون" className="!h-10 w-36 text-start" />
              <Button size="sm" variant="outline" loading={busy === 'money'} disabled={!moneyDirty} onClick={() => patch({ agreed_price: num(price), deposit: num(deposit) }, 'money')}>حفظ السعر</Button>
            </div>
            <div className="flex gap-2">
              <Textarea rows={1} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظات داخلية (مش بتظهر للعميل)" aria-label="ملاحظات داخلية" />
              <Button size="sm" variant="outline" loading={busy === 'note'} disabled={note === (r.admin_note || '')} onClick={() => patch({ admin_note: note }, 'note')}>حفظ</Button>
            </div>
          </div>
        </Fold>
      </div>
    </li>
  );
}

export default function CustomRequests() {
  const [status, setStatus] = useState('all'); const [zoom, setZoom] = useState('');
  const { data, error, loading, reload } = useAdminApi(`/custom-requests?status=${status}`, { every: 60000 });
  const pick = usePicker(data?.items);
  const actions = [
    { key: 'status', label: 'غيّر الحالة', icon: ListChecks, variant: 'primary', ask: { title: 'الحالة الجديدة', options: Object.entries(CUSTOM_STATUS_AR) }, run: (r, status) => adminApi(`/custom-requests/${r.id}`, { method: 'PATCH', body: { status } }), done: 'اتغيّرت الحالة' },
    { key: 'del', label: 'حذف', icon: Trash2, danger: true, run: (r) => adminApi(`/custom-requests/${r.id}`, { method: 'DELETE' }), done: 'اتحذفوا' },
  ];
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const c = data?.counts || {};
  return (
    <div>
      <PageHeader title="تصميمات مخصصة" subtitle="طلبات دفعات التخرّج والشركات والمطاعم والفرق. ابعت عرض السعر والعميل يوافق عليه من صفحته، وحدّد المحل أو الورشة اللي هتنفّذ." />
      <div className="mb-4"><FilterTabs value={status} onChange={setStatus} options={[{ value: 'all', label: 'الكل', count: c.all || 0 }, ...Object.entries(CUSTOM_STATUS_AR).map(([v, label]) => ({ value: v, label, count: c[v] || 0 }))]} /></div>
      <PickBar pick={pick} actions={actions} onDone={reload} />
      <PickAll pick={pick} />
      {loading && !data ? <Skeleton className="h-48 w-full rounded-2xl" /> : !data?.items.length ? <EmptyState icon={Shirt} title="مفيش طلبات" body="لما حد يبعت طلب تصميم من صفحة /custom-design هيظهر هنا." /> : (
        <ul className="space-y-3">{data.items.map((r) => <Row key={r.id} r={r} pick={pick} stores={data.stores || []} onChanged={reload} onZoom={setZoom} />)}</ul>
      )}
      <Sheet open={!!zoom} onClose={() => setZoom('')} title="الصورة"><img src={zoom || undefined} alt="" className="mx-auto max-h-[70vh] rounded-2xl object-contain" /></Sheet>
    </div>
  );
}
