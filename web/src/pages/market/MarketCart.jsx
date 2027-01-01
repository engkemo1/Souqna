import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Store, Trash2 } from 'lucide-react';
import { useApi } from '../../lib/hooks.js';
import { savedTryOn, tryOnText } from '../../lib/tryOn.js';
import { useMarketCart } from '../../lib/cart.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import Button from '../../components/ui/Button.jsx';
import RecentlyViewed from '../../components/market/RecentlyViewed.jsx';
import { useStoreQuote, quoteLineFor, loadGifts } from '../../lib/promoClient.js';
import { useDeliveryPromise, daysText } from '../../lib/deliveryDays.js';
import { LinePrice, LineOfferTag, GiftRows, AppliedOffers, OfferHints } from '../../components/promo/CartOffers.jsx';
import FinalSaleNote from '../../components/market/FinalSaleNote.jsx';
import CartPushPrompt from '../../components/market/CartPushPrompt.jsx';
import { useTitle } from '../../lib/useTitle.js';
import { sizeWithWord } from '../../lib/childSize.js';
import ShipTo from '../../components/market/ShipTo.jsx';
import WhyLeft from '../../components/market/WhyLeft.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { api } from '../../lib/api.js';
import RoomStrip from '../../components/market/RoomStrip.jsx';
import StickyBuyBar from '../../components/market/StickyBuyBar.jsx';

/** Progress toward a store's free-shipping threshold; nudges the shopper to add a little more. */
function FreeShipBar({ over, subtotal, name }) {
  const { t, lang } = useI18n();
  if (!over || over <= 0) return null;
  const left = Math.max(0, over - subtotal);
  const label = left > 0 ? t('cart.freeLeft', { n: formatMoney(left, lang), s: name }) : t('cart.freeDone', { s: name });
  return <div className="border-t border-line px-4 py-3 sm:px-5"><p className={`text-sm font-medium ${left > 0 ? '' : 'text-success'}`}>{label}</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuemin={0} aria-valuemax={over} aria-valuenow={Math.min(subtotal, over)}><div className={`h-full rounded-full transition-all ${left > 0 ? 'bg-brand' : 'bg-success'}`} style={{ width: `${Math.min(100, (subtotal / over) * 100)}%` }} /></div></div>;
}


