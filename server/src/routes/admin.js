import { encodeDepartments, DEPT_SLUG_RE, decodeDepartments, ORDER_STATUSES, PROFILES, normalizeAttrDefs } from '@souqna/shared';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import crypto from 'node:crypto';
import { q, tx, insert, update, db } from '../db/index.js';
import { addAlias } from '../lib/category-aliases.js';
import { signToken, hashPassword, readCookie, revokeUserSessions } from '../lib/auth.js';
import { checkRateLimit, recordRateLimitHit, clearRateLimit } from '../lib/rate-limit.js';
import { slugify, latinSlug } from '../lib/util.js';
import { config } from '../config.js';
import { h, AppError, badRequest } from '../lib/errors.js';
import { isOptedOut } from '../lib/optout.js';
import { listDepartments, assertDepartments, ensureDeptCategories, deptAncestors, PENDING_RE } from '../lib/departments.js';
import { notifyStore } from '../lib/push.js';
import ownerRoutes from './owner.js';
import { purgeMediaFiles, serializeMedia, mediaMap } from '../lib/media.js';
import { recomputeRatings } from '../lib/reviews.js';
import { requestProductReviews } from '../lib/engage.js';
import { nowIso } from '../lib/util.js';
import { visualStatus, saveVisualSettings, triggerReindex } from '../lib/visual.js';
import { unmetDemand, demandTotals, demandForOwnersEnabled, setDemandForOwners } from '../lib/visual-demand.js';
import { testProvider, stylistStatus, saveStylistSettings, providerReady, stylistTrainingSettings, saveStylistTrainingGuidance, addStylistTrainingExample, deleteStylistTrainingExample, addStylistTrainingLesson, deleteStylistTrainingLesson, approveStylistTrainingLesson, stylistFeedback, deleteStylistFeedback, teachFromStylistFeedback, lookOfDayAdminSettings, saveLookOfDayAdminSettings, searchLookOfDayProducts, generateLookOfDayProposal, approveLookOfDayProposal, discardLookOfDayProposal, modaLabSettings, saveModaLabScenario, deleteModaLabScenario, runModaLabScenario, runAllModaLabScenarios, kbStatus, kbDownload, saveKb, resetKb } from '../lib/stylist.js';
import { llmChain } from '../lib/stylist.js';
import { geminiUsage, saveGeminiLimit } from '../lib/ai-usage.js';
import { adminModaPrompts, saveModaPrompts, resetModaPrompts, suggestPrompts } from '../lib/modaPrompts.js';
import { saveAsset, assignAsset, unassign, deleteAsset, bulkUpload, libraryStatus, listAssets, duplicatesReport, checkLinks, serializeAsset } from '../lib/image-assets.js';
import { generationStatus, requestCandidate, listCandidates, candidateRow, approveCandidate, rejectCandidate, defaultPrompt, eligibleSections, createBatch, startBatch, pauseBatch, cancelBatch, retryFailed, batchStatus, listBatches } from '../lib/image-gen.js';
import { saveDeptImage, removeDeptImage, saveStylistAvatar, saveHomepageAdImage, saveLookOfDayImage, recutLookImage } from '../lib/deptImage.js';
import { notifyBuyer, notifyOrderStatus, adminBuyersList, adminBuyerDetail, adminCustomersList, adminCustomerDetail, setCustomerFlag, setBuyerBlocked, isPhoneBlocked } from '../lib/buyers.js';
import { serializeStore } from '../lib/serialize.js';
import { trafficStats } from '../lib/traffic.js';
import { visitorsList, visitorsStats, visitorDetail } from '../lib/journeys.js';
import { insights as journeyInsights, liveFeed, visitByOrder, abandonedCarts, recoveryStats } from '../lib/journey-insights.js';
import { alertsView, markAlertsSeen } from '../lib/journey-alerts.js';
import { sendOffer } from '../lib/journey-offers.js';
import { extras as journeyExtras, autoSettings, saveAutoSettings, sweepAuto } from '../lib/journey-extras.js';
import { CRM_STATUS, saveCrm } from '../lib/visitor-crm.js';
import { silentVisitors, messageSilent, SEGMENTS as SILENT_SEGMENTS } from '../lib/site-messages.js';
import { auditMiddleware } from '../lib/insights.js';
import adminStaffRoutes, { staffLogin } from './admin-staff.js';
import { isStaffToken, verifyStaffToken, denyReason } from '../lib/admin-staff.js';
import insightsRoutes from './admin-insights.js';
import { commissionSettings, saveCommissionSettings, commissionReport, payoutState, markShopPaid } from '../lib/commission.js';
import featuredRoutes from './admin-featured.js';
import adminProductsRoutes, { countProductsWithIssues } from './admin-products.js';
import lookReviewRoutes from './admin-looks.js';
import adminOrdersRoutes from './admin-orders.js';
import { guardMap, recordReason } from '../lib/order-guard.js';
import { assertNoOpenSwap, closeSwapsOnCancel, openSwaps, swapBlocked } from '../lib/order-swap.js';
import { staffOfDeletedStore } from '../lib/store-staff.js';
import adminPushRoutes from './admin-push.js';
import adminNotifyRoutes from './admin-notify.js';
import adminApplicationRoutes from './admin-applications.js';
import { notifyOrderFcm } from '../lib/fcm.js';
import { notifyOrderDevices } from '../lib/buyers.js';
import adminWheelRoutes from './admin-wheel.js';
import adminGrowthRoutes from './admin-growth.js';
import { verifyTotp } from '../lib/totp.js';
import { getObservabilityMetrics, formatPrometheusMetrics } from '../lib/logger.js';
import { listJobStatuses } from '../lib/job-runner.js';
import { snapshotDb, runBackup, lastBackup, runOffsiteBackup, lastOffsite } from '../lib/backup.js';
import { offsiteEnabled, r2Enabled } from '../lib/r2.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { waUsage, saveWaRates } from '../lib/wa-cost.js';
import { quotaView, setQuota } from '../lib/wa-quota.js';
import { listCampaigns, getCampaign, saveCampaign, setCampaignStatus, deleteCampaign, estimate as estimateCampaign, campaignReport, THEMES as CAMPAIGN_THEMES } from '../lib/sale-campaigns.js';
import { isWhatsAppConfigured, sourcingAskReady, sendSourcingAsk, notifyPlatformDelivery, saveWaSettings, waSettingsView, sendWaTest, sendNewOrderAlert, sendCustomerOrderTest, cartWaReady, cartWaStyles, sendCartTemplate } from '../lib/whatsapp.js';
import { mountCashierAdmin } from './admin-cashier.js';
import { adminStoryStores, setStoriesAllowed, setAllStoriesAllowed, adminActiveStories, adminRemoveStory, addPlatformStory, searchStoryProducts, PLATFORM_MAX_ACTIVE, PLATFORM_HOURS } from '../lib/stories.js';
import { saveStoryImage, saveStoryVideo, looksLikeVideo, deleteStoryVideo, HQ_VIDEO_MAX_SECONDS, HQ_VIDEO_MAX_BYTES } from '../lib/story-video.js';
import { cashierAccess } from '../lib/cashier-access.js';
import { settleTry, tryInfoFor } from '../lib/try-sizes.js';
import { clearMicroCache } from '../lib/micro-cache.js';
import { CASHIER_SYSTEMS, CASHIER_IDS, CASHIER_LINK_STATUSES } from '../lib/cashier-catalog.js';
import { getPlatformFreeShipping, savePlatformFreeShipping, deliveryFeeForDistance, getDeliveryPricing, saveDeliveryPricing, getMultiStoreRule, saveMultiStoreRule, getZonePolicy, saveZonePolicy, zoneKey } from '../lib/deliveryRates.js';

function makeSetupLink(req, uid) {
  const token = crypto.randomBytes(24).toString('base64url');
  const expires = new Date(Date.now() + 7 * 864e5).toISOString();
  update('users', uid, { setup_token_hash: crypto.createHash('sha256').update(token).digest('hex'), setup_expires: expires });
  return { url: `${req.protocol}://${req.get('host')}/setup/${token}`, expires };
}

/** Platform-admin API. Every request must carry the x-admin-key header (env ADMIN_KEY). */
const r = Router();

