import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, Gift, MessageCircle, Phone, Copy, Check, X, MapPin, Smartphone, Bell, BellOff, CalendarClock, StickyNote, ShoppingBag } from 'lucide-react';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, fmtNum, fmtMoney, waLink } from './adminApi.js';
import { OfferSheet } from './VisitorsInsights.jsx';
import { Timeline, pageLabel, placeOf, stamp, span, SOURCE_AR, DEVICE_AR, Stages, HeatTag } from './visitorParts.jsx';
import { arPlace } from './visitorText.jsx';

export const CRM = [['contacted', 'اتكلمنا معاه'], ['waiting', 'مستني رده'], ['won', 'اشترى'], ['lost', 'مش مهتم']];
const SOFT = new Set(['leave', 'return', 'perf', 'field']);
const dayPlus = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });

function FollowUp({ sid, crm, onSaved }) {
  const toast = useToast();
  const [c, setC] = useState(crm);
  const [note, setNote] = useState(crm.note);
  const [saved, setSaved] = useState(false);
  const last = useRef(crm.note);
  const save = async (patch) => {
    const before = c; setC({ ...c, ...patch });
    try { const r = await adminApi(`/visitors/${sid}/crm`, { method: 'PUT', body: patch }); setC(r.crm); last.current = r.crm.note; setSaved(true); setTimeout(() => setSaved(false), 1500); onSaved?.(); } catch (e) { setC(before); toast({ tone: 'error', title: e.message }); }
  };
  const chip = (on) => `h-9 rounded-full border px-3 text-xs font-semibold ${on ? 'border-fg bg-fg text-canvas' : 'border-line hover:border-line-strong'}`;
  return (
    <section className="rounded-2xl border border-line p-3.5" aria-label="المتابعة">
      <div className="mb-2 flex items-center justify-between"><h3 className="flex items-center gap-1.5 text-sm font-bold"><StickyNote className="h-4 w-4 text-muted" />المتابعة</h3>{saved && <span role="status" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><Check className="h-3.5 w-3.5" />اتحفظ</span>}</div>
      <div className="flex flex-wrap gap-1.5">{CRM.map(([k, l]) => <button key={k} type="button" aria-pressed={c.status === k} onClick={() => save({ status: c.status === k ? '' : k })} className={chip(c.status === k)}>{l}</button>)}</div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note.trim() !== last.current) save({ note }); }} rows={2} maxLength={500} placeholder="ملاحظة ليك ولفريقك: قال إيه؟ محتاج إيه؟" aria-label="ملاحظة" className="mt-2.5 w-full rounded-xl border border-line bg-canvas p-2.5 text-[13px] leading-6" />
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs"><CalendarClock className="h-4 w-4 text-muted" /><span className="text-muted">ارجعله</span>
        {[[1, 'بكرة'], [3, 'بعد 3 أيام'], [7, 'بعد أسبوع']].map(([n, l]) => <button key={n} type="button" onClick={() => save({ follow_at: dayPlus(n) })} className={chip(c.follow_at === dayPlus(n))}>{l}</button>)}
        <input type="date" value={c.follow_at || ''} onChange={(e) => save({ follow_at: e.target.value || null })} aria-label="تاريخ المتابعة" className="h-9 rounded-full border border-line bg-canvas px-3" />
        {c.follow_at && <button type="button" onClick={() => save({ follow_at: null })} aria-label="شيل الموعد" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-fg/[0.06]"><X className="h-3.5 w-3.5" /></button>}
      </div>
    </section>
  );
}

const Fact = ({ label, children }) => (children ? <div className="flex gap-3 py-1.5 text-[13px]"><dt className="w-24 shrink-0 text-muted">{label}</dt><dd className="min-w-0 flex-1 break-words font-medium">{children}</dd></div> : null);

