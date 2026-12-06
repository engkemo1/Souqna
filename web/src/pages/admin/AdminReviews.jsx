import { useEffect, useState } from 'react';
import { Star, Eye, EyeOff, Pencil, Trash2, MessageSquare, BadgeCheck, ThumbsUp, Check, Plus, Send } from 'lucide-react';
import { PageHeader, Panel, FilterTabs, SearchInput, Pagination } from '../../components/dash/Kit.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import BulkBar from '../../components/ui/BulkBar.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { Field, Input, Textarea, Checkbox } from '../../components/ui/Field.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { Stars } from '../../components/store/ReviewsSection.jsx';
import { useDebounced } from '../../lib/hooks.js';
import { pickSrc } from '../../lib/image.js';
import { cx } from '../../components/ui/cx.js';
import { adminApi, useAdminApi, fmtNum, fmtDateTime } from './adminApi.js';

const FIT_AR = { small: 'ضيق', true: 'مضبوط', large: 'واسع' };
const SRC_AR = { whatsapp: 'واتساب', instagram: 'إنستجرام', facebook: 'فيسبوك', other: 'العميل' };

/** Pick one product (search by product or shop name; products without reviews come first). */
function ProductPicker({ value, onChange }) {
  const [term, setTerm] = useState('');
  const dq = useDebounced(term.trim(), 300);
  const { data, loading } = useAdminApi(`/reviews/products?q=${encodeURIComponent(dq)}`);
  return (
    <div>
      {value ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-brand bg-secondary/60 px-3 py-2 text-sm"><span className="min-w-0 truncate"><strong>{value.name}</strong> · {value.store}</span><button type="button" onClick={() => onChange(null)} className="shrink-0 text-xs text-muted underline">تغيير</button></div>
      ) : (<>
        <SearchInput value={term} onChange={setTerm} placeholder="دوّر على المنتج أو المحل" className="mb-2" />
        {loading && !data ? <Skeleton className="h-24 w-full rounded-xl" /> : (
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {(data?.items || []).map((p) => (
              <li key={p.id}><button type="button" onClick={() => onChange(p)} className="flex w-full items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-start text-sm hover:bg-fg/[0.04]"><span className="min-w-0 truncate">{p.name} <span className="text-muted">· {p.store}</span></span><span className="shrink-0 text-xs text-muted">{p.reviews ? `${fmtNum(p.reviews)} تقييم` : 'من غير تقييم'}</span></button></li>
            ))}
            {data && !data.items.length && <li className="px-1 py-3 text-sm text-muted">مفيش نتايج.</li>}
          </ul>
        )}
      </>)}
    </div>
  );
}