const SESSION_MS = 4 * 3600e3;
const sign = (exp) => crypto.createHmac('sha256', `${config.jwtSecret}|${config.adminKey}|${config.adminTotpSecret}`).update(`admin-session:${exp}`).digest('base64url');
const makeSession = () => { const exp = Date.now() + SESSION_MS; return `${exp}.${sign(exp)}`; };
const validSession = (tok) => {
  const [exp, mac] = String(tok || '').split('.');
  if (!exp || !mac || !(Number(exp) > Date.now())) return false;
  const a = Buffer.from(mac), b = Buffer.from(sign(exp));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const sameKey = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const logAdminAuthEvent = (req, status, note) => {
  try {
    db.prepare('INSERT INTO admin_audit (method, path, status, fields) VALUES (?, ?, ?, ?)').run(
      req.method,
      String(req.originalUrl || req.path).replace(/^\/api\/admin/, '').split('?')[0].slice(0, 200) || '/',
      status,
      note,
    );
  } catch { /* ignore audit write errors */ }
};

// an admin change must show up on the public pages at once, not after the 15 s response memo expires
r.use((req, res, next) => { if (req.method !== 'GET') res.on('finish', () => { if (res.statusCode < 400) clearMicroCache(); }); next(); });

r.use((req, _res, next) => {
  if (!config.adminKey) return next(new AppError(503, 'admin_disabled', 'ADMIN_KEY is not set on the server.'));
  if (config.env === 'production' && !config.adminTotpSecret && process.env.ADMIN_TOTP_OPTIONAL !== '1') {
    return next(new AppError(503, 'admin_totp_required', 'ADMIN_TOTP_SECRET is required in production.'));
  }
  const allowedIps = (process.env.ADMIN_ALLOWED_IPS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowedIps.length > 0 && !allowedIps.includes(req.ip)) {
    logAdminAuthEvent(req, 403, `ip_blocked:${req.ip}`);
    return next(new AppError(403, 'ip_not_allowed', 'Access from this IP address is not allowed.'));
  }
  // Staff accounts: the token rides in x-admin-key, so it is checked here instead of the owner key (no authenticator step: they sign in with a password).
  if (req.method === 'POST' && req.path === '/staff/login') return next();
  const presented = req.headers['x-admin-key'];
  if (isStaffToken(presented)) {
    const u = verifyStaffToken(presented);
    if (!u) return next(new AppError(401, 'unauthorized', 'الجلسة خلصت. سجّل دخول تاني.'));
    const why = denyReason(u, req.method, req.path);
    if (why) { logAdminAuthEvent(req, 403, `denied:${u.username}`); return next(new AppError(403, 'forbidden', why)); }
    req.adminUser = u;
    return next();
  }
  const keyBucket = `admin:key:${req.ip}`;
  try {
    checkRateLimit(keyBucket, { max: 15, windowMs: 10 * 60e3, record: false, code: 'too_many_attempts', message: 'Too many wrong keys. Wait a few minutes.' });
  } catch (err) {
    logAdminAuthEvent(req, 429, 'rate_limited_key');
    return next(err);
  }
  if (!sameKey(req.headers['x-admin-key'], config.adminKey)) {
    recordRateLimitHit(keyBucket);
    logAdminAuthEvent(req, 401, 'wrong_admin_key');
    return next(new AppError(401, 'unauthorized', 'Wrong admin key.'));
  }
  const sessionToken = req.headers['x-admin-session'] || readCookie(req, 'twist_admin_session');
  if (config.adminTotpSecret && req.path !== '/login' && !validSession(sessionToken)) {
    return next(new AppError(401, 'totp_required', 'Two-step confirmation required.'));
  }
  next();
});

/* Everything below this line is behind the admin key. Record writes in the audit log, then the insights endpoints. */
r.post('/staff/login', staffLogin);
r.use(adminStaffRoutes);
r.use(auditMiddleware);
r.use(insightsRoutes);
r.use(featuredRoutes);
r.use(adminProductsRoutes);
r.use(lookReviewRoutes);
r.use(adminOrdersRoutes);
r.use(adminPushRoutes); // admin phone app: FCM device registration
r.use(adminApplicationRoutes); // shop sign-up requests: approve / reject
r.use(adminNotifyRoutes); // notification centre: broadcasts, templates, order alerts
r.use(adminWheelRoutes);
r.use(adminGrowthRoutes);

/** Step 2 of admin sign-in. The key (checked above) + a 6-digit authenticator code → a 4-hour session proof. */
r.post('/login', h((req, res) => {
  if (!config.adminTotpSecret) {
    logAdminAuthEvent(req, 200, 'login_key_only');
    return res.json({ session: null, twoStep: false });
  }
  const { code } = z.object({ code: z.string().max(12).optional() }).parse(req.body || {});
  if (!code) throw new AppError(401, 'totp_required', 'Two-step confirmation required.');
  const totpBucket = `admin:totp:${req.ip}`;
  checkRateLimit(totpBucket, { max: 6, windowMs: 10 * 60e3, record: false, code: 'too_many_attempts', message: 'Too many wrong codes. Wait a few minutes.' });
  const lastStep = Number(q.val("SELECT value FROM app_settings WHERE key='admin_totp_last_step'") || 0);
  const step = verifyTotp(config.adminTotpSecret, code);
  if (step == null || step <= lastStep) {
    recordRateLimitHit(totpBucket);
    logAdminAuthEvent(req, 401, step == null ? 'totp_wrong_code' : 'totp_replayed_code');
    throw new AppError(401, 'bad_code', step == null ? 'Wrong code.' : 'That code was already used. Wait for the next one.');
  }
  clearRateLimit(totpBucket);
  q.run("INSERT INTO app_settings(key,value) VALUES('admin_totp_last_step',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [String(step)]);
  const session = makeSession();
  const cookieParts = [
    `twist_admin_session=${encodeURIComponent(session)}`,
    'HttpOnly',
    'Path=/api/admin',
    'SameSite=Strict',
    `Max-Age=${Math.floor(SESSION_MS / 1000)}`,
  ];
  if (config.env === 'production') cookieParts.push('Secure');
  res.append('Set-Cookie', cookieParts.join('; '));
  logAdminAuthEvent(req, 200, 'login_totp_ok');
  res.json({ session, twoStep: true });
}));

const subscriptionDateParts = (date) => String(date).split('-').map(Number);
const subscriptionToday = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};
const subscriptionAddDays = (date, days) => {
  const [y, m, d] = subscriptionDateParts(date);
  const value = new Date(Date.UTC(y, m - 1, d + days));
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
};
const subscriptionAddMonths = (date, months) => {
  const [year, month, day] = subscriptionDateParts(date);
  const monthIndex = month - 1 + months;
  const targetYear = year + Math.floor(monthIndex / 12);
  const targetMonth = ((monthIndex % 12) + 12) % 12;
  const targetDay = Math.min(day, new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate());
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
};
const subscriptionSetting = (key, fallback) => q.get('SELECT value FROM app_settings WHERE key=?', [key])?.value ?? fallback;
const subscriptionWindow = (storeId, months, kind, amount, paymentMethod, note) => {
  const today = subscriptionToday();
  const current = q.get('SELECT covered_through FROM store_subscriptions WHERE store_id=?', [storeId]);
  const start = current?.covered_through && current.covered_through >= today ? subscriptionAddDays(current.covered_through, 1) : today;
  const through = subscriptionAddDays(subscriptionAddMonths(start, months), -1);
  q.run(`INSERT INTO store_subscriptions(store_id,covered_through,updated_at) VALUES(?,?,datetime('now'))
    ON CONFLICT(store_id) DO UPDATE SET covered_through=excluded.covered_through,updated_at=excluded.updated_at`, [storeId, through]);
  insert('subscription_periods', { store_id: storeId, kind, months, amount, covered_from: start, covered_through: through, payment_method: paymentMethod, note: note || null, created_at: new Date().toISOString().slice(0, 19).replace('T', ' ') });
  return { coveredFrom: start, coveredThrough: through };
};

r.get('/subscriptions', h((_req, res) => {
  const today = subscriptionToday();
  const monthlyFee = Number(subscriptionSetting('subscription_monthly_fee', '0')) || 0;
  const reminderDays = Number(subscriptionSetting('subscription_reminder_days', '5')) || 0;
  const reminderTemplate = subscriptionSetting('subscription_reminder_template', 'أهلاً {store}، اشتراك Twist مستحق بمبلغ {amount} ج.م. موعد التجديد {due_date}.');
  const stores = q.all(`SELECT s.id,s.slug,s.name_ar,s.phone,s.whatsapp,s.status,u.name AS owner_name,
      ss.monthly_fee_override,ss.covered_through
    FROM stores s JOIN users u ON u.id=s.owner_id LEFT JOIN store_subscriptions ss ON ss.store_id=s.id
    ORDER BY s.status,s.name_ar`);
  // Keep active entitlement lookup independent from the capped admin history.
  // A busy system can have more than 500 ledger entries while an older period
  // is still the current entitlement for a store.
  const periods = q.all('SELECT id,store_id,kind,months,amount,covered_from,covered_through,payment_method,note,created_at FROM subscription_periods ORDER BY id DESC LIMIT 500');
  const activePeriods = q.all(`SELECT id,store_id,kind,months,amount,covered_from,covered_through,payment_method,note,created_at
    FROM subscription_periods WHERE covered_from<=? AND covered_through>=? ORDER BY id DESC`, [today, today]);
  const currentPeriod = new Map();
  for (const period of activePeriods) if (!currentPeriod.has(period.store_id)) currentPeriod.set(period.store_id, period);
  const remindThrough = subscriptionAddDays(today, reminderDays);
  const items = stores.map((store) => {
    const current = currentPeriod.get(store.id);
    const unregistered = !store.covered_through && !current;
    const dueDate = unregistered ? null : store.covered_through ? subscriptionAddDays(store.covered_through, 1) : today;
    const status = unregistered ? 'unregistered' : current?.kind === 'free' ? 'free' : store.covered_through && store.covered_through >= today ? 'paid' : dueDate === today ? 'due' : 'overdue';
    const fee = store.monthly_fee_override == null ? monthlyFee : Number(store.monthly_fee_override);
    return { ...store, monthly_fee_override: store.monthly_fee_override == null ? null : Number(store.monthly_fee_override), monthlyFee: fee, coveredThrough: store.covered_through, dueDate, status, currentPeriod: current || null,
      dueSoon: status === 'paid' && dueDate <= remindThrough, reminderPhone: store.whatsapp || store.phone || null };
  });
  const history = periods.map((period) => ({ ...period, storeName: stores.find((store) => store.id === period.store_id)?.name_ar || 'محل محذوف' }));
  res.json({ settings: { monthlyFee, reminderDays, reminderTemplate }, items, history, today });
}));

r.put('/subscriptions/settings', h((req, res) => {
  const body = z.object({ monthlyFee: z.coerce.number().int().min(0).max(100000), reminderDays: z.coerce.number().int().min(0).max(90), reminderTemplate: z.string().trim().min(10).max(1000) }).parse(req.body);
  tx(() => {
    for (const [key, value] of [['subscription_monthly_fee', body.monthlyFee], ['subscription_reminder_days', body.reminderDays], ['subscription_reminder_template', body.reminderTemplate]]) {
      q.run('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, String(value)]);
    }
  });
  res.json({ settings: body });
}));

/* ---- staged cashier integration rollout (disabled until platform admin enables it) ---- */
const cashierPayload = () => ({
  enabled: subscriptionSetting('cashier_sync_enabled', '0') === '1',
  ready: CASHIER_SYSTEMS.some((c) => c.connector === 'ready'),
  supportedMethods: CASHIER_SYSTEMS.filter((c) => c.connector === 'ready').map((c) => c.id),
  systems: CASHIER_SYSTEMS,
  links: q.all(`SELECT s.id AS storeId, s.slug, s.name_ar AS storeName, l.cashier_id AS cashierId, COALESCE(l.status,'none') AS status, COALESCE(l.note,'') AS note, l.updated_at AS updatedAt,
      l.starts_at AS startsAt, l.ends_at AS endsAt, COALESCE(l.grace_days,7) AS graceDays
    FROM stores s LEFT JOIN store_cashier_links l ON l.store_id=s.id ORDER BY s.name_ar`).map(({ storeId, ...l }) => ({ ...l, state: cashierAccess(storeId).state })),
});
r.get('/cashier-sync', h((_req, res) => { res.json(cashierPayload()); }));
r.put('/cashier-sync/stores/:slug', h((req, res) => {
  const body = z.object({
    cashierId: z.enum(CASHIER_IDS).nullable(),
    status: z.enum(CASHIER_LINK_STATUSES).default('pending'),
    note: z.string().trim().max(300).default(''),
    startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    endsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    graceDays: z.coerce.number().int().min(0).max(60).optional(),
  }).parse(req.body);
  const store = q.get('SELECT id FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  const system = body.cashierId && CASHIER_SYSTEMS.find((c) => c.id === body.cashierId);
  if (body.status === 'active' && system?.connector !== 'ready') {
    throw badRequest('cashier_connector_planned', 'الربط المباشر للنظام ده لسه مش جاهز. اختار استيراد ملف أو مفتاح API لحد ما يتنفذ الموصل.');
  }
  if (!body.cashierId) q.run('DELETE FROM store_cashier_links WHERE store_id=?', [store.id]);
  else {
    q.run(`INSERT INTO store_cashier_links(store_id,cashier_id,status,note,updated_at) VALUES(?,?,?,?,datetime('now'))
      ON CONFLICT(store_id) DO UPDATE SET cashier_id=excluded.cashier_id,status=excluded.status,note=excluded.note,updated_at=excluded.updated_at`,
      [store.id, body.cashierId, body.status, body.note]);
    // dates are only touched when the client sent them (null clears)
    if (body.startsAt !== undefined) q.run('UPDATE store_cashier_links SET starts_at=? WHERE store_id=?', [body.startsAt, store.id]);
    if (body.endsAt !== undefined) q.run('UPDATE store_cashier_links SET ends_at=? WHERE store_id=?', [body.endsAt, store.id]);
    if (body.graceDays !== undefined) q.run('UPDATE store_cashier_links SET grace_days=? WHERE store_id=?', [body.graceDays, store.id]);
  }
  res.json(cashierPayload());
}));
mountCashierAdmin(r);
r.put('/cashier-sync', h((req, res) => {
  const body = z.object({ enabled: z.boolean() }).parse(req.body);
  q.run('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', ['cashier_sync_enabled', body.enabled ? '1' : '0']);
  res.json(cashierPayload());
}));

// Twist commission: default rate, rate for subscribed stores (empty = not offered yet), per-store override, and a report of what was earned.
const pctSchema = z.number().min(0).max(100);
r.get('/commission', h((req, res) => {
  const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
  const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const overrides = q.all('SELECT slug, name_ar AS name, commission_rate_override AS rate FROM stores WHERE commission_rate_override IS NOT NULL ORDER BY name_ar');
  res.json({ days, ...commissionReport(from), overrides });
}));
r.post('/orders/:id/shop-payout', h((req, res) => {
  const body = z.object({ paid: z.boolean() }).parse(req.body);
  let state;
  try { state = markShopPaid(Number(req.params.id), body.paid); } catch (e) { if (e.message === 'cancelled') throw new AppError(409, 'order_cancelled', 'A cancelled order cannot be paid to the shop.'); throw e; }
  if (!state) throw new AppError(404, 'not_found', 'Order not found.');
  res.json(state);
}));
r.put('/commission/settings', h((req, res) => {
  const body = z.object({ defaultRate: pctSchema.optional(), subscribedRate: z.union([pctSchema, z.null()]).optional() }).parse(req.body);
  saveCommissionSettings(body);
  res.json(commissionSettings());
}));
r.put('/commission/stores/:slug', h((req, res) => {
  const body = z.object({ rate: z.union([pctSchema, z.null()]) }).parse(req.body);
  const store = q.get('SELECT id FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  q.run('UPDATE stores SET commission_rate_override=? WHERE id=?', [body.rate, store.id]);
  res.json({ ok: true, rate: body.rate });
}));

r.put('/subscriptions/:slug/fee', h((req, res) => {
  const body = z.object({ monthlyFeeOverride: z.union([z.number().int().min(0).max(100000), z.null()]) }).parse(req.body);
  const store = q.get('SELECT id FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  q.run(`INSERT INTO store_subscriptions(store_id,monthly_fee_override,updated_at) VALUES(?,?,datetime('now'))
    ON CONFLICT(store_id) DO UPDATE SET monthly_fee_override=excluded.monthly_fee_override,updated_at=excluded.updated_at`, [store.id, body.monthlyFeeOverride]);
  res.json({ ok: true });
}));

r.post('/subscriptions/:slug/payment', h((req, res) => {
  const body = z.object({ months: z.coerce.number().int().min(1).max(24), amount: z.coerce.number().int().min(1).max(1000000).optional(), method: z.enum(['cash','bank_transfer','wallet','instapay','other']), note: z.string().trim().max(300).optional().default('') }).parse(req.body);
  const store = q.get('SELECT id FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  const row = q.get('SELECT monthly_fee_override FROM store_subscriptions WHERE store_id=?', [store.id]);
  const fee = row?.monthly_fee_override == null ? Number(subscriptionSetting('subscription_monthly_fee', '0')) : Number(row.monthly_fee_override);
  const amount = body.amount ?? fee * body.months;
  if (amount < 1) throw new AppError(422, 'validation_failed', 'Set the monthly subscription price before recording payment.');
  const period = tx(() => subscriptionWindow(store.id, body.months, 'paid', amount, body.method, body.note));
  res.status(201).json({ ok: true, ...period, amount });
}));

r.post('/subscriptions/:slug/free-months', h((req, res) => {
  const body = z.object({ months: z.coerce.number().int().min(1).max(24), note: z.string().trim().max(300).optional().default('') }).parse(req.body);
  const store = q.get('SELECT id FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  const period = tx(() => subscriptionWindow(store.id, body.months, 'free', 0, null, body.note));
  res.status(201).json({ ok: true, ...period });
}));

/** A store with several branches: the order may be prepared at one of them: show the courier that branch's address, map and number. */
function applyPickupBranch(row) {
  let br = null;
  if (row.pickup_branch) { try { br = JSON.parse(row.branches_json || '[]').find((b) => b.name === row.pickup_branch) || null; } catch { /* ignore */ } }
  delete row.branches_json;
  row.store_branch = br ? br.name : null;
  if (!br) return row;
  if (br.address) row.store_address = br.address;
  row.store_map = br.map_url || (br.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(/بنها|banha/i.test(br.address) ? br.address : `${br.address} بنها`)}` : row.store_map);
  if (br.phone) { row.store_phone = br.phone; row.store_whatsapp = br.phone; }
  return row;
}

/** Orders Twist has to collect from stores and deliver. */
/** Colour NAME (Arabic) for an order line: order_items keeps the swatch code (#F4F3EF); the product's own colour list holds the name the shop typed. Returns null when unknown. */
function colorNameMap(productIds) {
  const ids = [...new Set(productIds.filter(Boolean))];
  const byProduct = new Map();
  if (ids.length) {
    for (const p of q.all(`SELECT id, colors_json FROM products WHERE id IN (${ids.map(() => '?').join(',')})`, ids)) {
      let list = []; try { list = JSON.parse(p.colors_json || '[]'); } catch { /* bad json */ }
      byProduct.set(p.id, new Map((Array.isArray(list) ? list : []).map((c) => [String(c.hex || '').toLowerCase(), c.name_ar || c.name_en || null])));
    }
  }
  return (productId, color) => {
    const c = String(color || '').trim(); if (!c) return null;
    const hit = byProduct.get(productId)?.get(c.toLowerCase());
    if (hit) return hit;
    return /^#?[0-9a-f]{3,8}$/i.test(c) ? null : c; // already a name: keep it; an unknown code: say nothing rather than show a code
  };
}

// Twist's cut of the courier's earnings (percent). Editable from the settlement panel.
const courierPct = () => { const v = Number(q.val("SELECT value FROM app_settings WHERE key='courier_commission_pct'")); return Number.isFinite(v) && v >= 0 && v <= 50 ? v : 7; };
r.put('/deliveries/commission', h((req, res) => {
  const { pct } = z.object({ pct: z.coerce.number().min(0).max(50) }).parse(req.body);
  q.run("INSERT INTO app_settings(key,value) VALUES('courier_commission_pct',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [String(pct)]);
  res.json({ pct: courierPct() });
}));
// End-of-day account of every courier: cash collected, cash they paid the shops, their wage, Twist's % of it, what they hand over.
r.get('/deliveries/settlement', h((req, res) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? String(req.query.date) : today;
  const pct = courierPct();
  const rows = q.all(`SELECT o.id FROM orders o WHERE o.delivery_by='platform' AND o.status='delivered' AND EXISTS (SELECT 1 FROM order_events e WHERE e.order_id=o.id AND e.status='delivered' AND date(e.created_at,'+2 hours')=?) ORDER BY o.id`, [date]);
  const people = new Map(q.all('SELECT id,name,phone FROM delivery_people').map((p) => [p.id, p]));
  const byPerson = new Map();
  for (const { id } of rows) {
    const o = q.get('SELECT o.*, s.name_ar AS store_name FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.id=?', [id]);
    const pid = o.delivery_person_id || 0;
    if (!byPerson.has(pid)) byPerson.set(pid, []);
    const due = payoutState(o).due || 0;
    byPerson.get(pid).push({ id: o.id, number: o.number, customer: o.customer_name, store: o.store_name, collected: o.total || 0, paidShop: o.shop_paid_at ? 0 : due, wage: o.courier_cost || 0, settled: !!o.courier_settled_at });
  }
  const couriers = [...byPerson.entries()].map(([pid, orders]) => {
    const collected = orders.reduce((a, x) => a + x.collected, 0); const paidShops = orders.reduce((a, x) => a + x.paidShop, 0); const wage = orders.reduce((a, x) => a + x.wage, 0);
    const twistShare = Math.round(wage * pct) / 100;
    return { id: pid, name: people.get(pid)?.name || (pid ? 'مندوب' : 'من غير مندوب'), phone: people.get(pid)?.phone || null, orders, collected, paidShops, wage, twistShare, handover: Math.round((collected - paidShops - wage + twistShare) * 100) / 100, settled: orders.length > 0 && orders.every((x) => x.settled) };
  }).sort((a, b) => a.id - b.id);
  res.json({ date, pct, couriers });
}));
r.post('/deliveries/settle', h((req, res) => {
  const { orderIds, undo } = z.object({ orderIds: z.array(z.coerce.number().int().positive()).min(1).max(300), undo: z.boolean().optional() }).parse(req.body);
  const now = new Date().toISOString();
  tx(() => { for (const id of orderIds) q.run(undo ? 'UPDATE orders SET courier_settled_at=NULL WHERE id=?' : 'UPDATE orders SET courier_settled_at=? WHERE id=?', undo ? [id] : [now, id]); });
  res.json({ ok: true, count: orderIds.length });
}));

r.get('/deliveries', h((_req, res) => {
  const rows = q.all(`SELECT o.id,o.number,o.status,o.total,o.subtotal,o.shipping,o.shipping_free,o.delivery_group,o.delivery_fee_status,o.delivery_fee_quote,o.track_token,o.delivery_sponsor_share,o.delivery_sponsor_collected,
      o.delivery_route_id,o.delivery_mode,o.delivery_person_id,o.courier_cost,o.delivery_attempts,o.has_try,o.try_outcome,o.customer_name,o.phone,o.governorate,o.city,o.address,o.notes,o.created_at,o.handoff_at,o.pickup_branch,s.branches_json,
      s.id AS store_id,s.slug,s.name_ar AS store_name,s.phone AS store_phone,s.whatsapp AS store_whatsapp,s.address_ar AS store_address,s.map_url AS store_map,s.delivery_zone
    FROM orders o JOIN stores s ON s.id=o.store_id
    WHERE o.delivery_by='platform' AND o.status NOT IN ('delivered','cancelled') ORDER BY o.created_at ASC,o.id ASC LIMIT 300`).map(applyPickupBranch);
  const deliveryPeople = new Map(q.all('SELECT id,name FROM delivery_people').map((p) => [p.id, p.name]));
  const routeKey = (row) => row.delivery_route_id || row.delivery_group || `order:${row.id}`;
  const grouped = new Map(); const baskets = new Map();
  for (const row of rows) {
    const key = routeKey(row);
    if (!grouped.has(key)) grouped.set(key, []); grouped.get(key).push(row);
    if (row.delivery_group) { if (!baskets.has(row.delivery_group)) baskets.set(row.delivery_group, []); baskets.get(row.delivery_group).push(row); }
  }
  const tryInfo = tryInfoFor(rows.filter((x) => x.has_try).map((x) => x.id));
  const allItems = q.all(`SELECT id, order_id, product_id, name_ar, qty, price, color, size, media_id FROM order_items WHERE qty>0 AND order_id IN (${rows.length ? rows.map(() => '?').join(',') : 'NULL'}) ORDER BY id`, rows.map((x) => x.id));
  const itemImages = mediaMap(allItems.map((i) => i.media_id));
  const itemColors = colorNameMap(allItems.map((i) => i.product_id));
  const itemsFor = (orderId) => allItems.filter((i) => i.order_id === orderId).map(({ media_id, order_id, product_id, ...i }) => ({ ...i, color_name: itemColors(product_id, i.color), image: itemImages.get(media_id) || null }));
  const orders = rows.map((row) => {
    const siblings = grouped.get(routeKey(row));
    const basket = row.delivery_group ? (baskets.get(row.delivery_group) || []) : [row];
    const collectionLeader = [...basket].sort((a,b) => a.id-b.id)[0];
    const leaderRoute = collectionLeader ? grouped.get(routeKey(collectionLeader)) : siblings;
    const owner = [...siblings].sort((a,b) => a.id-b.id)[0];
    const cost = row.delivery_courier_cost == null ? null : Number(row.delivery_courier_cost);
    // What the courier pays this shop at pickup: products after the shop's own discount, minus Twist's commission (never shown to the courier as a "discount").
    const full = q.get('SELECT * FROM orders WHERE id=?', [row.id]);
    return { ...row, try_sizes: tryInfo.get(row.id) || null,
      shop_due: full ? payoutState(full).due : 0, expected_delivery: full?.expected_delivery ?? null, delay_note: full?.delay_note ?? null, shop_paid: !!full?.shop_paid_at, shop_paid_at: full?.shop_paid_at || null, shop_paid_amount: full?.shop_paid_amount ?? null,
      items: itemsFor(row.id), events: q.all('SELECT status, note, created_at FROM order_events WHERE order_id=? ORDER BY id', [row.id]).filter((e) => e.note !== 'reserve'), can_unmerge: !!q.get("SELECT 1 AS x FROM order_events WHERE order_id=? AND note LIKE '@admin: merged {%' AND id>COALESCE((SELECT MAX(id) FROM order_events WHERE order_id=? AND note LIKE '@admin: unmerged%'),0)", [row.id, row.id]),
      delivery_route_id: routeKey(row), delivery_run_owner_id: owner.id,
      delivery_route_count: siblings.length, delivery_route_ready_count: siblings.filter((x) => x.status === 'processing').length,
      delivery_route_shipped_count: siblings.filter((x) => x.status === 'shipped').length,
      delivery_route_cash: siblings.reduce((sum,x) => sum + x.total, 0),
      delivery_route_customer_fee: siblings.reduce((sum,x) => sum + x.shipping, 0),
      delivery_group_count: basket.length, delivery_group_total: basket.reduce((sum,x) => sum + x.total,0),
      delivery_group_shipped_count: basket.filter((x) => x.status === 'shipped').length,
      delivery_group_all_shipped: basket.length > 0 && basket.every((x) => x.status === 'shipped'),
      delivery_collection_route_id: leaderRoute?.[0] ? routeKey(leaderRoute[0]) : routeKey(row),
      delivery_customer_fee: basket.reduce((sum,x) => sum + x.shipping,0),
      delivery_fee_status: basket[0]?.delivery_fee_status || 'confirmed', delivery_fee_quote: basket[0]?.delivery_fee_quote ?? null,
      delivery_person_name: deliveryPeople.get(owner.delivery_person_id) || null,
      delivery_courier_cost: owner.courier_cost,
      delivery_person_id: owner.delivery_person_id,
      shop_delivery_sponsor_share: row.delivery_sponsor_share || 0,
      shop_delivery_sponsor_collected: Boolean(row.delivery_sponsor_collected),
      delivery_sponsored_total: siblings.reduce((sum,x) => sum + (x.delivery_sponsor_collected ? x.delivery_sponsor_share : 0),0),
      delivery_profit: cost == null ? null : siblings.reduce((sum,x) => sum+x.shipping + (x.delivery_sponsor_collected ? x.delivery_sponsor_share : 0),0)-cost };
  });
  const historyRows = q.all("SELECT id,delivery_group,delivery_route_id,shipping,shipping_free,delivery_sponsor_share,delivery_sponsor_collected,courier_cost,delivery_person_id,customer_name,city,created_at FROM orders WHERE delivery_by='platform' AND status='delivered' ORDER BY id DESC LIMIT 600");
  const historyGroups = new Map();
  for (const row of historyRows) {
    const key = row.delivery_route_id || row.delivery_group || `order:${row.id}`;
    if (!historyGroups.has(key)) historyGroups.set(key, []);
    historyGroups.get(key).push(row);
  }
  const deliveredRuns = [...historyGroups.entries()].map(([key, group]) => {
    const ordered = [...group].sort((a, b) => a.id - b.id);
    const owner = ordered[0];
    const cost = owner.courier_cost == null ? null : Number(owner.courier_cost);
    const fee = ordered.reduce((sum, row) => sum + row.shipping, 0);
    const collectedSponsors = ordered.reduce((sum,row) => sum + (row.delivery_sponsor_collected ? row.delivery_sponsor_share : 0),0);
    return { key, orderId: owner.id, customerName: owner.customer_name, city: owner.city, createdAt: owner.created_at, storeCount: ordered.length, customerFee: fee, courierCost: cost, collectedSponsors, profit: cost == null ? null : fee + collectedSponsors - cost, deliveryPersonName: deliveryPeople.get(owner.delivery_person_id) || null };
  });
  res.json({ orders, deliveredRuns });
}));

r.patch('/delivery-runs', h((req, res) => {
  const body = z.object({ orderId: z.coerce.number().int().positive(), courierCost: z.coerce.number().int().min(0).max(100000).nullable(), deliveryPersonId: z.coerce.number().int().positive().nullable().optional(), deliveryMode: z.enum(['pooled','split']).optional(), customerFee: z.coerce.number().int().min(0).max(5000).optional() }).parse(req.body);
  const order = q.get("SELECT id,store_id,delivery_group,delivery_route_id,status FROM orders WHERE id=? AND delivery_by='platform'", [body.orderId]);
  if (!order) throw new AppError(404, 'not_found', 'Delivery run not found.');
  const personId = body.deliveryPersonId ?? null;
  if (personId && !q.get('SELECT id FROM delivery_people WHERE id=? AND active=1', [personId])) throw new AppError(422, 'validation_failed', 'Choose an active delivery person.');
  if (body.deliveryMode && order.delivery_group && q.get("SELECT id FROM orders WHERE delivery_group=? AND status IN ('shipped','delivered') LIMIT 1", [order.delivery_group])) throw new AppError(409, 'route_locked', 'The delivery plan cannot change after a courier starts the route.');
  if (body.deliveryMode && order.delivery_group && q.get("SELECT id FROM orders WHERE delivery_group=? AND (delivery_fee_status='offered' OR (delivery_fee_status='confirmed' AND delivery_fee_quote IS NOT NULL)) LIMIT 1", [order.delivery_group])) throw new AppError(409, 'fee_offer_route_locked', 'The delivery plan cannot change after a fee offer is sent or accepted.');
  if (body.customerFee != null) {
    if (!order.delivery_group) throw new AppError(400, 'not_marketplace_basket', 'A customer fee can only be offered for a marketplace basket.');
    const basket = q.all("SELECT id,status,subtotal,discount,shipping_free,buyer_id,track_token FROM orders WHERE delivery_group=? AND status<>'cancelled' ORDER BY id", [order.delivery_group]);
    if (basket.some((item) => item.status !== 'processing')) throw new AppError(409, 'stores_not_ready', 'Wait until every store in the basket marks its order ready before offering a delivery fee.');
    if (basket.some((item) => q.val('SELECT delivery_fee_status FROM orders WHERE id=?', [item.id]) === 'confirmed')) throw new AppError(409, 'fee_already_confirmed', 'This delivery fee has already been confirmed.');
    const chargeable = basket.filter((item) => !item.shipping_free);
    const base = chargeable.length ? Math.floor(body.customerFee / chargeable.length) : 0;
    let remainder = chargeable.length ? body.customerFee % chargeable.length : 0;
    const shares = new Map(chargeable.map((item) => [item.id, base + (remainder-- > 0 ? 1 : 0)]));
    tx(() => {
      for (const item of basket) {
        const shipping = shares.get(item.id) || 0;
        q.run("UPDATE orders SET shipping=?,total=subtotal-discount+?,delivery_fee_quote=?,delivery_fee_status='offered',updated_at=? WHERE id=?", [shipping, shipping, body.customerFee, new Date().toISOString(), item.id]);
      }
    });
    const notified = new Set();
    for (const item of basket) if (item.buyer_id && !notified.has(item.buyer_id)) {
      notified.add(item.buyer_id);
      notifyBuyer(item.buyer_id, { kind: 'order', title: 'رسوم توصيل طلبك جاهزة', body: `رسوم توصيل سلة Twist: ${body.customerFee} ج.م. راجع رابط التتبع للموافقة.`, url: `/track/${item.track_token}` });
    }
    for (const item of basket) if (!item.buyer_id) { // a customer without an account: the phone app / browser that placed the order
      const msg = { title: 'رسوم توصيل طلبك جاهزة', body: `رسوم توصيل سلة Twist: ${body.customerFee} ج.م. افتح الطلب ووافق عليها.`, url: `/track/${item.track_token}`, tag: `fee-${item.id}` };
      notifyOrderFcm(item.track_token, msg); notifyOrderDevices(item.track_token, msg);
    }
  }
  if (body.deliveryMode && order.delivery_group) {
    const basket = q.all("SELECT o.id,s.delivery_zone FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.delivery_group=? AND o.status<>'cancelled' ORDER BY o.id", [order.delivery_group]);
    const routed = new Map();
    for (const item of basket) {
      const zoneKey = String(item.delivery_zone || '').trim().toLocaleLowerCase('ar-EG') || `store:${item.id}`;
      const routeId = body.deliveryMode === 'pooled' ? order.delivery_group : `${order.delivery_group}:${zoneKey}`;
      if (!routed.has(routeId)) routed.set(routeId, []);
      routed.get(routeId).push(item.id);
    }
    for (const [routeId, ids] of routed) {
      const placeholders = ids.map(() => '?').join(',');
      q.run(`UPDATE orders SET delivery_route_id=?,delivery_mode=? WHERE id IN (${placeholders})`, [routeId, body.deliveryMode, ...ids]);
    }
    // Mode changes invalidate per-route assignments so no shop silently keeps the wrong courier.
    q.run("UPDATE orders SET courier_cost=NULL,delivery_person_id=NULL WHERE delivery_group=? AND status<>'cancelled'", [order.delivery_group]);
  }
  const activeRoute = body.deliveryMode && order.delivery_group
    ? (body.deliveryMode === 'pooled' ? order.delivery_group : (() => { const z = q.get('SELECT delivery_zone FROM stores WHERE id=?',[order.store_id])?.delivery_zone; return `${order.delivery_group}:${String(z || '').trim().toLocaleLowerCase('ar-EG') || `store:${order.id}`}`; })())
    : (order.delivery_route_id || order.delivery_group || `order:${order.id}`);
  const owner = q.get("SELECT id FROM orders WHERE COALESCE(delivery_route_id,delivery_group,'order:' || id)=? AND status<>'cancelled' ORDER BY id LIMIT 1", [activeRoute]);
  if (!owner) throw new AppError(404, 'not_found', 'No active order remains in this delivery run.');
  q.run('UPDATE orders SET courier_cost=?, delivery_person_id=? WHERE id=?', [body.courierCost, personId, owner.id]);
  if (body.courierCost != null) {
    const routeOrders = q.all("SELECT id,shipping_free,delivery_sponsor_share FROM orders WHERE COALESCE(delivery_route_id,delivery_group,'order:' || id)=? AND status<>'cancelled' ORDER BY id", [activeRoute]);
    routeOrders.forEach((item,index) => {
      const share = item.shipping_free ? Math.floor(body.courierCost / routeOrders.length) + (index < body.courierCost % routeOrders.length ? 1 : 0) : 0;
      q.run('UPDATE orders SET delivery_sponsor_share=?,delivery_sponsor_collected=CASE WHEN delivery_sponsor_share=? THEN delivery_sponsor_collected ELSE 0 END WHERE id=?', [share,share,item.id]);
    });
  }
  res.json({ ok: true, ownerOrderId: owner.id, deliveryRouteId: activeRoute });
}));

r.post('/delivery-runs/cancel-rejected', h((req, res) => {
  const { orderId } = z.object({ orderId: z.coerce.number().int().positive() }).parse(req.body);
  const order = q.get("SELECT id,delivery_group FROM orders WHERE id=? AND delivery_by='platform'", [orderId]);
  if (!order?.delivery_group) throw new AppError(404, 'not_found', 'Marketplace delivery basket not found.');
  const basket = q.all("SELECT id,status,delivery_fee_status,customer_id,buyer_id,track_token,subtotal FROM orders WHERE delivery_group=? AND status<>'cancelled'", [order.delivery_group]);
  if (!basket.length || basket.some((item) => item.delivery_fee_status !== 'rejected' || !['pending','confirmed','processing'].includes(item.status))) throw new AppError(409, 'cannot_cancel_basket', 'Only a rejected delivery offer can be cancelled before dispatch.');
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  tx(() => {
    for (const item of basket) {
      for (const line of q.all('SELECT product_id,variant_id,qty FROM order_items WHERE order_id=?', [item.id])) {
        if (line.variant_id) q.run('UPDATE variants SET stock=stock+? WHERE id=?', [line.qty, line.variant_id]);
        q.run('UPDATE products SET stock=stock+?,sold_count=MAX(0,sold_count-?) WHERE id=?', [line.qty, line.qty, line.product_id]);
      }
      closeSwapsOnCancel(item.id);
      if (item.customer_id) q.run('UPDATE customers SET orders_count=MAX(0,orders_count-1),total_spent=MAX(0,total_spent-?) WHERE id=?', [item.subtotal, item.customer_id]);
      q.run("UPDATE orders SET status='cancelled',updated_at=? WHERE id=?", [now, item.id]);
      insert('order_events', { order_id: item.id, status: 'cancelled', note: 'Customer rejected delivery fee', created_at: now });
      recordReason(item.id, 'cancel', 'shipping_cost', 'customer');
    }
  });
  const notified = new Set();
  for (const item of basket) if (item.buyer_id && !notified.has(item.buyer_id)) {
    notified.add(item.buyer_id);
    notifyBuyer(item.buyer_id, { kind: 'order', title: 'تم إلغاء طلبات سلة Twist', body: 'تم إلغاء السلة بعد رفض رسوم التوصيل وإرجاع المنتجات للمخزون.', url: `/track/${item.track_token}` });
  }
  res.json({ ok: true, cancelled: basket.length });
}));

r.patch('/orders/:id/delivery-sponsor', h((req,res) => {
  const { collected } = z.object({ collected: z.boolean() }).parse(req.body);
  const order = q.get("SELECT id,shipping_free,delivery_sponsor_share FROM orders WHERE id=? AND delivery_by='platform'", [Number(req.params.id)]);
  if (!order) throw new AppError(404,'not_found','Delivery order not found.');
  if (!order.shipping_free) throw new AppError(409,'not_sponsored','Only a free-shipping store has a delivery contribution to reconcile.');
  q.run('UPDATE orders SET delivery_sponsor_collected=? WHERE id=?',[collected ? 1 : 0,order.id]);
  res.json({ ok:true, share:order.delivery_sponsor_share, collected });
}));

/** "Send me two sizes": the courier records what the shopper kept at the door (main = first size, alt = the other size, none = nothing). */
r.post('/orders/:id/try-size', h((req, res) => {
  const { keep } = z.object({ keep: z.enum(['main', 'alt', 'none']) }).parse(req.body);
  const o = q.get("SELECT id FROM orders WHERE id=? AND delivery_by='platform'", [Number(req.params.id)]);
  if (!o) throw new AppError(404, 'not_found', 'Order not found.');
  res.json(settleTry(o.id, keep));
}));

r.patch('/orders/:id/status', h((req, res) => {
  const { status } = z.object({ status: z.enum(['shipped', 'delivered']) }).parse(req.body);
  const o = q.get("SELECT * FROM orders WHERE id=? AND delivery_by='platform'", [Number(req.params.id)]);
  if (!o) throw new AppError(404, 'not_found', 'Order not found.');
  if (status === 'shipped' && o.delivery_group) {
    const unconfirmed = q.get("SELECT id FROM orders WHERE delivery_group=? AND status<>'cancelled' AND delivery_fee_status<>'confirmed' LIMIT 1", [o.delivery_group]);
    if (unconfirmed) throw new AppError(409, 'delivery_fee_not_accepted', 'Wait until the customer accepts the delivery fee.');
  }
  if (status === 'delivered' && o.delivery_group && o.delivery_mode === 'split') {
    const leader = q.get("SELECT delivery_route_id FROM orders WHERE delivery_group=? AND status<>'cancelled' ORDER BY id LIMIT 1", [o.delivery_group]);
    if (leader && (leader.delivery_route_id || o.delivery_group) !== (o.delivery_route_id || o.delivery_group)) throw new AppError(409, 'collection_lead_only', 'Only the primary delivery person can confirm the one-time basket collection.');
  }
  const routeId = o.delivery_route_id || o.delivery_group || `order:${o.id}`;
  const orders = o.delivery_group && status === 'delivered' && o.delivery_mode === 'split'
    ? q.all("SELECT * FROM orders WHERE delivery_group=? AND delivery_by='platform' AND status<>'cancelled'", [o.delivery_group])
    : o.delivery_group
      ? q.all("SELECT * FROM orders WHERE COALESCE(delivery_route_id,delivery_group,'order:' || id)=? AND delivery_by='platform' AND status<>'cancelled'", [routeId])
    : [o];
  if (status === 'delivered' && orders.some((item) => item.has_try && !item.try_outcome)) throw new AppError(409, 'try_size_pending', 'Record what the shopper kept from the two sizes before marking this delivered.');
  assertNoOpenSwap(orders.map((item) => item.id));
  const expected = status === 'shipped' ? 'processing' : 'shipped';
  if (!orders.length || orders.some((item) => item.status !== expected)) {
    const message = status === 'shipped'
      ? (o.delivery_group ? 'Wait until every shop assigned to this delivery route marks its order ready.' : 'The store has not marked this order ready yet.')
      : (o.delivery_group && o.delivery_mode === 'split' ? 'Wait until every delivery route is on the way, then confirm one basket handoff.' : o.delivery_group ? 'All orders assigned to this delivery route must be picked up before delivery.' : 'Pick the order up first.');
    throw new AppError(400, 'invalid_transition', message);
  }
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  tx(() => {
    for (const item of orders) {
      q.run('UPDATE orders SET status=?, updated_at=? WHERE id=?', [status, now, item.id]);
      insert('order_events', { order_id: item.id, status, note: null, created_at: now });
    }
  });
  if (status === 'delivered' && o.delivery_group && o.delivery_mode === 'split') {
    const notified = new Set();
    for (const item of orders) {
      const buyer = item.buyer_id;
      if (buyer && !notified.has(buyer)) {
        notified.add(buyer);
        const first = orders.find((candidate) => candidate.buyer_id === buyer) || item;
        notifyBuyer(buyer, { kind: 'order', title: 'سلة Twist وصلتك 🎉', body: 'تم تسليم كل طلبات السلة والتحصيل مرة واحدة.', url: `/track/${first.track_token}` });
      }
    }
  } else for (const item of orders) notifyOrderStatus(item.id, status);
  res.json({ id: o.id, status, updated: orders.length });
}));

const deliveryRateSchema = z.object({
  governorate: z.union([z.literal('*'), z.string().trim().min(2).max(40)]),
  city: z.string().trim().max(60).optional().default(''),
  fee: z.coerce.number().int().min(0).max(5000).optional(),
  distanceKm: z.coerce.number().min(0).max(300).optional().nullable(),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
}).refine((r) => r.fee != null || r.distanceKm != null, { path: ['fee'], message: 'fee_or_distance_required' });
const normalizedDeliveryRate = (parsed) => {
  const distanceKm = parsed.distanceKm == null ? null : Math.round(parsed.distanceKm * 10) / 10;
  return {
    governorate: parsed.governorate,
    city: parsed.governorate === '*' ? '*' : parsed.city,
    distance_km: distanceKm,
    fee: distanceKm == null ? parsed.fee : deliveryFeeForDistance(distanceKm),
    ...(parsed.lat !== undefined && parsed.lng !== undefined ? { lat: parsed.lat, lng: parsed.lng } : {}),
  };
};
r.get('/delivery-rates', h((_req, res) => {
  const pricing = getDeliveryPricing();
  const items = q.all('SELECT id, governorate, city, fee, distance_km, lat, lng FROM delivery_rates ORDER BY governorate, city').map((item) => ({
    ...item, distanceKm: item.distance_km == null ? null : Number(item.distance_km),
    fee: item.distance_km == null ? item.fee : deliveryFeeForDistance(Number(item.distance_km), pricing),
  }));
  res.json({ items, pricing, multiStore: getMultiStoreRule() });
}));
r.get('/free-shipping', h((_req, res) => res.json(getPlatformFreeShipping())));
/** One tap: switch store-level free shipping off for every store (each owner can switch it on again for their own store). */
r.post('/free-shipping/close-all', h((_req, res) => {
  const changes = q.run('UPDATE stores SET free_shipping_over=0 WHERE free_shipping_over<>0').changes;
  res.json({ closed: changes });
}));
r.put('/free-shipping', h((req, res) => {
  const d = z.object({ enabled: z.boolean(), over: z.coerce.number().int().min(0).max(1000000).default(0) }).parse(req.body);
  res.json(savePlatformFreeShipping(d));
}));
r.put('/delivery-rates/multi-store', h((req, res) => {
  const d = z.object({ extraFee: z.coerce.number().int().min(0).max(500), farExtraFee: z.coerce.number().int().min(0).max(500), sameZoneKm: z.coerce.number().min(0).max(20), farKm: z.coerce.number().min(0).max(200) }).parse(req.body);
  res.json({ multiStore: saveMultiStoreRule(d) });
}));
r.put('/delivery-rates/pricing', h((req, res) => {
  const pricing = z.object({ baseFee: z.coerce.number().int().min(0).max(5000), includedKm: z.coerce.number().min(0).max(100), perKm: z.coerce.number().int().min(0).max(1000), extraPickupStopFee: z.coerce.number().int().min(0).max(1000).default(0), extraPickupZoneFee: z.coerce.number().int().min(0).max(2000).default(0) }).parse(req.body);
  res.json({ pricing: saveDeliveryPricing(pricing) });
}));
r.post('/delivery-rates', h((req, res) => {
  const rate = normalizedDeliveryRate(deliveryRateSchema.parse(req.body));
  if (q.get('SELECT id FROM delivery_rates WHERE lower(governorate)=lower(?) AND lower(city)=lower(?)', [rate.governorate, rate.city])) throw new AppError(422, 'validation_failed', 'A delivery fee is already set for this area.', { city: 'area_taken' });
  const id = insert('delivery_rates', rate);
  res.status(201).json({ id, ...rate });
}));
r.patch('/delivery-rates/:id', h((req, res) => {
  const id = Number(req.params.id);
  const rate = normalizedDeliveryRate(deliveryRateSchema.parse(req.body));
  if (!q.get('SELECT id FROM delivery_rates WHERE id=?', [id])) throw new AppError(404, 'not_found', 'Delivery fee not found.');
  if (q.get('SELECT id FROM delivery_rates WHERE lower(governorate)=lower(?) AND lower(city)=lower(?) AND id<>?', [rate.governorate, rate.city, id])) throw new AppError(422, 'validation_failed', 'A delivery fee is already set for this area.', { city: 'area_taken' });
  update('delivery_rates', id, rate);
  res.json({ id, ...rate });
}));
r.delete('/delivery-rates/:id', h((req, res) => {
  const result = q.run('DELETE FROM delivery_rates WHERE id=?', [Number(req.params.id)]);
  if (!result.changes) throw new AppError(404, 'not_found', 'Delivery fee not found.');
  res.json({ ok: true });
}));
/* ---- pickup zones: price per zone + multi-zone discount + profit guard ---- */
const zoneList = () => {
  const saved = new Map(q.all('SELECT key, name, fee, courier_cost, extra_fee FROM pickup_zones').map((z) => [z.key, z]));
  const groups = new Map();
  for (const s of q.all("SELECT id, slug, name_ar, delivery_zone, lat, lng FROM stores WHERE status='active' ORDER BY sort_order, id")) {
    const key = zoneKey(s.delivery_zone, s.id);
    if (!groups.has(key)) { const row = saved.get(key); groups.set(key, { key, name: String(s.delivery_zone || '').trim() || s.name_ar, fee: row?.fee || 0, courierCost: row?.courier_cost || 0, extraFee: row?.extra_fee ?? null, stores: [] }); }
    groups.get(key).stores.push({ slug: s.slug, name: s.name_ar, lat: s.lat, lng: s.lng });
  }
  return [...groups.values()];
};
r.get('/delivery-zones', h((_req, res) => {
  res.json({ zones: zoneList(), policy: getZonePolicy(), fallbackFee: getDeliveryPricing().baseFee });
}));
r.put('/delivery-zones', h((req, res) => {
  const body = z.object({
    zones: z.array(z.object({ key: z.string().trim().min(1).max(120), name: z.string().trim().max(80).default(''), fee: z.coerce.number().int().min(0).max(5000), courierCost: z.coerce.number().int().min(0).max(5000).default(0), extraFee: z.coerce.number().int().min(0).max(500).nullable().optional() })).max(200),
    policy: z.object({ tiers: z.array(z.object({ zones: z.coerce.number().int().min(2).max(10), percent: z.coerce.number().min(0).max(90) })).max(9), extraStopCost: z.coerce.number().int().min(0).max(5000).default(0), minMargin: z.coerce.number().int().min(0).max(5000).default(0) }),
  }).parse(req.body);
  tx(() => {
    for (const zn of body.zones) {
      q.run('INSERT INTO pickup_zones(key,name,fee,courier_cost,extra_fee) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET name=excluded.name, fee=excluded.fee, courier_cost=excluded.courier_cost, extra_fee=excluded.extra_fee', [zn.key, zn.name, zn.fee, zn.courierCost, zn.extraFee ?? null]);
    }
    saveZonePolicy(body.policy);
  });
  res.json({ zones: zoneList(), policy: getZonePolicy() });
}));


const deliveryPersonSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.preprocess((v) => {
    const digits = String(v || '').replace(/\D/g, '');
    return digits.startsWith('20') && digits.length === 12 ? `0${digits.slice(2)}` : digits;
  }, z.string().regex(/^01[0125]\d{8}$/, 'phone_invalid')),
});
r.get('/delivery-people', h((_req, res) => {
  res.json({ items: q.all('SELECT id, name, phone, active, created_at FROM delivery_people ORDER BY active DESC, name COLLATE NOCASE') });
}));
r.post('/delivery-people', h((req, res) => {
  const person = deliveryPersonSchema.parse(req.body);
  if (q.get('SELECT id FROM delivery_people WHERE phone=?', [person.phone])) throw new AppError(422, 'validation_failed', 'Phone number already registered.', { phone: 'phone_taken' });
  const id = insert('delivery_people', { ...person, active: 1 });
  res.status(201).json({ id, ...person, active: 1 });
}));
r.patch('/delivery-people/:id', h((req, res) => {
  const id = Number(req.params.id);
  if (!q.get('SELECT id FROM delivery_people WHERE id=?', [id])) throw new AppError(404, 'not_found', 'Delivery person not found.');
  const person = deliveryPersonSchema.parse(req.body);
  if (q.get('SELECT id FROM delivery_people WHERE phone=? AND id<>?', [person.phone, id])) throw new AppError(422, 'validation_failed', 'Phone number already registered.', { phone: 'phone_taken' });
  update('delivery_people', id, person);
  res.json({ id, ...person });
}));
r.delete('/delivery-people/:id', h((req, res) => {
  const id = Number(req.params.id);
  const result = q.run('DELETE FROM delivery_people WHERE id=?', [id]);
  if (!result.changes) throw new AppError(404, 'not_found', 'Delivery person not found.');
  res.json({ deleted: true });
}));

/**
 * Manage any store from the admin: the whole store-owner API (products, media, categories, …) re-mounted here,
 * guarded by the admin key above — no owner login or token is ever created.
 */
function asStore(req, _res, next) {
  const store = q.get('SELECT * FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) return next(new AppError(404, 'not_found', 'Store not found.'));
  const user = q.get('SELECT id, name, email, role FROM users WHERE id=?', [store.owner_id]);
  req.adminStore = true;
  req.store = store;
  req.user = user;
  next();
}
r.get('/stores/:slug/me', (req, res, next) => asStore(req, res, (e) => (e ? next(e) : res.json({ store: serializeStore(req.store) }))));
r.use('/stores/:slug/as', asStore, ownerRoutes);

/* ---------------------------------------------------------- store performance report */

const ts = (s) => (s ? Date.parse(String(s).replace(' ', 'T') + 'Z') : NaN);
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/* ---------------------------------------------------------- reviews: full control for the platform admin (all shops) */
const reviewRow = (x, media) => ({
  id: x.id, name: x.name, rating: x.rating, comment: x.comment || '', fit: x.fit || null, source: x.source || null, status: x.status, createdAt: x.created_at, editedAt: x.edited_at || null,
  helpful: x.helpful || 0, reply: x.reply || null, replyAt: x.reply_at || null, verified: !!x.order_id, orderNumber: x.order_number || null,
  store: { slug: x.store_slug, name: x.store_name }, product: { slug: x.pslug, name: x.pname },
  photos: JSON.parse(x.media_ids || '[]').map((id) => media.get(id)).filter(Boolean),
});
r.get('/reviews', h((req, res) => {
  const status = ['published', 'hidden'].includes(String(req.query.status)) ? String(req.query.status) : '';
  const stars = Number(req.query.stars) >= 1 && Number(req.query.stars) <= 5 ? Number(req.query.stars) : 0;
  const flag = String(req.query.flag || ''); // photos | replied | noreply | edited
  const term = String(req.query.q || '').trim().slice(0, 60);
  const page = Math.max(1, Number(req.query.page) || 1);
  const where = ['1=1']; const p = [];
  if (status) { where.push('rv.status=?'); p.push(status); }
  if (stars) { where.push('rv.rating=?'); p.push(stars); }
  if (flag === 'photos') where.push("rv.media_ids <> '[]'");
  else if (flag === 'replied') where.push("rv.reply IS NOT NULL AND rv.reply <> ''");
  else if (flag === 'noreply') where.push("(rv.reply IS NULL OR rv.reply = '')");
  else if (flag === 'edited') where.push('rv.edited_at IS NOT NULL');
  if (req.query.store) { where.push('s.slug=?'); p.push(String(req.query.store).slice(0, 60)); }
  if (term) { const l = `%${term.replace(/[%_\\]/g, (m) => `\\${m}`)}%`; where.push("(rv.name LIKE ? ESCAPE '\\' OR rv.comment LIKE ? ESCAPE '\\' OR p.name_ar LIKE ? ESCAPE '\\' OR s.name_ar LIKE ? ESCAPE '\\')"); p.push(l, l, l, l); }
  const FROM = 'FROM reviews rv JOIN products p ON p.id=rv.product_id JOIN stores s ON s.id=rv.store_id LEFT JOIN orders o ON o.id=rv.order_id';
  const total = q.val(`SELECT COUNT(*) ${FROM} WHERE ${where.join(' AND ')}`, p) || 0;
  const rows = q.all(`SELECT rv.*, p.name_ar AS pname, p.slug AS pslug, s.name_ar AS store_name, s.slug AS store_slug, o.number AS order_number ${FROM} WHERE ${where.join(' AND ')} ORDER BY rv.id DESC LIMIT 30 OFFSET ?`, [...p, (page - 1) * 30]);
  const media = mediaMap(rows.flatMap((x) => JSON.parse(x.media_ids || '[]')));
  const counts = q.get("SELECT COUNT(*) AS all_, SUM(status='published') AS published, SUM(status='hidden') AS hidden, SUM(media_ids <> '[]') AS photos, SUM(reply IS NOT NULL AND reply <> '') AS replied, SUM(edited_at IS NOT NULL) AS edited FROM reviews");
  res.json({ items: rows.map((x) => reviewRow(x, media)), total, page, pages: Math.max(1, Math.ceil(total / 30)), counts: { all: counts.all_ || 0, published: counts.published || 0, hidden: counts.hidden || 0, photos: counts.photos || 0, replied: counts.replied || 0, edited: counts.edited || 0 } });
}));

/** product picker for «إضافة تقييم» / «اطلب تقييمات» */
r.get('/reviews/products', h((req, res) => {
  const term = String(req.query.q || '').trim().slice(0, 60);
  const l = `%${term.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const rows = q.all(`SELECT p.id, p.name_ar AS name, p.slug, s.name_ar AS store, s.slug AS store_slug,
      (SELECT COUNT(*) FROM reviews r WHERE r.product_id=p.id AND r.status='published') AS reviews
    FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active'${term ? " AND (p.name_ar LIKE ? ESCAPE '\\' OR s.name_ar LIKE ? ESCAPE '\\')" : ''}
    ORDER BY reviews ASC, p.id DESC LIMIT 15`, term ? [l, l] : []);
  res.json({ items: rows });
}));

/** A review from a REAL customer who told the shop in person / on WhatsApp / Instagram. Never shown as «مشتري موثّق»: it carries its source instead. */
r.post('/reviews', h((req, res) => {
  const b = z.object({
    productId: z.coerce.number().int().positive(), name: z.string().trim().min(1).max(40), rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().min(3).max(600), source: z.enum(['whatsapp', 'instagram', 'facebook', 'other']),
    fit: z.enum(['small', 'true', 'large']).optional(), consent: z.literal(true),
  }).parse(req.body);
  const p = q.get('SELECT id, store_id FROM products WHERE id=?', [b.productId]);
  if (!p) throw new AppError(404, 'not_found', 'Product not found');
  tx(() => {
    insert('reviews', { store_id: p.store_id, product_id: p.id, order_id: null, name: b.name, rating: b.rating, comment: b.comment, fit: b.fit || null, source: b.source, media_ids: '[]', status: 'published', created_at: nowIso() });
    recomputeRatings(p.id, p.store_id);
  });
  res.status(201).json({ ok: true });
}));

/** «اطلب تقييمات»: preview = how many customers would be asked; POST sends the request. */
r.get('/reviews/request-preview', h((req, res) => {
  const out = requestProductReviews(Number(req.query.productId) || 0, { dryRun: true });
  if (!out) throw new AppError(404, 'not_found', 'Product not found');
  res.json(out);
}));
r.post('/reviews/request', h((req, res) => {
  const b = z.object({ productId: z.coerce.number().int().positive() }).parse(req.body);
  checkRateLimit(`admin:review-request:${b.productId}`, { max: 3, windowMs: 3600e3, code: 'rate_limited', message: 'Too many requests for this product, try later.' });
  const out = requestProductReviews(b.productId);
  if (!out) throw new AppError(404, 'not_found', 'Product not found');
  res.json(out);
}));

const reviewPatch = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(600).optional(),
  fit: z.union([z.enum(['small', 'true', 'large']), z.literal('')]).optional(),
  status: z.enum(['published', 'hidden']).optional(),
  reply: z.string().trim().max(500).optional(),
}).refine((v) => Object.keys(v).length > 0);

r.patch('/reviews/:id', h((req, res) => {
  const b = reviewPatch.parse(req.body);
  const rv = q.get('SELECT * FROM reviews WHERE id=?', [Number(req.params.id) || 0]);
  if (!rv) throw new AppError(404, 'not_found', 'Review not found');
  const sets = []; const vals = [];
  const set = (col, v) => { sets.push(`${col}=?`); vals.push(v); };
  let edited = false;
  if (b.name !== undefined && b.name !== rv.name) { set('name', b.name); edited = true; }
  if (b.rating !== undefined && b.rating !== rv.rating) { set('rating', b.rating); edited = true; }
  if (b.comment !== undefined && b.comment !== (rv.comment || '')) { set('comment', b.comment || null); edited = true; }
  if (b.fit !== undefined && (b.fit || null) !== (rv.fit || null)) { set('fit', b.fit || null); edited = true; }
  if (edited) set('edited_at', new Date().toISOString());
  if (b.status !== undefined) set('status', b.status);
  if (b.reply !== undefined) { set('reply', b.reply || null); set('reply_at', b.reply ? new Date().toISOString() : null); }
  if (sets.length) tx(() => { q.run(`UPDATE reviews SET ${sets.join(', ')} WHERE id=?`, [...vals, rv.id]); recomputeRatings(rv.product_id, rv.store_id); });
  res.json({ ok: true });
}));

r.delete('/reviews/:id', h((req, res) => {
  const rv = q.get('SELECT * FROM reviews WHERE id=?', [Number(req.params.id) || 0]);
  if (!rv) throw new AppError(404, 'not_found', 'Review not found');
  tx(() => { q.run('DELETE FROM review_votes WHERE review_id=?', [rv.id]); q.run('DELETE FROM reviews WHERE id=?', [rv.id]); recomputeRatings(rv.product_id, rv.store_id); });
  res.json({ ok: true });
}));

/** Many at once: show / hide / delete / clear_reply. */
r.post('/reviews/bulk', h((req, res) => {
  const b = z.object({ ids: z.array(z.coerce.number().int().positive()).min(1).max(200), action: z.enum(['show', 'hide', 'delete', 'clear_reply']) }).parse(req.body);
  const rows = q.all(`SELECT id, product_id, store_id FROM reviews WHERE id IN (${b.ids.map(() => '?').join(',')})`, b.ids);
  tx(() => {
    for (const rv of rows) {
      if (b.action === 'delete') { q.run('DELETE FROM review_votes WHERE review_id=?', [rv.id]); q.run('DELETE FROM reviews WHERE id=?', [rv.id]); }
      else if (b.action === 'clear_reply') q.run('UPDATE reviews SET reply=NULL, reply_at=NULL WHERE id=?', [rv.id]);
      else q.run('UPDATE reviews SET status=? WHERE id=?', [b.action === 'show' ? 'published' : 'hidden', rv.id]);
    }
    for (const k of new Set(rows.map((x) => `${x.product_id}|${x.store_id}`))) { const [pid, sid] = k.split('|').map(Number); recomputeRatings(pid, sid); }
  });
  res.json({ ok: true, done: rows.length });
}));

/** Site traffic: today / yesterday / last 7 days / all time, per-store visits, sources, peak hours. */
r.get('/traffic', h((_req, res) => { res.json(trafficStats()); }));

/** Visitor journeys: who came, what they opened / searched / hit, where they left. */
const visitorQuery = (qs) => {
  const s = (k) => (typeof qs[k] === 'string' ? qs[k].slice(0, 60) : '');
  return {
    range: ['today', 'yesterday', '7d', '30d'].includes(s('range')) ? s('range') : 'today',
    filter: ['all', 'live', 'search', 'zero', 'error', 'abandoned', 'checkout', 'ordered', 'bounced'].includes(s('filter')) ? s('filter') : 'all',
    term: s('q'), sort: s('sort'), source: s('source'), device: s('device'), kind: s('kind'), contact: s('contact'), push: s('push'), heat: s('heat'), crm: s('crm'), minCart: Number(qs.min_cart) || 0, people: qs.people === '1',
  };
};
/** The filtered list as a spreadsheet (up to 5000 rows). */
r.get('/visitors/export', h((req, res) => {
  const { sessions } = visitorsList({ ...visitorQuery(req.query), limit: 5000 });
  const cell = (v) => { let s = String(v ?? '').replace(/[\r\n]+/g, ' '); if (/^[=+\-@\t]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; }; // a visitor's text must never run as a formula
  const cols = [['الكود', (x) => x.vid.slice(0, 4).toUpperCase()], ['الاسم', (x) => x.name], ['الموبايل', (x) => x.phone], ['بداية الزيارة', (x) => x.started_at], ['آخر حركة', (x) => x.last_seen], ['جاي من', (x) => x.source], ['الحملة', (x) => x.camp], ['الجهاز', (x) => x.device],
    ['المكان', (x) => x.declared_place || [x.city, x.region].filter(Boolean).join(' ')], ['صفحات', (x) => x.pages], ['بحث عن', (x) => x.queries], ['قيمة السلة', (x) => x.cart_value], ['في السلة', (x) => x.cart_items], ['وصل للدفع', (x) => (x.checkouts ? 'نعم' : '')], ['الطلبات', (x) => x.order_numbers], ['درجة الاهتمام', (x) => x.score], ['المتابعة', (x) => CRM_STATUS[x.crm_status] || ''], ['ملاحظة', (x) => x.crm_note]];
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="twist-visitors.csv"', 'Cache-Control': 'no-store' });
  res.send(`\uFEFF${[cols.map((c) => cell(c[0])).join(','), ...sessions.map((x) => cols.map((c) => cell(c[1](x))).join(','))].join('\r\n')}`);
}));
r.get('/visitors', h((req, res) => {
  const v = visitorQuery(req.query);
  const page = Math.max(1, Number(req.query.page) || 1);
  const list = visitorsList({ ...v, limit: 30, offset: (page - 1) * 30 });
  res.json({ ...list, page, pages: Math.max(1, Math.ceil(list.total / 30)), stats: page === 1 ? visitorsStats({ range: v.range }) : undefined, alerts: page === 1 ? alertsView() : undefined });
}));
r.get('/visitors/insights', h((req, res) => { res.json(journeyInsights({ range: ['today', 'yesterday', '7d', '30d'].includes(String(req.query.range)) ? String(req.query.range) : '7d' })); }));
r.get('/visitors/extras', h((req, res) => { res.json(journeyExtras({ range: ['today', 'yesterday', '7d', '30d'].includes(String(req.query.range)) ? String(req.query.range) : '7d' })); }));
r.get('/visitors/abandoned', h((req, res) => { res.json(abandonedCarts({ range: ['today', 'yesterday', '7d', '30d'].includes(String(req.query.range)) ? String(req.query.range) : '7d', limit: Number(req.query.limit) || 8 })); }));
r.get('/visitors/auto', h((_req, res) => { res.json(autoSettings()); }));
r.put('/visitors/auto', h((req, res) => {
  const d = z.object({ silent_on: z.boolean().optional(), auto_on: z.boolean().optional(), auto1_min: z.coerce.number().optional(), auto2_on: z.boolean().optional(), auto2_hours: z.coerce.number().optional(), auto2_kind: z.enum(['percentage', 'fixed', 'free_shipping']).optional(), auto2_value: z.coerce.number().optional(), auto2_days: z.coerce.number().optional() }).parse(req.body);
  const out = saveAutoSettings(d);
  if (d.auto_on) { try { sweepAuto(); } catch { /* the 5-minute sweep retries */ } }
  res.json(out);
}));
/** People who came in and never allowed notifications: who they are, the best way to reach each one, and a message that waits for them on the site. */
const silentRange = z.enum(['today', '7d', '30d']).catch('7d');
r.get('/visitors/silent', h((req, res) => {
  res.json(silentVisitors({ range: silentRange.parse(req.query.range), segment: SILENT_SEGMENTS[String(req.query.segment)] ? String(req.query.segment) : 'cart', page: Math.max(1, Number(req.query.page) || 1) }));
}));
r.post('/visitors/silent/message', h((req, res) => {
  const d = z.object({ sids: z.array(z.string().regex(/^[A-Za-z0-9]{10,32}$/)).min(1).max(200).optional(), range: z.enum(['today', '7d', '30d']).default('7d'), segment: z.enum(['cart', 'viewed', 'all']).default('cart'), kind: z.enum(['none', 'percentage', 'fixed', 'free_shipping']).default('none'), value: z.coerce.number().int().min(0).max(5000).default(0), days: z.coerce.number().int().min(1).max(30).default(3), min_subtotal: z.coerce.number().int().min(0).max(100000).default(0), title: z.string().trim().min(3).max(90), body: z.string().trim().max(400).default(''), dry_run: z.boolean().default(false) }).parse(req.body);
  res.json({ ok: true, ...messageSilent(d) });
}));
r.get('/visitors/feed', h((_req, res) => { res.json(liveFeed()); }));
r.get('/visitors/alerts', h((_req, res) => { res.json(alertsView()); }));
r.post('/visitors/alerts/seen', h((_req, res) => { markAlertsSeen(); res.json({ ok: true }); }));
r.get('/visitors/by-order/:number', h((req, res) => { res.json({ visit: visitByOrder(req.params.number) }); }));
r.get('/visitors/recovery-stats', h((req, res) => { res.json(recoveryStats({ days: Number(req.query.days) || 30 })); }));
r.get('/visitors/wa-ready', h((req, res) => { res.json({ ready: cartWaReady(), styles: cartWaStyles() }); }));
r.post('/visitors/:sid/offer', h(async (req, res) => {
  const d = z.object({ kind: z.enum(['none', 'percentage', 'fixed', 'free_shipping']).default('none'), value: z.coerce.number().int().min(0).max(5000).default(0), days: z.coerce.number().int().min(1).max(30).default(3), min_subtotal: z.coerce.number().int().min(0).max(100000).default(0), message: z.string().trim().min(3).max(600), push: z.boolean().default(true), wa_style: z.enum(['calm', 'gift', 'urgent']).optional() }).parse(req.body);
  const { wa_style: waStyle, ...offer } = d;
  if (waStyle) {
    if (!cartWaStyles()[waStyle]) throw new AppError(409, 'wa_not_configured', 'قالب الواتساب ده مش متفعّل لسه.');
    if ((waStyle === 'calm') !== (offer.kind === 'none')) throw new AppError(422, 'validation_failed', 'القالب الهادي للعرض من غير خصم، وقالب الهدية/الاستعجال للعرض بخصم.');
  }
  const r0 = sendOffer(req.params.sid, offer);
  if (!waStyle) return res.json(r0);
  const { wa, ...out } = r0;
  try {
    if (!out.phone) throw new Error('مفيش رقم للزائر ده');
    if (isOptedOut({ phone: out.phone })) throw new Error('العميل طلب إيقاف الرسايل التسويقية');
    await sendCartTemplate({ phone: out.phone, style: waStyle, ...wa, code: out.code });
    q.run("UPDATE visit_sessions SET offer_channel = COALESCE(offer_channel,'') || '+wa_template' WHERE id=?", [req.params.sid]);
    res.json({ ...out, wa_sent: true });
  } catch (e) { res.json({ ...out, wa_sent: false, wa_error: String(e.message || e).slice(0, 220) }); }
}));
r.put('/visitors/:sid/crm', h((req, res) => {
  const d = z.object({ status: z.enum(['', ...Object.keys(CRM_STATUS)]).optional(), note: z.string().max(500).optional(), starred: z.boolean().optional(), follow_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional() }).parse(req.body);
  res.json({ crm: saveCrm(req.params.sid, d) });
}));
r.get('/visitors/:sid', h((req, res) => {
  const d = visitorDetail(req.params.sid);
  if (!d) throw new AppError(404, 'not_found', 'visit not found');
  res.json(d);
}));

r.get('/reports/stores', h((req, res) => {
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const stores = q.all("SELECT s.id, s.slug, s.name_ar, s.phone, s.created_at, s.status, s.hidden, s.featured, s.commission_rate_override AS own_rate, u.name AS owner_name FROM stores s LEFT JOIN users u ON u.id=s.owner_id");
  const orders = q.all(`SELECT o.store_id, o.status, o.total, o.platform_discount, o.delivery_by, o.created_at,
      (SELECT MIN(e.created_at) FROM order_events e WHERE e.order_id=o.id AND e.status='confirmed') AS confirmed_at,
      (SELECT MIN(e.created_at) FROM order_events e WHERE e.order_id=o.id AND e.status='delivered') AS delivered_at
    FROM orders o WHERE o.created_at >= ?`, [since]);
  const by = new Map(stores.map((s) => [s.id, []]));
  for (const o of orders) by.get(o.store_id)?.push(o);
  const now = Date.now();
  const rows = stores.map((s) => {
    const os = by.get(s.id) || [];
    const live = os.filter((o) => o.status !== 'cancelled');
    const cancelled = os.length - live.length;
    const confirmMin = avg(os.filter((o) => o.confirmed_at).map((o) => (ts(o.confirmed_at) - ts(o.created_at)) / 60000).filter((m) => m >= 0));
    const deliverHrs = avg(os.filter((o) => o.delivered_at).map((o) => (ts(o.delivered_at) - ts(o.created_at)) / 3600000).filter((m) => m >= 0));
    const overdue = os.filter((o) => o.status === 'pending' && now - ts(o.created_at) > 2 * 3600e3).length;
    const revenue = live.reduce((a, o) => a + o.total, 0);
    const out = {
      id: s.id, slug: s.slug, name: s.name_ar, owner: s.owner_name, phone: s.phone, status: s.status, hidden: !!s.hidden, featured: !!s.featured, commissionRate: s.own_rate == null ? null : Number(s.own_rate),
      orders: os.length, revenue, avgOrder: live.length ? Math.round(revenue / live.length) : 0,
      cancelled, cancelRate: os.length ? Math.round((cancelled / os.length) * 100) : 0,
      confirmMinutes: confirmMin == null ? null : Math.round(confirmMin), deliverHours: deliverHrs == null ? null : Math.round(deliverHrs * 10) / 10,
      overdue, platformOrders: os.filter((o) => o.delivery_by === 'platform').length,
      owed: os.filter((o) => o.status !== 'cancelled').reduce((a, o) => a + (o.platform_discount || 0), 0),
    };
    const flags = [];
    if (overdue > 0) flags.push('overdue');
    else if (out.confirmMinutes != null && out.confirmMinutes > 60) flags.push('slow');
    if (out.orders >= 5 && out.cancelRate >= 20) flags.push('cancels');
    if (out.orders === 0 && now - ts(s.created_at) > 7 * 864e5) flags.push('quiet');
    return { ...out, flags };
  });
  const all = rows.reduce((a, r2) => ({ orders: a.orders + r2.orders, revenue: a.revenue + r2.revenue, cancelled: a.cancelled + r2.cancelled, owed: a.owed + r2.owed }), { orders: 0, revenue: 0, cancelled: 0, owed: 0 });
  const mins = rows.filter((r2) => r2.confirmMinutes != null);
  res.json({
    days,
    totals: { ...all, cancelRate: all.orders ? Math.round((all.cancelled / all.orders) * 100) : 0, confirmMinutes: mins.length ? Math.round(mins.reduce((a, r2) => a + r2.confirmMinutes, 0) / mins.length) : null, stores: rows.length, needAttention: rows.filter((r2) => r2.flags.length).length },
    items: rows.sort((a, b) => b.revenue - a.revenue),
  });
}));

/* ---------------------------------------------------------- platform coupons (funded by Twist) */

const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,20}$/, 'code_invalid'),
  type: z.enum(['percentage', 'fixed', 'free_shipping']),
  value: z.coerce.number().int().min(0).max(100000).default(0),
  max_discount: z.coerce.number().int().min(1).max(100000).nullable().optional(),
  min_subtotal: z.coerce.number().int().min(0).max(1_000_000).default(0),
  first_order_only: z.boolean().default(false),
  per_phone_limit: z.coerce.number().int().min(1).max(100).default(1),
  title_ar: z.string().trim().min(2).max(80),
  title_en: z.string().trim().min(2).max(80),
  starts_at: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).nullable().optional(),
  ends_at: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).nullable().optional(),
  usage_limit: z.coerce.number().int().min(1).max(1_000_000).nullable().optional(),
  promoted: z.boolean().default(false),
  active: z.boolean().default(true),
}).superRefine((d, ctx) => {
  if (d.type === 'percentage' && (d.value < 1 || d.value > 100)) ctx.addIssue({ code: 'custom', path: ['value'], message: 'percent_range' });
  if (d.type === 'fixed' && d.value < 1) ctx.addIssue({ code: 'custom', path: ['value'], message: 'value_required' });
});
const couponRow = (d) => ({
  code: d.code, type: d.type, value: d.type === 'free_shipping' ? 0 : d.value, max_discount: d.type === 'percentage' ? d.max_discount || null : null, min_subtotal: d.min_subtotal,
  first_order_only: d.first_order_only ? 1 : 0, per_phone_limit: d.per_phone_limit, title_ar: d.title_ar, title_en: d.title_en,
  starts_at: d.starts_at || null, ends_at: d.ends_at || null, usage_limit: d.usage_limit || null, promoted: d.promoted ? 1 : 0, active: d.active ? 1 : 0,
});

r.get('/coupons', h((_req, res) => {
  const rows = q.all(`SELECT c.*, (SELECT COUNT(*) FROM orders o WHERE UPPER(o.coupon_code)=UPPER(c.code) AND o.platform_discount>0 AND o.status<>'cancelled') AS orders_count,
      (SELECT COALESCE(SUM(o.platform_discount),0) FROM orders o WHERE UPPER(o.coupon_code)=UPPER(c.code) AND o.platform_discount>0 AND o.status<>'cancelled') AS discount_total
    FROM platform_coupons c ORDER BY c.active DESC, c.id DESC`);
  res.json({ items: rows.map((c) => ({ ...c, first_order_only: !!c.first_order_only, promoted: !!c.promoted, active: !!c.active })) });
}));
r.post('/coupons', h((req, res) => {
  const d = couponSchema.parse(req.body);
  if (q.val('SELECT id FROM platform_coupons WHERE UPPER(code)=?', [d.code])) throw new AppError(422, 'validation_failed', 'Code already used', { code: 'code_taken' });
  if (d.promoted) q.run('UPDATE platform_coupons SET promoted=0');
  res.status(201).json({ id: insert('platform_coupons', couponRow(d)) });
}));
r.put('/coupons/:id', h((req, res) => {
  const c = q.get('SELECT id FROM platform_coupons WHERE id=?', [Number(req.params.id)]);
  if (!c) throw new AppError(404, 'not_found', 'Coupon not found.');
  const d = couponSchema.parse(req.body);
  if (q.val('SELECT id FROM platform_coupons WHERE UPPER(code)=? AND id<>?', [d.code, c.id])) throw new AppError(422, 'validation_failed', 'Code already used', { code: 'code_taken' });
  if (d.promoted) q.run('UPDATE platform_coupons SET promoted=0 WHERE id<>?', [c.id]);
  update('platform_coupons', c.id, couponRow(d));
  res.json({ id: c.id });
}));
r.delete('/coupons/:id', h((req, res) => {
  const c = q.get('SELECT id, usage_count FROM platform_coupons WHERE id=?', [Number(req.params.id)]);
  if (!c) throw new AppError(404, 'not_found', 'Coupon not found.');
  if (c.usage_count > 0) { update('platform_coupons', c.id, { active: 0, promoted: 0 }); return res.json({ deactivated: true }); } // keep history for settlement
  q.run('DELETE FROM platform_coupons WHERE id=?', [c.id]);
  res.json({ deleted: true });
}));

const SERVICE_STATUSES = ['new', 'contacted', 'scheduled', 'done', 'cancelled'];
r.get('/services', h((req, res) => {
  const status = String(req.query.status || 'all');
  const where = SERVICE_STATUSES.includes(status) ? 'WHERE r.status=?' : '';
  const rows = q.all(`SELECT r.*, s.name_ar AS store_name, s.slug, s.phone AS store_phone, s.address_ar AS store_address
    FROM service_requests r JOIN stores s ON s.id=r.store_id ${where} ORDER BY (r.status='new') DESC, r.created_at DESC LIMIT 200`, where ? [status] : []);
  const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM service_requests GROUP BY status').map((x) => [x.status, x.c]));
  counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
  res.json({ items: rows, counts });
}));
r.patch('/services/:id', h((req, res) => {
  const body = z.object({ status: z.enum(SERVICE_STATUSES).optional(), admin_note: z.string().trim().max(500).optional() }).parse(req.body);
  const row = q.get('SELECT id FROM service_requests WHERE id=?', [Number(req.params.id)]);
  if (!row) throw new AppError(404, 'not_found', 'Request not found.');
  update('service_requests', row.id, { status: body.status, admin_note: body.admin_note, updated_at: new Date().toISOString().slice(0, 19).replace('T', ' ') });
  res.json({ id: row.id });
}));

const demoPasswordsUnchanged = () => {
  return Boolean(q.val("SELECT 1 FROM users WHERE role='owner' AND must_change_password=1 LIMIT 1"));
};

r.get('/status', h((_req, res) => {
  const insecureJwt = Boolean(config.jwtSecretInsecure || config.jwtSecret.startsWith('dev-only') || config.jwtSecret.length < 32);
  res.json({
    backup: lastBackup(), backupDir: !!config.backupDir, offsite: { enabled: offsiteEnabled, last: lastOffsite() }, mediaR2Enabled: r2Enabled,
    whatsappConfigured: isWhatsAppConfigured(), template: config.wa.template, registrationOpen: config.allowRegister,
    env: config.env, node: process.version, uptimeSec: Math.round(process.uptime()),
    observability: getObservabilityMetrics(),
    jobs: listJobStatuses(),
    checks: [
      { id: 'jwt', ok: !insecureJwt, label: 'JWT_SECRET قوي ومتغيّر', fix: 'اضبط JWT_SECRET بقيمة عشوائية طويلة (32+ حرف).' },
      { id: 'admin', ok: config.adminKey.length >= 16, label: 'ADMIN_KEY قوي (16+ حرف)', fix: 'اضبط ADMIN_KEY بقيمة طويلة.' },
      { id: 'totp', ok: !!config.adminTotpSecret, label: 'تأكيد خطوتين لدخول الأدمن', fix: 'شغّل npm run admin-totp -w server واضبط ADMIN_TOTP_SECRET.' },
      { id: 'backup', ok: !!lastBackup() && Date.now() - Date.parse(lastBackup().at) < 36 * 3600e3, label: 'نسخة احتياطية يومية (قاعدة البيانات + الصور)', fix: 'اضبط BACKUP_DIR على مجلد على قرص دائم.' },
      { id: 'offsite', ok: offsiteEnabled && !!lastOffsite() && Date.now() - Date.parse(lastOffsite().at) < 36 * 3600e3, label: 'نسخة احتياطية خارج السيرفر (Cloudflare R2 خاص)', fix: 'اضبط R2_ACCOUNT_ID وBACKUP_R2_BUCKET وR2_ACCESS_KEY_ID وR2_SECRET_ACCESS_KEY (أو مفاتيح النسخ المخصصة)، وتأكد أن الـ bucket خاص والمفاتيح لها صلاحية الكتابة عليه. CF_AI_TOKEN ليس مفتاح R2.' },
      { id: 'media-r2', ok: r2Enabled, optional: true, label: 'تخزين صور المنتجات على Cloudflare R2', fix: 'لو رفع الصور بيفشل، راجع R2_ACCOUNT_ID وR2_BUCKET وR2_ACCESS_KEY_ID وR2_SECRET_ACCESS_KEY وR2_PUBLIC_URL. استخدم bucket الصور العام banha-media، وخلي BACKUP_R2_BUCKET خاصاً للنسخ فقط.' },
      { id: 'demo-pw', ok: !demoPasswordsUnchanged(), label: 'باسورد حساب تاون ستايل التجريبي اتغيّر', fix: 'npm run set-password -w server -- townstyle@banhalook.app' },
      { id: 'register', ok: true, label: 'التسجيل الذاتي للمحلات شغال (المحل بيفضل «قيد المراجعة» لحد موافقتك)', fix: '' },
      { id: 'prod', ok: config.env === 'production', label: 'NODE_ENV=production', fix: 'اضبط NODE_ENV=production.' },
      { id: 'wa', ok: isWhatsAppConfigured(), label: 'واتساب API متوصل (اختياري)', optional: true, fix: 'اضبط WA_TOKEN و WA_PHONE_ID.' },
    ],
  });
}));

r.get('/metrics', h((req, res) => {
  let dbBytes = null;
  try { dbBytes = fs.statSync(config.dbFile).size; } catch { dbBytes = null; }
  if (req.query.format === 'prometheus' || (req.headers.accept || '').includes('text/plain')) {
    return res.type('text/plain; version=0.0.4').send(formatPrometheusMetrics({ dbBytes }));
  }
  res.json({
    ...getObservabilityMetrics(),
    dbBytes,
    jobs: listJobStatuses(),
  });
}));

// Hosting/storage snapshot for admins. Cloudflare R2 metrics cover the account and may lag recent writes.
let r2MetricsCache = { at: 0, value: null };
r.get('/resources', h(async (_req, res) => {
  let disk = null;
  let database = null;
  const root = path.dirname(path.resolve(config.dbFile));
  try {
    const stat = fs.statfsSync(root);
    const totalBytes = Number(stat.blocks) * Number(stat.bsize);
    const freeBytes = Number(stat.bavail) * Number(stat.bsize);
    disk = { path: root, totalBytes, freeBytes, usedBytes: Math.max(0, totalBytes - freeBytes), source: 'database-volume' };
  } catch (error) { disk = { path: root, error: error.message }; }
  try {
    const stat = fs.statSync(config.dbFile);
    database = { bytes: stat.size, modifiedAt: stat.mtime.toISOString() };
  } catch (error) { database = { error: error.message }; }

  const memory = process.memoryUsage();
  const accountId = process.env.CF_ACCOUNT_ID || config.r2.accountId;
  const token = process.env.CF_R2_METRICS_TOKEN || '';
  let r2 = { configured: false, accountId: !!accountId, error: null };
  if (accountId && token) {
    if (!r2MetricsCache.value || Date.now() - r2MetricsCache.at > 5 * 60e3) {
      try {
        const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/r2/metrics`, {
          headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000),
        });
        const payload = await response.json();
        if (!response.ok || !payload.success) throw new Error(payload.errors?.[0]?.message || `Cloudflare API ${response.status}`);
        const standard = payload.result?.standard?.published || {};
        const infrequent = payload.result?.infrequentAccess?.published || {};
        r2MetricsCache = { at: Date.now(), value: {
          standardBytes: Number(standard.payloadSize || 0) + Number(standard.metadataSize || 0),
          standardObjects: Number(standard.objects || 0),
          infrequentAccessBytes: Number(infrequent.payloadSize || 0) + Number(infrequent.metadataSize || 0),
          infrequentAccessObjects: Number(infrequent.objects || 0),
        } };
      } catch (error) { r2 = { configured: true, accountId: true, error: error.message }; }
    }
    if (r2MetricsCache.value) r2 = { configured: true, accountId: true, ...r2MetricsCache.value, measuredAt: new Date(r2MetricsCache.at).toISOString() };
  }
  res.json({ disk, database, memory: { rssBytes: memory.rss, heapUsedBytes: memory.heapUsed, heapTotalBytes: memory.heapTotal }, r2, checkedAt: new Date().toISOString() });
}));

