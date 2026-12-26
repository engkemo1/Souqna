import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Gem, Phone, MessageCircle, ExternalLink, Send, Plus, Copy, Trash2, Pencil, Search, Camera, Store, History, Check, RefreshCw, Users, Wallet } from 'lucide-react';
import { PageHeader, FilterTabs } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { Field, Input, Textarea } from '../../components/ui/Field.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { useDebounced } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { pickSrc } from '../../lib/image.js';
import { shrinkPhoto } from '../../lib/imageTools.js';
import { GROUP_AR, GROUP_ORDER, monthLabel } from '../../lib/bride.js';
import DeleteButton from './DeleteButton.jsx';
import { Chat, Fold, digits } from './CustomRequests.jsx';
import { adminApi, useAdminApi, fmtNum, fmtDateTime, waLink } from './adminApi.js';

const STATUS_AR = { new: 'جديد', preparing: 'بنجهّز الاختيارات', ready: 'بتختار', confirmed: 'أكدت اختياراتها', buying: 'بنجيب الحاجة', delivered: 'اتسلّم', cancelled: 'ملغي' };
const TONE = { new: 'warning', preparing: 'info', ready: 'info', confirmed: 'success', buying: 'violet', delivered: 'success', cancelled: 'danger' };
const egp = (n) => `${fmtNum(Math.round(n || 0))} ج.م`;
const until = (d) => { if (!d) return ''; const [y, m] = d.split('-').map(Number); const now = new Date(); const n = (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()); return n < 0 ? ' (عدّى)' : n === 0 ? ' (الشهر ده)' : n === 1 ? ' (الشهر الجاي)' : ` (بعد ${n} شهور)`; };
const picks = (it) => it.options.filter((o) => o.picked > 0);

function List() {
  const [status, setStatus] = useState('all'); const { data, error, loading, reload } = useAdminApi(`/brides?status=${status}`, { every: 60000 });
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const c = data?.counts || {};
  return (
    <div>
      <PageHeader title="جهاز العروسة" subtitle="كل عروسة كتبت اللي محتاجاه وميزانيتها. جهّزلها اختيارات، انشرها، وهي تختار من صفحتها." />
      <div className="mb-4"><FilterTabs value={status} onChange={setStatus} options={[{ value: 'all', label: 'الكل', count: c.all || 0 }, ...Object.entries(STATUS_AR).map(([v, label]) => ({ value: v, label, count: c[v] || 0 }))]} /></div>
      {loading && !data ? <Skeleton className="h-48 w-full rounded-2xl" /> : !data?.items.length ? <EmptyState icon={Gem} title="مفيش طلبات" body="لما عروسة تبعت جهازها من صفحة /jihaz هيظهر هنا." /> : (
        <ul className="grid gap-3 lg:grid-cols-2">{data.items.map((b) => (
          <li key={b.id}><Link to={`/admin/brides/${b.id}`} className={cx('block rounded-2xl border bg-elevated p-4 transition hover:border-line-strong', b.unread ? 'border-[#F8620A]' : 'border-line')}>
            <div className="flex items-center gap-2"><Gem className="h-4 w-4 shrink-0 text-brand" /><b className="min-w-0 flex-1 truncate text-lg font-semibold">{b.name}</b>{b.more > 0 && <Badge tone="warning">عاوزة غيرهم {b.more}</Badge>}<Badge tone={TONE[b.status]} dot>{STATUS_AR[b.status]}</Badge></div>
            <p className="mt-1 text-sm text-muted"><span dir="ltr">{b.phone}</span>{b.weddingDate ? ` · الفرح ${monthLabel(b.weddingDate)}${until(b.weddingDate)}` : ''}</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">{[['ليها اختيارات', `${b.covered}/${b.items}`], ['اختارت', `${b.chosen}/${b.items}`], ['المجموع من الميزانية', b.budget ? `${fmtNum(b.total)} / ${fmtNum(b.budget)}` : fmtNum(b.total)]].map(([l, v]) => <span key={l} className="rounded-xl bg-surface px-1 py-2"><b className="block tabular">{v}</b><span className="text-xs text-muted">{l}</span></span>)}</div>
          </Link></li>
        ))}</ul>
      )}
    </div>
  );
}

