import { useState } from 'react';
import { BellOff, Bell, MessageCircle, MousePointerClick, Send, Gift, Eye } from 'lucide-react';
import { Panel, FilterTabs, Pagination } from '../../components/dash/Kit.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtNum, fmtMoney } from './adminApi.js';
import { OfferSheet } from './VisitorsInsights.jsx';

const SITE = 'https://twistegy.com';
const SEG = { cart: 'سابوا سلة', viewed: 'اتفرجوا على منتجات', all: 'كل اللي دخلوا' };
const MSG = { waiting: ['مستنياه على الموقع', 'bg-amber-50 text-amber-800'], seen: ['شاف الرسالة', 'bg-sky-50 text-sky-800'], clicked: ['فتح العرض', 'bg-emerald-50 text-emerald-800'], closed: ['قفل الرسالة', 'bg-fg/[0.07] text-muted'], expired: ['الرسالة خلصت', 'bg-fg/[0.07] text-muted'] };
const ago = (s) => { const m = Math.max(1, Math.round((Date.now() - new Date(s)) / 60000)); return m < 60 ? `من ${fmtNum(m)} د` : m < 1440 ? `من ${fmtNum(Math.round(m / 60))} س` : `من ${fmtNum(Math.round(m / 1440))} يوم`; };
const wa = (p, t) => `https://wa.me/2${p}?text=${encodeURIComponent(t)}`;
const KINDS = [['none', 'رسالة بس', 0], ['percentage', 'خصم %', 10], ['fixed', 'خصم بمبلغ', 30], ['free_shipping', 'شحن مجاني', 0]];
const TEXTS = {
  cart: { none: ['سلتك لسه مستنياك', '{items}\nكمّل طلبك من مكان ما وقفت.'], offer: ['{discount} على سلتك', '{items}\nاستخدم الكود {code} خلال {days} أيام.'] },
  viewed: { none: ['رجعتلنا؟ في جديد', 'محلات بنها نزّلت حاجات جديدة. اتفرج عليها.'], offer: ['{discount} على أول طلب ليك', 'الكود {code} شغال {days} أيام على أي محل.'] },
};
const textFor = (seg, kind) => (TEXTS[seg] || TEXTS.viewed)[kind === 'none' ? 'none' : 'offer'];

