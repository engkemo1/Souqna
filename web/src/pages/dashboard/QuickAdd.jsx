import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Camera, Check, ChevronLeft, Copy, ImagePlus, Loader2, Plus, RotateCw, Search, SlidersHorizontal, X } from 'lucide-react';
import { api, upload } from '../../lib/api.js';
import { useApi, useDebounced, invalidate } from '../../lib/hooks.js';
import { useDashBase } from '../../lib/dashBase.js';
import { formatMoney } from '../../lib/format.js';
import { useI18n } from '../../lib/i18n.jsx';
import { COLOR_PRESETS, sameHex } from '../../lib/colorPresets.js';
import { DETAILS, asksSizes, asksVolume, composeName, digits, missing, pairs, toProduct, vkey } from '../../lib/quickAdd.js';
import { Input, Textarea, Switch } from '../../components/ui/Field.jsx';
import Button from '../../components/ui/Button.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { EmptyState, ErrorState, errorMessage } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { PageHeader } from '../../components/dash/Kit.jsx';
import { cx } from '../../components/ui/cx.js';

const EMPTY = { media: [], section: '', name: '', named: false, details: [], desc: '', brand: '', type: '', price: '', was: '', colors: [], sizes: [], count: false, qty: '', grid: {}, noReturn: false };
const plain = (s) => String(s || '').toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

/** Big phone photos are made smaller before they leave the phone: much faster on mobile data. */
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.2 * 1024 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

