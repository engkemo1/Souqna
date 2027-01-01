import { useEffect, useMemo, useRef, useState } from 'react';
import { Phone, MessageCircle, PackagePlus, ExternalLink, Copy, Send, Search, ListChecks, Trash2, ScanSearch, Sparkles, Download, PencilLine, HelpCircle, Store, Tag, Lock, ShoppingBag } from 'lucide-react';
import { PageHeader, FilterTabs } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Field, Input, Textarea, Select } from '../../components/ui/Field.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { mediaUrl } from '../../lib/bannerArt.js';
import DeleteButton from './DeleteButton.jsx';
import { usePicker, PickAll, PickBar, PickBox } from '../../components/dash/Picker.jsx';
import { Chat, Fold, digits } from './CustomRequests.jsx';
import { adminApi, useAdminApi, fmtNum, fmtDateTime, waLink } from './adminApi.js';

export const SRC_STATUS_AR = { new: 'جديد', info: 'مستنيين العميل', quoted: 'اتبعت السعر', approved: 'العميل وافق', ordered: 'اتطلب', arrived: 'وصل (للمعاينة)', delivered: 'اتسلّم', cancelled: 'ملغي' };
const TONE = { new: 'warning', info: 'neutral', quoted: 'info', approved: 'success', ordered: 'violet', arrived: 'info', delivered: 'success', cancelled: 'danger' };
const KIND_AR = { clothes: 'لبس', shoes: 'جزمة', bags: 'شنطة', beauty: 'تجميل', accessories: 'إكسسوار', other: 'حاجة تانية' };
const AUDIENCE_AR = { women: 'حريمي', men: 'رجالي', girls: 'بناتي', boys: 'ولادي', baby: 'بيبي' };
const ASK_AR = { photo: 'صورة أوضح', link: 'لينك المنتج', details: 'وصف أكتر', brand: 'الماركة', size: 'المقاس', color: 'اللون', audience: 'لمين', qty: 'الكمية', budget: 'الميزانية' };
const NEXT = { approved: ['ordered', 'طلبته من المورّد'], ordered: ['arrived', 'وصل عندنا'], arrived: ['delivered', 'العميل استلمه'] };
const govOf = (g, t) => { const word = t(`gov.${g}`); return word.startsWith('gov.') ? g : word; }; // the app sends the Arabic name, the site its code
const placeOf = (r, t) => [r.address, r.city, r.governorate && govOf(r.governorate, t)].filter(Boolean).join('، ');
const egp = (n) => `${fmtNum(n)} ج.م`;
const trackUrl = (r) => `${window.location.origin}/request/${r.track_token}`;
const factsOf = (r) => [KIND_AR[r.kind], AUDIENCE_AR[r.audience], r.brand, r.size && `مقاس ${r.size}`, r.color, r.qty > 1 && `${fmtNum(r.qty)} قطع`].filter(Boolean);

/** The WhatsApp text that fits where the request stands now, so nothing is typed again. */
function customerText(r) {
  const hi = `أهلاً ${r.name}،`;
  if (r.asks.length) return `${hi} بخصوص طلبك «${r.title}» من Twist، محتاجين منك:\n${r.asks.map((a) => `• ${a.label}`).join('\n')}\n\nكمّلهم من هنا:\n${trackUrl(r)}`;
  if (r.status === 'quoted' && r.quote_price != null) return `${hi} «${r.title}» متاح بـ ${egp(r.quote_price)}${r.quote_days ? `، ويوصلك خلال ${r.quote_days} يوم` : ''}. بتدفع كاش لما الطلب يوصلك.\nوافق أو اطلب تعديل من هنا:\n${trackUrl(r)}`;
  if (r.status === 'arrived') return `${hi} «${r.title}» وصل. تحب تستلمه إمتى؟`;
  return `${hi} بخصوص طلبك «${r.title}» من Twist. تابعه من هنا:\n${trackUrl(r)}`;
}

/** رسالة للمحلات: بتسأل لو الحاجة متاحة عندهم وبكام. من غير الميزانية ولا بيانات العميل ولا لينك صفحته. */
function storeAsk(r, storeName, withImage = false) {
  return [
    `أهلاً ${storeName}،`, 'عندنا طلب من عميل وعايزين نعرف لو متاح عندكم:', `المنتج: ${r.title}`,
    [KIND_AR[r.kind], AUDIENCE_AR[r.audience]].filter(Boolean).join(' '), r.brand && `الماركة: ${r.brand}`, r.details && `التفاصيل: ${r.details}`, r.size && `المقاس: ${r.size}`, r.color && `اللون: ${r.color}`, r.qty > 1 && `الكمية: ${r.qty}`, r.link && `لينك المنتج: ${r.link}`,
    r.sharePhotos[0] && !withImage && `الصورة: ${window.location.origin}${r.sharePhotos[0]}`, 'لو متاح ابعتلنا سعره وصورته. شكراً من Twist.',
  ].filter(Boolean).join('\n');
}

/** الصورة كملف (JPEG) للمشاركة من الموبايل، وكـPNG للنسخ في الحافظة (المتصفحات بتقبل PNG بس). */
async function photoFiles(r) {
  const blob = await (await fetch(r.sharePhotos[0])).blob();
  const url = URL.createObjectURL(blob);
  const png = await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); c.toBlob(resolve, 'image/png'); };
    img.onerror = () => resolve(null); img.src = url;
  });
  URL.revokeObjectURL(url);
  return { jpg: new File([blob], `${r.number}.jpg`, { type: blob.type || 'image/jpeg' }), png };
}

