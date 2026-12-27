import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ExternalLink, LogIn, Link2, Package, Trash2, Pin, Copy, Pencil, Search, Check, X, ChevronDown, Phone, MessageCircle } from 'lucide-react';
import { PageHeader, FilterTabs, SearchInput } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import BulkBar from '../../components/ui/BulkBar.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { Field, Input, Switch, Segmented, Textarea } from '../../components/ui/Field.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { tokenStore } from '../../lib/api.js';
import { isWaiting } from '../../lib/storeJoin.js';
import { adminApi, adminUpload, useAdminApi, fmtMoney, fmtNum, fmtDateTime, useAdminDepartments, waLink } from './adminApi.js';
import ZoomImage from '../../components/admin/ZoomImage.jsx';
import { LocationPicker } from '../../components/ui/MapView.jsx';
import PlaceAutocomplete from '../../components/ui/PlaceAutocomplete.jsx';

const digits = (v) => String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
const waNumber = (v) => { const d = digits(v); return d.startsWith('0') ? `20${d.slice(1)}` : d; };
const copyText = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { try { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch { return false; } } };

/** نسخ رقم صاحب المحل + فتح واتساب + اتصال. بيشتغل جوه صفوف قابلة للضغط (بيمنع فتح الصف). */
const PhoneActions = ({ phone, whatsapp, className = '' }) => {
  const toast = useToast();
  const num = digits(phone) || digits(whatsapp);
  if (!num) return null;
  const wa = waNumber(whatsapp || phone);
  const stop = (e) => e.stopPropagation();
  const chip = 'inline-flex items-center gap-1 rounded-full border border-line bg-elevated px-2.5 py-1 text-xs font-medium transition hover:bg-fg/[0.06]';
  return (
    <span className={cx('flex flex-wrap items-center gap-1.5', className)} onClick={stop} onKeyDown={stop}>
      <span dir="ltr" className="text-[13px] tabular text-muted">{phone || whatsapp}</span>
      <button type="button" className={chip} onClick={async (e) => { e.stopPropagation(); toast(await copyText(num) ? { title: 'اتنسخ الرقم' } : { tone: 'error', title: 'مقدرتش أنسخ، انسخه يدوي' }); }}><Copy className="h-3.5 w-3.5" />نسخ</button>
      <a className={chip} href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5" />واتساب</a>
      <a className={chip} href={`tel:+${waNumber(phone || whatsapp)}`}><Phone className="h-3.5 w-3.5" />اتصال</a>
    </span>
  );
};

const nzAr = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();

