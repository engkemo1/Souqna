import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, MessageCircle, PartyPopper, RefreshCw, Plus, Trash2, Images, Clock3, PackageCheck, Pencil, Wallet, Share2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useTitle } from '../../lib/useTitle.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { Field, Input, Select, Textarea } from '../../components/ui/Field.jsx';
import { ErrorState, errorMessage } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { SALES_WHATSAPP } from '../../config/contact.js';
import { shareLink } from '../../lib/share.js';
import OrderPushBanner from '../../components/track/OrderPushBanner.jsx';
import { GROUP_AR, GROUP_ORDER, BRIDE_STATUS_AR, BRIDE_STEPS, brideStep, monthLabel, rememberBride, forgetBride } from '../../lib/bride.js';
import { CustomShell } from './CustomDesign.jsx';
import { Card, Messages, StepLine } from './CustomTrack.jsx';
import { Stepper } from './Bride.jsx';

const pickedOf = (it) => it.options.reduce((s, o) => s + o.picked, 0);

/** How the picks sit against her budget. Over it is said calmly: she decides. */
function Budget({ x, lang, compact }) {
  const over = x.budget ? x.total - x.budget : 0; const pct = x.budget ? Math.min(100, Math.round(x.total / x.budget * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2"><span className={cx('font-bold tabular', compact ? 'text-lg' : 'text-2xl')}>{formatMoney(x.total, lang)}</span>{x.budget ? <span className={cx('text-[13px] font-semibold', over > 0 ? 'text-sale' : 'text-[#157337]')}>{over > 0 ? `زيادة ${formatMoney(over, lang)} عن ميزانيتك` : `فاضل ${formatMoney(-over, lang)}`}</span> : null}</div>
      {x.budget ? <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="المختار من الميزانية"><div className={cx('h-full rounded-full transition-[width] duration-500', over > 0 ? 'bg-sale' : 'bg-[#F8620A]')} style={{ width: `${pct}%` }} /></div> : null}
      {!compact && x.budget ? <p className="mt-1.5 text-[13px] text-muted">ميزانيتك {formatMoney(x.budget, lang)}</p> : null}
    </div>
  );
}

function Option({ o, it, x, lang, onPick, onZoom, busy }) {
  const on = o.picked > 0; const left = Math.max(1, it.qty - pickedOf(it));
  return (
    <li className={cx('flex w-[168px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-elevated sm:w-[190px]', on ? 'border-[#F8620A] ring-1 ring-[#F8620A]' : 'border-line')}>
      <button type="button" onClick={() => o.images.length && onZoom(o)} aria-label={`كبّري صور ${o.title}`} className="relative aspect-[4/5] w-full bg-surface">
        {o.images[0] ? <img src={o.images[0]} alt={o.title} loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-muted"><Images className="h-8 w-8" /></span>}
        {o.images.length > 1 && <span className="absolute bottom-2 end-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white"><Images className="h-3 w-3" />{o.images.length}</span>}
        {on && <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#F8620A] px-2.5 py-1 text-xs font-bold text-white"><Check className="h-3.5 w-3.5" />اخترتيه</span>}
      </button>
      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-2 text-sm font-semibold leading-snug">{o.title}</p>{o.note && <p className="mt-0.5 line-clamp-3 text-[13px] leading-5 text-muted">{o.note}</p>}
        <p className="mt-auto pt-2 text-base font-bold tabular">{formatMoney(o.price, lang)}</p>{it.qty > 1 && <p className="text-xs text-muted">الـ{on ? o.picked : it.qty} بـ {formatMoney(o.price * (on ? o.picked : it.qty), lang)}</p>}
        {x.open && <div className="mt-2">{on ? <div className="flex items-center justify-between"><Stepper value={o.picked} min={0} onChange={(q) => onPick(o, q)} label={o.title} /></div> : <Button size="sm" full loading={busy === o.id} onClick={() => onPick(o, left)}>اختاري</Button>}</div>}
        {!x.open && on && <p className="mt-2 text-[13px] font-semibold text-[#B03A00]">العدد: {o.picked}</p>}
      </div>
    </li>
  );
}

function Item({ it, x, lang, act, onPick, onZoom, onEdit, busy }) {
  const [asking, setAsking] = useState(false); const [note, setNote] = useState(''); const [sending, setSending] = useState(false); const n = pickedOf(it);
  // once confirmed she sees what she picked, not what she left
  const options = x.open ? it.options : it.options.filter((o) => o.picked > 0);
  const more = async () => { setSending(true); const ok = await act(`/items/${it.id}/more`, { note: note.trim() }, 'تمام، هنجهّزلك اختيارات تانية'); setSending(false); if (ok) { setAsking(false); setNote(''); } };
  return (
    <section className="rounded-3xl border border-line bg-elevated p-4">
      <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><h3 className="text-[16px] font-bold">{it.name} <span className="text-sm font-semibold text-muted">× {it.qty}</span></h3>{it.note && <p className="text-[13px] text-muted">{it.note}</p>}</div>
        {it.bought ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"><PackageCheck className="h-3.5 w-3.5" />جهزت</span> : it.options.length > 0 ? (x.open || n > 0) && <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', n >= it.qty ? 'bg-emerald-50 text-emerald-800' : 'bg-surface text-muted')}>{n ? `اخترتي ${n} من ${it.qty}` : it.options.length === 1 ? 'اختيار واحد' : it.options.length === 2 ? 'اختيارين' : `${it.options.length} اختيارات`}</span> : x.open && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-muted"><Clock3 className="h-3.5 w-3.5" />بنجهّزها</span>}
        {x.open && <button type="button" aria-label={`عدّلي ${it.name}`} onClick={() => onEdit(it)} className="-m-1 grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface"><Pencil className="h-4 w-4" /></button>}</div>
      {options.length > 0 && <ul className="scroll-x -mx-4 mt-3 gap-2.5 px-4 pb-1">{options.map((o) => <Option key={o.id} o={o} it={it} x={x} lang={lang} onPick={onPick} onZoom={onZoom} busy={busy} />)}</ul>}
      {x.open && it.options.length > 0 && (it.moreNote ? <p className="mt-3 flex items-center gap-2 text-[13px] font-semibold text-[#B03A00]"><RefreshCw className="h-3.5 w-3.5" />بنجهّزلك غيرهم</p> : asking ? <div className="mt-3 rounded-2xl bg-surface p-3"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="قوليلنا إيه اللي مش عاجبك أو عاوزة إيه بالظبط" aria-label="عاوزة إيه" maxLength={300} /><div className="mt-2 flex gap-2"><Button size="sm" loading={sending} onClick={more}>ابعتي</Button><Button size="sm" variant="ghost" onClick={() => setAsking(false)}>رجوع</Button></div></div> : <button type="button" onClick={() => setAsking(true)} className="mt-2 inline-flex h-10 items-center gap-1.5 text-[13px] font-semibold text-brand"><RefreshCw className="h-3.5 w-3.5" />مش عاجبني، عاوزة غيرهم</button>)}
    </section>
  );
}

/** Add a thing, or change / remove one of hers. */
function ItemSheet({ edit, onClose, act, mutate, path }) {
  const { t } = useI18n(); const toast = useToast(); const isNew = edit === 'new'; const [f, setF] = useState({ name: '', qty: 1, note: '', group: 'home' }); const [busy, setBusy] = useState(''); const [sure, setSure] = useState(false);
  useEffect(() => { if (edit) { setF(isNew ? { name: '', qty: 1, note: '', group: 'home' } : { name: edit.name, qty: edit.qty, note: edit.note || '', group: edit.group }); setSure(false); setBusy(''); } }, [edit, isNew]);
  const call = async (method, sub, body, key) => { setBusy(key); try { mutate(await api(`${path}${sub}`, { method, body })); onClose(); } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); } setBusy(''); };
  const save = async (e) => { e.preventDefault(); if (f.name.trim().length < 2) return; const { group, ...rest } = f; const body = { ...rest, name: f.name.trim(), note: f.note.trim() }; if (isNew) { setBusy('save'); const ok = await act('/items', { ...body, group }, 'اتضافت لقايمتك'); setBusy(''); if (ok) onClose(); } else call('PATCH', `/items/${edit.id}`, body, 'save'); };
  return (
    <Sheet open={!!edit} onClose={onClose} title={isNew ? 'ضيفي حاجة' : 'عدّلي'}>
      <form onSubmit={save} className="space-y-4">
        <Field label="الحاجة"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} /></Field>
        <div className="flex items-center justify-between"><span className="text-sm font-medium">العدد</span><Stepper value={f.qty} onChange={(qty) => setF({ ...f, qty })} label="العدد" /></div>
        {isNew && <Field label="تبع إيه؟"><Select value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })}>{GROUP_ORDER.map((k) => <option key={k} value={k}>{GROUP_AR[k]}</option>)}</Select></Field>}
        <Field label="ملاحظة" optional="اختياري"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="اللون، الخامة، المقاس…" maxLength={200} /></Field>
        <Button type="submit" full loading={busy === 'save'} disabled={f.name.trim().length < 2}>حفظ</Button>
        {!isNew && edit && (sure ? <Button full variant="danger" loading={busy === 'del'} onClick={() => call('DELETE', `/items/${edit.id}`, undefined, 'del')}>أيوه، شيليها من القايمة</Button> : <Button full variant="danger-ghost" icon={Trash2} onClick={() => setSure(true)}>شيليها من القايمة</Button>)}
      </form>
    </Sheet>
  );
}

