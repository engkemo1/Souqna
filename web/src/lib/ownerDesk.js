/** Small helpers shared by the shop owner's pages: ready messages, WhatsApp links, spreadsheet files and printing order slips. */
import { api } from './api.js';
import { ageLabel } from './childSize.js';
import { colorName } from './colorName.js';
import { formatDate, formatMoney, formatTime } from './format.js';
import { orderSlipHtml } from './printSheets.js';
import { orderUrl } from './qr/index.js';

/** «أهلاً {name}» → «أهلاً منى». A word with no value is dropped, never shown as {name}. */
export const fillMessage = (text, vars) => String(text || '').replace(/\{(name|number|total|shop|link)\}/g, (_, k) => vars[k] ?? '').replace(/ {2,}/g, ' ').trim();
export const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
export function waNumber(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return d.startsWith('20') ? d : d.startsWith('0') ? `2${d}` : d;
}
/** Without a phone WhatsApp asks who to send to. */
export const waLink = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

/** The server answers { name, csv }; the browser saves it as a file. Returns how many rows it has. */
export async function downloadSheet(path) {
  const r = await api(path);
  const url = URL.createObjectURL(new Blob([r.csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = r.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return r.rows;
}

/** One order's packing slip as HTML (`printBlock` prints it). */
export function slipHtml(o, { store, lang, t, tr }) {
  const fm = (n) => formatMoney(n, lang);
  return orderSlipHtml({
    store: store ? tr(store.name) : '', number: o.number,
    date: `${formatDate(o.createdAt, lang, { day: 'numeric', month: 'long', year: 'numeric' })} · ${formatTime(o.createdAt, lang)}`,
    customer: { name: o.customer.name, phone: o.customer.phone, address: [o.customer.address, o.customer.city, o.customer.governorate].filter(Boolean).join('، ') },
    items: o.items.map((i) => ({ name: tr(i.name), variant: [i.color && colorName(i.color) ? `${lang === 'ar' ? 'اللون' : 'Colour'}: ${colorName(i.color)}` : '', i.size ? `${t('product.size')}: ${ageLabel(i.size, lang)}` : ''].filter(Boolean).join(' · '), qty: i.qty, total: fm(i.price * i.qty) })),
    totals: [[t('cart.subtotal'), fm(o.subtotal)], ...(o.discount ? [[t('cart.discount'), `-${fm(o.discount)}`]] : []), [t('cart.shipping'), o.shippingFree ? t('qr.free') : o.deliveryGroup ? t('cart.sharedDelivery') : o.shipping ? fm(o.shipping) : t('cart.sharedDelivery')], [t('qr.total'), fm(o.total), true]],
    payment: t('checkout.cod'), notes: [o.notes, o.storeNote].filter(Boolean).join(' | '), url: orderUrl(o.id),
    labels: { order: t('qr.order'), items: t('qr.item'), qty: t('qr.qty'), total: t('qr.total'), notes: t('qr.notes'), scan: t('qr.orderScan') },
  });
}

/** What the next step of an order is called in the shop's words. */
export function nextLabel(o, t, lang) {
  const ar = lang === 'ar';
  if (o.deliveryBy === 'pickup') return { confirmed: ar ? 'القطعة جاهزة' : 'Piece is ready', delivered: ar ? 'اشتراها' : 'Bought it' }[o.next] || '';
  if (o.deliveryBy === 'platform' && o.next === 'processing') return t('orders.readyCta');
  return t(`status.action.${o.next}`);
}
