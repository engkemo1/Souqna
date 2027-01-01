import { giftOf } from '../../lib/giftNote.js';
import { useState } from 'react';
import { ATTEMPT_REASONS } from '../../lib/orderReasons.js';
import DeleteButton from './DeleteButton.jsx';
import { Phone, MessageCircle, MapPin, PackageCheck, PackageOpen, Banknote, Bike } from 'lucide-react';
import { PageHeader, KpiCard } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import { Field, Input, Select } from '../../components/ui/Field.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { usePicker, PickAll, PickBar, PickBox } from '../../components/dash/Picker.jsx';
import { adminApi, useAdminApi, fmtMoney, fmtNum, fmtDateTime, ORDER_STATUS_AR, waLink } from './adminApi.js';
import SmartImage from '../../components/ui/SmartImage.jsx';
import ZoomImage from '../../components/admin/ZoomImage.jsx';
import ShippingEditor, { SendPriceButton, priceMessage } from '../../components/admin/ShippingEditor.jsx';

const GROUPS = [
  { key: 'processing', title: 'جاهز للاستلام من المحل', hint: 'روح استلمه' },
  { key: 'shipped', title: 'معانا في الطريق للعميل', hint: 'سلّم وحصّل الكاش' },
  { key: 'confirmed', title: 'المحل بيجهزه', hint: 'لسه مش جاهز' },
  { key: 'pending', title: 'جديد — المحل لسه مأكدش', hint: '' },
];