/** One visitor in full: who, how close they got, what is in the cart, the follow-up, and every step. */
export default function VisitorDetail({ sid, onClose, onOpen, onChanged }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [offer, setOffer] = useState(false);
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);
  const live = !!d?.session.live;
  useEffect(() => { setD(null); setErr(null); setAll(false); }, [sid]);
  useEffect(() => {
    let off = false;
    const load = () => adminApi(`/visitors/${sid}`).then((r) => { if (!off) { setD(r); setErr(null); } }).catch((e) => { if (!off) setErr(e); });
    load();
    const id = live ? setInterval(load, 15000) : null;
    return () => { off = true; if (id) clearInterval(id); };
  }, [sid, live, tick]);
  if (err && !d) return <div className="p-6 text-center text-sm text-red-700">{err.message}<button type="button" onClick={() => setTick((x) => x + 1)} className="ms-2 font-bold underline">جرّب تاني</button></div>;
  if (!d) return <div className="space-y-3 p-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}</div>;
  const s = d.session; const person = d.person;
  const phone = s.contact_phone || s.buyer_phone || ''; const name = s.contact_name || s.buyer_name || '';
  const cart = [...d.events.filter((e) => e.type === 'cart').reduce((m, e) => { const k = e.label || 'منتج'; const o = m.get(k) || { label: k, price: e.n || 0, n: 0 }; o.n++; m.set(k, o); return m; }, new Map()).values()];
  const items = cart.map((x) => x.label).slice(0, 3).join('، ');
  const hello = `أهلاً ${name.split(' ')[0] || 'يا فندم'}`;
  const text = s.cart_value > 0 && !s.orders ? `${hello}، سلتك على Twist لسه فيها: ${items || 'منتجاتك'} (${fmtNum(s.cart_value)} ج.م). محتاج مساعدة تكمّل طلبك؟\n${window.location.origin}/market-cart?src=whatsapp&camp=cart_recovery` : `${hello}، معاك فريق Twist.`;
  const star = async () => { try { const r = await adminApi(`/visitors/${sid}/crm`, { method: 'PUT', body: { starred: !d.crm.starred } }); setD({ ...d, crm: r.crm }); onChanged?.(); } catch (e) { toast({ tone: 'error', title: e.message }); } };
  const copy = async () => { try { await navigator.clipboard.writeText(phone); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { toast({ tone: 'error', title: 'مقدرناش ننسخ الرقم' }); } };
  const openOrder = async (number) => { try { const r = await adminApi(`/orders?q=${encodeURIComponent(number)}`); const o = (r.items || r.orders || []).find((x) => x.number === number); if (o) navigate(`/admin/orders?open=${o.id}`); else toast({ tone: 'error', title: 'الطلب ده مش موجود.' }); } catch (e) { toast({ tone: 'error', title: e.message }); } };
  const events = all ? d.events : d.events.filter((e) => !SOFT.has(e.type));
  const act = 'inline-flex h-10 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold';
  return (
    <div className="space-y-3 p-4">
      <header>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold"><span className="truncate">{name || <>زائر <span dir="ltr">#{s.vid.slice(0, 4).toUpperCase()}</span></>}</span><HeatTag s={s} /></h2>
            <p className={`text-[13px] ${s.live ? 'font-semibold text-emerald-700' : 'text-muted'}`}>{s.live ? 'على الموقع دلوقتي' : `آخر حركة ${stamp(s.last_seen)}`} · قعد {span(s.started_at, s.last_seen)} · {fmtNum(s.pages)} صفحة</p>
          </div>
          <button type="button" onClick={star} aria-pressed={d.crm.starred} aria-label="مهم" title="علّمه مهم" className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-fg/[0.06]"><Star className={`h-5 w-5 ${d.crm.starred ? 'fill-[#F8620A] text-[#F8620A]' : 'text-muted'}`} /></button>
          {onClose && <button type="button" onClick={onClose} aria-label="إغلاق" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/[0.06]"><X className="h-5 w-5" /></button>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {!s.orders && <button type="button" onClick={() => setOffer(true)} className={`${act} flex-1 bg-brand text-white`}><Gift className="h-4 w-4" />{s.offer_at ? 'عرض تاني' : 'ابعت عرض'}</button>}
          {phone && <a href={waLink(phone, text)} target="_blank" rel="noreferrer" className={`${act} flex-1 bg-[#128C4A] text-white`}><MessageCircle className="h-4 w-4" />واتساب</a>}
          {phone && <a href={`tel:${phone}`} aria-label="اتصل" title="اتصل" className="grid h-10 w-10 place-items-center rounded-full border border-line"><Phone className="h-4 w-4" /></a>}
          {phone && <button type="button" onClick={copy} className={`${act} border border-line`}><span dir="ltr" className="tabular">{phone}</span>{copied ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4 text-muted" />}</button>}
        </div>
      </header>
      <Stages s={s} labels />
      <div className="grid grid-cols-3 gap-2 text-center">{[['زيارات', fmtNum(person.visits)], ['طلبات', fmtNum(person.orders)], ['اشترى بـ', fmtMoney(person.spent)]].map(([l, v]) => <div key={l} className="rounded-xl bg-fg/[0.04] p-2"><p className="text-[15px] font-bold tabular">{v}</p><p className="text-[11px] text-muted">{l}</p></div>)}</div>
      {cart.length > 0 && <section className="rounded-2xl border border-line p-3.5"><h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold"><ShoppingBag className="h-4 w-4 text-muted" />في السلة<span className="ms-auto text-base text-amber-700 tabular">{fmtMoney(s.cart_value)}</span></h3><ul className="space-y-1 text-[13px]">{cart.map((x) => <li key={x.label} className="flex justify-between gap-3"><span className="truncate">{x.label}{x.n > 1 ? ` ×${fmtNum(x.n)}` : ''}</span><span className="shrink-0 text-muted tabular">{fmtMoney(x.price)}</span></li>)}</ul></section>}
      {s.order_numbers && s.order_numbers.split(',').map((n) => <button key={n} type="button" onClick={() => openOrder(n.trim())} className="flex h-10 w-full items-center justify-center rounded-full border border-line text-sm font-semibold hover:border-line-strong">افتح الطلب <span dir="ltr" className="ms-1">{n}</span></button>)}
      {s.offer_at && <p className={`rounded-2xl p-3 text-[13px] font-medium ${s.offer_used ? 'bg-emerald-50 text-emerald-900' : 'bg-sky-50 text-sky-900'}`}>{s.offer_code ? <>عرض بكود <b dir="ltr">{s.offer_code}</b></> : 'رسالة من غير خصم'} · {stamp(s.offer_at)} · {s.offer_used ? 'استخدمه واشترى' : 'لسه ماستخدمهوش'}</p>}
      <FollowUp key={sid} sid={sid} crm={d.crm} onSaved={onChanged} />
      <section className="rounded-2xl border border-line px-3.5 py-2"><dl className="divide-y divide-line">
        <Fact label="المكان"><span className="inline-flex flex-wrap items-center gap-1"><MapPin className="h-3.5 w-3.5 text-muted" />{placeOf(s) || 'مش معروف'}{placeOf(s) && <span className={`text-[11px] ${s.declared_place ? 'text-emerald-700' : 'text-amber-700'}`}>{s.declared_place ? 'أكّده بنفسه' : 'تقريبي من الإنترنت'}</span>}</span></Fact>
        <Fact label="جاي من">{[SOURCE_AR[s.source] || s.source, s.camp, s.referrer].filter(Boolean).join(' · ')}</Fact>
        <Fact label="دخل من">{pageLabel(s.landing)}</Fact>
        <Fact label="آخر صفحة">{pageLabel(s.last_path)}</Fact>
        <Fact label="الجهاز"><span className="inline-flex items-center gap-1"><Smartphone className="h-3.5 w-3.5 text-muted" />{[DEVICE_AR[s.device], s.os, s.browser, s.screen].filter(Boolean).join(' · ')}</span></Fact>
        <Fact label="الشبكة">{[arPlace(s.isp), s.ip_mask].filter(Boolean).join(' · ')}</Fact>
        <Fact label="الإشعارات"><span className="inline-flex items-center gap-1">{s.push_devices > 0 ? <><Bell className="h-3.5 w-3.5 text-emerald-700" />مفعّلة</> : <><BellOff className="h-3.5 w-3.5 text-muted" />مش مفعّلة، العرض هيظهرله على الموقع</>}</span></Fact>
      </dl></section>
      <section className="rounded-2xl border border-line p-3.5">
        <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-bold">رحلته خطوة بخطوة</h3><button type="button" onClick={() => setAll((x) => !x)} className="text-xs font-semibold text-brand">{all ? 'المهم بس' : `كل التفاصيل (${fmtNum(d.events.length)})`}</button></div>
        <Timeline events={events} session={s} />
      </section>
      {d.earlier.length > 0 && <section className="rounded-2xl border border-line p-3.5"><h3 className="mb-1 text-sm font-bold">زياراته قبل كده</h3><ul className="divide-y divide-line">{d.earlier.map((x) => <li key={x.id}><button type="button" onClick={() => onOpen(x.id)} className="flex w-full items-center justify-between gap-2 py-2 text-start text-[13px] hover:text-brand"><span>{stamp(x.started_at)}</span><span className="truncate text-xs text-muted">{fmtNum(x.pages)} صفحة{x.orders ? ' · طلب' : ''}{x.errors ? ' · مشكلة' : ''}{x.last_path ? ` · خرج من ${pageLabel(x.last_path)}` : ''}</span></button></li>)}</ul></section>}
      {offer && <OfferSheet v={{ id: sid, vid: s.vid, name, phone, items, cart, cart_value: s.cart_value, push_devices: s.push_devices, offer_at: s.offer_at }} onClose={() => setOffer(false)} onSent={() => { setTick((x) => x + 1); onChanged?.(); }} />}
    </div>
  );
}