function useSave(r, onChanged) {
  const toast = useToast(); const [busy, setBusy] = useState('');
  const run = async (key, sub, body, done = 'اتحفظ', method = 'POST') => {
    setBusy(key);
    try { await adminApi(`/sourcing/${r.id}${sub}`, { method, body }); toast({ title: done }); onChanged(); return true; } catch (x) { toast({ tone: 'error', title: x.message }); return false; } finally { setBusy(''); }
  };
  return [busy, run];
}

/* ------------------------------------------------------------------ the product: what we know, and ways to find out more */
function Gallery({ r }) {
  const [at, setAt] = useState(0); const src = r.photos[at] || r.photos[0];
  if (!src) return <div className="grid min-h-32 place-items-center rounded-2xl bg-surface p-4 text-center text-sm text-muted">العميل ما بعتش صورة. اطلبها منه من «اسأل العميل».</div>;
  return (
    <div>
      <a href={src} target="_blank" rel="noreferrer" title="افتحها كبيرة" className="block overflow-hidden rounded-2xl bg-surface"><img src={src} alt={r.title} className="mx-auto max-h-56 w-full object-contain sm:max-h-80" /></a>
      {r.photos.length > 1 && <div className="mt-2 flex gap-2 overflow-x-auto">{r.photos.map((p, i) => <button key={p} type="button" aria-label={`صورة ${i + 1}`} aria-pressed={p === src} onClick={() => setAt(i)} className={cx('h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2', p === src ? 'border-[#F8620A]' : 'border-transparent')}><img src={p} alt="" className="h-full w-full object-cover" /></button>)}</div>}
    </div>
  );
}

const editOf = (r) => ({ title: r.title || '', kind: r.kind || '', audience: r.audience || '', brand: r.brand || '', size: r.size || '', color: r.color || '', qty: r.qty ?? '', budget: r.budget ?? '', link: r.link || '', details: r.details || '' });
function EditProduct({ r, seed, run, busy, onDone }) {
  const [f, setF] = useState({ ...editOf(r), ...seed }); const set = (k) => (e) => setF({ ...f, [k]: e.target.value }); const num = (k) => (e) => setF({ ...f, [k]: digits(e.target.value) });
  const save = async (e) => {
    e.preventDefault(); const old = editOf(r); const body = {};
    for (const [k, v] of Object.entries(f)) if (String(v) !== String(old[k])) body[k] = ['qty', 'budget'].includes(k) ? (v === '' ? null : Number(v)) : String(v).trim() || null;
    if (!Object.keys(body).length || await run('edit', '', body, 'اتحفظت التفاصيل', 'PATCH')) onDone();
  };
  return (
    <form onSubmit={save} className="space-y-3 rounded-2xl border border-line p-3">
      <Field label="اسم المنتج"><Input value={f.title} onChange={set('title')} required minLength={2} maxLength={120} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="النوع"><Select value={f.kind} onChange={set('kind')}><option value="">غير محدد</option>{Object.entries(KIND_AR).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        <Field label="لمين"><Select value={f.audience} onChange={set('audience')}><option value="">غير محدد</option>{Object.entries(AUDIENCE_AR).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        <Field label="الماركة"><Input value={f.brand} onChange={set('brand')} maxLength={60} /></Field>
        <Field label="المقاس"><Input value={f.size} onChange={set('size')} maxLength={30} /></Field>
        <Field label="اللون"><Input value={f.color} onChange={set('color')} maxLength={40} /></Field>
        <Field label="الكمية"><Input inputMode="numeric" value={f.qty} onChange={num('qty')} maxLength={3} /></Field>
      </div>
      <Field label="ميزانية العميل (ج.م)"><Input inputMode="numeric" value={f.budget} onChange={num('budget')} maxLength={6} /></Field>
      <Field label="لينك المنتج"><Input dir="ltr" type="url" value={f.link} onChange={set('link')} placeholder="https://" className="text-start" /></Field>
      <Field label="الوصف"><Textarea rows={3} value={f.details} onChange={set('details')} maxLength={800} /></Field>
      <div className="flex gap-2"><Button type="submit" size="sm" loading={busy === 'edit'}>حفظ</Button><Button size="sm" variant="ghost" onClick={onDone}>إلغاء</Button></div>
    </form>
  );
}

/** Do we already have something like it? Then there is nothing to bring: send him ours. */
function OnTwist({ r, run, busy }) {
  const [q, setQ] = useState(r.title); const [items, setItems] = useState(null); const [err, setErr] = useState('');
  const find = (text) => { setErr(''); setItems(null); api(`/search?q=${encodeURIComponent(text)}&limit=8`).then((d) => setItems(d.items || [])).catch(() => { setErr('البحث ما اشتغلش، جرّب تاني.'); setItems([]); }); };
  useEffect(() => { find(r.title); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) find(q.trim()); }} className="flex gap-2"><Input value={q} onChange={(e) => setQ(e.target.value)} aria-label="دوّر في منتجات تويست" className="!h-10" /><Button type="submit" size="sm" variant="outline" icon={Search}>دوّر</Button></form>
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      {!items ? <Skeleton className="mt-3 h-28 rounded-xl" /> : !items.length ? !err && <p className="mt-3 text-sm text-muted">مفيش حاجة شبهه عندنا.</p> : (
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{items.slice(0, 8).map((p) => {
          const link = `/s/${p.store.slug}/p/${p.slug}`;
          return <li key={p.id} className="flex min-w-0 flex-col rounded-xl border border-line p-1.5 text-[13px]"><a href={link} target="_blank" rel="noreferrer" className="min-w-0"><span className="block aspect-[4/5] overflow-hidden rounded-lg bg-surface">{p.image?.base && <img src={mediaUrl(p.image, 320)} alt="" loading="lazy" className="h-full w-full object-cover" />}</span><span className="mt-1 block truncate font-semibold">{p.name?.ar}</span><span className="block truncate text-muted">{egp(p.price)} · {p.store.name?.ar}</span></a><button type="button" disabled={!!busy} onClick={() => run(`p${p.id}`, '/message', { body: `لقينالك حاجة قريبة من طلبك: ${p.name?.ar} بـ ${egp(p.price)}\n${window.location.origin}${link}` }, 'اتبعت للعميل')} className="mt-auto min-h-9 rounded-lg pt-1 text-center font-bold text-[#B03A00] hover:underline disabled:opacity-50">ابعته للعميل</button></li>;
        })}</ul>
      )}
    </div>
  );
}