/** sids = hand-picked visits; without it the message goes to the whole group. */
export function GroupSheet({ range, segment, count, sids, onClose, onSent }) {
  const toast = useToast();
  const [kind, setKind] = useState('none');
  const [value, setValue] = useState(10);
  const [days, setDays] = useState(3);
  const [min, setMin] = useState(0);
  const [[title, body], setText] = useState(textFor(segment, 'none'));
  const [busy, setBusy] = useState(false);
  const pick = ([k, , v]) => { setKind(k); setValue(v); setText(textFor(segment, k)); };
  const send = async () => {
    setBusy(true);
    try {
      const r = await adminApi('/visitors/silent/message', { method: 'POST', body: { ...(sids ? { sids } : { range, segment }), kind, value: Number(value) || 0, days: Number(days) || 3, min_subtotal: Number(min) || 0, title, body } });
      toast({ tone: 'success', title: `الرسالة مستنية ${fmtNum(r.count)} زائر${r.code ? ` · الكود ${r.code}` : ''}` });
      onSent(); onClose();
    } catch (e) { toast({ tone: 'error', title: e.message }); } finally { setBusy(false); }
  };
  const label = kind === 'percentage' ? `خصم ${value}%` : kind === 'fixed' ? `خصم ${value} ج.م` : 'شحن مجاني';
  const show = (t) => t.replaceAll('{discount}', label).replaceAll('{days}', days).replaceAll('{code}', 'WELCXXXX').replaceAll('{items}', 'فستان ستان، شنطة كروس');
  const input = 'mt-1 h-11 w-full rounded-xl border border-line bg-elevated px-3 text-base';
  return (
    <Sheet open onClose={onClose} title="رسالة تستناهم على الموقع" description={sids ? `${fmtNum(count)} زائر اخترتهم. الرسالة بتظهرلهم كارت أول ما يفتحوا Twist تاني` : `${SEG[segment]} · ${fmtNum(count)} زائر من غير إشعارات`}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">{KINDS.map((k) => <button key={k[0]} type="button" onClick={() => pick(k)} aria-pressed={kind === k[0]} className={`h-11 rounded-xl border text-sm ${kind === k[0] ? 'border-brand bg-secondary/60 font-bold' : 'border-line'}`}>{k[1]}</button>)}</div>
        {kind !== 'none' && <div className="grid grid-cols-3 gap-2">
          {kind !== 'free_shipping' && <label className="text-xs font-semibold">{kind === 'percentage' ? 'النسبة %' : 'المبلغ'}<input type="number" min="1" value={value} onChange={(e) => setValue(e.target.value)} className={input} /></label>}
          <label className="text-xs font-semibold">أيام<input type="number" min="1" max="30" value={days} onChange={(e) => setDays(e.target.value)} className={input} /></label>
          <label className="text-xs font-semibold">أقل طلب<input type="number" min="0" value={min} onChange={(e) => setMin(e.target.value)} className={input} /></label>
        </div>}
        <label className="block text-xs font-semibold">العنوان<input value={title} maxLength={90} onChange={(e) => setText([e.target.value, body])} className={input} /></label>
        <label className="block text-xs font-semibold">الرسالة<textarea value={body} rows={3} maxLength={400} onChange={(e) => setText([title, e.target.value])} className="mt-1 w-full rounded-xl border border-line bg-elevated p-3 text-sm leading-6" /></label>
        <div className="rounded-2xl border border-line bg-canvas p-3"><p className="mb-1 text-[11px] font-semibold text-muted">هيشوفها كده</p><p className="font-bold">{show(title)}</p><p className="whitespace-pre-line text-[13px] leading-6 text-muted">{show(body)}</p></div>
        {kind !== 'none' && <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">الخصم على حساب Twist. الكود واحد للمجموعة: مرة واحدة لكل رقم موبايل، وبحد أقصى {fmtNum(count)} استخدام.</p>}
        <button type="button" disabled={busy || !count || title.trim().length < 3} onClick={send} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />سيبها لـ {fmtNum(count)} زائر</button>
      </div>
    </Sheet>
  );
}

/** «من غير إشعارات»: who came in without allowing notifications, the best way to reach each one, and a message that waits for them on the site. */
export default function SilentVisitors({ range: r0, onOpen }) {
  const range = r0 === 'yesterday' ? '7d' : r0;
  const toast = useToast();
  const [segment, setSegment] = useState('cart');
  const [page, setPage] = useState(1);
  const [group, setGroup] = useState(false);
  const [offer, setOffer] = useState(null);
  const { data, error, loading, reload } = useAdminApi(`/visitors/silent?range=${range}&segment=${segment}&page=${page}`, { every: 60000 });
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}</div>;
  const p = data.people; const r = data.results;
  const toggle = async () => { try { await adminApi('/visitors/auto', { method: 'PUT', body: { silent_on: !data.auto } }); reload(); } catch (e) { toast({ tone: 'error', title: e.message }); } };
  const cards = [[Bell, 'مفعّلين الإشعارات', p.push], [BellOff, 'من غير إشعارات', p.silent], [MessageCircle, 'نقدر نكلمهم واتساب', p.whatsapp], [MousePointerClick, 'شافوا / فتحوا رسالتنا', `${fmtNum(r.seen)} / ${fmtNum(r.clicked)}`]];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{cards.map(([Icon, label, v]) => <div key={label} className="rounded-2xl border border-line bg-elevated p-3"><p className="flex items-center gap-1.5 text-xs text-muted"><Icon className="h-3.5 w-3.5" />{label}</p><p className="mt-0.5 text-xl font-bold tabular">{typeof v === 'number' ? fmtNum(v) : v}</p></div>)}</div>
      {r.orders > 0 && <p className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900">آخر 30 يوم: {fmtNum(r.sent)} رسالة على الموقع رجّعت {fmtNum(r.orders)} طلب بقيمة <b>{fmtMoney(r.revenue)}</b>.</p>}
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-elevated p-3.5">
        <div className="min-w-0 flex-1"><p className="text-sm font-bold">تذكير تلقائي لما يرجع الموقع</p><p className="text-xs leading-5 text-muted">اللي ساب سلة ورجع بعد نص ساعة أو أكتر يشوف كارت «سلتك لسه مستنياك»، من غير خصم، ومرة كل 3 أيام.</p></div>
        <button type="button" role="switch" aria-checked={!!data.auto} aria-label="التذكير التلقائي" onClick={toggle} className={`relative h-7 w-12 shrink-0 rounded-full transition ${data.auto ? 'bg-emerald-600' : 'bg-fg/20'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${data.auto ? 'end-1' : 'start-1'}`} /></button>
      </div>
      <Panel title="الناس دي مين، ونوصلهم إزاي" subtitle="الرسالة بتستناهم على الموقع وتظهر أول ما يرجعوا، من غير إذن ومن غير تكلفة. واللي ساب رقمه كلّمه واتساب."
        action={<button type="button" disabled={!data.total} onClick={() => setGroup(true)} className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-brand px-4 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />رسالة للكل</button>}>
        <div className="mb-3"><FilterTabs value={segment} onChange={(v) => { setSegment(v); setPage(1); }} options={Object.entries(SEG).map(([value, label]) => ({ value, label: `${label} (${fmtNum(data.segments[value] || 0)})` }))} /></div>
        {!data.items.length ? <p className="py-6 text-center text-sm text-muted">مفيش حد في المجموعة دي في الفترة دي.</p> : (
          <ul className="divide-y divide-line">{data.items.map((v) => {
            const m = v.message && MSG[v.message.state];
            const text = v.cart_value > 0 ? `أهلاً ${v.name.split(' ')[0] || 'يا فندم'}، سلتك على Twist لسه فيها: ${v.items || 'منتجاتك'} (${fmtNum(v.cart_value)} ج.م). محتاج مساعدة تكمّل طلبك؟\n${SITE}/market-cart?src=whatsapp&camp=silent` : `أهلاً ${v.name.split(' ')[0] || 'يا فندم'}، شكرًا إنك زرت Twist. محتاج مساعدة تلاقي حاجة معينة؟\n${SITE}/?src=whatsapp&camp=silent`;
            return (
              <li key={v.vid} className="flex items-center gap-3 py-3">
                <button type="button" onClick={() => onOpen?.(v.id)} className="min-w-0 flex-1 text-start">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold">{v.name || `زائر #${v.vid.slice(0, 5)}`}{v.cart_value > 0 && <span className="text-amber-700 tabular">{fmtMoney(v.cart_value)}</span>}{v.wa_asked && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">طلب تذكير واتساب</span>}{v.opted_out && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800">موقّف الرسايل</span>}{m && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${m[1]}`}>{m[0]}</span>}</p>
                  <p className="mt-0.5 truncate text-xs text-muted">{[ago(v.last_seen), `${fmtNum(v.pages)} صفحة`, v.place, v.items].filter(Boolean).join(' · ')}</p>
                </button>
                {!v.opted_out && v.cart_value > 0 && <button type="button" onClick={() => setOffer({ ...v, cart: [], push_devices: 0 })} title="ابعت عرض" aria-label="ابعت عرض" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-white"><Gift className="h-4 w-4" /></button>}
                {v.channel === 'whatsapp' ? <a href={wa(v.phone, text)} target="_blank" rel="noreferrer" title="واتساب" aria-label="واتساب" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#128C4A] text-white"><MessageCircle className="h-4 w-4" /></a>
                  : <button type="button" onClick={() => onOpen?.(v.id)} title="شوف رحلته" aria-label="شوف رحلته" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line"><Eye className="h-4 w-4" /></button>}
              </li>
            );
          })}</ul>
        )}
        <Pagination page={data.page} pages={data.pages} onChange={setPage} />
      </Panel>
      {group && <GroupSheet range={range} segment={segment} count={data.segments[segment] || 0} onClose={() => setGroup(false)} onSent={reload} />}
      {offer && <OfferSheet v={offer} onClose={() => setOffer(null)} onSent={reload} />}
    </div>
  );
}
