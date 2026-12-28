import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, Share2, Users, ImagePlus, X, Send, PencilLine, CalendarClock, Wallet, Trash2, MessageCircle, PartyPopper, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useTitle } from '../../lib/useTitle.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { Textarea } from '../../components/ui/Field.jsx';
import { ErrorState, errorMessage } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { SALES_WHATSAPP } from '../../config/contact.js';
import { shareLink } from '../../lib/share.js';
import { shrinkPhoto } from '../../lib/imageTools.js';
import { GARMENTS, SIDE_AR, fabricName } from '../../lib/garments.js';
import { KIND_AR, GROUP_KINDS, STATUS_AR, STEPS, stepOf, rememberRequest, forgetRequest } from '../../lib/customDesign.js';
import { CustomShell } from './CustomDesign.jsx';
import OrderPushBanner from '../../components/track/OrderPushBanner.jsx';

export const Card = ({ title, icon: Icon, end, children, className }) => <section className={cx('rounded-3xl border border-line bg-elevated p-4 sm:p-6', className)}>{title && <div className="mb-3 flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold">{Icon && <Icon className="h-5 w-5 text-[#F8620A]" />}{title}</h2>{end}</div>}{children}</section>;
export const when = (d) => { try { return new Date(`${String(d).replace(' ', 'T')}Z`).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };

export function StepLine({ steps, at, done }) {
  return (
    <ol className="mt-5 flex">{steps.map((label, i) => (
      <li key={label} className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center" aria-current={i === at ? 'step' : undefined}>
        {i > 0 && <span className={cx('absolute start-[-50%] top-[13px] h-0.5 w-full', i <= at ? 'bg-[#F8620A]' : 'bg-line')} aria-hidden="true" />}
        <span className={cx('relative z-[1] grid h-7 w-7 place-items-center rounded-full text-xs font-bold', i < at || done ? 'bg-[#F8620A] text-white' : i === at ? 'bg-[#F8620A] text-white ring-4 ring-[#FFE3D1]' : 'bg-surface text-muted')}>{i < at || done ? <Check className="h-4 w-4" /> : i + 1}</span>
        <span className={cx('text-xs leading-tight sm:text-[13px]', i <= at ? 'font-semibold' : 'text-muted')}>{label}</span>
      </li>
    ))}</ol>
  );
}

function Offer({ x, act, onZoom }) {
  const { lang } = useI18n();
  const [asking, setAsking] = useState(false); const [sure, setSure] = useState(false); const [note, setNote] = useState(''); const [busy, setBusy] = useState('');
  const o = x.offers[0]; if (!o) return null;
  const open = o.status === 'sent' && x.status === 'quoted'; const older = x.offers.slice(1);
  const answer = async (a) => { setBusy(a); const ok = await act(`/offer/${o.id}`, { answer: a, ...(note.trim() ? { note: note.trim() } : {}) }, a === 'accept' ? 'تمام، اتفقنا. هنبدأ على طول.' : 'وصلنا التعديل. هنبعتلك عرض جديد.'); setBusy(''); if (ok) { setAsking(false); setSure(false); setNote(''); } };
  const perPiece = x.qty > 1 ? Math.round(o.price / x.qty) : null;
  return (
    <Card title={open ? 'عرض السعر بتاعك' : o.status === 'accepted' ? 'العرض اللي وافقت عليه' : 'آخر عرض'} icon={Wallet} className={open ? '!border-[#F8620A] ring-1 ring-[#F8620A]' : ''}>
      <div className="flex flex-col gap-4 sm:flex-row">
        {o.image && <button type="button" onClick={() => onZoom(o.image)} className="shrink-0"><img src={o.image} alt="شكل التصميم" className="max-h-72 w-full rounded-2xl bg-surface object-contain sm:h-52 sm:w-52" /></button>}
        <div className="min-w-0 flex-1">
          <p className="text-3xl font-bold tabular">{formatMoney(o.price, lang)}</p>
          {perPiece && <p className="mt-0.5 text-sm text-muted">يعني حوالي {formatMoney(perPiece, lang)} للقطعة ({x.qty} قطعة)</p>}
          <ul className="mt-3 space-y-1.5 text-sm">{o.deposit > 0 && <li className="flex items-center gap-2"><Wallet className="h-4 w-4 text-muted" />عربون {formatMoney(o.deposit, lang)} قبل التنفيذ</li>}{o.days > 0 && <li className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-muted" />يخلص خلال {o.days} يوم من الاتفاق</li>}</ul>
          {o.note && <p className="mt-3 whitespace-pre-line rounded-2xl bg-surface px-3.5 py-3 text-sm leading-6">{o.note}</p>}
          {!open && <p className={cx('mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold', o.status === 'accepted' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>{o.status === 'accepted' ? <><Check className="h-4 w-4" />وافقت عليه</> : 'طلبت تعديل، هيوصلك عرض جديد'}</p>}
        </div>
      </div>
      {open && !asking && !sure && <div className="mt-4 flex gap-2"><Button full icon={Check} onClick={() => setSure(true)}>موافق</Button><Button full variant="secondary" icon={PencilLine} onClick={() => setAsking(true)}>عاوز تعديل</Button></div>}
      {open && sure && <div className="mt-4 rounded-2xl bg-[#FFF3EB] p-3.5"><p className="text-sm font-semibold">نأكّد الاتفاق على {formatMoney(o.price, lang)}؟</p><p className="mt-0.5 text-[13px] text-muted">{o.deposit > 0 ? 'هنكلمك على طريقة دفع العربون. مفيش دفع دلوقتي.' : 'مفيش دفع دلوقتي.'}</p><div className="mt-3 flex gap-2"><Button size="sm" loading={busy === 'accept'} onClick={() => answer('accept')}>أيوه، اتفقنا</Button><Button size="sm" variant="ghost" onClick={() => setSure(false)}>رجوع</Button></div></div>}
      {open && asking && <div className="mt-4 rounded-2xl bg-surface p-3.5"><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="عاوز تغيّر إيه؟ السعر، اللون، المقاس، مكان اللوجو…" aria-label="التعديل المطلوب" maxLength={1000} /><div className="mt-3 flex gap-2"><Button size="sm" loading={busy === 'changes'} disabled={note.trim().length < 3} onClick={() => answer('changes')}>ابعت التعديل</Button><Button size="sm" variant="ghost" onClick={() => setAsking(false)}>رجوع</Button></div></div>}
      {older.length > 0 && <p className="mt-3 text-[13px] text-muted">العروض اللي قبل كده: {older.map((y) => formatMoney(y.price, lang)).join('، ')}</p>}
    </Card>
  );
}

function Sizes({ x, act, remove }) {
  const toast = useToast(); const [busy, setBusy] = useState(false); const [q, setQ] = useState(''); const [all, setAll] = useState(false); const [ask, setAsk] = useState(null);
  const { token, open, people, totals } = x.sizes; const link = token ? `${window.location.origin}/sizes/${token}` : '';
  const closed = ['in_progress', 'done', 'cancelled'].includes(x.status);
  if (!token) {
    if (closed || (!GROUP_KINDS.includes(x.kind) && !(x.qty > 1))) return null;
    return <Card title="اجمع المقاسات من الجروب" icon={Users}><p className="text-sm leading-6 text-muted">هتاخد لينك تحطه في الجروب، وكل واحد يكتب اسمه ومقاسه. وانت تشوف مين كتب، والعدد من كل مقاس.</p><Button className="mt-3" icon={Users} loading={busy} onClick={async () => { setBusy(true); await act('/sizes', {}, 'اللينك جاهز'); setBusy(false); }}>اعمل اللينك</Button></Card>;
  }
  const share = async () => { const r = await shareLink({ title: 'اكتب مقاسك', text: `اكتب اسمك ومقاسك هنا عشان ${x.item || KIND_AR[x.kind]}:`, url: link }); if (r === 'copied') toast({ title: 'اللينك اتنسخ' }); };
  const copy = () => navigator.clipboard?.writeText(link).then(() => toast({ title: 'اللينك اتنسخ' })).catch(() => {});
  const list = people.filter((p) => !q || p.name.includes(q.trim())); const shown = all || q ? list : list.slice(0, 8); const pct = x.qty ? Math.min(100, Math.round(people.length / x.qty * 100)) : null;
  return (
    <Card title="مقاسات الجروب" icon={Users} end={<span className="text-sm font-semibold tabular">{people.length}{x.qty ? ` من ${x.qty}` : ''}</span>}>
      {pct != null && <div className="mb-3 h-2 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-[#F8620A] transition-[width]" style={{ width: `${pct}%` }} /></div>}
      {open ? <div className="flex gap-2"><Button size="sm" icon={Share2} onClick={share}>ابعته للجروب</Button><Button size="sm" variant="secondary" icon={Copy} onClick={copy}>نسخ اللينك</Button></div> : <p className="text-[13px] text-muted">المقاسات اتقفلت لأن التنفيذ بدأ.</p>}
      {totals.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{totals.map((s) => <span key={s.size} className="rounded-xl bg-surface px-3 py-1.5 text-sm"><b dir="ltr">{s.size}</b> <span className="text-muted">× {s.n}</span></span>)}</div>}
      {people.length > 8 && <div className="relative mt-4"><Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر على اسم" aria-label="دوّر على اسم" className="h-10 w-full rounded-xl border border-line-strong bg-elevated ps-9 pe-3 text-base outline-none focus:shadow-ring" /></div>}
      {people.length > 0 && <ul className="mt-3 divide-y divide-line">{shown.map((p) => <li key={p.id} className="flex items-center gap-3 py-2 text-sm"><span className="min-w-0 flex-1"><b className="font-semibold">{p.name}</b>{p.note && <span className="text-muted"> · {p.note}</span>}</span><b dir="ltr">{p.size}</b>{open && (ask === p.id ? <button type="button" onClick={() => { setAsk(null); remove(p.id); }} className="h-9 rounded-lg bg-sale px-3 text-[13px] font-semibold text-white">احذف</button> : <button type="button" aria-label={`احذف ${p.name}`} onClick={() => setAsk(p.id)} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface hover:text-sale"><Trash2 className="h-4 w-4" /></button>)}</li>)}</ul>}
      {!q && !all && list.length > 8 && <button type="button" onClick={() => setAll(true)} className="mt-2 h-10 text-sm font-semibold text-brand">اعرض الكل ({list.length})</button>}
      {!people.length && <p className="mt-4 text-sm text-muted">لسه محدش كتب مقاسه.</p>}
    </Card>
  );
}

/** A link inside a message opens with a tap. */
export const Linked = ({ text }) => String(text).split(/(https?:\/\/\S+)/).map((p, i) => (i % 2 ? <a key={i} href={p} target="_blank" rel="noreferrer nofollow" className="break-all underline underline-offset-2" dir="ltr">{p}</a> : p));

export function Messages({ x, act, onZoom, title = 'كلّمنا على الطلب' }) {
  const [body, setBody] = useState(''); const [photo, setPhoto] = useState(null); const [busy, setBusy] = useState(false); const [url, setUrl] = useState('');
  useEffect(() => { if (!photo) { setUrl(''); return undefined; } const u = URL.createObjectURL(photo); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]);
  const send = async (e) => { e.preventDefault(); if (!body.trim() && !photo) return; setBusy(true); const fd = new FormData(); if (body.trim()) fd.set('body', body.trim()); if (photo) fd.set('photo', photo); const ok = await act('/message', fd); setBusy(false); if (ok) { setBody(''); setPhoto(null); } };
  return (
    <Card title={title} icon={MessageCircle}>
      {x.messages.length > 0 && <ul className="mb-4 space-y-2.5">{x.messages.map((m) => <li key={m.id} className={cx('flex', m.who === 'customer' ? 'justify-start' : 'justify-end')}><div className={cx('max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-6', m.who === 'customer' ? 'bg-[#03244D] text-white' : 'bg-surface')}>{m.who === 'team' && <b className="block text-[13px] text-[#B03A00]">فريق تويست</b>}{m.image && <button type="button" onClick={() => onZoom(m.image)} className="my-1 block"><img src={m.image} alt="صورة مرفقة" className="max-h-56 rounded-xl" /></button>}{m.body && <p className="whitespace-pre-line break-words"><Linked text={m.body} /></p>}<span className={cx('mt-0.5 block text-xs', m.who === 'customer' ? 'text-white/70' : 'text-muted')}>{when(m.createdAt)}</span></div></li>)}</ul>}
      <form onSubmit={send}>
        {url && <span className="relative mb-2 inline-block h-20 w-20 overflow-hidden rounded-xl"><img src={url} alt="" className="h-full w-full object-cover" /><button type="button" aria-label="شيل الصورة" onClick={() => setPhoto(null)} className="absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"><X className="h-3.5 w-3.5" /></button></span>}
        <div className="flex items-end gap-2"><label className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-xl border border-line-strong focus-within:shadow-ring"><ImagePlus className="h-5 w-5" /><span className="sr-only">أرفق صورة</span><input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPhoto(await shrinkPhoto(f)); }} /></label><Textarea rows={1} value={body} onChange={(e) => setBody(e.target.value)} placeholder="اكتب رسالتك" aria-label="رسالتك" maxLength={1000} className="!min-h-12" /><Button type="submit" loading={busy} disabled={!body.trim() && !photo} aria-label="ابعت" className="!h-12 !px-4"><Send className="h-5 w-5 rtl:-scale-x-100" /></Button></div>
      </form>
    </Card>
  );
}

export default function CustomTrack() {
  const { t, lang } = useI18n(); const toast = useToast(); const { token } = useParams(); const [sp] = useSearchParams(); const isNew = sp.get('new') === '1';
  useTitle('طلب التصميم');
  const path = `/custom/${token}`; const { data, error, reload, mutate } = useApi(path); const [zoom, setZoom] = useState('');
  const x = data?.request; const known = useRef('');
  useEffect(() => { if (x && known.current !== x.token) { known.current = x.token; rememberRequest({ number: x.number, token: x.token, kind: x.kind, item: x.item }); } }, [x]);
  useEffect(() => { if (error?.status === 404) forgetRequest(token); }, [error, token]);
  // an offer or a reply can arrive while the page is open
  useEffect(() => { const id = setInterval(() => { if (document.visibilityState === 'visible') api(path).then(mutate).catch(() => {}); }, 30000); return () => clearInterval(id); }, [path, mutate]);
  const act = async (sub, body, done) => { try { mutate(await api(`${path}${sub}`, { method: 'POST', body })); if (done) toast({ title: done }); return true; } catch (e) { toast({ tone: 'error', title: e.code === 'custom_offer_gone' ? 'العرض ده اتغيّر. حدّث الصفحة وشوف الجديد.' : errorMessage(t, e) }); if (e.status === 409) reload(); return false; } };
  const remove = async (id) => { try { mutate(await api(`${path}/sizes/${id}`, { method: 'DELETE' })); } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); } };
  if (error && !x) return <CustomShell back="/custom-design" backLabel="تصميم خاص">{error.status === 404 ? <Card className="text-center"><p className="font-semibold">الطلب ده مش موجود</p><p className="mt-1 text-sm text-muted">اتأكد إن اللينك كامل.</p><Button className="mt-4" to="/custom-design">ابعت طلب جديد</Button></Card> : <ErrorState error={error} onRetry={reload} compact />}</CustomShell>;
  if (!x) return <CustomShell back="/custom-design" backLabel="تصميم خاص"><Skeleton className="h-72 w-full rounded-3xl" /></CustomShell>;
  const d = x.design; const shots = ['front', 'back'].filter((s) => x.previews[s]);
  const facts = [x.qty && `${x.qty} قطعة`, x.budget && `ميزانية ${formatMoney(x.budget, lang)}`, x.neededBy].filter(Boolean);
  return (
    <CustomShell back="/custom-design" backLabel="تصميم خاص">
      <div className="space-y-4">
        {isNew && <div className="flex items-start gap-3 rounded-3xl bg-emerald-50 p-4 text-emerald-900"><PartyPopper className="mt-0.5 h-6 w-6 shrink-0" /><div><p className="font-semibold">وصلنا طلبك يا {x.firstName}</p><p className="mt-0.5 text-sm leading-6">الصفحة دي بتاعتك: هنا هيظهر عرض السعر والرد عليك. احفظ اللينك أو ارجع لها من «تصميم خاص».</p></div></div>}
        <Card>
          <p className="text-sm text-muted"><span dir="ltr">{x.number}</span> · {when(x.createdAt)}</p>
          <h1 className="mt-1 font-display text-xl font-bold sm:text-2xl">{x.item || KIND_AR[x.kind]}</h1>
          {x.status === 'cancelled' ? <p className="mt-3 inline-flex rounded-full bg-red-50 px-3.5 py-1.5 text-sm font-semibold text-red-700">{STATUS_AR.cancelled}</p> : <><p className="mt-1 text-[15px] font-semibold text-[#B03A00]">{STATUS_AR[x.status]}</p><StepLine steps={STEPS.map(([, l]) => l)} at={stepOf(x.status)} done={x.status === 'done'} /></>}
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4"><Button size="sm" variant="secondary" icon={Copy} onClick={() => navigator.clipboard?.writeText(`${window.location.origin}${path}`).then(() => toast({ title: 'اللينك اتنسخ' })).catch(() => {})}>احفظ لينك الطلب</Button><Button size="sm" variant="ghost" icon={MessageCircle} href={`https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(`بخصوص طلب التصميم ${x.number}`)}`} target="_blank" rel="noreferrer">واتساب</Button></div>
        </Card>
        <OrderPushBanner tokens={[x.token]} text="عاوز يوصلك إشعار أول ما عرض السعر أو الرد ييجي؟" />
        <Offer x={x} act={act} onZoom={setZoom} />
        <Sizes x={x} act={act} remove={remove} />
        <Messages x={x} act={act} onZoom={setZoom} />
        <Card title="طلبك" icon={PencilLine}>
          {shots.length > 0 && <div className="mb-3 grid grid-cols-2 gap-2.5">{shots.map((s) => <button key={s} type="button" onClick={() => setZoom(x.previews[s])} className="overflow-hidden rounded-2xl bg-surface"><img src={x.previews[s]} alt={`التصميم من ${SIDE_AR[s]}`} className="w-full" /><span className="block pb-2 text-[13px] font-semibold text-muted">{SIDE_AR[s]}</span></button>)}</div>}
          {d && <p className="mb-2 text-sm font-semibold">{GARMENTS[d.garment]?.label} {fabricName(d.color)}</p>}
          <p className="whitespace-pre-line break-words text-[15px] leading-7">{x.details}</p>
          {facts.length > 0 && <p className="mt-2 text-sm text-muted">{facts.join(' · ')}</p>}
          {x.photos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{x.photos.map((p, i) => <button key={p} type="button" onClick={() => setZoom(p)}><img src={p} alt={`صورة ${i + 1}`} className="h-20 w-20 rounded-xl object-cover" /></button>)}</div>}
        </Card>
      </div>
      <Sheet open={!!zoom} onClose={() => setZoom('')} title="الصورة"><img src={zoom || undefined} alt="" className="mx-auto max-h-[70vh] rounded-2xl object-contain" /></Sheet>
    </CustomShell>
  );
}
