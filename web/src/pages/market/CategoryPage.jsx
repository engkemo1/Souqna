import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, PackagePlus, Sparkles } from 'lucide-react';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import { CategoryImage, CircleRail, deptName, deptHref } from '../../components/market/CategoryCards.jsx';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../../components/store/ProductCard.jsx';
import QuickAddSheet from '../../components/store/QuickAddSheet.jsx';
import Button from '../../components/ui/Button.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { Select } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useApi, useDebounced } from '../../lib/hooks.js';
import { useViewMemory } from '../../lib/viewMemory.js';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useDepartments } from '../../lib/departments.js';
import KindChips, { sectionKinds } from '../../components/market/KindChips.jsx';
import { ageLabel } from '../../lib/childSize.js';
import { PROFILES, sectionPageDescription, sectionPageTitle, sectionTitle } from '@souqna/shared/catalog';
import NotFound from '../NotFound.jsx';
import StylistChat from '../../components/market/StylistChat.jsx';
import { DEPT_BANNERS } from '../../lib/deptBanners.js';

const SITE = typeof window !== 'undefined' ? window.location.origin : '';

/** Title / description / canonical / BreadcrumbList for the current section. Server-rendered too (for crawlers); this keeps client navigation in sync. */
function useSeo({ dept, trail, lang, canonical, kind }) {
  useEffect(() => {
    if (!dept) return undefined;
    const own = deptName(dept, lang);
    const name = kind ? kind.name : lang === 'ar' && trail.length > 1 ? sectionTitle(own, trail[0].slug) : own; // the same rule as the server's page
    const title = (!kind && (dept.seo?.title?.[lang] || dept.seo?.title?.ar)) || (lang === 'ar' ? sectionPageTitle(name) : `${name} in Banha | Prices & Styles | Twist`); // same rule as the server
    const desc = (!kind && (dept.seo?.description?.[lang] || dept.seo?.description?.ar || dept.description?.[lang] || dept.description?.ar)) || (lang === 'ar' ? sectionPageDescription(name, kind ? kind.n : dept.product_count) : `Shop ${name} from many Banha stores on Twist: compare prices and styles in one place and order online.`);
    const url = `${SITE}/c/${canonical || dept.slug}${kind ? `/${kind.v}` : ''}`;
    document.title = title;
    const meta = (sel, make) => { let el = document.head.querySelector(sel); if (!el) { el = make(); document.head.appendChild(el); } return el; };
    meta('meta[name="description"]', () => Object.assign(document.createElement('meta'), { name: 'description' })).setAttribute('content', desc);
    meta('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' })).setAttribute('href', url);
    const ld = meta('script[data-twist-breadcrumb]', () => { const s = document.createElement('script'); s.type = 'application/ld+json'; s.dataset.twistBreadcrumb = '1'; return s; });
    ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: lang === 'ar' ? 'الرئيسية' : 'Home', item: `${SITE}/` }, ...trail.map((c) => ({ name: deptName(c, lang), item: `${SITE}/c/${c.slug}` })), ...(kind ? [{ name: kind.name, item: url }] : [])].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.item })) });
    return () => { document.head.querySelector('script[data-twist-breadcrumb]')?.remove(); };
  }, [dept, trail, lang, canonical, kind]);
}

/* ---- Amazon-style department page: tiles to shop by type, then white shelves (best sellers, new, deals, one per sub-section) ---- */
function useSeen() {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: '500px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen];
}

// Designed banners (photo + headline baked in). Slugs without an entry keep the standard header below.
const CARD = 'rounded-3xl bg-white p-4 shadow-[0_2px_10px_-4px_rgba(3,36,77,0.12)] ring-1 ring-black/5 sm:p-6';

const RAIL_STATE = new Map(); // url -> { open, extra, page }: an opened shelf stays opened (and keeps what it loaded) when the shopper comes back from a product