const Chip = ({ on, children, className, ...rest }) => (
  <button type="button" aria-pressed={!!on} className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-1.5 text-[15px] font-semibold transition active:scale-[.97]', on ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-elevated text-fg hover:border-fg/50', className)} {...rest}>{children}</button>
);
const Card = ({ title, note, error, id, end, children }) => (
  <section id={`qa-${id}`} className={cx('scroll-mt-20 rounded-2xl border bg-elevated p-4 sm:p-5', error ? 'border-sale' : 'border-line')}>
    <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-base font-bold">{title}{note && <>{' '}<span className="ms-1 text-[13px] font-normal text-muted">{note}</span></>}</h2>{end}</div>
    {children}
    {error && <p role="alert" className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-sale"><AlertCircle className="h-4 w-4 shrink-0" />{error}</p>}
  </section>
);
const Dot = ({ hex, className }) => <span aria-hidden="true" className={cx('h-5 w-5 shrink-0 rounded-full border border-black/15', className)} style={{ backgroundColor: hex }} />;

/* photos: they start uploading the moment they are picked, while the rest is being filled in */
function Photos({ f, set, jobs, add, retry, drop, error }) {
  const pick = useRef(null); const cam = useRef(null);
  const onFiles = (e) => { add([...e.target.files]); e.target.value = ''; };
  const many = f.colors.length > 1;
  const first = (m) => set({ media: [m, ...f.media.filter((x) => x.id !== m.id)] });
  const tag = (m, hex) => set({ media: f.media.map((x) => (x.id === m.id ? { ...x, colorHex: x.colorHex === hex ? null : hex } : x)) });
  return (
    <Card id="media" title="الصور" error={error} note={f.media.length ? 'أول صورة هي اللي بتظهر للعميل' : ''}>
      <input ref={pick} type="file" accept="image/*" multiple hidden onChange={onFiles} />
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />
      {many && f.media.length > 0 && <p className="mb-3 rounded-xl bg-secondary px-3 py-2 text-[13px]">دوس على اللون تحت كل صورة، عشان العميل لما يختار لون يشوف صورته.</p>}
      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
        {f.media.map((m, i) => (
          <li key={m.id}>
            <div className="relative overflow-hidden rounded-xl border border-line">
              <button type="button" onClick={() => first(m)} aria-label={i ? 'خليها أول صورة' : 'أول صورة'} className="block w-full"><img src={`${m.base}/sm.webp`} alt="" className="aspect-[4/5] w-full object-cover" style={{ backgroundColor: m.color }} /></button>
              {i === 0 && <span className="absolute bottom-1.5 start-1.5 rounded-full bg-fg px-2 py-0.5 text-[11px] font-bold text-canvas">الأولى</span>}
              <button type="button" onClick={() => set({ media: f.media.filter((x) => x.id !== m.id) })} aria-label="شيل الصورة" className="absolute end-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-white/95 text-neutral-900 shadow"><X className="h-4 w-4" /></button>
            </div>
            {many && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {f.colors.map((c) => <button key={c.hex} type="button" onClick={() => tag(m, c.hex)} aria-label={`الصورة دي ${c.name_ar}`} aria-pressed={m.colorHex === c.hex} className={cx('grid h-8 w-8 place-items-center rounded-full border-2', m.colorHex === c.hex ? 'border-brand' : 'border-transparent')}><Dot hex={c.hex} /></button>)}
              </div>
            )}
          </li>
        ))}
        {jobs.map((j) => (
          <li key={j.key} className="relative overflow-hidden rounded-xl border border-line">
            <img src={j.preview} alt="" className="aspect-[4/5] w-full object-cover opacity-50" />
            <span className="absolute inset-0 grid place-items-center">
              {j.error ? <button type="button" onClick={() => retry(j)} className="inline-flex items-center gap-1 rounded-full bg-sale px-3 py-1.5 text-xs font-bold text-white"><RotateCw className="h-3.5 w-3.5" />حاول تاني</button> : <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold tabular text-neutral-900">{j.progress < 100 ? `${j.progress}%` : 'بنجهّزها'}</span>}
            </span>
            <button type="button" onClick={() => drop(j)} aria-label="شيل الصورة" className="absolute end-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-white/95 text-neutral-900 shadow"><X className="h-4 w-4" /></button>
          </li>
        ))}
        {f.media.length + jobs.length < 12 && (
          <li className={cx(!f.media.length && !jobs.length && 'col-span-3 sm:col-span-5')}>
            <div className={cx('grid h-full gap-2', f.media.length || jobs.length ? 'min-h-24' : 'grid-cols-2')}>
              <button type="button" onClick={() => pick.current?.click()} className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line-strong text-sm font-semibold transition hover:border-fg/40"><ImagePlus className="h-6 w-6 text-brand" />{f.media.length || jobs.length ? 'زوّد' : 'من الصور'}</button>
              {!f.media.length && !jobs.length && <button type="button" onClick={() => cam.current?.click()} className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line-strong text-sm font-semibold transition hover:border-fg/40"><Camera className="h-6 w-6 text-brand" />صوّر دلوقتي</button>}
            </div>
          </li>
        )}
      </ul>
    </Card>
  );
}

/* every section: search first, then the main groups. Sections people really use come first; empty ones wait behind a button. */
function AllSections({ open, onClose, all, onPick, onAsk }) {
  const [q, setQ] = useState(''); const [root, setRoot] = useState(''); const [empties, setEmpties] = useState(false);
  useEffect(() => { if (open) { setQ(''); setRoot(''); setEmpties(false); } }, [open]);
  const roots = useMemo(() => { const m = new Map(); for (const s of all) m.set(s.root, { slug: s.root, name: s.rootName, n: (m.get(s.root)?.n || 0) + s.n }); return [...m.values()].sort((a, b) => b.n - a.n); }, [all]);
  const words = plain(q).split(' ').filter(Boolean);
  const hit = (s) => { const t = plain(`${s.name} ${s.noun} ${s.path} ${s.name_en} ${(s.types?.options || []).map((o) => `${o.ar} ${o.one || ''}`).join(' ')}`); return words.every((w) => t.includes(w)); };
  const list = words.length ? all.filter(hit) : root ? all.filter((s) => s.root === root) : [];
  const used = list.filter((s) => s.n > 0); const none = list.filter((s) => !s.n);
  // «قميص» typed: the section that holds shirts opens with «قميص» already chosen
  const typeHit = (s) => (words.length ? (s.types?.options || []).find((o) => words.some((w) => w.length > 2 && plain(`${o.ar} ${o.one || ''}`).split(' ').includes(w))) : null);
  const row = (s) => (
    <button key={s.slug} type="button" onClick={() => onPick(s, typeHit(s)?.v)} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-line px-4 py-2 text-start transition hover:border-fg/40">
      <span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{s.name}</span><span className="block truncate text-xs text-muted">{s.path || s.rootName}{typeHit(s) ? ` · ${typeHit(s).ar}` : ''}</span></span>
      <ChevronLeft className="h-4 w-4 shrink-0 text-muted ltr:rotate-180" aria-hidden="true" />
    </button>
  );
  return (
    <Sheet open={open} onClose={onClose} title="اختار القسم" size="lg">
      <div className="space-y-4 pb-4">
        <div className="relative"><Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} className="ps-10" aria-label="دوّر على قسم" placeholder="اكتب النوع: جاكيت، عطر، سلسلة…" /></div>
        {!words.length && <div className="flex flex-wrap gap-2">{roots.map((r) => <Chip key={r.slug} on={root === r.slug} onClick={() => { setRoot(r.slug); setEmpties(false); }}>{r.name}</Chip>)}</div>}
        {list.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{used.map(row)}{(empties || !used.length || (words.length > 0 && used.length < 4)) && none.map(row)}</div>}
        {!words.length && !empties && used.length > 0 && none.length > 0 && <button type="button" onClick={() => setEmpties(true)} className="h-11 text-sm font-semibold text-brand">أقسام لسه مفيهاش منتجات ({none.length})</button>}
        {words.length > 0 && !list.length && (
          <div className="rounded-xl bg-secondary p-4 text-sm"><p className="font-semibold">مفيش قسم بالاسم ده.</p><p className="mt-1 text-muted">جرّب كلمة أبسط، أو اختار أقرب قسم دلوقتي وابعتلنا الاسم نراجعه.</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => onAsk(q.trim())}>ابعت «{q.trim()}» للمراجعة</Button></div>
        )}
      </div>
    </Sheet>
  );
}

