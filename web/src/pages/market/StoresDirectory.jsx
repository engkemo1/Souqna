import PageHero from '../../components/market/PageHero.jsx';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Search } from 'lucide-react';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import StoreCard, { StoreCardSkeleton } from '../../components/market/StoreCard.jsx';
import Button from '../../components/ui/Button.jsx';
import { Select } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useApi, useDebounced } from '../../lib/hooks.js';
import CategoryBrowser from '../../components/market/CategoryBrowser.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { cx } from '../../components/ui/cx.js';

export default function StoresDirectory() {
  const { t, lang } = useI18n();
    const [term, setTerm] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('featured');
  const q = useDebounced(term.trim(), 250);
  const path = useMemo(() => `/marketplace?${new URLSearchParams({ q, category, sort })}`, [q, category, sort]);
  const { data, error, loading, reload } = useApi(path);
  const near = useApi('/near-stores'); // the door to «قريب منك» shows once a few shops have a place on the map

  useEffect(() => {
    document.title = lang === 'ar' ? 'كل محلات الملابس في بنها | Twist' : `${t('market.allStores')} · ${t('app.name')}`; // same as the server's: Google reads the title after the scripts
    window.scrollTo(0, 0);
  }, [t, lang]);

  return (
    <div className="min-h-dvh bg-[#F6F8FB] text-[#03244D]">
      <MarketHeader />
      <main>
        <section className="container pb-2 pt-6 sm:pt-10" aria-label={t('market.allStores')}>
          {/* one title, one search box, one sort — everything else (back link, badge, offers button, repeated captions) was noise */}
          <PageHero art="shop" title={lang === 'ar' ? 'كل المحلات اللي حواليك' : 'All stores'} sub={lang === 'ar' ? 'ادخل أي محل، اتفرج على منتجاته واطلب من بيتك.' : 'Step into any shop, browse and order from home.'}>
            {data?.stores?.length ? <span className="inline-flex rounded-full bg-white/80 px-3.5 py-1.5 text-[13px] font-bold text-[#03244D] ring-1 ring-black/5">{lang === 'ar' ? `${new Intl.NumberFormat('ar-EG-u-nu-latn').format(data.stores.length)} محل` : `${data.stores.length} stores`}</span> : null}
          </PageHero>
          <div className="mb-5 mt-4 flex gap-2">
            <div className="relative min-w-0 flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
              <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('market.searchStores')} aria-label={t('market.searchStores')} className="h-12 w-full rounded-xl border border-line-strong bg-white ps-10 pe-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20" />
            </div>
            <Select size="sm" value={sort} onChange={(e) => setSort(e.target.value)} className="w-32 shrink-0 sm:w-48 [&_select]:h-12" aria-label={t('common.sort')}>
              {['featured', 'rating', 'newest', 'products'].map((item) => <option key={item} value={item}>{t(`market.sort.${item}`)}</option>)}
            </Select>
          </div>

          {near.data?.located >= 3 && <Link to="/near" className="mb-4 flex min-h-12 items-center gap-2.5 rounded-2xl border border-line bg-white px-4 text-sm font-semibold hover:border-fg/30"><MapPin className="h-5 w-5 text-brand" />{lang === 'ar' ? 'شوف الأقرب ليك ومين فاتح دلوقتي' : 'Nearest to you and open now'}</Link>}
          <CategoryBrowser value={category} onChange={setCategory} />

          {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6 3xl:grid-cols-4 4xl:grid-cols-5">{Array.from({ length: 6 }, (_, i) => <StoreCardSkeleton key={i} />)}</div>
          ) : data?.stores?.length ? (
            <>
              <div className={cx('mt-5 grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 lg:gap-6 3xl:grid-cols-4 4xl:grid-cols-5', loading && 'opacity-60')}>
                {data.stores.map((shop, i) => <StoreCard key={shop.id} store={shop} index={i} />)}
              </div>
            </>
          ) : <EmptyState art="shop" title={t('market.noStores')} body={t('market.noStoresBody')} action={<Button variant="outline" onClick={() => { setTerm(''); setCategory('all'); }}>{t('common.clearAll')}</Button>} />}
        </section>
      </main>
    </div>
  );
}