function Rail({ id, title, url, to, lang, ratio, onQuickAdd, min = 1 }) {
  const [ref, seen] = useSeen();
  const { data } = useApi(url, { enabled: seen });
  const box = useRef(null);
  const saved = RAIL_STATE.get(url);
  const [open, setOpen] = useState(!!saved?.open);
  const [extra, setExtra] = useState(saved?.extra || []);
  const [page, setPage] = useState(saved?.page || 1);
  const [busy, setBusy] = useState(false);
  useEffect(() => { RAIL_STATE.set(url, { open, extra, page }); }, [url, open, extra, page]);
  const first = data?.items || [];
  const all = [...first, ...extra];
  const items = open ? all : first.slice(0, 12);
  const total = data?.total ?? 0;
  if (data && first.length < min) return null;
  const more = async () => {
    setBusy(true);
    try { const r = await api(`${url}&page=${page + 1}`); setExtra((e) => [...e, ...(r.items || [])]); setPage(page + 1); } catch { /* ignore */ }
    setBusy(false);
  };
  const nudge = (dir) => { const el = box.current; if (!el) return; const rtl = getComputedStyle(el).direction === 'rtl'; el.scrollBy({ left: dir * (rtl ? -1 : 1) * el.clientWidth * 0.85, behavior: 'smooth' }); };
  const arrow = 'absolute top-[38%] z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-[#03244D] shadow-lg ring-1 ring-black/10 transition hover:bg-secondary sm:grid';
  const pill = 'inline-flex h-9 shrink-0 items-center rounded-full border border-line-strong bg-white px-4 text-[13px] font-bold text-[#03244D] transition hover:border-fg/40 hover:bg-secondary active:scale-95';
  const canExpand = !!data && total > 12;
  return (
    <section ref={ref} id={id} aria-label={title} className={`${CARD} scroll-mt-24 ${open ? '' : '[content-visibility:auto] [contain-intrinsic-size:auto_440px]'}`}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 font-display text-lg font-extrabold text-[#03244D] sm:text-xl">{title}{total > 0 && <span className="ms-2 text-[13px] font-semibold text-muted">{lang === 'ar' ? `${new Intl.NumberFormat('ar-EG-u-nu-latn').format(total)} منتج` : `${total} items`}</span>}</h2>
        {canExpand && <button type="button" aria-expanded={open} onClick={() => { setOpen((v) => !v); if (open) document.getElementById(id)?.scrollIntoView({ block: 'start' }); }} className={pill}>{open ? (lang === 'ar' ? 'إخفاء' : 'Show less') : (lang === 'ar' ? 'عرض الكل' : 'Show all')}</button>}
      </div>
      {open ? (
        <>
          <ProductGrid>{items.map((p, i) => <ProductCard key={`${p.store.slug}-${p.id}`} product={p} slug={p.store.slug} index={i} showStore ratio={ratio} onQuickAdd={onQuickAdd} />)}</ProductGrid>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {all.length < total && <Button variant="secondary" loading={busy} onClick={more}>{lang === 'ar' ? 'تحميل المزيد' : 'Load more'}</Button>}
            {to && <Link to={to} className="text-sm font-bold text-brand hover:underline">{lang === 'ar' ? 'افتح القسم بفلاتره ›' : 'Open section with filters ›'}</Link>}
          </div>
        </>
      ) : (
        <div className="relative">
          <div ref={box} className="scroll-x -mx-1 gap-3 px-1 pb-1 sm:gap-4">
            {!data
              ? Array.from({ length: 6 }, (_, i) => <div key={i} className="w-[44%] shrink-0 sm:w-[28%] lg:w-[20%] xl:w-[16.5%] 3xl:w-[13.6%] 4xl:w-[11.3%]"><ProductCardSkeleton /></div>)
              : items.map((p, i) => <div key={`${p.store.slug}-${p.id}`} className="w-[44%] shrink-0 snap-start sm:w-[28%] lg:w-[20%] xl:w-[16.5%] 3xl:w-[13.6%] 4xl:w-[11.3%]"><ProductCard product={p} slug={p.store.slug} index={i} showStore ratio={ratio} onQuickAdd={onQuickAdd} /></div>)}
            {canExpand && (
              <div className="w-[44%] shrink-0 snap-start sm:w-[28%] lg:w-[20%] xl:w-[16.5%] 3xl:w-[13.6%] 4xl:w-[11.3%]">
                <button type="button" onClick={() => setOpen(true)} className="flex h-full min-h-[200px] w-full flex-col items-center justify-center gap-3 rounded-2xl border-[1.5px] border-dashed border-line-strong bg-[#F6F8FB] text-center text-[#03244D] transition hover:border-fg/40 hover:bg-secondary">
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-white shadow-sm"><ChevronLeft className="h-5 w-5 ltr:rotate-180" aria-hidden="true" /></span>
                  <span className="px-3 text-sm font-bold">{lang === 'ar' ? 'شوف الكل' : 'Show all'}</span>
                  <span className="text-xs text-muted">{lang === 'ar' ? `${new Intl.NumberFormat('ar-EG-u-nu-latn').format(total - items.length)} منتج كمان` : `${total - items.length} more`}</span>
                </button>
              </div>
            )}
          </div>
          {items.length > 3 && <>
            <button type="button" aria-label={lang === 'ar' ? 'السابق' : 'Previous'} onClick={() => nudge(-1)} className={`${arrow} start-1`}><ChevronLeft className="h-5 w-5 rtl:rotate-180" /></button>
            <button type="button" aria-label={lang === 'ar' ? 'التالي' : 'Next'} onClick={() => nudge(1)} className={`${arrow} end-1`}><ChevronRight className="h-5 w-5 rtl:rotate-180" /></button>
          </>}
        </div>
      )}
    </section>
  );
}

/* Order of the sub-sections on a department page: everyday / casual pieces first (hoodies, tracksuits, tops, jeans, jackets),
 * then dresses, modest wear, nightwear, lingerie, scarves and shoes. Independent of the order set in the admin. Unknown sections go before the dresses. */
const RANK = [
  [/hood|sweat|بلوفر|سويت|هودي/i, 0], [/track|ترنج/i, 1], [/\btops?\b|shirt|tee|blouse|بلوز|تيشيرت|قميص|قمصان|توب/i, 2], [/pant|jean|trouser|بنطلون|بناطيل|جينز/i, 3],
  [/jacket|coat|جاكيت|كوت|بالطو|معطف/i, 4], [/suit|سوت|بدل/i, 5], [/dress|فستان|فساتين/i, 7], [/modest|abaya|عباي|محجبات/i, 8], [/home|بيت/i, 9],
  [/sleep|pajama|underwear|نوم|بيجام/i, 10], [/lingerie|لانجيري|داخلي/i, 11], [/hijab|scarf|طرح|ايشارب|إيشارب|شال/i, 12], [/shoe|sandal|slipper|حذاء|أحذية|احذية|صندل|شبشب/i, 13],
];
const rankOf = (d) => { const h = `${d.slug || ''} ${d.name?.ar || ''} ${d.name?.en || ''}`; const hit = RANK.find(([re]) => re.test(h)); return hit ? hit[1] : 6; };
const byPriority = (a, b) => rankOf(a) - rankOf(b) || (b.product_count || 0) - (a.product_count || 0);

export default function CategoryPage() {
  const { slug, kind: kindV = '' } = useParams(); // /c/women_underwear/pajama: one kind of the section («بيجامات») is a page of its own
  const { t, lang } = useI18n();
  const { data, error, loading, reload } = useApi(`/departments/${encodeURIComponent(slug)}`);
  const navigate = useNavigate();
  useEffect(() => { if (data?.canonical && data.redirected_from === slug && data.canonical !== slug) navigate(`/c/${data.canonical}${kindV || data.redirected_kind ? `/${kindV || data.redirected_kind}` : ''}`, { replace: true }); }, [data?.canonical, data?.redirected_from, data?.redirected_kind, slug, kindV, navigate]); // an old link lands on the canonical section — only for the answer to THIS url (while the next section loads, the previous answer is still on screen and must not bounce the click back)
  const dept = data?.department;
  const { tops, list } = useDepartments();
  const trail = useMemo(() => data?.breadcrumb || [], [data]);
  const children = data?.children || [];
  const [term, setTerm] = useState('');
  const [sort, setSort] = useState('relevance');
  const [selectedChild, setSelectedChild] = useState('');
  const kind = useMemo(() => (kindV && (data?.kinds || []).find((k) => k.v === kindV)) || null, [data, kindV]);
  const [age, setAge] = useState(''); // «تسوّق بالعمر» (kids): an age bucket from the size facet
  const [flat, setFlat] = useState(false); // false = shelves per sub-section (default for big sections), true = one list of everything
  const dq = useDebounced(term.trim(), 250);
  const activeDepartment = selectedChild || slug; // the search endpoint understands the readable slug too
  const key = new URLSearchParams({ q: dq, department: activeDepartment, sort, ...(age ? { sizes: age } : {}), ...(kindV && !selectedChild ? { kind: kindV } : {}) }).toString();
  const prods = useApi(`/search?${key}`);
  const [more, setMore] = useState({ key: '', items: [], page: 1 });
  const [busy, setBusy] = useState(false);
  const [quick, setQuick] = useState(null);
  useSeo({ dept, trail, lang, canonical: data?.canonical, kind });
  const view = useMemo(() => ({ term, sort, selectedChild, age, more, flat }), [term, sort, selectedChild, age, more, flat]);
  useViewMemory(`c:${slug}/${kindV}`, view,
    (s) => { setTerm(s.term); setSort(s.sort); setSelectedChild(s.selectedChild); setAge(s.age); setMore(s.more); setFlat(!!s.flat); }, // back: same filters, same products, same place
    () => { setTerm(''); setSort('relevance'); setSelectedChild(''); setAge(''); setFlat(false); }); // a fresh visit starts clean (the scroll to top is done by the app root)

  // «قد يهمك أيضًا»: الشنط قسم مستقل، فنوصّل لها من الإكسسوارات ومن حريمي/رجالي (والعكس) من غير ما ننقل المنتجات ولا نكرّرها
  const related = useMemo(() => {
    const root = trail[0] || dept;
    if (!root || !tops.length) return [];
    const hay = (d) => `${d.slug || ''} ${d.name?.ar || ''} ${d.name?.en || ''}`.toLowerCase();
    const BAG = /\bbags?\b|شنط|حقائب/; const ACC = /accessor|إكسسوار|اكسسوار/; const WOM = /women|حريمي|نسائي/; const MEN = /\bmen\b|رجالي/;
    const has = (d) => (d.product_count || 0) > 0;
    const bagsTop = tops.find((d) => BAG.test(hay(d)) && d.slug !== root.slug && has(d));
    const r = hay(root);
    if (ACC.test(r)) return bagsTop ? [bagsTop] : [];
    if (BAG.test(r)) return tops.filter((d) => ACC.test(hay(d)) && has(d)).slice(0, 1);
    if (!bagsTop) return [];
    const kids = list.filter((d) => d.parent === bagsTop.slug && has(d));
    const gender = WOM.test(r) ? WOM : MEN.test(r) ? MEN : null;
    const mine = gender ? kids.find((d) => gender.test(hay(d)) && BAG.test(hay(d))) : null;
    return mine ? [mine] : [];
  }, [trail, dept, tops, list]);
  if (error?.status === 404) return <NotFound />;
  const prof = PROFILES[dept?.profile];
  const ratio = (prof?.ratio || '4/5').replace('/', ' / ');
  const kindFacet = !(children.length > 1 && !selectedChild) && data?.kinds?.length !== 0 ? sectionKinds((prods.data?.facets?.attrs || []).filter((f) => f.options.some((o) => o.page))) : null; // a section with sub-sections is browsed by them
  const ageOptions = (prods.data?.facets?.sizes || []).filter((x) => x.grp === 'age');
  const items = [...(prods.data?.items || []), ...(more.key === key ? more.items : [])];
  const page = more.key === key ? more.page : 1;
  const loadMore = async () => {
    setBusy(true);
    try { const r = await api(`/search?${key}&page=${page + 1}`); setMore({ key, items: [...(more.key === key ? more.items : []), ...r.items], page: page + 1 }); } catch { /* ignore */ }
    setBusy(false);
  };
  // Show sections that are already used by a store even before their first product is published.
  // This keeps valid sections such as "فساتين سواريه" discoverable instead of hiding them
  // just because their products are currently assigned to the parent section.
  const hasContent = (c) => c.product_count > 0 || c.show_empty;
  const own = children.filter(hasContent);
  const sibs = (data?.siblings || []).filter(hasContent);
  const circles = [...(own.length ? own : sibs)].sort((x, y) => x.level - y.level || byPriority(x, y));
  const desc = dept?.description?.[lang] || dept?.description?.ar || '';
  const hasPic = !!(dept?.images?.hero || dept?.images?.card || dept?.image);
  const total = prods.data?.total || 0;
  const shelfDepts = own.filter((c) => c.product_count > 0).sort(byPriority);
  const grouped = !flat && shelfDepts.length >= 2 && !selectedChild && !dq && !age && sort === 'relevance'; // the section's own sub-sections, one shelf each

  return (
    <div className="min-h-dvh bg-[#F6F8FB] text-[#03244D]">
      <MarketHeader autoHide />
      <main>
        {error && error.status !== 404 ? <div className="container py-10"><ErrorState error={error} onRetry={reload} /></div> : !dept && loading ? (
          <div className="container py-10"><div className="h-56 animate-pulse rounded-3xl bg-fg/5" /></div>
        ) : dept && (
          <>
            {DEPT_BANNERS[dept.slug] ? (
            <section className="container pt-3 sm:pt-5">
              <nav aria-label="breadcrumb" className="mb-2 flex items-center gap-1 overflow-x-auto whitespace-nowrap text-[13px] no-scrollbar sm:flex-wrap text-muted">
                <Link to="/" className="hover:underline">{lang === 'ar' ? 'الرئيسية' : 'Home'}</Link>
                {trail.map((c, i) => (
                  <span key={c.slug} className="inline-flex items-center gap-1"><ChevronLeft className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" />
                    {i === trail.length - 1 ? <span aria-current="page" className="font-bold text-[#03244D]">{deptName(c, lang)}</span> : <Link to={`/c/${c.slug}`} className="hover:underline">{deptName(c, lang)}</Link>}
                  </span>
                ))}
              </nav>
              <div className="overflow-hidden rounded-2xl shadow-[0_14px_30px_-18px_rgba(11,31,66,.75)] ring-1 ring-black/5 sm:rounded-3xl">
                <img src={DEPT_BANNERS[dept.slug]} alt={deptName(dept, lang)} width="1584" height="672" decoding="async" fetchpriority="high" className="block h-auto w-full" />
              </div>
              <h1 className="sr-only">{kind ? kind.name : deptName(dept, lang)}</h1>
            </section>
            ) : hasPic ? (
            <section className="relative isolate overflow-hidden bg-[#EAF0F8]">
              <div className="absolute inset-0 -z-10"><CategoryImage dept={dept} priority sizes="100vw" className="opacity-90" /></div>
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/70 via-black/25 to-black/10" />
              <div className="container flex min-h-[150px] flex-col justify-end py-4 sm:min-h-[300px] sm:py-10">
                <nav aria-label="breadcrumb" className={`mb-3 flex items-center gap-1 overflow-x-auto whitespace-nowrap text-[13px] no-scrollbar sm:flex-wrap text-white/85`}>
                  <Link to="/" className="hover:underline">{lang === 'ar' ? 'الرئيسية' : 'Home'}</Link>
                  {trail.map((c, i) => (
                    <span key={c.slug} className="inline-flex items-center gap-1"><ChevronLeft className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" />
                      {i === trail.length - 1 ? <span aria-current="page" className={`font-bold text-white`}>{deptName(c, lang)}</span> : <Link to={`/c/${c.slug}`} className="hover:underline">{deptName(c, lang)}</Link>}
                    </span>
                  ))}
                </nav>
                <h1 className="font-display text-2xl font-black text-white drop-shadow sm:text-5xl">{kind ? kind.name : deptName(dept, lang)}</h1>
                {desc && <p className="mt-2 max-w-2xl text-sm leading-7 text-white/90 sm:text-base">{desc}</p>}
              </div>
            </section>
            ) : (
            <section className="border-b border-line bg-white">
              <div className="container flex items-center gap-4 py-3 sm:py-5">
                <div className="min-w-0 flex-1">
                <nav aria-label="breadcrumb" className={`mb-1.5 flex items-center gap-1 overflow-x-auto whitespace-nowrap text-[13px] no-scrollbar sm:flex-wrap text-muted`}>
                  <Link to="/" className="hover:underline">{lang === 'ar' ? 'الرئيسية' : 'Home'}</Link>
                  {trail.map((c, i) => (
                    <span key={c.slug} className={`items-center gap-1 ${i === trail.length - 1 && i > 0 ? 'hidden sm:inline-flex' : 'inline-flex'}`}><ChevronLeft className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" />
                      {i === trail.length - 1 ? <span aria-current="page" className={`font-bold text-[#03244D]`}>{deptName(c, lang)}</span> : <Link to={`/c/${c.slug}`} className="hover:underline">{deptName(c, lang)}</Link>}
                    </span>
                  ))}
                </nav>
                  <h1 className="font-display text-2xl font-black leading-tight text-[#03244D] sm:text-4xl">{kind ? kind.name : deptName(dept, lang)}</h1>
                  {total > 0 && <p className="mt-1 text-[13px] font-semibold text-muted">{lang === 'ar' ? `${new Intl.NumberFormat('ar-EG-u-nu-latn').format(total)} منتج` : `${total} items`}</p>}
                  {desc && <p className="mt-2 hidden max-w-2xl text-base leading-7 text-muted sm:block">{desc}</p>}
                </div>
                {dept.cover && <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-[#EAF0F8] ring-1 ring-black/5 sm:h-24 sm:w-24"><SmartImage media={dept.cover} sizes="96px" priority className="h-full w-full" /></div>}
              </div>
            </section>
            )}

            <div className="container py-4 sm:py-8">
              {circles.length > 0 && <section aria-label={lang === 'ar' ? 'الأقسام' : 'Sections'} className={`mb-4 sm:mb-6 ${own.length ? '' : 'hidden sm:block'}`}><CircleRail items={circles} active={selectedChild} onPick={(c) => (grouped ? document.getElementById(`shelf-${c}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) : setSelectedChild(c))} label={lang === 'ar' ? 'الأقسام' : 'Sections'} /></section>}
              {related.length > 0 && <section aria-label={lang === 'ar' ? 'قد يهمك أيضًا' : 'You may also like'} className="mb-5 hidden flex-wrap items-center gap-2 sm:flex"><span className="text-sm font-bold text-fg">{lang === 'ar' ? 'قد يهمك أيضًا:' : 'You may also like:'}</span>{related.map((d) => <Link key={d.slug} to={`/c/${d.slug}`} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-elevated px-4 py-2 text-sm font-semibold transition hover:border-brand hover:text-brand">{deptName(d, lang)}<ChevronLeft className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" /></Link>)}</section>}

              {kindFacet && <KindChips facet={kindFacet} value={selectedChild ? '' : kindV} onPick={(v) => navigate(`/c/${activeDepartment}${v ? `/${v}` : ''}`, { replace: !selectedChild, state: { keepScroll: true } })} lang={lang} className="mb-3 sm:mb-5" />}
              {(ageOptions.length > 1 || age) && (
                <section aria-label={lang === 'ar' ? 'تسوّق بالعمر' : 'Shop by age'} className="mb-5">
                  <p className="mb-2 text-sm font-bold text-fg">{lang === 'ar' ? 'تسوّق بالعمر' : 'Shop by age'}</p>
                  <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
                    {[{ size: '', n: null }, ...ageOptions].map((o) => {
                      const on = age === o.size;
                      return (
                        <button key={o.size || 'all'} type="button" aria-pressed={on} onClick={() => setAge(o.size)} className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition ${on ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-elevated hover:border-fg'}`}>
                          {o.size ? ageLabel(o.size, lang) : (lang === 'ar' ? 'كل الأعمار' : 'All ages')}{o.n != null && <span className={`ms-1.5 text-xs ${on ? 'opacity-80' : 'text-muted'}`}>{o.n}</span>}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <section aria-label={lang === 'ar' ? 'المنتجات' : 'Products'}>
                <div className="mb-4 grid grid-cols-2 gap-2.5 sm:flex sm:flex-row sm:items-center sm:gap-3">
                  <div className="relative hidden flex-1 sm:block sm:max-w-sm">
                    <Search className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
                    <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder={lang === 'ar' ? `ابحث في ${deptName(dept, lang)}` : `Search in ${deptName(dept, lang)}`} aria-label={t('search.title')} className="h-11 w-full rounded-xl border border-line-strong bg-white ps-10 pe-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10" />
                  </div>
                  <Select size="sm" value={sort} onChange={(e) => setSort(e.target.value)} className="sm:ms-auto sm:w-52 [&_select]:h-11" aria-label={t('common.sort')}>
                    {['relevance', 'best', 'price_asc', 'price_desc', 'newest'].map((s) => <option key={s} value={s}>{t(`search.sort.${s}`)}</option>)}
                  </Select>
                  <Button to={`/search?department=${encodeURIComponent(activeDepartment)}${age ? `&sizes=${encodeURIComponent(age)}` : ''}${kind && !selectedChild ? `&a_${kind.key}=${kind.v}` : ''}`} variant="secondary" icon={SlidersHorizontal}>{lang === 'ar' ? 'فلاتر القسم' : 'Section filters'}</Button>
                </div>
                {shelfDepts.length >= 2 && !selectedChild && !dq && !age && (
                  <div role="group" aria-label={lang === 'ar' ? 'طريقة العرض' : 'View'} className="mb-4 inline-flex rounded-full bg-secondary p-1 text-[13px] font-bold">
                    {[[false, lang === 'ar' ? 'مرتّب حسب النوع' : 'By type'], [true, lang === 'ar' ? 'كل المنتجات' : 'All items']].map(([v, label]) => <button key={String(v)} type="button" aria-pressed={flat === v} onClick={() => setFlat(v)} className={`rounded-full px-4 py-1.5 transition ${flat === v ? 'bg-elevated shadow-sm' : 'text-muted'}`}>{label}</button>)}
                  </div>
                )}
                {grouped ? (
                  <div className="space-y-4">
                    <Rail title={lang === 'ar' ? 'عروض وتخفيضات' : 'Deals'} url={`/search?department=${encodeURIComponent(slug)}&sale=1`} to={`/search?department=${encodeURIComponent(slug)}&sale=1`} lang={lang} ratio={ratio} onQuickAdd={setQuick} min={4} />
                    {shelfDepts.map((c) => <Rail key={c.slug} id={`shelf-${c.slug}`} title={deptName(c, lang)} url={`/search?department=${encodeURIComponent(c.slug)}&sort=relevance`} to={deptHref(c.slug)} lang={lang} ratio={ratio} onQuickAdd={setQuick} />)}
                    <div className="pt-2 text-center"><Button variant="secondary" onClick={() => setFlat(true)}>{lang === 'ar' ? 'شوف كل المنتجات' : 'Browse all items'}</Button></div>
                  </div>
                ) : prods.loading && !prods.data ? <ProductGrid>{Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
                  : items.length ? (
                    <>
                      <ProductGrid density={prof?.grid}>{items.map((p, i) => <ProductCard key={`${p.store.slug}-${p.id}`} product={p} slug={p.store.slug} index={i} showStore ratio={ratio} onQuickAdd={setQuick} />)}</ProductGrid>
                      {items.length < (prods.data?.total || 0) && <div className="mt-6 text-center"><Button variant="secondary" loading={busy} onClick={loadMore}>{t('common.loadMore')}</Button></div>}
                    </>
                  ) : (
                    <div className="py-6 sm:py-10">
                      <div className="mx-auto max-w-xl rounded-3xl border border-line bg-elevated p-6 text-center shadow-sm sm:p-8">
                        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand/10 text-brand">
                          <PackagePlus className="h-7 w-7" />
                        </div>
                        <h3 className="mt-4 font-display text-xl font-bold text-fg">
                          {lang === 'ar' ? `بضاعة قسم ${deptName(dept, lang)} بتتجدد باستمرار` : `${deptName(dept, lang)} items are being updated`}
                        </h3>
                        <p className="mt-2 text-sm leading-6 text-muted">
                          {lang === 'ar'
                            ? 'المحلات بتضيف موديلات جديدة باستمرار. لو بتدور على قطعة معينة ومش لاقيها، اطلبها وفريق تويست هيوفرهالك لحد باب بيتك!'
                            : 'Stores add new items regularly. Looking for a specific piece? Request it and the Twist team will get it for you!'}
                        </p>

                        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                          <Link
                            to={`/request?title=${encodeURIComponent(deptName(dept, lang))}&from=category-empty`}
                            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-btn px-6 text-sm font-bold text-on-btn shadow-sm transition hover:brightness-95"
                          >
                            <PackagePlus className="h-4 w-4" />
                            <span>{lang === 'ar' ? 'مش لاقيها؟ نوفرهالك 🛍️' : "Can't find it? We'll get it"}</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => window.dispatchEvent(new CustomEvent('moda:open', { detail: { ask: lang === 'ar' ? `عايز بدائل من محلات تانية لقسم ${deptName(dept, lang)}` : `Show me alternatives for ${deptName(dept, lang)}` } }))}
                            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-brand/30 bg-brand/5 px-5 text-sm font-bold text-brand transition hover:bg-brand/10"
                          >
                            <Sparkles className="h-4 w-4" />
                            <span>{lang === 'ar' ? 'اسأل تويلا عن بدائل' : 'Ask Twyla for alternatives'}</span>
                          </button>
                        </div>

                        <div className="mt-6 border-t border-line pt-4">
                          <Link to="/search" className="text-xs font-semibold text-muted transition hover:text-fg hover:underline">
                            {lang === 'ar' ? '← تصفح كل الأقسام والمنتجات المتاحة حالياً' : '← Browse all available products & sections'}
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
              </section>

              {/* phones: where else to go, after the products instead of before them */}
              <div className="space-y-4 pt-8 sm:hidden">
                {!own.length && sibs.length > 1 && (
                  <section aria-label={lang === 'ar' ? 'أقسام تانية' : 'Other sections'}>
                    <h2 className="mb-3 font-display text-lg font-bold">{lang === 'ar' ? 'أقسام تانية' : 'Other sections'}</h2>
                    <CircleRail items={circles.filter((c) => c.slug !== slug)} label={lang === 'ar' ? 'أقسام تانية' : 'Other sections'} />
                  </section>
                )}
                {related.length > 0 && <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-fg">{lang === 'ar' ? 'قد يهمك أيضًا:' : 'You may also like:'}</span>{related.map((d) => <Link key={d.slug} to={`/c/${d.slug}`} className="inline-flex min-h-10 items-center rounded-full border border-line-strong bg-elevated px-4 text-sm font-semibold">{deptName(d, lang)}</Link>)}</div>}
                {desc && !hasPic && !DEPT_BANNERS[dept.slug] && <p className="text-[13px] leading-6 text-muted">{desc}</p>}
              </div>
            </div>
          </>
        )}
      </main>
      <StylistChat />
      <QuickAddSheet slug={quick?.store?.slug} product={quick} marketplace onClose={() => setQuick(null)} />
    </div>
  );
}
