import { useState } from 'react';
import { Bell, Send } from 'lucide-react';
import Button from '../ui/Button.jsx';
import { Input, Textarea } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { adminApi, useAdminApi } from '../../pages/admin/adminApi.js';

/** Orders page / deliveries: send an alert about THIS order to the customer, the shop, or both. */
export default function NotifyOrderBox({ orderId, number }) {
  const toast = useToast();
  const tpl = useAdminApi('/notify/templates');
  const [to, setTo] = useState('customer');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const list = tpl.data ? (to === 'store' ? tpl.data.orderStore : tpl.data.orderCustomer) : [];
  const fill = (t) => String(t || '').replaceAll('{number}', number);
  const send = async () => {
    setBusy(true);
    try {
      await adminApi(`/orders/${orderId}/notify`, { method: 'POST', body: { to, title, body } });
      toast({ title: to === 'customer' ? 'اتبعت للعميل' : to === 'store' ? 'اتبعت للمحل' : 'اتبعت للعميل والمحل', tone: 'success' });
      setTitle(''); setBody('');
    } catch (x) { toast({ title: x?.message || 'حصل خطأ', tone: 'error' }); }
    setBusy(false);
  };
  return (
    <div className="rounded-2xl border border-line p-4">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Bell className="h-4 w-4" />ابعت إشعار عن الطلب ده</p>
      <div className="mb-2 flex gap-2">
        {[['customer', 'للعميل'], ['store', 'للمحل'], ['both', 'للاتنين']].map(([v, l]) => (
          <button key={v} type="button" onClick={() => setTo(v)} className={`rounded-full border px-3 py-1 text-sm ${to === v ? 'border-brand bg-brand/5 font-semibold' : 'border-line'}`}>{l}</button>
        ))}
      </div>
      <div className="mb-2 flex flex-wrap gap-2">
        {list.map((t) => <button key={t.id} type="button" onClick={() => { setTitle(fill(t.title)); setBody(fill(t.body)); }} className="rounded-full border border-line px-2.5 py-1 text-[13px] hover:border-brand">{t.icon} {t.name}</button>)}
      </div>
      <Input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="العنوان" className="mb-2" />
      <Textarea rows={2} value={body} maxLength={240} onChange={(e) => setBody(e.target.value)} placeholder="الرسالة" />
      <div className="mt-2"><Button size="sm" icon={Send} loading={busy} disabled={title.trim().length < 2 || body.trim().length < 2} onClick={send}>ابعت</Button></div>
    </div>
  );
}
