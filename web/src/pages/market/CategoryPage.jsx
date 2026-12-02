import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, Search, SlidersHorizontal, PackagePlus, Sparkles } from 'lucide-react';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import { CategoryImage, CircleRail, deptName } from '../../components/market/CategoryCards.jsx';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../../components/store/ProductCard.jsx';
import QuickAddSheet from '../../components/store/QuickAddSheet.jsx';
import Button from '../../components/ui/Button.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { Select } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useApi, useDebounced } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useDepartments } from '../../lib/departments.js';
import { ageLabel } from '../../lib/childSize.js';
import { PROFILES } from '@souqna/shared/catalog';
import NotFound from '../NotFound.jsx';
import StylistChat from '../../components/market/StylistChat.jsx';

const SITE = typeof window !== 'undefined' ? window.location.origin : '';

/** Title / description / canonical / BreadcrumbList for the current section. Server-rendered too (for crawlers); this keeps client navigation in sync. */
function useSeo({ dept, trail, lang, canonical }) {
  useEffect(() => {
    if (!dept) return undefined;
    const own = deptName(dept, lang);
    const par = trail.length >= 2 ? deptName(trail[trail.length - 2], lang) : '';
    const name = par && !own.includes(par) ? `${own} ${par}` : own; // keeps same-named sections under different parents apart
    const title = dept.seo?.title?.[lang] || dept.seo?.title?.ar || (lang === 'ar' ? `${name} في بنها | أسعار وموديلات | Twist` : `${name} in Banha | Prices & Styles | Twist`);
    const desc = dept.seo?.description?.[lang] || dept.seo?.description?.ar || dept.description?.[lang] || dept.description?.ar || (lang === 'ar' ? `تسوق ${name} من محلات بنها على Twist: قارن الأسعار والموديلات من محلات كتير في مكان واحد واطلب أونلاين بسهولة.` : `Shop ${name} from many Banha stores on Twist: compare prices and styles in one place and order online.`);
    const url = `${SITE}/c/${canonical || dept.slug}`;
    document.title = title;
    const meta = (sel, make) => { let el = document.head.querySelector(sel); if (!el) { el = make(); document.head.appendChild(el); } return el; };
    meta('meta[name="description"]', () => Object.assign(document.createElement('meta'), { name: 'description' })).setAttribute('content', desc);
    meta('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' })).setAttribute('href', url);
    const ld = meta('script[data-twist-breadcrumb]', () => { const s = document.createElement('script'); s.type = 'application/ld+json'; s.dataset.twistBreadcrumb = '1'; return s; });
    ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: lang === 'ar' ? 'الرئيسية' : 'Home', item: `${SITE}/` }, ...trail.map((c) => ({ name: deptName(c, lang), item: `${SITE}/c/${c.slug}` }))].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.item })) });
    return () => { document.head.querySelector('script[data-twist-breadcrumb]')?.remove(); };
  }, [dept, trail, lang, canonical]);
}