/** A review from a REAL customer who sent it on WhatsApp / Instagram / in person. Shown to visitors with its source, never as «مشتري موثّق». */
function AddSheet({ open, onClose, onSaved }) {
  const toast = useToast();
  const blank = { name: '', rating: 0, comment: '', source: 'whatsapp', fit: '', consent: false };
  const [prod, setProd] = useState(null);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setProd(null); setF(blank); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = prod && f.name.trim() && f.rating && f.comment.trim().length >= 3 && f.consent;
  const save = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try { await adminApi('/reviews', { method: 'POST', body: { productId: prod.id, name: f.name, rating: f.rating, comment: f.comment, source: f.source, fit: f.fit || undefined, consent: true } }); toast({ title: 'اتضاف التقييم' }); onSaved(); onClose(); }
    catch (x) { toast({ tone: 'error', title: x.message || 'معرفتش أضيف' }); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="إضافة تقييم من عميل حقيقي" description="للتقييمات اللي العميل بعتها فعلًا (واتساب، إنستجرام، في المحل)" side="end" size="lg"
      footer={<div className="flex gap-2"><Button loading={busy} disabled={!ok} onClick={save}>إضافة</Button><Button variant="outline" onClick={onClose}>إلغاء</Button></div>}>
      <div className="space-y-4">
        <div><p className="mb-1.5 text-sm font-medium">المنتج</p><ProductPicker value={prod} onChange={setProd} /></div>
        <Field label="اسم العميل (زي ما هيظهر)"><Input value={f.name} maxLength={40} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="الاسم الأول كفاية" /></Field>
        <div>
          <p className="mb-1.5 text-sm font-medium">النجوم</p>
          <div className="flex gap-1" role="radiogroup" aria-label="النجوم">{[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={f.rating === n} aria-label={`${n}`} onClick={() => setF({ ...f, rating: n })} className="p-0.5"><Star className={cx('h-8 w-8 transition', n <= f.rating ? 'fill-amber-400 text-amber-400' : 'text-line-strong')} /></button>
          ))}</div>
        </div>
        <Field label="كلام العميل بالظبط"><Textarea rows={4} maxLength={600} value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></Field>
        <div>
          <p className="mb-1.5 text-sm font-medium">وصلك منين؟</p>
          <div className="flex flex-wrap gap-2">{Object.entries(SRC_AR).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={f.source === v} onClick={() => setF({ ...f, source: v })} className={cx('rounded-full border px-4 py-1.5 text-sm font-semibold transition', f.source === v ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:bg-fg/[0.04]')}>{l}</button>
          ))}</div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium">المقاس <span className="font-normal text-muted">(اختياري)</span></p>
          <div className="flex flex-wrap gap-2">{[['', 'مش محدد'], ['small', 'ضيق'], ['true', 'مضبوط'], ['large', 'واسع']].map(([v, l]) => (
            <button key={v || 'none'} type="button" aria-pressed={f.fit === v} onClick={() => setF({ ...f, fit: v })} className={cx('rounded-full border px-4 py-1.5 text-sm font-semibold transition', f.fit === v ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:bg-fg/[0.04]')}>{l}</button>
          ))}</div>
        </div>
        <Checkbox checked={f.consent} onChange={(v) => setF({ ...f, consent: v })} label="ده تقييم حقيقي من عميل فعلي، ووافق إنه يتنشر" />
        <p className="rounded-xl bg-secondary px-3 py-2 text-xs leading-5 text-muted">بيظهر للزوار بعلامة «تقييم من {SRC_AR[f.source]}» مش «مشتري موثّق». لا تكتب تقييم من عندك: ده بيخالف سياسة جوجل وممكن يوقف النجوم من الموقع كله.</p>
      </div>
    </Sheet>
  );
}

/** «اطلب تقييمات»: ask the customers who already received this product (and have not reviewed it) to review it. */
function RequestSheet({ open, onClose }) {
  const toast = useToast();
  const [prod, setProd] = useState(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  useEffect(() => { if (open) { setProd(null); setRes(null); } }, [open]);
  useEffect(() => { setRes(null); }, [prod]);
  const { data: pv } = useAdminApi(prod ? `/reviews/request-preview?productId=${prod.id}` : '/reviews/products?q=%00none');
  const preview = prod && pv && 'eligible' in pv ? pv : null; // while the new product loads, `pv` can still hold the previous path's data
  const send = async () => {
    setBusy(true);
    try { const r = await adminApi('/reviews/request', { method: 'POST', body: { productId: prod.id } }); setRes(r); toast({ title: `اتبعت الطلب لـ ${fmtNum(r.sent)} عميل` }); }
    catch (x) { toast({ tone: 'error', title: x.message || 'معرفتش أبعت' }); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="اطلب تقييمات من العملاء" description="بنبعت لكل عميل استلم المنتج ده ولسه ما قيّمهوش: إشعار على حسابه، أو واتساب لو مفيش حساب" side="end" size="lg"
      footer={<div className="flex gap-2"><Button icon={Send} loading={busy} disabled={!prod || !preview || !preview.eligible || !!res} onClick={send}>{preview?.eligible ? `ابعت لـ ${fmtNum(Math.min(preview.eligible, 40))} عميل` : 'ابعت'}</Button><Button variant="outline" onClick={onClose}>قفل</Button></div>}>
      <div className="space-y-4">
        <div><p className="mb-1.5 text-sm font-medium">المنتج</p><ProductPicker value={prod} onChange={setProd} /></div>
        {prod && (!preview ? <Skeleton className="h-20 w-full rounded-xl" /> : preview && (
          <div className="rounded-xl bg-secondary px-3 py-3 text-sm leading-6">
            {preview.eligible ? <>
              <p><strong>{fmtNum(preview.eligible)}</strong> عميل مؤهلين: {fmtNum(preview.app)} على حسابهم، و{fmtNum(preview.whatsapp)} على واتساب.</p>
              {preview.eligible > 40 && <p className="text-muted">هيتبعت لأول ٤٠ في المرة الواحدة، وتقدر تكرر بعد كده للباقي.</p>}
            </> : <p>مفيش عملاء مؤهلين دلوقتي.</p>}
            {preview.already > 0 && <p className="text-muted">{fmtNum(preview.already)} اتطلب منهم قبل كده.</p>}
            {preview.skipped > 0 && <p className="text-amber-700">{fmtNum(preview.skipped)} عميل من غير حساب ومش هنقدر نوصلهم: واتساب العملاء مش متفعّل.</p>}
          </div>
        ))}
        {res && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">اتبعت لـ {fmtNum(res.sent)} عميل{res.left ? ` — فاضل ${fmtNum(res.left)} (اضغط تاني بعد شوية)` : ''}.</p>}
        <p className="text-xs leading-5 text-muted">بنطلب من كل عميل مرة واحدة بس لكل منتج. التقييمات اللي بترجع هتظهر «مشتري موثّق» لأنها من طلب فعلي.</p>
      </div>
    </Sheet>
  );
}

/** One review → everything the admin can change about it. */
function EditSheet({ review, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setF(review ? { name: review.name, rating: review.rating, comment: review.comment, fit: review.fit || '', reply: review.reply || '', status: review.status } : null); }, [review]);
  const save = async () => {
    if (!f || busy) return;
    setBusy(true);
    try { await adminApi(`/reviews/${review.id}`, { method: 'PATCH', body: f }); toast({ title: 'اتحفظ التعديل' }); onSaved(); onClose(); }
    catch (x) { toast({ tone: 'error', title: x.message || 'معرفتش أحفظ' }); }
    setBusy(false);
  };
  return (
    <Sheet open={!!review} onClose={onClose} title="تعديل التقييم" description={review ? `${review.store.name} · ${review.product.name}` : ''} side="end" size="lg"
      footer={<div className="flex gap-2"><Button loading={busy} onClick={save}>حفظ</Button><Button variant="outline" onClick={onClose}>إلغاء</Button></div>}>
      {f && (
        <div className="space-y-4">
          <Field label="الاسم المعروض"><Input value={f.name} maxLength={40} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">النجوم</p>
            <div className="flex gap-1" role="radiogroup" aria-label="النجوم">{[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={f.rating === n} aria-label={`${n}`} onClick={() => setF({ ...f, rating: n })} className="p-0.5"><Star className={cx('h-8 w-8 transition', n <= f.rating ? 'fill-amber-400 text-amber-400' : 'text-line-strong')} /></button>
            ))}</div>
          </div>
          <Field label="نص التقييم" optional="اختياري"><Textarea rows={4} maxLength={600} value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">المقاس</p>
            <div className="flex flex-wrap gap-2">{[['', 'مش محدد'], ['small', 'ضيق'], ['true', 'مضبوط'], ['large', 'واسع']].map(([v, l]) => (
              <button key={v || 'none'} type="button" aria-pressed={f.fit === v} onClick={() => setF({ ...f, fit: v })} className={cx('rounded-full border px-4 py-1.5 text-sm font-semibold transition', f.fit === v ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:bg-fg/[0.04]')}>{l}</button>
            ))}</div>
          </div>
          <Field label="رد المحل (بيظهر للكل)" optional="اختياري"><Textarea rows={3} maxLength={500} value={f.reply} onChange={(e) => setF({ ...f, reply: e.target.value })} /></Field>
          <Checkbox checked={f.status === 'published'} onChange={(v) => setF({ ...f, status: v ? 'published' : 'hidden' })} label="ظاهر للزوار" />
          <p className="rounded-xl bg-secondary px-3 py-2 text-xs leading-5 text-muted">أي تعديل في الاسم أو النجوم أو النص بيتسجّل في سجل الحركات، وبيتعلّم التقييم «معدّل» هنا في الأدمن. تقييم المنتج والمحل بيتحسب تاني تلقائي.</p>
        </div>
      )}
    </Sheet>
  );
}

function Row({ r, picked, onPick, onAct, onEdit, busy }) {
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <li className={cx('rounded-2xl border bg-elevated p-3 transition', picked ? 'border-brand' : 'border-line', r.status === 'hidden' && 'opacity-75')}>
      <div className="flex items-start gap-3">
        <input type="checkbox" checked={picked} onChange={() => onPick(r.id)} aria-label="تحديد" className="mt-1 h-5 w-5 shrink-0 rounded-md border-line-strong accent-[rgb(var(--c-primary))]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Stars value={r.rating} /><span className="font-semibold">{r.name}</span>
            {r.verified ? <span className="inline-flex items-center gap-0.5 text-xs text-emerald-700"><BadgeCheck className="h-3.5 w-3.5" />موثّق{r.orderNumber ? ` · ${r.orderNumber}` : ''}</span> : <Badge tone="warning" size="sm">أضافه الأدمن · {SRC_AR[r.source] || 'العميل'}</Badge>}
            {r.status === 'hidden' && <Badge tone="neutral" size="sm">مخفي</Badge>}
            {r.editedAt && <Badge tone="info" size="sm">معدّل</Badge>}
            {r.fit && <Badge tone="neutral" size="sm">مقاس {FIT_AR[r.fit]}</Badge>}
            {r.helpful > 0 && <span className="inline-flex items-center gap-0.5 text-xs text-muted"><ThumbsUp className="h-3 w-3" />{fmtNum(r.helpful)}</span>}
          </div>
          <p className="mt-0.5 text-xs text-muted">{r.store.name} · {r.product.name} · {fmtDateTime(r.createdAt)}</p>
          {r.comment && <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{r.comment}</p>}
          {r.photos.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{r.photos.map((p) => <a key={p.id} href={pickSrc(p, 900, 'jpg')} target="_blank" rel="noreferrer" className="block w-16 overflow-hidden rounded-lg"><SmartImage media={p} ratio="1 / 1" sizes="64px" /></a>)}</div>}
          {r.reply && <p className="mt-2 rounded-xl bg-secondary px-3 py-2 text-sm"><span className="font-semibold text-muted">رد المحل: </span>{r.reply}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Button size="xs" variant="outline" icon={r.status === 'published' ? EyeOff : Eye} disabled={busy} onClick={() => onAct(r.id, { status: r.status === 'published' ? 'hidden' : 'published' })}>{r.status === 'published' ? 'إخفاء' : 'إظهار'}</Button>
            <Button size="xs" variant="outline" icon={Pencil} onClick={() => onEdit(r)}>تعديل</Button>
            <Button size="xs" variant="outline" icon={MessageSquare} onClick={() => onEdit(r)}>{r.reply ? 'تعديل الرد' : 'رد'}</Button>
            {confirmDel
              ? <><Button size="xs" variant="danger" icon={Check} disabled={busy} onClick={() => onAct(r.id, null)}>أكّد المسح</Button><Button size="xs" variant="ghost" onClick={() => setConfirmDel(false)}>لأ</Button></>
              : <Button size="xs" variant="ghost" icon={Trash2} className="text-sale" onClick={() => setConfirmDel(true)}>مسح</Button>}
          </div>
        </div>
      </div>
    </li>
  );
}

export default function AdminReviews() {
  const toast = useToast();
  const [tab, setTab] = useState('all');
  const [stars, setStars] = useState(0);
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState([]);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmBulkDel, setConfirmBulkDel] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [reqOpen, setReqOpen] = useState(false);
  const dq = useDebounced(term.trim(), 350);
  const qs = new URLSearchParams({ page });
  if (['published', 'hidden'].includes(tab)) qs.set('status', tab);
  else if (tab !== 'all') qs.set('flag', tab);
  if (stars) qs.set('stars', stars);
  if (dq) qs.set('q', dq);
  const { data, error, loading, reload } = useAdminApi(`/reviews?${qs}`);
  const items = data?.items || [];
  const c = data?.counts;
  const allOn = items.length > 0 && items.every((x) => sel.includes(x.id));
  const pick = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const reset = (fn) => (v) => { fn(v); setPage(1); setSel([]); setConfirmBulkDel(false); };

  const act = async (id, body) => { // body = patch, or null → delete
    setBusy(true);
    try { await (body ? adminApi(`/reviews/${id}`, { method: 'PATCH', body }) : adminApi(`/reviews/${id}`, { method: 'DELETE' })); toast({ title: body ? (body.status === 'hidden' ? 'اتخفى' : 'اتظهر') : 'اتمسح' }); setSel((s) => s.filter((x) => x !== id)); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message || 'معرفتش أنفّذ' }); }
    setBusy(false);
  };
  const bulk = async (action, okMsg) => {
    if (!sel.length || busy) return;
    setBusy(true);
    try { const r = await adminApi('/reviews/bulk', { method: 'POST', body: { ids: sel, action } }); toast({ title: `${okMsg} (${fmtNum(r.done ?? sel.length)} تقييم)` }); setSel([]); setConfirmBulkDel(false); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message || 'معرفتش أنفّذ' }); }
    setBusy(false);
  };
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader title="التقييمات" subtitle="كل تقييمات كل المحلات: عدّل، أخفي، امسح، ورد، واحدة واحدة أو بالتحديد الجماعي"
        actions={<div className="flex flex-wrap gap-2"><Button size="sm" icon={Plus} onClick={() => setAddOpen(true)}>إضافة تقييم من عميل</Button><Button size="sm" variant="outline" icon={Send} onClick={() => setReqOpen(true)}>اطلب تقييمات</Button></div>} />
      <div className="mb-3"><FilterTabs value={tab} onChange={reset(setTab)} options={[
        { value: 'all', label: 'الكل', count: c ? fmtNum(c.all) : undefined }, { value: 'published', label: 'ظاهر', count: c ? fmtNum(c.published) : undefined }, { value: 'hidden', label: 'مخفي', count: c ? fmtNum(c.hidden) : undefined },
        { value: 'photos', label: 'بصور', count: c ? fmtNum(c.photos) : undefined }, { value: 'noreply', label: 'من غير رد' }, { value: 'replied', label: 'اتردّ عليه', count: c ? fmtNum(c.replied) : undefined }, { value: 'edited', label: 'معدّل', count: c ? fmtNum(c.edited) : undefined },
      ]} /></div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[5, 4, 3, 2, 1].map((n) => <button key={n} type="button" aria-pressed={stars === n} onClick={() => reset(setStars)(stars === n ? 0 : n)} className={cx('inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm font-semibold transition', stars === n ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:bg-fg/[0.04]')}>{n}<Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /></button>)}
      </div>
      <SearchInput value={term} onChange={reset(setTerm)} placeholder="دوّر: اسم العميل، نص التقييم، المنتج، أو المحل" className="mb-3" />
      <BulkBar
        count={fmtNum(sel.length)} selected={sel.length} noun="تقييم" onClear={() => { setSel([]); setConfirmBulkDel(false); }}
        lead={<button type="button" className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs" onClick={() => setSel(allOn ? [] : items.map((x) => x.id))}>{allOn ? 'إلغاء الكل' : 'تحديد كل الصفحة'}</button>}
        primary={[{ key: 'show', label: 'إظهار', icon: Eye, disabled: busy, onClick: () => bulk('show', 'اتظهروا') }, { key: 'hide', label: 'إخفاء', icon: EyeOff, disabled: busy, onClick: () => bulk('hide', 'اتخفوا') }]}
        more={[
          { key: 'clear_reply', label: 'شيل ردود المحلات', onClick: () => bulk('clear_reply', 'اتشالت الردود') },
          confirmBulkDel ? { key: 'del', label: `أكّد مسح ${fmtNum(sel.length)} تقييم (مفيش رجوع)`, danger: true, onClick: () => bulk('delete', 'اتمسحوا') } : { key: 'del', label: 'مسح', danger: true, keepOpen: true, onClick: () => setConfirmBulkDel(true) },
        ]}
      />
      {loading && !data ? <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}</div>
        : !items.length ? <EmptyState icon={Star} title="مفيش تقييمات" body="غيّر الفلتر أو البحث." />
        : (<>
          <p className="mb-2 text-xs text-muted">{fmtNum(data.total)} تقييم</p>
          <ul className="space-y-3">{items.map((r) => <Row key={r.id} r={r} picked={sel.includes(r.id)} onPick={pick} onAct={act} onEdit={setEdit} busy={busy} />)}</ul>
          <div className="mt-4"><Pagination page={data.page} pages={data.pages} onChange={(p) => { setPage(p); setSel([]); window.scrollTo({ top: 0 }); }} /></div>
        </>)}
      <EditSheet review={edit} onClose={() => setEdit(null)} onSaved={reload} />
      <AddSheet open={addOpen} onClose={() => setAddOpen(false)} onSaved={reload} />
      <RequestSheet open={reqOpen} onClose={() => setReqOpen(false)} />
    </div>
  );
}
