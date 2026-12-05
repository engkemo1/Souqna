import { useState } from 'react';
import { Pencil, Check, X, MessageCircle, Bell } from 'lucide-react';
import Button from '../ui/Button.jsx';
import { Input } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { adminApi, fmtMoney, waLink } from '../../pages/admin/adminApi.js';

/** The price message the team can send the customer on WhatsApp (never sent automatically). */
export function priceMessage({ name, items = [], itemsTotal = 0, shipFee = 0, shops = 1 }) {
  const money = (n) => `${Math.round(n || 0)} ج`;
  const lines = shops > 1 || !items.length ? [`طلبك من ${shops} محلات`] : items.map((i) => `• ${i.name_ar}${i.color_name ? ` (${i.color_name})` : ''}${i.size ? ` - مقاس ${i.size}` : ''} × ${i.qty} = ${money(i.price * i.qty)}`);
  return [`أهلاً ${name || ''} 👋`, 'معاك فريق Twist بخصوص طلبك:', '', ...lines, '', `إجمالي المنتجات: ${money(itemsTotal)}`, `مصاريف الشحن: ${shipFee ? money(shipFee) : 'مجاني'}`, `المطلوب عند الاستلام: ${money(itemsTotal + shipFee)}`, '', 'التوصيل خلال يوم بإذن الله. لو في أي تعديل قولنا 🙏'].join('\n');
}

/** The customer's shipping line, editable by the admin: one fee for the whole basket, saved straight away (the customer is told). */
export default function ShippingEditor({ orderId, fee = 0, pending = false, onSaved, label = 'مصاريف الشحن', phone, message }) {
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const open = () => { setVal(fee ? String(fee) : ''); setEdit(true); };
  const save = async () => {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n) || n < 0 || n > 5000 || val === '') { toast({ tone: 'error', title: 'اكتب مبلغ صحيح (من 0 لـ 5000). اكتب 0 لو التوصيل مجاني.' }); return; }
    setBusy(true);
    try { await adminApi(`/orders/${orderId}/shipping`, { method: 'PATCH', body: { fee: n } }); toast({ title: n ? `مصاريف الشحن بقت ${n} ج` : 'التوصيل بقى مجاني' }); setEdit(false); onSaved?.(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  if (edit) {
    return (
      <div className="rounded-lg bg-amber-50 px-3 py-2.5">
        <p className="mb-1.5 text-xs font-semibold text-amber-900">{label} (للسلة كلها، مرة واحدة)</p>
        <div className="flex items-center gap-2">
          <Input inputMode="numeric" suffix="ج.م" autoFocus value={val} onChange={(e) => setVal(e.target.value.replace(/[^\d]/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} size="sm" className="flex-1" aria-label={label} />
          <Button size="sm" icon={Check} loading={busy} onClick={save}>حفظ</Button>
          <Button size="sm" variant="ghost" icon={X} onClick={() => setEdit(false)} aria-label="إلغاء" />
        </div>
        <p className="mt-1.5 text-[12px] leading-5 text-amber-900/80">بيتحفظ من غير ما العميل يتبلّغ. بعد الحفظ تقدر تبعتله الأسعار واتساب أو إشعار.</p>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 text-muted">
      <span>+ {label}</span>
      <span className="flex items-center gap-2">
        <span className={pending && !fee ? 'text-xs font-semibold text-amber-700' : 'font-medium text-fg'}>{fee ? fmtMoney(fee) : pending ? 'لسه متحددتش' : 'مجاني'}</span>
        <Button size="xs" variant="outline" icon={Pencil} onClick={open}>{pending && !fee ? 'حدّدها' : 'تعديل'}</Button>
      </span>
    </div>
  );
}

/** Two optional buttons (nothing is sent by itself): WhatsApp with the products, shipping and total, and a phone notification. */
export function SendPriceButton({ orderId, phone, message }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const push = async () => {
    setBusy(true);
    try { const r = await adminApi(`/orders/${orderId}/notify-price`, { method: 'POST', body: {} }); toast({ title: r.sent ? 'اتبعت إشعار للعميل' : 'مفيش جهاز مسجّل للإشعارات' }); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {phone && message && <Button size="sm" variant="outline" icon={MessageCircle} href={waLink(phone, message)} target="_blank">ابعت الأسعار واتساب</Button>}
      <Button size="sm" variant="outline" icon={Bell} loading={busy} onClick={push}>ابعت إشعار</Button>
    </div>
  );
}