/** أقسام المحل: أقسام رئيسية قابلة للطي، بحث سريع، وملخص بالمختار (زي لوحات التجار الكبرى). */
const DeptPicker = ({ value, onChange, depts }) => {
  const act = useMemo(() => depts.list.filter((d) => d.active), [depts.list]);
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState({});
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [nf, setNf] = useState({ name: '', parent: '' });
  const [busy, setBusy] = useState(false);
  const kids = (slug) => act.filter((d) => d.parent === slug);
  const subtree = (slug) => [slug, ...kids(slug).flatMap((k) => subtree(k.slug))];
  const toggle = (slug) => onChange(value.includes(slug) ? value.filter((x) => x !== slug) : [...value, slug]);
  const tops = act.filter((d) => !d.parent);
  const t = nzAr(term);
  const Box = ({ on }) => <span className={cx('grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md border transition', on ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-canvas')}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>;
  const Row = ({ d, sub, count = 0, strong = false }) => {
    const on = value.includes(d.slug);
    return (
      <button type="button" aria-pressed={on} onClick={() => toggle(d.slug)}
        className={cx('flex min-h-[2.5rem] min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-start text-sm transition hover:bg-fg/[0.05]', on && 'bg-fg/[0.06] font-semibold', strong && !on && 'font-semibold')}>
        <Box on={on} /><span className="min-w-0 flex-1 truncate">{d.name_ar}{sub && <span className="ms-2 text-xs font-normal text-muted">{sub}</span>}</span>
        {count > 0 && <span className="shrink-0 text-[11px] font-normal text-muted">{count} قسم</span>}
      </button>
    );
  };
  // One section row. A section with sub-sections gets its own chevron (collapsed unless something inside is picked) and a guide line for its children.
  const Node = ({ d }) => {
    const ks = kids(d.slug); const inside = subtree(d.slug).filter((x) => x !== d.slug && value.includes(x)).length;
    const isO = open[d.slug] ?? inside > 0;
    return (
      <div>
        <div className="flex items-center gap-0.5">
          <Row d={d} strong={ks.length > 0} count={ks.length} />
          {ks.length > 0 && (
            <button type="button" aria-expanded={isO} aria-label={`${isO ? 'إخفاء' : 'عرض'} أقسام ${d.name_ar}`} onClick={() => setOpen({ ...open, [d.slug]: !isO })} className="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-fg/[0.05]">
              <ChevronDown className={cx('h-4 w-4 transition-transform', isO && 'rotate-180')} />
              {inside > 0 && <span className="absolute -top-0.5 -end-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-fg px-1 text-[10px] font-bold text-canvas">{inside}</span>}
            </button>
          )}
        </div>
        {isO && ks.length > 0 && <div className="ms-[1.15rem] space-y-0.5 border-s-2 border-line ps-1.5">{ks.map((k) => <Node key={k.slug} d={k} />)}</div>}
      </div>
    );
  };
  const known = new Set(act.map((d) => d.slug));
  const orphans = value.filter((v) => !known.has(v));
  const addDept = async () => {
    const name = nf.name.trim();
    if (name.length < 2) { toast({ tone: 'error', title: 'اكتب اسم القسم' }); return; }
    const sk = (x) => { const n = nzAr(x).replace(/(^| )ال/g, '$1').replace(/\s+/g, ''); return (n[0] || '') + n.slice(1).replace(/[اويىه]/g, ''); };
    const same = act.find((d) => sk(d.name_ar) === sk(name));
    if (same) { onChange([...new Set([...value, same.slug])]); setAdding(false); setTerm(''); toast({ title: `«${same.name_ar}» موجود أصلًا واتختار` }); return; }
    setBusy(true);
    try {
      const slug = `custom_${Date.now().toString(36)}`;
      await adminApi('/departments', { method: 'POST', body: { name_ar: name, name_en: name, slug, sizes: [], parent: nf.parent || null } });
      await depts.reload?.();
      onChange([...new Set([...value, slug])]);
      if (nf.parent) setOpen((o) => ({ ...o, [nf.parent]: true }));
      setNf({ name: '', parent: nf.parent }); setAdding(false); setTerm('');
      toast({ title: `اتضاف قسم «${name}» واتختار` });
    } catch (x) { toast({ tone: 'error', title: x.message || 'مقدرناش نضيف القسم' }); } finally { setBusy(false); }
  };
  const hits = t ? act.filter((d) => nzAr(d.name_ar).includes(t)) : [];
  return (
    <div className="space-y-3" role="group">
      <div className="relative">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input value={term} onChange={(e) => setTerm(e.target.value)} className="ps-10" placeholder="ابحث عن قسم: فساتين، جزم، عبايات…" aria-label="بحث في الأقسام" />
      </div>
      {value.length > 0 && (
        <div className="rounded-xl bg-secondary/50 p-3">
          <div className="mb-2 flex items-center justify-between"><p className="text-[13px] font-semibold">المختار ({value.length})</p><button type="button" onClick={() => onChange([])} className="text-[13px] font-semibold text-sale hover:underline">مسح الكل</button></div>
          <div className="flex flex-wrap gap-1.5">{value.map((v) => <button key={v} type="button" onClick={() => toggle(v)} className="inline-flex h-7 items-center gap-1 rounded-full bg-canvas px-2.5 text-xs font-medium ring-1 ring-line-strong hover:ring-sale">{depts.label(v)}<X className="h-3 w-3 text-muted" /></button>)}</div>
        </div>
      )}
      {t ? (
        <div className="rounded-xl border border-line p-1.5">
          {hits.length === 0 ? <p className="py-6 text-center text-sm text-muted">مفيش قسم بالاسم ده.</p> : hits.map((d) => <div key={d.slug} className="flex"><Row d={d} sub={d.parent ? depts.label(d.parent) : null} /></div>)}
        </div>
      ) : (
        <div className="space-y-2">
          {tops.map((top) => {
            const all = subtree(top.slug); const picked = all.filter((x) => value.includes(x)).length;
            const isOpen = open[top.slug] ?? picked > 0; const hasKids = kids(top.slug).length > 0;
            const topOn = value.includes(top.slug);
            return (
              <div key={top.slug} className="overflow-hidden rounded-2xl border border-line">
                <div className="flex items-center gap-1 pe-2">
                  <button type="button" onClick={() => setOpen({ ...open, [top.slug]: !isOpen })} aria-expanded={isOpen} className="flex min-h-[3rem] flex-1 items-center gap-2 px-3 text-start">
                    <ChevronDown className={cx('h-4 w-4 shrink-0 text-muted transition-transform', !isOpen && 'rtl:rotate-90 -rotate-90')} />
                    <span className="flex-1 text-[15px] font-bold">{top.name_ar}</span>
                    {hasKids && <span className="text-xs text-muted">{kids(top.slug).length} قسم</span>}
                    {picked > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-fg px-1.5 text-[11px] font-bold text-canvas">{picked}</span>}
                  </button>
                  <button type="button" aria-pressed={topOn} onClick={() => toggle(top.slug)} className={cx('h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition', topOn ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:border-fg')}>{topOn ? 'كل القسم ✓' : 'كل القسم'}</button>
                </div>
                {isOpen && hasKids && (
                  <div className="space-y-0.5 border-t border-line bg-secondary/20 p-2">
                    {kids(top.slug).map((k) => <Node key={k.slug} d={k} />)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {adding ? (
        <div className="space-y-2.5 rounded-2xl border border-dashed border-line-strong p-3">
          <p className="text-sm font-semibold">إضافة قسم جديد</p>
          <Input value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} placeholder={term ? `اسم القسم (مثال: ${term})` : 'اسم القسم بالعربي'} aria-label="اسم القسم الجديد" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDept(); } }} />
          <select value={nf.parent} onChange={(e) => setNf({ ...nf, parent: e.target.value })} aria-label="يتبع قسم" className="h-11 w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm">
            <option value="">قسم رئيسي (مستقل)</option>
            {act.filter((d) => !d.parent).map((d) => <option key={d.slug} value={d.slug}>تحت: {d.name_ar}</option>)}
          </select>
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={addDept} className="h-10 flex-1 rounded-xl bg-fg text-sm font-semibold text-canvas disabled:opacity-60">{busy ? '…' : 'إضافة واختيار'}</button><button type="button" onClick={() => setAdding(false)} className="h-10 rounded-xl border border-line-strong px-4 text-sm">إلغاء</button></div>
        </div>
      ) : (
        <button type="button" onClick={() => { setAdding(true); setNf({ name: term.trim(), parent: '' }); }} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-sm font-semibold text-muted transition hover:border-fg hover:text-fg"><Plus className="h-4 w-4" />{t && hits.length === 0 ? `مش لاقي «${term.trim()}»؟ أضفه كقسم جديد` : 'مش لاقي القسم؟ أضف قسم جديد'}</button>
      )}
      {orphans.length > 0 && <div className="flex flex-wrap gap-2">{orphans.map((d) => <button key={d} type="button" onClick={() => toggle(d)} className="h-8 rounded-full border border-line-strong px-3 text-xs">{depts.label(d)} ✕</button>)}</div>}
      {!depts.list.length && <p className="text-sm text-muted">جارٍ التحميل…</p>}
    </div>
  );
};

function CreateSheet({ open, onClose, onDone, depts }) {
  const toast = useToast();
  const empty = { store_name: '', owner_name: '', email: '', phone: '', whatsapp: '', address: '', map_url: '', opens_at: '10:00', closes_at: '23:00', departments: [], auto_whatsapp: false };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState({});
  const [link, setLink] = useState(null);
  const [emailTouched, setEmailTouched] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  // The login email follows the store name (name@twist.com) until the admin types their own.
  const setName = (e) => {
    const name = e.target.value;
    const slug = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');
    setF({ ...f, store_name: name, ...(emailTouched ? {} : { email: slug.length >= 2 ? `${slug}@twist.com` : '' }) });
  };
  const setEmail = (e) => { setEmailTouched(true); setF({ ...f, email: e.target.value }); };
  const emailFocus = (e) => { const el = e.target; if (!f.email) { setF({ ...f, email: '@twist.com' }); setTimeout(() => el.setSelectionRange(0, 0), 0); } };
  const emailBlur = () => { if (f.email === '@twist.com') setF({ ...f, email: '' }); };
  const submit = async (e) => {
    e.preventDefault();
    if (!f.departments.length) { setErrs({ departments: 'اختار قسم واحد على الأقل' }); return; }
    setBusy(true); setErrs({});
    try {
      const body = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== ''));
      const r = await adminApi('/stores', { method: 'POST', body });
      setLink({ slug: r.slug, url: r.setup.url, expires: r.setup.expires });
      onDone();
    } catch (x) {
      setErrs(Object.fromEntries(Object.entries(x.fields || {}).map(([k, v]) => [k, v === 'email_taken' ? 'الإيميل ده مستخدم (أو شبيه بإيميل موجود)' : v === 'phone_taken' ? 'الرقم ده مستخدم في محل تاني' : v === 'name_taken' ? 'فيه محل بنفس الاسم ده' : v === 'phone_invalid' ? 'رقم مصري صحيح (01xxxxxxxxx)' : 'قيمة غير صحيحة'])));
      toast({ tone: 'error', title: x.message });
    }
    setBusy(false);
  };
  const close = () => { setLink(null); setF(empty); setErrs({}); setEmailTouched(false); onClose(); };
  return (
    <Sheet open={open} onClose={close} title="إضافة محل جديد" side="end" size="lg">
      {link ? (
        <div className="space-y-4 py-4">
          <p className="rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900">تم إنشاء المحل ✅ ابعت اللينك ده لصاحب المحل عشان يختار الباسورد (صالح 7 أيام ولمرة واحدة).</p>
          <Input dir="ltr" readOnly value={link.url} onFocus={(e) => e.target.select()} />
          <div className="flex gap-2">
            <Button icon={Copy} onClick={() => { navigator.clipboard?.writeText(link.url); toast({ title: 'اتنسخ' }); }}>نسخ اللينك</Button>
            <Button variant="outline" onClick={close}>تمام</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 py-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="اسم المحل" error={errs.store_name}><Input required minLength={2} value={f.store_name} onChange={setName} /></Field>
            <Field label="اسم الصاحب" error={errs.owner_name}><Input required minLength={2} value={f.owner_name} onChange={set('owner_name')} /></Field>
            <Field label="إيميل الدخول" error={errs.email}><Input type="text" inputMode="email" dir="ltr" required autoComplete="off" placeholder="store-name@twist.com" value={f.email} onChange={setEmail} onFocus={emailFocus} onBlur={emailBlur} className="text-start" /></Field>
            <Field label="رقم التليفون" error={errs.phone}><Input dir="ltr" inputMode="tel" required pattern="01[0125][0-9]{8}" value={f.phone} onChange={set('phone')} className="text-start" /></Field>
            <Field label="واتساب المحل (لو مختلف)" optional error={errs.whatsapp}><Input dir="ltr" inputMode="tel" pattern="01[0125][0-9]{8}" value={f.whatsapp} onChange={set('whatsapp')} className="text-start" /></Field>
            <Field label="العنوان" optional>
              <PlaceAutocomplete
                value={f.address}
                onChange={(v) => setF((prev) => ({ ...prev, address: v }))}
                onSelect={(place) => {
                  if (place.lat && place.lng) {
                    setF((prev) => ({
                      ...prev,
                      address: place.name || place.shortName || prev.address,
                      lat: place.lat,
                      lng: place.lng,
                      map_url: `https://www.google.com/maps?q=${place.lat},${place.lng}`,
                    }));
                  }
                }}
                placeholder="ابحث عن شارع أو معلم (مثلاً: شارع كلية التجارة، مسجد الخضر)…"
              />
            </Field>
            <div className="sm:col-span-2">
              <p className="mb-2 text-sm font-medium">موقع المحل على الخريطة</p>
              <LocationPicker
                lat={f.lat ?? null}
                lng={f.lng ?? null}
                onChange={(la, ln, place) => setF((prev) => ({
                  ...prev,
                  lat: la,
                  lng: ln,
                  map_url: `https://www.google.com/maps?q=${la},${ln}`,
                  address: !prev.address?.trim() && place?.shortName ? place.shortName : prev.address,
                }))}
                height={220}
              />
            </div>
            <Field label="بيفتح الساعة"><Input type="time" dir="ltr" value={f.opens_at} onChange={set('opens_at')} /></Field>
            <Field label="بيقفل الساعة"><Input type="time" dir="ltr" value={f.closes_at} onChange={set('closes_at')} /></Field>
          </div>
          <div><p className="mb-2 text-sm font-medium">أقسام المحل (واحد أو أكتر)</p><DeptPicker depts={depts} value={f.departments} onChange={(v) => setF({ ...f, departments: v })} />{errs.departments && <p className="mt-1 text-sm text-sale">{errs.departments}</p>}</div>
          <Switch checked={f.auto_whatsapp} onChange={(v) => setF({ ...f, auto_whatsapp: v })} label="إشعار واتساب تلقائي للمحل" description="يتطلب واتساب API متوصل" />
          <Button type="submit" full loading={busy}>إنشاء المحل + لينك التفعيل</Button>
        </form>
      )}
    </Sheet>
  );
}

function ProductsSheet({ store, onClose }) {
  const toast = useToast();
  const { data, error, reload } = useAdminApi(store ? `/stores/${store.slug}/products` : '/status');
  const toggle = async (p) => {
    try { await adminApi(`/stores/${store.slug}/products/${p.id}`, { method: 'PATCH', body: { featured: !p.featured } }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); }
  };
  return (
    <Sheet open={!!store} onClose={onClose} title={store ? `منتجات ${store.name_ar}` : ''} description="المنتجات المثبتة بتظهر الأول في صفحة المحل." side="end" size="lg">
      {error ? <ErrorState error={error} onRetry={reload} compact /> : !store || !data?.products ? <Skeleton className="my-4 h-40 w-full rounded-2xl" /> : (
        <ul className="divide-y divide-line">
          {data.products.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{p.name_ar}</p><p className="text-[13px] text-muted">{fmtMoney(p.price)} · مخزون {fmtNum(p.stock)}{p.status !== 'active' ? ` · ${p.status}` : ''}</p></div>
              <Button size="xs" variant={p.featured ? 'brand' : 'outline'} icon={Pin} onClick={() => toggle(p)}>{p.featured ? 'مثبت' : 'تثبيت'}</Button>
            </li>
          ))}
          {!data.products.length && <li className="py-8 text-center text-sm text-muted">مفيش منتجات.</li>}
        </ul>
      )}
    </Sheet>
  );
}

/** رسالة واتساب لكذا محل مرة واحدة: بتكتب الرسالة، وكل محل ليه زرار بيفتح واتساب برسالته (واتساب مبيسمحش بإرسال جماعي أوتوماتيك). */
const WA_TEMPLATES = [
  { label: 'تذكير بالاشتراك', text: 'أهلًا {المحل} 👋 بنفكّرك إن اشتراك المحل على تويست قرّب يخلص. لو محتاج أي مساعدة في التجديد كلّمنا.' },
  { label: 'منتجات ناقصة', text: 'أهلًا {المحل} 👋 لاحظنا إن في منتجات عندكم ناقصة صور أو مقاسات. لو ضفتوها هتظهر للعملاء وتتباع أسرع.' },
  { label: 'عرض / تحديث', text: 'أهلًا {المحل} 👋 عندنا تحديث جديد على تويست حابين نعرّفكم بيه. ابعتولنا لو عايزين تفاصيل.' },
];
function BulkWaSheet({ open, stores, onClose }) {
  const [text, setText] = useState(WA_TEMPLATES[0].text);
  const [sent, setSent] = useState([]);
  useEffect(() => { if (open) setSent([]); }, [open]);
  const list = stores.filter((s) => s.whatsapp || s.phone);
  const noPhone = stores.length - list.length;
  return (
    <Sheet open={open} onClose={onClose} title="رسالة واتساب للمحلات المحددة" description="اكتب الرسالة وبعدين افتح واتساب لكل محل. {المحل} بيتبدّل باسم المحل." side="end" size="lg">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {WA_TEMPLATES.map((t) => <button key={t.label} type="button" onClick={() => setText(t.text)} className="rounded-full border border-line px-2.5 py-1 text-xs hover:border-brand">{t.label}</button>)}
        </div>
        <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} aria-label="نص الرسالة" />
        {noPhone > 0 && <p className="text-xs text-muted">{fmtNum(noPhone)} محل من غير رقم واتساب اتشالوا من القايمة.</p>}
        <ul className="divide-y divide-line rounded-xl border border-line">
          {list.map((s) => (
            <li key={s.slug} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.name_ar}</span>
              <a
                href={waLink(s.whatsapp || s.phone, text.split('{المحل}').join(s.name_ar))}
                target="_blank" rel="noreferrer"
                onClick={() => setSent((v) => (v.includes(s.slug) ? v : [...v, s.slug]))}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${sent.includes(s.slug) ? 'border border-line text-muted' : 'bg-btn text-on-btn'}`}
              ><MessageCircle className="h-3.5 w-3.5" />{sent.includes(s.slug) ? 'اتفتح ✓' : 'افتح واتساب'}</a>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}

function CommissionBox({ slug }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [own, setOwn] = useState('');
  const [def, setDef] = useState('');
  const [sub, setSub] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    adminApi('/commission?days=30').then((r) => {
      if (!live) return;
      setD(r); setDef(String(r.settings.defaultRate)); setSub(r.settings.subscribedRate == null ? '' : String(r.settings.subscribedRate));
      const o = r.overrides.find((x) => x.slug === slug); setOwn(o ? String(o.rate) : '');
    }).catch(() => {});
    return () => { live = false; };
  }, [slug]);
  if (!d) return null;
  const mine = d.stores.find((x) => x.slug === slug);
  const num = (v) => (v === '' ? null : Number(v));
  const ok = (v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100);
  const run = async (fn, msg) => { setBusy(true); try { await fn(); toast({ title: msg }); } catch (x) { toast({ tone: 'error', title: x.message || 'مقدرتش أحفظ' }); } setBusy(false); };
  return (
    <div className="space-y-3 rounded-2xl border border-line p-4">
      <p className="text-sm font-semibold">عمولة تويست</p>
      <p className="text-xs text-muted">النسبة الحالية: {d.settings.defaultRate}% من سعر المنتجات بعد خصم المحل (من غير التوصيل). بتتثبّت على كل أوردر لما يتسلّم.{mine ? ` آخر 30 يوم: ${fmtNum(mine.orders)} أوردر، عمولة ${fmtMoney(mine.commission)}.` : ''}</p>
      <div className="flex items-end gap-2">
        <Field label="نسبة خاصة بالمحل ده (%)" hint="سيبها فاضية = النسبة العامة. مثال: 3 أو 5 أو 6"><Input dir="ltr" inputMode="decimal" placeholder={String(d.settings.defaultRate)} value={own} onChange={(e) => setOwn(e.target.value)} className="text-start" /></Field>
        <Button size="sm" loading={busy} disabled={!ok(own)} onClick={() => run(() => adminApi(`/commission/stores/${slug}`, { method: 'PUT', body: { rate: num(own) } }), 'اتحفظت نسبة المحل')}>حفظ</Button>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-muted">النسبة العامة لكل المحلات</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <Field label="النسبة العامة (%)"><Input dir="ltr" inputMode="decimal" value={def} onChange={(e) => setDef(e.target.value)} className="text-start" /></Field>
          <Field label="نسبة المشترك (%)" hint="فاضية = لسه مفيش اشتراك"><Input dir="ltr" inputMode="decimal" value={sub} onChange={(e) => setSub(e.target.value)} className="text-start" /></Field>
        </div>
        <Button className="mt-2" size="sm" variant="outline" loading={busy} disabled={def === '' || !ok(def) || !ok(sub)} onClick={() => run(() => adminApi('/commission/settings', { method: 'PUT', body: { defaultRate: Number(def), subscribedRate: num(sub) } }), 'اتحفظت النسبة العامة')}>حفظ النسبة العامة (بتأثر على كل المحلات)</Button>
      </details>
    </div>
  );
}

/** Logo and cover photos of a shop, uploaded by the admin through the shop's own API (no owner sign-in). */
function StoreImages({ slug }) {
  const toast = useToast();
  const { data, reload } = useAdminApi(`/stores/${slug}/me`);
  const [busy, setBusy] = useState('');
  const st = data?.store;
  const up = async (slot, file) => {
    if (!file) return;
    setBusy(slot);
    try { await adminUpload(`/stores/${slug}/as/store/${slot}`, file); toast({ title: slot === 'logo' ? 'اللوجو اتحدّث' : 'الغلاف اتحدّث' }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); } finally { setBusy(''); }
  };
  const del = async (slot) => {
    setBusy(slot);
    try { await adminApi(`/stores/${slug}/as/store/${slot}`, { method: 'DELETE' }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); } finally { setBusy(''); }
  };
  const slot = (key, label, media, round) => (
    <div className="flex-1 text-center">
      <div className={cx('mx-auto grid place-items-center overflow-hidden border border-line bg-fg/[0.04]', round ? 'h-24 w-24 rounded-full' : 'h-24 w-full rounded-xl')}>
        {media ? <ZoomImage media={media} alt={label} ratio={round ? '1 / 1' : '16 / 6'} sizes="200px" className="h-full w-full" /> : <span className="text-xs text-muted">مفيش</span>}
      </div>
      <p className="mt-2 text-sm font-medium">{label}</p>
      <div className="mt-1 flex justify-center gap-2">
        <label className="cursor-pointer text-sm font-semibold text-brand">{busy === key ? '...' : media ? 'غيّر' : 'ارفع'}<input type="file" accept="image/*" className="hidden" disabled={!!busy} onChange={(e) => { up(key, e.target.files?.[0]); e.target.value = ''; }} /></label>
        {media && <button type="button" disabled={!!busy} onClick={() => del(key)} className="text-sm font-semibold text-sale">شيل</button>}
      </div>
    </div>
  );
  return (
    <div className="rounded-2xl border border-line p-4">
      <p className="mb-3 text-sm font-semibold">صور المحل</p>
      <div className="flex gap-4">{slot('logo', 'اللوجو', st?.logo, true)}{slot('cover', 'الغلاف', st?.cover, false)}</div>
    </div>
  );
}

function EditSheet({ store, onClose, onChanged, depts }) {
  const toast = useToast();
  const [f, setF] = useState(null);
  const [key, setKey] = useState(null);
  const [busy, setBusy] = useState('');
  const [prod, setProd] = useState(null);
  const [del, setDel] = useState('');
  const [link, setLink] = useState(null);
  if (store && key !== store.slug) { setKey(store.slug); setLink(null); setDel(''); setF({ slug: store.slug, name_ar: store.name_ar, name_en: store.name_en, phone: store.phone || '', delivery_zone: store.delivery_zone || '', departments: store.departments, lat: store.lat ?? null, lng: store.lng ?? null, hidden: store.hidden, show_when_empty: store.show_when_empty, featured: store.featured, auto_whatsapp: store.auto_whatsapp, suspended: store.status === 'suspended', owner_disabled: store.owner_disabled, sort_order: store.sort_order, logo_initials: store.logo_initials || (store.name_ar || store.name_en || '').trim().replace(/\s+/g, '').slice(0, 2), logo_color: store.logo_color || '#1B1B1B' }); }
  if (!store || !f) return <Sheet open={false} onClose={onClose} />;
  const patch = async (body, label) => {
    setBusy(label || 'save');
    try { await adminApi(`/stores/${store.slug}`, { method: 'PATCH', body }); onChanged(); return true; } catch (x) { toast({ tone: 'error', title: x.fields?.phone ? 'رقم تليفون غير صحيح' : x.fields?.slug === 'slug_taken' ? 'الرابط ده مستخدم في متجر تاني' : x.fields?.slug ? 'رابط غير صالح' : x.message }); return false; } finally { setBusy(''); }
  };
  const save = async () => {
    if (!f.departments.length) { toast({ tone: 'error', title: 'اختار قسم واحد على الأقل' }); return; }
    const newSlug = String(f.slug || '').trim().toLowerCase();
    if (newSlug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(newSlug)) { toast({ tone: 'error', title: 'رابط المتجر: حروف إنجليزية وأرقام وشرطات بس' }); return; }
    const ok = await patch({ ...(newSlug && newSlug !== store.slug ? { slug: newSlug } : {}), name_ar: f.name_ar, name_en: f.name_en, phone: f.phone, delivery_zone: f.delivery_zone, departments: f.departments, lat: f.lat ?? null, lng: f.lng ?? null, hidden: f.hidden, show_when_empty: f.show_when_empty, featured: f.featured, auto_whatsapp: f.auto_whatsapp, ...(isWaiting(store) ? {} : { status: f.suspended ? 'suspended' : 'active' }), owner_disabled: f.owner_disabled, sort_order: Number(f.sort_order) || 0, logo_initials: f.logo_initials, logo_color: f.logo_color });
    if (ok) { toast({ title: 'اتحفظ' }); onClose(); }
  };
  const setup = async () => { try { const r = await adminApi(`/stores/${store.slug}/setup-link`, { method: 'POST', body: {} }); setLink(r.url); navigator.clipboard?.writeText(r.url); toast({ title: 'اتعمل لينك تفعيل واتنسخ' }); } catch (x) { toast({ tone: 'error', title: x.message }); } };
  const loginAs = async () => { try { const { token } = await adminApi(`/stores/${store.slug}/login-as`, { method: 'POST', body: {} }); tokenStore.set(token); window.open('/dashboard', '_blank'); } catch (x) { toast({ tone: 'error', title: x.message }); } };
  const remove = async () => { try { await adminApi(`/stores/${store.slug}`, { method: 'DELETE', body: { confirm: del } }); toast({ title: 'اتحذف' }); onChanged(); onClose(); } catch (x) { toast({ tone: 'error', title: x.message }); } };
  return (
    <>
      <Sheet open={!prod} onClose={onClose} title={store.name_ar} description={`${store.slug} · ${store.owner_name} · ${store.owner_email}`} side="end" size="lg"
        footer={<div className="flex gap-2"><Button full loading={busy === 'save'} onClick={save}>حفظ التعديلات</Button><Button variant="outline" onClick={onClose}>إلغاء</Button></div>}>
        <div className="space-y-5 py-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[['طلبات', fmtNum(store.orders_count)], ['مبيعات', fmtMoney(store.revenue)], ['منتجات', fmtNum(store.products_count)], ['آخر طلب', fmtDateTime(store.last_order_at)]].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-fg/[0.04] p-3"><p className="text-xs text-muted">{l}</p><p className="mt-0.5 truncate text-sm font-semibold">{v}</p></div>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="الاسم (عربي)"><Input value={f.name_ar} onChange={(e) => setF({ ...f, name_ar: e.target.value })} /></Field>
            <Field label="الاسم (إنجليزي)"><Input dir="ltr" value={f.name_en} onChange={(e) => setF({ ...f, name_en: e.target.value })} className="text-start" /></Field>
            <Field label="رابط المتجر" hint={`twistegy.com/s/${f.slug || ''} — الرابط القديم بيحوّل للجديد تلقائي`}><Input dir="ltr" value={f.slug || ''} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} className="text-start" /></Field>
            <Field label="رقم التليفون"><div className="space-y-1.5"><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className="text-start" /><PhoneActions phone={f.phone} whatsapp={store.whatsapp} /></div></Field>
            <Field label="ترتيب الظهور" hint="الأصغر يظهر الأول"><Input type="number" dir="ltr" min={0} value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: e.target.value })} /></Field>
          </div>
          <div className="rounded-2xl border border-line p-4">
            <p className="mb-3 text-sm font-semibold">شعار بالحروف</p>
            <div className="flex items-end gap-3">
              <Field label="أول حرفين"><Input maxLength={2} value={f.logo_initials} onChange={(e) => setF({ ...f, logo_initials: [...e.target.value].slice(0, 2).join('') })} /></Field>
              <label className="grid gap-1 text-sm font-medium">اللون<input aria-label="لون شعار الحروف" type="color" value={f.logo_color} onChange={(e) => setF({ ...f, logo_color: e.target.value })} className="h-11 w-16 cursor-pointer rounded-lg border border-line bg-transparent p-1" /></label>
              <span className="mb-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ backgroundColor: f.logo_color }}>{f.logo_initials || (store.name_ar || store.name_en || '').trim().replace(/\s+/g, '').slice(0, 2)}</span>
            </div>
            <p className="mt-2 text-xs text-muted">يظهر لو مفيش صورة شعار مرفوعة للمحل.</p>
          </div>
          <StoreImages slug={store.slug} />
          <div><p className="mb-2 text-sm font-medium">الأقسام</p><DeptPicker depts={depts} value={f.departments} onChange={(v) => setF({ ...f, departments: v })} /></div>
          <div><p className="mb-2 text-sm font-medium">موقع المحل على الخريطة</p><LocationPicker lat={f.lat} lng={f.lng} onChange={(la, ln) => setF({ ...f, lat: la, lng: ln })} height={220} /></div>
          <Field label="منطقة استلام الطلبات" hint="اكتب نفس المنطقة للمحلات القريبة التي يمكن للمندوب جمع طلباتها في جولة واحدة. اتركها فارغة لو المحل يحتاج مسارًا منفصلًا.">
            <PlaceAutocomplete
              value={f.delivery_zone || ''}
              onChange={(v) => setF({ ...f, delivery_zone: v })}
              placeholder="مثال: وسط بنها، كفر الجزار، شبرا الخيمة…"
            />
          </Field>
          <CommissionBox slug={store.slug} />
          <div className="space-y-3 rounded-2xl border border-line p-4">
            <Switch checked={!f.hidden} onChange={(v) => setF({ ...f, hidden: !v })} label="ظاهر في الصفحة الرئيسية" />
            <Switch checked={!!f.show_when_empty} onChange={(v) => setF({ ...f, show_when_empty: v })} label="إظهار حتى لو فاضي" />
            <Switch checked={f.featured} onChange={(v) => setF({ ...f, featured: v })} label="محل مميز ★" />
            <Switch checked={f.auto_whatsapp} onChange={(v) => setF({ ...f, auto_whatsapp: v })} label="إشعار واتساب تلقائي للمحل" />
            {isWaiting(store) ? <p className="rounded-xl bg-[#FFF1E6] px-3 py-2.5 text-sm font-medium text-[#9A3412]">المحل ده لسه مستني الموافقة ومش بيقدر يضيف حاجة. <Link to="/admin/applications" className="font-bold underline">راجع طلبه</Link></p> : <Switch checked={f.suspended} onChange={(v) => setF({ ...f, suspended: v })} label="إيقاف المحل" description="بيختفي من الموقع والعملاء مش هيقدروا يطلبوا" />}
            <Switch checked={f.owner_disabled} onChange={(v) => setF({ ...f, owner_disabled: v })} label="تعطيل دخول الصاحب" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" icon={ExternalLink} href={`/s/${store.slug}`} target="_blank" rel="noreferrer">صفحة المحل</Button>
            <Button size="sm" variant="outline" icon={LogIn} onClick={loginAs}>ادخل لوحته</Button>
            <Button size="sm" variant="outline" icon={Link2} onClick={setup}>لينك تفعيل / إعادة باسورد</Button>
            <Button size="sm" icon={Package} to={`/admin/manage/${store.slug}/products`}>إدارة المنتجات</Button>
            <Button size="sm" variant="outline" icon={Search} to={`/admin/products?store=${store.slug}`}>معاينة الكتالوج</Button>
            <Button size="sm" variant="outline" icon={Pin} onClick={() => setProd(store)}>تثبيت منتجات</Button>
          </div>
          {link && <Input dir="ltr" readOnly value={link} onFocus={(e) => e.target.select()} />}
          <details className="rounded-2xl border border-red-200 bg-red-50/50 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-sale">حذف المحل نهائياً</summary>
            <p className="mt-2 text-[13px] text-muted">هيتحذف المحل ومنتجاته وطلباته وحساب صاحبه ومش هيترجع. اكتب <b dir="ltr">{store.slug}</b> للتأكيد.</p>
            <div className="mt-3 flex gap-2"><Input dir="ltr" value={del} onChange={(e) => setDel(e.target.value)} /><Button variant="danger" icon={Trash2} disabled={del !== store.slug} onClick={remove}>حذف</Button></div>
          </details>
        </div>
      </Sheet>
      <ProductsSheet store={prod} onClose={() => setProd(null)} />
    </>
  );
}

export default function Stores() {
  const { data, error, loading, reload } = useAdminApi('/stores');
  const depts = useAdminDepartments();
  const [tab, setTab] = useState('all');
  const [term, setTerm] = useState('');
  const [create, setCreate] = useState(false);
  const [edit, setEdit] = useState(null);
  const toast = useToast();
  // quick actions on many shops at once
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [rateVal, setRateVal] = useState('');
  const [waSheet, setWaSheet] = useState(false);
  const [generalRate, setGeneralRate] = useState(null); // the platform's current general commission (it can change in settings, so it is read, not hard-coded)
  useEffect(() => { let live = true; adminApi('/commission?days=30').then((r) => { if (live) setGeneralRate(r?.settings?.defaultRate ?? null); }).catch(() => {}); return () => { live = false; }; }, []);
  const stores = data?.stores || [];
  const counts = useMemo(() => ({ all: stores.length, active: stores.filter((s) => s.status === 'active' && !s.hidden).length, hidden: stores.filter((s) => s.hidden).length, suspended: stores.filter((s) => s.status === 'suspended').length, waiting: stores.filter(isWaiting).length, platform: stores.filter((s) => s.lat == null).length }), [stores]);
  const shown = stores.filter((s) => {
    if (tab === 'active' && !(s.status === 'active' && !s.hidden)) return false;
    if (tab === 'hidden' && !s.hidden) return false;
    if (tab === 'suspended' && s.status !== 'suspended') return false;
    if (tab === 'waiting' && !isWaiting(s)) return false;
    if (tab === 'platform' && s.lat != null) return false;
    const x = term.trim().toLowerCase();
    return !x || [s.name_ar, s.name_en, s.slug, s.owner_name, s.owner_email, s.phone].some((v) => String(v || '').toLowerCase().includes(x));
  });
  useEffect(() => { setSel([]); setConfirmSuspend(false); setRateVal(''); }, [tab, term]);
  const toggleSel = (slug) => setSel((a) => (a.includes(slug) ? a.filter((x) => x !== slug) : [...a, slug]));
  const allOn = shown.length > 0 && shown.every((s) => sel.includes(s.slug));
  const exitSel = () => { setSelecting(false); setSel([]); setConfirmSuspend(false); setRateVal(''); };
  const bulk = async (action, extra = {}, okMsg) => {
    if (!sel.length || busy) return;
    setBusy(true);
    try {
      const r = await adminApi('/stores/bulk', { method: 'POST', body: { slugs: sel, action, ...extra } });
      toast({ title: okMsg ? `${okMsg} (${fmtNum(r.done ?? sel.length)} محل)` : 'تم' });
      setSel([]); setConfirmSuspend(false); setRateVal(''); reload();
    } catch (x) { toast({ tone: 'error', title: x.message || 'معرفتش أنفّذ' }); }
    setBusy(false);
  };
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const live = edit ? stores.find((s) => s.slug === edit.slug) || edit : null;
  return (
    <div>
      <PageHeader title="المحلات" subtitle={`${fmtNum(stores.length)} محل على المنصة`} actions={<div className="flex gap-2"><Button variant={selecting ? 'primary' : 'secondary'} icon={Check} onClick={() => (selecting ? exitSel() : setSelecting(true))}>{selecting ? 'خلّصت' : 'تحديد محلات'}</Button><Button icon={Plus} onClick={() => setCreate(true)}>محل جديد</Button></div>} />
      <div className="mb-4 space-y-3">
        <SearchInput value={term} onChange={setTerm} placeholder="ابحث بالاسم أو الإيميل أو التليفون" />
        <FilterTabs value={tab} onChange={setTab} options={[{ value: 'all', label: 'الكل', count: counts.all }, { value: 'active', label: 'ظاهر', count: counts.active }, { value: 'hidden', label: 'مخفي', count: counts.hidden }, { value: 'suspended', label: 'موقوف', count: counts.suspended }, ...(counts.waiting ? [{ value: 'waiting', label: 'مستني الموافقة', count: counts.waiting }] : []), { value: 'platform', label: 'بدون موقع', count: counts.platform }]} />
      </div>
      {selecting && (
        <BulkBar
          count={fmtNum(sel.length)}
          selected={sel.length}
          noun="محل"
          onClear={exitSel}
          lead={<button type="button" className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs" onClick={() => setSel(allOn ? [] : shown.map((x) => x.slug))}>{allOn ? 'إلغاء الكل' : 'تحديد الكل'}</button>}
          primary={[
            { key: 'show', label: 'إظهار', disabled: busy, onClick: () => bulk('show', {}, 'اتظهروا') },
            { key: 'hide', label: 'إخفاء', disabled: busy, onClick: () => bulk('hide', {}, 'اتخفوا') },
          ]}
          more={[
            { key: 'wa_msg', label: '📣 ابعت رسالة واتساب للمحلات', onClick: () => setWaSheet(true) },
            { key: 'wa_on', label: '💬 تفعيل إشعار واتساب', onClick: () => bulk('whatsapp_on', {}, 'اتفعّل إشعار واتساب') },
            { key: 'wa_off', label: 'إيقاف إشعار واتساب', onClick: () => bulk('whatsapp_off', {}, 'اتوقّف إشعار واتساب') },
            { key: 'hide_empty', label: 'إخفاء المحلات الفاضية (من غير منتجات)', onClick: () => bulk('hide_empty', {}, 'اتخفّت المحلات الفاضية') },
            { key: 'feature', label: '★ تمييز', onClick: () => bulk('feature', {}, 'اتميّزوا') },
            { key: 'unfeature', label: 'شيل التمييز', onClick: () => bulk('unfeature', {}, 'اتشال التمييز') },
            { key: 'activate', label: 'تفعيل', onClick: () => bulk('activate', {}, 'اتفعّلوا') },
            confirmSuspend
              ? { key: 'suspend', label: `أكّد الإيقاف (${fmtNum(sel.length)})`, danger: true, onClick: () => bulk('suspend', {}, 'اتوقفوا') }
              : { key: 'suspend', label: 'إيقاف', danger: true, keepOpen: true, onClick: () => setConfirmSuspend(true) },
          ]}
          moreContent={(close) => {
            const n = Number(String(rateVal).replace(',', '.'));
            const valid = rateVal !== '' && Number.isFinite(n) && n >= 0 && n <= 100;
            return (
              <div>
                <p className="mb-1.5 text-xs text-muted">عمولة تويست للمحلات المحددة (اكتب أي نسبة من 0 لـ 100):</p>
                <div className="flex items-center gap-1.5">
                  <div className="relative min-w-0 flex-1">
                    <input
                      type="number" inputMode="decimal" min={0} max={100} step="0.1" dir="ltr"
                      value={rateVal} onChange={(e) => setRateVal(e.target.value)}
                      placeholder="مثلًا 4.5"
                      aria-label="نسبة العمولة"
                      className="h-9 w-full rounded-lg border border-line bg-surface pl-2.5 pr-7 text-sm text-fg outline-none focus:border-brand"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted">%</span>
                  </div>
                  <Button size="xs" disabled={busy || !valid} onClick={() => { bulk('commission', { rate: n }, `العمولة ${n}%`); close(); }}>تطبيق</Button>
                </div>
                <Button size="xs" variant="secondary" className="mt-1.5 w-full" disabled={busy} onClick={() => { bulk('commission', { rate: null }, 'رجعت للنسبة العامة'); close(); }}>رجّع النسبة العامة{generalRate != null ? <span dir="ltr"> ({generalRate}%)</span> : null}</Button>
              </div>
            );
          }}
        />
      )}
      {loading && !data ? <Skeleton className="h-64 w-full rounded-2xl" /> : !shown.length ? <EmptyState title="مفيش محلات" body="جرّب بحث تاني أو أضف محل جديد." /> : (
        <div className="overflow-hidden rounded-2xl border border-line bg-elevated">
          <ul className="divide-y divide-line">
            {shown.map((s) => (
              <li key={s.slug}>
                <div role="button" tabIndex={0} onClick={() => (selecting ? toggleSel(s.slug) : setEdit(s))} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (selecting) toggleSel(s.slug); else setEdit(s); } }} className={cx(sel.includes(s.slug) && 'bg-brand/5', "flex w-full cursor-pointer flex-col gap-2 px-4 py-3.5 text-start transition hover:bg-fg/[0.025] sm:flex-row sm:items-center sm:gap-4 sm:px-5")}>
                  {selecting && <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-md border', sel.includes(s.slug) ? 'border-brand bg-brand text-white' : 'border-line')}>{sel.includes(s.slug) && <Check className="h-3.5 w-3.5" />}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">{s.name_ar}
                      {s.status === 'suspended' && <Badge tone="danger" size="sm">موقوف</Badge>}
                      {isWaiting(s) && <Badge tone="warning" size="sm">{s.status === 'rejected' ? 'طلبه محتاج تعديل' : 'مستني الموافقة'}</Badge>}
                      {s.hidden && <Badge size="sm">مخفي</Badge>}
                      {s.featured && <Badge tone="warning" size="sm">★ مميز</Badge>}
                      {s.lat == null && <Badge tone="warning" size="sm">📍 بدون موقع</Badge>}
                      {s.owner_disabled && <Badge tone="danger" size="sm">الدخول معطّل</Badge>}
                    </p>
                    <p className="mt-0.5 truncate text-[13px] text-muted">{s.owner_name} · {s.owner_email}</p>
                    <PhoneActions phone={s.phone} whatsapp={s.whatsapp} className="mt-1.5" />
                    <p className="mt-1 flex flex-wrap gap-1">{(s.departments.length ? s.departments : [s.category]).map((d) => <span key={d} className="rounded-full bg-fg/[0.06] px-2 py-0.5 text-xs">{depts.label(d)}</span>)}</p>
                  </div>
                  <div className="flex shrink-0 gap-6 text-sm sm:text-end">
                    <div><p className="text-xs text-muted">طلبات</p><p className="font-semibold tabular">{fmtNum(s.orders_count)}</p></div>
                    <div><p className="text-xs text-muted">منتجات</p><p className="font-semibold tabular">{fmtNum(s.products_count)}</p></div>
                    <div className="min-w-24"><p className="text-xs text-muted">مبيعات</p><p className="font-semibold tabular">{fmtMoney(s.revenue)}</p></div>
                    <Pencil className="hidden h-4 w-4 self-center text-muted sm:block" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <BulkWaSheet open={waSheet} stores={stores.filter((x) => sel.includes(x.slug))} onClose={() => setWaSheet(false)} />
      <CreateSheet depts={depts} open={create} onClose={() => setCreate(false)} onDone={reload} />
      <EditSheet depts={depts} store={live} onClose={() => setEdit(null)} onChanged={reload} />
    </div>
  );
}
