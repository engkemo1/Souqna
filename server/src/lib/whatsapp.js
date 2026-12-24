/**
 * New-order alert to the store's WhatsApp number via the WhatsApp Cloud API.
 * Business-initiated messages must use an approved template (config.wa.template).
 * Template body variables, in order:
 *   {{1}} store name  {{2}} order number  {{3}} customer name  {{4}} phone
 *   {{5}} address     {{6}} total (EGP)   {{7}} items summary
 * Failures never break checkout: they are logged and the order is still saved.
 */
import { config } from '../config.js';
import { q } from '../db/index.js';
import { fetchWithRetry } from './http-client.js';
import { notifyAdminFcm } from './fcm.js';

/** 01012345678 -> 201012345678 */
export function toWaNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('20')) return digits;
  return `20${digits.replace(/^0/, '')}`;
}

/** Runtime overrides saved from the admin screen (app_settings wa_*) win over the .env values. */
const WA_KEYS = { wa_token: 'token', wa_phone_id: 'phoneId', wa_template: 'template', wa_customer_template: 'customerTemplate', wa_platform_template: 'platformTemplate', wa_service_template: 'serviceTemplate', wa_alert_template: 'alertTemplate', wa_sourcing_template: 'sourcingTemplate', wa_owner_btn_template: 'ownerBtnTemplate', wa_customer_btn_template: 'customerBtnTemplate', wa_auth_template: 'authTemplate', wa_lang: 'lang' };
export function applyWaSettings() {
  try {
    for (const r of q.all("SELECT key, value FROM app_settings WHERE key LIKE 'wa\\_%' ESCAPE '\\'")) {
      const k = WA_KEYS[r.key]; if (k && String(r.value || '').trim()) config.wa[k] = String(r.value).trim();
    }
  } catch { /* table not ready yet: .env values stay */ }
}
applyWaSettings();
export function saveWaSettings(b) {
  const put = (k, v) => q.run('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, String(v).trim()]);
  const map = { token: 'wa_token', phoneId: 'wa_phone_id', template: 'wa_template', customerTemplate: 'wa_customer_template', platformTemplate: 'wa_platform_template', serviceTemplate: 'wa_service_template', alertTemplate: 'wa_alert_template', sourcingTemplate: 'wa_sourcing_template', ownerBtnTemplate: 'wa_owner_btn_template', customerBtnTemplate: 'wa_customer_btn_template', authTemplate: 'wa_auth_template', lang: 'wa_lang' };
  for (const [k, key] of Object.entries(map)) if (typeof b[k] === 'string' && (k !== 'token' || b[k].trim())) put(key, b[k]);
  applyWaSettings();
}
export function waSettingsView() {
  const w = config.wa;
  return { configured: isWhatsAppConfigured(), tokenSet: !!w.token, tokenHint: w.token ? `…${w.token.slice(-4)}` : '', phoneId: w.phoneId, template: w.template, customerTemplate: w.customerTemplate, platformTemplate: w.platformTemplate, serviceTemplate: w.serviceTemplate, alertTemplate: w.alertTemplate, sourcingTemplate: w.sourcingTemplate || '', ownerBtnTemplate: w.ownerBtnTemplate || '', customerBtnTemplate: w.customerBtnTemplate || '', authTemplate: w.authTemplate || '', lang: w.lang, platformWa: config.platformWa };
}
/**
 * Admin "test send": uses the customer template (the real one the site sends) with sample values,
 * so it proves token + phone id + template all work. Meta only lets hello_world go out from its
 * public test number, so it is used only when no customer template is set.
 */
export async function sendWaTest(rawTo, opts = {}) {
  const to = toWaNumber(rawTo); if (!to) throw new Error('رقم غير صالح');
  if (!isWhatsAppConfigured()) throw new Error('التوكن أو Phone ID مش مضبوطين');
  const name = String(opts.template || '').trim() || config.wa.customerTemplate;
  let template;
  if (name) {
    const n = Number.isInteger(opts.vars) ? Math.min(Math.max(opts.vars, 0), 10) : 4;
    const sample = ['عميلنا', 'TEST-1', 'ده اختبار من لوحة الأدمن، تقدر تتجاهله', config.siteUrl];
    const parameters = Array.from({ length: n }, (_, i) => ({ type: 'text', text: sample[i] || `تجربة ${i + 1}` }));
    template = { name, language: { code: config.wa.lang }, components: n ? [{ type: 'body', parameters }] : [] };
  } else template = { name: 'hello_world', language: { code: 'en_US' } };
  const res = await fetchWithRetry(
    `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template }),
    },
    { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
  );
  const txt = await res.text().catch(() => '');
  if (!res.ok) throw new Error(`Meta ${res.status}: ${txt.slice(0, 300)}`);
  return { sent: true, to, template: template.name };
}

export function isWhatsAppConfigured() {
  return Boolean(config.wa.token && config.wa.phoneId);
}

/** Buttons of the store-owner template: 4 quick replies (confirm / can't / how / open the order); «open» is answered with the dashboard link. Order must match the template in Meta. */
const qr = (i, payload) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload }] });
const ownerButtons = (orderId) => [qr(0, `ord:confirm:${orderId}`), qr(1, `ord:nope:${orderId}`), qr(2, `ord:help:${orderId}`), qr(3, `ord:open:${orderId}`)];
const customerButtons = (orderId) => [qr(0, `cust:track:${orderId}`), qr(1, `cust:address:${orderId}`), qr(2, `cust:cancel:${orderId}`), qr(3, `cust:store:${orderId}`)];

export async function sendNewOrderAlert(store, orderId, toOverride) {
  const to = toWaNumber(toOverride || store.whatsapp);
  if (!to) return { skipped: 'no_store_whatsapp' };
  if (!isWhatsAppConfigured()) return { skipped: 'not_configured' };

  const o = q.get('SELECT * FROM orders WHERE id=?', [orderId]);
  const items = q.all('SELECT name_ar, qty FROM order_items WHERE order_id=?', [orderId]);
  const summary = items.map((i) => `${i.qty}x ${i.name_ar}`).join('، ').slice(0, 300) || '-';
  const address = [o.address, o.city, o.governorate].filter(Boolean).join('، ').slice(0, 300);
  const params = [store.name_ar, o.number, o.customer_name, o.phone, address, String(o.total), summary]
    .map((text) => ({ type: 'text', text: String(text || '-').slice(0, 1000) }));

  const res = await fetchWithRetry(
    `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: { name: config.wa.ownerBtnTemplate || config.wa.template, language: { code: config.wa.lang }, components: [{ type: 'body', parameters: params }, ...(config.wa.ownerBtnTemplate ? ownerButtons(orderId) : [])] },
      }),
    },
    { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`whatsapp ${res.status}: ${detail.slice(0, 300)}`);
  }
  return { sent: true, to };
}

