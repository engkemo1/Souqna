import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck, PhoneCall, MessageCircle, Check, X } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Field.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { digits } from './CustomRequests.jsx';
import { adminApi, useAdminApi, fmtMoney, fmtNum, waLink } from './adminApi.js';

const waited = (at) => { const m = Math.max(0, Math.round((Date.now() - new Date(`${String(at).replace(' ', 'T').replace(/Z$/, '')}Z`)) / 60000)); return m < 60 ? `${m} دقيقة` : m < 2880 ? `${Math.round(m / 60)} ساعة` : `${Math.round(m / 1440)} يوم`; };
const text = (o, place, fee) => [`أهلاً ${String(o.customer_name || '').split(' ')[0]}، معاك Twist بخصوص طلبك ${o.number} (${o.pieces}).`,
  fee === '' ? `بنوصّل لحد ${place}، وعاوزين نتفق معاك على الشحن.` : Number(fee) ? `الشحن لحد ${place}: ${fee} ج.م، والإجمالي عند الاستلام ${o.items_total + Number(fee)} ج.م.` : `الشحن لحد ${place} مجاني، والإجمالي عند الاستلام ${o.items_total} ج.م.`,
  'نبعتهولك؟ ولو مش مناسب ليك نلغيه من غير أي مصاريف.'].join('\n');

function Row({ o, onDone }) {
  const toast = useToast(); const { t } = useI18n();
  const [fee, setFee] = useState(o.lastFee ? String(o.lastFee) : ''); const [busy, setBusy] = useState(''); const [sure, setSure] = useState(false);
  const gov = t(`gov.${o.governorate}`); const place = [o.city, gov.startsWith('gov.') ? o.governorate : gov].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join('، ');
  const late = Date.now() - new Date(`${String(o.created_at).replace(' ', 'T').replace(/Z$/, '')}Z`) > 3 * 3600e3;
  const run = async (key, path, method, body, done) => { setBusy(key); try { await adminApi(`/orders/${o.id}/${path}`, { method, body }); toast({ title: done }); onDone(); } catch (e) { toast({ tone: 'error', title: e.message }); } setBusy(''); };
  return (
    <li className={`rounded-2xl border p-3.5 ${late ? 'border-[#F8620A]' : 'border-line'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="font-bold">{o.customer_name} · {place}</p><p className="mt-0.5 truncate text-[13px] text-muted" title={o.pieces}>{o.pieces}</p>
          <p className="mt-0.5 text-[13px]"><Link to={`/admin/orders?open=${o.id}`} className="font-semibold text-[#B03A00] hover:underline" dir="ltr">#{o.number}</Link> · <span className={late ? 'font-bold text-[#B03A00]' : 'text-muted'}>مستني من {waited(o.created_at)}</span></p></div>
        <p className="shrink-0 font-bold tabular">{fmtMoney(o.items_total)}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input inputMode="numeric" suffix="ج.م" value={fee} onChange={(e) => setFee(digits(e.target.value).slice(0, 4))} placeholder="سعر الشحن" aria-label={`سعر الشحن لـ ${o.customer_name}`} size="sm" className="w-36" />
        <Button size="sm" icon={PhoneCall} href={`tel:${o.phone}`}>كلّمه</Button>
        <Button size="sm" variant="outline" icon={MessageCircle} href={waLink(o.phone, text(o, place, fee))} target="_blank" rel="noreferrer">{fee === '' ? 'واتساب' : 'ابعت السعر واتساب'}</Button>
      </div>
      {sure ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2.5 text-sm"><span className="font-semibold text-red-800">الطلب هيتلغي كله ومش هيرجع.</span><Button size="sm" variant="danger" loading={busy === 'no'} onClick={() => run('no', 'shipping-refused', 'POST', {}, 'اتلغى من غير مصاريف')}>الغيه</Button><Button size="sm" variant="ghost" onClick={() => setSure(false)}>رجوع</Button></div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="secondary" icon={Check} disabled={fee === ''} loading={busy === 'yes'} onClick={() => run('yes', 'shipping', 'PATCH', { fee: Number(fee) }, 'اتسجّل السعر، والطلب يكمّل')}>العميل وافق</Button><Button size="sm" variant="ghost" icon={X} onClick={() => setSure(true)}>مش مناسب له</Button></div>
      )}
      {o.lastFee && <p className="mt-2 text-[13px] text-muted">آخر سعر اتفقت عليه في {gov}: {fmtMoney(o.lastFee)}</p>}
    </li>
  );
}

/** The shopper outside the price sheet was told «هنكلمك بسعر الشحن قبل ما نبعته»: this is that call list. Shown only while somebody is waiting. */
export default function ShippingHome() {
  const { data, reload } = useAdminApi('/orders/waiting-shipping', { every: 60000 }); const [all, setAll] = useState(false);
  if (!data?.total) return null;
  const items = all ? data.items : data.items.slice(0, 3);
  return (
    <Panel className="mb-4" title={<span className="inline-flex items-center gap-2"><Truck className="h-4 w-4 text-brand" />مستنيين سعر الشحن</span>} subtitle={`${fmtNum(data.total)} طلب بـ ${fmtMoney(data.value)}. وعدناهم نكلمهم بالسعر، وكل ما تتأخر يغيّروا رأيهم.`}>
      <ul className="space-y-3">{items.map((o) => <Row key={o.id} o={o} onDone={reload} />)}</ul>
      {!all && data.items.length > 3 && <button type="button" onClick={() => setAll(true)} className="mt-3 h-11 w-full rounded-xl border border-line text-sm font-bold hover:bg-fg/[0.04]">اعرض الكل ({fmtNum(data.total)})</button>}
    </Panel>
  );
}