function MoreColors({ open, onClose, value, toggle, known, shades }) {
  const [name, setName] = useState(''); const [hex, setHex] = useState('#B08D57');
  const list = COLOR_PRESETS.map(([h, ar, en]) => ({ hex: h.toUpperCase(), name_ar: ar, name_en: en })).filter((c) => !known.some((k) => plain(k.name_ar) === plain(c.name_ar)));
  const same = [...known, ...list].find((c) => plain(c.name_ar) === plain(name));
  const add = () => { if (!name.trim()) return; const c = same || { hex: hex.toUpperCase(), name_ar: name.trim(), name_en: name.trim() }; if (!value.some((x) => sameHex(x.hex, c.hex))) toggle(c); setName(''); onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title={shades ? 'الدرجات' : 'الألوان'} footer={<Button full onClick={onClose}>تمام</Button>}>
      <div className="space-y-5 pb-4">
        <div className="grid grid-cols-3 gap-2">{list.map((c) => { const on = value.some((x) => sameHex(x.hex, c.hex)); return <Chip key={c.hex} on={on} onClick={() => toggle(c)} className="!justify-start !px-2.5 text-sm"><Dot hex={c.hex} />{c.name_ar}</Chip>; })}</div>
        <div className="rounded-xl border border-dashed border-line-strong p-3">
          <p className="mb-2 text-sm font-semibold">{shades ? 'درجة باسمها' : 'لون مش موجود'}</p>
          <div className="flex gap-2"><input type="color" value={hex} onChange={(e) => setHex(e.target.value)} aria-label="شكل اللون" className="h-12 w-14 shrink-0 cursor-pointer rounded-xl border border-line-strong bg-elevated p-1" />
            <Input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder={shades ? 'مثال: Nude 02' : 'مثال: كشميري'} aria-label="اسم اللون" /><Button onClick={add} disabled={!name.trim()}>ضيف</Button></div>
        </div>
      </div>
    </Sheet>
  );
}

function Sizes({ f, set, info, section, volume }) {
  const [more, setMore] = useState(false); const [own, setOwn] = useState('');
  const kind = section?.kind || 'clothes';
  const sets = (section?.sizeSets?.length ? section.sizeSets : info.sizeSets.filter((s) => s.every((z) => info.sizeLists[kind].includes(z)))).slice(0, 4);
  const key = (l) => [...l].sort().join('|'); const cur = key(f.sizes);
  const flip = (z) => set({ sizes: f.sizes.includes(z) ? f.sizes.filter((x) => x !== z) : [...f.sizes, z] });
  const list = [...info.sizeLists[kind], ...f.sizes.filter((z) => !info.sizeLists[kind].includes(z))];
  const open = more || !sets.length || (f.sizes.length > 0 && !sets.some((s) => key(s) === cur));
  const add = () => { const z = own.trim().slice(0, 12); if (z && !f.sizes.includes(z)) flip(z); setOwn(''); };
  return (
    <Card id="sizes" title={volume ? 'الحجم' : 'المقاسات'} note={volume ? 'اختياري' : 'اللي بتستخدمها الأول'} end={f.sizes.length > 0 && <button type="button" onClick={() => set({ sizes: [] })} className="h-9 text-[13px] font-semibold text-muted">امسح</button>}>
      <div className="flex flex-wrap gap-2">
        {sets.map((s) => <Chip key={key(s)} on={key(s) === cur} onClick={() => set({ sizes: key(s) === cur ? [] : s })}><bdi>{s.length > 5 ? `${s[0]} … ${s[s.length - 1]}` : s.join(' · ')}</bdi></Chip>)}
        {sets.length > 0 && !open && <Chip onClick={() => setMore(true)} className="border-dashed"><Plus className="h-4 w-4" />غيرهم</Chip>}
      </div>
      {open && (
        <div className={cx(sets.length > 0 && 'mt-3 border-t border-line pt-3')}>
          <div className="flex flex-wrap gap-2">{list.map((z) => <Chip key={z} on={f.sizes.includes(z)} onClick={() => flip(z)} className="min-w-12 !px-3"><bdi>{z}</bdi></Chip>)}</div>
          <div className="mt-3 flex max-w-xs gap-2"><Input value={own} maxLength={12} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder={volume ? 'حجم تاني' : 'مقاس تاني'} aria-label={volume ? 'حجم تاني' : 'مقاس تاني'} /><Button variant="secondary" disabled={!own.trim()} onClick={add}>ضيف</Button></div>
        </div>
      )}
    </Card>
  );
}