r.get('/broken-links', h((req, res) => {
  let items = [];
  try {
    items = q.all(`
      SELECT path, referrer, user_agent, COUNT(*) AS hits, MAX(created_at) AS last_hit
      FROM not_found_logs
      GROUP BY path
      ORDER BY hits DESC
      LIMIT 100
    `);
  } catch { items = []; }
  res.json({ items });
}));

r.post('/slug-redirects', h((req, res) => {
  const { sourcePath, targetPath, statusCode = 301, kind = 'product' } = req.body || {};
  if (!sourcePath || !targetPath) throw badRequest('missing_fields', 'sourcePath and targetPath required');
  q.run(`
    INSERT INTO slug_redirects (kind, source_path, target_path, status_code)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(source_path) DO UPDATE SET target_path=?, status_code=?
  `, [kind, sourcePath, targetPath, statusCode, targetPath, statusCode]);
  res.json({ ok: true, sourcePath, targetPath, statusCode });
}));

/* ---- Gemini: how much of the daily free limit is used (photo checks + Moda) ---- */
r.get('/ai-usage', h((_req, res) => res.json({ gemini: geminiUsage({ configured: providerReady.gemini() }) })));
r.put('/ai-usage', h((req, res) => {
  const b = z.object({ geminiDailyLimit: z.coerce.number().int().min(0).max(1000000) }).parse(req.body);
  saveGeminiLimit(b.geminiDailyLimit);
  res.json({ gemini: geminiUsage({ configured: providerReady.gemini() }) });
}));