/** Add a choice: a photo and a price from the phone, one of the site's products, or one used for another bride. */
function OptionSheet({ target, onClose, r, suppliers, onDone }) {
  const toast = useToast(); const o = target?.option; const it = target?.item; const [tab, setTab] = useState('own'); const blank = { title: '', price: '', cost: '', note: '', supplier: '', supplier_phone: '' };
  const [f, setF] = useState(blank); const [photos, setPhotos] = useState([]); const [urls, setUrls] = useState([]); const [busy, setBusy] = useState(''); const [q, setQ] = useState(''); const term = useDebounced(q, 350); const [found, setFound] = useState(null);
  useEffect(() => { if (!target) return; setTab('own'); setPhotos([]); setBusy(''); setQ(it?.name || ''); setF(o ? { title: o.title, price: String(o.price), cost: o.cost == null ? '' : String(o.cost), note: o.note || '', supplier: o.productId ? '' : o.supplier || '', supplier_phone: o.productId ? '' : o.supplierPhone || '' } : blank); }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const u = photos.map((p) => URL.createObjectURL(p)); setUrls(u); return () => u.forEach((x) => URL.revokeObjectURL(x)); }, [photos]);
  useEffect(() => { if (!target || tab === 'own') return undefined; let live = true; setFound(null); (tab === 'site' ? api(`/search?in_stock=1&q=${encodeURIComponent(term)}`) : adminApi(`/brides/library?q=${encodeURIComponent(term)}`)).then((d) => live && setFound(d.items || [])).catch(() => live && setFound([])); return () => { live = false; }; }, [target, tab, term]);
  const set = (k) => (e) => setF({ ...f, [k]: ['price', 'cost', 'supplier_phone'].includes(k) ? digits(e.target.value) : e.target.value });
  const send = async (body, key, again) => {
    setBusy(key);
    try { const d = await adminApi(o ? `/brides/${r.id}/options/${o.id}` : `/brides/${r.id}/items/${it.id}/options`, { method: o ? 'PATCH' : 'POST', body }); onDone(d); toast({ title: o ? 'اتحفظ' : 'اتضاف. هيظهرلها لما تدوس نشر.' }); if (again) { setF({ ...blank, supplier: f.supplier, supplier_phone: f.supplier_phone }); setPhotos([]); } else if (key === 'own') onClose(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const own = (again) => { const fd = new FormData(); Object.entries(f).forEach(([k, v]) => { if (v.trim() || (o && k === 'note')) fd.set(k, v.trim()); }); photos.forEach((p) => fd.append('photos', p)); send(fd, 'own', again); };
  const perUnit = Number(f.price) - Number(f.cost || 0); const ready = f.title.trim() && Number(f.price) > 0;
  const Hit = ({ id, image, title, sub, price, body }) => <li className="flex items-center gap-3 py-2.5">{image ? <img src={image} alt="" loading="lazy" className="h-16 w-14 shrink-0 rounded-lg object-cover" /> : <span className="h-16 w-14 shrink-0 rounded-lg bg-surface" />}<span className="min-w-0 flex-1 text-sm"><b className="line-clamp-2 font-semibold">{title}</b><span className="block truncate text-muted">{sub}</span><b className="tabular">{egp(price)}</b></span><Button size="sm" variant="secondary" icon={Plus} loading={busy === id} onClick={() => send(body, id)}>ضيف</Button></li>;
  return (
    <Sheet open={!!target} onClose={onClose} title={o ? 'تعديل الاختيار' : `اختيار لـ ${it?.name || ''}`} description={it ? `العدد ${it.qty}${it.note ? ` · ${it.note}` : ''}${it.moreNote ? ` · عاوزة: ${it.moreNote}` : ''}` : undefined}>
      {!o && <div className="mb-4 grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1">{[['own', 'صورة وسعر', Camera], ['site', 'من الموقع', Store], ['lib', 'استخدمته قبل كده', History]].map(([k, l, Icon]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={cx('flex h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-[13px] font-semibold', tab === k ? 'bg-elevated shadow-soft' : 'text-muted')}><Icon className="h-4 w-4 shrink-0" />{l}</button>)}</div>}
      {tab === 'own' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (ready) own(false); }} className="space-y-3">
          <div className="flex flex-wrap gap-2">{(photos.length ? urls : o?.images || []).map((u, i) => <span key={u} className="relative h-20 w-16 overflow-hidden rounded-xl"><img src={u} alt="" className="h-full w-full object-cover" />{photos.length > 0 && <button type="button" aria-label="شيل الصورة" onClick={() => setPhotos((l) => l.filter((_, j) => j !== i))} className="absolute end-0.5 top-0.5 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white">×</button>}</span>)}{photos.length < 5 && <label className="grid h-20 w-24 cursor-pointer place-items-center rounded-xl border border-dashed border-line-strong text-center text-xs font-semibold focus-within:shadow-ring"><span><Camera className="mx-auto mb-1 h-5 w-5 text-[#F8620A]" />{o && !photos.length ? 'غيّر الصور' : 'صور'}</span><input type="file" accept="image/*" multiple className="sr-only" onChange={async (e) => { const l = [...e.target.files]; e.target.value = ''; const ok = []; for (const p of l.slice(0, 5 - photos.length)) ok.push(await shrinkPhoto(p)); setPhotos((x) => [...x, ...ok].slice(0, 5)); }} /></label>}</div>
          <Field label="الاسم اللي هتشوفه"><Input value={f.title} onChange={set('title')} placeholder="بيجامة قطن سادة" maxLength={100} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="سعر القطعة ليها"><Input dir="ltr" inputMode="numeric" value={f.price} onChange={set('price')} className="text-start" /></Field><Field label="تكلفتها علينا"><Input dir="ltr" inputMode="numeric" value={f.cost} onChange={set('cost')} className="text-start" /></Field></div>
          {Number(f.price) > 0 && f.cost && <p className={cx('text-[13px] font-semibold', perUnit > 0 ? 'text-[#157337]' : 'text-sale')}>مكسب القطعة {egp(perUnit)}{it?.qty > 1 ? ` · الـ${it.qty} بـ ${egp(perUnit * it.qty)}` : ''}</p>}
          <Field label="وصف ليها" optional="اختياري"><Input value={f.note} onChange={set('note')} placeholder="الخامة، الألوان، المقاسات المتاحة" maxLength={500} /></Field>
          <div className="rounded-2xl bg-surface p-3"><p className="mb-2 text-[13px] font-semibold text-muted">ليك إنت بس، مش بيظهر ليها</p><div className="grid grid-cols-2 gap-3"><Input list="br-sup" value={f.supplier} onChange={(e) => { const s = suppliers.find((y) => y.name === e.target.value); setF({ ...f, supplier: e.target.value, supplier_phone: s?.phone || f.supplier_phone }); }} placeholder="هنجيبه منين" aria-label="هنجيبه منين" maxLength={80} /><Input dir="ltr" inputMode="tel" value={f.supplier_phone} onChange={set('supplier_phone')} placeholder="رقمه" aria-label="رقم المورّد" className="text-start" maxLength={20} /></div><datalist id="br-sup">{suppliers.map((s) => <option key={s.name} value={s.name} />)}</datalist></div>
          <div className="flex gap-2"><Button type="submit" full loading={busy === 'own'} disabled={!ready}>{o ? 'حفظ' : 'ضيف'}</Button>{!o && <Button variant="secondary" full disabled={!ready || busy === 'own'} onClick={() => own(true)}>ضيف واكتب غيره</Button>}</div>
        </form>
      ) : (
        <div><div className="relative"><Search className="pointer-events-none absolute start-3.5 top-3.5 h-5 w-5 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" placeholder="دوّر" className="h-12 w-full rounded-xl border border-line-strong bg-elevated ps-11 pe-3 text-base outline-none focus:shadow-ring" /></div>
          {!found ? <Skeleton className="mt-3 h-40 w-full rounded-2xl" /> : !found.length ? <p className="py-8 text-center text-sm text-muted">مفيش نتايج.</p> : <ul className="mt-2 divide-y divide-line">{found.slice(0, 30).map((p) => (tab === 'site' ? <Hit key={p.id} id={p.id} image={p.image ? pickSrc(p.image, 300) : ''} title={p.name?.ar} sub={p.store?.name?.ar || p.storeName || ''} price={p.price} body={{ product_id: p.id }} /> : <Hit key={p.id} id={p.id} image={p.image} title={p.title} sub={[p.supplier, p.cost != null && `التكلفة ${fmtNum(p.cost)}`].filter(Boolean).join(' · ')} price={p.price} body={{ copy_from: p.id }} />))}</ul>}</div>
      )}
    </Sheet>
  );
}

