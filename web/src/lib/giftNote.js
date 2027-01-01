/** Reads the gift lines the server wrote at the top of an order's notes (server/src/lib/gift.js). phone = it goes straight to that person, and they are never asked for money. */
export function giftOf(notes) {
  const t = String(notes || ''); if (!t.startsWith('🎁')) return null;
  return { to: /^🎁 هدية لـ (.+?)\. من غير/.exec(t)?.[1] || '', phone: /^توصل للمستلم على طول \((01\d{9})\)/m.exec(t)?.[1] || '' };
}