/* ---- stylist chat settings ---- */
r.get('/whatsapp', h((_req, res) => res.json(waSettingsView())));
r.put('/whatsapp', h((req, res) => {
  const s = z.string().trim().max(400).optional();
  const b = z.object({ token: s, phoneId: z.string().trim().regex(/^\d{0,30}$/).optional(), template: s, customerTemplate: s, sourcingTemplate: s, ownerBtnTemplate: s, customerBtnTemplate: s, authTemplate: s, platformTemplate: s, serviceTemplate: s, alertTemplate: s, lang: z.string().trim().max(10).optional() }).parse(req.body || {});
  saveWaSettings(b);
  res.json(waSettingsView());
}));
r.get('/whatsapp/usage', h((req, res) => res.json(waUsage(Number(req.query.days) || 30))));
r.put('/whatsapp/rates', h((req, res) => {
  const n = z.coerce.number().min(0).max(1000);
  const b = z.object({ utility: n.optional(), authentication: n.optional(), marketing: n.optional(), service: n.optional(), fx: n.optional() }).parse(req.body || {});
  saveWaRates(b);
  res.json(waUsage(Number(req.query.days) || 30));
}));
/* ---- Twist-wide sale campaigns (Black Friday discount + free shipping) ---- */
const campaignBody = z.object({
  kind: z.enum(['discount', 'shipping']).optional(), name: z.string().max(80).optional(), status: z.enum(['draft', 'active', 'ended']).optional(),
  startsAt: z.number().optional(), endsAt: z.number().optional(), announceAt: z.number().nullable().optional(), showHype: z.boolean().optional(), hype: z.record(z.string().max(20), z.string().max(100)).optional(), badge: z.object({ mode: z.enum(['all', 'percent', 'custom', 'none']).optional(), title: z.string().max(10).optional(), sub: z.string().max(24).optional(), chips: z.array(z.string().max(40)).max(4).optional() }).optional(), percent: z.number().min(0).max(90).optional(),
  deptPercent: z.record(z.string().max(40), z.number().min(0).max(90)).optional(), mode: z.enum(['best', 'skip', 'override', 'stack']).optional(),
  allowCoupons: z.boolean().optional(), respectExcl: z.boolean().optional(), minSubtotal: z.number().min(0).optional(),
  storeIds: z.array(z.number()).max(500).optional(), excludeStoreIds: z.array(z.number()).max(500).optional(), budget: z.number().min(0).optional(),
  headline: z.string().max(80).optional(), sub: z.string().max(140).optional(),
  theme: z.enum(CAMPAIGN_THEMES).optional(), // نفس قايمة الأشكال اللي بيقبلها المحرك (فيها «twice» بتاعة «وفّرها مرتين») color1: z.string().max(9).optional(), color2: z.string().max(9).optional(), fallGlyphs: z.string().max(40).optional(), fallDensity: z.enum(['off', 'low', 'medium', 'high']).optional(), fallSpeed: z.enum(['calm', 'normal', 'lively']).optional(),
  showBar: z.boolean().optional(), showFall: z.boolean().optional(), fallStyle: z.enum(['percent', 'tags', 'coins', 'stars', 'snow']).optional(), showHero: z.boolean().optional(),
}).passthrough();
const campErr = (r) => {
  if (!r.error) return false;
  const msg = { not_found: 'الحملة مش موجودة', ends_before_start: 'وقت النهاية لازم يكون بعد البداية', percent_required: 'اكتب نسبة الخصم (عامة أو لقسم)', overlap: `فيه حملة تانية شغالة في نفس الوقت: ${r.with?.name || ''}`, already_over: 'الحملة دي وقتها خلص', has_orders: 'الحملة عليها طلبات — اقفلها بدل ما تمسحها' }[r.error] || r.error;
  throw new AppError(r.error === 'not_found' ? 404 : 400, r.error, msg);
};
r.get('/sale-campaigns', h((_req, res) => res.json({ campaigns: listCampaigns(), stores: q.all("SELECT id, name_ar AS name FROM stores WHERE status='active' ORDER BY name_ar"), departments: q.all('SELECT slug, name_ar AS name FROM departments WHERE active=1 ORDER BY sort, id') })));
r.post('/sale-campaigns/estimate', h((req, res) => res.json(estimateCampaign(campaignBody.parse(req.body || {})))));
r.post('/sale-campaigns', h((req, res) => { const out = saveCampaign(campaignBody.parse(req.body || {})); campErr(out); res.json(out); }));
r.put('/sale-campaigns/:id', h((req, res) => { const out = saveCampaign(campaignBody.parse(req.body || {}), Number(req.params.id)); campErr(out); res.json(out); }));
r.post('/sale-campaigns/:id/status', h((req, res) => { const { status } = z.object({ status: z.enum(['draft', 'active', 'ended']) }).parse(req.body); const out = setCampaignStatus(Number(req.params.id), status); campErr(out); res.json(out); }));
r.get('/sale-campaigns/:id/report', h((req, res) => { const out = campaignReport(Number(req.params.id)); if (!out) return res.status(404).json({ error: 'not_found' }); res.json(out); }));
r.delete('/sale-campaigns/:id', h((req, res) => { const out = deleteCampaign(Number(req.params.id)); campErr(out); res.json(out); }));