function Choice({ o, r, onEdit, onDone, onZoom }) {
  const toast = useToast(); const [sure, setSure] = useState(false);
  const del = async () => { try { onDone(await adminApi(`/brides/${r.id}/options/${o.id}`, { method: 'DELETE' })); } catch (x) { toast({ tone: 'error', title: x.message }); setSure(false); } };
  return (
    <li className={cx('w-[150px] shrink-0 overflow-hidden rounded-xl border', o.picked ? 'border-[#F8620A] ring-1 ring-[#F8620A]' : 'border-line')}>
      <button type="button" onClick={() => o.images[0] && onZoom(o.images[0])} className="relative block h-32 w-full bg-surface">{o.images[0] ? <img src={o.images[0]} alt={o.title} loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-xs text-muted">من غير صورة</span>}<span className="absolute start-1.5 top-1.5 flex flex-col items-start gap-1">{o.picked > 0 && <Badge tone="success">اختارت {o.picked}</Badge>}{!o.live && <Badge tone="warning">لسه متنشرش</Badge>}{!o.available && <Badge tone="danger">خلص من الموقع</Badge>}</span></button>
      <div className="p-2 text-[13px]"><p className="truncate font-semibold">{o.title}</p><p className="tabular"><b>{fmtNum(o.price)}</b>{o.cost != null && <span className="text-muted"> · علينا {fmtNum(o.cost)}</span>}</p><p className="truncate text-xs text-muted">{o.supplier || 'من غير مورّد'}</p>
        <div className="mt-1 flex items-center justify-between">{sure ? <button type="button" onClick={del} className="h-8 rounded-lg bg-sale px-2.5 text-xs font-semibold text-white">احذف؟</button> : <><button type="button" aria-label={`عدّل ${o.title}`} onClick={onEdit} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-surface"><Pencil className="h-4 w-4" /></button>{o.link && <a href={o.link} target="_blank" rel="noreferrer" aria-label="صفحة المنتج" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-surface"><ExternalLink className="h-4 w-4" /></a>}<button type="button" aria-label={`احذف ${o.title}`} onClick={() => setSure(true)} className="grid h-8 w-8 place-items-center rounded-lg text-sale hover:bg-surface"><Trash2 className="h-4 w-4" /></button></>}</div></div>
    </li>
  );
}

