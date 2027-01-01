import { useState } from 'react';
import { useParams } from 'react-router-dom';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import MobileBottomNav from '../../components/market/MobileBottomNav.jsx';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../../components/store/ProductCard.jsx';
import QuickAddSheet from '../../components/store/QuickAddSheet.jsx';
import Button from '../../components/ui/Button.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useTitle } from '../../lib/useTitle.js';

/** «قايمتي» as a friend sees it: the pieces someone wants, ready to buy. */
export default function SharedList() {
  const { token } = useParams(); const { lang } = useI18n(); const ar = lang === 'ar'; const [quick, setQuick] = useState(null);
  const { data, error, reload } = useApi(`/lists/${token}`); useTitle(data?.title || (ar ? 'قايمة' : 'List'));
  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <MarketHeader />
      <main className="container max-w-6xl pb-28 pt-6 sm:pt-10">
        {error && !data ? (error.status === 404 ? <EmptyState title={ar ? 'القايمة دي مش موجودة' : 'List not found'} body={ar ? 'ممكن يكون اللينك ناقص. اطلبه تاني من صاحبه.' : 'Ask for the link again.'} action={<Button to="/">{ar ? 'شوف تويست' : 'Visit Twist'}</Button>} /> : <ErrorState error={error} onRetry={reload} />) : (<>
          <h1 className="font-display text-2xl font-bold sm:text-3xl" dir="auto">{data ? `💝 ${data.title}` : '…'}</h1>
          <p className="mb-6 mt-1.5 text-sm leading-6 text-muted">{data?.name ? (ar ? `دي اختيارات ${data.name}. ` : `${data.name} likes these. `) : ''}{ar ? 'اختار قطعة واطلبها، ومن صفحة الطلب علّم «ابعتها هدية».' : 'Pick one and order it; tick "Send as a gift" at checkout.'}</p>
          {data && !data.products.length ? <EmptyState title={ar ? 'القطع دي مش متاحة دلوقتي' : 'Nothing available now'} action={<Button to="/search">{ar ? 'شوف منتجات تانية' : 'Browse'}</Button>} />
            : <ProductGrid>{data ? data.products.map((p, i) => <ProductCard key={p.id} product={p} slug={p.store.slug} showStore onQuickAdd={setQuick} index={i} />) : Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>}
        </>)}
      </main>
      <QuickAddSheet slug={quick?.store?.slug} product={quick} marketplace onClose={() => setQuick(null)} />
      <MobileBottomNav />
    </div>
  );
}