r.get('/whatsapp/quota', h((_req, res) => res.json(quotaView())));
r.put('/whatsapp/quota', h((req, res) => {
  const n = z.coerce.number().int().min(0).max(100000);
  const body = z.object({ default: n.optional(), store_id: z.coerce.number().int().positive().optional(), limit: n.nullable().optional(), enabled: z.boolean().optional(), store_enabled: z.boolean().optional(), botNumber: z.string().max(20).optional(), planPrice: z.string().max(40).optional(), message: z.object({ upg: z.string().max(600).optional(), limit: z.string().max(600).optional(), off: z.string().max(600).optional() }).optional() }).parse(req.body || {});
  res.json(setQuota(body));
}));
r.post('/whatsapp/test-order', h(async (req, res) => {
  const b = z.object({ order: z.string().trim().min(1).max(40), to: z.string().trim().min(8).max(20), kind: z.enum(['owner', 'customer']) }).parse(req.body || {});
  const o = q.get('SELECT id, number, store_id FROM orders WHERE number=? OR id=?', [b.order, /^\d+$/.test(b.order) ? Number(b.order) : -1]);
  if (!o) throw new AppError(404, 'order_not_found', 'الأوردر مش موجود');
  try {
    if (b.kind === 'customer') return res.json(await sendCustomerOrderTest(o.id, b.to));
    const store = q.get('SELECT * FROM stores WHERE id=?', [o.store_id]);
    if (!store) throw new Error('المحل مش موجود');
    const out = await sendNewOrderAlert(store, o.id, b.to);
    if (!out.sent) throw new Error(out.skipped === 'not_configured' ? 'التوكن أو Phone ID مش مضبوطين' : `ما اتبعتش: ${out.skipped}`);
    return res.json({ ...out, order: o.number });
  } catch (e) { throw new AppError(422, 'wa_test_failed', String(e.message || e)); }
}));
r.post('/whatsapp/test', h(async (req, res) => {
  const b = z.object({ to: z.string().trim().min(8).max(20), template: z.string().trim().regex(/^[A-Za-z0-9_]{1,200}$/).optional().or(z.literal('')), vars: z.number().int().min(0).max(10).optional() }).parse(req.body || {});
  try { res.json(await sendWaTest(b.to, { template: b.template, vars: b.vars })); } catch (e) { throw new AppError(422, 'wa_test_failed', String(e.message || e)); }
}));
r.get('/stylist', h((_req, res) => res.json(stylistStatus())));
r.get('/stylist/test/:provider', h(async (req, res) => {
  if (!['anthropic', 'gemini', 'cloudflare', 'extra', 'groq', 'mistral', 'sambanova', 'openrouter', 'nvidia', 'cerebras', 'qwen', 'huggingface', 'scaleway', 'cohere'].includes(req.params.provider)) throw new AppError(400, 'bad_provider', 'Unknown provider');
  res.json(await testProvider(req.params.provider));
}));
r.put('/stylist', h((req, res) => {
  const b = z.object({ enabled: z.boolean().optional(), provider: z.enum(['anthropic', 'cloudflare']).optional(), dailyFree: z.coerce.number().int().min(0).max(1000).optional(), nameAr: z.string().trim().min(2).max(20).optional(), nameEn: z.string().trim().min(2).max(20).optional() }).parse(req.body);
  const current = stylistStatus().provider;
  if (b.provider && b.provider !== current && !providerReady[b.provider]()) {
    throw new AppError(400, 'stylist_provider_not_configured', 'Configure the selected AI provider credentials before switching to it.');
  }
  saveStylistSettings(b);
  res.json(stylistStatus());
}));

/* ---- Twila's admin-taught style memory ---- */
const trainingPieceSchema = z.object({ label: z.string().trim().min(1).max(50), productId: z.coerce.number().int().positive() });
const trainingExampleSchema = z.object({
  audience: z.enum(['women', 'men', 'kids']), age: z.string().trim().max(40).optional().default(''),
  occasion: z.string().trim().min(2).max(80), lesson: z.string().trim().max(300).optional().default(''),
  pieces: z.array(trainingPieceSchema).min(2).max(8),
});
const trainingLessonSchema = z.object({
  topic: z.string().trim().max(80).optional().default(''), question: z.string().trim().min(4).max(400),
  answer: z.string().trim().min(10).max(1000), tags: z.string().trim().max(160).optional().default(''),
});
r.get('/stylist/training', h((_req, res) => res.json(stylistTrainingSettings())));
r.get('/stylist/kb', h((_req, res) => res.json(kbStatus())));
r.get('/stylist/kb/:kind/download', h((req, res) => {
  const text = kbDownload(req.params.kind);
  if (!text) throw new AppError(404, 'not_found', 'Not found.');
  res.set('Content-Type', 'application/json; charset=utf-8').set('Content-Disposition', `attachment; filename="${req.params.kind === 'bridge' ? 'kb_bridge' : 'fashion_kb'}.json"`).send(text);
}));
r.put('/stylist/kb/:kind', h((req, res) => {
  const out = saveKb(req.params.kind, req.body?.json);
  if (!out.ok) throw new AppError(400, 'kb_invalid', out.errors.join(' — '), { errors: out.errors });
  res.json(out.status);
}));
r.delete('/stylist/kb/:kind', h((req, res) => res.json(resetKb(req.params.kind))));
r.put('/stylist/training', h((req, res) => {
  const body = z.object({ guidance: z.string().trim().max(5000) }).parse(req.body);
  res.json(saveStylistTrainingGuidance(body.guidance));
}));
r.post('/stylist/training/examples', h((req, res) => {
  const body = trainingExampleSchema.parse(req.body);
  try {
    const saved = addStylistTrainingExample(body);
    res.status(saved.added ? 201 : 200).json(saved);
  } catch (error) {
    if (error.code === 'training_products_unavailable') throw new AppError(422, 'validation_failed', 'One or more selected products are no longer available. Refresh the product list.');
    throw error;
  }
}));
r.delete('/stylist/training/examples/:id', h((req, res) => res.json(deleteStylistTrainingExample(String(req.params.id).slice(0, 80)))));
r.post('/stylist/training/lessons', h((req, res) => {
  const lesson = trainingLessonSchema.parse(req.body);
  const saved = addStylistTrainingLesson(lesson);
  res.status(saved.added ? 201 : 200).json(saved);
}));
r.delete('/stylist/training/lessons/:id', h((req, res) => res.json(deleteStylistTrainingLesson(String(req.params.id).slice(0, 80)))));
r.post('/stylist/training/lessons/:id/approve', h((req, res) => {
  const lesson = approveStylistTrainingLesson(String(req.params.id).slice(0, 80));
  if (!lesson) throw new AppError(404, 'lesson_not_found', 'Training lesson not found.');
  res.json({ lesson });
}));

/* ---- deterministic Twila test studio (no external model/API calls) ---- */
const modaLabScenarioSchema = z.object({
  id: z.string().max(80).optional(), name: z.string().trim().max(80).optional().default(''),
  message: z.string().trim().min(2).max(400), expectedGarment: z.string().max(80).optional().default(''),
  expectedAudience: z.enum(['women', 'men', 'boys', 'girls', 'women_hijab']).or(z.literal('')).optional().default(''),
  expectedContext: z.string().max(80).optional().default(''), expectedQuestions: z.array(z.string().max(80)).max(3).optional().default([]),
  forbiddenGarments: z.array(z.string().max(80)).max(12).optional().default([]),
  maxBudget: z.coerce.number().int().positive().max(1000000).nullable().optional().default(null),
  answers: z.record(z.string(), z.union([z.string().max(100), z.number().int(), z.array(z.union([z.string().max(100), z.number().int()])).max(4)])).optional().default({}),
});
r.get('/stylist/lab', h((_req, res) => res.json(modaLabSettings())));
r.post('/stylist/lab/run', h(async (req, res) => {
  const body = modaLabScenarioSchema.omit({ id: true, name: true, answers: true }).extend({
    session: z.record(z.string(), z.any()).nullable().optional(), answers: modaLabScenarioSchema.shape.answers,
    replayAnswers: z.boolean().optional().default(false),
  }).parse(req.body || {});
  const { message, expectedGarment, expectedAudience, maxBudget, expectedContext, expectedQuestions, forbiddenGarments, session, answers, replayAnswers } = body;
  const result = await runModaLabScenario({ message, expectedGarment, expectedAudience, maxBudget, expectedContext, expectedQuestions, forbiddenGarments, session, answers, replayAnswers });
  res.json(result);
}));
r.post('/stylist/lab/run-all', h(async (_req, res) => res.json(await runAllModaLabScenarios())));
r.post('/stylist/lab/scenarios', h((req, res) => {
  const body = modaLabScenarioSchema.parse(req.body || {});
  const settings = modaLabSettings();
  if (body.expectedGarment && !settings.garments.some((item) => item.key === body.expectedGarment)) throw new AppError(422, 'validation_failed', 'Unknown garment type.');
  if (body.expectedContext && !settings.contexts.some((item) => item.key === body.expectedContext)) throw new AppError(422, 'validation_failed', 'Unknown occasion.');
  if (body.expectedQuestions.some((item) => !settings.questionIds.includes(item)) || body.forbiddenGarments.some((item) => !settings.garments.some((garment) => garment.key === item))) throw new AppError(422, 'validation_failed', 'Unknown test expectation.');
  res.status(201).json(saveModaLabScenario(body));
}));
r.delete('/stylist/lab/scenarios/:id', h((req, res) => res.json(deleteModaLabScenario(String(req.params.id).slice(0, 80)))));

r.get('/stylist/feedback', h((_req, res) => res.json({ items: stylistFeedback() })));
r.delete('/stylist/feedback/:id', h((req, res) => res.json({ items: deleteStylistFeedback(String(req.params.id).slice(0, 80)) })));
r.post('/stylist/feedback/:id/lesson', h((req, res) => {
  const body = z.object({ answer: z.string().trim().min(10).max(1000) }).parse(req.body);
  const result = teachFromStylistFeedback(String(req.params.id).slice(0, 80), body.answer);
  if (!result) throw new AppError(404, 'feedback_not_found', 'Feedback not found.');
  res.status(201).json(result);
}));