export default function CategoryPage() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const { data, error, loading, reload } = useApi(`/departments/${encodeURIComponent(slug)}`);
  const navigate = useNavigate();
  useEffect(() => { if (data?.canonical && data.redirected_from === slug && data.canonical !== slug) navigate(`/c/${data.canonical}`, { replace: true }); }, [data?.canonical, data?.redirected_from, slug, navigate]); // an old link lands on the canonical section — only for the answer to THIS url (while the next section loads, the previous answer is still on screen and must not bounce the click back)
  const dept = data?.department;
  const { tops, list } = useDepartments();
  const trail = useMemo(() => data?.breadcrumb || [], [data]);
  const children = data?.children || [];
  const [term, setTerm] = useState('');
  const [sort, setSort] = useState('relevance');
  const [selectedChild, setSelectedChild] = useState('');
  const [age, setAge] = useState(''); // «تسوّق بالعمر» (kids): an age bucket from the size facet
  const dq = useDebounced(term.trim(), 250);
  const activeDepartment = selectedChild || slug; // the search endpoint understands the readable slug too
  const key = new URLSearchParams({ q: dq, department: activeDepartment, sort, ...(age ? { sizes: age } : {}) }).toString();
  const prods = useApi(`/search?${key}`);
  const [more, setMore] = useState({ key: '', items: [], page: 1 });
  const [busy, setBusy] = useState(false);
  const [quick, setQuick] = useState(null);
  useSeo({ dept, trail, lang, canonical: data?.canonical });
  useEffect(() => { window.scrollTo(0, 0); setTerm(''); setSort('relevance'); setSelectedChild(''); setAge(''); }, [slug]);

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
  const circles = [...(own.length ? own : sibs)].sort((x, y) => x.level - y.level);
  const desc = dept?.description?.[lang] || dept?.description?.ar || '';
  const hasPic = !!(dept?.images?.hero || dept?.images?.card || dept?.image);
  const total = prods.data?.total || 0;

  return (
    <div className="min-h-dvh bg-[#F6F8FB] text-[#03244D]">
      <MarketHeader />
      <main>
        {error && error.status !== 404 ? <div className="container py-10"><ErrorState error={error} onRetry={reload} /></div> : !dept && loading ? (
          <div className="container py-10"><div className="h-56 animate-pulse rounded-3xl bg-fg/5" /></div>
        ) : dept && (
          <>
            {hasPic ? (
            <section className="relative isolate overflow-hidden bg-[#EAF0F8]">
              <div className="absolute inset-0 -z-10"><CategoryImage dept={dept} priority sizes="100vw" className="opacity-90" /></div>
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/70 via-black/25 to-black/10" />
              <div className="container flex min-h-[150px] flex-col justify-end py-4 sm:min-h-[300px] sm:py-10">
                <nav aria-label="breadcrumb" className={`mb-3 flex flex-wrap items-center gap-1 text-[13px] text-white/85`}>
                  <Link to="/" className="hover:underline">{lang === 'ar' ? 'الرئيسية' : 'Home'}</Link>
                  {trail.map((c, i) => (
                    <span key={c.slug} className="inline-flex items-center gap-1"><ChevronLeft className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" />
                      {i === trail.length - 1 ? <span aria-current="page" className={`font-bold text-white`}>{deptName(c, lang)}</span> : <Link to={`/c/${c.slug}`} className="hover:underline">{deptName(c, lang)}</Link>}
                    </span>
                  ))}
                </nav>
                <h1 className="font-display text-2xl font-black text-white drop-shadow sm:text-5xl">{deptName(dept, lang)}</h1>
                {desc && <p className="mt-2 max-w-2xl text-sm leading-7 text-white/90 sm:text-base">{desc}</p>}
              </div>
            </section>
            ) : (
            <section className="border-b border-line bg-white">
              <div className="container flex items-center gap-4 py-4 sm:py-8">
                <div className="min-w-0 flex-1">
                <nav aria-label="breadcrumb" className={`mb-1.5 flex flex-wrap items-center gap-1 text-[13px] text-muted`}>
                  <Link to="/" className="hover:underline">{lang === 'ar' ? 'الرئيسية' : 'Home'}</Link>
                  {trail.map((c, i) => (
                    <span key={c.slug} className="inline-flex items-center gap-1"><ChevronLeft className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" />
                      {i === trail.length - 1 ? <span aria-current="page" className={`font-bold text-[#03244D]`}>{deptName(c, lang)}</span> : <Link to={`/c/${c.slug}`} className="hover:underline">{deptName(c, lang)}</Link>}
                    </span>
                  ))}
                </nav>
                  <h1 className="font-display text-2xl font-black leading-tight text-[#03244D] sm:text-4xl">{deptName(dept, lang)}</h1>
                  {total > 0 && <p className="mt-1 text-[13px] font-semibold text-muted">{lang === 'ar' ? `${new Intl.NumberFormat('ar-EG').format(total)} منتج` : `${total} items`}</p>}
                  {desc && <p className="mt-2 line-clamp-2 max-w-2xl text-[13px] leading-6 text-muted sm:line-clamp-none sm:text-base sm:leading-7">{desc}</p>}
                </div>
                {dept.cover && <div className="h-[76px] w-[76px] shrink-0 overflow-hidden rounded-2xl bg-[#EAF0F8] ring-1 ring-black/5 sm:h-32 sm:w-32"><SmartImage media={dept.cover} sizes="128px" priority className="h-full w-full" /></div>}
              </div>
            </section>
            )}

            <div className="container py-6 sm:py-8">
              {circles.length > 0 && <section aria-label={lang === 'ar' ? 'الأقسام' : 'Sections'} className="mb-6"><CircleRail items={circles} active={selectedChild} onPick={setSelectedChild} label={lang === 'ar' ? 'الأقسام' : 'Sections'} /></section>}
              {related.length > 0 && <section aria-label={lang === 'ar' ? 'قد يهمك أيضًا' : 'You may also like'} className="mb-5 flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-fg">{lang === 'ar' ? 'قد يهمك أيضًا:' : 'You may also like:'}</span>{related.map((d) => <Link key={d.slug} to={`/c/${d.slug}`} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-elevated px-4 py-2 text-sm font-semibold transition hover:border-brand hover:text-brand">{deptName(d, lang)}<ChevronLeft className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" /></Link>)}</section>}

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
                  <div className="relative col-span-2 flex-1 sm:max-w-sm">
                    <Search className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
                    <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder={lang === 'ar' ? `ابحث في ${deptName(dept, lang)}` : `Search in ${deptName(dept, lang)}`} aria-label={t('search.title')} className="h-11 w-full rounded-xl border border-line-strong bg-white ps-10 pe-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10" />
                  </div>
                  <Select size="sm" value={sort} onChange={(e) => setSort(e.target.value)} className="sm:ms-auto sm:w-52 [&_select]:h-11" aria-label={t('common.sort')}>
                    {['relevance', 'best', 'price_asc', 'price_desc', 'newest'].map((s) => <option key={s} value={s}>{t(`search.sort.${s}`)}</option>)}
                  </Select>
                  <Button to={`/search?department=${encodeURIComponent(activeDepartment)}${age ? `&sizes=${encodeURIComponent(age)}` : ''}`} variant="secondary" icon={SlidersHorizontal}>{lang === 'ar' ? 'فلاتر القسم' : 'Section filters'}</Button>
                </div>
                {prods.loading && !prods.data ? <ProductGrid>{Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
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
                            ? 'محلات بنها بتضيف موديلات جديدة باستمرار. لو بتدور على قطعة معينة ومش لاقيها، اطلبها وفريق تويست هيوفرهالك لحد باب بيتك!'
                            : 'Banha stores add new items regularly. Looking for a specific piece? Request it and the Twist team will get it for you!'}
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
            </div>
          </>
        )}
      </main>
      <StylistChat />
      <QuickAddSheet slug={quick?.store?.slug} product={quick} marketplace onClose={() => setQuick(null)} />
    </div>
  );
}
