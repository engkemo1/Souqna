import { useRef, useState } from 'react';
import { Phone, MessageCircle, PackagePlus, ExternalLink, FileText, Copy, Send, Search } from 'lucide-react';
import { PageHeader, FilterTabs } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Input, Textarea } from '../../components/ui/Field.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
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

function SendToStores({ r }) {
  const { data } = useAdminApi('/stores');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState([]);
  const [sent, setSent] = useState([]);
  const [copied, setCopied] = useState(false);
  const stores = (data?.stores || []).filter((x) => x.status === 'active' && (x.whatsapp || x.phone));
  const list = stores.filter((x) => !q || (x.name_ar || '').includes(q) || (x.name_en || '').toLowerCase().includes(q.toLowerCase()));
  const chosen = stores.filter((x) => picked.includes(x.id));
  const toast = useToast();
  const mark = (x) => setSent((a) => (a.includes(x.id) ? a : [...a, x.id]));
  const files = useRef(null);
  const ensureFiles = async () => { if (!files.current && r.photo) files.current = await photoFiles(r).catch(() => null); return files.current; };
  // الصورة بتتبعت كملف: على الموبايل بمشاركة واتساب (صورة + نص)، وعلى الكمبيوتر بتتنسخ وتلزّقها (Ctrl+V) في محادثة المحل اللي بتتفتح بالنص.
  const open = async (x, { copy = true } = {}) => {
    const name = x.name_ar || x.name_en; const f = r.photo ? await ensureFiles() : null;
    if (f && window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [f.jpg] })) {
      try { await navigator.share({ files: [f.jpg], text: storeAsk(r, name, true) }); mark(x); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    if (f?.png && copy) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': f.png })]); setCopied(true); toast({ title: 'الصورة اتنسخت: اعمل Paste (Ctrl+V) في الشات وهتتبعت' }); } catch { toast({ tone: 'error', title: 'مقدرتش أنسخ الصورة، هتبعت لينكها في الرسالة' }); window.open(waLink(x.whatsapp || x.phone, storeAsk(r, name)), '_blank', 'noopener'); mark(x); return; } }
    window.open(waLink(x.whatsapp || x.phone, storeAsk(r, name)), '_blank', 'noopener'); mark(x);
  };
  return (
    <div className="rounded-2xl border border-line p-3">
      <p className="mb-1 flex items-center gap-1.5 text-sm font-bold"><Send className="h-4 w-4 text-brand" />ابعت الطلب لمحلات</p>
      <p className="mb-2 text-xs text-muted">اختار المحلات، وهيتجهز لكل محل رسالة واتساب بتفاصيل الطلب بتسأله لو متاح وبكام. الميزانية وبيانات العميل مش بتتبعت. الصورة بتتبعت معاها.</p>
      <div className="relative mb-2"><Search className="absolute start-2 top-2.5 h-3.5 w-3.5 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر على محل" className="h-9 w-full rounded-lg border border-line bg-transparent ps-7 pe-2 text-sm" /></div>
      <div className="max-h-48 space-y-0.5 overflow-auto">
        {!data ? <p className="p-2 text-xs text-muted">بحمّل المحلات…</p> : list.map((x) => (
          <label key={x.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-fg/[0.04]">
            <input type="checkbox" checked={picked.includes(x.id)} onChange={() => setPicked((a) => (a.includes(x.id) ? a.filter((i) => i !== x.id) : [...a, x.id]))} />
            <span className="flex-1">{x.name_ar || x.name_en}</span>{sent.includes(x.id) && <span className="text-xs text-emerald-600">اتفتح</span>}
          </label>
        ))}
      </div>
      {copied && <div role="status" className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">✅ الصورة اتنسخت. في واتساب اعمل <span dir="ltr">Paste (Ctrl+V)</span> في الشات وهتتبعت الصورة مع الرسالة. ولو ما عملتش Paste، المحل هيلاقي لينك الصورة في الرسالة.</div>}
      {chosen.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">{chosen.map((x) => <Button key={x.id} size="xs" variant="outline" icon={MessageCircle} onClick={() => open(x)}>{x.name_ar || x.name_en}</Button>)}</div>
          <Button size="sm" icon={Send} onClick={async () => { for (let i = 0; i < chosen.length; i++) { await open(chosen[i], { copy: i === 0 }); await new Promise((ok) => setTimeout(ok, 400)); } }}>افتح واتساب لـ {fmtNum(chosen.length)} محل</Button>
          <p className="text-xs text-muted">الصورة بتتنسخ وبعدين بتفتح محادثة المحل والرسالة فيها لينك الصورة كمان: لزّقها (Ctrl+V) لو عايزها مرفقة، أو سيب اللينك وواتساب هيعرضها. على الموبايل بتفتح مشاركة واتساب بالصورة والنص. لو المتصفح منع فتح أكتر من نافذة، اسمح بالنوافذ المنبثقة أو دوس على اسم كل محل لوحده.</p>
        </div>
      )}
    </div>
  );
}

/** تفاصيل الطلب كاملة: الصورة بحجمها، كل بيانات الطلب والعميل، وحالة الطلب والسعر ولينك المتابعة. */
function Details({ r, open, onClose, trackLink }) {
  const toast = useToast();
  const address = [r.address, r.city, r.governorate].filter(Boolean).join('، ');
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast({ title: 'اتنسخ' }); } catch { toast({ tone: 'error', title: 'مقدرتش أنسخ' }); } };
  return (
    <Sheet open={open} onClose={onClose} title={r.title} description={`${r.number} · ${fmtDateTime(r.created_at)}`} size="lg">
      <div className="space-y-4">
        <div className="flex items-center gap-2"><Badge tone={TONE[r.status]} dot>{SRC_STATUS_AR[r.status]}</Badge>{r.source === 'moda' ? <span className="text-xs text-muted">من المساعد الذكي</span> : r.source === 'search' ? <span className="text-xs text-muted">من البحث</span> : null}</div>
        {r.photo && <a href={`/api/sourcing/${r.track_token}/photo`} target="_blank" rel="noreferrer"><img src={r.photo} alt="" className="max-h-96 w-full rounded-2xl object-contain bg-sunken" /></a>}
        <dl>
          <DetailLine label="الطلب">{r.title}</DetailLine>
          <DetailLine label="التفاصيل"><span className="whitespace-pre-line">{r.details}</span></DetailLine>
          <DetailLine label="المقاس">{r.size}</DetailLine>
          <DetailLine label="اللون">{r.color}</DetailLine>
          <DetailLine label="الميزانية">{r.budget != null ? `${fmtNum(r.budget)} ج.م` : null}</DetailLine>
          <DetailLine label="لينك المنتج">{r.link ? <a href={r.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand" dir="ltr"><ExternalLink className="h-3.5 w-3.5" />{r.link}</a> : null}</DetailLine>
          <DetailLine label="السعر المبعوت">{r.quote_price != null ? `${fmtNum(r.quote_price)} ج.م` : 'لسه ما اتبعتش'}</DetailLine>
          <DetailLine label="رسالة للعميل">{r.admin_note}</DetailLine>
          <DetailLine label="العميل">{r.name}</DetailLine>
          <DetailLine label="الموبايل"><span dir="ltr">{r.phone}</span></DetailLine>
          <DetailLine label="العنوان">{address}</DetailLine>
          <DetailLine label="آخر تحديث">{fmtDateTime(r.updated_at)}</DetailLine>
        </dl>
        <SendToStores r={r} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={Phone} href={`tel:${r.phone}`}>اتصال</Button>
          <Button size="sm" variant="outline" icon={MessageCircle} href={waLink(r.phone, `أهلاً ${r.name}، بخصوص طلبك (${r.title}) من Twist. تابع الطلب من هنا: ${trackLink}`)} target="_blank" rel="noreferrer">واتساب</Button>
          <Button size="sm" variant="outline" icon={Copy} onClick={() => copy(trackLink)}>انسخ لينك المتابعة</Button>
        </div>
      </div>
    </Sheet>
  );
}

function Row({ r, onChanged }) {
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
        <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 text-start text-lg font-semibold hover:text-brand"><PackagePlus className="h-4 w-4 text-brand" />{r.title}</button>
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
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="xs" variant="primary" icon={FileText} onClick={() => setOpen(true)}>تفاصيل الطلب</Button>
        <Button size="xs" variant="outline" icon={Phone} href={`tel:${r.phone}`}><span dir="ltr">{r.phone}</span></Button>
        <Button size="xs" variant="outline" icon={MessageCircle} href={waLink(r.phone, `أهلاً ${r.name}، بخصوص طلبك (${r.title}) من Twist. تابع الطلب من هنا: ${trackLink}`)} target="_blank" rel="noreferrer">واتساب</Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {Object.entries(SRC_STATUS_AR).map(([s, label]) => <Button key={s} size="xs" variant={r.status === s ? 'primary' : 'outline'} loading={busy === s} onClick={() => r.status !== s && patch({ status: s }, s)}>{label}</Button>)}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Input dir="ltr" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} placeholder="السعر للعميل (ج.م)" className="!h-10 w-44 text-start" />
        <Button size="sm" variant="outline" loading={busy === 'quote'} disabled={price === '' || Number(price) === r.quote_price} onClick={() => patch({ quote_price: Number(price), status: r.status === 'new' ? 'quoted' : r.status }, 'quote')}>ابعت السعر</Button>
      </div>
      <div className="mt-3 flex gap-2">
        <Textarea rows={1} value={note} onChange={(e) => setNote(e.target.value)} placeholder="رسالة للعميل (بتظهر في صفحة متابعة طلبه): المدة المتوقعة، تفاصيل…" />
        <Button size="sm" variant="outline" loading={busy === 'note'} disabled={note === (r.admin_note || '')} onClick={() => patch({ admin_note: note }, 'note')}>حفظ</Button>
      </div>
      <Details r={r} open={open} onClose={() => setOpen(false)} trackLink={trackLink} />
    </li>
  );
}

export default function Sourcing() {
  const [status, setStatus] = useState('all');
  const { data, error, loading, reload } = useAdminApi(`/sourcing?status=${status}`, { every: 60000 });
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const c = data?.counts || {};
  return (
    <div>
      <PageHeader title="طلبات من برّه بنها" subtitle="حاجات الزباين مش لاقيينها في المحلات. ابعتلهم السعر، جيبها، وهو يعاينها قبل ما يستلم ويدفع." />
      <div className="mb-4"><FilterTabs value={status} onChange={setStatus} options={[{ value: 'all', label: 'الكل', count: c.all || 0 }, ...Object.entries(SRC_STATUS_AR).map(([v, label]) => ({ value: v, label, count: c[v] || 0 }))]} /></div>
      {loading && !data ? <Skeleton className="h-48 w-full rounded-2xl" /> : !data?.items.length ? <EmptyState icon={PackagePlus} title="مفيش طلبات" body="لما عميل يطلب حاجة مش موجودة في بنها هتظهر هنا." /> : (
        <ul className="space-y-3">{data.items.map((r) => <Row key={r.id} r={r} onChanged={reload} />)}</ul>
      )}
    </div>
  );
}
