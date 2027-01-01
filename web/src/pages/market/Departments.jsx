import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Flame, LayoutGrid, PanelRightClose, PanelRightOpen, Store } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { useApi } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { useDepartments } from '../../lib/departments.js';
import { emojiFor } from '../../lib/deptIcons.js';
import { formatNumber } from '../../lib/format.js';
import { cx } from '../../components/ui/cx.js';
import SmartImage from '../../components/ui/SmartImage.jsx';
import Button from '../../components/ui/Button.jsx';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import { CategoryImage, deptHref, deptName } from '../../components/market/CategoryCards.jsx';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../../components/store/ProductCard.jsx';
import QuickAddSheet from '../../components/store/QuickAddSheet.jsx';

/** A round picture for a section: its stored photo → a real product of that section → (last resort) a soft tinted circle with a glyph. */
function Face({ dept, cover, size, className }) {
  const has = dept?.image || dept?.images?.card;
  return (
    <span className={cx('relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-[#EAF0F8] to-[#FFF3EB]', size, className)}>
      {has ? <CategoryImage dept={dept} sizes="96px" />
        : cover ? <SmartImage media={cover} alt="" sizes="96px" className="absolute inset-0 h-full w-full" />
          : <span className="text-[28px] leading-none" aria-hidden="true">{emojiFor(dept)}</span>}
    </span>
  );
}

/**
 * /categories — the same screen as the phone app's «الأقسام»: a folding rail of the main sections, the chosen section's
 * sub-sections as a row of round pictures (tap one to filter the products right here), then ALL its products, loaded as you scroll.
 */
