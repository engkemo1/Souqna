import { Truck } from 'lucide-react';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useMarketCart } from '../../lib/cart.jsx';
import { formatMoney } from '../../lib/format.js';

/**
 * Product page: how far this basket is from free delivery, WITHOUT quoting a delivery price (the price is for the checkout, where the area is known).
 * Two real sources: the shop's own «free over X» and Twist's standing free-delivery offer. The closest one is shown; nothing when neither is on.
 * `price × qty` is what the shopper is about to add; lines already in the basket for this same product are not counted twice.
 */
export default function FreeShipNudge({ store, product, qty = 1 }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const cart = useMarketCart();
  const { data: pfs } = useApi('/marketplace/free-shipping');
  const adding = (Number(product?.price) || 0) * Math.max(1, qty);
  const others = cart.items.filter((l) => l.productId !== product?.id);
  const allBase = others.reduce((s, l) => s + l.qty * l.price, 0);
  const mineBase = others.filter((l) => l.storeSlug === store?.slug).reduce((s, l) => s + l.qty * l.price, 0);

  const options = [];
  if (pfs?.enabled) options.push({ over: Math.max(0, Number(pfs.over) || 0), base: allBase, who: 'twist' });
  if (Number(store?.freeShippingOver) > 0) options.push({ over: Number(store.freeShippingOver), base: mineBase, who: 'store' });
  if (!options.length) return null;

  const scored = options.map((o) => ({ ...o, left: Math.max(0, o.over - (o.base + adding)) }));
  const done = scored.find((o) => o.left === 0);
  const pick = done || scored.sort((a, b) => a.left - b.left)[0];
  const over = pick.over || 1;
  const pct = done ? 100 : Math.min(100, Math.round(((pick.base + adding) / over) * 100));
  const text = done
    ? (pick.over === 0 ? (ar ? 'الشحن مجاني على كل طلبات Twist' : 'Free delivery on every Twist order') : (ar ? 'ومعاه شحنك مجاني 🎉' : 'Free delivery with this item 🎉'))
    : (ar ? `ضيف ${formatMoney(pick.left, lang)} كمان والشحن يبقى مجاني` : `Add ${formatMoney(pick.left, lang)} more for free delivery`);

  return (
    <div className={`mt-3 rounded-xl px-3.5 py-2.5 ${done ? 'bg-success/10' : 'bg-secondary'}`} role="status">
      <p className={`flex items-center gap-2 text-[13px] font-semibold leading-5 ${done ? 'text-success' : 'text-fg'}`}><Truck className="h-4 w-4 shrink-0" strokeWidth={1.75} />{text}</p>
      {!(done && pick.over === 0) && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className={`h-full rounded-full transition-all duration-500 ${done ? 'bg-success' : 'bg-brand'}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}
