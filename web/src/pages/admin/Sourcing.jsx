import { useRef, useState } from 'react';
import { Phone, MessageCircle, PackagePlus, ExternalLink, FileText, Copy, Send, Search, ListChecks, Trash2 } from 'lucide-react';
import { PageHeader, FilterTabs } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Input, Textarea, Select } from '../../components/ui/Field.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import DeleteButton from './DeleteButton.jsx';
import { usePicker, PickAll, PickBar, PickBox } from '../../components/dash/Picker.jsx';
import { adminApi, useAdminApi, fmtNum, fmtDateTime, waLink } from './adminApi.js';

export const SRC_STATUS_AR = { new: 'جديد', quoted: 'اتبعت السعر', approved: 'العميل وافق', ordered: 'اتطلب', arrived: 'وصل (للمعاينة)', delivered: 'اتسلّم', cancelled: 'ملغي' };
const TONE = { new: 'warning', quoted: 'info', approved: 'success', ordered: 'violet', arrived: 'info', delivered: 'success', cancelled: 'danger' };


const DetailLine = ({ label, children }) => (children ? <div className="flex gap-3 border-b border-line py-2 text-sm last:border-0"><dt className="w-28 shrink-0 text-muted">{label}</dt><dd className="min-w-0 flex-1 break-words">{children}</dd></div> : null);

/** رسالة للمحلات: بتسأل لو الحاجة متاحة عندهم وبكام. من غير الميزانية ولا بيانات العميل. */
function storeAsk(r, storeName, withImage = false) {
  const photo = r.photo && !withImage ? `${location.origin}/api/sourcing/${r.track_token}/photo` : '';
  return [
    `أهلاً ${storeName}،`,
    'عندنا طلب من عميل وعايزين نعرف لو متاح عندكم:',
    `المنتج: ${r.title}`,
    r.details && `التفاصيل: ${r.details}`,
    r.size && `المقاس: ${r.size}`,
    r.color && `اللون: ${r.color}`,
    r.link && `لينك المنتج: ${r.link}`,
    photo && `الصورة: ${photo}`,
    'لو متاح ابعتلنا سعره وتفاصيل التوفر. شكراً من Twist.',
  ].filter(Boolean).join('\n');
}

/** الصورة كملف (JPEG) من اللي متخزن في الطلب، وكـPNG للنسخ في الحافظة (المتصفحات بتقبل PNG بس). */
async function photoFiles(r) {
  const blob = await (await fetch(r.photo)).blob();
  const png = await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); c.toBlob(resolve, 'image/png'); };
    img.onerror = () => resolve(null);
    img.src = r.photo;
  });
  return { jpg: new File([blob], `${r.number}.jpg`, { type: blob.type || 'image/jpeg' }), png };
}

