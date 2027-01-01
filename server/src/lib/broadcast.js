/**
 * Admin notification centre: send an alert to every shopper, a segment, one customer, every shop or one shop.
 * Shoppers get it in their in-app list, on the web (browser push) and on the phone app; shops in their list + phone/browser.
 * Every send is logged. Bulk sends need `confirm` and a 5-minute pause between two sends to the same audience.
 */
import { q } from '../db/index.js';
import { AppError } from './errors.js';
import { notifyBuyer, notifyOrderDevices } from './buyers.js';
import { notifyStore } from './push.js';
import { fcmSend, fcmAllShopperTokens, fcmTokensForBuyers, fcmStoreDeviceCount, notifyOrderFcm } from './fcm.js';

q.run(`CREATE TABLE IF NOT EXISTS admin_broadcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  audience TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  buyers INTEGER NOT NULL DEFAULT 0,
  devices INTEGER NOT NULL DEFAULT 0,
  stores INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);

/** Ready-made messages. {number} is replaced in order messages. The team can edit any of them before sending. */
export const TEMPLATES = {
  customers: [
    { id: 'offers', icon: '🛍️', name: 'عروض جديدة', title: 'عروض جديدة على Twist 🛍️', body: 'فيه خصومات جديدة النهاردة من المحلات اللي حواليك. افتح التطبيق وشوفها قبل ما تخلص.' },
    { id: 'weekend', icon: '🔥', name: 'عروض الويك إند', title: 'عروض الويك إند 🔥', body: 'خصومات على الملابس والأحذية لحد آخر الأسبوع. الحق اطلب.' },
    { id: 'arrivals', icon: '👗', name: 'وصل جديد', title: 'وصل جديد 👗', body: 'قطع جديدة وصلت النهاردة. اتفرج عليها دلوقتي.' },
    { id: 'season', icon: '🎉', name: 'موسم / مناسبة', title: 'موسم جديد على Twist 🎉', body: 'جهّز لمناسبتك: تشكيلة كبيرة من الملابس والإكسسوارات بتوصلك لحد البيت.' },
    { id: 'comeback', icon: '💙', name: 'وحشتنا', title: 'وحشتنا على Twist 💙', body: 'فيه حاجات جديدة من آخر مرة. افتح التطبيق وشوف اللي اتغيّر.' },
    { id: 'review', icon: '⭐', name: 'قيّم مشترياتك', title: 'قيّم مشترياتك ⭐', body: 'رأيك بيساعد غيرك يختار صح. خد دقيقة وقيّم طلبك.' },
    { id: 'update', icon: '⬆️', name: 'حدّث التطبيق', title: 'تحديث جديد للتطبيق ⬆️', body: 'نزّل آخر نسخة من التطبيق عشان تستفيد من المميزات الجديدة.' },
  ],
  stores: [
    { id: 'confirm', icon: '⏰', name: 'أكّد الطلبات', title: 'فيه طلبات مستنية تأكيدك ⏰', body: 'أكّد الطلبات الجديدة بسرعة عشان العميل ما يلغيش.' },
    { id: 'stock', icon: '📦', name: 'حدّث المخزون', title: 'حدّث مخزونك 📦', body: 'راجع المقاسات والكميات المتاحة عشان ما تستلمش طلب على قطعة خلصت.' },
    { id: 'photos', icon: '📸', name: 'صور أحسن', title: 'الصور بتبيع 📸', body: 'ضيف صور واضحة من أكتر من زاوية للمنتجات، الطلبات بتزيد معاها.' },
    { id: 'feature', icon: '✨', name: 'ميزة جديدة', title: 'ميزة جديدة في لوحة المحل ✨', body: 'فيه ميزة جديدة في لوحة المحل. افتح التطبيق وجرّبها.' },
    { id: 'offers', icon: '🏷️', name: 'اعمل عرض', title: 'اعمل عرض النهاردة 🏷️', body: 'العروض بتزوّد المبيعات. افتح «العروض الذكية» واعمل خصم على أكتر منتج بيتباع.' },
    { id: 'hours', icon: '🕒', name: 'مواعيد العمل', title: 'راجع مواعيد عملك 🕒', body: 'تأكد إن مواعيد المحل صح عشان العملاء يعرفوا امتى تردّ.' },
  ],
  orderCustomer: [
    { id: 'way', icon: '🚚', name: 'طلبك في الطريق', title: 'طلبك في الطريق 🚚', body: 'طلب {number} خرج للتوصيل. جهّز الفلوس لو الدفع عند الاستلام.' },
    { id: 'call', icon: '📞', name: 'هنكلمك', title: 'هنتصل بيك بخصوص طلبك', body: 'محتاجين نكلمك بخصوص طلب {number}. رد على مكالمتنا لو سمحت.' },
    { id: 'address', icon: '📍', name: 'أكّد العنوان', title: 'أكّد عنوانك 📍', body: 'من فضلك راجع عنوان التوصيل لطلب {number} ورد علينا لو فيه تعديل.' },
    { id: 'delay', icon: '⏳', name: 'تأخير بسيط', title: 'طلبك اتأخر شوية ⏳', body: 'آسفين، طلب {number} اتأخر شوية وبنتابعه لحد ما يوصلك.' },
    { id: 'price', icon: '💰', name: 'سعر الشحن جاهز', title: 'سعر الشحن جاهز', body: 'سعر توصيل طلب {number} اتحدد. افتح الطلب وأكّده.' },
    { id: 'thanks', icon: '💙', name: 'شكرًا', title: 'شكرًا لطلبك 💙', body: 'شكرًا إنك اشتريت من Twist. لو في أي ملاحظة على الطلب {number} احنا موجودين.' },
  ],
  orderStore: [
    { id: 'confirm', icon: '⏰', name: 'أكّد الطلب', title: 'طلب {number} مستني تأكيدك ⏰', body: 'العميل مستني. أكّد الطلب أو قولنا لو القطعة مش متاحة.' },
    { id: 'prepare', icon: '📦', name: 'جهّز الطلب', title: 'جهّز طلب {number} 📦', body: 'المندوب جاي ياخد الطلب. جهّزه وغلّفه.' },
    { id: 'customer', icon: '📞', name: 'العميل بيسأل', title: 'العميل بيسأل عن طلب {number}', body: 'العميل بيسأل عن الطلب. من فضلك رد عليه أو علينا في أسرع وقت.' },
    { id: 'stock', icon: '❓', name: 'القطعة متاحة؟', title: 'القطعة في طلب {number} متاحة؟', body: 'اتأكد من القطعة وقولنا لو مش موجودة عشان نتصرف.' },
  ],
};

const lastDigits = (p) => String(p || '').replace(/\D/g, '').slice(-10);

/** Who gets it: { buyers: [ids], tokens: [phones], stores: [ids], label } */
export function resolveAudience(a) {
  const type = String(a?.type || '');
  const store = Number(a?.storeId) || 0;
  const bySql = (sql, p = []) => q.all(sql, p).map((r) => r.id);
  if (type === 'customers_all') return { kind: 'customers', label: 'كل العملاء', buyers: bySql('SELECT id FROM buyers WHERE COALESCE(blocked,0)=0'), tokens: fcmAllShopperTokens(), stores: [] };
  if (type === 'customers_recent') {
    const buyers = bySql("SELECT DISTINCT buyer_id AS id FROM orders WHERE buyer_id IS NOT NULL AND status<>'cancelled' AND created_at >= datetime('now','-30 days')");
    return { kind: 'customers', label: 'عملاء اشتروا آخر ٣٠ يوم', buyers, tokens: fcmTokensForBuyers(buyers), stores: [] };
  }
  if (type === 'customers_inactive') {
    const buyers = bySql("SELECT buyer_id AS id FROM orders WHERE buyer_id IS NOT NULL GROUP BY buyer_id HAVING MAX(created_at) < datetime('now','-30 days')");
    return { kind: 'customers', label: 'عملاء اختفوا أكتر من ٣٠ يوم', buyers, tokens: fcmTokensForBuyers(buyers), stores: [] };
  }
  if (type === 'followers') {
    if (!store) throw new AppError(422, 'validation_failed', 'اختار المحل.', { storeId: 'required' });
    const buyers = bySql('SELECT buyer_id AS id FROM buyer_follows WHERE store_id=?', [store]);
    const name = q.val('SELECT name_ar FROM stores WHERE id=?', [store]) || '';
    return { kind: 'customers', label: `متابعين ${name}`, buyers, tokens: fcmTokensForBuyers(buyers), stores: [] };
  }
  if (type === 'customer') {
    const d = lastDigits(a.phone);
    if (d.length < 8) throw new AppError(422, 'validation_failed', 'اكتب رقم تليفون العميل.', { phone: 'required' });
    const buyers = bySql("SELECT id FROM buyers WHERE REPLACE(REPLACE(phone,' ',''),'+','') LIKE ?", [`%${d}`]);
    const guest = q.get("SELECT track_token, customer_name FROM orders WHERE REPLACE(REPLACE(phone,' ',''),'+','') LIKE ? ORDER BY id DESC LIMIT 1", [`%${d}`]);
    if (!buyers.length && !guest) throw new AppError(404, 'not_found', 'مفيش عميل بالرقم ده.');
    return { kind: 'customers', label: `عميل ${a.phone}`, buyers, tokens: fcmTokensForBuyers(buyers), guestToken: buyers.length ? null : guest?.track_token, stores: [] };
  }
  if (type === 'stores_all') return { kind: 'stores', label: 'كل المحلات', buyers: [], tokens: [], stores: bySql("SELECT id FROM stores WHERE status='active'") };
  if (type === 'store') {
    if (!store) throw new AppError(422, 'validation_failed', 'اختار المحل.', { storeId: 'required' });
    const name = q.val('SELECT name_ar FROM stores WHERE id=?', [store]);
    if (!name) throw new AppError(404, 'not_found', 'المحل مش موجود.');
    return { kind: 'stores', label: name, buyers: [], tokens: [], stores: [store] };
  }
  throw new AppError(422, 'validation_failed', 'اختار هتبعت لمين.', { audience: 'invalid' });
}

export function estimate(a) {
  const r = resolveAudience(a);
  return { label: r.label, kind: r.kind, accounts: r.buyers.length, phones: r.tokens.length, stores: r.stores.length, storePhones: fcmStoreDeviceCount(r.stores), guest: !!r.guestToken };
}

const BULK = new Set(['customers_all', 'customers_recent', 'customers_inactive', 'followers', 'stores_all']);

export function broadcast(a, { title, body, url }, { confirm = false } = {}) {
  title = String(title || '').trim(); body = String(body || '').trim();
  if (title.length < 2 || title.length > 65) throw new AppError(422, 'validation_failed', 'العنوان من ٢ لـ ٦٥ حرف.', { title: 'length' });
  if (body.length < 2 || body.length > 220) throw new AppError(422, 'validation_failed', 'الرسالة من ٢ لـ ٢٢٠ حرف.', { body: 'length' });
  const r = resolveAudience(a);
  const type = String(a.type);
  const bulk = BULK.has(type) && (r.buyers.length + r.stores.length > 1 || type === 'customers_all');
  if (bulk && !confirm) throw new AppError(422, 'confirm_required', `ده هيتبعت لـ ${r.label}. أكّد الإرسال.`, { confirm: 'required' });
  if (BULK.has(type)) {
    const recent = q.get("SELECT created_at FROM admin_broadcasts WHERE audience=? AND created_at >= datetime('now','-5 minutes') ORDER BY id DESC LIMIT 1", [type]);
    if (recent) throw new AppError(429, 'rate_limited', 'اتبعت إشعار لنفس الجمهور من أقل من ٥ دقايق. استنى شوية عشان ما تزعجش العملاء.');
  }
  let devices = 0;
  if (r.kind === 'customers') {
    const link = url || '/account';
    for (const id of r.buyers) notifyBuyer(id, { kind: 'announce', title, body, url: link }, { fcm: false }); // in-app list + browser push
    devices = fcmSend(r.tokens, { title, body, url: link, tag: 'announce' }, 'customer'); // the phone app, once per phone
    if (r.guestToken) { notifyOrderFcm(r.guestToken, { title, body, url: link, tag: 'announce' }); notifyOrderDevices(r.guestToken, { title, body, url: link, tag: 'announce' }); }
  } else {
    for (const id of r.stores) notifyStore(id, { title, body, url: url || '/dashboard', tag: 'announce' });
  }
  q.run('INSERT INTO admin_broadcasts (audience, label, title, body, url, buyers, devices, stores) VALUES (?,?,?,?,?,?,?,?)', [type, r.label, title, body, url || '', r.buyers.length, devices, r.stores.length]);
  return { ok: true, label: r.label, accounts: r.buyers.length, phones: devices, stores: r.stores.length };
}

export const history = () => q.all('SELECT id, audience, label, title, body, buyers, devices, stores, created_at AS createdAt FROM admin_broadcasts ORDER BY id DESC LIMIT 60');

/** One order: tell the customer, the shop, or both (orders page, deliveries page). */
export function notifyOrder(orderId, { to = 'customer', title, body }) {
  const o = q.get('SELECT o.id, o.number, o.buyer_id, o.track_token, o.store_id FROM orders o WHERE o.id=?', [orderId]);
  if (!o) throw new AppError(404, 'not_found', 'الطلب مش موجود.');
  const fill = (t) => String(t || '').replaceAll('{number}', o.number).trim();
  title = fill(title); body = fill(body);
  if (title.length < 2 || title.length > 80) throw new AppError(422, 'validation_failed', 'العنوان من ٢ لـ ٨٠ حرف.', { title: 'length' });
  if (body.length < 2 || body.length > 240) throw new AppError(422, 'validation_failed', 'الرسالة من ٢ لـ ٢٤٠ حرف.', { body: 'length' });
  const sent = { customer: false, store: false };
  if (to === 'customer' || to === 'both') {
    const url = `/track/${o.track_token}`;
    if (o.buyer_id) notifyBuyer(o.buyer_id, { kind: 'order', title, body, url });
    else { notifyOrderFcm(o.track_token, { title, body, url, tag: `order-${o.number}` }); notifyOrderDevices(o.track_token, { title, body, url, tag: `order-${o.number}` }); }
    sent.customer = true;
  }
  if (to === 'store' || to === 'both') {
    notifyStore(o.store_id, { title, body, url: `/dashboard/orders/${o.id}`, tag: `order-${o.id}` });
    sent.store = true;
  }
  q.run('INSERT INTO admin_broadcasts (audience, label, title, body, url, buyers, devices, stores) VALUES (?,?,?,?,?,?,?,?)', [`order:${o.id}`, `طلب ${o.number} · ${to === 'both' ? 'العميل والمحل' : to === 'store' ? 'المحل' : 'العميل'}`, title, body, '', sent.customer ? 1 : 0, 0, sent.store ? 1 : 0]);
  return { ok: true, ...sent };
}