function Detail({ id }) {
  const toast = useToast(); const navigate = useNavigate(); const { data, error, reload } = useAdminApi(`/brides/${id}?seen=1`, { every: 45000 });
  const [local, setLocal] = useState(null); const [target, setTarget] = useState(null); const [zoom, setZoom] = useState(''); const [busy, setBusy] = useState(''); const [note, setNote] = useState(null); const [deposit, setDeposit] = useState(null); const [add, setAdd] = useState('');
  useEffect(() => { setLocal(null); }, [data]);
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-96 w-full rounded-2xl" />;
  const d = local || data; const r = d.request; const suppliers = d.suppliers || [];
  const call = async (sub, opts, key, done) => { setBusy(key); try { setLocal(await adminApi(`/brides/${id}${sub}`, opts)); if (done) toast({ title: done }); return true; } catch (x) { toast({ tone: 'error', title: x.message }); return false; } finally { setBusy(''); } };
  const page = `${window.location.origin}/bride/${r.token}`;
  const hello = r.status === 'ready' ? `أهلاً ${r.firstName}، اختيارات جهازك جاهزة بالصور والأسعار. افتحي واختاري اللي يعجبك:\n${page}\n\nفعّلي الإشعارات من الصفحة عشان يوصلك أي جديد.` : `أهلاً ${r.firstName}، معاكي تويست بخصوص جهازك (${r.number}).\nدي صفحتك، تابعي منها كل حاجة:\n${page}`;
  // what everything could come to, so the choices stay near her budget while they are being prepared
  const priced = r.items.filter((i) => i.options.length); const low = priced.reduce((s, i) => s + i.qty * Math.min(...i.options.map((o) => o.price)), 0); const high = priced.reduce((s, i) => s + i.qty * Math.max(...i.options.map((o) => o.price)), 0); const tight = r.budget && low > r.budget;
  const bySupplier = new Map(); for (const i of r.items) for (const o of picks(i)) { const k = o.supplier || 'من غير مورّد'; bySupplier.set(k, [...(bySupplier.get(k) || []), { ...o, item: i }]); }
  const lines = (l) => l.map((o) => `- ${o.title} × ${o.picked}${o.note ? ` (${o.note})` : ''}`).join('\n'); const copy = (text, title) => navigator.clipboard?.writeText(text).then(() => toast({ title })).catch(() => {});
  const locked = ['confirmed', 'buying', 'delivered'].includes(r.status);
  return (
    <div className="space-y-4">
      <PageHeader className="!mb-2" back="/admin/brides" title={`جهاز ${r.name}`} subtitle={<><span dir="ltr">{r.number}</span> · {fmtDateTime(r.createdAt)}{r.weddingDate ? ` · الفرح ${monthLabel(r.weddingDate)}${until(r.weddingDate)}` : ''}</>} actions={<Badge tone={TONE[r.status]} dot>{STATUS_AR[r.status]}</Badge>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['الميزانية', r.budget ? egp(r.budget) : 'مكتبتش', ''], [locked ? 'اللي أكدت عليه' : 'اللي اختارته لحد دلوقتي', egp(r.total), r.budget && r.total > r.budget ? `زيادة ${egp(r.total - r.budget)}` : ''], ['الاختيارات لو كلها اتاخدت', priced.length ? `${fmtNum(low)} - ${fmtNum(high)}` : '-', tight ? 'أرخص اختيارات أعلى من ميزانيتها' : priced.length ? `${priced.length} حاجة من ${r.items.length}` : ''], ['المكسب المتوقع', r.total && !r.uncosted ? egp(r.profit) : r.total ? `${egp(r.profit)}+` : '-', r.uncosted ? `${r.uncosted} من غير تكلفة` : '']].map(([l, v, s], i) => <div key={l} className="rounded-2xl border border-line bg-elevated p-3.5"><p className="text-[13px] text-muted">{l}</p><p className="mt-1 text-lg font-bold tabular">{v}</p>{s && <p className={cx('text-xs font-semibold', (i === 1 || tight) ? 'text-sale' : 'text-muted')}>{s}</p>}</div>)}</div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-elevated p-3">
        <Button icon={Send} loading={busy === 'pub'} disabled={!r.drafts} onClick={() => call('/publish', { method: 'POST' }, 'pub', 'اتنشرت على صفحتها. ابعتلها اللينك على واتساب كمان.')}>{r.drafts ? `انشر ${r.drafts} اختيار` : 'كله منشور'}</Button>
        <Button variant="outline" icon={MessageCircle} href={waLink(r.phone, hello)} target="_blank" rel="noreferrer">واتساب</Button><Button variant="secondary" icon={Phone} href={`tel:${r.phone}`}><span dir="ltr">{r.phone}</span></Button><Button variant="secondary" icon={ExternalLink} href={`/bride/${r.token}`} target="_blank" rel="noreferrer">صفحتها</Button>
        <select value={r.status} aria-label="الحالة" disabled={busy === 'st'} onChange={(e) => call('', { method: 'PATCH', body: { status: e.target.value } }, 'st', 'اتغيّرت الحالة')} className="h-11 rounded-xl border border-line-strong bg-elevated px-3 text-sm font-semibold">{Object.entries(STATUS_AR).map(([k, l]) => <option key={k} value={k}>الحالة: {l}</option>)}</select>
        <DeleteButton path={`/brides/${r.id}`} what="الطلب ده" onDone={() => navigate('/admin/brides')} className="ms-auto" />
      </div>
      {(r.sizes || r.notes || r.photos.length > 0) && <div className="rounded-2xl bg-amber-50 p-3.5 text-sm text-amber-950">{r.sizes && <p><b>مقاساتها:</b> {r.sizes}</p>}{r.notes && <p className="whitespace-pre-line leading-6">{r.notes}</p>}{r.photos.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{r.photos.map((p) => <button key={p} type="button" onClick={() => setZoom(p)}><img src={p} alt="صورة بعتتها" className="h-20 w-20 rounded-xl object-cover" /></button>)}</div>}</div>}

      {locked && bySupplier.size > 0 && <section className="rounded-2xl border border-line bg-elevated p-4"><div className="mb-2 flex items-center justify-between"><h2 className="flex items-center gap-2 font-semibold"><Users className="h-5 w-5 text-[#F8620A]" />كشف المشتريات</h2><Button size="sm" variant="secondary" icon={Copy} onClick={() => copy([...bySupplier].map(([k, l]) => `${k}:\n${lines(l)}`).join('\n\n'), 'الكشف كله اتنسخ')}>نسخ الكل</Button></div><ul className="divide-y divide-line">{[...bySupplier].map(([k, l]) => <li key={k} className="flex flex-wrap items-center gap-2 py-3 text-sm"><div className="min-w-0 flex-1"><b>{k}</b><p className="text-muted">{l.map((o) => `${o.title} × ${o.picked}`).join('، ')}</p>{l.some((o) => o.cost != null) && <p className="tabular">علينا {egp(l.reduce((s, o) => s + (o.cost || 0) * o.picked, 0))}</p>}</div>{l[0].supplierPhone ? <Button size="sm" variant="outline" icon={MessageCircle} href={waLink(l[0].supplierPhone, `أهلاً، محتاجين:\n${lines(l)}`)} target="_blank" rel="noreferrer">اطلب منه</Button> : <Button size="sm" variant="secondary" icon={Copy} onClick={() => copy(lines(l), 'اتنسخ')}>نسخ</Button>}</li>)}</ul></section>}

      {GROUP_ORDER.filter((k) => r.items.some((i) => i.group === k)).map((k) => <section key={k}><h2 className="mb-2 mt-2 text-base font-semibold">{GROUP_AR[k]}</h2><ul className="space-y-3">{r.items.filter((i) => i.group === k).map((i) => (
        <li key={i.id} className={cx('rounded-2xl border bg-elevated p-3.5', i.moreNote ? 'border-[#F8620A]' : 'border-line')}>
          <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1"><b className="text-[15px]">{i.name}</b> <span className="text-muted">× {i.qty}</span>{i.note && <span className="block text-[13px] text-muted">{i.note}</span>}</p>
            {locked && picks(i).length > 0 && <button type="button" aria-pressed={i.bought} disabled={busy === `b${i.id}`} onClick={() => call(`/items/${i.id}`, { method: 'PATCH', body: { bought: !i.bought } }, `b${i.id}`)} className={cx('inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold', i.bought ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-line-strong')}><Check className="h-4 w-4" />{i.bought ? 'اتجابت' : 'علّم إنها اتجابت'}</button>}
            {!['delivered', 'cancelled'].includes(r.status) && <Button size="sm" variant={i.options.length ? 'secondary' : 'primary'} icon={Plus} onClick={() => setTarget({ item: i })}>اختيار</Button>}</div>
          {i.moreNote && <p className="mt-2 flex items-center gap-2 rounded-xl bg-[#FFF3EB] px-3 py-2 text-sm font-semibold text-[#B03A00]"><RefreshCw className="h-4 w-4 shrink-0" />عاوزة غيرهم: {i.moreNote}</p>}
          {i.options.length > 0 && <ul className="mt-3 flex gap-2.5 overflow-x-auto pb-1">{i.options.map((o) => <Choice key={o.id} o={o} r={r} onDone={setLocal} onZoom={setZoom} onEdit={() => setTarget({ item: i, option: o })} />)}</ul>}
        </li>))}</ul></section>)}
      <form onSubmit={async (e) => { e.preventDefault(); if (add.trim().length > 1 && await call('/items', { method: 'POST', body: { name: add.trim(), group: 'other' } }, 'add')) setAdd(''); }} className="flex gap-2"><Input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="ضيف حاجة لقايمتها" aria-label="ضيف حاجة لقايمتها" maxLength={80} /><Button type="submit" variant="secondary" loading={busy === 'add'} disabled={add.trim().length < 2} className="!h-12">ضيف</Button></form>

      <div><Fold open={r.messages.length > 0} title={<span className="inline-flex items-center gap-2"><MessageCircle className="h-4 w-4 text-[#F8620A]" />الرسايل {r.messages.length || ''}</span>}><Chat r={r} path={`/brides/${r.id}`} onChanged={reload} onZoom={setZoom} /></Fold>
        <Fold title={<span className="inline-flex items-center gap-2"><Wallet className="h-4 w-4 text-[#F8620A]" />العربون والملاحظات</span>}><div className="space-y-3"><div className="flex gap-2"><Input dir="ltr" inputMode="numeric" value={deposit ?? r.deposit ?? ''} onChange={(e) => setDeposit(digits(e.target.value))} placeholder="العربون (بيظهرلها بعد التأكيد)" aria-label="العربون" className="text-start" /><Button variant="secondary" loading={busy === 'dep'} disabled={deposit === null} onClick={async () => { if (await call('', { method: 'PATCH', body: { deposit: deposit === '' ? null : Number(deposit) } }, 'dep', 'اتحفظ')) setDeposit(null); }} className="!h-12">حفظ</Button></div><div className="flex items-start gap-2"><Textarea rows={2} value={note ?? r.adminNote ?? ''} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظات داخلية (مش بتظهر ليها)" aria-label="ملاحظات داخلية" maxLength={2000} /><Button variant="secondary" loading={busy === 'note'} disabled={note === null} onClick={async () => { if (await call('', { method: 'PATCH', body: { admin_note: note } }, 'note', 'اتحفظ')) setNote(null); }}>حفظ</Button></div></div></Fold></div>
      <OptionSheet target={target} onClose={() => setTarget(null)} r={r} suppliers={suppliers} onDone={setLocal} />
      <Sheet open={!!zoom} onClose={() => setZoom('')} title="الصورة"><img src={zoom || undefined} alt="" className="mx-auto max-h-[70vh] rounded-2xl object-contain" /></Sheet>
    </div>
  );
}

export default function Brides() { const { id } = useParams(); return id ? <Detail key={id} id={id} /> : <List />; }