function Product({ r, run, busy }) {
  const toast = useToast(); const [edit, setEdit] = useState(null); const [reading, setReading] = useState(false); const [found, setFound] = useState(null); const [similar, setSimilar] = useState(false);
  const share = r.sharePhotos[0] && `${window.location.origin}${r.sharePhotos[0]}`; const words = [r.brand, r.title, r.color].filter(Boolean).join(' ');
  const read = async () => { setReading(true); try { setFound((await adminApi(`/sourcing/${r.id}/identify`, { method: 'POST' })).suggestion); } catch (e) { toast({ tone: 'error', title: e.message }); } setReading(false); };
  const rows = [['النوع', KIND_AR[r.kind]], ['لمين', AUDIENCE_AR[r.audience]], ['الماركة', r.brand], ['المقاس', r.size], ['اللون', r.color], ['الكمية', r.qty], ['ميزانية العميل', r.budget != null && egp(r.budget)]];
  return (
    <section className="min-w-0 space-y-4">
      <Gallery r={r} />
      {edit ? <EditProduct key={JSON.stringify(edit)} r={r} seed={edit} run={run} busy={busy} onDone={() => setEdit(null)} /> : (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2"><h3 className="font-bold">تفاصيل المنتج</h3><Button size="xs" variant="outline" icon={PencilLine} onClick={() => setEdit({})}>عدّل</Button></div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">{rows.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[13px] text-muted">{k}</dt><dd className={cx('break-words font-semibold', !v && 'font-normal text-muted')}>{v || 'مش معروف'}</dd></div>)}</dl>
          {r.details && <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-surface p-3 text-sm">{r.details}</p>}
          {r.link && <a href={r.link} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-9 items-center gap-1.5 break-all text-sm font-semibold text-[#B03A00]" dir="ltr"><ExternalLink className="h-4 w-4 shrink-0" />{r.link}</a>}
        </div>
      )}
      <div>
        <h3 className="mb-2 font-bold">اعرف المنتج</h3>
        <div className="flex flex-wrap gap-2">
          {share && <Button size="sm" variant="outline" icon={ScanSearch} href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer">دوّر بالصورة على جوجل</Button>}
          <Button size="sm" variant="outline" icon={Search} href={`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer">أسعاره على جوجل</Button>
          <Button size="sm" variant="outline" icon={ShoppingBag} aria-pressed={similar} onClick={() => setSimilar(!similar)}>شبهه على تويست</Button>
          {share && <Button size="sm" variant="outline" icon={Sparkles} loading={reading} onClick={read}>اقرا الصورة</Button>}
          {share && <Button size="sm" variant="ghost" icon={Download} href={share} download={`${r.number}.jpg`}>نزّل الصورة</Button>}
        </div>
        {found && <div className="mt-3 rounded-xl border border-line p-3 text-sm"><p className="font-bold">{found.title || 'مقدرش يحدد اسم'}</p>{found.details && <p className="mt-1 text-muted">{found.details}</p>}<div className="mt-2 flex gap-2"><Button size="xs" onClick={() => { setEdit({ ...(found.title ? { title: found.title } : {}), ...(found.details ? { details: [r.details, found.details].filter(Boolean).join('\n').slice(0, 800) } : {}) }); setFound(null); }}>راجعه وضيفه</Button><Button size="xs" variant="ghost" onClick={() => setFound(null)}>سيبه</Button></div></div>}
        {similar && <div className="mt-3 rounded-xl border border-line p-3"><OnTwist r={r} run={run} busy={busy} /></div>}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ the three jobs: the customer, the shops, the price */
function Customer({ r, run, busy, onChanged }) {
  const toast = useToast(); const { t } = useI18n(); const [pick, setPick] = useState(() => (r.asks.length ? [] : r.missing)); const [note, setNote] = useState(''); const open = ['new', 'info', 'quoted'].includes(r.status);
  const ask = async () => { if (await run('ask', '/ask', { fields: pick, note: note.trim() || undefined }, 'اتبعتله، وهيكمّلها من صفحة طلبه')) { setPick([]); setNote(''); } };
  const copy = () => navigator.clipboard?.writeText(trackUrl(r)).then(() => toast({ title: 'اتنسخ' })).catch(() => toast({ tone: 'error', title: 'مقدرتش أنسخ' }));
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-surface p-3 text-sm"><p className="font-bold">{r.name} · <span dir="ltr">{r.phone}</span></p><p className="mt-0.5 text-muted">{placeOf(r, t)}</p>
        <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" icon={MessageCircle} href={waLink(r.phone, customerText(r))} target="_blank" rel="noreferrer">واتساب بالكلام جاهز</Button><Button size="sm" variant="outline" icon={Phone} href={`tel:${r.phone}`}>اتصال</Button><Button size="sm" variant="ghost" icon={Copy} onClick={copy}>لينك طلبه</Button></div></div>
      {open && (
        <div>
          <h3 className="font-bold">اطلب منه اللي ناقص</h3>
          {r.asks.length > 0 && <p className="mt-1 text-sm text-muted">مستنيين منه: {r.asks.map((a) => ASK_AR[a.key]).join('، ')}. لو ما ردش ابعتله واتساب من فوق.</p>}
          <div className="mt-2 flex flex-wrap gap-2">{Object.entries(ASK_AR).map(([k, l]) => { const on = pick.includes(k); return <button key={k} type="button" aria-pressed={on} onClick={() => setPick(on ? pick.filter((x) => x !== k) : [...pick, k])} className={cx('min-h-10 rounded-full border px-3.5 text-sm font-semibold', on ? 'border-[#03244D] bg-[#03244D] text-white' : 'border-line-strong hover:border-fg')}>{l}</button>; })}</div>
          <div className="mt-2 flex items-end gap-2"><Textarea rows={1} value={note} onChange={(e) => setNote(e.target.value)} placeholder="سؤال تاني (اختياري)" aria-label="سؤال تاني" maxLength={600} /><Button size="sm" icon={HelpCircle} loading={busy === 'ask'} disabled={!pick.length && !note.trim()} onClick={ask} className="shrink-0">اسأله</Button></div>
        </div>
      )}
      <div><h3 className="mb-2 font-bold">الرسايل</h3><Chat r={r} path={`/sourcing/${r.id}`} onChanged={onChanged} onZoom={(u) => window.open(u, '_blank', 'noopener')} /></div>
    </div>
  );
}

function ShopAnswer({ r, a, run, busy, onUse }) {
  const [price, setPrice] = useState(a.price ?? ''); const [note, setNote] = useState(a.note || ''); const key = `a${a.id}`;
  const save = (answer, p = price) => run(key, `/stores/${a.id}`, { answer, price: answer === 'yes' && p !== '' ? Number(p) : null, note: note.trim() || undefined }, 'اتسجّل', 'PUT');
  const dirty = a.answer === 'yes' && (String(price) !== String(a.price ?? '') || note.trim() !== (a.note || ''));
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1"><b className="block truncate text-sm">{a.name}</b><span className="text-[13px] text-muted">اتسأل {fmtDateTime(a.at)}</span></span>
        {[['yes', 'عنده'], ['no', 'مش عنده']].map(([v, l]) => <button key={v} type="button" aria-pressed={a.answer === v} disabled={busy === key} onClick={() => save(a.answer === v ? null : v)} className={cx('min-h-9 rounded-full border px-3 text-[13px] font-semibold', a.answer === v ? (v === 'yes' ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-red-700 bg-red-700 text-white') : 'border-line-strong hover:border-fg')}>{l}</button>)}
      </div>
      {a.answer === 'yes' && <div className="mt-2 flex flex-wrap items-center gap-2"><Input inputMode="numeric" value={price} onChange={(e) => setPrice(digits(e.target.value))} placeholder="سعره" aria-label={`سعر ${a.name}`} maxLength={6} className="!h-10 !w-28" /><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة: المقاس، الميعاد" aria-label="ملاحظة" maxLength={300} className="!h-10 min-w-36 flex-1" />{dirty ? <Button size="sm" loading={busy === key} onClick={() => save('yes')}>حفظ</Button> : a.price != null && <Button size="sm" variant="outline" icon={Tag} onClick={() => onUse({ cost: a.price, supplier: a.name })}>سعّر منه</Button>}</div>}
    </li>
  );
}

function Shops({ r, run, busy, askReady, onChanged, onUse }) {
  const toast = useToast(); const { data } = useAdminApi('/stores');
  const [q, setQ] = useState(''); const [picked, setPicked] = useState([]); const [sending, setSending] = useState(false); const [errors, setErrors] = useState([]); const files = useRef(null); const [copied, setCopied] = useState(false);
  const stores = (data?.stores || []).filter((x) => x.status === 'active' && (x.whatsapp || x.phone)); const asked = new Set(r.asked.map((a) => a.id));
  const list = stores.filter((x) => !q || (x.name_ar || '').includes(q) || (x.name_en || '').toLowerCase().includes(q.toLowerCase())); const chosen = stores.filter((x) => picked.includes(x.id));
  const record = async (ids) => { try { await adminApi(`/sourcing/${r.id}/stores`, { method: 'POST', body: { storeIds: ids } }); onChanged(); } catch (e) { toast({ tone: 'error', title: e.message }); } };
  // الصورة بتتبعت كملف: على الموبايل بمشاركة واتساب (صورة + نص)، وعلى الكمبيوتر بتتنسخ وتلزّقها (Ctrl+V) في محادثة المحل اللي بتتفتح بالنص + لينك الصورة.
  const open = async (x, first = true) => {
    const name = x.name_ar || x.name_en;
    if (r.sharePhotos.length && !files.current) files.current = await photoFiles(r).catch(() => null);
    const f = files.current;
    if (f && window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [f.jpg] })) {
      try { await navigator.share({ files: [f.jpg], text: storeAsk(r, name, true) }); return true; } catch (e) { if (e?.name === 'AbortError') return false; }
    }
    if (f?.png && first) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': f.png })]); setCopied(true); } catch { /* the message carries the photo's link */ } }
    window.open(waLink(x.whatsapp || x.phone, storeAsk(r, name)), '_blank', 'noopener'); return true;
  };
  const openAll = async () => { setSending(true); const done = []; for (let i = 0; i < chosen.length; i++) { if (await open(chosen[i], i === 0)) done.push(chosen[i].id); await new Promise((ok) => { setTimeout(ok, 400); }); } if (done.length) await record(done); setPicked((a) => a.filter((id) => !done.includes(id))); setSending(false); };
  // إرسال أوتوماتيك من واتساب المنصة (قالب معتمد بصورة): من غير ما تفتح واتساب ولا تلزّق.
  const auto = async () => {
    setSending(true); setErrors([]);
    try {
      const { results } = await adminApi(`/sourcing/${r.id}/ask-stores`, { method: 'POST', body: { storeIds: picked } }); const ok = results.filter((x) => x.ok);
      setErrors(results.filter((x) => !x.ok)); toast({ tone: ok.length === results.length ? 'success' : 'error', title: `اتبعت لـ ${fmtNum(ok.length)} من ${fmtNum(results.length)} محل` });
      setPicked((a) => a.filter((id) => !ok.some((x) => x.id === id))); onChanged();
    } catch (e) { toast({ tone: 'error', title: e.message }); }
    setSending(false);
  };
  return (
    <div className="space-y-4">
      {r.asked.length > 0 && <div><h3 className="font-bold">ردود المحلات</h3><ul className="divide-y divide-line">{[...r.asked].sort((a, b) => (b.answer === 'yes') - (a.answer === 'yes') || (a.price ?? 1e9) - (b.price ?? 1e9)).map((a) => <ShopAnswer key={`${a.id}-${a.answer}-${a.price}`} r={r} a={a} run={run} busy={busy} onUse={onUse} />)}</ul></div>}
      <div>
        <h3 className="font-bold">{r.asked.length ? 'اسأل محلات تانية' : 'اسأل المحلات عنه'}</h3><p className="mt-0.5 text-[13px] text-muted">المحل بيوصله المنتج وصورته بس، من غير ميزانية العميل ولا بياناته.</p>
        <div className="relative mt-2"><Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر على محل" aria-label="دوّر على محل" className="h-11 w-full rounded-xl border border-line-strong bg-transparent ps-9 pe-3 text-sm" /></div>
        <div className="mt-2 flex items-center justify-between text-[13px]"><span className="text-muted">{data ? `${fmtNum(list.length)} محل` : 'بحمّل المحلات…'}</span><span className="flex gap-4 font-semibold"><button type="button" className="min-h-9 text-[#B03A00]" onClick={() => setPicked((a) => [...new Set([...a, ...list.filter((x) => !asked.has(x.id)).map((x) => x.id)])].slice(0, 40))}>اختار اللي ما اتسألوش</button>{picked.length > 0 && <button type="button" className="text-muted" onClick={() => setPicked([])}>مسح</button>}</span></div>
        <div className="mt-1 max-h-64 divide-y divide-line overflow-auto rounded-xl border border-line">
          {list.map((x) => <label key={x.id} className={cx('flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm hover:bg-fg/[0.04]', picked.includes(x.id) && 'bg-[#FFF3EB]')}><input type="checkbox" className="h-5 w-5 shrink-0 accent-[#F8620A]" checked={picked.includes(x.id)} onChange={() => setPicked((a) => (a.includes(x.id) ? a.filter((i) => i !== x.id) : [...a, x.id]))} /><span className="min-w-0 flex-1 truncate font-medium">{x.name_ar || x.name_en}</span>{asked.has(x.id) && <span className="shrink-0 text-[13px] text-emerald-700">اتسأل</span>}</label>)}
          {data && !list.length && <p className="p-4 text-center text-sm text-muted">مفيش محل بالاسم ده.</p>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {askReady && <Button size="sm" icon={Send} loading={sending} disabled={!picked.length} onClick={auto}>ابعت تلقائي{picked.length ? ` لـ ${fmtNum(picked.length)}` : ''}</Button>}
          <Button size="sm" variant={askReady ? 'outline' : 'primary'} icon={MessageCircle} loading={sending && !askReady} disabled={!picked.length || sending} onClick={openAll}>افتح واتساب{picked.length ? ` لـ ${fmtNum(picked.length)}` : ''}</Button>
        </div>
        {picked.length > 1 && !askReady && <p className="mt-2 text-[13px] text-muted">لو المتصفح فتح محادثة واحدة بس، اسمح بالنوافذ المنبثقة أو ابعت لمحل محل.</p>}
        {copied && <p role="status" className="mt-2 rounded-xl bg-emerald-50 p-2.5 text-sm font-semibold text-emerald-900">الصورة اتنسخت: اعمل Ctrl+V في الشات وهتتبعت مع الرسالة.</p>}
        {errors.length > 0 && <ul className="mt-2 space-y-1 text-sm text-red-700">{errors.map((x) => <li key={x.id}>{x.name || `محل ${x.id}`}: {x.error}</li>)}</ul>}
      </div>
    </div>
  );
}

function Price({ r, run, busy, seed }) {
  const start = () => ({ price: r.quote_price ?? '', days: r.quote_days ?? '', cost: r.cost_price ?? '', supplier: r.supplier || '', note: r.admin_note || '' });
  const [f, setF] = useState(start); const num = (k) => (e) => setF({ ...f, [k]: digits(e.target.value) }); const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { if (seed) setF((x) => ({ ...x, cost: seed.cost, supplier: seed.supplier })); }, [seed]);
  const price = Number(f.price) || 0; const cost = Number(f.cost) || 0; const gain = price - cost; const locked = ['ordered', 'arrived', 'delivered'].includes(r.status);
  const send = () => run('quote', '/quote', { price, days: f.days === '' ? undefined : Number(f.days), cost: f.cost === '' ? undefined : cost, supplier: f.supplier.trim() || undefined, note: f.note.trim() }, 'السعر وصل للعميل');
  return (
    <div className="space-y-4">
      {r.quote_price != null && <p className="rounded-xl bg-surface p-3 text-sm">آخر سعر اتبعت: <b>{egp(r.quote_price)}</b> · {r.status === 'quoted' ? 'مستنيين رده' : r.status === 'cancelled' ? 'الطلب ملغي' : r.status === 'new' ? 'طلب تعديل، شوف رسالته' : 'العميل وافق'}</p>}
      {!locked && <>
        <div className="grid grid-cols-2 gap-3">
          <Field label="هيتكلف عليك (ج.م)" hint="العميل مش بيشوفه"><Input inputMode="numeric" value={f.cost} onChange={num('cost')} maxLength={6} /></Field>
          <Field label="هتجيبه منين" hint="العميل مش بيشوفه"><Input value={f.supplier} onChange={set('supplier')} maxLength={80} /></Field>
        </div>
        {cost > 0 && <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">مكسبك:</span>{[10, 15, 20, 30].map((p) => { const v = Math.ceil((cost * (1 + p / 100)) / 5) * 5; return <button key={p} type="button" aria-pressed={price === v} onClick={() => setF({ ...f, price: v })} className={cx('min-h-9 rounded-full border px-3 text-[13px] font-semibold', price === v ? 'border-[#03244D] bg-[#03244D] text-white' : 'border-line-strong hover:border-fg')}>{p}٪ ({egp(v)})</button>; })}</div>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="السعر للعميل (ج.م)"><Input inputMode="numeric" value={f.price} onChange={num('price')} maxLength={6} /></Field>
          <Field label="يوصله خلال كام يوم"><Input inputMode="numeric" value={f.days} onChange={num('days')} maxLength={3} /></Field>
        </div>
        {price > 0 && cost > 0 && <p className={cx('text-sm font-semibold', gain > 0 ? 'text-emerald-700' : 'text-red-700')}>{gain > 0 ? `هتكسب ${egp(gain)}` : gain < 0 ? `هتخسر ${egp(-gain)}` : 'من غير مكسب'}</p>}
        {r.budget != null && price > r.budget && <p className="text-sm text-[#B03A00]">أعلى من ميزانيته بـ {egp(price - r.budget)}.</p>}
        <Field label="كلمة مع السعر" optional="اختياري"><Textarea rows={2} value={f.note} onChange={set('note')} placeholder="مثال: نفس الموديل بس خامته أتقل" maxLength={600} /></Field>
        <div className="flex flex-wrap gap-2"><Button icon={Send} loading={busy === 'quote'} disabled={!price} onClick={send}>ابعت السعر للعميل</Button>{r.status === 'quoted' && <Button variant="outline" icon={MessageCircle} href={waLink(r.phone, customerText(r))} target="_blank" rel="noreferrer">فكّره واتساب</Button>}</div>
      </>}
      {locked && <dl className="grid grid-cols-2 gap-3 text-sm">{[['التكلفة', r.cost_price != null && egp(r.cost_price)], ['المورّد', r.supplier], ['المكسب', r.cost_price != null && r.quote_price != null && egp(r.quote_price - r.cost_price)]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>}
    </div>
  );
}

function TeamNote({ r, run, busy }) {
  const [note, setNote] = useState(r.team_note || '');
  return <Fold title={<span className="inline-flex items-center gap-2"><Lock className="h-4 w-4" />ملاحظة لينا بس{r.team_note ? `: ${r.team_note.slice(0, 40)}` : ''}</span>}><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} aria-label="ملاحظة داخلية" placeholder="العميل مش بيشوفها" maxLength={1000} /><Button size="sm" className="mt-2" loading={busy === 'team'} disabled={note.trim() === (r.team_note || '')} onClick={() => run('team', '', { team_note: note.trim() || null }, 'اتحفظت', 'PATCH')}>حفظ</Button></Fold>;
}

const StatusPick = ({ r, run, busy }) => <select value={r.status} disabled={busy === 'status'} onChange={(e) => run('status', '', { status: e.target.value }, 'اتغيّرت الحالة والعميل اتبلّغ', 'PATCH')} aria-label="حالة الطلب" className="h-10 rounded-xl border border-line-strong bg-elevated px-3 text-sm font-semibold">{Object.entries(SRC_STATUS_AR).map(([s, l]) => <option key={s} value={s}>{l}</option>)}</select>;

const startTab = (r) => (r.unread || r.missing.length || r.status === 'info' ? 'customer' : r.status === 'new' && !r.asked.some((a) => a.answer === 'yes') ? 'shops' : 'price');
function Workbench({ r, onClose, askReady, onChanged }) {
  const [busy, run] = useSave(r, onChanged); const [tab, setTab] = useState(() => startTab(r)); const [seed, setSeed] = useState(null); const next = NEXT[r.status]; const yes = r.asked.filter((a) => a.answer === 'yes').length;
  useEffect(() => { if (r.unread) adminApi(`/sourcing/${r.id}/seen`, { method: 'POST' }).then(onChanged).catch(() => {}); }, [r.id, r.unread]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabs = [['customer', 'العميل', HelpCircle, r.missing.length ? `${fmtNum(r.missing.length)} ناقص` : ''], ['shops', 'المحلات', Store, r.asked.length ? `${fmtNum(yes)}/${fmtNum(r.asked.length)}` : ''], ['price', 'السعر', Tag, '']];
  return (
    <Sheet open onClose={onClose} title={r.title} description={`${r.number} · ${fmtDateTime(r.created_at)}${r.source === 'moda' ? ' · من المساعد الذكي' : r.source === 'search' ? ' · من البحث' : ''}`} size="xl" side="auto" desktop="center"
      footer={<div className="flex flex-wrap items-center gap-2"><StatusPick r={r} run={run} busy={busy} />{next && <Button size="sm" loading={busy === 'next'} onClick={() => run('next', '', { status: next[0] }, 'اتسجّل والعميل اتبلّغ', 'PATCH')}>{next[1]}</Button>}<DeleteButton path={`/sourcing/${r.id}`} what="الطلب ده" onDone={() => { onClose(); onChanged(); }} className="ms-auto" /></div>}>
      <div className="grid gap-6 py-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Product r={r} run={run} busy={busy} />
        <section className="min-w-0">
          <div role="tablist" aria-label="خطوات الطلب" className="mb-4 grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1">{tabs.map(([v, l, Icon, n]) => <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={cx('flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-sm font-bold sm:flex-row sm:gap-2', tab === v ? 'bg-elevated text-fg shadow-sm' : 'text-muted hover:text-fg')}><span className="inline-flex items-center gap-1.5"><Icon className="h-4 w-4" />{l}</span>{n && <span className="text-xs font-semibold text-[#B03A00]">{n}</span>}</button>)}</div>
          {tab === 'customer' && <Customer key={`c-${r.missing.join()}`} r={r} run={run} busy={busy} onChanged={onChanged} />}
          {tab === 'shops' && <Shops r={r} run={run} busy={busy} askReady={askReady} onChanged={onChanged} onUse={(s) => { setSeed({ ...s }); setTab('price'); }} />}
          {tab === 'price' && <Price r={r} run={run} busy={busy} seed={seed} />}
          <TeamNote key={`n-${r.team_note || ''}`} r={r} run={run} busy={busy} />
        </section>
      </div>
    </Sheet>
  );
}

/** The list: enough to know the item at a glance, what is missing, and the one thing to do next. */
function Row({ r, pick, onChanged, onOpen }) {
  const { t } = useI18n(); const [busy, run] = useSave(r, onChanged); const next = NEXT[r.status]; const facts = factsOf(r); const yes = r.asked.filter((a) => a.answer === 'yes').length;
  const todo = r.unread ? 'شوف رده' : r.status === 'new' ? (r.missing.length ? 'كمّل التفاصيل' : yes ? 'ابعت السعر' : r.asked.length ? 'سجّل ردود المحلات' : 'اسأل المحلات') : r.status === 'info' ? 'تابع مع العميل' : 'افتح الطلب';
  return (
    <li className={cx('rounded-2xl border bg-elevated p-3 sm:p-4', r.unread ? 'border-[#F8620A]' : 'border-line')}>
      <div className="flex gap-3 sm:gap-4">
        <button type="button" onClick={onOpen} aria-label={`افتح ${r.title}`} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-surface sm:h-28 sm:w-28">{r.photo ? <img src={r.photo} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-muted"><PackagePlus className="h-7 w-7" /></span>}{r.photos.length > 1 && <span className="absolute bottom-1 end-1 rounded-md bg-black/65 px-1.5 text-xs font-bold text-white">{fmtNum(r.photos.length)}</span>}</button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><PickBox pick={pick} id={r.id} label={r.title} /><button type="button" onClick={onOpen} className="min-w-0 max-w-full truncate text-start text-lg font-bold hover:text-[#B03A00]">{r.title}</button><Badge tone={TONE[r.status]} dot>{SRC_STATUS_AR[r.status]}</Badge>{r.unread && <Badge tone="warning">رد جديد</Badge>}</div>
          {facts.length > 0 && <p className="mt-1 text-sm">{facts.join(' · ')}</p>}
          {r.details && <p className="mt-1 line-clamp-2 text-sm text-muted">{r.details}</p>}
          <p className="mt-1 text-[13px] text-muted">{r.name} · {placeOf({ ...r, address: '' }, t)} · {fmtDateTime(r.created_at)}</p>
          <p className="mt-1 text-sm">{[r.budget != null && `ميزانيته ${egp(r.budget)}`, r.quote_price != null && `سعرك ${egp(r.quote_price)}`, r.cost_price != null && r.quote_price != null && `مكسبك ${egp(r.quote_price - r.cost_price)}`, r.asked.length > 0 && (yes ? `عند ${fmtNum(yes)} من ${fmtNum(r.asked.length)} محل اتسألوا` : `اتسأل ${fmtNum(r.asked.length)} محل`)].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {r.missing.length > 0 && ['new', 'info'].includes(r.status) && <p className="mt-3 text-sm font-semibold text-[#B03A00]">ناقص: {r.missing.map((k) => ASK_AR[k]).join('، ')}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onOpen}>{todo}</Button>
        {next && <Button size="sm" variant="outline" loading={busy === 'next'} onClick={() => run('next', '', { status: next[0] }, 'اتسجّل والعميل اتبلّغ', 'PATCH')}>{next[1]}</Button>}
        <Button size="sm" variant="outline" icon={MessageCircle} href={waLink(r.phone, customerText(r))} target="_blank" rel="noreferrer">واتساب</Button>
        <Button size="sm" variant="ghost" icon={Phone} href={`tel:${r.phone}`}>اتصال</Button>
      </div>
    </li>
  );
}

export default function Sourcing() {
  const [status, setStatus] = useState('all'); const [open, setOpen] = useState(null); const [q, setQ] = useState('');
  const { data, error, loading, reload } = useAdminApi(`/sourcing?status=${status}`, { every: 60000 });
  const items = useMemo(() => { const w = q.trim().toLowerCase(); return (data?.items || []).filter((r) => !w || [r.title, r.number, r.name, r.phone, r.brand].some((v) => String(v || '').toLowerCase().includes(w))); }, [data, q]);
  const pick = usePicker(items); const [kept, setKept] = useState(null);
  const actions = [
    { key: 'status', label: 'غيّر الحالة', icon: ListChecks, variant: 'primary', ask: { title: 'الحالة الجديدة', options: Object.entries(SRC_STATUS_AR) }, run: (r, s) => adminApi(`/sourcing/${r.id}`, { method: 'PATCH', body: { status: s } }), done: 'اتغيّرت الحالة' },
    { key: 'del', label: 'حذف', icon: Trash2, danger: true, run: (r) => adminApi(`/sourcing/${r.id}`, { method: 'DELETE' }), done: 'اتحذفوا' },
  ];
  // The open request can leave the filtered list the moment its status changes: keep showing it, not a sheet that vanishes.
  const live = open && data?.items.find((r) => r.id === open); const current = open ? live || kept : null;
  const changed = () => { reload(); if (open && status !== 'all') adminApi('/sourcing?status=all').then((d) => { const x = d.items.find((r) => r.id === open); if (x) setKept(x); }).catch(() => {}); };
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const c = data?.counts || {};
  return (
    <div>
      <PageHeader title="طلبات من برّه بنها" subtitle="حاجات الزباين مش لاقيينها في المحلات: اعرف المنتج بالظبط، اسأل المحلات عنه، وابعت السعر للعميل." />
      <div className="mb-3"><FilterTabs value={status} onChange={setStatus} options={[{ value: 'all', label: 'الكل', count: c.all || 0 }, ...Object.entries(SRC_STATUS_AR).map(([v, label]) => ({ value: v, label, count: c[v] || 0 }))]} /></div>
      {(c.all || 0) > 5 && <div className="relative mb-3 sm:max-w-sm"><Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر بالمنتج أو العميل أو الرقم" aria-label="دوّر في الطلبات" className="h-11 w-full rounded-xl border border-line-strong bg-elevated ps-9 pe-3 text-sm" /></div>}
      <PickBar pick={pick} actions={actions} onDone={reload} />
      <PickAll pick={pick} />
      {loading && !data ? <Skeleton className="h-48 w-full rounded-2xl" /> : !items.length ? <EmptyState icon={PackagePlus} title="مفيش طلبات" body={q ? 'جرّب كلمة تانية.' : 'لما عميل يطلب حاجة مش موجودة في بنها هتظهر هنا.'} /> : (
        <ul className="space-y-3">{items.map((r) => <Row key={r.id} r={r} pick={pick} onChanged={reload} onOpen={() => { setKept(r); setOpen(r.id); }} />)}</ul>
      )}
      {current && <Workbench key={current.id} r={current} askReady={!!data?.askReady} onChanged={changed} onClose={() => setOpen(null)} />}
    </div>
  );
}