export default function BrideBox() {
  const { t, lang } = useI18n(); const toast = useToast(); const { token } = useParams(); const [sp] = useSearchParams(); useTitle('جهازك');
  const path = `/bride/${token}`; const { data, error, reload, mutate } = useApi(path); const x = data?.request;
  const [filter, setFilter] = useState('all'); const [zoom, setZoom] = useState(null); const [edit, setEdit] = useState(null); const [review, setReview] = useState(false); const [busy, setBusy] = useState('');
  const known = useRef(''); useEffect(() => { if (x && known.current !== x.token) { known.current = x.token; rememberBride({ number: x.number, token: x.token }); } }, [x]);
  useEffect(() => { if (error?.status === 404) forgetBride(token); }, [error, token]);
  const writing = useRef(0);
  useEffect(() => { const id = setInterval(() => { if (document.visibilityState === 'visible' && !writing.current) api(path).then((d) => { if (!writing.current) mutate(d); }).catch(() => {}); }, 30000); return () => clearInterval(id); }, [path, mutate]);
  const act = async (sub, body, done) => { writing.current += 1; try { mutate(await api(`${path}${sub}`, { method: 'POST', body })); if (done) toast({ title: done }); return true; } catch (e) { toast({ tone: 'error', title: e.code === 'bride_closed' ? 'اختياراتك اتأكدت. ابعتيلنا رسالة لو عاوزة تغيّري.' : errorMessage(t, e) }); reload(); return false; } finally { writing.current -= 1; } };
  const pick = async (o, qty) => { if (busy === o.id) return; setBusy(o.id); await act('/pick', { option: o.id, qty }); setBusy(''); };
  const groups = useMemo(() => { if (!x) return []; const show = (it) => (filter === 'todo' ? it.options.length > 0 && !pickedOf(it) : filter === 'done' ? pickedOf(it) > 0 : true); return GROUP_ORDER.map((k) => [k, x.items.filter((i) => i.group === k && show(i))]).filter(([, l]) => l.length); }, [x, filter]);
  if (error && !x) return <CustomShell back="/jihaz" backLabel="جهاز العروسة">{error.status === 404 ? <Card className="text-center"><p className="font-semibold">الصفحة دي مش موجودة</p><Button className="mt-4" to="/jihaz">اعملي جهازك</Button></Card> : <ErrorState error={error} onRetry={reload} compact />}</CustomShell>;
  if (!x) return <CustomShell back="/jihaz" backLabel="جهاز العروسة"><Skeleton className="h-80 w-full rounded-3xl" /></CustomShell>;
  const todo = x.items.filter((i) => i.options.length && !pickedOf(i)).length; const bar = x.status === 'ready' && x.total > 0; const chosen = x.items.filter((i) => pickedOf(i));
  const share = async () => { const r = await shareLink({ title: 'جهازي', text: 'شوفي معايا اختيارات جهازي:', url: `${window.location.origin}${path}` }); if (r === 'copied') toast({ title: 'اللينك اتنسخ' }); };
  return (
    <CustomShell back="/jihaz" backLabel="جهاز العروسة" wide>
      <div className={cx('space-y-4', bar && 'pb-28')}>
        {sp.get('new') === '1' && x.status === 'new' && <div className="flex items-start gap-3 rounded-3xl bg-emerald-50 p-4 text-emerald-900"><PartyPopper className="mt-0.5 h-6 w-6 shrink-0" /><div><p className="font-semibold">ألف مبروك يا {x.firstName}! وصلنا طلبك</p><p className="mt-0.5 text-sm leading-6">الصفحة دي بتاعتك إنتي بس. هنجهّزلك الاختيارات وتلاقيها هنا بالصور والأسعار.</p></div></div>}
        <Card>
          <p className="text-sm text-muted"><span dir="ltr">{x.number}</span>{x.weddingDate ? ` · الفرح ${monthLabel(x.weddingDate)}` : ''}</p>
          <h1 className="mt-1 font-display text-xl font-bold sm:text-2xl">جهاز {x.firstName}</h1>
          <p className={cx('mt-1 text-[15px] font-semibold', x.status === 'cancelled' ? 'text-sale' : 'text-[#B03A00]')}>{BRIDE_STATUS_AR[x.status]}</p>
          {x.status !== 'cancelled' && <StepLine steps={BRIDE_STEPS} at={brideStep(x.status)} done={x.status === 'delivered'} />}
          {(x.total > 0 || x.budget) && <div className="mt-5 border-t border-line pt-4"><p className="mb-1 flex items-center gap-1.5 text-sm font-semibold"><Wallet className="h-4 w-4 text-[#F8620A]" />{x.total > 0 ? 'مجموع اختياراتك' : 'لسه مخترتيش حاجة'}</p><Budget x={x} lang={lang} />{x.deposit > 0 && !x.open && <p className="mt-2 text-sm">العربون: <b>{formatMoney(x.deposit, lang)}</b></p>}</div>}
          {x.status === 'buying' && <p className="mt-3 text-sm font-semibold text-[#157337]">جهز {x.bought} من {x.chosen}</p>}
          <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="secondary" icon={Share2} onClick={share}>شاركيها مع حد</Button><Button size="sm" variant="secondary" icon={Copy} onClick={() => navigator.clipboard?.writeText(`${window.location.origin}${path}`).then(() => toast({ title: 'اللينك اتنسخ' })).catch(() => {})}>نسخ اللينك</Button><Button size="sm" variant="ghost" icon={MessageCircle} href={`https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(`بخصوص جهاز العروسة ${x.number}`)}`} target="_blank" rel="noreferrer">واتساب</Button></div>
        </Card>
        <OrderPushBanner tokens={[x.token]} text="عشان يوصلك إشعار أول ما اختياراتك تجهز" cta="فعّلي الإشعارات" />
        {x.withOptions > 0 && x.open && <div className="scroll-x gap-2">{[['all', `الكل ${x.items.length}`], ['todo', `مستنية اختيارك ${todo}`], ['done', `اخترتيها ${chosen.length}`]].map(([k, label]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={cx('h-10 shrink-0 rounded-full border px-4 text-sm font-semibold', filter === k ? 'border-[#03244D] bg-[#03244D] text-white' : 'border-line-strong bg-elevated')}>{label}</button>)}</div>}
        {!groups.length && <p className="rounded-3xl bg-surface p-6 text-center text-sm text-muted">{filter === 'todo' ? 'خلّصتي كل اللي جاهز. تمام!' : 'لسه مخترتيش حاجة.'}</p>}
        {groups.map(([k, list]) => <div key={k} className="space-y-3"><h2 className="pt-2 font-display text-lg font-bold">{GROUP_AR[k]}</h2>{[...list].sort((p, q) => (q.options.length > 0) - (p.options.length > 0)).map((it) => <Item key={it.id} it={it} x={x} lang={lang} act={act} onPick={pick} onZoom={setZoom} onEdit={setEdit} busy={busy} />)}</div>)}
        {x.open && <Button full variant="secondary" icon={Plus} onClick={() => setEdit('new')}>ضيفي حاجة تانية</Button>}
        {(x.notes || x.sizes || x.photos.length > 0) && <Card title="اللي كتبتيه">{x.sizes && <p className="text-sm"><b>المقاسات:</b> {x.sizes}</p>}{x.notes && <p className="mt-1 whitespace-pre-line text-sm leading-6">{x.notes}</p>}{x.photos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{x.photos.map((p) => <button key={p} type="button" onClick={() => setZoom({ title: 'صورتك', images: [p] })}><img src={p} alt="صورة بعتيها" className="h-20 w-20 rounded-xl object-cover" /></button>)}</div>}</Card>}
        <Messages x={x} act={act} title="كلّمينا" onZoom={(p) => setZoom({ title: 'الصورة', images: [p] })} />
      </div>
      {bar && <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-elevated/95 px-4 py-3 shadow-[0_-10px_26px_-18px_rgba(3,36,77,.6)] backdrop-blur lg:bottom-0"><div className="mx-auto flex max-w-3xl items-center gap-4"><div className="min-w-0 flex-1"><Budget x={x} lang={lang} compact /></div><Button onClick={() => setReview(true)}>أكّدي ({x.chosen})</Button></div></div>}
      <Sheet open={!!zoom} onClose={() => setZoom(null)} title={zoom?.title}><div className="scroll-x gap-3">{zoom?.images.map((p) => <img key={p} src={p} alt={zoom.title} className="max-h-[66vh] w-full shrink-0 snap-center rounded-2xl object-contain" />)}</div>{zoom?.price && <p className="mt-3 text-lg font-bold">{formatMoney(zoom.price, lang)}</p>}{zoom?.note && <p className="mt-1 whitespace-pre-line text-sm leading-6 text-muted">{zoom.note}</p>}</Sheet>
      <Sheet open={review} onClose={() => setReview(false)} title="راجعي اختياراتك" footer={<Button full size="lg" icon={Check} loading={busy === 'confirm'} onClick={async () => { setBusy('confirm'); const ok = await act('/confirm', {}, 'تمام، وصلتنا اختياراتك'); setBusy(''); if (ok) { setReview(false); window.scrollTo({ top: 0, behavior: 'smooth' }); } }}>أكّدي الاختيارات</Button>}>
        <ul className="divide-y divide-line">{chosen.flatMap((it) => it.options.filter((o) => o.picked).map((o) => <li key={o.id} className="flex items-center gap-3 py-2.5">{o.images[0] ? <img src={o.images[0]} alt="" className="h-14 w-12 shrink-0 rounded-lg object-cover" /> : <span className="h-14 w-12 shrink-0 rounded-lg bg-surface" />}<span className="min-w-0 flex-1 text-sm"><b className="block font-semibold">{o.title}</b><span className="text-muted">{it.name} · {o.picked} × {formatMoney(o.price, lang)}</span></span><b className="text-sm tabular">{formatMoney(o.picked * o.price, lang)}</b></li>))}</ul>
        <div className="mt-3 rounded-2xl bg-surface p-3.5"><Budget x={x} lang={lang} /></div>
        {x.items.length > chosen.length && <p className="mt-3 text-sm text-[#B03A00]">لسه {x.items.length - chosen.length} حاجة من قايمتك من غير اختيار. تقدري تأكدي دلوقتي ونكمّلهم بعدين.</p>}
        <p className="mt-2 text-[13px] text-muted">مفيش دفع دلوقتي. هنكلمك نتفق على الدفع والتسليم.</p>
      </Sheet>
      <ItemSheet edit={edit} onClose={() => setEdit(null)} act={act} mutate={mutate} path={path} />
    </CustomShell>
  );
}
