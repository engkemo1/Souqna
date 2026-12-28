/** Interest score (0–100) of one visit from what the visitor did. Pure: no database. «hot» visitors are the ones worth a call / an offer first. */
export function scoreOf(s = {}) {
  if (s.orders > 0) return { score: 0, heat: 'done' };
  let p = 0;
  p += Math.min(Number(s.product_views) || 0, 5) * 3;
  if (s.carts > 0) p += 20;
  if (s.checkouts > 0) p += 25;
  if (s.contact_phone || s.buyer_id) p += 15;
  if (s.searches > 0) p += 5;
  p += Math.min(Number(s.prior) || 0, 3) * 5;
  if (s.pages >= 8) p += 5;
  if (s.cart_value >= 1000) p += 5;
  if (s.last_seen && Date.now() - Date.parse(s.last_seen) < 30 * 60e3) p += 10;
  const score = Math.min(100, p);
  return { score, heat: score >= 60 ? 'hot' : score >= 30 ? 'warm' : 'cold' };
}

/** Why the shopper went back from the checkout, in their own tap (asked once in the basket). */
export const LEFT_REASONS = { shipping: 'مصاريف الشحن', price: 'السعر', size: 'مش متأكد من المقاس', trust: 'عايز أتأكد من المحل', later: 'بفكر وهرجع', other: 'حاجة تانية' };