/* ---- look of the day: AI-picked, manually curated, or hidden ---- */
// صور اللوك بتترفع على /look-of-day/ (saveLookOfDayImage) والقديمة على /homepage-ads/، الاتنين مقبولين.
const lookImageOk = (value) => !value || /\/(look-of-day|homepage-ads)\//.test(value);
const lookPieceSchema = z.object({ label: z.string().trim().min(1).max(50), productId: z.coerce.number().int().positive() });
const lookOutfitSchema = z.object({
  audience: z.enum(['women', 'men', 'kids']),
  age: z.string().trim().max(40).optional().default(''),
  say: z.string().max(700).optional().default(''),
  tips: z.string().max(300).optional().default(''),
  coverImage: z.string().trim().max(500).optional().default('').refine(lookImageOk, 'Invalid look image.'),
  images: z.array(z.string().trim().max(500).refine(lookImageOk, 'Invalid look image.')).max(6).optional().default([]),
  backImage: z.string().trim().max(500).optional().default('').refine(lookImageOk, 'Invalid look image.'), // the same outfit seen from behind (optional: without it the shopper cannot turn the model)
  rightImage: z.string().trim().max(500).optional().default('').refine(lookImageOk, 'Invalid look image.'), // three-quarter view, between front and back (optional)
  leftImage: z.string().trim().max(500).optional().default('').refine(lookImageOk, 'Invalid look image.'),
  occasion: z.string().trim().min(2).max(80),
  pieces: z.array(lookPieceSchema).min(1).max(8), // a set (tracksuit, dress, suit) is a whole outfit in one product
});
const manualLookSchema = z.object({
  showOthers: z.boolean().optional().default(false),
  outfits: z.array(lookOutfitSchema).max(12).default([]),
  coverImage: z.string().trim().max(500).optional().default('').refine(lookImageOk, 'Invalid look image.'), title: z.string().trim().max(100).optional().default(''),
  description: z.string().trim().max(240).optional().default(''), badge: z.string().trim().max(40).optional().default(''),
});
/* ---- اقتراحات تويلا الجاهزة: الأزرار السريعة + الرسائل المثال ---- */
const promptsSchema = z.object({
  hero: z.array(z.object({ ar: z.string().max(60), en: z.string().max(80).optional().default(''), askAr: z.string().max(300), askEn: z.string().max(300).optional().default('') })).max(8),
  chips: z.array(z.object({ ar: z.string().max(300), en: z.string().max(300).optional().default('') })).max(6),
});
r.get('/moda-prompts', h((_req, res) => res.json(adminModaPrompts())));
r.put('/moda-prompts', h((req, res) => res.json(saveModaPrompts(promptsSchema.parse(req.body)))));
r.delete('/moda-prompts', h((_req, res) => res.json(resetModaPrompts())));
r.post('/moda-prompts/ai-suggest', h(async (_req, res) => {
  const call = llmChain();
  if (!call) throw new AppError(503, 'stylist_unavailable', 'الذكاء الاصطناعي مش متاح دلوقتي.');
  try { res.json(await suggestPrompts(call)); }
  catch { throw new AppError(502, 'ai_failed', 'الذكاء الاصطناعي ماطلعش اقتراحات سليمة. جرّب تاني.'); }
}));
r.get('/look-of-day', h((_req, res) => res.json(lookOfDayAdminSettings())));
r.get('/look-of-day/products', h((req, res) => res.json({ items: searchLookOfDayProducts(req.query.q) })));
r.post('/look-of-day/ai-proposal', h(async (_req, res) => {
  try { res.json(await generateLookOfDayProposal()); }
  catch (e) {
    if (e.code === 'look_of_day_no_suggestions') throw new AppError(422, e.code, 'الذكاء الاصطناعي ماطلعش اقتراحات مكتملة للمراجعة. جرّب تاني أو استخدم الاختيار اليدوي.');
    if (e.code === 'stylist_unavailable') throw new AppError(503, e.code, 'الذكاء الاصطناعي مش متاح دلوقتي. مفيش اقتراحات هتتنشر تلقائيًا.');
    throw e;
  }
}));
r.post('/look-of-day/approve-ai', h((_req, res) => {
  try { res.json(approveLookOfDayProposal()); }
  catch (e) {
    if (e.code === 'look_of_day_no_suggestions') throw new AppError(422, e.code, 'مفيش اقتراحات صالحة للاعتماد. ولّد اقتراحات جديدة أو اختار اللوك يدويًا.');
    throw e;
  }
}));
r.delete('/look-of-day/ai-proposal', h((_req, res) => res.json(discardLookOfDayProposal())));
// look photos uploaded before background cutting existed: cut them now, in place (the saved settings only)
r.post('/look-of-day/cut-background', h(async (_req, res) => {
  const current = lookOfDayAdminSettings();
  if (!current.manual?.outfits?.length) return res.json({ changed: 0 });
  const replaced = [];
  // photos this button already cleaned: cleaning one again would shave its outline a little more every press
  let done; try { done = new Set(JSON.parse(q.val("SELECT value FROM app_settings WHERE key='look_cut_done'") || '[]')); } catch { done = new Set(); }
  const kept = new Set();
  const swap = async (url) => {
    if (done.has(url)) { kept.add(url); return url; }
    const next = await recutLookImage(url);
    if (next && next !== url) { replaced.push(url); kept.add(next); }
    return next;
  };
  const outfits = [];
  for (const o of current.manual.outfits) {
    const images = []; for (const img of o.images || []) images.push(await swap(img));
    outfits.push({ ...o, images, coverImage: o.coverImage ? await swap(o.coverImage) : '', backImage: o.backImage ? await swap(o.backImage) : '', rightImage: o.rightImage ? await swap(o.rightImage) : '', leftImage: o.leftImage ? await swap(o.leftImage) : '',
      pieces: o.pieces.map((p) => ({ label: p.label, productId: p.productId })) });
  }
  if (replaced.length) {
    saveLookOfDayAdminSettings({ mode: current.mode, manual: { ...current.manual, outfits } });
    q.run("INSERT INTO app_settings(key,value) VALUES('look_cut_done',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [JSON.stringify([...kept])]);
    for (const old of new Set(replaced)) await removeDeptImage(old);
  }
  res.json({ changed: replaced.length });
}));
r.put('/look-of-day', h(async (req, res) => {
  const body = z.object({ mode: z.enum(['ai', 'manual', 'off']), manual: manualLookSchema.optional() }).parse(req.body);
  if (body.mode === 'manual') {
    if (!body.manual?.outfits.length) throw new AppError(422, 'validation_failed', 'Add at least one complete outfit.');
    const ids = [...new Set(body.manual.outfits.flatMap((outfit) => outfit.pieces.map((piece) => piece.productId)))];
    const valid = q.all(`SELECT p.id FROM products p JOIN stores s ON s.id=p.store_id
      WHERE p.id IN (${ids.map(() => '?').join(',')}) AND p.status='active' AND s.status='active' AND s.hidden=0
        AND (p.track_stock=0 OR p.stock>0)`, ids).map((row) => row.id);
    if (valid.length !== ids.length) throw new AppError(422, 'validation_failed', 'One or more selected products are no longer available. Refresh the product list.');
  }
  const imagesOf = (m) => [m?.coverImage, ...(m?.outfits || []).flatMap((o) => [o.coverImage, o.backImage, o.rightImage, o.leftImage, ...(o.images || [])])].filter(Boolean);
  const previousImages = imagesOf(lookOfDayAdminSettings().manual);
  const saved = saveLookOfDayAdminSettings({ mode: body.mode, manual: body.manual });
  if (body.manual) { const keep = new Set(imagesOf(body.manual)); for (const img of new Set(previousImages)) if (!keep.has(img)) await removeDeptImage(img); }
  res.json(saved);
}));

/* ---- visual search settings (on/off, model, free daily quota) ---- */
r.get('/visual', h((_req, res) => res.json(visualStatus())));
r.get('/visual/feedback', h((_req, res) => {
  const total = q.val("SELECT COUNT(*) FROM visual_feedback WHERE created_at >= datetime('now','-30 days')");
  const items = q.all(`SELECT f.product_id AS id, p.name_ar, s.name_ar AS store_name, COUNT(*) AS votes, MAX(f.model) AS model
    FROM visual_feedback f JOIN products p ON p.id=f.product_id JOIN stores s ON s.id=p.store_id
    WHERE f.created_at >= datetime('now','-30 days') GROUP BY f.product_id ORDER BY votes DESC LIMIT 20`);
  res.json({ total, items });
}));
r.get('/visual/demand', h((req, res) => {
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  res.json({ items: unmetDemand({ days, limit: 20 }), totals: demandTotals({ days }), ownersEnabled: demandForOwnersEnabled() });
}));
r.put('/visual/demand/owners', h((req, res) => {
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  res.json({ ownersEnabled: setDemandForOwners(enabled) });
}));
r.put('/visual', h((req, res) => {
  const body = z.object({ enabled: z.boolean().optional(), model: z.enum(['color', 'jina', 'clip']).optional(), dailyFree: z.coerce.number().int().min(0).max(1000).optional(), minSimilarity: z.coerce.number().int().min(0).max(100).optional() }).parse(req.body);
  if (body.model === 'jina' && !process.env.JINA_API_KEY) throw new AppError(422, 'jina_key_required', 'أضف مفتاح JINA_API_KEY في ملف .env على السيرفر أولًا.');
  saveVisualSettings(body);
  if (body.model) triggerReindex(1000);
  res.json(visualStatus());
}));

/** One-click download of a consistent database copy (for off-site safekeeping). Photos are covered by `npm run backup` / BACKUP_DIR. */
r.get('/backup/db', h((_req, res, next) => {
  const tmp = path.join(os.tmpdir(), `bo-dl-${crypto.randomBytes(6).toString('hex')}.db`);
  snapshotDb(tmp);
  res.download(tmp, `banha-outfit-${new Date().toISOString().slice(0, 10)}.db`, (err) => { fs.rm(tmp, { force: true }, () => {}); if (err) next(err); });
}));
r.post('/backup/offsite', h(async (_req, res) => {
  if (!offsiteEnabled) throw new AppError(400, 'backup_not_configured', 'Configure R2_ACCOUNT_ID, BACKUP_R2_BUCKET, and R2 S3 access key and secret with write access to the private bucket.');
  res.json(await runOffsiteBackup());
}));
r.post('/backup/run', h((_req, res) => {
  if (!config.backupDir) throw new AppError(400, 'backup_not_configured', 'BACKUP_DIR is not set on the server.');
  res.json(runBackup());
}));

/* ---------------------------------------------------------- shopper accounts (support: look up by phone, set a temporary password) */
/** Latest product photos with their quality score (read-only), weakest-first filter for spotting what spoils the look. */
r.get('/photos', h((req, res) => {
  const weak = req.query.weak === '1';
  const rows = q.all(`SELECT m.*, s.slug AS store_slug, s.name_ar AS store_name,
      (SELECT p.id FROM product_media pm JOIN products p ON p.id=pm.product_id WHERE pm.media_id=m.id LIMIT 1) AS product_id,
      (SELECT p.name_ar FROM product_media pm JOIN products p ON p.id=pm.product_id WHERE pm.media_id=m.id LIMIT 1) AS product_name
    FROM media m JOIN stores s ON s.id=m.store_id
    WHERE m.kind='product' ${weak ? 'AND m.quality IS NOT NULL AND m.quality < 50' : ''}
    ORDER BY m.id DESC LIMIT 60`);
  res.json({
    items: rows.map((m) => ({ id: m.id, quality: m.quality, createdAt: m.created_at, store: { slug: m.store_slug, name: m.store_name }, product: m.product_id ? { id: m.product_id, name: m.product_name } : null, media: serializeMedia(m) })),
    total: q.val("SELECT COUNT(*) FROM media WHERE kind='product'"),
    weak: q.val("SELECT COUNT(*) FROM media WHERE kind='product' AND quality IS NOT NULL AND quality < 50"),
  });
}));
r.get('/buyers', h((req, res) => {
  res.json(adminBuyersList({ term: req.query.q, via: req.query.via, sort: req.query.sort, page: req.query.page }));
}));
const custPhone = (v) => { const p = String(v || '').replace(/\D/g, '').replace(/^20(?=1\d{9}$)/, '0'); if (!/^01\d{9}$/.test(p)) throw new AppError(400, 'phone_invalid', 'Invalid mobile number.'); return p; };
r.get('/customers', h((req, res) => {
  res.json(adminCustomersList({ term: req.query.q, filter: req.query.filter, sort: req.query.sort, page: req.query.page }));
}));
r.get('/customers/:phone', h((req, res) => {
  const d = adminCustomerDetail(custPhone(req.params.phone));
  if (!d) throw new AppError(404, 'not_found', 'Customer not found.');
  res.json(d);
}));
r.put('/customers/:phone', h((req, res) => {
  const body = z.object({ blocked: z.boolean().optional(), reason: z.string().trim().max(200).optional(), note: z.string().trim().max(1000).optional() }).parse(req.body);
  res.json(setCustomerFlag(custPhone(req.params.phone), body));
}));
r.put('/buyers/:id/block', h((req, res) => {
  const body = z.object({ blocked: z.boolean(), reason: z.string().trim().max(200).optional() }).parse(req.body);
  const b = q.get('SELECT id, phone FROM buyers WHERE id=?', [Number(req.params.id)]);
  if (!b) throw new AppError(404, 'not_found', 'Account not found.');
  if (/^01\d{9}$/.test(b.phone)) setCustomerFlag(b.phone, { blocked: body.blocked, reason: body.reason }); // block the number: covers guest orders too
  setBuyerBlocked(b.id, body.blocked);
  res.json({ ok: true });
}));
r.get('/buyers/:id', h((req, res) => {
  const d = adminBuyerDetail(Number(req.params.id));
  if (!d) throw new AppError(404, 'not_found', 'Account not found.');
  res.json(d);
}));
r.post('/buyers/:id/reset-password', h((req, res) => {
  const b = q.get('SELECT id FROM buyers WHERE id=?', [Number(req.params.id)]);
  if (!b) throw new AppError(404, 'not_found', 'Account not found.');
  const temp = crypto.randomBytes(5).toString('hex');
  q.run('UPDATE buyers SET password_hash=? WHERE id=?', [bcrypt.hashSync(temp, 10), b.id]);
  res.json({ password: temp });
}));

/* ---------------------------------------------------------- sourcing requests ("not in Banha — we bring it") */
const SRC_STATUSES = ['new', 'quoted', 'approved', 'ordered', 'arrived', 'delivered', 'cancelled'];
r.get('/sourcing', h((req, res) => {
  const status = SRC_STATUSES.includes(String(req.query.status)) ? String(req.query.status) : null;
  const items = q.all(`SELECT * FROM sourcing_requests ${status ? 'WHERE status=?' : ''} ORDER BY (status IN ('new','approved')) DESC, created_at DESC LIMIT 200`, status ? [status] : []);
  const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM sourcing_requests GROUP BY status').map((x) => [x.status, x.c]));
  counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
  res.json({ items: items.map((x) => ({ ...x, asked: (() => { try { return JSON.parse(x.asked_json || '[]'); } catch { return []; } })() })), counts, askReady: sourcingAskReady() });
}));
/** يبعت الطلب (بالصورة، من غير الميزانية ولا بيانات العميل) للمحلات المختارة من واتساب المنصة، ويسجّل مين اتبعتله. */
r.post('/sourcing/:id/ask-stores', h(async (req, res) => {
  if (!sourcingAskReady()) throw new AppError(409, 'wa_not_configured', 'قالب واتساب لطلبات من برّه مش مضبوط. اضبط WA_SOURCING_TEMPLATE.');
  const { storeIds } = z.object({ storeIds: z.array(z.coerce.number().int().positive()).min(1).max(40) }).parse(req.body || {});
  const row = q.get('SELECT * FROM sourcing_requests WHERE id=?', [Number(req.params.id)]);
  if (!row) throw new AppError(404, 'not_found', 'Request not found.');
  const imageUrl = row.photo ? `${config.siteUrl}/api/sourcing/${row.track_token}/photo` : `${config.siteUrl}/brand/twist-512.png`;
  const details = [row.details, row.size && `المقاس: ${row.size}`, row.color && `اللون: ${row.color}`, row.link && `لينك: ${row.link}`].filter(Boolean).join(' | ');
  let asked = []; try { asked = JSON.parse(row.asked_json || '[]'); } catch { asked = []; }
  const results = [];
  for (const id of [...new Set(storeIds)]) {
    const s = q.get("SELECT id, name_ar, name_en, phone, whatsapp FROM stores WHERE id=? AND status='active'", [id]);
    if (!s) { results.push({ id, ok: false, error: 'المحل مش موجود أو موقوف' }); continue; }
    const name = s.name_ar || s.name_en;
    try {
      await sendSourcingAsk({ phone: s.whatsapp || s.phone, storeName: name, title: row.title, details, imageUrl });
      asked = [...asked.filter((a) => a.id !== id), { id, name, at: new Date().toISOString() }];
      results.push({ id, name, ok: true });
    } catch (e) { results.push({ id, name, ok: false, error: String(e.message || e).slice(0, 200) }); }
  }
  q.run('UPDATE sourcing_requests SET asked_json=?, updated_at=? WHERE id=?', [JSON.stringify(asked), new Date().toISOString().slice(0, 19).replace('T', ' '), row.id]);
  res.json({ results, asked });
}));
r.patch('/sourcing/:id', h((req, res) => {
  const b = z.object({ status: z.enum(SRC_STATUSES).optional(), quote_price: z.coerce.number().int().min(0).max(1e6).nullable().optional(), admin_note: z.string().max(600).optional() }).parse(req.body);
  const row = q.get('SELECT id FROM sourcing_requests WHERE id=?', [Number(req.params.id)]);
  if (!row) throw new AppError(404, 'not_found', 'Request not found.');
  update('sourcing_requests', row.id, { ...b, updated_at: new Date().toISOString().slice(0, 19).replace('T', ' ') });
  res.json({ ok: true });
}));

/* ---------------------------------------------------------- custom clothing design requests */
const CUSTOM_STATUSES = ['new', 'contacted', 'quoted', 'agreed', 'in_progress', 'done', 'cancelled'];
r.get('/custom-requests', h((req, res) => {
  const status = CUSTOM_STATUSES.includes(String(req.query.status)) ? String(req.query.status) : null;
  const items = q.all(`SELECT c.*, s.name_ar AS store_name, s.whatsapp AS store_whatsapp FROM custom_requests c LEFT JOIN stores s ON s.id=c.store_id ${status ? 'WHERE c.status=?' : ''} ORDER BY (c.status='new') DESC, c.created_at DESC LIMIT 200`, status ? [status] : []);
  const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM custom_requests GROUP BY status').map((x) => [x.status, x.c]));
  counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
  const stores = q.all("SELECT id, name_ar FROM stores WHERE status='active' ORDER BY name_ar LIMIT 500");
  res.json({ items, counts, stores });
}));
r.patch('/custom-requests/:id', h((req, res) => {
  const b = z.object({
    status: z.enum(CUSTOM_STATUSES).optional(), store_id: z.coerce.number().int().positive().nullable().optional(),
    agreed_price: z.coerce.number().int().min(0).max(1e8).nullable().optional(), deposit: z.coerce.number().int().min(0).max(1e8).nullable().optional(),
    admin_note: z.string().max(1000).optional(),
  }).parse(req.body);
  const row = q.get('SELECT id FROM custom_requests WHERE id=?', [Number(req.params.id)]);
  if (!row) throw new AppError(404, 'not_found', 'Request not found.');
  if (b.store_id && !q.get('SELECT id FROM stores WHERE id=?', [b.store_id])) throw new AppError(422, 'validation_failed', 'Store not found.');
  update('custom_requests', row.id, { ...b, updated_at: new Date().toISOString().slice(0, 19).replace('T', ' ') });
  res.json({ ok: true });
}));

r.delete('/sourcing/:id', h((req, res) => {
  const row = q.get('SELECT id FROM sourcing_requests WHERE id=?', [Number(req.params.id)]);
  if (!row) throw new AppError(404, 'not_found', 'Request not found.');
  q.run('DELETE FROM sourcing_requests WHERE id=?', [row.id]);
  res.json({ deleted: true });
}));
r.delete('/custom-requests/:id', h((req, res) => {
  const row = q.get('SELECT id FROM custom_requests WHERE id=?', [Number(req.params.id)]);
  if (!row) throw new AppError(404, 'not_found', 'Request not found.');
  q.run('DELETE FROM custom_requests WHERE id=?', [row.id]);
  res.json({ deleted: true });
}));

/** What every courier still owes Twist (all delivered, not-yet-settled orders, any date): the home-page card. */
r.get('/deliveries/owed', h((_req, res) => {
  const pct = courierPct();
  const ids = q.all(`SELECT o.id FROM orders o WHERE o.delivery_by='platform' AND o.status='delivered' AND o.courier_settled_at IS NULL AND o.delivery_person_id IS NOT NULL AND o.created_at >= date('now','-120 days') ORDER BY o.id`);
  const people = new Map(q.all('SELECT id,name,phone FROM delivery_people').map((p) => [p.id, p]));
  const by = new Map();
  for (const { id } of ids) {
    const o = q.get('SELECT * FROM orders WHERE id=?', [id]);
    const ps = payoutState(o);
    const c = by.get(o.delivery_person_id) || { id: o.delivery_person_id, orders: 0, collected: 0, discount: 0, commission: 0, paidShops: 0, wage: 0 };
    c.orders += 1; c.collected += o.total || 0; c.discount += o.discount || 0; c.commission += ps.commission || 0;
    c.paidShops += o.shop_paid_at ? 0 : (ps.due || 0); c.wage += o.courier_cost || 0;
    by.set(o.delivery_person_id, c);
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  const couriers = [...by.values()].map((c) => {
    const shipShare = r2((c.wage * pct) / 100);
    return { ...people.get(c.id), ...c, name: people.get(c.id)?.name || 'مندوب', shipShare, owes: r2(c.collected - c.paidShops - c.wage + shipShare) };
  }).sort((a, b) => b.owes - a.owes);
  res.json({ pct, couriers, total: r2(couriers.reduce((a, c) => a + c.owes, 0)) });
}));
r.post('/deliveries/settle-courier/:id', h((req, res) => {
  const now = new Date().toISOString();
  const rows = q.all("SELECT id FROM orders WHERE delivery_by='platform' AND status='delivered' AND courier_settled_at IS NULL AND delivery_person_id=?", [Number(req.params.id)]);
  tx(() => { for (const { id } of rows) q.run('UPDATE orders SET courier_settled_at=? WHERE id=?', [now, id]); });
  res.json({ ok: true, count: rows.length });
}));

/** Polled by the admin UI: new delivery requests since a timestamp + live counters. */
r.get('/notifications', h((req, res) => {
  const since = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(String(req.query.since || '')) ? String(req.query.since) : '1970-01-01 00:00:00';
  const items = q.all(`SELECT o.id, o.number, o.total, o.status, o.handoff_at AS at, 'handoff' AS kind, s.name_ar AS store_name
    FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.delivery_by='platform' AND o.handoff_at > ? ORDER BY at DESC LIMIT 10`, [since]);
  const readyItems = q.all(`SELECT e.id AS event_id, o.id, o.number, o.total, o.status, e.created_at AS at, 'ready' AS kind, s.name_ar AS store_name,
      o.delivery_mode AS route_mode,
      CASE WHEN o.delivery_group IS NULL THEN 1 ELSE (SELECT COUNT(*) FROM orders g WHERE COALESCE(g.delivery_route_id,g.delivery_group,'order:' || g.id)=COALESCE(o.delivery_route_id,o.delivery_group,'order:' || o.id) AND g.status<>'cancelled') END AS group_count,
      CASE WHEN o.delivery_group IS NULL THEN 1 ELSE (SELECT COUNT(*) FROM orders g WHERE COALESCE(g.delivery_route_id,g.delivery_group,'order:' || g.id)=COALESCE(o.delivery_route_id,o.delivery_group,'order:' || o.id) AND g.status IN ('processing','shipped','delivered')) END AS group_ready_count
    FROM order_events e JOIN orders o ON o.id=e.order_id JOIN stores s ON s.id=o.store_id
    WHERE o.delivery_by='platform' AND e.status='processing' AND e.created_at >= ? ORDER BY e.created_at DESC, e.id DESC LIMIT 10`, [since]);
  const pendingDepts = q.all('SELECT id, slug, name_ar FROM departments WHERE active=0 ORDER BY id DESC LIMIT 50').filter((d) => PENDING_RE.test(d.slug));
  const services = q.all("SELECT r.id, r.plan, r.type, r.created_at AS at, s.name_ar AS store_name FROM service_requests r JOIN stores s ON s.id=r.store_id WHERE r.created_at > ? ORDER BY r.created_at DESC LIMIT 10", [since]);
  const waAsks = q.all("SELECT s.id, s.name_ar AS name, a.value AS at FROM app_settings a JOIN stores s ON a.key = 'wa_upgrade_' || s.id ORDER BY a.value DESC LIMIT 50");
  res.json({
    services, servicesNew: q.val("SELECT COUNT(*) FROM service_requests WHERE status='new'"),
    sourcing: q.all("SELECT id, number, title, created_at AS at FROM sourcing_requests WHERE created_at > ? ORDER BY created_at DESC LIMIT 10", [since]), sourcingNew: q.val("SELECT COUNT(*) FROM sourcing_requests WHERE status IN ('new','approved')"),
    custom: q.all("SELECT id, number, name, created_at AS at FROM custom_requests WHERE created_at > ? ORDER BY created_at DESC LIMIT 10", [since]), customNew: q.val("SELECT COUNT(*) FROM custom_requests WHERE status='new'"),
    deptsPending: pendingDepts.length, deptPendingItems: pendingDepts.map((d) => ({ id: d.id, name: d.name_ar })),
    productsIssues: countProductsWithIssues(),
    waUpgradeNew: waAsks.length, waUpgrade: waAsks.filter((x) => x.at > since),
    newStores: q.all('SELECT id, name_ar FROM stores WHERE created_at > ? ORDER BY id DESC LIMIT 10', [since]),
    items, readyItems, now: new Date().toISOString().slice(0, 19).replace('T', ' '),
    open: q.val("SELECT COUNT(*) FROM orders WHERE delivery_by='platform' AND status NOT IN ('delivered','cancelled')"),
    ready: q.val("SELECT COUNT(*) FROM orders WHERE delivery_by='platform' AND status='processing'"),
  });
}));

const LOCAL_DAY = "date(created_at, '+3 hours')";
r.get('/overview', h((_req, res) => {
  const cairo = new Date(Date.now() + 3 * 3600e3);
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(new Date(cairo.getTime() - i * 864e5).toISOString().slice(0, 10));
  const byDay = new Map(q.all(`SELECT ${LOCAL_DAY} AS d, COUNT(*) AS orders, COALESCE(SUM(CASE WHEN status<>'cancelled' THEN total END),0) AS revenue FROM orders WHERE ${LOCAL_DAY} >= ? GROUP BY d`, [days[0]]).map((x) => [x.d, x]));
  const series = days.map((d) => ({ date: d, orders: byDay.get(d)?.orders || 0, sales: byDay.get(d)?.revenue || 0 }));
  const today = days[days.length - 1];
  const t = byDay.get(today) || { orders: 0, revenue: 0 };
  const totals = {
    stores: q.val("SELECT COUNT(*) FROM stores WHERE status='active'"), storesHidden: q.val("SELECT COUNT(*) FROM stores WHERE status='active' AND hidden=1"), storesSuspended: q.val("SELECT COUNT(*) FROM stores WHERE status<>'active'"),
    products: q.val("SELECT COUNT(*) FROM products WHERE status='active'"),
    orders: q.val('SELECT COUNT(*) FROM orders'), revenue: q.val("SELECT COALESCE(SUM(total),0) FROM orders WHERE status<>'cancelled'"),
    customers: q.val('SELECT COUNT(*) FROM customers'),
    ordersToday: t.orders, revenueToday: t.revenue,
    pending: q.val("SELECT COUNT(*) FROM orders WHERE status='pending'"),
    servicesNew: q.val("SELECT COUNT(*) FROM service_requests WHERE status='new'"),
    deliveriesOpen: q.val("SELECT COUNT(*) FROM orders WHERE delivery_by='platform' AND status NOT IN ('delivered','cancelled')"),
    deliveriesReady: q.val("SELECT COUNT(*) FROM orders WHERE delivery_by='platform' AND status='processing'"),
    deliveriesDone: q.val("SELECT COUNT(*) FROM orders WHERE delivery_by='platform' AND status='delivered'"),
    cashToCollect: q.val("SELECT COALESCE(SUM(total),0) FROM orders WHERE delivery_by='platform' AND status='shipped'"),
  };
  const topStores = q.all(`SELECT s.slug, s.name_ar, COUNT(o.id) AS orders, COALESCE(SUM(CASE WHEN o.delivery_group IS NULL THEN o.total ELSE o.subtotal-o.discount END),0) AS revenue FROM stores s JOIN orders o ON o.store_id=s.id
    WHERE o.status<>'cancelled' AND date(o.created_at,'+3 hours') >= ? GROUP BY s.id ORDER BY revenue DESC LIMIT 5`, [days[0]]);
  const statusCounts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM orders GROUP BY status').map((x) => [x.status, x.c]));
  const deptCount = new Map();
  for (const row of q.all("SELECT departments FROM stores WHERE status='active'")) for (const d of decodeDepartments(row.departments)) deptCount.set(d, (deptCount.get(d) || 0) + 1);
  const recent = q.all(`SELECT o.id, o.number, o.status, o.total, o.delivery_by, o.customer_name, o.created_at, s.name_ar AS store_name, s.slug FROM orders o JOIN stores s ON s.id=o.store_id ORDER BY o.created_at DESC LIMIT 8`);
  res.json({ totals, series, topStores, statusCounts, departments: [...deptCount].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count), recent });
}));

r.get('/orders', h((req, res) => {
  const { status = 'all', delivery = 'all', store = '', q: term = '', page = '1', from: dFrom = '', to: dTo = '', min = '', max = '' } = req.query;
  const where = ['1=1']; const params = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(dFrom))) { where.push('o.created_at >= ?'); params.push(`${dFrom} 00:00:00`); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(dTo))) { where.push('o.created_at <= ?'); params.push(`${dTo} 23:59:59`); }
  if (min !== '' && Number.isFinite(Number(min))) { where.push('o.total >= ?'); params.push(Number(min)); }
  if (max !== '' && Number.isFinite(Number(max))) { where.push('o.total <= ?'); params.push(Number(max)); }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  // "needs follow-up": open orders whose shipping is still to be set, a failed delivery attempt, a delayed date, or untouched for a day
  const ATTENTION = `(o.status NOT IN ('delivered','cancelled') AND ((o.delivery_by='platform' AND o.delivery_fee_status='pending') OR o.delivery_attempts>0 OR (o.expected_delivery IS NOT NULL AND o.expected_delivery < ?) OR (o.status IN ('pending','confirmed','processing') AND julianday(o.created_at) < julianday('now','-1 day'))))`;
  if (status === 'attention') { where.push(ATTENTION); params.push(today); }
  else if (status !== 'all' && ORDER_STATUSES.includes(String(status))) { where.push('o.status=?'); params.push(String(status)); }
  if (delivery === 'platform' || delivery === 'store') { where.push('o.delivery_by=?'); params.push(String(delivery)); }
  if (store) { where.push('s.slug=?'); params.push(String(store)); }
  if (term) { const like = `%${String(term).slice(0, 60)}%`; where.push('(o.number LIKE ? OR o.customer_name LIKE ? OR o.phone LIKE ?)'); params.push(like, like, like); }
  const limit = 25; const pg = Math.max(1, Math.min(1000, parseInt(page, 10) || 1));
  const from = `FROM orders o JOIN stores s ON s.id=o.store_id WHERE ${where.join(' AND ')}`;
  const total = q.val(`SELECT COUNT(*) ${from}`, params);
  const items = q.all(`SELECT o.id, o.number, o.status, o.total, o.delivery_by, o.customer_name, o.phone, o.governorate, o.city, o.address, o.notes, o.store_note, o.delivery_group, o.created_at, o.handoff_at, s.name_ar AS store_name, s.slug, s.phone AS store_phone,
      o.delivery_fee_status, o.shipping, o.shipping_free, o.expected_delivery, o.delivery_attempts, o.track_token,
      (SELECT COUNT(*) FROM order_events e WHERE e.order_id=o.id AND e.note LIKE '@note: %') AS note_count,
      (SELECT substr(e.note, 8) FROM order_events e WHERE e.order_id=o.id AND e.note LIKE '@note: %' ORDER BY e.id DESC LIMIT 1) AS last_note
    ${from} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`, [...params, limit, (pg - 1) * limit]);
  const counts = Object.fromEntries(q.all('SELECT status, COUNT(*) AS c FROM orders GROUP BY status').map((x) => [x.status, x.c]));
  counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
  counts.attention = q.val(`SELECT COUNT(*) FROM orders o WHERE ${ATTENTION}`, [today]);
  const day = "date(created_at,'+2 hours') = ?";
  const stats = {
    todayOrders: q.val(`SELECT COUNT(*) FROM orders WHERE ${day} AND status<>'cancelled'`, [today]),
    todayCash: q.val(`SELECT COALESCE(SUM(total),0) FROM orders WHERE ${day} AND status<>'cancelled'`, [today]),
    todayCancelled: q.val(`SELECT COUNT(*) FROM orders WHERE ${day} AND status='cancelled'`, [today]),
    pendingShipping: q.val("SELECT COUNT(*) FROM orders WHERE delivery_by='platform' AND delivery_fee_status='pending' AND status NOT IN ('delivered','cancelled')"),
  };
  const guard = guardMap(items);
  for (const it of items) Object.assign(it, guard.get(it.id));
  res.json({ items, total, page: pg, pages: Math.max(1, Math.ceil(total / limit)), counts, stats });
}));

r.get('/orders/:id', h((req, res) => {
  const o = q.get('SELECT o.*, s.name_ar AS store_name, s.slug, s.phone AS store_phone, s.address_ar AS store_address, s.map_url AS store_map, s.branches_json FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.id=?', [Number(req.params.id)]);
  if (!o) throw new AppError(404, 'not_found', 'Order not found.');
  applyPickupBranch(o);
  // every store's instructions for the same checkout (admin only), each tagged with its store
  const storeNotes = o.delivery_group
    ? q.all("SELECT o2.number, s2.name_ar AS store_name, o2.store_note AS note FROM orders o2 JOIN stores s2 ON s2.id=o2.store_id WHERE o2.delivery_group=? AND o2.store_note IS NOT NULL AND o2.store_note<>'' ORDER BY o2.id", [o.delivery_group])
    : (o.store_note ? [{ number: o.number, store_name: o.store_name, note: o.store_note }] : []);
  const basketSum = o.delivery_group ? q.get("SELECT COUNT(*) AS count, COALESCE(SUM(shipping),0) AS shipping, COALESCE(SUM(total),0) AS total FROM orders WHERE delivery_group=? AND status<>'cancelled'", [o.delivery_group]) : null;
  const orderItems = q.all('SELECT id, product_id, name_ar, color, size, price, qty, returned_qty, is_gift, media_id FROM order_items WHERE order_id=?', [o.id]);
  const orderItemColors = colorNameMap(orderItems.map((i) => i.product_id));
  const itemMedia = mediaMap(orderItems.map((i) => i.media_id));
  const waiting = new Set(openSwaps(o.id).map((s) => s.item_id));
  res.json({ ...guardMap([o]).get(o.id), can_report_missing: !swapBlocked(o), order: o, basket: basketSum && basketSum.count > 1 ? basketSum : null, payout: payoutState(o), storeNotes, items: orderItems.map(({ media_id, product_id, ...i }) => ({ ...i, missing: waiting.has(i.id), color_name: orderItemColors(product_id, i.color), image: itemMedia.get(media_id) || null })), returns: q.all('SELECT order_item_id, qty, refund, restocked, reason, created_at FROM order_returns WHERE order_id=? ORDER BY id', [o.id]), customerBlocked: isPhoneBlocked(o.phone), events: q.all('SELECT status, note, created_at FROM order_events WHERE order_id=? ORDER BY id', [o.id]) });
}));

