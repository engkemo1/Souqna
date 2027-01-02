import { ageLabel } from '../../lib/childSize.js';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, Store, MapPin, MessageCircle, Sparkles } from 'lucide-react';
import { useApi, useDebounced } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import KindChips, { sectionKinds } from '../../components/market/KindChips.jsx';
import { useDepartments } from '../../lib/departments.js';
import { formatNumber, formatMoney } from '../../lib/format.js';
import { px } from '../../lib/pixel.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import MarketSearchBar from '../../components/market/MarketSearchBar.jsx';
import StylistChat from '../../components/market/StylistChat.jsx';
import Brand from '../../components/market/Brand.jsx';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../../components/store/ProductCard.jsx';
import Button from '../../components/ui/Button.jsx';
import { Select } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import SearchFilters from '../../components/market/SearchFilters.jsx';
import FeaturedSlot from '../../components/featured/FeaturedSlot.jsx';
import CategoryHeader from '../../components/market/CategoryHeader.jsx';
import { PROFILES } from '@souqna/shared/catalog';
import { api } from '../../lib/api.js';
import RequestBanner from '../../components/market/RequestBanner.jsx';
import { ServiceHint } from '../../components/market/ServiceGuide.jsx';
import { serviceForSearch } from '@souqna/shared/services';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { CategoryImage, deptName } from '../../components/market/CategoryCards.jsx';
import { emojiFor } from '../../lib/deptIcons.js';
import QuickAddSheet from '../../components/store/QuickAddSheet.jsx';

import { journeySearch } from '../../lib/journey.js';
import { searchBanner } from '../../lib/deptBanners.js';