function Quantity({ f, set, error }) {
  const combos = pairs(f); const many = f.colors.length > 0 || f.sizes.length > 0;
  const [all, setAll] = useState('');
  const fill = (v) => { setAll(v); set({ grid: Object.fromEntries(combos.map(([c, s]) => [vkey(c, s), v])) }); };
  const label = ([c, s]) => [f.colors.find((x) => x.hex === c)?.name_ar, s].filter(Boolean).join(' · ');
  const box = 'h-11 w-20 rounded-xl border border-line-strong bg-elevated text-center text-base tabular outline-none focus:border-ring';
  return (
    <Card id="qty" title="الكمية" error={error}>
      <div className="grid grid-cols-2 gap-2"><Chip on={!f.count} onClick={() => set({ count: false })}>متوفر</Chip><Chip on={f.count} onClick={() => set({ count: true })}>اكتب العدد</Chip></div>
      {!f.count && <p className="mt-2 text-[13px] text-muted">هيفضل متاح للعميل لحد ما تقول «خلص» بضغطة.</p>}
      {f.count && !many && <label className="mt-3 flex items-center justify-between gap-3 text-sm font-semibold">عندك كام قطعة؟<input inputMode="numeric" value={f.qty} onChange={(e) => set({ qty: digits(e.target.value) })} className={box} /></label>}
      {f.count && many && (
        <div className="mt-3 space-y-2">
          <label className="flex items-center justify-between gap-3 rounded-xl bg-secondary px-3 py-2 text-sm font-semibold">نفس العدد للكل<input inputMode="numeric" value={all} onChange={(e) => fill(digits(e.target.value))} className={box} /></label>
          {combos.map(([c, s]) => <label key={vkey(c, s)} className="flex items-center justify-between gap-3 px-3 text-sm"><span className="flex items-center gap-2">{c && <Dot hex={c} />}<bdi>{label([c, s])}</bdi></span><input inputMode="numeric" value={f.grid[vkey(c, s)] || ''} onChange={(e) => set({ grid: { ...f.grid, [vkey(c, s)]: digits(e.target.value) } })} className={box} /></label>)}
        </div>
      )}
    </Card>
  );
}