/** Twist-wide free-delivery progress: a bar that fills as the basket grows. */
function TwistShipBar({ over, total }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const left = Math.max(0, over - total);
  const pct = Math.min(100, Math.round((total / over) * 100));
  return (
    <div className={`mb-5 rounded-2xl px-4 py-3 ${left > 0 ? 'bg-secondary' : 'bg-success/10'}`}>
      <p className={`text-sm font-semibold ${left > 0 ? '' : 'text-success'}`}>
        {left > 0
          ? (ar ? `ضيف ${formatMoney(left, lang)} كمان والتوصيل يبقى مجاني 🚚` : `Add ${formatMoney(left, lang)} more for free delivery 🚚`)
          : (ar ? 'التوصيل مجاني على طلبك من Twist 🎉' : 'Delivery is free on your Twist order 🎉')}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className={`h-full rounded-full transition-all duration-500 ${left > 0 ? 'bg-brand' : 'bg-success'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** One store's lines + the server's verdict on its offers (prices, gifts, progress hints). */
function StoreGroup({ group, cart, lang, ar, freeOver, days, maxDays, onSaving }) {
  const { quote, gifts, setGifts } = useStoreQuote(group.slug, group.items);
  const localList = group.items.reduce((s, l) => s + l.qty * l.price, 0);
  const list = quote ? quote.subtotal : localList; // the server's list-price subtotal (a Twist sale campaign is taken off below)
  const saving = (quote?.promoDiscount || 0) + (quote?.campaignDiscount || 0);
  const storeTotal = list - saving;
  const delta = localList - storeTotal; // how far the server's net is below the prices saved in the cart (promos + Twist sale campaign)
  useEffect(() => { onSaving(group.slug, delta); }, [delta]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="overflow-hidden rounded-3xl border border-line bg-elevated">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-3.5 sm:px-5"><Link to={`/s/${group.slug}`} className="inline-flex items-center gap-2 font-semibold hover:text-brand"><Store className="h-4 w-4" />{group.name?.[lang] || group.name?.ar || group.slug}</Link><span className="text-xs text-muted">{days ? `${daysText(days, ar, maxDays)} · ` : ''}{group.items.length} {ar ? 'منتج' : 'items'}</span></header>
        <ul className="divide-y divide-line px-4 sm:px-5">{group.items.map((line) => <li key={line.key} className="flex gap-3 py-4 sm:gap-4">
          {line.slug ? <Link to={`/s/${line.storeSlug}/p/${line.slug}`} className="shrink-0" aria-label={line.name?.[lang] || line.name?.ar || ''}><SmartImage media={line.image} ratio="4 / 5" sizes="72px" className="w-[68px] shrink-0 rounded-xl ring-1 ring-line" /></Link> : <SmartImage media={line.image} ratio="4 / 5" sizes="72px" className="w-[68px] shrink-0 rounded-xl ring-1 ring-line" />}
          <div className="min-w-0 flex-1">{line.slug ? <Link to={`/s/${line.storeSlug}/p/${line.slug}`} className="block truncate font-medium hover:text-brand">{line.name?.[lang] || line.name?.ar || line.name}</Link> : <p className="truncate font-medium">{line.name?.[lang] || line.name?.ar || line.name}</p>}<p className="mt-1 flex items-center gap-1.5 text-xs text-muted">{line.color && <i className="inline-block h-3 w-3 shrink-0 rounded-full border border-line-strong" style={{ background: line.color }} />}{[line.colorName?.[lang] || line.colorName?.ar, sizeWithWord(line, lang)].filter(Boolean).join(' · ')}</p><LineOfferTag quote={quote} ql={quoteLineFor(quote, line)} /><div className="mt-2 text-sm"><LinePrice ql={quoteLineFor(quote, line)} price={line.price} qty={line.qty} className="items-start" /></div></div>
          <div className="flex shrink-0 flex-col items-end justify-between"><button type="button" onClick={() => cart.remove(line.key)} aria-label={ar ? 'حذف المنتج' : 'Remove product'} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-sale/10 hover:text-sale"><Trash2 className="h-4 w-4" /></button><div className="flex items-center gap-2 rounded-full border border-line px-2"><button type="button" aria-label={ar ? 'تقليل الكمية' : 'Decrease quantity'} onClick={() => cart.updateQty(line.key, line.qty - 1)} className="grid h-8 w-6 place-items-center"><Minus className="h-3 w-3" /></button><span className="min-w-4 text-center text-sm tabular">{line.qty}</span><button type="button" aria-label={ar ? 'زيادة الكمية' : 'Increase quantity'} onClick={() => cart.updateQty(line.key, line.qty + 1)} className="grid h-8 w-6 place-items-center"><Plus className="h-3 w-3" /></button></div></div>
        </li>)}</ul>
        <div className="space-y-3 px-4 pb-3 sm:px-5"><GiftRows quote={quote} /><AppliedOffers quote={quote} gifts={gifts} onGift={setGifts} /><OfferHints quote={quote} /></div>
        <div className="flex justify-between bg-canvas px-4 py-3 text-sm sm:px-5"><span className="text-muted">{ar ? 'مجموع منتجات المحل' : 'Store items subtotal'}</span><strong>{formatMoney(storeTotal, lang)}</strong></div>
        <FreeShipBar over={freeOver} subtotal={list} name={group.name?.[lang] || group.name?.ar || group.slug} />
      </section>
  );
}

export default function MarketCart() {
  const [savings, setSavings] = useState({});
  const reportSaving = (slug, v) => setSavings((m) => (m[slug] === v ? m : { ...m, [slug]: v }));
  const totalSaving = Object.values(savings).reduce((a, b) => a + b, 0);
  const cart = useMarketCart();
  const { lang } = useI18n();
  const tryOn = tryOnText(savedTryOn(), lang === 'ar');
  const ar = lang === 'ar';
  useTitle(ar ? 'السلة' : 'Basket');
  const { data: market } = useApi('/marketplace?q=&category=all&sort=featured');
  const { data: pfs } = useApi('/marketplace/free-shipping');
  useEffect(() => { try { const c = new URLSearchParams(window.location.search).get('coupon'); if (c && /^[A-Za-z0-9_-]{3,24}$/.test(c)) localStorage.setItem('twist.pending.coupon', c.toUpperCase()); } catch { /* ok */ } }, []); // a come-back link (?coupon=CODE) keeps the code for checkout
  const storeBySlug = new Map((market?.stores || []).map((s) => [s.slug, s]));
  // Read-only: useLocalState would WRITE the default {city} into «souqna.customer», and checkout then read a customer with no name/phone/address and crashed.
  const savedCustomer = (() => { try { const v = JSON.parse(localStorage.getItem('souqna.customer') || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } })();
  const deliveryInfo = useDeliveryPromise(cart.items.map((l) => l.storeSlug), savedCustomer?.city || 'بنها');
  const deliveryDays = deliveryInfo.days;
  const groups = Object.values(cart.items.reduce((acc, line) => {
    (acc[line.storeSlug] ||= { slug: line.storeSlug, name: line.storeName, items: [] }).items.push(line);
    return acc;
  }, {}));

  // the delivery price, before the checkout: the exact price of this basket for the place the shopper picks
  const [fee, setFee] = useState(undefined);
  const forFee = groups.map((g) => ({ slug: g.slug, gifts: loadGifts(g.slug), items: g.items.map((l) => ({ productId: l.productId, variantId: l.variantId, color: l.color || null, size: l.size || null, qty: l.qty })) }));
  const itemsTotal = cart.subtotal - totalSaving;
  const known = typeof fee === 'number';
  // a shop that closed since: its pieces can no longer be ordered, and they kept the whole basket from being priced
  const toast = useToast(); const slugKey = groups.map((g) => g.slug).sort().join(',');
  useEffect(() => {
    if (!slugKey) return undefined;
    let on = true;
    api('/marketplace/cart-check', { method: 'POST', body: { slugs: slugKey.split(',') } }).then((r) => {
      if (!on || !r?.closed?.length) return;
      cart.items.filter((l) => r.closed.includes(l.storeSlug)).forEach((l) => cart.remove(l.key));
      toast({ title: ar ? 'شيلنا من سلتك منتجات محل اتقفل. باقي طلبك زي ما هو.' : 'We removed items from a shop that has closed. The rest is unchanged.' });
    }).catch(() => {});
    return () => { on = false; };
  }, [slugKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="min-h-dvh"><MarketHeader bottomNav={!groups.length} /><main className="container max-w-4xl py-8 sm:py-12">
    <div className="mb-7 flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-brand"><ShoppingBag className="h-6 w-6" /></span><div><h1 className="font-display text-2xl font-bold sm:text-3xl">{ar ? 'سلة Twist' : 'Twist basket'}</h1><p className="mt-1 text-sm text-muted">{ar ? 'منتجاتك من كل المحلات في مكان واحد' : 'Your picks from all stores, together'}</p></div></div>
    {pfs?.enabled && groups.length > 0 && <TwistShipBar over={pfs.over} total={cart.subtotal - totalSaving} />}
    {!groups.length ? <div className="rounded-3xl border border-line bg-elevated px-5 py-16 text-center"><img src="/brand/st-cart.webp" alt="" width="800" height="640" loading="lazy" className="mx-auto h-44 w-auto sm:h-52" /><h2 className="mt-4 text-lg font-semibold">{ar ? 'السلة لسه فاضية' : 'Your basket is empty'}</h2><p className="mt-2 text-sm text-muted">{ar ? 'ضيف منتجات من صفحات المحلات لسلة Twist.' : 'Add products from store pages to this basket.'}</p><Button to="/search" className="mt-6">{ar ? 'اكتشف المنتجات' : 'Explore products'}</Button></div> : <>
      <WhyLeft className="mb-5" />
      <RoomStrip />
      <div className="space-y-5">{groups.map((group) => <StoreGroup key={group.slug} group={group} cart={cart} lang={lang} ar={ar} freeOver={storeBySlug.get(group.slug)?.freeShippingOver} days={deliveryInfo.promise[group.slug]?.min || deliveryDays[group.slug]} maxDays={deliveryInfo.promise[group.slug]?.max} onSaving={reportSaving} />)}</div>
      <ShipTo stores={forFee} onFee={setFee} className="mt-5" />
      <FinalSaleNote items={cart.items} className="mt-5" />
      <div className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-line bg-secondary/50 p-4 text-xs sm:grid-cols-3">
        {groups.length > 1 && <div className="flex items-center gap-2.5 text-fg">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand text-sm">📦</span>
          <span className="font-semibold leading-snug">{ar ? 'شحنة واحدة من كل المحلات وتوصيل واحد' : 'One parcel and one delivery from all stores'}</span>
        </div>}
        <div className="flex items-center gap-2.5 text-fg">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand text-sm">⏱️</span>
          <span className="font-semibold leading-snug">{ar ? 'توصيل لباب بيتك: بنها خلال يوم، وباقي مصر لحد 3 أيام' : 'To your door: Banha within a day, the rest of Egypt up to 3 days'}</span>
        </div>
        {tryOn && <div className="flex items-center gap-2.5 text-fg">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand text-sm">👕</span>
          <span className="font-semibold leading-snug">{tryOn}</span>
        </div>}
      </div>
      <section className="mt-6 rounded-3xl border border-line bg-elevated p-5 sm:p-6"><div className="flex justify-between text-lg font-bold"><span>{ar ? 'إجمالي المنتجات' : 'Items subtotal'}</span><span>{formatMoney(cart.subtotal - totalSaving, lang)}</span></div>{totalSaving > 0 && <p className="mt-1 flex justify-between text-sm font-semibold text-success"><span>{ar ? 'وفّرت بالعروض' : 'Offers saved you'}</span><span>−{formatMoney(totalSaving, lang)}</span></p>}{known && <><p className="mt-2 flex justify-between text-sm"><span className="text-muted">{ar ? 'التوصيل' : 'Delivery'}</span><span className="font-semibold">{fee ? formatMoney(fee, lang) : (ar ? 'مجاني' : 'Free')}</span></p><p className="mt-2 flex justify-between border-t border-line pt-2 text-lg font-bold"><span>{ar ? 'هتدفع عند الاستلام' : 'You pay on delivery'}</span><span>{formatMoney(itemsTotal + fee, lang)}</span></p></>}<p className="mt-2 text-sm leading-6 text-muted">{ar ? 'بنجمع طلبك من كل المحلات ونوصّله مرة واحدة.' : 'We collect everything and deliver it once.'}</p><div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between"><button type="button" onClick={cart.clear} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm text-muted hover:bg-fg/[0.05]"><Trash2 className="h-4 w-4" />{ar ? 'فضّي السلة' : 'Empty basket'}</button><Button to="/market-checkout" iconEnd={ArrowRight}>{ar ? 'كمّل الطلب' : 'Continue to checkout'}</Button></div></section>
      <div className="mt-5"><CartPushPrompt /></div>
    </>}
  </main><RecentlyViewed />
    {groups.length > 0 && <StickyBuyBar label={known ? (ar ? 'الإجمالي بالتوصيل' : 'Total with delivery') : (ar ? 'إجمالي المنتجات' : 'Items total')} total={formatMoney(itemsTotal + (known ? fee : 0), lang)} note={ar ? 'الدفع عند الاستلام' : 'Cash on delivery'}>
      <Button to="/market-checkout" size="lg" full iconEnd={ArrowRight}>{ar ? 'كمّل الطلب' : 'Checkout'}</Button>
    </StickyBuyBar>}
  </div>;
}