r.patch('/orders/:id/delivery', h((req, res) => {
  const { delivery_by } = z.object({ delivery_by: z.enum(['platform', 'store']) }).parse(req.body);
  const o = q.get('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]);
  if (!o) throw new AppError(404, 'not_found', 'Order not found.');
  if (o.delivery_group && delivery_by !== 'platform') throw new AppError(400, 'marketplace_delivery', 'Twist handles delivery for the whole marketplace basket.');
  if (!['pending', 'confirmed', 'processing'].includes(o.status)) throw new AppError(400, 'invalid_transition', 'Too late to change delivery for this order.');
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  tx(() => {
    q.run('UPDATE orders SET delivery_by=?, handoff_at=?, updated_at=? WHERE id=?', [delivery_by, delivery_by === 'platform' ? now : null, now, o.id]);
    insert('order_events', { order_id: o.id, status: o.status, note: delivery_by === 'platform' ? '@handoff' : '@store_delivery', created_at: now });
  });
  if (delivery_by === 'platform' && o.status === 'processing') notifyPlatformDelivery(o.id, o.number);
  res.json({ id: o.id, delivery_by });
}));

r.get('/stores', h((_req, res) => {
  const stores = q.all(`
    SELECT s.id, s.slug, s.name_ar, s.name_en, s.phone, s.whatsapp, s.auto_whatsapp, s.hidden, s.show_when_empty, s.featured, s.sort_order, s.status, s.delivery_mode, s.delivery_zone, s.lat, s.lng, s.departments, s.category, s.logo_initials, s.logo_color, s.created_at,
      u.email AS owner_email, u.name AS owner_name, u.role,
      (SELECT COUNT(*) FROM products p WHERE p.store_id = s.id) AS products_count,
      (SELECT COUNT(*) FROM orders o WHERE o.store_id = s.id) AS orders_count,
      (SELECT COALESCE(SUM(CASE WHEN o.delivery_group IS NULL THEN o.total ELSE o.subtotal-o.discount END),0) FROM orders o WHERE o.store_id = s.id AND o.status <> 'cancelled') AS revenue,
      (SELECT MAX(created_at) FROM orders o WHERE o.store_id = s.id) AS last_order_at
    FROM stores s JOIN users u ON u.id = s.owner_id ORDER BY s.sort_order, s.id`);
  res.json({ stores: stores.map((s) => ({ ...s, departments: decodeDepartments(s.departments), auto_whatsapp: Boolean(s.auto_whatsapp), hidden: Boolean(s.hidden), show_when_empty: Boolean(s.show_when_empty), featured: Boolean(s.featured), owner_disabled: s.role === 'disabled' })) });
}));

// Quick actions on many shops at once: show/hide, suspend/activate, feature, Twist's commission rate. (Deleting is never bulk.)
r.post('/stores/bulk', h((req, res) => {
  const body = z.object({
    slugs: z.array(z.string().trim().toLowerCase().max(40)).min(1).max(200),
    action: z.enum(['hide', 'show', 'suspend', 'activate', 'feature', 'unfeature', 'commission', 'whatsapp_on', 'whatsapp_off', 'hide_empty']),
    rate: z.union([pctSchema, z.null()]).optional(),
  }).parse(req.body);
  if (body.action === 'commission' && body.rate === undefined) throw new AppError(422, 'validation_failed', 'rate is required');
  let done = 0;
  tx(() => {
    for (const slug of new Set(body.slugs)) {
      const st = q.get('SELECT id FROM stores WHERE slug=?', [slug]);
      if (!st) continue;
      if (body.action === 'hide' || body.action === 'show') update('stores', st.id, { hidden: body.action === 'hide' ? 1 : 0 });
      else if (body.action === 'suspend' || body.action === 'activate') update('stores', st.id, { status: body.action === 'suspend' ? 'suspended' : 'active' });
      else if (body.action === 'feature' || body.action === 'unfeature') update('stores', st.id, { featured: body.action === 'feature' ? 1 : 0 });
      else if (body.action === 'hide_empty') {
        // only shops with no visible product at all; the rest of the selection is left untouched (and counted as skipped)
        const live = q.get("SELECT COUNT(*) AS n FROM products WHERE store_id=? AND status='active'", [st.id]).n;
        if (live > 0) continue;
        update('stores', st.id, { hidden: 1 });
      }
      else if (body.action === 'whatsapp_on' || body.action === 'whatsapp_off') update('stores', st.id, { auto_whatsapp: body.action === 'whatsapp_on' ? 1 : 0 });
      else q.run('UPDATE stores SET commission_rate_override=? WHERE id=?', [body.rate, st.id]);
      done++;
    }
  });
  res.json({ ok: true, done, skipped: new Set(body.slugs).size - done });
}));

r.patch('/stores/:slug', h((req, res) => {
  const body = z.object({
    auto_whatsapp: z.boolean().optional(), hidden: z.boolean().optional(), show_when_empty: z.boolean().optional(), featured: z.boolean().optional(),
    delivery_zone: z.string().trim().max(80).optional(),
    lat: z.coerce.number().min(-90).max(90).nullable().optional(), lng: z.coerce.number().min(-180).max(180).nullable().optional(),
    sort_order: z.coerce.number().int().min(0).max(9999).optional(), delivery_mode: z.enum(['store', 'platform']).optional(),
    status: z.enum(['active', 'suspended']).optional(), owner_disabled: z.boolean().optional(),
    departments: z.array(z.string().max(31)).min(1).optional(),
    name_ar: z.string().trim().min(2).max(60).optional(), name_en: z.string().trim().min(2).max(60).optional(),
    phone: z.string().trim().regex(/^01[0125][0-9]{8}$/, 'phone_invalid').optional(),
    logo_initials: z.string().trim().max(2).optional(), logo_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug_invalid').min(2).max(40).optional(),
  }).parse(req.body);
  const store = q.get('SELECT id, owner_id FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  const patch = {};
  if (body.slug && body.slug !== req.params.slug) {
    if (q.get('SELECT id FROM stores WHERE slug=?', [body.slug])) throw new AppError(422, 'validation_failed', 'This store link is already used.', { slug: 'slug_taken' });
    if (q.get('SELECT 1 FROM store_slug_aliases WHERE old_slug=? AND store_id<>?', [body.slug, store.id])) throw new AppError(422, 'validation_failed', 'This store link is already used.', { slug: 'slug_taken' });
    patch.slug = body.slug;
  }
  for (const k of ['hidden', 'show_when_empty', 'featured', 'auto_whatsapp']) if (body[k] !== undefined) patch[k] = body[k] ? 1 : 0;
  for (const k of ['sort_order', 'delivery_zone', 'lat', 'lng', 'status', 'name_ar', 'name_en', 'phone', 'logo_initials', 'logo_color']) if (body[k] !== undefined) patch[k] = body[k];
  if (body.departments) { assertDepartments(body.departments); patch.departments = encodeDepartments(body.departments); patch.category = body.departments.length === 1 ? body.departments[0] : 'mixed'; }
  update('stores', store.id, patch);
  if (body.departments) ensureDeptCategories(store.id, body.departments);
  if (patch.slug) {
    q.run('INSERT OR REPLACE INTO store_slug_aliases (old_slug, store_id) VALUES (?, ?)', [req.params.slug, store.id]);
    q.run('DELETE FROM store_slug_aliases WHERE old_slug=?', [patch.slug]);
  }
  if (body.owner_disabled !== undefined) {
    q.run("UPDATE users SET role=?, token_version=COALESCE(token_version,1)+1 WHERE id=? AND role<>'demo'", [body.owner_disabled ? 'disabled' : 'owner', store.owner_id]);
  }
  res.json({ slug: patch.slug || req.params.slug });
}));

const createSchema = z.object({
  store_name: z.string().trim().min(2).max(60),
  owner_name: z.string().trim().min(2).max(60),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100).optional(),
  phone: z.string().trim().regex(/^01[0125][0-9]{8}$/, 'phone_invalid'),
  whatsapp: z.string().trim().regex(/^01[0125][0-9]{8}$/, 'phone_invalid').optional(),
  departments: z.array(z.string().max(31)).min(1, 'departments_required'),
  address: z.string().trim().max(160).optional(),
  map_url: z.string().trim().url().max(400).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(), lng: z.coerce.number().min(-180).max(180).optional(),
  opens_at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  closes_at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  auto_whatsapp: z.boolean().default(false),
});

// Normalisers used to spot duplicate accounts.
const normEmail = (e) => {
  const [local = '', domain = ''] = String(e || '').trim().toLowerCase().split('@');
  if (!domain) return String(e || '').trim().toLowerCase();
  const l = local.split('+')[0];
  return /^(gmail|googlemail)\.com$/.test(domain) ? `${l.replace(/\./g, '')}@gmail.com` : `${l}@${domain}`;
};
const normStoreName = (n) => String(n || '').toLowerCase().normalize('NFKC').replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}]+/gu, '');
const PW_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genPassword = (n = 10) => Array.from({ length: n }, () => PW_CHARS[crypto.randomInt(PW_CHARS.length)]).join('');
const origin = (req) => `${req.protocol}://${req.get('host')}`;
const credentials = (req, slug, email, password) => ({ slug, email, password, storeUrl: `${origin(req)}/s/${slug}`, loginUrl: `${origin(req)}/login` });

r.post('/stores', h(async (req, res) => {
  const d = createSchema.parse(req.body);
  assertDepartments(d.departments);
  // Reject anything that looks like an account that already exists: same email (ignoring case, gmail dots and +tags), same phone, same store name.
  const dup = {};
  const wantEmail = normEmail(d.email);
  if (q.all('SELECT email FROM users').some((u) => normEmail(u.email) === wantEmail)) dup.email = 'email_taken';
  if (q.get('SELECT 1 AS x FROM stores WHERE phone=? OR whatsapp=?', [d.phone, d.phone])) dup.phone = 'phone_taken';
  if (d.whatsapp && q.get('SELECT 1 AS x FROM stores WHERE phone=? OR whatsapp=?', [d.whatsapp, d.whatsapp])) dup.whatsapp = 'phone_taken';
  const wantName = normStoreName(d.store_name);
  if (wantName && q.all('SELECT name_ar, name_en FROM stores').some((st) => normStoreName(st.name_ar) === wantName || normStoreName(st.name_en) === wantName)) dup.store_name = 'name_taken';
  if (Object.keys(dup).length) throw new AppError(422, 'validation_failed', 'This account or store looks like it already exists', dup);
  const password = d.password || genPassword();
  const passwordHash = await hashPassword(password);
  const out = tx(() => {
    const uid = insert('users', { name: d.owner_name, email: d.email, password_hash: passwordHash, token_version: 1, must_change_password: d.password ? 0 : 1 });
    let slug = latinSlug(d.store_name);
    if (!slug || slug.length < 2) slug = `store-${uid}`;
    let i = 1;
    const base = slug;
    while (q.get('SELECT id FROM stores WHERE slug=?', [slug])) slug = `${base}-${++i}`;
    const code = d.store_name.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'SQ';
    const sid = insert('stores', {
      show_when_empty: 1, free_shipping_over: 0,
      owner_id: uid, slug, code, delivery_mode: 'platform', name_ar: d.store_name, name_en: d.store_name, category: d.departments.length === 1 ? d.departments[0] : 'mixed', departments: encodeDepartments(d.departments),
      phone: d.phone, whatsapp: d.whatsapp || d.phone, city: 'Banha', auto_whatsapp: d.auto_whatsapp ? 1 : 0,
      address_ar: d.address || null, address_en: d.address || null, map_url: d.map_url || null, lat: d.lat ?? null, lng: d.lng ?? null,
      opens_at: d.opens_at || '10:00', closes_at: d.closes_at || '23:00',
      tagline_ar: 'أزياء بتوصلك لحد باب البيت في بنها', tagline_en: 'Fashion, delivered across Banha',
      theme_json: JSON.stringify({ primary: '#1B1B1B', secondary: '#F3F0EA', accent: '#B4532A', background: '#FFFFFF', text: '#0F172A', button: '#1B1B1B', header: '#FFFFFF', footer: '#0F172A' }),
    });
    // A category per department the store sells (e.g. "فساتين"); the owner adds sub-categories under them.
    ensureDeptCategories(sid, d.departments);
    return { slug, sid, uid };
  });
  res.status(201).json({ ...credentials(req, out.slug, d.email, password), setup: makeSetupLink(req, out.uid) });
}));

r.post('/stores/:slug/login-as', h((req, res) => {
  const store = q.get('SELECT s.id, u.id AS uid, u.name, u.email, u.role FROM stores s JOIN users u ON u.id = s.owner_id WHERE s.slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  if (store.role === 'disabled') throw new AppError(403, 'account_disabled', 'This account is disabled.');
  res.json({ token: signToken({ id: store.uid }, { adminVisit: true }), user: { id: store.uid, name: store.name, email: store.email } });
}));

r.delete('/stores/:slug', h(async (req, res) => {
  const body = z.object({ confirm: z.string() }).parse(req.body);
  const store = q.get('SELECT id, owner_id FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  if (body.confirm !== req.params.slug) throw new AppError(422, 'validation_failed', 'Type the store slug to confirm.', { confirm: 'mismatch' });
  const files = q.all('SELECT * FROM media WHERE store_id=?', [store.id]);
  const closeStaff = staffOfDeletedStore(store.id);
  tx(() => {
    q.run('DELETE FROM stores WHERE id=?', [store.id]); // cascades products, orders, customers, media rows, etc.
    q.run('DELETE FROM users WHERE id=?', [store.owner_id]);
  });
  await closeStaff();
  // free the disk space the store's photos were using (DB rows alone don't release it)
  for (const m of files) { try { await purgeMediaFiles(m); } catch { /* ignore */ } }
  try { fs.rmSync(path.join(config.mediaDir, String(store.id)), { recursive: true, force: true }); } catch { /* ignore */ }
  res.json({ deleted: req.params.slug });
}));

/* ------------------------------------------------ departments (managed by the team) */
const MAX_DEPT_DEPTH = 6; // levels below the main section; the tree is data, this is only a sanity guard
const deptSchema = z.object({
  name_ar: z.string().trim().min(2).max(40), name_en: z.string().trim().min(2).max(40),
  sizes: z.array(z.string().trim().min(1).max(12)).max(40).default([]),
  sort: z.coerce.number().int().min(0).max(999).optional(), active: z.boolean().optional(),
  parent: z.string().trim().toLowerCase().nullable().optional(),
  profile: z.string().max(20).nullable().optional(),               // shopping experience (see shared/catalog.js PROFILES); empty = inherit from the parent
  attrs: z.array(z.any()).max(20).optional(),                      // this section's own attribute definitions (validated by normalizeAttrDefs); inherited ones are not repeated
  description_ar: z.string().trim().max(300).optional(), description_en: z.string().trim().max(300).optional(),
  icon: z.string().trim().max(30).nullable().optional(),
  visibility: z.enum(['visible', 'hidden']).optional(),
  seo_title_ar: z.string().trim().max(70).optional(), seo_title_en: z.string().trim().max(70).optional(),
  seo_desc_ar: z.string().trim().max(170).optional(), seo_desc_en: z.string().trim().max(170).optional(),
  show_empty: z.boolean().optional(),       // show to customers even with no products
});
function checkDeptParent(parent, self) {
  if (!parent) return null;
  const p = q.get('SELECT slug FROM departments WHERE slug=?', [parent]);
  if (!p || p.slug === self) throw new AppError(422, 'validation_failed', 'Main section not found.', { parent: 'parent_invalid' });
  if (deptAncestors(p.slug).length >= MAX_DEPT_DEPTH - 1) throw new AppError(422, 'validation_failed', `Sections can be nested at most ${MAX_DEPT_DEPTH} levels deep.`, { parent: 'parent_too_deep' });
  return p.slug;
}
/** Replaces the attribute definitions a section owns (rows with active=0 are the "turn off the inherited one" overrides). */
function saveDeptAttrs(slug, input) {
  const defs = normalizeAttrDefs(input);
  const off = (Array.isArray(input) ? input : []).filter((d) => d && d.active === false).map((d) => d.key);
  q.run('DELETE FROM category_attributes WHERE department_slug=?', [slug]);
  defs.forEach((d, i) => insert('category_attributes', { department_slug: slug, key: d.key, type: d.type, label_ar: d.ar, label_en: d.en, options_json: JSON.stringify(d.options || []), required: d.required ? 1 : 0, filterable: d.filterable ? 1 : 0, merchant_only: d.merchant_only ? 1 : 0, sort: i, active: off.includes(d.key) ? 0 : 1 }));
}
/** Same name under the same parent (either language) is a duplicate. */
function assertNoDuplicateName(parent, ar, en, selfSlug) {
  const rows = q.all('SELECT slug, name_ar, name_en FROM departments WHERE COALESCE(parent_slug,\'\')=?', [parent || '']);
  const norm = (x) => String(x || '').trim().toLowerCase();
  if (rows.some((d) => d.slug !== selfSlug && (norm(d.name_ar) === norm(ar) || norm(d.name_en) === norm(en)))) throw new AppError(422, 'validation_failed', 'A section with this name already exists here.', { name_ar: 'duplicate_name' });
}
/** One shape for every admin response that returns the section list (the UI relies on products_count after each save/upload/delete). */
const adminDepartments = () => listDepartments({ all: true }).map((d) => ({ ...d, products_count: q.val('SELECT COUNT(*) FROM products WHERE department=?', [d.slug]) }));
r.get('/departments', h((_req, res) => res.json({ departments: adminDepartments() })));
r.get('/departments/:id/merchants', h((req, res) => {
  const d = q.get('SELECT slug FROM departments WHERE id=?', [Number(req.params.id)]);
  if (!d) throw new AppError(404, 'not_found', 'Department not found.');
  res.json({ merchants: q.all('SELECT s.id, s.slug, s.name_ar, COUNT(*) AS products FROM products p JOIN stores s ON s.id=p.store_id WHERE p.department=? GROUP BY s.id ORDER BY products DESC', [d.slug]) });
}));
r.post('/departments', h((req, res) => {
  const body = deptSchema.extend({ slug: z.string().trim().toLowerCase().optional() }).parse(req.body);
  let slug = (body.slug || body.name_en).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
  if (!DEPT_SLUG_RE.test(slug)) throw new AppError(422, 'validation_failed', 'Use an English key like "perfumes".', { slug: 'slug_invalid' });
  if (q.get('SELECT id FROM departments WHERE slug=?', [slug])) throw new AppError(422, 'validation_failed', 'This department already exists.', { slug: 'slug_taken' });
  const parent = checkDeptParent(body.parent, slug);
  assertNoDuplicateName(parent, body.name_ar, body.name_en, null);
  const sort = body.sort ?? (q.val('SELECT COALESCE(MAX(sort),0)+1 FROM departments'));
  tx(() => {
    insert('departments', { slug, name_ar: body.name_ar, name_en: body.name_en, sizes_json: JSON.stringify([...new Set(body.sizes)]), sort, active: 1, parent_slug: parent, profile: PROFILES[body.profile] ? body.profile : null, description_ar: body.description_ar || null, description_en: body.description_en || null, icon: body.icon || null, visibility: body.visibility || 'visible' });
    if (body.attrs?.length) saveDeptAttrs(slug, body.attrs);
  });
  res.status(201).json({ departments: adminDepartments() });
}));
r.patch('/departments/:id', h((req, res) => {
  const body = deptSchema.partial().parse(req.body);
  const d = q.get('SELECT * FROM departments WHERE id=?', [Number(req.params.id)]);
  if (!d) throw new AppError(404, 'not_found', 'Department not found.');
  let parent;
  if (body.parent !== undefined) {
    if (body.parent && (body.parent === d.slug || deptAncestors(body.parent).includes(d.slug))) throw new AppError(422, 'validation_failed', 'A section cannot sit under its own sub-section.', { parent: 'parent_invalid' });
    parent = checkDeptParent(body.parent, d.slug);
    // moving a branch must not push its deepest descendant past 3 levels
    const depthBelow = (slug, n = 0) => Math.max(n, ...q.all('SELECT slug FROM departments WHERE parent_slug=?', [slug]).map((c) => depthBelow(c.slug, n + 1)));
    if ((parent ? deptAncestors(parent).length + 1 : 0) + depthBelow(d.slug) >= MAX_DEPT_DEPTH) throw new AppError(422, 'validation_failed', `Sections can be nested at most ${MAX_DEPT_DEPTH} levels deep.`, { parent: 'parent_too_deep' });
  }
  if (body.name_ar !== undefined || body.name_en !== undefined || body.parent !== undefined) assertNoDuplicateName(body.parent === undefined ? d.parent_slug : parent, body.name_ar ?? d.name_ar, body.name_en ?? d.name_en, d.slug);
  tx(() => {
    update('departments', d.id, {
      name_ar: body.name_ar, name_en: body.name_en, sort: body.sort,
      sizes_json: body.sizes ? JSON.stringify([...new Set(body.sizes)]) : undefined,
      active: body.active === undefined ? undefined : body.active ? 1 : 0,
      profile: body.profile === undefined ? undefined : (PROFILES[body.profile] ? body.profile : null),
      description_ar: body.description_ar, description_en: body.description_en,
      icon: body.icon === undefined ? undefined : (body.icon || null), visibility: body.visibility,
      seo_title_ar: body.seo_title_ar, seo_title_en: body.seo_title_en, seo_desc_ar: body.seo_desc_ar, seo_desc_en: body.seo_desc_en,
      show_empty: body.show_empty === undefined ? undefined : body.show_empty ? 1 : 0,
      parent_slug: body.parent === undefined ? undefined : parent,
    });
    if (body.attrs !== undefined) saveDeptAttrs(d.slug, body.attrs);
  });
  res.json({ departments: adminDepartments() });
}));
/** Reorders siblings: body.order = [id, id, ...]. Only the given ids' sort values change. */
r.post('/departments/reorder', h((req, res) => {
  const { order } = z.object({ order: z.array(z.coerce.number().int()).min(1).max(500) }).parse(req.body);
  tx(() => order.forEach((id, i) => q.run('UPDATE departments SET sort=? WHERE id=?', [i + 1, id])));
  res.json({ departments: adminDepartments() });
}));
/** Safe delete: refused while it has sub-sections; with products it needs `reassign_to` (an active section) and moves them in one transaction. */
r.delete('/departments/:id', h((req, res) => {
  const d = q.get('SELECT * FROM departments WHERE id=?', [Number(req.params.id)]);
  if (!d) throw new AppError(404, 'not_found', 'Department not found.');
  if (q.get('SELECT 1 FROM departments WHERE parent_slug=?', [d.slug])) throw new AppError(409, 'has_children', 'Move or delete the sub-sections first.');
  const count = q.val('SELECT COUNT(*) FROM products WHERE department=?', [d.slug]);
  const target = req.query.reassign_to ? q.get('SELECT slug FROM departments WHERE slug=? AND active=1', [String(req.query.reassign_to)]) : null;
  if (count && (!target || target.slug === d.slug)) throw new AppError(409, 'has_products', `This section has ${count} products. Choose another section to move them to.`, { count });
  tx(() => {
    if (count) {
      q.run('UPDATE products SET department=? WHERE department=?', [target.slug, d.slug]);
      for (const s of q.all("SELECT id, departments FROM stores WHERE departments LIKE '%,'||?||',%'", [d.slug])) {
        q.run('UPDATE stores SET departments=? WHERE id=?', [encodeDepartments([...decodeDepartments(s.departments).filter((x) => x !== d.slug), target.slug]), s.id]);
      }
    } else {
      for (const s of q.all("SELECT id, departments FROM stores WHERE departments LIKE '%,'||?||',%'", [d.slug])) q.run('UPDATE stores SET departments=? WHERE id=?', [encodeDepartments(decodeDepartments(s.departments).filter((x) => x !== d.slug)), s.id]);
    }
    q.run('DELETE FROM departments WHERE id=?', [d.id]);
  });
  res.json({ departments: adminDepartments(), moved: count });
}));

/* ---- category aliases (old URLs), migration history, and products that still need a human decision ---- */
r.get('/category-aliases', h((_req, res) => res.json({ aliases: q.all('SELECT a.id, a.alias, a.kind, a.status, a.reason, a.created_at, d.slug AS department_slug, d.name_ar, d.name_en, d.active AS department_active FROM category_aliases a JOIN departments d ON d.id=a.department_id ORDER BY a.id DESC') })));
r.post('/category-aliases', h((req, res) => {
  const b = z.object({ alias: z.string().trim().min(1).max(120), kind: z.enum(['slug_ar', 'slug_en', 'legacy_id', 'path']), to: z.string().trim().min(1).max(80), reason: z.string().trim().max(200).optional() }).parse(req.body || {});
  const out = addAlias(db, { alias: b.alias, kind: b.kind, to_slug: b.to, reason: b.reason });
  if (!out.ok) throw new AppError(422, 'validation_failed', out.error, { alias: 'invalid_alias' });
  res.status(out.skipped ? 200 : 201).json(out);
}));
r.patch('/category-aliases/:id', h((req, res) => {
  const b = z.object({ status: z.enum(['active', 'disabled']) }).parse(req.body || {});
  if (!q.run('UPDATE category_aliases SET status=? WHERE id=?', [b.status, Number(req.params.id)]).changes) throw new AppError(404, 'not_found', 'Alias not found.');
  res.json({ ok: true });
}));
r.get('/category-migrations', h((req, res) => res.json({ migrations: q.all('SELECT * FROM category_migrations ORDER BY id DESC LIMIT 500') })));
/** Read-only: legacy/duplicate sections that still hold products, so an admin can classify each product by hand. */
r.get('/category-review', h((req, res) => {
  const slugs = String(req.query.slugs || '').split(',').map((x) => x.trim()).filter((x) => DEPT_SLUG_RE.test(x)).slice(0, 20);
  const rows = slugs.length ? q.all(`SELECT p.id, p.store_id, s.slug AS store_slug, p.name_ar, p.name_en, p.audience, p.department, p.status FROM products p JOIN stores s ON s.id=p.store_id WHERE p.department IN (${slugs.map(() => '?').join(',')}) ORDER BY p.department, p.id LIMIT 1000`, slugs) : [];
  res.json({ products: rows, empty_sections: q.all("SELECT d.slug, d.name_ar FROM departments d WHERE d.active=1 AND NOT EXISTS (SELECT 1 FROM products p WHERE p.department=d.slug) AND NOT EXISTS (SELECT 1 FROM departments c WHERE c.parent_slug=d.slug)") });
}));

/* ---- merchant requests for a missing section ---- */
r.get('/category-requests', h((req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : null;
  res.json({ requests: q.all(`SELECT cr.*, s.name_ar AS store_name, s.slug AS store_slug FROM category_requests cr JOIN stores s ON s.id=cr.store_id ${status ? 'WHERE cr.status=?' : ''} ORDER BY cr.id DESC LIMIT 200`, status ? [status] : []) });
}));
r.post('/category-requests/:id/approve', h((req, res) => {
  const body = z.object({ name_ar: z.string().trim().min(2).max(40).optional(), name_en: z.string().trim().min(2).max(40).optional(), parent: z.string().trim().toLowerCase().nullable().optional(), existing: z.string().trim().toLowerCase().optional() }).parse(req.body || {});
  const cr = q.get('SELECT * FROM category_requests WHERE id=?', [Number(req.params.id)]);
  if (!cr || cr.status !== 'pending') throw new AppError(404, 'not_found', 'Request not found.');
  let slug;
  tx(() => {
    if (body.existing) { // the section already exists: point the merchant to it instead of creating a duplicate
      if (!q.get('SELECT 1 FROM departments WHERE slug=? AND active=1', [body.existing])) throw new AppError(422, 'validation_failed', 'Section not found.', { existing: 'invalid' });
      slug = body.existing;
    } else if (cr.department_slug && q.get('SELECT 1 FROM departments WHERE slug=? AND active=0', [cr.department_slug])) {
      // a request migrated from the old "owner-created section" flow: activate THAT department so its products and the store's section stay linked
      const dep = q.get('SELECT * FROM departments WHERE slug=?', [cr.department_slug]);
      const parent = checkDeptParent(body.parent === undefined ? dep.parent_slug : body.parent, dep.slug);
      const ar = body.name_ar || dep.name_ar; const en = body.name_en || dep.name_en;
      assertNoDuplicateName(parent, ar, en, dep.slug);
      update('departments', dep.id, { name_ar: ar, name_en: en, parent_slug: parent, active: 1, visibility: 'visible' });
      slug = dep.slug;
    } else {
      const ar = body.name_ar || cr.name_ar; const en = body.name_en || cr.name_en || cr.name_ar;
      const parent = checkDeptParent(body.parent === undefined ? cr.parent_slug : body.parent, null);
      assertNoDuplicateName(parent, ar, en, null);
      slug = (latinSlug(en) || `sec_${cr.id}`).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 26) || `sec_${cr.id}`;
      if (q.get('SELECT 1 FROM departments WHERE slug=?', [slug])) slug = `${slug.slice(0, 20)}_${cr.id}`;
      insert('departments', { slug, name_ar: ar, name_en: en, sizes_json: '[]', sort: q.val('SELECT COALESCE(MAX(sort),0)+1 FROM departments'), active: 1, parent_slug: parent, visibility: 'visible' });
    }
    q.run("UPDATE category_requests SET status='approved', department_slug=?, decided_by=?, decided_at=datetime('now') WHERE id=?", [slug, req.user?.id ?? null, cr.id]);
  });
  notifyStore(cr.store_id, { title: 'تمت الموافقة على القسم', body: 'قسم "' + cr.name_ar + '" جاهز. اختاره لمنتجاتك.', url: '/dashboard/products', tag: 'cat-req' });
  res.json({ approved: true, department: slug });
}));
r.post('/category-requests/:id/reject', h((req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(2).max(300) }).parse(req.body || {});
  const cr = q.get('SELECT * FROM category_requests WHERE id=?', [Number(req.params.id)]);
  if (!cr || cr.status !== 'pending') throw new AppError(404, 'not_found', 'Request not found.');
  q.run("UPDATE category_requests SET status='rejected', reason=?, decided_by=?, decided_at=datetime('now') WHERE id=?", [reason, req.user?.id ?? null, cr.id]);
  notifyStore(cr.store_id, { title: 'تم رفض طلب القسم', body: reason, url: '/dashboard/products', tag: 'cat-req' });
  res.json({ rejected: true });
}));
const deptUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });
r.post('/look-of-day/image', deptUpload.single('file'), h(async (req, res) => {
  if (!req.file) throw new AppError(422, 'validation_failed', 'Pick an image.', { file: 'required' });
  const cutout = req.query.cutout === '1' || req.body?.cutout === 'true';
  res.json({ image: await saveLookOfDayImage(req.file.buffer, { cutout }) });
}));
r.post('/departments/:id/image', deptUpload.single('file'), h(async (req, res) => {
  const d = q.get('SELECT * FROM departments WHERE id=?', [Number(req.params.id)]);
  if (!d) throw new AppError(404, 'not_found', 'Department not found.');
  if (!req.file) throw new AppError(422, 'validation_failed', 'Pick an image.', { file: 'required' });
  const { asset, duplicate } = await saveAsset(req.file.buffer, { filename: req.file.originalname, source: 'upload', createdBy: 'admin' });
  assignAsset(d.slug, asset.id);
  res.json({ departments: adminDepartments(), asset: serializeAsset(asset), duplicate });
}));
r.post('/stylist/avatar', deptUpload.single('file'), h(async (req, res) => {
  if (!req.file) throw new AppError(422, 'validation_failed', 'Pick an image.', { file: 'required' });
  const prev = stylistStatus().avatar;
  saveStylistSettings({ avatar: await saveStylistAvatar(req.file.buffer) });
  await removeDeptImage(prev);
  res.json(stylistStatus());
}));
r.delete('/stylist/avatar', h(async (_req, res) => {
  const prev = stylistStatus().avatar;
  saveStylistSettings({ avatar: '' });
  await removeDeptImage(prev);
  res.json(stylistStatus());
}));
r.delete('/departments/:id/image', h(async (req, res) => {
  const d = q.get('SELECT * FROM departments WHERE id=?', [Number(req.params.id)]);
  if (!d) throw new AppError(404, 'not_found', 'Department not found.');
  if (d.image_asset_id) unassign(d.slug);   // the stored asset stays in the library; the original picture (if any) comes back
  else { update('departments', d.id, { image: null, legacy_image: null }); await removeDeptImage(d.image); }   // an old pre-library file nobody else references
  res.json({ departments: adminDepartments() });
}));

