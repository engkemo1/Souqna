import { MessageCircle } from 'lucide-react';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import ShippingEditor from './ShippingEditor.jsx';
import { fmtNum, waLink } from '../../pages/admin/adminApi.js';

/** Under an order row in the admin list: what needs attention + one-tap actions (next step, WhatsApp, set shipping). */
export default function OrderQuickBar({ o, next, onAdvance, withShip = true, onSaved }) {
  const open = !['delivered', 'cancelled'].includes(o.status);
  const feePending = o.delivery_by === 'platform' && o.delivery_fee_status === 'pending' && open;
  const late = open && o.expected_delivery && o.expected_delivery < new Date().toISOString().slice(0, 10);
  if (!open && !o.last_note && !(o.delivery_attempts > 0)) return null;
  const hasButtons = open && ((o.delivery_by === 'platform' && next) || o.phone);
  return (
    <div className="space-y-2 px-4 pb-3">
      {hasButtons && (
        <div className="flex flex-wrap gap-2">
          {open && o.delivery_by === 'platform' && next && <Button size="sm" variant="outline" onClick={() => onAdvance(o, next[0])}>{next[1]}</Button>}
          {open && o.phone && <Button size="sm" variant="outline" icon={MessageCircle} href={waLink(o.phone, `أهلاً ${o.customer_name}، معاك فريق Twist بخصوص طلبك #${o.number}.`)} target="_blank">واتساب</Button>}
        </div>
      )}
      {(o.delivery_attempts > 0 || late) && (
        <div className="flex flex-wrap gap-1.5">
          {o.delivery_attempts > 0 && <Badge tone="danger" size="sm">محاولة تسليم فاشلة ×{fmtNum(o.delivery_attempts)}</Badge>}
          {late && <Badge tone="warning" size="sm">موعد متأخر</Badge>}
        </div>
      )}
      {o.last_note && <p className="line-clamp-2 rounded-lg bg-amber-100 px-3 py-1.5 text-xs leading-5 text-amber-900">📝 {o.last_note}{o.note_count > 1 ? ` (+${fmtNum(o.note_count - 1)} ملاحظات)` : ''}</p>}
      {feePending && withShip && <div onClick={(e) => e.stopPropagation()}><ShippingEditor orderId={o.id} fee={o.shipping || 0} pending onSaved={onSaved} /></div>}
    </div>
  );
}
