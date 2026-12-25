import { ageLabel } from '../../lib/childSize.js';
import OrderCommentsView from '../../components/OrderCommentsView.jsx';
import { useState } from 'react';
import { Truck, Phone, MessageCircle, MapPin, Store as StoreIcon, Pencil, Undo2, Trash2 } from 'lucide-react';
import { PageHeader, FilterTabs, SearchInput, Pagination } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import ZoomImage from '../../components/admin/ZoomImage.jsx';
import NotifyOrderBox from '../../components/admin/NotifyOrderBox.jsx';
import ShippingEditor, { SendPriceButton, priceMessage } from '../../components/admin/ShippingEditor.jsx';
import { TrustBadge, trustText } from '../../components/admin/OrderTrust.jsx';
import MissingPiece from '../../components/MissingPiece.jsx';
import { CANCEL_REASONS } from '../../lib/orderReasons.js';
import Sheet from '../../components/ui/Sheet.jsx';
import { Select, Input, Textarea, Checkbox } from '../../components/ui/Field.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { useDebounced } from '../../lib/hooks.js';
import { adminApi, useAdminApi, fmtMoney, fmtNum, fmtDateTime, ORDER_STATUS_AR, waLink } from './adminApi.js';
import { StatusPill } from './Overview.jsx';

const EDIT_FIELDS = [['customer_name', 'اسم العميل'], ['phone', 'التليفون'], ['governorate', 'المحافظة'], ['city', 'المدينة'], ['address', 'العنوان'], ['notes', 'ملاحظات']];