/** Zero results is never a dead end: offer the real products that START with what was typed («ترن» → ترنج…), matching sections, and what others search for. */
function EmptySearchHelp({ q, set, ar }) {
  const term = String(q || '').trim();
  const { data: sug } = useApi(term.length >= 2 ? `/search/suggest?q=${encodeURIComponent(term)}` : null);
  const { data: pop } = useApi('/search/popular');
  const nm = (n) => n?.ar || '';
  const names = (sug?.products || []).map((p) => nm(p.name)).filter(Boolean);
  const depts = (sug?.departments || []).map((d) => ({ slug: d.slug, label: nm(d.name) })).filter((d) => d.label);
  const popular = (pop?.items || []).filter((x) => x && x !== term);
  const chip = 'inline-flex min-h-10 items-center rounded-full border border-line-strong bg-elevated px-4 text-sm font-semibold transition hover:border-fg active:scale-95';
  if (!names.length && !depts.length && !popular.length) return null;
  return (
    <div className="mt-6 space-y-5 rounded-2xl border border-line bg-elevated p-5">
      {(names.length > 0 || depts.length > 0) && (
        <div>
          <p className="mb-3 text-sm font-bold">{ar ? 'جرّب واحد من دول:' : 'Try one of these:'}</p>
          <div className="flex flex-wrap gap-2">
            {names.slice(0, 6).map((n) => <button key={`n-${n}`} type="button" className={chip} onClick={() => set({ q: n, page: '' })}>{n}</button>)}
            {depts.map((d) => <Link key={`d-${d.slug}`} to={`/search?department=${d.slug}`} className={`${chip} bg-secondary`}>{ar ? 'قسم: ' : 'Section: '}{d.label}</Link>)}
          </div>
        </div>
      )}
      {popular.length > 0 && (
        <div>
          <p className="mb-3 text-sm font-bold">{ar ? 'الأكتر بحثًا دلوقتي:' : 'Trending searches:'}</p>
          <div className="flex flex-wrap gap-2">
            {popular.slice(0, 6).map((n) => <button key={`p-${n}`} type="button" className={chip} onClick={() => set({ q: n, page: '' })}>{n}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}

export default function MarketSearch() {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  useEffect(() => { const v = q.trim(); if (!v) return undefined; const id = setTimeout(() => px('Search', { search_string: v.slice(0, 100), content_type: 'product' }), 1500); return () => clearTimeout(id); }, [q]); // waits until the shopper stops typing so one search is one event
  const department = params.get('department') || '';
  const sort = params.get('sort') || 'relevance';
  const { list, label, pathLabel, bySlug, childrenOf } = useDepartments({ all: true });
  const prof = PROFILES[bySlug.get(department)?.profile];
  const density = prof?.grid;
  const cardRatio = (prof?.ratio || '4/5').replace('/', ' / '); // each kind of department gets its own grid rhythm (hijabs dense, fashion airy)
  const dq = useDebounced(q, 150);
  const attrKeys = [...params.keys()].filter((k) => /^a_[a-z0-9_]+$/.test(k)); // department-specific filters (fabric, fit, finish...)
  const FILTER_KEYS = ['min', 'max', 'sale', 'new', 'in_stock', 'rating', 'store', 'sizes', 'colors', 'category', 'audience', 'material', 'discount', ...attrKeys];
  const [open, setOpen] = useState(false);
  const [prefixQ, setPrefixQ] = useState(''); // the word for which the strict search found nothing: it is then searched again as the START of a word
  const key = new URLSearchParams({ q: dq, department, sort, ...(prefixQ && prefixQ === dq ? { prefix: '1' } : {}), ...Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']).filter(([, v]) => v)) }).toString();
  const activeCount = FILTER_KEYS.filter((k) => params.get(k)).length + (department ? 1 : 0);
  // while the shopper is typing, results update live (live=1 keeps half-typed words out of the search statistics); pressing Search sends the real, counted query
  const [isLive, setIsLive] = useState(false);
  const { data, error, loading, reload } = useApi(`/search?${key}${isLive ? '&live=1' : ''}`);
  const [more, setMore] = useState({ key: '', items: [], page: 1 });
  const [busy, setBusy] = useState(false);
  const [quick, setQuick] = useState(null);
  const items = [...(data?.items || []), ...(more.key === key ? more.items : [])];
  const page = more.key === key ? more.page : 1;

  useEffect(() => { document.title = `${q ? `${q} · ` : ''}${t('search.title')} · ${t('app.name')}`; }, [q, t]);
  const liveQ = useRef(q);
  const [barKey, setBarKey] = useState(0);
  useEffect(() => { if (q !== liveQ.current) { liveQ.current = q; setBarKey((k) => k + 1); setIsLive(false); } }, [q]); // q changed from outside the box (did-you-mean, back button): rebuild the box
  const set = (patch) => { const n = new URLSearchParams(params); for (const [k, v] of Object.entries(patch)) (v ? n.set(k, v) : n.delete(k)); setParams(n, { replace: true }); };
  // an old link to a section that is now a filter («قمصان»): write the new address, so the chosen section and its filter show and can be removed
  const moved = data?.moved;
  useEffect(() => {
    if (!moved || loading || !department || moved.department === department) return;
    set({ department: moved.department, ...(moved.audience ? { audience: moved.audience } : {}), ...Object.fromEntries(Object.entries(moved.attrs).map(([k, v]) => [`a_${k}`, v])) });
  }, [moved, loading, department]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadMore = async () => {
    setBusy(true);
    try { const r = await api(`/search?${key}&page=${page + 1}`); setMore({ key, items: [...(more.key === key ? more.items : []), ...r.items], page: page + 1 }); } catch { /* ignore */ }
    setBusy(false);
  };
  const total = data?.total ?? 0;
  useEffect(() => { if (data && !loading && (data.total ?? 0) === 0 && dq.trim().length >= 2 && prefixQ !== dq && !department) setPrefixQ(dq); }, [data, loading, dq, prefixQ, department]);
  const service = lang === 'ar' && !department && !params.get('store') ? serviceForSearch(dq) : null; // «تصميم تيشيرت باسمي» / «جهاز العروسة»: one of our own services is the answer
  const prefixed = !!prefixQ && prefixQ === dq && total > 0;
  useEffect(() => {
    if (!q.trim() || !data || loading || q !== dq) return; // still typing: the results on screen belong to the previous word
    if ((data.total ?? 0) === 0 && dq.trim().length >= 2 && prefixQ !== dq && !department) return; // the half-word search is about to run: not a «مفيش نتايج» yet
    journeySearch(q.trim(), data.total ?? 0);
  }, [q, dq, data, loading, prefixQ, department]); // admin «رحلة الزوار»: what was searched and how many results it got
  const csv = (k) => (params.get(k) || '').split(',').filter(Boolean);
  const without = (k, v) => set({ [k]: csv(k).filter((x) => x !== v).join(',') });
  const rootOf = (slug) => { let c = bySlug.get(slug); for (let i = 0; c && c.parent && i < 8; i++) c = bySlug.get(c.parent); return c?.slug; };
  const activeChips = [
    params.get('discount') && { id: 'discount', label: lang === 'ar' ? `خصم ${params.get('discount')}٪+` : `${params.get('discount')}%+ off`, remove: () => set({ discount: '' }) },
    params.get('rating') && { id: 'rating', label: lang === 'ar' ? `${params.get('rating') === '3' ? 3 : 4} نجوم فأكثر` : `${params.get('rating') === '3' ? 3 : 4}★ & up`, remove: () => set({ rating: '' }) },
    ...(data?.facets?.attrs || []).flatMap((f) => csv(`a_${f.key}`).map((v) => ({ id: `a-${f.key}-${v}`, label: `${f.name[lang] || f.name.ar}: ${(f.options.find((o) => o.v === v) || {})[lang] || v}`, remove: () => without(`a_${f.key}`, v) }))),
    ...csv('material').map((k) => ({ id: `mat-${k}`, label: (data?.facets?.materials || []).find((x) => x.key === k)?.name?.[lang] || k, remove: () => without('material', k) })),
    params.get('category') && { id: 'category', label: (data?.facets?.categories || []).find((c) => c.key === params.get('category'))?.name?.[lang] || params.get('category'), remove: () => set({ category: '' }) },
    params.get('audience') && !(department && rootOf(department) === params.get('audience')) && { id: 'audience', label: ({ men: 'رجالي', women: 'حريمي', boys: 'ولادي', girls: 'بناتي', kids: 'أطفال', unisex: 'للجنسين' })[params.get('audience')] || params.get('audience'), remove: () => set({ audience: '' }) },
    department && { id: 'department', label: label(department), title: pathLabel(department), remove: () => set({ department: '' }) },
    (params.get('min') || params.get('max')) && { id: 'price', label: lang === 'ar' ? (params.get('max') ? `من ${params.get('min') || 0} إلى ${params.get('max')} ج.م` : `من ${params.get('min') || 0} ج.م فأكثر`) : `${params.get('min') || 0} – ${params.get('max') || '∞'} EGP`, remove: () => set({ min: '', max: '' }) },
    ...[['sale', 'search.onSale'], ['in_stock', 'search.inStock']].filter(([k]) => params.get(k) === '1').map(([k, m]) => ({ id: k, label: t(m), remove: () => set({ [k]: '' }) })),
    params.get('new') && { id: 'new', label: t('search.lastDays', { n: formatNumber(Number(params.get('new')) > 1 ? Number(params.get('new')) : 30, lang) }), remove: () => set({ new: '' }) },
    params.get('store') && { id: 'store', label: (data?.facets?.stores || []).find((x) => x.slug === params.get('store'))?.name?.[lang] || params.get('store'), remove: () => set({ store: '' }) },
    ...csv('sizes').map((z) => ({ id: `size-${z}`, label: `${t('search.size')}: ${ageLabel(z, lang)}`, remove: () => without('sizes', z) })),
    ...csv('colors').map((h) => ({ id: `color-${h}`, label: t('search.color'), swatch: h, remove: () => without('colors', h) })),
  ].filter(Boolean);
  const clearFilters = () => { const n = new URLSearchParams(); if (q) n.set('q', q); if (sort !== 'relevance') n.set('sort', sort); setParams(n, { replace: true }); };
  // «تسوّق حسب النوع»: the real sections (leaf level) with their real product counts — not the AI-typed subset, which only covers a fraction of the catalogue
  const covers = useApi('/departments/covers').data?.covers || {};
  const deptN = new Map((data?.facets?.departments || []).map((d) => [d.slug, d.n]));
  const underSelected = (d) => { if (!department) return true; for (let sl = d.slug, i = 0; sl && i < 8; sl = bySlug.get(sl)?.parent, i++) if (sl === department && d.slug !== department) return true; return false; };
  const softLast = (d) => (/lingerie/.test(d.slug) || /لانج|رقص/.test(d.name?.ar || '') ? 1 : 0); // lingerie / dance wear stay in the row, but at the end
  const withN = list.filter((d) => (deptN.get(d.slug) || 0) > 0);
  // lingerie / dance wear only when the shopper is looking for them (a «فستان» search must not offer «لانجيري» tiles), and with plenty of results a section holding one stray match is noise, not a choice
  const wantsSoft = /لانج|لنج|رقص|lingerie|dance/i.test(q || '') || /lingerie|dance/.test(department || '');
  const minN = (data?.total || 0) >= 12 ? 2 : 1;
  const typeTiles = withN.filter((d) => underSelected(d) && !withN.some((c) => c.parent === d.slug) && (wantsSoft || !softLast(d)) && !(wantsSoft && d.slug === 'games_gifts') && deptN.get(d.slug) >= minN).sort((x, y) => (softLast(x) - softLast(y)) || (deptN.get(y.slug) - deptN.get(x.slug))).slice(0, 8);
  const sameName = (d) => !department && rootOf(d.slug) && rootOf(d.slug) !== d.slug; // with no section chosen every tile says whose it is («هودي · رجالي», «جاكيت · أطفال»): the name alone is ambiguous, like «تيشيرتات» under both رجالي and حريمي. Inside a section the context is already clear. // «تيشيرتات» exists under رجالي and حريمي: say which one
  const resetAttrs = Object.fromEntries(attrKeys.map((k) => [k, '']));
  const oldCats = data?.facets?.categories || [];
  // phones: one swipeable row of small chips (like Jumia / Amazon) so products start right under the search box; picture tiles are for bigger screens
  const typeChips = typeTiles.length > 1
    ? typeTiles.map((d) => ({ k: d.slug, name: `${deptName(d, lang)}${sameName(d) && rootOf(d.slug) ? ` · ${label(rootOf(d.slug))}` : ''}`, n: deptN.get(d.slug), go: () => set({ department: d.slug, category: '', ...resetAttrs }) }))
    : oldCats.slice(0, 12).map((c) => ({ k: c.key, name: c.name[lang] || c.name.ar, n: c.n, go: () => set({ category: c.key }) }));
  // a section with no sections under it: its own kinds (قميص، تيشيرت، بلوزة…) one tap away, the same filter as «النوع» in the side column
  const kindFacet = department && typeTiles.length < 2 ? sectionKinds(data?.facets?.attrs) : null;
  const kindRow = kindFacet ? <KindChips facet={kindFacet} value={params.get(`a_${kindFacet.key}`) || ''} onPick={(v) => set({ [`a_${kindFacet.key}`]: v })} lang={lang} className="mb-5" /> : null;
  const typeRow = kindRow || (!params.get('category') && (typeTiles.length > 1 || oldCats.length > 1) ? (
    <>
    <section className="mb-4 sm:hidden" aria-label={t('search.shopByCategory')}>
      <div className="scroll-x -mx-4 gap-2 px-4">
        {typeChips.map((c) => (<button key={c.k} type="button" onClick={c.go} className="shrink-0 whitespace-nowrap rounded-full border border-line-strong bg-elevated px-3.5 py-1.5 text-[13px] font-semibold transition active:scale-95">{c.name} <span className="text-muted">{formatNumber(c.n, lang)}</span></button>))}
      </div>
    </section>
    <section className="mb-7 hidden sm:block" aria-label={t('search.shopByCategory')}>
      <h2 className="mb-3 font-display text-lg font-bold">{t('search.shopByCategory')}</h2>
      <div className="scroll-x -mx-4 gap-3 px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-0 lg:grid-cols-4 xl:grid-cols-6">
        {typeTiles.length > 1 ? typeTiles.map((d) => (
          <button key={d.slug} type="button" onClick={() => set({ department: d.slug, category: '', ...resetAttrs })} className="group w-32 shrink-0 text-start sm:w-auto">
            <span className="relative block aspect-square overflow-hidden rounded-2xl bg-gradient-to-br from-[#EAF0F8] to-[#FFF3EB] ring-1 ring-line transition group-hover:ring-fg/40">
              {d.image || d.images?.card ? <CategoryImage dept={d} sizes="(min-width:1024px) 14vw, 40vw" className="transition duration-500 group-hover:scale-105" />
                : covers[d.slug] ? <SmartImage media={covers[d.slug]} ratio="1 / 1" sizes="(min-width:1024px) 14vw, 40vw" className="w-full transition duration-500 group-hover:scale-105" />
                  : <span className="grid h-full w-full place-items-center text-4xl" aria-hidden="true">{emojiFor(d)}</span>}
            </span>
            <span className="mt-2 block truncate text-sm font-semibold">{deptName(d, lang)}</span>
            <span className="block truncate text-xs text-muted">{formatNumber(deptN.get(d.slug), lang)} {lang === 'ar' ? 'منتج' : 'items'}{sameName(d) && rootOf(d.slug) ? ` · ${label(rootOf(d.slug))}` : ''}</span>
          </button>
        )) : oldCats.slice(0, 12).map((c) => (
          <button key={c.key} type="button" onClick={() => set({ category: c.key })} className="group w-32 shrink-0 text-start sm:w-auto">
            <span className="block overflow-hidden rounded-2xl bg-secondary ring-1 ring-line transition group-hover:ring-fg/40">
              {c.image ? <SmartImage media={c.image} ratio="1 / 1" sizes="(min-width:1024px) 14vw, 40vw" className="w-full transition duration-500 group-hover:scale-105" /> : <span className="block aspect-square" />}
            </span>
            <span className="mt-2 block truncate text-sm font-semibold">{c.name[lang] || c.name.ar}</span>
            <span className="block text-xs text-muted">{formatNumber(c.n, lang)}</span>
          </button>
        ))}
      </div>
    </section>
    </>
  ) : null);
  // the filters of one section («النوع»: قميص) mean nothing in another
  const setFilter = (patch) => set('department' in patch ? { ...resetAttrs, ...patch } : patch);
  const panel = <SearchFilters params={params} set={setFilter} facets={data?.facets} departments={list} label={label} activeCount={activeCount} onClear={clearFilters} />;

  return (
    <div className="min-h-dvh">
      <MarketHeader />
      <main className="container pb-20 pt-4 sm:pt-8">
        <div className="max-w-2xl" key={barKey}><MarketSearchBar initial={q} autoFocus={!q && !department} chips={false} onLive={(v, final) => { liveQ.current = v; setIsLive(!final); set({ q: v, page: '' }); }} /></div>

        {(() => { const b = searchBanner({ department, q, sale: params.get('sale') }); return b ? (
          <div className="mx-auto mt-5 max-w-4xl overflow-hidden rounded-2xl shadow-[0_14px_30px_-18px_rgba(11,31,66,.75)] ring-1 ring-black/5 sm:rounded-3xl">
            <img src={b.src} alt="" width="1584" height="672" decoding="async" fetchpriority="high" className="block h-auto w-full" />
          </div>) : null; })()}

        {params.get('sale') === '1' && !department && !q && (
          <div className="mx-auto mt-5 max-w-4xl overflow-hidden rounded-2xl shadow-[0_14px_30px_-18px_rgba(11,31,66,.75)] ring-1 ring-black/5 sm:rounded-3xl">
            <img src="/brand/banner-offers.webp" alt={lang === 'ar' ? 'عروض تويست: خصومات لحد 50%' : 'Twist deals'} width="1584" height="672" decoding="async" fetchpriority="high" className="block h-auto w-full" />
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button type="button" onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong bg-elevated px-4 text-sm font-semibold lg:hidden">
            <SlidersHorizontal className="h-4 w-4" />{t('search.filters')}{activeCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-fg px-1 text-xs text-canvas">{activeCount}</span>}
          </button>
          <Select size="sm" value={sort} onChange={(e) => set({ sort: e.target.value === 'relevance' ? '' : e.target.value })} className="ms-auto w-48 sm:w-52 [&_select]:h-11" aria-label={t('common.sort')}>
            {['relevance', 'best', 'price_asc', 'price_desc', 'discount', 'rating', 'newest'].map((s) => <option key={s} value={s}>{t(`search.sort.${s}`)}</option>)}
          </Select>
        </div>

        {department && <div className="mt-5"><CategoryHeader department={department} bySlug={bySlug} childrenOf={childrenOf} onPick={(slug) => set({ department: slug, ...Object.fromEntries(attrKeys.map((k) => [k, ''])) })} /></div>}
        <div className="mt-5 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
          <aside className="hidden lg:block"><div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pe-1">{panel}</div></aside>
          <div className="min-w-0">
        {typeRow}
        {activeCount > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2" aria-label={t('search.activeFilters')}>
            {activeChips.map((c) => (
              <button key={c.id} type="button" onClick={c.remove} title={c.title} className="inline-flex h-9 items-center gap-2 rounded-full border border-line-strong bg-elevated ps-3.5 pe-2.5 text-sm font-medium transition hover:border-fg">
                {c.swatch && <span className="h-4 w-4 rounded-full border border-black/10" style={{ background: c.swatch }} />}
                {c.label}<X className="h-3.5 w-3.5 text-muted" aria-label="remove" />
              </button>
            ))}
            <button type="button" onClick={clearFilters} className="text-sm font-semibold text-brand hover:underline">{t('search.clearFilters')}</button>
          </div>
        )}
        {data?.matchedStore && (
          <div className="mb-6 overflow-hidden rounded-2xl border border-brand/20 bg-gradient-to-r from-brand/5 via-brand/10 to-transparent p-4 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-canvas shadow-sm">
                  {data.matchedStore.logo ? (
                    <img src={data.matchedStore.logo} alt={data.matchedStore.name[lang] || data.matchedStore.name.ar} className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center bg-secondary text-brand">
                      <Store className="h-7 w-7" />
                    </div>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">
                      {lang === 'ar' ? 'محل على تويست' : 'Store on Twist'}
                    </span>
                  </div>
                  <h3 className="mt-0.5 font-display text-lg font-bold text-fg">
                    {data.matchedStore.name[lang] || data.matchedStore.name.ar}
                  </h3>
                  {data.matchedStore.address && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" />
                      <span>{data.matchedStore.address}</span>
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/s/${data.matchedStore.slug}`}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-bold text-white shadow-sm transition hover:bg-brand/90"
                >
                  <span>{lang === 'ar' ? 'تصفح منتجات المحل' : 'Browse Store'}</span>
                </Link>
                {data.matchedStore.map_url && (
                  <a
                    href={data.matchedStore.map_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-canvas px-3 text-xs font-semibold text-fg transition hover:bg-secondary"
                  >
                    <MapPin className="h-3.5 w-3.5 text-brand" />
                    <span>{lang === 'ar' ? 'اللوكيشن' : 'Map'}</span>
                  </a>
                )}
                {data.matchedStore.whatsapp && (
                  <a
                    href={`https://wa.me/${data.matchedStore.whatsapp.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-canvas px-3 text-xs font-semibold text-fg transition hover:bg-secondary"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{lang === 'ar' ? 'واتساب' : 'WhatsApp'}</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
        <FeaturedSlot placement="search_slot" store={params.get('store') || undefined} category={params.get('store') ? params.get('category') || undefined : undefined} />
        <p className="mb-5 text-sm text-muted" aria-live="polite">
          {loading && !data ? t('common.loading') : q || department
            ? t('search.results', { n: formatNumber(total, lang), range: data?.price?.max ? (lang === 'ar' ? `(الأسعار من ${formatMoney(data.price.min, lang)} إلى ${formatMoney(data.price.max, lang)})` : `${formatMoney(data.price.min, lang)} – ${formatMoney(data.price.max, lang)}`) : '' })
            : t('search.allProducts', { n: formatNumber(total, lang) })}
        </p>
        {service && <ServiceHint path={service} />}
        {q && data && items.length > 0 && (data.match === 'partial' || data.match === 'wide') && (
          <p className="-mt-3 mb-5 text-sm text-muted">{lang === 'ar' ? `مفيش حاجة فيها كل كلمات "${q}" بالظبط، دي أقرب النتايج اللي لقيناها.` : `Nothing matches every word of "${q}" exactly - these are the closest results.`}</p>
        )}

        {q && data?.searchNote && items.length > 0 && (
          <p className="-mt-3 mb-5 text-sm font-medium text-fg">{data.searchNote[lang] || data.searchNote.ar}</p>
        )}

        {q && prefixed && (
          <p className="-mt-3 mb-5 text-sm text-muted">{lang === 'ar' ? `مفيش منتج اسمه "${q}" بالظبط، دي المنتجات اللي بتبدأ بـ "${q}".` : `Nothing is named exactly "${q}", these are the products that start with it.`}</p>
        )}

        {q && data?.didYouMean && (
          <p className="mb-5 text-sm">
            <span className="text-muted">{lang === 'ar' ? 'تقصد: ' : 'Did you mean: '}</span>
            <button type="button" className="font-semibold text-brand underline underline-offset-2" onClick={() => set({ q: data.didYouMean, page: '' })}>{data.didYouMean}</button>
            <span className="text-muted">{lang === 'ar' ? ' ؟' : ' ?'}</span>
          </p>
        )}

        {error && !data ? <ErrorState error={error} onRetry={reload} /> : !data ? (
          <ProductGrid>{Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
        ) : items.length ? (
          <>
            <ProductGrid density={density}>{items.map((p, i) => <ProductCard key={`${p.store.slug}-${p.id}`} product={p} slug={p.store.slug} index={i} showStore ratio={cardRatio} onQuickAdd={setQuick} />)}</ProductGrid>
            {page < (data.pages || 1) && <div className="mt-10 text-center"><Button variant="outline" size="lg" loading={busy} onClick={loadMore}>{t('common.loadMore')}</Button></div>}
            {/* results that are only close, or very few of them: the exact thing can still be asked for */}
            {q && !service && page >= (data.pages || 1) && (data.match === 'partial' || data.match === 'wide' || total <= 6) && <RequestBanner className="!px-0 mt-8" title={lang === 'ar' ? 'مش دي اللي بتدوّر عليها؟ نوفرهالك' : 'Not what you were looking for? We can get it'} query={q} />}
          </>
        ) : (
          <>
          <EmptyState art="search" title={q ? t('search.noResultsFor', { q }) : t('search.noResults')} body={q ? t('search.noResultsForBody') : t('search.noResultsBody')} action={<Button variant="outline" onClick={() => setParams({}, { replace: true })}>{t('common.clearAll')}</Button>} />
          {q && <EmptySearchHelp q={q} set={set} ar={lang === 'ar'} />}
          {q && (
            <div className="mt-6 rounded-2xl border border-brand/20 bg-gradient-to-r from-brand/5 via-brand/10 to-transparent p-5 text-center sm:text-start">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand text-white">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <div>
                    <h4 className="font-display text-base font-bold text-fg">
                      {lang === 'ar' ? `مش لاقي "${q}" في النتايج السريعة؟` : `Can't find "${q}" in results?`}
                    </h4>
                    <p className="text-xs text-muted">
                      {lang === 'ar' ? 'تويلا الفاشونيستا تقدر تدورلك في كل المحلات اللي حواليك وتنسقلك اللوك المناسب' : 'Twyla can search all the stores near you and find the right outfit for you'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('moda:open', { detail: { ask: q } }))}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-xs font-bold text-white shadow-sm transition hover:bg-brand/90"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{lang === 'ar' ? 'اسأل تويلا تدورلك' : 'Ask Twyla to find it'}</span>
                </button>
              </div>
            </div>
          )}
          {q && <RequestBanner className="!px-0 mt-6" title={t('req.empty')} query={q} />}
          </>
        )}
          </div>
        </div>

        {open && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t('search.filters')}>
            <button type="button" className="absolute inset-0 bg-black/50" aria-label="close" onClick={() => setOpen(false)} />
            <div className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl bg-canvas shadow-lift">
              <div className="flex items-center justify-between border-b border-line px-5 py-4"><h2 className="font-display text-lg font-bold">{t('search.filters')}</h2><button type="button" onClick={() => setOpen(false)} aria-label="close" className="grid h-9 w-9 place-items-center rounded-full hover:bg-secondary"><X className="h-5 w-5" /></button></div>
              <div className="overflow-y-auto px-5 py-4">{panel}</div>
              <div className="border-t border-line p-4"><Button size="lg" className="w-full" onClick={() => setOpen(false)}>{t('search.showResults', { n: formatNumber(total, lang) })}</Button></div>
            </div>
          </div>
        )}
      </main>
      <footer className="container flex items-center justify-between border-t border-line py-8 text-sm text-muted"><Brand /><p>© {new Date().getFullYear()} {t('market.footer')}</p></footer>
      <StylistChat />
      <QuickAddSheet slug={quick?.store?.slug} product={quick} marketplace onClose={() => setQuick(null)} />
    </div>
  );
}