function Recent({ base, tick }) {
  const { data, reload } = useApi('/owner/products/quick-add/recent'); const toast = useToast(); const { t, lang } = useI18n(); const [busy, setBusy] = useState(0);
  useEffect(() => { if (tick) reload?.(); }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data?.items?.length) return null;
  const flip = async (p) => {
    setBusy(p.id);
    try { await api(`/owner/products/quick-add/${p.id}/sold-out`, { method: 'POST', body: { out: !p.soldOut } }); toast({ title: p.soldOut ? 'رجع متوفر' : 'اتكتب عليه «خلص»' }); invalidate('/owner/products'); reload?.(); } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); } finally { setBusy(0); }
  };
  return (
    <section className="mt-8"><h2 className="mb-3 text-base font-bold">آخر اللي ضفته</h2>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-elevated">
        {data.items.map((p) => (
          <li key={p.id} className="flex items-center gap-3 p-3">
            <img src={p.image ? `${p.image.base}/thumb.webp` : undefined} alt="" className="h-14 w-11 shrink-0 rounded-lg bg-secondary object-cover" />
            <Link to={`${base}/products/${p.id}`} className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.name}</span><span className="text-[13px] text-muted">{formatMoney(p.price, lang)}{p.status === 'draft' ? ' · مسودة' : ''}</span></Link>
            {!p.counted && p.status === 'active' && <Button size="sm" variant={p.soldOut ? 'primary' : 'secondary'} loading={busy === p.id} onClick={() => flip(p)}>{p.soldOut ? 'رجع' : 'خلص'}</Button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function QuickAdd() {
  const base = useDashBase(); const nav = useNavigate(); const toast = useToast(); const { t } = useI18n();
  const { data: info, loading, error, reload } = useApi('/owner/products/quick-add');
  const KEEP = `twist.quickAdd:${base}`;
  const [f, setF] = useState(EMPTY); const [jobs, setJobs] = useState([]); const [errs, setErrs] = useState({});
  const [sheet, setSheet] = useState(''); const [saving, setSaving] = useState(''); const [done, setDone] = useState(null); const [back, setBack] = useState(false); const [tick, setTick] = useState(0);
  const [picked, setPicked] = useState(null); // a section chosen from the full list
  const started = useRef(0); const ready = useRef(false);
  const set = useCallback((p) => { if (!started.current) started.current = Date.now(); setF((x) => ({ ...x, ...(typeof p === 'function' ? p(x) : p) })); setErrs({}); }, []);

  // what was typed before the page was closed comes back
  useEffect(() => {
    if (!info?.enabled || ready.current) return;
    ready.current = true;
    api('/owner/products/quick-add/opened', { method: 'POST' }).catch(() => {});
    let old = null; try { old = JSON.parse(localStorage.getItem(KEEP) || 'null'); } catch { /* storage unavailable */ }
    if (old && Date.now() - old.at < 3 * 864e5 && (old.f.media.length || old.f.name || old.f.price)) { setF({ ...EMPTY, ...old.f }); started.current = Date.now() - (old.ms || 0); setBack(true); } else setF((x) => ({ ...x, count: info.last.trackStock, noReturn: info.last.noReturn }));
  }, [info, KEEP]);
  useEffect(() => {
    if (!ready.current || done) return undefined;
    const id = setTimeout(() => { try { if (f.media.length || f.price || f.named || f.section) localStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), ms: started.current ? Date.now() - started.current : 0, f })); } catch { /* storage unavailable */ } }, 400);
    return () => clearTimeout(id);
  }, [f, KEEP, done]);
  const forget = () => { try { localStorage.removeItem(KEEP); } catch { /* storage unavailable */ } };

  const mine = info?.sections || [];
  const section = useMemo(() => mine.find((s) => s.slug === f.section) || (picked?.slug === f.section ? picked : null) || info?.all?.find((s) => s.slug === f.section) || null, [mine, f.section, picked, info]);
  const kind = section?.kind; const volume = asksVolume(kind);
  const auto = composeName(section, f); const name = f.named ? f.name : auto; const full = { ...f, name };
  const pickSection = (s, type) => {
    setPicked(s); setSheet('');
    set((x) => ({ section: s.slug, type: type || (x.section === s.slug ? x.type : ''), details: s.kind === kind ? x.details : [], sizes: s.kind === kind ? x.sizes : [] })); // sizes of shoes mean nothing on a bag
  };
  const buttons = section && !mine.some((s) => s.slug === section.slug) ? [section, ...mine] : mine;

  // the name says another section, or another product already has it: ask, never change by itself
  const slow = useDebounced(name, 700);
  const { data: check } = useApi(info?.enabled && slow.trim().length > 2 && section ? `/owner/products/quick-add/check?name=${encodeURIComponent(slow)}&department=${section.slug}` : null, { keepPrevious: false });

  const send = useCallback(async (job) => {
    setJobs((l) => l.map((x) => (x.key === job.key ? { ...x, error: false, progress: 0 } : x)));
    try {
      const fd = new FormData(); fd.append('files', await shrink(job.file));
      const r = await upload('/owner/media?kind=product', fd, (progress) => setJobs((l) => l.map((x) => (x.key === job.key ? { ...x, progress } : x))));
      setJobs((l) => { if (l.some((x) => x.key === job.key)) setF((x) => (x.media.some((m) => m.id === r.media[0]?.id) ? x : { ...x, media: [...x.media, ...r.media] })); return l.filter((x) => x.key !== job.key); });
      URL.revokeObjectURL(job.preview);
    } catch { setJobs((l) => l.map((x) => (x.key === job.key ? { ...x, error: true } : x))); }
  }, []);
  const addPhotos = (files) => {
    if (!started.current) started.current = Date.now();
    const list = files.filter((x) => x.type.startsWith('image/') || /\.(heic|heif)$/i.test(x.name)).slice(0, Math.max(0, 12 - f.media.length - jobs.length)).map((file, i) => ({ key: `${Date.now()}-${i}`, file, preview: URL.createObjectURL(file), progress: 0, error: false }));
    setJobs((l) => [...l, ...list]); setErrs({});
    (async () => { for (const j of list) await send(j); })(); // one after the other keeps the photos in the order they were picked
  };

  const publish = async (status) => {
    const e = missing(full, section);
    if (jobs.some((j) => j.error)) e.media = 'فيه صورة ماترفعتش: حاول تاني أو شيلها';
    if (status === 'draft') { for (const k of ['media', 'section', 'qty']) delete e[k]; }
    if (Object.keys(e).length) { setErrs(e); document.getElementById(`qa-${Object.keys(e)[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    setSaving(status);
    try {
      const r = await api('/owner/products', { method: 'POST', body: toProduct(full, section, status) });
      const id = r.product.id; const seconds = started.current ? Math.min(7200, Math.round((Date.now() - started.current) / 1000)) : 0;
      if (section) api('/owner/category-usage', { method: 'POST', body: { department: section.slug } }).catch(() => {});
      forget(); invalidate('/owner/products');
      if (status === 'draft') { nav(`${base}/products/${id}`); return; }
      await api('/owner/products/quick-add/done', { method: 'POST', body: { productId: id, seconds, photos: f.media.length } }).catch(() => {});
      setDone({ id, name, image: f.media[0], review: r.product.status === 'draft' }); setTick((x) => x + 1); setBack(false); window.scrollTo({ top: 0 });
    } catch (err) {
      if (err.code === 'photos_gone') { setErrs({ media: err.message }); document.getElementById('qa-media')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } else toast({ tone: 'error', title: errorMessage(t, err) });
    } finally { setSaving(''); }
  };
  const again = (same) => {
    setF(same ? { ...f, media: [], colors: [], details: [], named: false, name: '', desc: '', grid: {}, qty: '' } : { ...EMPTY, count: f.count, noReturn: f.noReturn });
    setJobs([]); setDone(null); setErrs({}); started.current = 0; window.scrollTo({ top: 0 });
  };
  const ask = async (word) => {
    try { await api('/owner/category-requests', { method: 'POST', body: { name_ar: word.slice(0, 40), note: 'من الإضافة السريعة' } }); toast({ title: 'وصلنا الاسم وهنراجعه. اختار أقرب قسم دلوقتي.' }); } catch (e) {
      toast(e.code === 'section_exists' ? { title: 'القسم ده موجود باسم قريب، دوّر عليه في القايمة' } : { tone: 'error', title: errorMessage(t, e) });
    }
  };

  if (loading && !info) return <div className="mx-auto max-w-2xl space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;
  if (error && !info) return <div><ErrorState error={error} onRetry={reload} /><p className="text-center"><Link to={`${base}/products/new?full=1`} className="inline-flex h-11 items-center text-sm font-semibold text-brand">ضيف من الشاشة الكاملة</Link></p></div>;
  if (!info?.enabled) return <EmptyState icon={Plus} title="ضيف منتجك من الشاشة الكاملة" action={<Button to={`${base}/products/new?full=1`}>منتج جديد</Button>} />;

  if (done) return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-3xl border border-line bg-elevated p-6 text-center" role="status">
        <div className="relative mx-auto w-32"><img src={done.image ? `${done.image.base}/sm.webp` : undefined} alt="" className="aspect-[4/5] w-full rounded-2xl object-cover" /><span className="absolute -bottom-3 start-1/2 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full bg-emerald-600 text-white rtl:translate-x-1/2"><Check className="h-5 w-5" strokeWidth={3} /></span></div>
        <h1 className="mt-6 text-xl font-extrabold">{done.review ? 'المنتج اتحفظ وبيتراجع' : 'المنتج اتنشر'}</h1><p className="mt-1 text-muted">{done.name}</p>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2"><Button size="lg" icon={Copy} onClick={() => again(true)}>ضيف واحد زيه</Button><Button size="lg" variant="secondary" icon={Plus} onClick={() => again(false)}>منتج تاني خالص</Button></div>
        <p className="mt-3 text-[13px] text-muted">«زيه» بيسيب القسم والمقاسات والسعر، وإنت تغيّر الصور واللون.</p>
        <Link to={`${base}/products/${done.id}`} className="mt-3 inline-flex h-11 items-center text-sm font-semibold text-brand">افتح المنتج وزوّد تفاصيل</Link>
      </div>
      <Recent base={base} tick={tick} />
    </div>
  );

  const off = Number(f.was) > Number(f.price) && Number(f.price) > 0 ? Math.round((1 - Number(f.price) / Number(f.was)) * 100) : 0;
  const toggleColor = (c) => set((x) => { const on = x.colors.some((y) => sameHex(y.hex, c.hex)); return on ? { colors: x.colors.filter((y) => !sameHex(y.hex, c.hex)), media: x.media.map((m) => (sameHex(m.colorHex, c.hex) ? { ...m, colorHex: null } : m)) } : x.colors.length >= 12 ? {} : { colors: [...x.colors, { hex: c.hex.toUpperCase(), name_ar: c.name_ar, name_en: c.name_en }] }; });
  const known = [...info.colors]; for (const [h, ar, en] of COLOR_PRESETS) { if (known.length >= 6) break; if (!known.some((k) => plain(k.name_ar) === plain(ar))) known.push({ hex: h.toUpperCase(), name_ar: ar, name_en: en }); }
  const shown = [...known, ...f.colors.filter((c) => !known.some((k) => sameHex(k.hex, c.hex)))];
  const uploading = jobs.some((j) => !j.error);

  return (
    <div className="mx-auto max-w-2xl pb-28 md:pb-0">
      <PageHeader title="إضافة منتج" subtitle="شاشة واحدة واختيارات جاهزة من شغلك" back={`${base}/products`} className="!mb-4" />
      {back && <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-3 text-sm"><span>رجّعنالك المنتج اللي كنت بتضيفه.</span><button type="button" onClick={() => { forget(); setBack(false); again(false); }} className="h-9 shrink-0 font-semibold text-brand">ابدأ من جديد</button></div>}
      <div className="space-y-4">
        <Photos f={f} set={set} jobs={jobs} add={addPhotos} retry={send} drop={(j) => setJobs((l) => l.filter((x) => x.key !== j.key))} error={errs.media} />

        <Card id="section" title="القسم" note={mine.length ? 'أقسامك اللي بتبيع فيها' : ''} error={errs.section}>
          <div className="flex flex-wrap gap-2">
            {buttons.map((s) => <Chip key={s.slug} on={f.section === s.slug} onClick={() => pickSection(s)}>{s.name}{s.note && <span className="text-xs font-normal opacity-70">{s.note}</span>}</Chip>)}
            <Chip onClick={() => setSheet('sections')} className="border-dashed"><Search className="h-4 w-4" />قسم تاني</Chip>
          </div>
          {section?.path && <p className="mt-3 text-[13px] text-muted">هيظهر في: {section.path} › <b className="text-fg">{section.name}</b></p>}
        </Card>

        {section && (
          <>
            {section.types && (
              <Card id="type" title={section.types.key === 'fabric' ? 'القماش' : 'النوع'} note="العميل بيفلتر بيه">
                <div className="flex flex-wrap gap-2">{section.types.options.map((o) => <Chip key={o.v} on={f.type === o.v} onClick={() => set({ type: f.type === o.v ? '' : o.v })}>{o.ar}</Chip>)}</div>
              </Card>
            )}
            {volume && <Card id="brand" title="الماركة" note="اختياري"><Input value={f.brand} maxLength={60} onChange={(e) => set({ brand: e.target.value })} aria-label="الماركة" placeholder={kind === 'perfume' ? 'مثال: Lattafa' : 'مثال: Maybelline'} /></Card>}
            <Card id="colors" title={volume ? 'الدرجات' : 'اللون'} note={volume ? 'لو ليه أكتر من درجة' : 'ممكن أكتر من لون'}>
              <div className="flex flex-wrap gap-2">
                {(volume ? f.colors : shown).map((c) => <Chip key={c.hex} on={f.colors.some((x) => sameHex(x.hex, c.hex))} onClick={() => toggleColor(c)} className="!px-3"><Dot hex={c.hex} />{c.name_ar}</Chip>)}
                <Chip onClick={() => setSheet('colors')} className="border-dashed"><Plus className="h-4 w-4" />{volume ? 'ضيف درجة' : 'لون تاني'}</Chip>
              </div>
            </Card>
            {(asksSizes(kind) || volume) && <Sizes key={kind} f={f} set={set} info={info} section={section} volume={volume} />}
          </>
        )}

        <Card id="price" title="السعر" error={errs.price || errs.was} end={off > 0 && <span className="rounded-full bg-sale px-2.5 py-0.5 text-sm font-bold text-white">خصم {off}%</span>}>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-[13px] font-semibold">سعر البيع<Input size="lg" inputMode="numeric" value={f.price} onChange={(e) => set({ price: digits(e.target.value) })} suffix="ج.م" className="mt-1.5" invalid={!!errs.price} /></label>
            <label className="text-[13px] font-semibold">قبل الخصم <span className="font-normal text-muted">(اختياري)</span><Input size="lg" inputMode="numeric" value={f.was} onChange={(e) => set({ was: digits(e.target.value) })} suffix="ج.م" className="mt-1.5" invalid={!!errs.was} /></label>
          </div>
        </Card>
        <Quantity f={f} set={set} error={errs.qty} />

        <Card id="name" title="اسم المنتج" note={section && !volume ? 'اتكوّن من اختياراتك، وتقدر تغيّره' : ''} error={errs.name}>
          <Input size="lg" value={name} maxLength={120} onChange={(e) => set({ name: e.target.value, named: true })} aria-label="اسم المنتج" placeholder={volume ? 'اكتب الاسم زي ما مكتوب على العلبة' : section?.types && !f.type ? 'اختار النوع والاسم يتكتب لوحده' : 'اختار القسم والاسم يتكتب لوحده'} invalid={!!errs.name} />
          {f.named && auto && f.name !== auto && <button type="button" onClick={() => set({ named: false, name: '' })} className="mt-2 h-9 text-[13px] font-semibold text-brand">رجّع «{auto}»</button>}
          {!f.named && DETAILS[kind]?.length > 0 && <><p className="mb-2 mt-3 text-[13px] text-muted">إيه اللي يميّزه؟</p><div className="flex flex-wrap gap-2">{DETAILS[kind].map((d) => <Chip key={d} on={f.details.includes(d)} onClick={() => set((x) => ({ details: x.details.includes(d) ? x.details.filter((y) => y !== d) : [...x.details, d] }))} className="!min-h-10 !px-3 text-sm">{d}</Chip>)}</div></>}
          {check?.better && f.named && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-950 dark:bg-amber-400/10 dark:text-amber-100"><span>الاسم أقرب لقسم «{check.better.name}».</span><Button size="xs" variant="secondary" onClick={() => { const s = info.all.find((x) => x.slug === check.better.slug); if (s) pickSection(mine.find((x) => x.slug === s.slug) || s); }}>انقله هناك</Button></div>}
          {check?.taken && <p className="mt-3 text-[13px] text-muted">عندك منتج بنفس الاسم. زوّد كلمة تفرّقهم عشان العميل ما يتلخبطش.</p>}
        </Card>

        <Card id="desc" title="الوصف" note="اختياري، بس بيقلل أسئلة العملاء"><Textarea rows={3} maxLength={4000} value={f.desc} onChange={(e) => set({ desc: e.target.value })} aria-label="الوصف" placeholder="الخامة، المقاس مظبوط ولا واسع، وأي حاجة العميل بيسأل عنها" /></Card>
        <div className="rounded-2xl border border-line bg-elevated p-4"><Switch checked={f.noReturn} onChange={(v) => set({ noReturn: v })} label="المنتج ده مفيهوش استرجاع" /></div>
        <button type="button" onClick={() => publish('draft')} disabled={!!saving || uploading} className="flex min-h-12 w-full items-center justify-between rounded-2xl px-4 text-sm font-semibold text-muted hover:bg-fg/[0.04] disabled:opacity-50"><span className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4" />تفاصيل أكتر (عرض بوقت، الخامة، الغسيل…)</span><span>بيتحفظ مسودة</span></button>
      </div>
      <div className={cx('fixed inset-x-0 z-30 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur md:sticky md:inset-x-auto md:bottom-0 md:mt-4 md:rounded-t-2xl md:border md:border-b-0', base === '/dashboard' ? 'bottom-[calc(64px+var(--safe-b,0px))]' : 'bottom-0 pb-[calc(12px+var(--safe-b,0px))] md:pb-3')}>
        <div className="mx-auto max-w-2xl"><Button full size="lg" loading={saving === 'active'} disabled={uploading || !!saving} onClick={() => publish('active')} icon={uploading ? Loader2 : undefined}>{uploading ? 'الصور بتترفع…' : 'انشر المنتج'}</Button></div>
      </div>
      <Recent base={base} tick={tick} />
      <AllSections open={sheet === 'sections'} onClose={() => setSheet('')} all={info.all} onPick={(s, type) => pickSection(mine.find((x) => x.slug === s.slug) || s, type)} onAsk={ask} />
      <MoreColors open={sheet === 'colors'} onClose={() => setSheet('')} value={f.colors} toggle={toggleColor} known={volume ? [] : known} shades={volume} />
    </div>
  );
}