/** تفاصيل الطلب + إرسال الطلب لمحلات. عمودين على الشاشة الكبيرة (التفاصيل | المحلات)، وعمود واحد على الموبايل، وزرار الإرسال ثابت تحت. */
function DetailsSheet({ r, onClose, trackLink, askReady, onChanged }) {
  const toast = useToast();
  const { data } = useAdminApi('/stores');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState([]);
  const [sent, setSent] = useState([]);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);
  const [asked, setAsked] = useState(() => (r.asked || []).map((a) => a.id)); // المحلات اللي اتبعتلها الطلب أوتوماتيك قبل كده
  const files = useRef(null);
  const address = [r.address, r.city, r.governorate].filter(Boolean).join('، ');
  const stores = (data?.stores || []).filter((x) => x.status === 'active' && (x.whatsapp || x.phone));
  const list = stores.filter((x) => !q || (x.name_ar || '').includes(q) || (x.name_en || '').toLowerCase().includes(q.toLowerCase()));
  const chosen = stores.filter((x) => picked.includes(x.id));
  const toggle = (id) => setPicked((a) => (a.includes(id) ? a.filter((i) => i !== id) : [...a, id]));
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast({ title: 'اتنسخ' }); } catch { toast({ tone: 'error', title: 'مقدرتش أنسخ' }); } };
  const mark = (x) => setSent((a) => (a.includes(x.id) ? a : [...a, x.id]));
  const ensureFiles = async () => { if (!files.current && r.photo) files.current = await photoFiles(r).catch(() => null); return files.current; };
  // الصورة بتتبعت كملف: على الموبايل بمشاركة واتساب (صورة + نص)، وعلى الكمبيوتر بتتنسخ وتلزّقها (Ctrl+V) في محادثة المحل اللي بتتفتح بالنص + لينك الصورة.
  const open = async (x, { copy: doCopy = true } = {}) => {
    const name = x.name_ar || x.name_en; const f = r.photo ? await ensureFiles() : null;
    if (f && window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [f.jpg] })) {
      try { await navigator.share({ files: [f.jpg], text: storeAsk(r, name, true) }); mark(x); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    if (f?.png && doCopy) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': f.png })]); setCopied(true); toast({ title: 'الصورة اتنسخت: اعمل Paste (Ctrl+V) في الشات وهتتبعت' }); } catch { toast({ tone: 'error', title: 'مقدرتش أنسخ الصورة، هتبعت لينكها في الرسالة' }); } }
    window.open(waLink(x.whatsapp || x.phone, storeAsk(r, name)), '_blank', 'noopener'); mark(x);
  };
  const sendAll = async () => { for (let i = 0; i < chosen.length; i++) { await open(chosen[i], { copy: i === 0 }); await new Promise((ok) => setTimeout(ok, 500)); } };
  // إرسال أوتوماتيك من واتساب المنصة (قالب معتمد بصورة): من غير ما تفتح واتساب ولا تلزّق.
  const sendAuto = async () => {
    setBusy(true); setResults(null);
    try {
      const out = await adminApi(`/sourcing/${r.id}/ask-stores`, { method: 'POST', body: { storeIds: chosen.map((x) => x.id) } });
      setResults(out.results); setAsked(out.asked.map((a) => a.id));
      const okN = out.results.filter((x) => x.ok).length;
      toast({ tone: okN === out.results.length ? 'success' : 'error', title: okN === out.results.length ? `اتبعت لـ ${fmtNum(okN)} محل` : `اتبعت لـ ${fmtNum(okN)} من ${fmtNum(out.results.length)}، راجع الأخطاء` });
      if (okN) setPicked((a) => a.filter((id) => !out.results.some((x) => x.id === id && x.ok)));
      onChanged?.();
    } catch (e) { toast({ tone: 'error', title: e.message || 'مقدرتش أبعت' }); }
    setBusy(false);
  };
  return (
    <Sheet open onClose={onClose} title={r.title} description={`${r.number} · ${fmtDateTime(r.created_at)}`} size="xl" side="auto" desktop="center"
      footer={(
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted sm:max-w-xs">{chosen.length ? `اخترت ${fmtNum(chosen.length)} محل. الميزانية وبيانات العميل مش بتتبعت.` : 'اختار المحلات اللي عايز تبعتلها الطلب.'}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {askReady && <Button size="lg" icon={Send} loading={busy} disabled={!chosen.length} onClick={sendAuto} className="w-full sm:w-auto">{chosen.length ? `ابعت تلقائي لـ ${fmtNum(chosen.length)} محل` : 'ابعت تلقائي'}</Button>}
            <Button size="lg" variant={askReady ? 'outline' : 'primary'} icon={MessageCircle} disabled={!chosen.length || busy} onClick={sendAll} className="w-full sm:w-auto">{askReady ? 'افتح واتساب بنفسي' : (chosen.length ? `ابعت لـ ${fmtNum(chosen.length)} محل على واتساب` : 'ابعت للمحلات')}</Button>
          </div>
        </div>
      )}>
      <div className="grid gap-6 py-4 md:grid-cols-2">
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2"><Badge tone={TONE[r.status]} dot>{SRC_STATUS_AR[r.status]}</Badge>{r.source === 'moda' ? <span className="text-xs text-muted">من المساعد الذكي</span> : r.source === 'search' ? <span className="text-xs text-muted">من البحث</span> : null}</div>
          {r.photo && <a href={`/api/sourcing/${r.track_token}/photo`} target="_blank" rel="noreferrer" className="block"><img src={r.photo} alt="" className="mx-auto max-h-56 w-full rounded-2xl bg-sunken object-contain sm:max-h-72" /></a>}
          <dl>
            <DetailLine label="الطلب">{r.title}</DetailLine>
            <DetailLine label="التفاصيل"><span className="whitespace-pre-line">{r.details}</span></DetailLine>
            <DetailLine label="المقاس">{r.size}</DetailLine>
            <DetailLine label="اللون">{r.color}</DetailLine>
            <DetailLine label="الميزانية">{r.budget != null ? `${fmtNum(r.budget)} ج.م` : null}</DetailLine>
            <DetailLine label="لينك المنتج">{r.link ? <a href={r.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-brand" dir="ltr"><ExternalLink className="h-3.5 w-3.5 shrink-0" />{r.link}</a> : null}</DetailLine>
            <DetailLine label="السعر المبعوت">{r.quote_price != null ? `${fmtNum(r.quote_price)} ج.م` : 'لسه ما اتبعتش'}</DetailLine>
            <DetailLine label="رسالة للعميل">{r.admin_note}</DetailLine>
            <DetailLine label="العميل">{r.name}</DetailLine>
            <DetailLine label="الموبايل"><span dir="ltr">{r.phone}</span></DetailLine>
            <DetailLine label="العنوان">{address}</DetailLine>
            <DetailLine label="آخر تحديث">{fmtDateTime(r.updated_at)}</DetailLine>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" icon={Phone} href={`tel:${r.phone}`}>اتصال</Button>
            <Button size="sm" variant="outline" icon={MessageCircle} href={waLink(r.phone, `أهلاً ${r.name}، بخصوص طلبك (${r.title}) من Twist. تابع الطلب من هنا: ${trackLink}`)} target="_blank" rel="noreferrer">واتساب العميل</Button>
            <Button size="sm" variant="outline" icon={Copy} onClick={() => copy(trackLink)}>انسخ لينك المتابعة</Button>
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-line p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-base font-bold"><Send className="h-4 w-4 text-brand" />ابعت الطلب لمحلات</h3>
            {chosen.length > 0 && <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-bold text-brand">{fmtNum(chosen.length)} محل</span>}
          </div>
          <p className="mt-1 text-xs text-muted">هيتجهز لكل محل رسالة واتساب بتفاصيل الطلب وبتسأله لو متاح وبكام. الصورة بتتبعت معاها.</p>
          <div className="relative mt-3"><Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر على محل" className="h-11 w-full rounded-xl border border-line bg-transparent ps-9 pe-3 text-sm" /></div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-muted">{data ? `${fmtNum(list.length)} محل` : 'بحمّل المحلات…'}</span>
            <span className="flex gap-3 font-semibold">
              <button type="button" className="text-brand" onClick={() => setPicked((a) => [...new Set([...a, ...list.map((x) => x.id)])])}>اختار الكل</button>
              <button type="button" className="text-muted" onClick={() => setPicked([])}>مسح</button>
            </span>
          </div>
          <div className="mt-2 max-h-[38dvh] divide-y divide-line overflow-auto rounded-xl border border-line md:max-h-[44dvh]">
            {list.map((x) => (
              <label key={x.id} className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 text-sm hover:bg-fg/[0.04] ${picked.includes(x.id) ? 'bg-brand/[0.06]' : ''}`}>
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--brand,#e86a1a)]" checked={picked.includes(x.id)} onChange={() => toggle(x.id)} />
                <span className="min-w-0 flex-1 truncate font-medium">{x.name_ar || x.name_en}</span>
                {asked.includes(x.id) ? <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">اتبعتله ✓</span> : sent.includes(x.id) ? <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">اتفتح</span> : null}
              </label>
            ))}
            {data && !list.length && <p className="p-4 text-center text-sm text-muted">مفيش محل بالاسم ده.</p>}
          </div>
          {!askReady && <p className="mt-3 rounded-xl bg-amber-50 p-2.5 text-xs leading-relaxed text-amber-900">الإرسال التلقائي مش مفعّل لسه: محتاج قالب واتساب معتمد من ميتا (اسمه في <span dir="ltr">WA_SOURCING_TEMPLATE</span>). لحد ما يتفعّل، الزرار بيفتح واتساب عندك.</p>}
          {results && <ul className="mt-3 space-y-1 rounded-xl border border-line p-2.5 text-sm">{results.map((x) => <li key={x.id} className={x.ok ? 'text-emerald-700' : 'text-red-700'}>{x.ok ? '✓' : '✗'} {x.name || `محل ${x.id}`}{x.error ? ` — ${x.error}` : ' — اتبعت'}</li>)}</ul>}
          {copied && <div role="status" className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold leading-relaxed text-emerald-900">✅ الصورة اتنسخت. في واتساب اعمل <span dir="ltr">Paste (Ctrl+V)</span> في الشات وهتتبعت الصورة مع الرسالة. ولو ما عملتش Paste، المحل هيلاقي لينك الصورة في الرسالة.</div>}
          {chosen.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-xs text-muted">لو المتصفح منع فتح أكتر من نافذة، دوس على اسم كل محل لوحده:</p>
              <div className="flex flex-wrap gap-1.5">{chosen.map((x) => <Button key={x.id} size="xs" variant="outline" icon={MessageCircle} onClick={() => open(x)}>{x.name_ar || x.name_en}</Button>)}</div>
            </div>
          )}
        </section>
      </div>
    </Sheet>
  );
}

function Row({ r, pick, onChanged, askReady }) {
  const toast = useToast();
  const [price, setPrice] = useState(r.quote_price ?? '');
  const [note, setNote] = useState(r.admin_note || '');
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(false);
  const patch = async (body, label) => {
    setBusy(label);
    try { await adminApi(`/sourcing/${r.id}`, { method: 'PATCH', body }); toast({ title: 'اتحفظ' }); onChanged(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const address = [r.address, r.city, r.governorate].filter(Boolean).join('، ');
  const trackLink = `${location.origin}/request/${r.track_token}`;
  return (
    <li className="rounded-2xl border border-line bg-elevated p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PickBox pick={pick} id={r.id} label={r.title} />
        <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 flex-1 items-center gap-2 text-start text-lg font-semibold hover:text-brand"><PackagePlus className="h-4 w-4 text-brand" />{r.title}</button>
        <Badge tone={TONE[r.status]} dot>{SRC_STATUS_AR[r.status]}</Badge>
      </div>
      <p className="mt-1 text-sm text-muted"><span dir="ltr">{r.number}</span> · {fmtDateTime(r.created_at)}{r.source === 'moda' ? ' · من المساعد الذكي' : r.source === 'search' ? ' · من البحث' : ''}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        {r.photo && <a href={`/api/sourcing/${r.track_token}/photo`} target="_blank" rel="noreferrer"><img src={r.photo} alt="" className="h-24 w-24 rounded-xl object-cover" /></a>}
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          {r.details && <p className="whitespace-pre-line">{r.details}</p>}
          <p className="text-muted">{[r.size && `المقاس: ${r.size}`, r.color && `اللون: ${r.color}`, r.budget != null && `الميزانية: ${fmtNum(r.budget)} ج.م`].filter(Boolean).join(' · ')}</p>
          {r.link && <a href={r.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand"><ExternalLink className="h-3.5 w-3.5" />لينك المنتج</a>}
          <p className="rounded-lg bg-amber-50 p-2.5 text-amber-900">{r.name} · <span dir="ltr">{r.phone}</span><br />{address}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="xs" variant="primary" icon={FileText} onClick={() => setOpen(true)}>تفاصيل الطلب</Button>
        <Button size="xs" variant="outline" icon={Phone} href={`tel:${r.phone}`}><span dir="ltr">{r.phone}</span></Button>
        <Button size="xs" variant="outline" icon={MessageCircle} href={waLink(r.phone, `أهلاً ${r.name}، بخصوص طلبك (${r.title}) من Twist. تابع الطلب من هنا: ${trackLink}`)} target="_blank" rel="noreferrer">واتساب</Button>
        <select value={r.status} onChange={(e) => patch({ status: e.target.value }, 'status')} disabled={busy === 'status'} aria-label="حالة الطلب" className="h-8 rounded-lg border border-line bg-elevated px-2 text-[13px] font-semibold text-fg">
          {Object.entries(SRC_STATUS_AR).map(([s, label]) => <option key={s} value={s}>الحالة: {label}</option>)}
        </select>
        <DeleteButton path={`/sourcing/${r.id}`} what="الطلب ده" onDone={onChanged} className="ms-auto" />
      </div>
      <div className="mt-3 space-y-2 border-t border-line pt-3">
        <div className="flex items-center gap-2">
          <Input dir="ltr" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} placeholder="السعر للعميل (ج.م)" className="!h-10 text-start sm:max-w-56" />
          <Button size="sm" variant="outline" className="shrink-0" loading={busy === 'quote'} disabled={price === '' || Number(price) === r.quote_price} onClick={() => patch({ quote_price: Number(price), status: r.status === 'new' ? 'quoted' : r.status }, 'quote')}>ابعت السعر</Button>
        </div>
        <div className="flex items-center gap-2">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="رسالة للعميل (بتظهر في متابعة طلبه)" className="!h-10" />
          <Button size="sm" variant="outline" className="shrink-0" loading={busy === 'note'} disabled={note === (r.admin_note || '')} onClick={() => patch({ admin_note: note }, 'note')}>حفظ</Button>
        </div>
      </div>
      {open && <DetailsSheet r={r} onClose={() => setOpen(false)} trackLink={trackLink} askReady={askReady} onChanged={onChanged} />}
    </li>
  );
}

export default function Sourcing() {
  const [status, setStatus] = useState('all');
  const { data, error, loading, reload } = useAdminApi(`/sourcing?status=${status}`, { every: 60000 });
  const pick = usePicker(data?.items);
  const actions = [
    { key: 'status', label: 'غيّر الحالة', icon: ListChecks, variant: 'primary', ask: { title: 'الحالة الجديدة', options: Object.entries(SRC_STATUS_AR) }, run: (r, status) => adminApi(`/sourcing/${r.id}`, { method: 'PATCH', body: { status } }), done: 'اتغيّرت الحالة' },
    { key: 'del', label: 'حذف', icon: Trash2, danger: true, run: (r) => adminApi(`/sourcing/${r.id}`, { method: 'DELETE' }), done: 'اتحذفوا' },
  ];
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const c = data?.counts || {};
  return (
    <div>
      <PageHeader title="طلبات من برّه بنها" subtitle="حاجات الزباين مش لاقيينها في المحلات. ابعتلهم السعر، جيبها، وهو يعاينها قبل ما يستلم ويدفع." />
      <div className="mb-4"><FilterTabs value={status} onChange={setStatus} options={[{ value: 'all', label: 'الكل', count: c.all || 0 }, ...Object.entries(SRC_STATUS_AR).map(([v, label]) => ({ value: v, label, count: c[v] || 0 }))]} /></div>
      <PickBar pick={pick} actions={actions} onDone={reload} />
      <PickAll pick={pick} />
      {loading && !data ? <Skeleton className="h-48 w-full rounded-2xl" /> : !data?.items.length ? <EmptyState icon={PackagePlus} title="مفيش طلبات" body="لما عميل يطلب حاجة مش موجودة في بنها هتظهر هنا." /> : (
        <ul className="space-y-3">{data.items.map((r) => <Row key={r.id} r={r} pick={pick} onChanged={reload} askReady={!!data?.askReady} />)}</ul>
      )}
    </div>
  );
}