export default function Deliveries() {
  const { data, error, loading, reload } = useAdminApi('/deliveries', { every: 30000 });
  const { data: peopleData } = useAdminApi('/delivery-people');
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [runDraft, setRunDraft] = useState({});
  const [etaEdit, setEtaEdit] = useState(null);
  const [fCity, setFCity] = useState('');
  const [fPerson, setFPerson] = useState('');
  const [failEdit, setFailEdit] = useState(null);
  const act = async (o, status) => {
    setBusy(o.id);
    try { await adminApi(`/orders/${o.id}/status`, { method: 'PATCH', body: { status } }); toast({ title: status === 'shipped' ? 'تم الاستلام من المحل' : 'تم التسليم ✅' }); reload(); } catch (x) { toast({ tone: 'error', title: x.code === 'try_size_pending' ? 'سجّل الأول اللي الزبون أخده من المقاسين' : x.message }); }
    setBusy(null);
  };
  const settleTry = async (o, keep) => {
    setBusy(`try:${o.id}`);
    try { await adminApi(`/orders/${o.id}/try-size`, { method: 'POST', body: { keep } }); toast({ title: keep === 'none' ? 'اتسجل: الزبون رجّع المقاسين (التوصيل بس)' : 'اتسجل المقاس اللي الزبون أخده' }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  const setSponsorCollected = async (o, collected) => {
    setBusy(`sponsor:${o.id}`);
    try { await adminApi(`/orders/${o.id}/delivery-sponsor`, { method: 'PATCH', body: { collected } }); toast({ title: collected ? 'اتسجل تحصيل مساهمة المحل' : 'اتسجل إن المساهمة لسه متحصلتش' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  const unmerge = async (o) => {
    setBusy(`un:${o.id}`);
    try { await adminApi(`/orders/${o.id}/unmerge`, { method: 'POST', body: {} }); toast({ title: 'اتفك الدمج. الأوردر رجع زي ما كان.' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.code === 'order_not_mergeable' ? 'المندوب استلم الأوردر، مينفعش يتفك' : x.message }); }
    setBusy(null);
  };
  const saveEta = async (o, date) => {
    setBusy(`eta:${o.id}`);
    try { await adminApi(`/orders/${o.id}/eta`, { method: 'PATCH', body: { date: date || null, note: etaEdit?.note || undefined } }); toast({ title: date ? 'اتغيّر موعد التوصيل والعميل اتبلّغ' : 'رجع الموعد العادي' }); setEtaEdit(null); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  const markFailed = async (o) => {
    setBusy(`fail:${o.id}`);
    try { await adminApi(`/orders/${o.id}/attempt-failed`, { method: 'POST', body: { code: failEdit?.reason || undefined } }); toast({ title: 'اتسجّلت محاولة فاشلة، والأوردر رجع لـ «جاهز» لجولة تانية' }); setFailEdit(null); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  const toggleShopPaid = async (o) => {
    setBusy(`paid:${o.id}`);
    try { await adminApi(`/orders/${o.id}/shop-payout`, { method: 'POST', body: { paid: !o.shop_paid } }); toast({ title: o.shop_paid ? 'اتلغى تسجيل الدفع للمحل' : 'اتسجّل إن المحل اتدفع له' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  const eventText = (e) => {
    const n = String(e.note || '');
    const extra = n.startsWith('@admin: merged {') ? 'اتدمج مع أوردرات تانية' : n.startsWith('@admin: unmerged') ? 'اتفك الدمج' : n.startsWith('@admin: delivery delayed') ? n.replace('@admin: delivery delayed to ', 'موعد التوصيل اتأجل لـ ') : n.startsWith('@admin: delivery date back') ? 'رجع الموعد العادي' : n.startsWith('@admin') ? n.replace(/^@admin:?\s*/, '') : n.startsWith('@customer') ? 'العميل' + n.slice(9) : '';
    return `${ORDER_STATUS_AR[e.status] || e.status}${extra ? ` · ${extra}` : ''}`;
  };
  const runKey = (o) => o.delivery_route_id || o.delivery_group || `order:${o.id}`;
  const saveRun = async (o) => {
    const key = runKey(o); const draft = runDraft[key] || {};
    const modeChanged = Boolean(draft.mode && draft.mode !== (o.delivery_mode || 'pooled'));
    setBusy(`run:${key}`);
    try {
      await adminApi('/delivery-runs', { method: 'PATCH', body: {
        orderId: o.id,
        deliveryMode: modeChanged ? draft.mode : undefined,
        courierCost: draft.cost === undefined ? (modeChanged ? null : o.delivery_courier_cost) : (draft.cost === '' ? null : Number(draft.cost)),
        deliveryPersonId: draft.person === undefined ? (modeChanged ? null : (o.delivery_person_id || null)) : (draft.person ? Number(draft.person) : null),
        customerFee: draft.fee === '' || draft.fee == null ? undefined : Number(draft.fee),
      } });
      toast({ title: 'تم تسجيل حساب الرحلة' }); reload();
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  const cancelRejected = async (o) => {
    setBusy(`cancel:${o.delivery_group}`);
    try { await adminApi('/delivery-runs/cancel-rejected', { method: 'POST', body: { orderId: o.id } }); toast({ title: 'تم إلغاء السلة وإرجاع المنتجات للمخزون' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(null);
  };
  // Short courier brief: what to pay each shop, where the shop is, where the customer is, and what to collect (delivery fee already inside it).
  // Never mentions discounts or commission: "shop_due" is already the shop's net.
  const plain = (n) => `${Math.round(n || 0)} ج`;
  const courierMessage = (o, personName) => {
    const route = orders.filter((x) => x.delivery_route_id === runKey(o));
    const list = route.length ? route : [o];
    const shops = list.map((x, i) => `${i + 1}) ${x.store_name}${x.store_branch ? ` (${x.store_branch})` : ''} — أوردر #${x.number}\n📍 ${x.store_address || 'العنوان غير مسجل'}${x.store_map ? `\n🗺 ${x.store_map}` : ''}\n💰 تدفع للمحل: ${plain(x.shop_due)}`).join('\n\n');
    const payTotal = list.reduce((s, x) => s + (x.shop_due || 0), 0);
    const collectionLead = !o.delivery_group || o.delivery_mode !== 'split' || runKey(o) === o.delivery_collection_route_id;
    const amount = o.delivery_mode === 'split' ? (collectionLead ? o.delivery_group_total : 0) : (o.delivery_group_total ?? o.total);
    const collect = o.delivery_mode === 'split' && !collectionLead
      ? '💵 ماتاخدش فلوس من العميل، مندوب المسار التاني هو اللي بيحصّل.'
      : `💵 تاخد من العميل: ${plain(amount)}`;
    const gift = giftOf(o.notes);
    return [
      `أهلاً ${personName || ''} 👋`,
      `عندك ${list.length > 1 ? `${list.length} أوردرات` : 'أوردر'} من Twist`,
      '',
      '📦 تستلم من:',
      shops,
      ...(list.length > 1 ? ['', `إجمالي اللي تدفعه للمحلات: ${plain(payTotal)}`] : []),
      '',
      '🏠 تسلّم لـ:',
      gift?.phone ? `${gift.to || 'المستلم'} — ${gift.phone}` : `${o.customer_name} — ${o.phone}`,
      `📍 ${[o.address, o.city, o.governorate].filter(Boolean).join('، ')}`,
      gift?.phone ? `🎁 هدية: ماتاخدش أي فلوس من اللي بيستلم، وماتقولوش السعر.\n💵 الحساب (${plain(amount)}) مع صاحب الطلب: ${o.customer_name} — ${o.phone}` : collect,
      ...(gift && !gift.phone ? ['🎁 هدية: من غير فاتورة ولا سعر جوه الكيس.'] : []),
      '',
      'من فضلك أكد استلام المهمة.',
    ].join('\n');
  };
  const orders = data?.orders || [];
  const sum = (st) => orders.filter((o) => o.status === st).reduce((s, o) => s + o.total, 0);
  const ageHours = (o) => { const v = o.handoff_at || o.created_at; const d = new Date(String(v || '').includes('T') ? v : `${String(v || '').replace(' ', 'T')}Z`); return Number.isNaN(d.getTime()) ? 0 : (Date.now() - d.getTime()) / 3600e3; };
  const lateLimit = { pending: 24, confirmed: 12, processing: 3, shipped: 6 };
  const isLate = (o) => ageHours(o) > (lateLimit[o.status] || 24);
  const cities = [...new Set(orders.map((o) => o.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  const visible = orders.filter((o) => (!fCity || o.city === fCity) && (!fPerson || String(o.delivery_person_id || 0) === fPerson))
    .sort((a, b) => Number(isLate(b)) - Number(isLate(a)) || String(a.city || '').localeCompare(String(b.city || ''), 'ar') || a.id - b.id);
  // --- the selection: a courier for many orders at once, then «استلمناه» and «تم التسليم» for the whole round
  const canPickUp = (o) => o.status === 'processing' && (!o.delivery_group || (o.delivery_route_ready_count === o.delivery_route_count && o.delivery_fee_status === 'confirmed'));
  const canHandOver = (o) => o.status === 'shipped' && !(o.try_sizes && !o.try_sizes.outcome) && (!o.delivery_group || (o.delivery_mode === 'split' ? runKey(o) === o.delivery_collection_route_id && o.delivery_group_all_shipped : o.delivery_route_shipped_count === o.delivery_route_count));
  const shownOrder = GROUPS.flatMap((g) => visible.filter((o) => o.status === g.key));
  const pick = usePicker(shownOrder);
  const step = (status) => (o) => adminApi(`/orders/${o.id}/status`, { method: 'PATCH', body: { status } });
  const cashOf = (list) => { const seen = new Set(); return list.reduce((a, o) => { const k = o.delivery_group || `o${o.id}`; if (seen.has(k)) return a; seen.add(k); return a + ((o.delivery_group ? o.delivery_group_total : o.total) || 0); }, 0); };
  const bulk = [
    { key: 'courier', label: 'اختار مندوب', icon: Bike, variant: 'primary', group: runKey, done: 'اتحدد المندوب',
      ask: { title: 'مين هيوصّلهم؟', empty: 'مفيش مناديب شغّالين. ضيف مندوب الأول.', options: (peopleData?.items || []).filter((x) => x.active).map((x) => [x.id, x.name]) },
      run: (o, id) => adminApi('/delivery-runs', { method: 'PATCH', body: { orderId: o.id, courierCost: o.delivery_courier_cost ?? null, deliveryPersonId: Number(id) } }) },
    { key: 'next', label: 'استلمناهم من المحل', icon: PackageOpen, only: canPickUp, group: runKey, confirm: 'الأوردرات هتنتقل لـ «في الطريق» والعملاء هيتبلّغوا.', run: step('shipped'), done: 'بقوا في الطريق' },
    { key: 'done', label: 'تم التسليم', only: canHandOver, group: (o) => o.delivery_group || runKey(o), confirm: (list) => `ده بيأكد إن المندوب سلّم وحصّل ${fmtMoney(cashOf(list))} من العملاء.`, run: step('delivered'), done: 'اتسلّموا' },
    { key: 'merge', label: 'دمج في توصيلة واحدة (نفس العميل)', together: true, min: 2, only: (o) => ['pending', 'confirmed', 'processing'].includes(o.status),
      confirm: 'هيبقوا مندوب واحد وشحن واحد وتحصيل واحد من العميل. حدّد رسوم الشحن للتوصيلة الجديدة بعد الدمج.',
      explain: (x) => (x.code === 'different_customers' ? 'الأوردرات دي لعملاء مختلفين' : x.code === 'order_not_mergeable' ? 'في أوردر المندوب استلمه خلاص، مينفعش يتدمج' : ''),
      run: (list) => adminApi('/orders/merge', { method: 'POST', body: { ids: list.map((o) => o.id) } }), done: 'اتدمجوا' },
  ];
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  // today's round per courier: what to pay the shops, what to collect, one WhatsApp with everything
  const live = orders.filter((o) => ['processing', 'shipped'].includes(o.status));
  const rounds = [...new Set(live.map((o) => o.delivery_person_id || 0))].map((pid) => {
    const mine = live.filter((o) => (o.delivery_person_id || 0) === pid);
    const runs = []; const seenRun = new Set(); const seenGroup = new Set();
    let collect = 0;
    for (const o of mine) {
      if (!seenRun.has(runKey(o))) { seenRun.add(runKey(o)); runs.push(o); }
      const gk = o.delivery_group || `o${o.id}`;
      if (!seenGroup.has(gk) && o.status === 'shipped') { seenGroup.add(gk); collect += o.delivery_group ? (o.delivery_group_total || 0) : o.total; }
    }
    const person = (peopleData?.items || []).find((x) => x.id === pid);
    return { pid, name: person?.name || o0name(mine), person, count: mine.length, shops: new Set(mine.map((x) => x.store_name)).size,
      pay: mine.filter((x) => x.status === 'processing').reduce((a, x) => a + (x.shop_due || 0), 0), collect, runs, mine };
  });
  function o0name(list) { return list.find((x) => x.delivery_person_name)?.delivery_person_name || null; }
  // One printable page per courier: every run's brief (shops, addresses, amounts) so the courier carries a paper.
  const printSheet = (rd) => {
    const w = window.open('', '_blank'); if (!w) { toast({ tone: 'error', title: 'المتصفح منع النافذة. اسمح بالنوافذ المنبثقة وجرّب تاني.' }); return; }
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const day = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>ورقة ${esc(rd.name || 'المندوب')}</title><style>body{font-family:Tahoma,Arial,sans-serif;margin:24px;color:#111}h1{font-size:20px;margin:0 0 4px}p.d{color:#555;margin:0 0 16px}.b{border:1px solid #999;border-radius:8px;padding:12px;margin:0 0 12px;white-space:pre-wrap;line-height:1.8;font-size:14px;page-break-inside:avoid}.t{margin-top:16px;font-weight:bold;font-size:15px}@media print{button{display:none}}</style></head><body><button onclick="window.print()" style="margin-bottom:12px;padding:8px 16px">اطبع</button><h1>ورقة المندوب: ${esc(rd.name || '—')}</h1><p class="d">${esc(day)} · ${rd.runs.length} مشوار</p>${rd.runs.map((o) => `<div class="b">${esc(courierMessage(o, rd.name))}</div>`).join('')}<p class="t">هيدفع للمحلات: ${esc(plain(rd.pay))} · هيحصّل من العملاء: ${esc(plain(rd.collect))}</p></body></html>`);
    w.document.close();
  };
  // The whole round as one Google Maps route: pickups first, then the customers.
  const roundMap = (rd) => {
    const stops = [];
    for (const o of rd.mine) { const s = [o.store_name, o.store_address, o.city].filter(Boolean).join(' '); if (s && !stops.includes(s)) stops.push(s); }
    for (const o of rd.mine) { const s = [o.address, o.city, o.governorate].filter(Boolean).join('، '); if (s && !stops.includes(s)) stops.push(s); }
    if (stops.length < 2) return null;
    const p = new URLSearchParams({ api: '1', origin: stops[0], destination: stops[stops.length - 1], travelmode: 'driving' });
    if (stops.length > 2) p.set('waypoints', stops.slice(1, -1).slice(0, 9).join('|'));
    return `https://www.google.com/maps/dir/?${p}`;
  };
  const sendAll = (rd) => rd.person && `https://wa.me/${String(rd.person.phone).replace(/^0/, '20')}?text=${encodeURIComponent(rd.runs.map((o) => courierMessage(o, rd.person.name)).join('\n\n━━━━━━━━\n\n'))}`;
  return (
    <div>
      <PageHeader title="التوصيل علينا" subtitle="طلبات Twist وطلبات المحلات اللي هنوصلها. المحل يجهّز الطلب ويضغط «جاهز للاستلام»، وساعتها يوصلك تنبيه." />
      <section className="mb-6 rounded-2xl border border-brand/20 bg-brand/[0.04] p-4 sm:p-5">
        <h2 className="mb-3 text-base font-bold">الصفحة دي بتشتغل إزاي؟ (٥ خطوات)</h2>
        <ol className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
          {[
            ['١', 'المحل يجهّز', 'الطلب بيظهر في «جاهز للاستلام» لما المحل يضغط جاهز.'],
            ['٢', 'حدّد الشحن وكلّم العميل', 'في الكارت اضغط «تعديل» جنب الشحن واكتب المبلغ، وابعتله الأسعار واتساب أو إشعار. مفيش حاجة بتتبعت لوحدها.'],
            ['٣', 'اختار المندوب وابعتله', 'من الكارت اختار المندوب واضغط «ابعت للمندوب». الرسالة فيها المحلات والعنوان وكام يدفع وكام يحصّل.'],
            ['٤', 'المندوب يستلم', 'اضغط «استلمناه من المحل». الأوردر ينتقل لـ«في الطريق».'],
            ['٥', 'التسليم', 'لما المندوب يسلّم للعميل ويحصّل الفلوس اضغط «تم التسليم».'],
          ].map(([n, t, d]) => (
            <li key={n} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{n}</span><div><p className="font-semibold">{t}</p><p className="mt-0.5 text-[13px] leading-5 text-muted">{d}</p></div></li>
          ))}
        </ol>
        <p className="mt-4 text-[13px] leading-6 text-muted"><strong className="text-fg">عميل طلب أكتر من أوردر؟</strong> علّم عليهم من المربع جنب الرقم، ومن «المزيد» اضغط «دمج»: مندوب واحد وشحن واحد. <strong className="text-fg">جولة كاملة؟</strong> حدد أوردراتها واختار المندوب أو سجّل الاستلام والتسليم لها مرة واحدة. <strong className="text-fg">متأخر؟</strong> الأوردر بيطلع الأول وعليه علامة حمرا. <strong className="text-fg">«تدفع للمحل»</strong> هو صافي المحل، و<strong className="text-fg">«تاخد من العميل»</strong> هو الإجمالي بالشحن.</p>
      </section>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard label="جاهز للاستلام" value={orders.filter((o) => o.status === 'processing').length} icon={PackageOpen} tone="brand" format={fmtNum} loading={loading && !data} />
        <KpiCard label="في الطريق" value={orders.filter((o) => o.status === 'shipped').length} icon={PackageCheck} tone="sky" format={fmtNum} loading={loading && !data} />
        <KpiCard label="كاش هنحصّله (في الطريق)" value={sum('shipped')} icon={Banknote} tone="accent" format={fmtMoney} loading={loading && !data} />
        <KpiCard label="هندفع للمحلات (جاهز للاستلام)" value={orders.filter((o) => o.status === 'processing').reduce((a, o) => a + (o.shop_due || 0), 0)} icon={Banknote} tone="brand" format={fmtMoney} loading={loading && !data} />
      </div>
      {!!rounds.length && (
        <section className="mb-6 rounded-2xl border border-line bg-elevated p-4">
          <h2 className="mb-3 text-base font-semibold">جولة اليوم</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {rounds.map((rd) => (
              <li key={rd.pid} className={`rounded-xl border p-3 ${rd.pid ? 'border-line bg-canvas' : 'border-amber-300 bg-amber-50'}`}>
                <div className="flex items-center justify-between gap-2"><p className="font-semibold">{rd.pid ? (rd.name || 'مندوب') : 'من غير مندوب'}</p><span className="text-xs text-muted">{fmtNum(rd.count)} أوردر · {fmtNum(rd.shops)} محل</span></div>
                {!rd.pid && <p className="mt-1 text-xs text-amber-900">اختار مندوب للأوردرات دي من الكروت تحت.</p>}
                <div className="mt-2 flex gap-5 text-sm"><div><p className="text-xs text-muted">هيدفع للمحلات</p><p className="font-bold tabular">{fmtMoney(rd.pay)}</p></div><div><p className="text-xs text-muted">هيحصّل من العملاء</p><p className="font-bold tabular text-brand">{fmtMoney(rd.collect)}</p></div></div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {rd.person && <Button size="sm" variant="brand" icon={MessageCircle} href={sendAll(rd)} target="_blank" rel="noreferrer">ابعت كل أوردراته واتساب</Button>}
                  {rd.pid > 0 && <Button size="sm" variant="outline" onClick={() => printSheet(rd)}>اطبع ورقة المندوب</Button>}
                  {rd.pid > 0 && roundMap(rd) && <Button size="sm" variant="outline" icon={MapPin} href={roundMap(rd)} target="_blank" rel="noreferrer">خريطة الجولة</Button>}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">«يدفع للمحلات» = أوردرات جاهزة لسه ما اتستلمتش. «يحصّل» = أوردرات معاه في الطريق للعميل.</p>
        </section>
      )}
      <Settlement />
      {orders.length > 1 && (
        <div className="mb-5 flex flex-col gap-2 sm:flex-row">
          <Select value={fCity} onChange={(e) => setFCity(e.target.value)} aria-label="المنطقة" className="sm:w-52"><option value="">كل المناطق</option>{cities.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
          <Select value={fPerson} onChange={(e) => setFPerson(e.target.value)} aria-label="المندوب" className="sm:w-52"><option value="">كل المناديب</option><option value="0">من غير مندوب</option>{(peopleData?.items || []).filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
          <p className="self-center text-xs text-muted">المتأخر بيطلع الأول وبعده بالمنطقة.</p>
        </div>
      )}
      {loading && !data ? <Skeleton className="h-64 w-full rounded-2xl" /> : !orders.length ? <EmptyState icon={PackageCheck} title="مفيش توصيلات مفتوحة" body="طلبات سلة Twist أو الطلبات اللي يحولها محل هتظهر هنا، وهيوصلك تنبيه لما محل يجهز طلبه للاستلام." /> : (
        <div className="space-y-6">
          <PickBar pick={pick} actions={bulk} onDone={reload} className="!mb-0" />
          <PickAll pick={pick} className="!mb-0" />
          {GROUPS.map((g) => {
            const list = visible.filter((o) => o.status === g.key);
            if (!list.length) return null;
            return (
              <section key={g.key}>
                <h2 className="mb-3 flex items-baseline gap-2 text-base font-semibold">{g.title}<span className="text-sm font-normal text-muted">{fmtNum(list.length)} {g.hint && `· ${g.hint}`}</span></h2>
                <ul className="grid gap-3 lg:grid-cols-2">
                  {list.map((o) => (
                    <li key={o.id} className="rounded-2xl border border-line bg-elevated p-4">
                      <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><PickBox pick={pick} id={o.id} label={o.number} /><span className="font-mono text-sm font-semibold" dir="ltr">#{o.number}</span></span><span className="flex items-center gap-1.5">{isLate(o) && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">متأخر {Math.floor(ageHours(o))} ساعة</span>}{o.delivery_group_count > 1 && <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-muted">{fmtNum(o.delivery_group_count)} محلات</span>}</span></div>
                      <div className="mt-2 rounded-lg bg-secondary px-3 py-2 text-sm">
                        {etaEdit?.id === o.id ? (
                          <div className="space-y-2">
                            <p className="font-semibold">العميل يتوقع التوصيل خلال يوم. لو هيتأخر اختار الموعد الجديد:</p>
                            <div className="flex flex-col gap-2 sm:flex-row"><Input type="date" value={etaEdit.date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setEtaEdit({ ...etaEdit, date: e.target.value })} className="sm:w-44" /><Input value={etaEdit.note} onChange={(e) => setEtaEdit({ ...etaEdit, note: e.target.value })} placeholder="السبب (اختياري): المحل متأخر في التجهيز" maxLength={160} className="flex-1" /></div>
                            <div className="flex gap-2"><Button size="sm" loading={busy === `eta:${o.id}`} disabled={!etaEdit.date} onClick={() => saveEta(o, etaEdit.date)}>احفظ وبلّغ العميل</Button><Button size="sm" variant="outline" onClick={() => setEtaEdit(null)}>إلغاء</Button></div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2"><span>{o.expected_delivery ? <>متأخر لـ <strong>{o.expected_delivery}</strong>{o.delay_note ? ` · ${o.delay_note}` : ''}</> : 'التوصيل خلال يوم (العادي)'}</span><span className="flex gap-1.5"><Button size="xs" variant="outline" onClick={() => setEtaEdit({ id: o.id, date: o.expected_delivery || '', note: o.delay_note || '' })}>أخّر الموعد</Button>{o.expected_delivery && <Button size="xs" variant="ghost" loading={busy === `eta:${o.id}`} onClick={() => saveEta(o, null)}>رجّعه للعادي</Button>}</span></div>
                        )}
                      </div>
                      {o.can_unmerge && <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"><span>الأوردر ده متدمج مع أوردرات تانية</span><Button size="xs" variant="outline" loading={busy === `un:${o.id}`} onClick={() => unmerge(o)}>فك الدمج</Button></div>}
                      {o.delivery_group && <p className="mt-2 text-sm font-medium text-brand">سلة من {fmtNum(o.delivery_group_count)} محلات{o.delivery_mode === 'split' ? ` · المسار ده ${fmtNum(o.delivery_route_count)} محل` : ' · مندوب واحد لكل المحلات'}</p>}
                      {o.delivery_attempts > 0 && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-sale">المندوب راح {fmtNum(o.delivery_attempts)} {o.delivery_attempts === 1 ? 'مرة' : 'مرات'} ومعرفش يسلّم.{o.delivery_attempts >= 3 ? ' كلّم العميل الأول قبل ما تبعت تاني.' : ''}</p>}
                      {o.try_sizes && <div className="mt-2 rounded-lg bg-sky-50 px-3 py-3 text-sm"><p className="font-semibold">تجربة مقاسين: {o.try_sizes.main?.size} و {o.try_sizes.alt?.size}</p>{o.try_sizes.outcome ? <p className="mt-1 text-xs text-muted">{o.try_sizes.outcome === 'none' ? 'الزبون رجّع المقاسين — يتحصّل التوصيل بس.' : 'اتسجل المقاس اللي الزبون أخده.'}</p> : o.status === 'shipped' ? <><p className="mt-1 text-xs text-muted">بعد ما الزبون يقيس، سجّل اللي أخده قبل التسليم، والمقاس التاني يرجع للمحل.</p><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="secondary" loading={busy === `try:${o.id}`} onClick={() => settleTry(o, 'main')}>أخد {o.try_sizes.main?.size}</Button><Button size="sm" variant="secondary" loading={busy === `try:${o.id}`} onClick={() => settleTry(o, 'alt')}>أخد {o.try_sizes.alt?.size}</Button><Button size="sm" variant="secondary" loading={busy === `try:${o.id}`} onClick={() => settleTry(o, 'none')}>رجّع الاتنين</Button></div></> : <p className="mt-1 text-xs text-muted">المندوب ياخد المقاسين من المحل.</p>}</div>}
                      {o.delivery_group && o.delivery_fee_status !== 'confirmed' && <div className="mt-2 rounded-lg bg-amber-50 px-3 py-3 text-sm"><p className="font-semibold">{o.delivery_fee_status === 'offered' ? `مستنيين موافقة العميل على رسوم ${fmtMoney(o.delivery_fee_quote)}` : o.delivery_fee_status === 'rejected' ? 'العميل رفض الرسوم. تواصل معاه؛ تقدر تبعت سعرًا جديدًا أو تلغي السلة.' : 'رسوم التوصيل غير مؤكدة؛ المحلات تجهز الطلب ثم Twist تحدد السعر.'}</p>{['pending','rejected'].includes(o.delivery_fee_status) && <div className="mt-2 flex flex-wrap items-end gap-2"><Field label="رسوم التوصيل النهائية بعد مراجعة المسار"><Input inputMode="numeric" suffix="ج.م" value={runDraft[runKey(o)]?.fee ?? ''} onChange={(e) => setRunDraft((d) => ({ ...d, [runKey(o)]: { ...d[runKey(o)], fee: e.target.value.replace(/\D/g, '') } }))} /></Field><Button size="sm" disabled={!runDraft[runKey(o)]?.fee} loading={busy === `run:${runKey(o)}`} onClick={() => saveRun(o)}>{o.delivery_fee_status === 'rejected' ? 'إرسال سعر جديد للموافقة' : 'إرسال السعر للعميل للموافقة'}</Button></div>}{o.delivery_fee_status === 'offered' && <Button className="mt-2" size="sm" variant="outline" icon={MessageCircle} href={waLink(o.phone, `أهلاً ${o.customer_name}، رسوم توصيل طلباتك من Twist أصبحت ${o.delivery_fee_quote} ج.م. برجاء مراجعة الطلب والموافقة من هنا: ${window.location.origin}/track/${o.track_token}`)} target="_blank" rel="noreferrer">إرسال السعر ورابط الموافقة واتساب</Button>}{o.delivery_fee_status === 'rejected' && <Button className="mt-2" size="sm" variant="outline" loading={busy === `cancel:${o.delivery_group}`} onClick={() => cancelRejected(o)}>إلغاء السلة وإرجاع المنتجات للمخزون</Button>}</div>}
                      {o.shipping_free ? <div className="mt-2 rounded-lg bg-success/10 px-3 py-2 text-sm text-success"><p className="font-semibold">المحل مؤهل للشحن المجاني{o.delivery_courier_cost != null ? ` · حصته من تكلفة المسار ${fmtMoney(o.shop_delivery_sponsor_share)}` : ''}</p>{o.delivery_courier_cost != null && o.shop_delivery_sponsor_share > 0 && <label className="mt-2 flex items-center gap-2 font-medium"><input type="checkbox" checked={o.shop_delivery_sponsor_collected} disabled={busy === `sponsor:${o.id}`} onChange={(e) => setSponsorCollected(o,e.target.checked)} /> تم تحصيل الحصة من المحل فعليًا</label>}</div> : null}
                      {(() => {
                        const shipFee = o.delivery_group ? (o.delivery_customer_fee || 0) : (o.shipping || 0);
                        const itemsTotal = (o.delivery_group ? (o.delivery_group_total || 0) : (o.total || 0)) - shipFee;
                        const pendingFee = ['pending', 'offered'].includes(o.delivery_fee_status) && !shipFee;
                        return <div className="mt-3 space-y-1.5 rounded-xl border border-line bg-canvas p-3 text-sm">
                          <div className="flex justify-between font-semibold"><span>إجمالي المنتجات من العميل</span><span>{fmtMoney(itemsTotal)}</span></div>
                          <ShippingEditor orderId={o.id} fee={shipFee} pending={pendingFee} onSaved={reload} />
                          <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><span>المطلوب من العميل عند الاستلام</span><span>{fmtMoney(itemsTotal + shipFee)}</span></div>
                          <div className="pt-1"><SendPriceButton orderId={o.id} phone={o.phone} message={priceMessage({ name: o.customer_name, items: o.items || [], itemsTotal, shipFee, shops: o.delivery_group ? (o.delivery_group_count || 1) : 1 })} /></div>
                        </div>;
                      })()}
                      {o.id === o.delivery_run_owner_id && <div className="mt-3 rounded-xl border border-line bg-canvas p-3">
                        <p className="mb-2 text-sm font-semibold">المندوب</p>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <Select className="sm:flex-1" aria-label="المندوب" value={runDraft[runKey(o)]?.person ?? (o.delivery_person_id || '')} onChange={(e) => setRunDraft((d) => ({ ...d, [runKey(o)]: { ...d[runKey(o)], person: e.target.value } }))}><option value="">اختار المندوب</option>{(peopleData?.items || []).filter((person) => person.active).map((person) => <option key={person.id} value={person.id}>{person.name} · {person.phone}</option>)}</Select>
                          <Button size="sm" variant="outline" loading={busy === `run:${runKey(o)}`} onClick={() => saveRun(o)}>حفظ</Button>
                          {(() => { const pid = Number(runDraft[runKey(o)]?.person ?? o.delivery_person_id) || null; const person = pid ? (peopleData?.items || []).find((p) => p.id === pid) : null; return person ? <Button size="sm" variant="brand" icon={MessageCircle} href={waLink(person.phone, courierMessage(o, person.name))} target="_blank" rel="noreferrer">ابعت للمندوب</Button> : null; })()}
                          <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard?.writeText(courierMessage(o, '')).then(() => toast({ title: 'اتنسخت الرسالة' })).catch(() => {}); }}>نسخ الرسالة</Button>
                        </div>
                        <details className="mt-3 text-sm">
                          <summary className="cursor-pointer font-medium text-muted">حساب الرحلة (للمحاسبة، مش لازم دلوقتي)</summary>
                          <div className="mt-3 space-y-3">
                            {o.delivery_group && <Field label="طريقة التوصيل" hint={['offered'].includes(o.delivery_fee_status) || (o.delivery_fee_status === 'confirmed' && o.delivery_fee_quote != null) ? 'الخطة اتبعتت للعميل أو وافق عليها؛ تغيير المسارات مقفول عشان السعر يفضل مطابقًا.' : 'المسارات تتقسم حسب مناطق الاستلام التي ضبطها الأدمن في صفحة المحلات.'}><Select disabled={o.delivery_fee_status === 'offered' || (o.delivery_fee_status === 'confirmed' && o.delivery_fee_quote != null)} value={runDraft[runKey(o)]?.mode ?? (o.delivery_mode || 'pooled')} onChange={(e) => setRunDraft((d) => ({ ...d, [runKey(o)]: { ...d[runKey(o)], mode: e.target.value } }))}><option value="pooled">جولة واحدة لكل محلات السلة</option><option value="split">قسّم حسب مناطق المحلات</option></Select></Field>}
                            <Field label="اللي هياخده المندوب فعليًا" hint="تكلفة المشوار مرة واحدة، بعدها اضغط حفظ فوق"><Input inputMode="numeric" suffix="ج.م" value={runDraft[runKey(o)]?.cost ?? (o.delivery_courier_cost ?? '')} onChange={(e) => setRunDraft((d) => ({ ...d, [runKey(o)]: { ...d[runKey(o)], cost: e.target.value.replace(/\D/g, '') } }))} /></Field>
                            {o.delivery_courier_cost != null && <p className="text-xs leading-5 text-muted">المندوب: {o.delivery_person_name || 'غير محدد'} · رسوم المسار من العميل: {fmtMoney(o.delivery_route_customer_fee)} · مساهمات المحلات: {fmtMoney(o.delivery_sponsored_total)} · الصافي بعد المندوب: <strong className={o.delivery_profit < 0 ? 'text-sale' : 'text-success'}>{fmtMoney(o.delivery_profit)}</strong></p>}
                          </div>
                        </details>
                      </div>}
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div><p className="text-xs font-semibold text-muted">استلام من</p><p className="font-medium">{o.store_name}{o.store_branch ? ` · ${o.store_branch}` : ''}</p><p className="text-[13px] text-muted">{o.store_address || '—'}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">{o.store_phone && <Button size="xs" variant="outline" icon={Phone} href={`tel:${o.store_phone}`}>اتصال</Button>}{o.store_phone && <Button size="xs" variant="outline" icon={MessageCircle} href={waLink(o.store_phone, `أهلاً، بخصوص الطلب ${o.number} — إحنا جايين نستلمه`)} target="_blank" rel="noreferrer">واتساب</Button>}{o.store_map && <Button size="xs" variant="outline" icon={MapPin} href={o.store_map} target="_blank" rel="noreferrer">خريطة</Button>}</div></div>
                        <div><p className="text-xs font-semibold text-muted">تسليم لـ</p><p className="font-medium">{o.customer_name}</p><p className="text-[13px] text-muted">{[o.address, o.city, o.governorate].filter(Boolean).join('، ')}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5"><Button size="xs" variant="outline" icon={Phone} href={`tel:${o.phone}`}>اتصال</Button><Button size="xs" variant="outline" icon={MessageCircle} href={waLink(o.phone, `أهلاً ${o.customer_name}، بنتواصل معاك بخصوص طلبك ${o.number} من ${o.store_name}`)} target="_blank" rel="noreferrer">واتساب</Button><Button size="xs" variant="outline" icon={MapPin} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([o.address, o.city, o.governorate, 'مصر'].filter(Boolean).join(' '))}`} target="_blank" rel="noreferrer">خريطة</Button></div></div>
                      </div>
                      {o.notes && <p className="mt-3 whitespace-pre-line rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900">ملاحظة: {o.notes}</p>}
                      {!!o.items?.length && (
                        <div className="mt-3">
                          <p className="mb-1.5 text-xs font-semibold text-muted">المنتجات ({fmtNum(o.items.reduce((a, i) => a + i.qty, 0))} قطعة)</p>
                          <ul className="space-y-2">
                            {o.items.map((i) => (
                              <li key={i.id} className="flex items-center gap-3">
                                <ZoomImage media={i.image} alt={i.name_ar} ratio="4 / 5" sizes="48px" className="w-12 rounded-lg" />
                                <div className="min-w-0 flex-1 text-sm"><p className="truncate font-medium">{i.name_ar}</p><p className="text-xs text-muted">{[i.color_name && `اللون: ${i.color_name}`, i.size && `مقاس ${i.size}`].filter(Boolean).join(' · ') || '—'}</p></div>
                                <div className="text-end text-sm tabular"><p className="font-semibold">×{fmtNum(i.qty)}</p><p className="text-xs text-muted">{fmtMoney(i.price)}</p></div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div className="mt-3 grid gap-2 rounded-xl bg-canvas p-3 text-sm sm:grid-cols-2">
                        <div className="flex items-center justify-between gap-2"><span className="text-muted">المحل ({fmtMoney(o.shop_due)})</span>{o.shop_paid ? <button type="button" disabled={busy === `paid:${o.id}`} onClick={() => toggleShopPaid(o)} className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">اتدفع له ✓ (إلغاء)</button> : <Button size="xs" variant="outline" loading={busy === `paid:${o.id}`} onClick={() => toggleShopPaid(o)}>علّم اتدفع للمحل</Button>}</div>
                        <div className="flex items-center justify-between gap-2"><span className="text-muted">العميل</span><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${o.status === 'shipped' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}`}>هنحصّل {fmtMoney(o.delivery_group ? o.delivery_group_total : o.total)} عند التسليم</span></div>
                      </div>
                      {!!o.events?.length && (
                        <details className="mt-3 text-sm">
                          <summary className="cursor-pointer font-medium text-muted">سجل الأوردر ({fmtNum(o.events.length)})</summary>
                          <ul className="mt-2 space-y-1.5 border-s-2 border-line ps-3">{o.events.map((e, k) => <li key={k} className="text-[13px]"><span className="font-medium">{eventText(e)}</span><span className="block text-xs text-muted">{fmtDateTime(e.created_at)}</span></li>)}</ul>
                        </details>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
                        <div className="flex gap-5"><div><p className="text-xs text-muted">تدفع للمحل</p><p className="text-lg font-bold tabular">{fmtMoney(o.shop_due)}</p></div><div><p className="text-xs text-muted">{o.delivery_group ? 'تاخد من العميل (كل السلة)' : 'تاخد من العميل'}</p><p className="text-lg font-bold tabular text-brand">{fmtMoney(o.delivery_group ? o.delivery_group_total : o.total)}</p></div></div>
                        {o.status === 'processing' && (!o.delivery_group || o.delivery_route_ready_count === o.delivery_route_count) && <Button disabled={o.delivery_group && o.delivery_fee_status !== 'confirmed'} loading={busy === o.id} icon={PackageOpen} onClick={() => act(o, 'shipped')}>{o.delivery_group ? 'استلمنا طلبات المسار' : 'استلمناه من المحل'}</Button>}
                        {o.status === 'processing' && o.delivery_group && o.delivery_route_ready_count < o.delivery_route_count && <span className="max-w-40 text-end text-xs text-muted">جاهز {fmtNum(o.delivery_route_ready_count)} من {fmtNum(o.delivery_route_count)} في المسار</span>}
                        {o.status === 'shipped' && o.delivery_mode === 'split' && runKey(o) !== o.delivery_collection_route_id && <span className="max-w-56 text-end text-xs text-muted">لا تحصّل من العميل؛ مندوب المسار الأساسي يجمع إجمالي السلة مرة واحدة بعد وصول كل المسارات.</span>}
                        {o.status === 'shipped' && o.delivery_mode === 'split' && runKey(o) === o.delivery_collection_route_id && !o.delivery_group_all_shipped && <span className="max-w-56 text-end text-xs text-muted">جاهز للتسليم {fmtNum(o.delivery_group_shipped_count)} من {fmtNum(o.delivery_group_count)} مسارات؛ ننتظر وصول الباقي للتحصيل مرة واحدة.</span>}
                        {o.status === 'shipped' && (failEdit?.id === o.id ? (
                          <div className="flex w-full flex-col gap-2 rounded-lg bg-red-50 p-2.5 sm:flex-row sm:items-center">
                            <Select size="sm" value={failEdit.reason} onChange={(e) => setFailEdit({ id: o.id, reason: e.target.value })} aria-label="السبب" className="sm:flex-1"><option value="">السبب (لازم تختار)</option>{ATTEMPT_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
                            <Button size="sm" variant="danger" disabled={!failEdit.reason} loading={busy === `fail:${o.id}`} onClick={() => markFailed(o)}>سجّل محاولة فاشلة</Button>
                            <Button size="sm" variant="ghost" onClick={() => setFailEdit(null)}>إلغاء</Button>
                          </div>
                        ) : <Button variant="outline" onClick={() => setFailEdit({ id: o.id, reason: '' })}>العميل مردّش / مش موجود</Button>)}
                        {o.status === 'shipped' && (!o.delivery_group || (o.delivery_mode === 'split' ? runKey(o) === o.delivery_collection_route_id && o.delivery_group_all_shipped : o.delivery_route_shipped_count === o.delivery_route_count)) && <Button variant="brand" loading={busy === o.id} icon={PackageCheck} onClick={() => act(o, 'delivered')}>{o.delivery_mode === 'split' ? 'تسليم السلة والتحصيل مرة واحدة' : o.delivery_group ? 'تم تسليم المسار للعميل' : 'تم التسليم للعميل'}</Button>}
                        {(o.status === 'pending' || o.status === 'confirmed') && <span className="text-sm text-muted">{fmtDateTime(o.handoff_at || o.created_at)}</span>}
                      </div>
                      <div className="mt-2 flex justify-end"><DeleteButton path={`/orders/${o.id}`} what={`الأوردر #${o.number}`} note="(المخزون هيرجع)" onDone={reload} /></div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      
    </div>
  );
}


/** End-of-day account per courier: collected - paid to shops - their wage + Twist's % of that wage = what they hand over. */
function Settlement() {
  const toast = useToast();
  const [date, setDate] = useState('');
  const [pct, setPct] = useState(null);
  const { data, error, reload } = useAdminApi(`/deliveries/settlement${date ? `?date=${date}` : ''}`);
  const couriers = data?.couriers || [];
  const run = async (fn, ok) => { try { await fn(); toast({ title: ok }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); } };
  const settle = (c, undo) => run(() => adminApi('/deliveries/settle', { method: 'POST', body: { orderIds: c.orders.map((x) => x.id), undo } }), undo ? 'اتلغى تسجيل الاستلام' : 'اتسجّل إنك استلمت فلوس المندوب');
  const savePct = () => run(async () => { await adminApi('/deliveries/commission', { method: 'PUT', body: { pct: Number(pct) } }); setPct(null); }, 'اتحفظت النسبة');
  const money = (n) => fmtMoney(Math.round((n || 0) * 100) / 100);
  return (
    <section className="mb-6 rounded-2xl border border-line bg-elevated p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-base font-semibold">تسوية فلوس المناديب</h2><p className="text-xs text-muted">آخر اليوم: كل مندوب حصّل كام، دفع للمحلات كام، وهيسلّمك كام.</p></div>
        <div className="flex items-center gap-2"><Input type="date" size="sm" value={date || data?.date || ''} onChange={(e) => setDate(e.target.value)} aria-label="اليوم" />
          {pct === null ? <Button size="xs" variant="outline" onClick={() => setPct(String(data?.pct ?? 7))}>نسبتنا من أجرة المندوب: {data?.pct ?? 7}% · تغيير</Button> : <span className="flex items-center gap-1.5"><Input size="sm" inputMode="decimal" suffix="%" value={pct} onChange={(e) => setPct(e.target.value.replace(/[^\d.]/g, ''))} className="w-24" aria-label="النسبة" /><Button size="xs" onClick={savePct}>حفظ</Button><Button size="xs" variant="ghost" onClick={() => setPct(null)}>إلغاء</Button></span>}</div>
      </div>
      {error ? <p className="mt-3 text-sm text-sale">{error.message}</p> : !couriers.length ? <p className="mt-3 rounded-lg bg-canvas px-3 py-3 text-sm text-muted">مفيش أوردرات اتسلّمت في اليوم ده.</p> : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {couriers.map((c) => (
            <li key={c.id} className={`rounded-xl border p-3 ${c.settled ? 'border-success/40 bg-success/5' : 'border-line bg-canvas'}`}>
              <div className="flex items-center justify-between gap-2"><p className="font-semibold">{c.name}</p><span className="text-xs text-muted">{fmtNum(c.orders.length)} أوردر{c.settled ? ' · اتسوّى ✅' : ''}</span></div>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-muted">حصّل من العملاء</dt><dd className="tabular">{money(c.collected)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">− دفعه للمحلات</dt><dd className="tabular">{money(c.paidShops)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">− أجرته{!c.wage ? ' (لسه متسجلتش)' : ''}</dt><dd className="tabular">{money(c.wage)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">+ نسبتنا ({data.pct}% من أجرته)</dt><dd className="tabular">{money(c.twistShare)}</dd></div>
                <div className="flex justify-between border-t border-line pt-1.5 text-base font-bold"><dt>هيسلّمك</dt><dd className="tabular">{money(c.handover)}</dd></div>
              </dl>
              <details className="mt-2 text-xs text-muted"><summary className="cursor-pointer">الأوردرات</summary><ul className="mt-1 space-y-0.5">{c.orders.map((x) => <li key={x.id} className="flex justify-between gap-2"><span dir="ltr">#{x.number}</span><span className="truncate">{x.customer}</span><span className="tabular">{money(x.collected)}</span></li>)}</ul></details>
              {c.id > 0 && (c.settled ? <Button className="mt-3" size="xs" variant="outline" onClick={() => settle(c, true)}>إلغاء تسجيل الاستلام</Button> : <Button className="mt-3" size="sm" onClick={() => settle(c, false)}>استلمت الفلوس من المندوب</Button>)}
              {!c.id && <p className="mt-2 text-xs text-amber-800">أوردرات اتسلّمت من غير مندوب متسجّل: مش هتتسوّى.</p>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[12px] leading-5 text-muted">«أجرته» بتتسجل من «حساب الرحلة» في كارت الأوردر. «دفعه للمحلات» بيشمل بس الأوردرات اللي المحل ما اتدفعلوش فيها من تويست قبل كده.</p>
    </section>
  );
}