const ReasonSelect = ({ value, onChange, className = '' }) => <Select value={value} onChange={(e) => onChange(e.target.value)} className={className} aria-label="سبب الإلغاء"><option value="">سبب الإلغاء (لازم تختار)…</option>{CANCEL_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>;

/** Admin controls: status override (cancel needs a confirm), edit customer details, record returns. */
function AdminControls({ o, items, reload, onChanged, onClose }) {
  const [delSure, setDelSure] = useState(false);
  const [reopenTo, setReopenTo] = useState('processing');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [sure, setSure] = useState(false);
  const [edit, setEdit] = useState(null);
  const [ret, setRet] = useState(null);
  const [qtyEdit, setQtyEdit] = useState(null);
  const [preview, setPreview] = useState(null);
  const cancelled = o.status === 'cancelled';
  const done = (title) => { toast({ title }); setSure(false); setStatus(''); setNote(''); setReason(''); reload(); onChanged(); };
  const fail = (x) => toast({ tone: 'error', title: x.message });
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (x) { fail(x); } setBusy(false); };
  const changeStatus = () => run(async () => { await adminApi(`/orders/${o.id}/admin-status`, { method: 'PATCH', body: { status, note: note || undefined, reason: status === 'cancelled' ? reason : undefined } }); done(`الحالة بقت: ${ORDER_STATUS_AR[status]}`); });
  const saveItems = () => run(async () => { const chg = items.filter((i) => qtyEdit[i.id] !== i.qty).map((i) => ({ id: i.id, qty: qtyEdit[i.id] })); if (chg.length) await adminApi(`/orders/${o.id}/items`, { method: 'PATCH', body: { items: chg } }); setQtyEdit(null); done('اتعدّلت المنتجات'); });
  const saveEdit = () => run(async () => {
    const body = {}; EDIT_FIELDS.forEach(([k]) => { if ((edit[k] ?? '') !== (o[k] ?? '')) body[k] = edit[k]; });
    if (!Object.keys(body).length) { setEdit(null); return; }
    await adminApi(`/orders/${o.id}/details`, { method: 'PATCH', body }); setEdit(null); done('اتحفظت بيانات الطلب');
  });
  const retBody = (dryRun) => ({ items: Object.entries(ret.qty).filter(([, n]) => n > 0).map(([itemId, qty]) => ({ itemId: Number(itemId), qty })), reason: ret.reason || undefined, restock: ret.restock, dryRun });
  const previewReturn = () => run(async () => { setPreview(await adminApi(`/orders/${o.id}/returns`, { method: 'POST', body: retBody(true) })); });
  const doReturn = () => run(async () => { await adminApi(`/orders/${o.id}/returns`, { method: 'POST', body: retBody(false) }); setRet(null); setPreview(null); done('اتسجّل المرتجع'); });
  const canReturn = ['shipped', 'delivered'].includes(o.status);
  const options = Object.entries(ORDER_STATUS_AR).filter(([v]) => v !== o.status && !(o.status === 'delivered' && v === 'cancelled'));
  return (
    <div className="space-y-4 rounded-2xl border border-brand/30 bg-brand/[0.03] p-4">
      <p className="text-sm font-semibold">تحكم الأدمن</p>
      {cancelled ? (
        <div className="space-y-2">
          <p className="text-sm text-muted">الطلب ملغي والمخزون رجع. لو اتلغى بالغلط رجّعه من هنا.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={reopenTo} onChange={(e) => setReopenTo(e.target.value)} className="sm:w-48" aria-label="رجّعه على حالة"><option value="processing">جاري التجهيز</option><option value="confirmed">متأكد</option><option value="pending">جديد</option></Select>
            <Button loading={busy} icon={Undo2} onClick={() => run(async () => { try { await adminApi(`/orders/${o.id}/reopen`, { method: 'POST', body: { status: reopenTo } }); done('الأوردر رجع شغّال'); } catch (x) { if (x.code === 'insufficient_stock' && window.confirm(`${x.message}\nالمخزون مش كفاية. ترجّعه برضه؟`)) { await adminApi(`/orders/${o.id}/reopen`, { method: 'POST', body: { status: reopenTo, force: true } }); done('الأوردر رجع شغّال'); } else throw x; } })}>رجّع الأوردر</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={status} onChange={(e) => { setStatus(e.target.value); setSure(false); }} className="sm:w-48" aria-label="الحالة الجديدة"><option value="">غيّر الحالة…</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة (اختياري)" maxLength={250} className="flex-1" />
          </div>
          {status === 'cancelled' && <ReasonSelect value={reason} onChange={setReason} />}
          {status && (status === 'cancelled' && !sure
            ? <Button variant="outline" disabled={!reason} onClick={() => setSure(true)}>إلغاء الطلب…</Button>
            : <Button loading={busy} onClick={changeStatus}>{status === 'cancelled' ? 'تأكيد الإلغاء ورجوع المخزون (نهائي)' : `تحويل إلى: ${ORDER_STATUS_AR[status]}`}</Button>)}
          {o.status === 'delivered' && <p className="text-xs text-muted">الطلب اتسلّم: لو في مرتجع سجّله من تحت بدل الإلغاء.</p>}
        </div>
      )}
      {!cancelled && (edit ? (
        <div className="space-y-2 border-t border-line pt-3">
          {EDIT_FIELDS.map(([k, label]) => <label key={k} className="block text-sm"><span className="text-muted">{label}</span>{k === 'notes' || k === 'address' ? <Textarea rows={2} value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /> : <Input value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} dir={k === 'phone' ? 'ltr' : undefined} />}</label>)}
          <div className="flex gap-2"><Button loading={busy} onClick={saveEdit}>حفظ</Button><Button variant="outline" onClick={() => setEdit(null)}>إلغاء</Button></div>
          <p className="text-xs text-muted">تعديل بيانات العميل والتوصيل بس. المنتجات والمبالغ مش بتتغيّر من هنا.</p>
        </div>
      ) : <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit(Object.fromEntries(EDIT_FIELDS.map(([k]) => [k, o[k] ?? ''])))}>عدّل بيانات الطلب</Button>)}
      {!cancelled && o.status !== 'delivered' && !o.delivery_group && (qtyEdit ? (
        <div className="space-y-2 border-t border-line pt-3">
          <p className="text-sm font-semibold">عدّل المنتجات</p>
          {items.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-3 text-sm"><span>{i.name_ar}{i.color_name || i.color ? ` · ${i.color_name || i.color}` : ''}{i.size ? ` · ${i.size}` : ''}</span>
              <Input type="number" min={0} value={qtyEdit[i.id]} onChange={(e) => setQtyEdit({ ...qtyEdit, [i.id]: Math.max(0, Number(e.target.value) || 0) })} className="w-20" aria-label="الكمية" /></div>
          ))}
          <div className="flex gap-2"><Button loading={busy} onClick={saveItems}>حفظ</Button><Button variant="outline" onClick={() => setQtyEdit(null)}>إلغاء</Button></div>
          <p className="text-xs text-muted">صفّر الكمية عشان تشيل المنتج. المخزون والإجمالي بيتظبطوا والعميل بيوصله إشعار.</p>
        </div>
      ) : <Button size="sm" variant="outline" icon={Pencil} onClick={() => setQtyEdit(Object.fromEntries(items.map((i) => [i.id, i.qty])))}>عدّل المنتجات والكميات</Button>)}
      {canReturn && (ret ? (
        <div className="space-y-2 border-t border-line pt-3">
          <p className="text-sm font-semibold">مرتجع</p>
          {items.map((i) => { const left = i.qty - (i.returned_qty || 0); return (
            <div key={i.id} className="flex items-center justify-between gap-3 text-sm"><span>{i.name_ar}{i.size ? ` · ${ageLabel(i.size, 'ar')}` : ''} <span className="text-muted">(متاح {fmtNum(left)})</span></span>
              <Input type="number" min={0} max={left} disabled={left < 1} value={ret.qty[i.id] || 0} onChange={(e) => { setPreview(null); setRet({ ...ret, qty: { ...ret.qty, [i.id]: Math.max(0, Math.min(left, Number(e.target.value) || 0)) } }); }} className="w-20" aria-label="الكمية" /></div>); })}
          <Input value={ret.reason} onChange={(e) => setRet({ ...ret, reason: e.target.value })} placeholder="سبب المرتجع" maxLength={300} />
          <Checkbox checked={ret.restock} onChange={(v) => { setPreview(null); setRet({ ...ret, restock: v }); }} label="رجّع الكمية للمخزون" />
          {preview && <p className="rounded-xl bg-fg/[0.04] p-3 text-sm font-medium">المبلغ المسترد: {fmtMoney(preview.refund)}</p>}
          <div className="flex gap-2">{preview ? <Button loading={busy} onClick={doReturn}>تأكيد المرتجع</Button> : <Button loading={busy} disabled={!Object.values(ret.qty).some((n) => n > 0)} onClick={previewReturn}>احسب المبلغ</Button>}<Button variant="outline" onClick={() => { setRet(null); setPreview(null); }}>إلغاء</Button></div>
        </div>
      ) : <Button size="sm" variant="outline" icon={Undo2} onClick={() => setRet({ qty: {}, reason: '', restock: true })}>سجّل مرتجع</Button>)}
      {o.status !== 'delivered' && (
        <div className="border-t border-line pt-3">
          {delSure ? (
            <div className="space-y-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              <p className="font-semibold">حذف الأوردر #{o.number} نهائيًا؟</p>
              <p className="text-xs">{o.status === 'cancelled' ? 'هيتمسح من النظام ومش هيرجع.' : 'الأوردر هيتلغي الأول (المخزون يرجع والشحن يتعدّل على باقي السلة) وبعدين يتمسح نهائي.'}</p>
              <div className="flex gap-2"><Button size="sm" variant="danger" loading={busy} onClick={() => run(async () => { await adminApi(`/orders/${o.id}`, { method: 'DELETE' }); toast({ title: 'اتحذف الأوردر' }); onChanged(); onClose?.(); })}>أيوه، احذف نهائي</Button><Button size="sm" variant="outline" onClick={() => setDelSure(false)}>لأ</Button></div>
            </div>
          ) : <Button size="sm" variant="outline" icon={Trash2} onClick={() => setDelSure(true)}>حذف الأوردر</Button>}
        </div>
      )}
    </div>
  );
}