export default function Departments() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const { tops, childrenOf, bySlug } = useDepartments();
  const [sp, setSp] = useSearchParams();
  const [quick, setQuick] = useState(null);
  const [railOpen, setRailOpen] = useState(true);
  const [sub, setSub] = useState(null); // the chosen sub-section: filters the products below without leaving the page
  const covers = useApi('/departments/covers').data?.covers || {};
  const mains = useMemo(() => tops.filter((d) => d.product_count > 0), [tops]);
  const active = mains.find((d) => d.slug === sp.get('d')) || mains[0];
  useEffect(() => { document.title = ar ? 'كل أقسام الملابس والأزياء في بنها | Twist' : 'Sections | Twist'; }, [ar]);

  const subs = useMemo(() => {
    if (!active) return [];
    const kids = childrenOf(active.slug).filter((c) => c.product_count > 0);
    const extra = active.slug === 'women' ? bySlug.get('women_lingerie') : null; // lingerie sits two levels down — keep it one tap away
    return extra && extra.product_count > 0 && !kids.some((k) => k.slug === extra.slug) ? [...kids, extra] : kids;
  }, [active, childrenOf, bySlug]);
  const chosen = subs.find((c) => c.slug === sub) || null;
  useEffect(() => { setSub(null); }, [active?.slug]);
  const deptSlug = chosen?.slug || active?.slug || null;

  // every product of the chosen section, page by page
  const [list, setList] = useState({ slug: null, items: [], page: 0, pages: 1, total: 0, loading: true, more: false, error: false });
  const gen = useRef(0);
  const fetchPage = useCallback(async (slug, page, replace) => {
    const g = replace ? ++gen.current : gen.current;
    setList((l) => (replace ? { slug, items: [], page: 0, pages: 1, total: 0, loading: true, more: false, error: false } : { ...l, more: true }));
    try {
      const r = await api(`/search?${new URLSearchParams({ department: slug, sort: 'relevance', page: String(page) })}`);
      if (g !== gen.current) return;
      setList((l) => {
        const seen = new Set(l.items.map((p) => `${p.store.slug}-${p.id}`));
        return { slug, items: [...l.items, ...(r.items || []).filter((p) => !seen.has(`${p.store.slug}-${p.id}`))], page, pages: r.pages || 1, total: r.total ?? 0, loading: false, more: false, error: false };
      });
    } catch {
      if (g === gen.current) setList((l) => ({ ...l, loading: false, more: false, error: true }));
    }
  }, []);
  useEffect(() => { if (deptSlug) fetchPage(deptSlug, 1, true); }, [deptSlug, fetchPage]);
  const hasMore = list.slug === deptSlug && list.page < list.pages;
  const loadMore = useCallback(() => { if (deptSlug && hasMore && !list.loading && !list.more) fetchPage(deptSlug, list.page + 1, false); }, [deptSlug, hasMore, list.loading, list.more, list.page, fetchPage]);
  const sentinel = useRef(null);
  useEffect(() => {
    const el = sentinel.current; if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) loadMore(); }, { rootMargin: '700px 0px' });
    io.observe(el); return () => io.disconnect();
  }, [loadMore, list.items.length]);

  // the sub-sections row: arrows (desktop) + swipe
  const row = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const measure = useCallback(() => {
    const el = row.current; if (!el) return;
    const max = el.scrollWidth - el.clientWidth; const x = Math.abs(el.scrollLeft);
    setEdge({ start: x < 4, end: max - x < 4 });
  }, []);
  useEffect(() => { measure(); window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure); }, [measure, subs.length, railOpen]);
  const nudge = (dir) => { const el = row.current; if (el) el.scrollBy({ left: dir * 220, behavior: 'smooth' }); };

  const name = active ? deptName(active, lang) : '';
  const title = chosen ? deptName(chosen, lang) : (ar ? `الأكثر طلباً في ${name}` : `Top picks in ${name}`);
  const seeAll = deptHref(chosen?.slug || active?.slug || '');
  const items = list.slug === deptSlug ? list.items : [];

  return (
    <div className="min-h-dvh bg-canvas">
      <MarketHeader />
      <main className="container max-w-5xl pb-24 pt-4 sm:pt-8">
        <div className="flex items-start gap-3">
          {/* the rail of main sections (folds away) */}
          <nav
            aria-label={ar ? 'الأقسام الرئيسية' : 'Main sections'}
            className={cx('sticky top-20 shrink-0 self-start overflow-hidden rounded-2xl border bg-white transition-[width,opacity] duration-300', railOpen ? 'w-[88px] border-line opacity-100' : 'w-0 border-transparent opacity-0')}
          >
            <div className="max-h-[calc(100dvh-7rem)] w-[88px] overflow-y-auto py-2">
              {mains.map((d) => {
                const on = d.slug === active?.slug;
                return (
                  <button key={d.slug} type="button" aria-current={on || undefined} onClick={() => setSp({ d: d.slug }, { replace: true })} className={cx('flex w-full flex-col items-center gap-1.5 border-e-4 py-2.5 transition', on ? 'border-brand bg-[#FFF4EC]' : 'border-transparent hover:bg-[#f6f8fb]')}>
                    <Face dept={d} cover={covers[d.slug]} size="h-[52px] w-[52px]" className={cx(on ? 'ring-[3px] ring-brand ring-offset-1' : 'ring-1 ring-black/5')} />
                    <span className={cx('line-clamp-2 px-1 text-center text-[11.5px] leading-tight', on ? 'font-black text-[#B03A00]' : 'font-semibold text-[#3b4658]')}>{deptName(d, lang)}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* the chosen section */}
          <div className="min-w-0 flex-1">
            {active && (
              <>
                <div className="flex items-center gap-2.5">
                  <button type="button" onClick={() => setRailOpen((o) => !o)} aria-label={ar ? (railOpen ? 'إخفاء الأقسام' : 'إظهار الأقسام') : (railOpen ? 'Hide sections' : 'Show sections')} aria-expanded={railOpen} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-white text-[#101d3a] transition active:scale-95">
                    {railOpen ? <PanelRightClose className="h-5 w-5 ltr:rotate-180" aria-hidden="true" /> : <PanelRightOpen className="h-5 w-5 ltr:rotate-180" aria-hidden="true" />}
                  </button>
                  <h1 className="min-w-0 flex-1 truncate font-display text-xl font-black text-[#101d3a] sm:text-2xl">{chosen ? deptName(chosen, lang) : name}</h1>
                  <Link to={seeAll} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E8590C] px-3.5 py-2 text-[12.5px] font-extrabold text-white transition active:scale-95">{ar ? 'شوف الكل' : 'See all'}<ArrowLeft className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" /></Link>
                </div>

                {subs.length > 0 && (
                  <section className="mt-5">
                    <div className="mb-2 flex items-center justify-between">
                      <h2 className="text-sm font-extrabold text-muted">{ar ? 'الأقسام الفرعية' : 'Sub-sections'}</h2>
                      {subs.length > 2 && <span className="text-[11.5px] text-muted sm:hidden">{ar ? 'اسحب للمزيد' : 'Swipe for more'}</span>}
                    </div>
                    <div className="relative">
                      {subs.length > 4 && !edge.start && <button type="button" onClick={() => nudge(ar ? 1 : -1)} aria-label={ar ? 'السابق' : 'Previous'} className="absolute start-0 top-5 z-10 hidden h-8 w-8 place-items-center rounded-full border border-line bg-white shadow-md sm:grid"><ChevronRight className="h-4 w-4 ltr:rotate-180" aria-hidden="true" /></button>}
                      <div ref={row} onScroll={measure} className="scroll-x flex gap-2.5 pb-1">
                        {[null, ...subs].map((c) => {
                          const on = c ? chosen?.slug === c.slug : !chosen;
                          return (
                            <button key={c ? c.slug : 'all'} type="button" aria-pressed={on} onClick={() => setSub(c && chosen?.slug !== c.slug ? c.slug : null)} className="flex w-[74px] shrink-0 flex-col items-center gap-1.5 active:scale-95">
                              {c
                                ? <Face dept={c} cover={covers[c.slug]} size="h-[62px] w-[62px]" className={cx(on ? 'ring-[2.5px] ring-brand' : 'ring-1 ring-black/5')} />
                                : <span className={cx('grid h-[62px] w-[62px] place-items-center rounded-full bg-gradient-to-br from-[#EAF0F8] to-[#FFF3EB] text-[#101d3a]', on ? 'ring-[2.5px] ring-brand' : 'ring-1 ring-black/5')}><LayoutGrid className="h-6 w-6" aria-hidden="true" /></span>}
                              <span className={cx('line-clamp-2 text-center text-[11.5px] leading-tight', on ? 'font-extrabold text-[#B03A00]' : 'font-bold text-[#3b4658]')}>{c ? deptName(c, lang) : (ar ? 'الكل' : 'All')}</span>
                            </button>
                          );
                        })}
                      </div>
                      {subs.length > 4 && !edge.end && <button type="button" onClick={() => nudge(ar ? -1 : 1)} aria-label={ar ? 'التالي' : 'Next'} className="absolute end-0 top-5 z-10 hidden h-8 w-8 place-items-center rounded-full border border-line bg-white shadow-md sm:grid"><ChevronLeft className="h-4 w-4 ltr:rotate-180" aria-hidden="true" /></button>}
                    </div>
                  </section>
                )}

                <section className="mt-6">
                  <div className="mb-3 flex items-baseline justify-between gap-3">
                    <h2 className="font-display text-base font-black text-[#101d3a] sm:text-lg">{title}</h2>
                    {list.slug === deptSlug && list.total > 0 && <span className="shrink-0 text-xs font-semibold text-muted">{ar ? `${formatNumber(list.total, lang)} منتج` : `${formatNumber(list.total, lang)} items`}</span>}
                  </div>
                  {(list.loading && !items.length)
                    ? <ProductGrid>{Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
                    : list.error && !items.length
                      ? <div className="py-8 text-center"><p className="mb-3 text-sm font-semibold text-muted">{ar ? 'حصلت مشكلة في تحميل المنتجات.' : 'Could not load products.'}</p><Button variant="outline" onClick={() => fetchPage(deptSlug, 1, true)}>{ar ? 'جرّب تاني' : 'Try again'}</Button></div>
                      : !items.length
                        ? <p className="py-10 text-center text-sm font-semibold text-muted">{ar ? 'مفيش منتجات هنا دلوقتي' : 'No products here yet'}</p>
                        : <ProductGrid>{items.map((p, i) => <ProductCard key={`${p.store.slug}-${p.id}`} product={p} slug={p.store.slug} index={i} showStore onQuickAdd={setQuick} />)}</ProductGrid>}
                  <div ref={sentinel} aria-hidden="true" className="h-px" />
                  {list.more && <div className="mt-6 flex justify-center"><span className="h-6 w-6 animate-spin rounded-full border-2 border-brand border-t-transparent" /></div>}
                  {hasMore && !list.more && !list.loading && <div className="mt-8 text-center"><Button variant="outline" size="lg" onClick={loadMore}>{ar ? 'عرض المزيد' : 'Load more'}</Button></div>}
                </section>
              </>
            )}

            <div className="mt-8 grid grid-cols-2 gap-2.5">
              <Link to="/search?sale=1" className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#EAF0F8] text-sm font-bold text-brand transition active:scale-[.98]"><Flame className="h-4 w-4" />{ar ? 'عروض تويست' : 'Twist deals'}</Link>
              <Link to="/stores" className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#EAF0F8] text-sm font-bold text-brand transition active:scale-[.98]"><Store className="h-4 w-4" />{ar ? 'كل المحلات' : 'All stores'}</Link>
            </div>
          </div>
        </div>
      </main>
      <QuickAddSheet slug={quick?.store?.slug} product={quick} marketplace onClose={() => setQuick(null)} />
    </div>
  );
}