/* ---- category image library (central, R2-backed; uploads/generation are explicit admin actions only) ---- */
const libUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 200 } });
r.get('/image-library/status', h((_req, res) => res.json({ ...libraryStatus(), generation: generationStatus() })));
r.get('/image-library/assets', h((req, res) => res.json({ assets: listAssets({ term: String(req.query.q || '') }) })));
r.get('/image-library/duplicates', h((_req, res) => res.json(duplicatesReport())));
r.post('/image-library/check-links', h(async (_req, res) => res.json(await checkLinks())));
r.post('/image-library/upload', libUpload.array('files', 200), h(async (req, res) => {
  if (!req.files?.length) throw new AppError(422, 'validation_failed', 'Pick at least one image.', { files: 'required' });
  const overwrite = req.body?.overwrite === 'true' || req.body?.overwrite === '1';
  res.json(await bulkUpload(req.files, { overwrite, createdBy: 'admin' }));
}));
r.post('/image-library/assign', h((req, res) => {
  const { slug, asset_id } = z.object({ slug: z.string().trim().min(1).max(80), asset_id: z.coerce.number().int().positive() }).parse(req.body);
  assignAsset(slug, asset_id);
  res.json(libraryStatus());
}));
r.post('/image-library/unassign', h((req, res) => {
  const { slug } = z.object({ slug: z.string().trim().min(1).max(80) }).parse(req.body);
  unassign(slug);
  res.json(libraryStatus());
}));
r.delete('/image-library/assets/:id', h(async (req, res) => { await deleteAsset(Number(req.params.id)); res.json({ deleted: true }); }));

r.get('/image-library/generation', h((_req, res) => res.json({ ...generationStatus(), candidates: listCandidates() })));
/** Pilot readiness: which settings exist (booleans only, never values) — makes no provider or R2 call. */
r.get('/image-library/readiness', h((_req, res) => {
  const g = generationStatus(); const has = (k) => !!process.env[k];
  const checks = [
    { id: 'cf_token', ok: has('CF_AI_TOKEN'), label: 'CF_AI_TOKEN (Workers AI: Read + Edit)' },
    { id: 'cf_account', ok: has('CF_ACCOUNT_ID') || has('R2_ACCOUNT_ID'), label: 'CF_ACCOUNT_ID (or R2_ACCOUNT_ID)' },
    { id: 'provider', ok: g.configured, label: 'Image provider registered' },
    { id: 'r2', ok: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL'].every(has), label: 'R2_* (account, keys, bucket, public URL)' },
    { id: 'litestream_bucket', ok: has('BACKUP_R2_BUCKET'), label: 'BACKUP_R2_BUCKET (database replication)' },
  ];
  res.json({ ready: checks.slice(0, 4).every((c) => c.ok), provider: g.provider, daily_limit: g.daily_limit, used_today: g.used_today, checks });
}));
r.get('/image-library/prompt/:slug', h((req, res) => res.json({ prompt: defaultPrompt(String(req.params.slug)) })));
r.get('/image-library/batches', h((_req, res) => res.json({ batches: listBatches(), eligible: { missing: eligibleSections({ scope: 'missing' }).length, main: eligibleSections({ scope: 'main' }).length, missing_or_legacy: eligibleSections({ scope: 'missing_or_legacy' }).length }, ...generationStatus() })));
r.post('/image-library/batches', h((req, res) => {
  const b = z.object({ scope: z.enum(['missing', 'main', 'missing_or_legacy']).default('missing'), size: z.coerce.number().int().min(1).max(30).default(12), slugs: z.array(z.string().max(80)).max(30).optional() }).parse(req.body || {});
  const id = createBatch({ scope: b.scope, size: b.size, slugs: b.slugs || null, by: 'admin' });
  startBatch(id, { by: 'admin' });
  res.status(201).json(batchStatus(id));
}));
r.get('/image-library/batches/:id', h((req, res) => res.json(batchStatus(Number(req.params.id)))));
r.post('/image-library/batches/:id/resume', h((req, res) => { startBatch(Number(req.params.id), { by: 'admin' }); res.json(batchStatus(Number(req.params.id))); }));
r.post('/image-library/batches/:id/pause', h((req, res) => { pauseBatch(Number(req.params.id)); res.json(batchStatus(Number(req.params.id))); }));
r.post('/image-library/batches/:id/cancel', h((req, res) => { cancelBatch(Number(req.params.id)); res.json(batchStatus(Number(req.params.id))); }));
r.post('/image-library/batches/:id/retry-failed', h((req, res) => { retryFailed(Number(req.params.id)); startBatch(Number(req.params.id), { by: 'admin' }); res.json(batchStatus(Number(req.params.id))); }));
r.post('/image-library/generate', h(async (req, res) => {
  const body = z.object({ slug: z.string().trim().min(1).max(80), prompt: z.string().trim().max(600).optional(), regenerate: z.boolean().optional() }).parse(req.body);
  res.status(201).json(await requestCandidate(body.slug, { prompt: body.prompt, regenerate: body.regenerate, by: 'admin' }));
}));
r.get('/image-library/candidates/:id/preview', h((req, res) => {
  const c = candidateRow(Number(req.params.id));
  if (!c || !c.data) throw new AppError(404, 'not_found', 'No preview.');
  res.set('Cache-Control', 'private, no-store').type(c.mime || 'image/png').send(Buffer.from(c.data));
}));
r.post('/image-library/candidates/:id/approve', h(async (req, res) => { const out = await approveCandidate(Number(req.params.id), { by: 'admin' }); res.json({ asset: serializeAsset(out.asset), duplicate: out.duplicate, ...libraryStatus() }); }));
r.post('/image-library/candidates/:id/reject', h((req, res) => { rejectCandidate(Number(req.params.id)); res.json({ rejected: true }); }));

/* ---- platform homepage advertisements ---- */
r.post('/homepage-ads/image', deptUpload.single('file'), h(async (req, res) => {
  if (!req.file) throw new AppError(422, 'validation_failed', 'Pick an image.', { file: 'required' });
  res.json({ image: await saveHomepageAdImage(req.file.buffer) });
}));
r.delete('/homepage-ads/image', h(async (req, res) => {
  const body = z.object({ image: z.string().trim().min(1).max(500) }).parse(req.body);
  if (!body.image.includes('/homepage-ads/')) throw new AppError(422, 'validation_failed', 'Invalid campaign image.');
  await removeDeptImage(body.image);
  res.json({ removed: true });
}));
const homepageAdSchema = z.object({
  image: z.string().trim().min(1).max(500),
  title_ar: z.string().trim().min(2).max(80), title_en: z.string().trim().min(2).max(80),
  subtitle_ar: z.string().trim().max(160).optional().default(''), subtitle_en: z.string().trim().max(160).optional().default(''),
  cta_ar: z.string().trim().max(30).optional().default(''), cta_en: z.string().trim().max(30).optional().default(''),
  link: z.string().trim().min(1).max(200).refine((value) => value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && !/[\r\n]/.test(value), 'Use a safe internal page link.'),
  starts_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  ends_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  position: z.coerce.number().int().min(0).max(999).default(0), active: z.boolean().default(true),
}).refine((value) => !value.starts_at || !value.ends_at || value.ends_at >= value.starts_at, { message: 'End date must be after start date.', path: ['ends_at'] });
const homepageAdOut = (ad) => ({
  id: ad.id, image: ad.image_url, title: { ar: ad.title_ar, en: ad.title_en },
  subtitle: { ar: ad.subtitle_ar, en: ad.subtitle_en }, cta: { ar: ad.cta_ar, en: ad.cta_en },
  link: ad.link, startsAt: ad.starts_at, endsAt: ad.ends_at, position: ad.position, active: !!ad.active,
});
const homepageAdsOut = () => q.all('SELECT * FROM homepage_ads ORDER BY position, id').map(homepageAdOut);
const homepageAdWrite = (ad) => ({
  image_url: ad.image, title_ar: ad.title_ar, title_en: ad.title_en,
  subtitle_ar: ad.subtitle_ar, subtitle_en: ad.subtitle_en, cta_ar: ad.cta_ar, cta_en: ad.cta_en,
  link: ad.link, starts_at: ad.starts_at || null, ends_at: ad.ends_at || null,
  position: ad.position, active: Number(ad.active),
});
r.get('/homepage-ads', h((_req, res) => res.json({ items: homepageAdsOut() })));
r.post('/homepage-ads', h((req, res) => {
  const ad = homepageAdSchema.parse(req.body);
  const id = insert('homepage_ads', homepageAdWrite(ad));
  res.status(201).json({ ad: homepageAdOut(q.get('SELECT * FROM homepage_ads WHERE id=?', [id])), items: homepageAdsOut() });
}));
r.put('/homepage-ads/:id', h(async (req, res) => {
  const existing = q.get('SELECT * FROM homepage_ads WHERE id=?', [Number(req.params.id)]);
  if (!existing) throw new AppError(404, 'not_found', 'Homepage ad not found.');
  const ad = homepageAdSchema.parse(req.body);
  update('homepage_ads', existing.id, homepageAdWrite(ad));
  if (existing.image_url !== ad.image) await removeDeptImage(existing.image_url);
  res.json({ ad: homepageAdOut(q.get('SELECT * FROM homepage_ads WHERE id=?', [existing.id])), items: homepageAdsOut() });
}));
r.patch('/homepage-ads/:id', h((req, res) => {
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  const changed = q.run('UPDATE homepage_ads SET active=? WHERE id=?', [Number(active), Number(req.params.id)]).changes;
  if (!changed) throw new AppError(404, 'not_found', 'Homepage ad not found.');
  res.json({ items: homepageAdsOut() });
}));
r.delete('/homepage-ads/:id', h(async (req, res) => {
  const existing = q.get('SELECT * FROM homepage_ads WHERE id=?', [Number(req.params.id)]);
  if (!existing) throw new AppError(404, 'not_found', 'Homepage ad not found.');
  q.run('DELETE FROM homepage_ads WHERE id=?', [existing.id]);
  await removeDeptImage(existing.image_url);
  res.json({ items: homepageAdsOut() });
}));

r.delete('/departments/:id', h((req, res) => {
  const d = q.get('SELECT * FROM departments WHERE id=?', [Number(req.params.id)]);
  if (!d) throw new AppError(404, 'not_found', 'Department not found.');
  const used = q.val("SELECT COUNT(*) FROM stores WHERE departments LIKE '%,' || ? || ',%'", [d.slug]);
  if (q.val('SELECT COUNT(*) FROM departments WHERE parent_slug=?', [d.slug])) throw new AppError(409, 'department_has_children', 'Delete or move the sections under it first.');
  if (used) throw new AppError(409, 'department_in_use', `${used} stores use this department — deactivate it instead, or move the stores first.`);
  q.run('DELETE FROM departments WHERE id=?', [d.id]);
  res.json({ departments: adminDepartments() });
}));

/** Sections owners asked to publish on the marketplace: accept = it becomes a real department for every store that asked, reject = it stays private to the store. */
function pendingDept(id) {
  const d = q.get('SELECT * FROM departments WHERE id=?', [Number(id)]);
  if (!d || d.active || !PENDING_RE.test(d.slug)) throw new AppError(404, 'not_found', 'Request not found.');
  return d;
}
r.post('/departments/:id/approve', h((req, res) => {
  const d = pendingDept(req.params.id);
  const catSlug = d.slug.replace(/_/g, '-');
  const stores = q.all('SELECT DISTINCT store_id FROM categories WHERE slug=?', [catSlug]).map((x) => x.store_id);
  if (d.parent_slug && !q.get('SELECT 1 AS x FROM departments WHERE slug=? AND active=1', [d.parent_slug])) throw new AppError(409, 'parent_inactive', 'Activate the main section first.');
  tx(() => {
    q.run('UPDATE departments SET active=1 WHERE id=?', [d.id]);
    for (const sid of stores) {
      const have = decodeDepartments(q.val('SELECT departments FROM stores WHERE id=?', [sid]));
      if (!have.includes(d.slug)) q.run('UPDATE stores SET departments=? WHERE id=?', [encodeDepartments([...have, d.slug]), sid]);
    }
  });
  for (const sid of stores) notifyStore(sid, { title: 'اتقبل القسم الجديد ✅', body: `قسم «${d.name_ar}» بقى ظاهر في سوق تويست.`, url: '/dashboard/products' });
  res.json({ departments: adminDepartments() });
}));
r.post('/departments/:id/reject', h((req, res) => {
  const d = pendingDept(req.params.id);
  const stores = q.all('SELECT DISTINCT store_id FROM categories WHERE slug=?', [d.slug.replace(/_/g, '-')]).map((x) => x.store_id);
  if (q.val('SELECT COUNT(*) FROM departments WHERE parent_slug=?', [d.slug])) throw new AppError(409, 'department_has_children', 'Other sections are under it.');
  q.run('DELETE FROM departments WHERE id=?', [d.id]);
  for (const sid of stores) notifyStore(sid, { title: 'القسم الجديد', body: `قسم «${d.name_ar}» هيفضل ظاهر في متجرك بس، مش في سوق تويست.`, url: '/dashboard/products' });
  res.json({ departments: adminDepartments() });
}));

r.get('/stores/:slug/products', h((req, res) => {
  const store = q.get('SELECT id FROM stores WHERE slug=?', [req.params.slug]);
  if (!store) throw new AppError(404, 'not_found', 'Store not found.');
  const rows = q.all('SELECT id, name_ar, name_en, price, stock, status, featured, (SELECT COUNT(*) FROM variants v WHERE v.product_id=products.id) AS variants FROM products WHERE store_id=? ORDER BY featured DESC, id DESC', [store.id]);
  res.json({ products: rows.map((p) => ({ ...p, featured: Boolean(p.featured) })) });
}));

r.patch('/stores/:slug/products/:id', h((req, res) => {
  const body = z.object({
    featured: z.boolean().optional(),
    price: z.coerce.number().int().min(1).max(1_000_000).optional(),
    stock: z.coerce.number().int().min(0).max(100000).optional(),
    status: z.enum(['active', 'draft', 'archived']).optional(),
  }).parse(req.body);
  const p = q.get('SELECT p.id, p.price, p.compare_at_price FROM products p JOIN stores s ON s.id=p.store_id WHERE s.slug=? AND p.id=?', [req.params.slug, Number(req.params.id)]);
  if (!p) throw new AppError(404, 'not_found', 'Product not found.');
  if (body.price !== undefined && p.compare_at_price && p.compare_at_price <= body.price) throw new AppError(422, 'validation_failed', 'Compare-at price must be higher than price.', { price: 'compare_gt_price' });
  if (body.stock !== undefined && q.val('SELECT COUNT(*) FROM variants WHERE product_id=?', [p.id]) > 0) throw new AppError(400, 'has_variants', 'This product has variants — edit stock per variant in the full editor.');
  update('products', p.id, {
    featured: body.featured === undefined ? undefined : body.featured ? 1 : 0, price: body.price, stock: body.stock, status: body.status,
    updated_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
  });
  const np = q.get('SELECT id, price, stock, status, featured FROM products WHERE id=?', [p.id]);
  res.json({ ...np, featured: !!np.featured });
}));

/** Set a new password for the store owner (typed by the admin, or generated). Returned once so it can be handed over; only a hash is stored. */
r.post('/stores/:slug/reset-password', h(async (req, res) => {
  const { password } = z.object({ password: z.string().min(8).max(100).optional() }).parse(req.body || {});
  const row = q.get('SELECT u.id, u.email FROM stores s JOIN users u ON u.id=s.owner_id WHERE s.slug=?', [req.params.slug]);
  if (!row) throw new AppError(404, 'not_found', 'Store not found.');
  const pw = password || genPassword();
  const passwordHash = await hashPassword(pw);
  update('users', row.id, { password_hash: passwordHash, setup_token_hash: null, setup_expires: null, must_change_password: password ? 0 : 1 });
  revokeUserSessions(row.id);
  res.json(credentials(req, req.params.slug, row.email, pw));
}));

r.post('/stores/:slug/setup-link', h((req, res) => {
  const user = q.get('SELECT u.id FROM stores s JOIN users u ON u.id=s.owner_id WHERE s.slug=?', [req.params.slug]);
  if (!user) throw new AppError(404, 'not_found', 'Store not found.');
  res.json(makeSetupLink(req, user.id));
}));

/* ---- stories: which stores may post (off by default) + moderation ---- */
r.get('/stories', h((_req, res) => { res.json({ stores: adminStoryStores(), items: adminActiveStories(), platform: { max: PLATFORM_MAX_ACTIVE, hours: PLATFORM_HOURS, video: { maxSeconds: HQ_VIDEO_MAX_SECONDS, maxMb: Math.round(HQ_VIDEO_MAX_BYTES / 1048576) } } }); }));
r.get('/stories/products', h((req, res) => { res.json({ items: searchStoryProducts(req.query.q) }); }));

/* Twist's own (official) story: any photo/video/text, products from any store, a button to any page of the site */
const platformStoryUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 110 * 1024 * 1024, files: 1 } });
r.post('/stories/platform', platformStoryUpload.single('file'), h(async (req, res) => {
  let productIds = [];
  try { productIds = JSON.parse(req.body?.productIds || '[]'); } catch { throw badRequest('invalid_product', 'Choose products from the list.'); }
  const cta = req.body?.ctaHref ? { href: req.body.ctaHref, label: req.body.ctaLabel } : null;
  const common = { caption: req.body?.caption, bg: req.body?.bg, productIds, cta, hours: Number(req.body?.hours) || 24 };
  const fail = async (out, cleanup) => {
    if (cleanup) await cleanup();
    const map = { product: ['invalid_product', 'Choose active products from the list.'], link: ['invalid_link', 'Use a link inside the site, like /shop.'], empty: ['story_empty', 'Write some text or add a photo or video.'] };
    const [code, msg] = map[out.error] || ['story_limit', `Up to ${PLATFORM_MAX_ACTIVE} official stories at a time.`];
    throw badRequest(code, msg);
  };
  const done = () => res.status(201).json({ items: adminActiveStories() });
  if (!req.file) { const out = addPlatformStory(common); if (out.error) await fail(out); return done(); }
  if (looksLikeVideo(req.file.buffer)) {
    let video;
    try { video = await saveStoryVideo(req.file.buffer, 0, { hq: true }); } catch (e) { throw badRequest(e.code || 'video_failed', e.message); }
    const out = addPlatformStory({ ...common, video });
    if (out.error) await fail(out, () => deleteStoryVideo({ video_key: video.key, poster_key: video.posterKey, video_remote: video.remote ? 1 : 0 }));
    return done();
  }
  let image;
  try { image = await saveStoryImage(req.file.buffer, 0); } catch (e) { throw badRequest(e.code || 'invalid_image', e.message); }
  const out = addPlatformStory({ ...common, image });
  if (out.error) await fail(out, () => deleteStoryVideo({ poster_key: image.key, video_remote: image.remote ? 1 : 0 }));
  done();
}));
r.put('/stories/stores', h((req, res) => {
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  setAllStoriesAllowed(enabled);
  res.json({ stores: adminStoryStores() });
}));
r.put('/stories/stores/:slug', h((req, res) => {
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  const s = q.get('SELECT id FROM stores WHERE slug=?', [req.params.slug]);
  if (!s) throw new AppError(404, 'not_found', 'Store not found.');
  setStoriesAllowed(s.id, enabled);
  res.json({ stores: adminStoryStores() });
}));
r.delete('/stories/:id', h(async (req, res) => {
  if (!(await adminRemoveStory(Number(req.params.id)))) throw new AppError(404, 'not_found', 'Story not found.');
  res.json({ items: adminActiveStories() });
}));

export default r;