function BlockCustomer({ o, blocked, reload, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const set = async (b) => {
    setBusy(true);
    try { await adminApi(`/customers/${encodeURIComponent(o.phone)}`, { method: 'PUT', body: { blocked: b, reason: b ? reason || undefined : '' } }); toast({ title: b ? 'العميل اتبلوك' : 'اتفك البلوك' }); setOpen(false); setReason(''); reload(); onChanged(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  if (blocked) return <div className="mt-3 flex flex-wrap items-center gap-2"><Badge tone="danger">🚫 العميل ده متبلوك</Badge><Button size="xs" variant="outline" loading={busy} onClick={() => set(false)}>فك البلوك</Button></div>;
  if (!open) return <div className="mt-3"><Button size="xs" variant="outline" onClick={() => setOpen(true)}>🚫 بلوك العميل</Button></div>;
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-line p-3">
      <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب البلوك (اختياري)" maxLength={200} />
      <p className="text-xs text-muted">الرقم ده مش هيقدر يعمل طلبات أو حجوزات أو يسجّل دخول. الطلبات الحالية مبتتأثرش.</p>
      <div className="flex gap-2"><Button size="xs" loading={busy} onClick={() => set(true)}>تأكيد البلوك</Button><Button size="xs" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button></div>
    </div>
  );
}

function adminNote(n) {
  if (n.startsWith('@note:')) return `ملاحظة فريق: ${n.slice(6).trim()}`;
  if (n.startsWith('@edit:')) return `الأدمن عدّل: ${n.slice(6).trim()}`;
  if (n.startsWith('@customer')) return `العميل${n.slice(9) ? `: ${n.slice(9).replace(/^[\s:]+/, '')}` : ''}`;
  if (n.startsWith('@admin return:')) return `الأدمن سجّل مرتجع (${n.slice(14)} ج)`;
  if (n.startsWith('@admin')) return `الأدمن${n.slice(6) ? `: ${n.slice(6).replace(/^[\s:]+/, '')}` : ''}`;
  return n;
}

/** Internal notes: only the Twist team sees them (not the customer, not the shop). */
function TeamNotes({ id, events, reload, onChanged }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const notes = (events || []).filter((e) => String(e.note || '').startsWith('@note: '));
  const add = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { await adminApi(`/orders/${id}/note`, { method: 'POST', body: { text: text.trim() } }); setText(''); reload(); onChanged?.(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
      <p className="mb-1 text-sm font-semibold">ملاحظات الفريق <span className="text-xs font-normal text-muted">(مش بتظهر للعميل ولا للمحل)</span></p>
      {notes.length > 0 && <ul className="mb-2 space-y-1.5 text-sm">{notes.map((e, i) => <li key={i} className="rounded-lg bg-white/70 px-3 py-2"><p>{String(e.note).slice(7)}</p><p className="mt-0.5 text-[11px] text-muted">{fmtDateTime(e.created_at)}</p></li>)}</ul>}
      <div className="flex gap-2"><Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="مثلاً: كلمت العميل، هيرد بكرة" maxLength={280} size="sm" className="flex-1" aria-label="ملاحظة جديدة" /><Button size="sm" loading={busy} disabled={!text.trim()} onClick={add}>أضف</Button></div>
    </div>
  );
}

function OrderSheet({ id, onClose, onChanged }) {
  const toast = useToast();
  const { data, error, reload } = useAdminApi(id ? `/orders/${id}` : '/status');
  const o = id ? data?.order : null;
  const [busy, setBusy] = useState(false);
  const setDelivery = async (delivery_by) => {
    setBusy(true);
    try { await adminApi(`/orders/${id}/delivery`, { method: 'PATCH', body: { delivery_by } }); toast({ title: 'اتحوّل لتوصيل Twist' }); reload(); onChanged(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const payout = async (paid) => {
    setBusy(true);
    try { await adminApi(`/orders/${id}/shop-payout`, { method: 'POST', body: { paid } }); toast({ title: paid ? 'اتسجّل إن المحل اتدفع له' : 'اتلغى تسجيل الدفع' }); reload(); onChanged?.(); } catch (x) { toast({ tone: 'error', title: x.message || 'مقدرتش أسجّل' }); }
    setBusy(false);
  };
  return (
    <Sheet open={!!id} onClose={onClose} title={o ? `طلب #${o.number}` : 'طلب'} side="end" size="lg">
      {error ? <ErrorState error={error} onRetry={reload} compact /> : !o ? <Skeleton className="my-4 h-64 w-full rounded-2xl" /> : (
        <div className="space-y-5 py-4">
          <div className="flex flex-wrap items-center gap-2"><StatusPill s={o.status} platform={o.delivery_by === 'platform'} />{o.delivery_by === 'platform' ? <Badge tone="info">🚚 توصيل Twist</Badge> : <Badge>توصيل المحل</Badge>}<span className="text-sm text-muted">{fmtDateTime(o.created_at)}</span></div>
          <div className="rounded-2xl border border-line p-4">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><StoreIcon className="h-4 w-4" />المحل (الاستلام)</p>
            <p className="font-medium">{o.store_name}</p><p className="text-sm text-muted">{o.store_address || '—'}</p>
            <div className="mt-2 flex gap-2">
              {o.store_phone && <Button size="xs" variant="outline" icon={Phone} href={`tel:${o.store_phone}`}>{o.store_phone}</Button>}
              {o.store_phone && <Button size="xs" variant="outline" icon={MessageCircle} href={waLink(o.store_phone, `بخصوص الطلب ${o.number}`)} target="_blank" rel="noreferrer">واتساب</Button>}
              {o.store_map && <Button size="xs" variant="outline" icon={MapPin} href={o.store_map} target="_blank" rel="noreferrer">الخريطة</Button>}
            </div>
          </div>
          <div className="rounded-2xl border border-line p-4">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4" />العميل (التسليم)</p>
            <p className="flex flex-wrap items-center gap-2 font-medium">{o.customer_name}<TrustBadge trust={data.trust} confirmed={data.buyer_confirmed} /></p>
            {data.trust && <p className={`mt-1 text-xs ${data.trust.level === 'red' ? 'font-semibold text-red-700' : 'text-muted'}`}>{trustText(data.trust)}{data.trust.level === 'red' && !data.buyer_confirmed && !['delivered', 'cancelled'].includes(o.status) ? ' — كلّمه وأكّد الطلب قبل ما المندوب يخرج' : ''}</p>}
            <p className="text-sm text-muted">{[o.address, o.city, o.governorate].filter(Boolean).join('، ')}</p>
            <div className="mt-2"><OrderCommentsView ar general={o.notes} stores={(data.storeNotes || []).map((n) => ({ name: n.store_name, text: n.note }))} /></div>
            <div className="mt-2 flex gap-2"><Button size="xs" variant="outline" icon={Phone} href={`tel:${o.phone}`}><span dir="ltr">{o.phone}</span></Button><Button size="xs" variant="outline" icon={MessageCircle} href={waLink(o.phone, `أهلاً ${o.customer_name}، بخصوص طلبك ${o.number} من ${o.store_name}`)} target="_blank" rel="noreferrer">واتساب</Button></div>
            <BlockCustomer o={o} blocked={!!data.customerBlocked} reload={reload} onChanged={onChanged} onClose={onClose} />
          </div>
          <NotifyOrderBox orderId={o.id} number={o.number} />
          <div className="rounded-2xl border border-line p-4">
            <p className="mb-2 text-sm font-semibold">المنتجات</p>
            <ul className="divide-y divide-line">{data.items.map((i, k) => <li key={k} className="flex items-start gap-3 py-3 text-sm">
              {i.image ? <ZoomImage media={i.image} alt={i.name_ar} ratio="4 / 5" sizes="64px" className="w-16 rounded-lg" /> : <span className="grid h-20 w-16 shrink-0 place-items-center rounded-lg bg-secondary text-[10px] text-muted">بدون صورة</span>}
              <div className="min-w-0 flex-1">
                <p className="font-medium leading-5">{i.name_ar}{i.is_gift ? ' 🎁' : ''}</p>
                <p className="mt-1 text-xs text-muted">{[i.color_name && `اللون: ${i.color_name}`, i.size && `المقاس: ${ageLabel(i.size, 'ar')}`, `الكمية: ${fmtNum(i.qty)}`].filter(Boolean).join(' · ')}</p>
                <p className="mt-0.5 text-xs text-muted">سعر القطعة: {fmtMoney(i.price)}</p>
                {i.returned_qty > 0 && <p className="mt-0.5 text-xs text-danger">مرتجع {fmtNum(i.returned_qty)}</p>}
                <MissingPiece item={i} name={i.name_ar} canReport={data.can_report_missing} send={(method) => adminApi(`/orders/${o.id}/items/${i.id}/missing`, { method, body: method === 'POST' ? {} : undefined })} onDone={() => { reload(); onChanged?.(); }} />
              </div>
              <span className="tabular shrink-0 font-semibold">{fmtMoney(i.price * i.qty)}</span>
            </li>)}</ul>
            <div className="mt-2 space-y-1.5 border-t border-line pt-2 text-sm">{o.discount > 0 && <div className="flex justify-between text-muted"><span>خصم</span><span>−{fmtMoney(o.discount)}</span></div>}{data.basket && <div className="flex justify-between text-muted"><span>منتجات هذا الأوردر</span><span>{fmtMoney((o.subtotal || 0) - (o.discount || 0))}</span></div>}{(() => {
              const shipFee = data.basket ? data.basket.shipping : (o.shipping || 0);
              const itemsTotal = data.basket ? data.basket.total - data.basket.shipping : (o.subtotal || 0) - (o.discount || 0);
              const pendingFee = ['pending', 'offered'].includes(o.delivery_fee_status) && !shipFee;
              const closed = ['delivered', 'cancelled'].includes(o.status);
              return <>
                <div className="flex justify-between font-semibold"><span>{data.basket ? `إجمالي منتجات السلة (${fmtNum(data.basket.count)} محلات) من العميل` : 'إجمالي المنتجات من العميل'}</span><span>{fmtMoney(itemsTotal)}</span></div>
                {closed || o.delivery_by === 'store' ? <div className="flex justify-between text-muted"><span>+ الشحن</span><span>{shipFee ? fmtMoney(shipFee) : 'مجاني'}</span></div> : <ShippingEditor orderId={o.id} fee={shipFee} pending={pendingFee} onSaved={() => { reload(); onChanged?.(); }} />}
                <div className="flex justify-between border-t border-line pt-1.5 text-base font-semibold"><span>المطلوب من العميل عند الاستلام</span><span>{fmtMoney(itemsTotal + shipFee)}</span></div>
                {pendingFee && <p className="text-xs leading-5 text-amber-700">الشحن لسه متحددش. كلّم العميل واضغط «حدّدها»، وبعدها ابعتله الأسعار لو حبيت.</p>}
                {!closed && <div className="pt-1"><SendPriceButton orderId={o.id} phone={o.phone} message={priceMessage({ name: o.customer_name, items: data.items, itemsTotal, shipFee, shops: data.basket ? data.basket.count : 1 })} /></div>}
              </>;
            })()}</div>
          </div>
          {data.payout && (
            <div className="rounded-2xl border border-line p-4">
              <p className="mb-2 text-sm font-semibold">حساب المحل</p>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-muted"><span>عمولة تويست ({data.payout.rate}%)</span><span>{fmtMoney(data.payout.commission)}</span></div>
                {data.payout.applies && <div className="flex justify-between font-semibold"><span>المستحق للمحل</span><span>{fmtMoney(data.payout.due)}</span></div>}
              </div>
              {!data.payout.applies ? <p className="mt-2 text-xs text-muted">استلام من المحل (حجز)، مفيش عمولة ولا دفع من تويست للأوردر ده.</p> : data.payout.paidAt ? (
                <div className="mt-3 space-y-2">
                  <p className="text-sm text-muted">اتدفع للمحل {fmtMoney(data.payout.paid)} · {fmtDateTime(data.payout.paidAt)}</p>
                  {data.payout.owedBack > 0 && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-sale">محتاج استرجاع {fmtMoney(data.payout.owedBack)} من المحل ({o.status === 'cancelled' ? 'الأوردر اتلغى' : 'في مرتجع'}).</p>}
                  <Button size="xs" variant="outline" loading={busy} onClick={() => payout(false)}>إلغاء تسجيل الدفع</Button>
                </div>
              ) : o.status !== 'cancelled' && <Button className="mt-3" size="sm" loading={busy} onClick={() => payout(true)}>اتدفع للمحل ({fmtMoney(data.payout.due)})</Button>}
            </div>
          )}
          <TeamNotes id={id} events={data.events} reload={reload} onChanged={onChanged} />
          <div><p className="mb-2 text-sm font-semibold">سجل الطلب</p>
            <ol className="space-y-2 text-sm">{data.events.map((e, i) => <li key={i} className="flex gap-2"><span className="text-muted">{fmtDateTime(e.created_at)}</span><span className="font-medium">{ORDER_STATUS_AR[e.status] || e.status}</span>{e.note && <span className="text-muted">{e.note === '@handoff' ? '— اتحوّل لتوصيلنا' : e.note === '@store_delivery' ? '— رجع لتوصيل المحل' : `— ${adminNote(e.note)}`}</span>}</li>)}</ol></div>
          <AdminControls key={`${o.id}-${o.status}`} o={o} items={data.items} reload={reload} onChanged={onChanged} />
          {o.delivery_group && o.delivery_by === 'platform' ? (
            <p className="rounded-xl bg-brand/5 p-3 text-sm font-medium text-brand">توصيل سلة Twist موحّد لكل المحلات، ومش ممكن تحويل جزء منها لتوصيل المحل.</p>
          ) : ['pending', 'confirmed', 'processing'].includes(o.status) && (
            o.delivery_by === 'platform'
              ? null // Twist delivers every order: there is no store-delivery to go back to
              : <Button icon={Truck} loading={busy} onClick={() => setDelivery('platform')}>خلّي Twist توصّله</Button>
          )}
        </div>
      )}
    </Sheet>
  );
}

export default function Orders() {
  const [status, setStatus] = useState('all');
  const [delivery, setDelivery] = useState('all');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(() => Number(new URLSearchParams(window.location.search).get('open')) || null); // ?open=<id>: a link straight to one order
  const toast = useToast();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [showAdv, setShowAdv] = useState(false);
  const [picked, setPicked] = useState([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkNote, setBulkNote] = useState('');
  const [bulkSure, setBulkSure] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkReason, setBulkReason] = useState('');
  const dq = useDebounced(term, 300);
  const path = `/orders?${new URLSearchParams({ status, delivery, q: dq, page, ...(from && { from }), ...(to && { to }), ...(min && { min }), ...(max && { max }) })}`;
  const { data, error, loading, reload } = useAdminApi(path);
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const c = data?.counts || {};
  const resetPick = () => { setPicked([]); setBulkSure(false); setBulkStatus(''); setBulkNote(''); };
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pageIds = (data?.items || []).map((o) => o.id);
  // late = still waiting for a next step for more than a day
  const lateIds = (data?.items || []).filter((o) => ['pending', 'confirmed', 'processing'].includes(o.status) && Date.now() - new Date(/T|Z$/.test(String(o.created_at)) ? o.created_at : `${String(o.created_at).replace(' ', 'T')}Z`).getTime() > 24 * 3600 * 1000).map((o) => o.id);
  const shownItems = (data?.items || []).filter((o) => showCancelled || status === 'cancelled' || o.status !== 'cancelled');
  const hiddenCancelled = (data?.items || []).length - shownItems.length;
  const groups = []; const seenGroup = new Map();
  for (const o of shownItems) {
    if (o.delivery_group && seenGroup.has(o.delivery_group)) { seenGroup.get(o.delivery_group).push(o); continue; }
    const g = [o]; groups.push(g); if (o.delivery_group) seenGroup.set(o.delivery_group, g);
  }
  const allPicked = pageIds.length > 0 && pageIds.every((id) => picked.includes(id));
  const refilter = (fn) => (v) => { fn(v); setPage(1); resetPick(); };
  const runBulk = async () => {
    setBulkBusy(true);
    try {
      const r = await adminApi('/orders/bulk', { method: 'POST', body: { ids: picked, status: bulkStatus, note: bulkNote || undefined, reason: bulkStatus === 'cancelled' ? bulkReason : undefined } });
      toast({ tone: r.failed.length ? 'error' : undefined, title: `اتغيّر ${fmtNum(r.done)} طلب${r.failed.length ? ` · فشل ${fmtNum(r.failed.length)}: ${r.failed[0].message || r.failed[0].code}` : ''}` });
      setPicked(r.failed.map((f) => f.id)); setBulkSure(false); setBulkStatus(''); setBulkNote(''); setBulkReason(''); reload();
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBulkBusy(false);
  };
  return (
    <div>
      <PageHeader title="الطلبات" subtitle="كل طلبات كل المحلات" />
      <section className="mb-5 rounded-2xl border border-brand/20 bg-brand/[0.04] p-4">
        <h2 className="mb-2 text-base font-bold">إزاي تستخدم الصفحة دي؟</h2>
        <ul className="grid gap-2 text-[13px] leading-6 text-muted sm:grid-cols-2 lg:grid-cols-5">
          <li><strong className="text-fg">١. اختار الحالة من فوق</strong> زي «جاهز / قيد التجهيز» أو «متأكد» عشان تشوف اللي محتاج متابعة بس.</li>
          <li><strong className="text-fg">٢. السلة الواحدة في كارت واحد.</strong> لو العميل طلب من أكتر من محل، أوردراته متجمعة تحت بعض وإجماليها فوق.</li>
          <li><strong className="text-fg">٣. اضغط على أي أوردر</strong> تشوف المنتجات بصورها، العنوان، السجل، وتغيّر الحالة أو تلغي أو تحذف أو ترجّع.</li>
          <li><strong className="text-fg">٤. الشحن بإيدك.</strong> افتح الأوردر واضغط «تعديل» جنب الشحن واكتب المبلغ بعد ما تكلم العميل (٠ = مجاني). المطلوب منه بيتحسب لوحده، ومفيش حاجة بتتبعتله من نفسها.</li>
          <li><strong className="text-fg">٥. ابعتله الأسعار لو حبيت.</strong> زرار «ابعت الأسعار واتساب» أو «ابعت إشعار» تحت المطلوب. الملغي مخفي، اضغط «اعرض الملغي» لو عايزه.</li>
        </ul>
        <p className="mt-2 text-xs text-muted">للتوصيل والمندوبين والدمج: روح صفحة «التوصيل». تبويب «⚠ محتاج متابعة» بيجمع: الشحن المعلّق، محاولة تسليم فاشلة، موعد متأخر، أوردر واقف من يوم.</p>
      </section>
      {data?.stats && (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['أوردرات النهارده', fmtNum(data.stats.todayOrders), null], ['فلوس متوقعة النهارده', fmtMoney(data.stats.todayCash), null], ['شحن لسه متحددش', fmtNum(data.stats.pendingShipping), data.stats.pendingShipping ? 'attention' : null], ['ملغي النهارده', fmtNum(data.stats.todayCancelled), null]].map(([label, value, jump]) => (
            <button key={label} type="button" disabled={!jump} onClick={() => jump && refilter(setStatus)(jump)} className={`rounded-2xl border p-3 text-start ${jump ? 'border-amber-300 bg-amber-50 hover:border-amber-400' : 'border-line bg-elevated'}`}><p className="text-xs text-muted">{label}</p><p className="mt-0.5 text-lg font-bold tabular">{value}</p></button>
          ))}
        </div>
      )}
      <div className="mb-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row"><SearchInput className="flex-1" value={term} onChange={(v) => { setTerm(v); setPage(1); }} placeholder="رقم الطلب أو اسم/تليفون العميل" />
          <Select value={delivery} onChange={(e) => { setDelivery(e.target.value); setPage(1); }} className="sm:w-48" aria-label="التوصيل"><option value="all">كل التوصيل</option><option value="platform">توصيل Twist</option><option value="store">توصيل المحل</option></Select></div>
        {status === 'all' && (hiddenCancelled > 0 || showCancelled) && <p className="text-xs text-muted">{showCancelled ? 'الملغي ظاهر.' : `${fmtNum(hiddenCancelled)} أوردر ملغي مخفي في الصفحة دي.`} <button type="button" className="font-semibold text-brand" onClick={() => setShowCancelled((v) => !v)}>{showCancelled ? 'إخفاء الملغي' : 'اعرض الملغي'}</button></p>}
        <FilterTabs value={status} onChange={(v) => { setStatus(v); setPage(1); resetPick(); }} options={[{ value: 'all', label: 'الكل', count: c.all }, { value: 'attention', label: '⚠ محتاج متابعة', count: c.attention || 0 }, ...Object.entries(ORDER_STATUS_AR).map(([v, label]) => ({ value: v, label, count: c[v] || 0 }))]} />
        <div><button type="button" onClick={() => setShowAdv((v) => !v)} className="text-sm font-semibold text-brand">{showAdv || from || to || min || max ? 'إخفاء فلاتر التاريخ والمبلغ' : 'فلاتر أكتر (تاريخ ومبلغ)'}</button>
          {(showAdv || from || to || min || max) && <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Input type="date" value={from} onChange={(e) => refilter(setFrom)(e.target.value)} aria-label="من تاريخ" />
          <Input type="date" value={to} onChange={(e) => refilter(setTo)(e.target.value)} aria-label="إلى تاريخ" />
          <Input type="number" min={0} value={min} onChange={(e) => refilter(setMin)(e.target.value)} placeholder="أقل مبلغ" />
          <Input type="number" min={0} value={max} onChange={(e) => refilter(setMax)(e.target.value)} placeholder="أعلى مبلغ" />
          </div>}
        </div>
      </div>
      {picked.length > 0 && (
        <div className="sticky top-[4.25rem] z-20 mb-3 space-y-1 rounded-xl border border-brand/40 bg-elevated/95 p-2 shadow-md backdrop-blur">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
            <span className="text-xs font-semibold">{fmtNum(picked.length)} طلب محدد</span>
            <Select value={bulkStatus} onChange={(e) => { setBulkStatus(e.target.value); setBulkSure(false); }} className="sm:w-44" aria-label="الحالة الجديدة"><option value="">غيّر الحالة لـ…</option>{Object.entries(ORDER_STATUS_AR).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
            <Input value={bulkNote} onChange={(e) => setBulkNote(e.target.value)} placeholder="ملاحظة / سبب (اختياري)" maxLength={250} className="flex-1" />
            {bulkStatus === 'cancelled' && <ReasonSelect value={bulkReason} onChange={setBulkReason} className="sm:w-56" />}
            {bulkStatus && (bulkStatus === 'cancelled' && !bulkSure ? <Button size="xs" variant="outline" disabled={!bulkReason} onClick={() => setBulkSure(true)}>إلغاء الطلبات…</Button> : <Button size="xs" loading={bulkBusy} onClick={runBulk}>{bulkStatus === 'cancelled' ? 'تأكيد الإلغاء (نهائي)' : 'نفّذ'}</Button>)}
            <Button size="xs" variant="outline" onClick={resetPick}>إلغاء التحديد</Button>
          </div>
          <p className="hidden text-[11px] text-muted sm:block">كل طلب بيتنفّذ لوحده: اللي مينفعش (ملغي أو متسلّم والمطلوب إلغاء) بيتسيب ويتعرض سببه.</p>
        </div>
      )}
      {loading && !data ? <Skeleton className="h-64 w-full rounded-2xl" /> : !data?.items.length ? <EmptyState title="مفيش طلبات" body="جرّب تغيّر الفلتر." /> : (
        <div className="overflow-hidden rounded-2xl border border-line bg-elevated">
          <div className="flex items-center justify-between gap-2 border-b border-line pe-3">
          <label className="flex items-center gap-3 px-4 py-2 text-sm text-muted"><input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? picked.filter((id) => !pageIds.includes(id)) : [...new Set([...picked, ...pageIds])])} className="h-4 w-4 accent-[rgb(var(--c-primary))]" />تحديد كل الصفحة</label>
            <button type="button" disabled={!lateIds.length} onClick={() => setPicked([...new Set([...picked, ...lateIds])])} className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs font-semibold hover:border-brand disabled:opacity-40">تحديد المتأخر ({fmtNum(lateIds.length)})</button>
          </div>
          <div className="divide-y divide-line">
            {groups.map((g) => {
              const first = g[0];
              const NEXT = { pending: ['processing', 'جهّزه'], confirmed: ['processing', 'جهّزه'], processing: ['shipped', 'خرج للتوصيل'], shipped: ['delivered', 'اتسلّم'] };
              const advance = async (o, to) => { try { await adminApi(`/orders/${o.id}/admin-status`, { method: 'PATCH', body: { status: to } }); toast({ title: `الحالة بقت: ${ORDER_STATUS_AR[to]}` }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); } };
              const row = (o, nested, withShip = true) => {
                const open = !['delivered', 'cancelled'].includes(o.status); const nx = NEXT[o.status];
                const feePending = o.delivery_by === 'platform' && o.delivery_fee_status === 'pending' && open;
                return (
                <div key={o.id} className="flex items-start"><input type="checkbox" checked={picked.includes(o.id)} onChange={() => toggle(o.id)} aria-label={`تحديد طلب ${o.number}`} className="ms-4 mt-5 h-4 w-4 shrink-0 accent-[rgb(var(--c-primary))]" />
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => setOpen(o.id)} className="flex w-full flex-col gap-2 px-4 py-3.5 text-start hover:bg-fg/[0.025] sm:flex-row sm:items-center sm:gap-4 sm:px-5">
                  <div className="min-w-0 flex-1"><p className="font-semibold">{nested ? <><span className="font-mono text-[13px]" dir="ltr">#{o.number}</span> · {o.store_name}</> : <><span dir="ltr">#{o.number}</span> · {o.customer_name}</>}</p><p className="truncate text-[13px] text-muted">{nested ? '' : `${o.store_name} · ${o.city || ''} · ${fmtDateTime(o.created_at)}`}</p></div>
                  <div className="flex items-center gap-2">{!nested && o.delivery_by === 'platform' && <Badge tone="info" size="sm">🚚 توصيلنا</Badge>}<StatusPill s={o.status} platform={o.delivery_by === 'platform'} /></div>
                  <span className="font-semibold tabular sm:w-28 sm:text-end">{fmtMoney(o.total)}</span>
                </button>
                    {(open || o.last_note || o.delivery_attempts > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3">
                        {open && <TrustBadge trust={o.trust} confirmed={o.buyer_confirmed} />}
                        {o.delivery_attempts > 0 && <Badge tone="danger" size="sm">محاولة تسليم فاشلة ×{fmtNum(o.delivery_attempts)}</Badge>}
                        {open && o.expected_delivery && o.expected_delivery < new Date().toISOString().slice(0, 10) && <Badge tone="warning" size="sm">موعد متأخر</Badge>}
                        {o.last_note && <span className="max-w-full truncate rounded-full bg-amber-100 px-2.5 py-1 text-xs text-amber-900" title={o.last_note}>📝 {o.last_note}{o.note_count > 1 ? ` (+${fmtNum(o.note_count - 1)})` : ''}</span>}
                        {open && o.delivery_by === 'platform' && nx && <Button size="xs" variant="outline" onClick={() => advance(o, nx[0])}>{nx[1]}</Button>}
                        {open && o.phone && <Button size="xs" variant="outline" icon={MessageCircle} href={waLink(o.phone, `أهلاً ${o.customer_name}، معاك فريق Twist بخصوص طلبك #${o.number}.`)} target="_blank">واتساب</Button>}
                        {feePending && withShip && <div className="w-full sm:w-auto sm:min-w-[20rem]" onClick={(e) => e.stopPropagation()}><ShippingEditor orderId={o.id} fee={o.shipping || 0} pending onSaved={reload} /></div>}
                      </div>
                    )}
                  </div>
                </div>
                );
              };
              if (g.length === 1) return <div key={first.id}>{row(first, false)}</div>;
              return (
                <div key={first.delivery_group} className="bg-fg/[0.015]">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
                    <p className="text-sm font-bold">سلة من {fmtNum(g.length)} محلات · {first.customer_name} <span className="font-normal text-muted">· {first.city || ''} · {fmtDateTime(first.created_at)}</span></p>
                    <p className="text-sm font-bold tabular text-brand">الإجمالي {fmtMoney(g.reduce((a, x) => a + (x.total || 0), 0))}</p>
                  </div>
                  <div className="ms-4 border-s-2 border-brand/30 divide-y divide-line">{g.map((o, k) => row(o, true, k === 0))}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <Pagination page={data?.page || 1} pages={data?.pages || 1} onChange={setPage} />
      <OrderSheet id={open} onClose={() => setOpen(null)} onChanged={reload} />
    </div>
  );
}