/**
 * "Twist must deliver this order" alert to the platform team number (config.platformWa).
 * Template variables: {{1}} store {{2}} order no. {{3}} store phone {{4}} store address
 *                     {{5}} customer {{6}} customer phone {{7}} customer address {{8}} cash to collect (EGP)
 */
export async function sendPlatformDeliveryAlert(orderId) {
  if (!isWhatsAppConfigured()) return { skipped: 'not_configured' };
  const o = q.get('SELECT o.*, s.name_ar AS store_name, s.phone AS store_phone, s.address_ar AS store_address FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.id=?', [orderId]);
  if (!o) return { skipped: 'no_order' };
  const customerAddr = [o.address, o.city, o.governorate].filter(Boolean).join('، ');
  const params = [o.store_name, o.number, o.store_phone, o.store_address, o.customer_name, o.phone, customerAddr, String(o.total)]
    .map((text) => ({ type: 'text', text: String(text || '-').slice(0, 300) }));
  const res = await fetchWithRetry(
    `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: config.platformWa, type: 'template',
        template: { name: config.wa.platformTemplate, language: { code: config.wa.lang }, components: [{ type: 'body', parameters: params }] } }),
    },
    { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
  );
  if (!res.ok) throw new Error(`whatsapp ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  return { sent: true, to: config.platformWa };
}

/** Fire-and-forget wrapper: never blocks or breaks the request. */
export function notifyPlatformDelivery(orderId, number) {
  notifyAdminFcm({ title: 'طلب توصيل جديد من Twist 🚚', body: `طلب رقم ${number} خرج من المحل وجاهز يتوصّل. افتح الطلب وحدد المندوب.`, url: `/admin/orders/${orderId}`, tag: `a-delivery-${orderId}` });
  sendPlatformDeliveryAlert(orderId)
    .then((r) => console.log(r.sent ? `[whatsapp] delivery request ${number} → team` : `[whatsapp] delivery request ${number} skipped: ${r.skipped}`))
    .catch((e) => console.error(`[whatsapp] delivery request ${number} failed: ${e.message}`));
}

/**
 * "A store asked for a service (professional photography)" alert to the platform team.
 * Template variables: {{1}} store {{2}} plan {{3}} items {{4}} preferred date {{5}} phone {{6}} notes
 */
export async function sendPlatformServiceAlert(requestId) {
  if (!isWhatsAppConfigured()) return { skipped: 'not_configured' };
  const r = q.get('SELECT r.*, s.name_ar AS store_name, s.phone AS store_phone FROM service_requests r JOIN stores s ON s.id=r.store_id WHERE r.id=?', [requestId]);
  if (!r) return { skipped: 'no_request' };
  const planLabel = r.type === 'design_banner' ? 'تصميم بنر' : r.type === 'design_cover' ? 'تصميم غلاف' : r.plan === 'monthly' ? 'اشتراك شهري' : 'مرة واحدة';
  const params = [r.store_name, planLabel, r.items_count ? String(r.items_count) : '-', r.preferred_date || 'أي وقت', r.phone || r.store_phone, r.notes || '-']
    .map((text) => ({ type: 'text', text: String(text || '-').slice(0, 300) }));
  const res = await fetchWithRetry(
    `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: config.platformWa, type: 'template',
        template: { name: config.wa.serviceTemplate, language: { code: config.wa.lang }, components: [{ type: 'body', parameters: params }] } }),
    },
    { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
  );
  if (!res.ok) throw new Error(`whatsapp ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  return { sent: true, to: config.platformWa };
}
export function notifyPlatformService(requestId) {
  notifyAdminFcm({ title: 'محل طلب خدمة من Twist 🛎️', body: 'فيه طلب خدمة جديد (تصوير أو تصميم) مستني ردك في قسم الخدمات.', url: '/admin/services', tag: `a-service-${requestId}` });
  sendPlatformServiceAlert(requestId)
    .then((r) => console.log(r.sent ? `[whatsapp] service request ${requestId} → team` : `[whatsapp] service request ${requestId} skipped: ${r.skipped}`))
    .catch((e) => console.error(`[whatsapp] service request ${requestId} failed: ${e.message}`));
}

/** Short team alert (new store, new section request). Needs an approved one-variable template named in WA_ALERT_TEMPLATE; skipped otherwise. */
export async function sendPlatformAlert(text) {
  if (!isWhatsAppConfigured() || !config.wa.alertTemplate) return { skipped: 'not_configured' };
  const res = await fetchWithRetry(
    `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: config.platformWa, type: 'template',
        template: { name: config.wa.alertTemplate, language: { code: config.wa.lang }, components: [{ type: 'body', parameters: [{ type: 'text', text: String(text).replace(/\s+/g, ' ').slice(0, 300) }] }] } }),
    },
    { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
  );
  if (!res.ok) throw new Error(`whatsapp ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  return { sent: true, to: config.platformWa };
}
/** True when «اسأل المحلات» can be sent by the system itself (token + phone id + an approved sourcing template are set). */
export const sourcingAskReady = () => isWhatsAppConfigured() && Boolean(config.wa.sourcingTemplate);
/**
 * «عندنا طلب من عميل، متاح عندكم؟» to ONE shop, sent by the platform's WhatsApp Business number (no budget, no customer data).
 * Needs an approved template named in WA_SOURCING_TEMPLATE: header = IMAGE, body = {{1}} shop name, {{2}} product, {{3}} details. Throws on failure.
 */
export async function sendSourcingAsk({ phone, storeName, title, details, imageUrl }) {
  const to = toWaNumber(phone);
  if (!to) throw new Error('رقم المحل غير صالح');
  if (!sourcingAskReady()) throw new Error('قالب واتساب لطلبات من برّه مش مضبوط (WA_SOURCING_TEMPLATE)');
  const t = (v, n) => String(v || '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, n) || '-';
  const res = await fetchWithRetry(
    `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: { name: config.wa.sourcingTemplate, language: { code: config.wa.lang }, components: [
        { type: 'header', parameters: [{ type: 'image', image: { link: imageUrl } }] },
        { type: 'body', parameters: [t(storeName, 60), t(title, 120), t(details, 300)].map((text) => ({ type: 'text', text })) },
      ] } }),
    },
    { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
  );
  if (!res.ok) throw new Error(`whatsapp ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  return { sent: true };
}
/** True when this kind of template message is switched off (WA_MUTE) to save Meta's per-message cost. */
export const waMuted = (kind) => Boolean(kind) && String(config.wa.mute || '').split(',').map((x) => x.trim()).includes(kind);
export function notifyPlatformAlert(text, { push = true, url = '/admin', wa = true } = {}) {
  // The admin phone app gets every team alert too (first line = title, the rest = body)
  // push:false = the caller already sent its own (deep-linked) phone push for the same event, so the admin phone is not told twice
  const [first, ...rest] = String(text || '').split('\n');
  if (push) notifyAdminFcm({ title: first.slice(0, 80) || 'تنبيه Twist', body: (rest.join(' ') || first).slice(0, 300), url, tag: 'admin-alert' });
  if (!wa) return;
  sendPlatformAlert(text).catch((e) => console.error(`[whatsapp] team alert failed: ${e.message}`));
}

/**
 * Order update to a customer who ordered without an account (signed-in shoppers get an in-app/push notice instead).
 * Needs an approved template named in WA_CUSTOMER_TEMPLATE; does nothing until it is set. Never throws.
 */
export function notifyGuestOrderWhatsApp({ phone, name, number, text, token, orderId, kind }) {
  try {
    if (waMuted(kind)) return;
    if (!isWhatsAppConfigured() || !config.wa.customerTemplate) return;
    const to = toWaNumber(phone);
    if (!to) return;
    const params = [name || 'عميلنا', number, text, `${config.siteUrl}/track/${token}`].map((v) => ({ type: 'text', text: String(v || '-').replace(/\s+/g, ' ').slice(0, 900) }));
    fetchWithRetry(
      `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: { name: (orderId && config.wa.customerBtnTemplate) || config.wa.customerTemplate, language: { code: config.wa.lang }, components: [{ type: 'body', parameters: params }, ...(orderId && config.wa.customerBtnTemplate ? customerButtons(orderId) : [])] } }),
      },
      { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
    ).then(async (res) => { if (!res.ok) console.error(`[whatsapp] customer update ${number} failed: ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`); })
      .catch((e) => console.error(`[whatsapp] customer update ${number} failed: ${e.message}`));
  } catch (e) { console.error(`[whatsapp] customer update failed: ${e.message}`); }
}

/** True when a customer order message will really be sent (token + phone id + customer template all set). */
export const customerWaReady = () => isWhatsAppConfigured() && Boolean(config.wa.customerTemplate);

/** Order received → the customer (account or guest) gets a WhatsApp saying the store will confirm it. Needs WA_CUSTOMER_TEMPLATE; never throws. */
export function notifyCustomerOrderPlaced({ phone, name, number, token, orderId }) {
  notifyGuestOrderWhatsApp({ phone, name, number, token, orderId, text: 'وصلنا طلبك وبانتظار تأكيد المحل. هنبلغك أول ما يتأكد' });
}

/**
 * Admin test: sends the REAL customer message of an existing order to a number the admin chooses.
 * With the buttons template set, its buttons act on that order, so use a test order. Throws on Meta errors.
 */
export async function sendCustomerOrderTest(orderId, rawTo) {
  const to = toWaNumber(rawTo); if (!to) throw new Error('رقم غير صالح');
  if (!isWhatsAppConfigured()) throw new Error('التوكن أو Phone ID مش مضبوطين');
  if (!config.wa.customerTemplate) throw new Error('قالب العميل مش متحدد');
  const o = q.get('SELECT id, number, customer_name, track_token FROM orders WHERE id=?', [orderId]);
  if (!o) throw new Error('الأوردر مش موجود');
  const params = [o.customer_name || 'عميلنا', o.number, 'وصلنا طلبك وبانتظار تأكيد المحل. هنبلغك أول ما يتأكد', `${config.siteUrl}/track/${o.track_token || ''}`].map((v) => ({ type: 'text', text: String(v || '-').replace(/\s+/g, ' ').slice(0, 900) }));
  const res = await fetchWithRetry(
    `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: { name: config.wa.customerBtnTemplate || config.wa.customerTemplate, language: { code: config.wa.lang }, components: [{ type: 'body', parameters: params }, ...(config.wa.customerBtnTemplate ? customerButtons(o.id) : [])] } }),
    },
    { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
  );
  if (!res.ok) throw new Error(`Meta ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  return { sent: true, to, order: o.number };
}

/** Cart-recovery templates the admin can send from the company number (each message is billed by Meta, so it only goes out on an explicit tap). */
const cartName = (style) => ({ calm: config.wa.cartCalm, gift: config.wa.cartGift, urgent: config.wa.cartUrgent })[style] || '';
export const cartWaStyles = () => ({ calm: Boolean(cartName('calm')), gift: Boolean(cartName('gift')), urgent: Boolean(cartName('urgent')) });
export const cartWaReady = () => isWhatsAppConfigured() && Object.values(cartWaStyles()).some(Boolean);
/**
 * calm: {{1}} name, {{2}} items, {{3}} total. gift/urgent: {{1}} name, {{2}} items, {{3}} discount, {{4}} code, {{5}} days. Throws on failure.
 */
export async function sendCartTemplate({ phone, style, name, items, total, discount, code, days }) {
  const to = toWaNumber(phone);
  if (!to) throw new Error('مفيش رقم صالح للزائر');
  const tpl = cartName(style);
  if (!isWhatsAppConfigured() || !tpl) throw new Error('قالب الواتساب ده مش متفعّل (WA_CART_CALM / WA_CART_GIFT / WA_CART_URGENT)');
  const t = (v, n, d = '-') => String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, n) || d;
  const first = t(name, 30, 'يا فندم').split(' ')[0];
  const vars = style === 'calm'
    ? [first, t(items, 160, 'منتجاتك'), `${Math.round(Number(total) || 0)} ج.م`]
    : [first, t(items, 160, 'منتجاتك'), t(discount, 40), t(code, 20), String(days || 3)];
  const res = await fetchWithRetry(
    `${config.wa.apiBase}/${config.wa.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: { name: tpl, language: { code: config.wa.lang }, components: [{ type: 'body', parameters: vars.map((text) => ({ type: 'text', text })) }] } }),
    },
    { timeoutMs: 10_000, retries: 0, circuitKey: 'meta-whatsapp' },
  );
  if (!res.ok) throw new Error(`whatsapp ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  return { sent: true };
}
