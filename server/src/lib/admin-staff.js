/**
 * Admin staff accounts: username + password, with per-section access (none / view / edit).
 * The owner (holder of ADMIN_KEY) keeps full access and is the break-glass login. Staff sign in with a
 * password and get a signed token that travels in the same `x-admin-key` header, so every existing admin call works unchanged.
 * Access is enforced here on the server, per request: GET needs "view", anything else needs "edit".
 */
import crypto from 'node:crypto';
import { q, db } from '../db/index.js';
import { config } from '../config.js';
import './insights.js';

db.exec(`
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL DEFAULT '',
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  perms_json TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1,
  token_version INTEGER NOT NULL DEFAULT 1,
  failed INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);
try { db.exec('ALTER TABLE admin_audit ADD COLUMN actor TEXT'); } catch { /* column already there */ }

/** One entry per area of the panel. `key` is stored in the account; labels are what the owner sees. */
export const SECTIONS = [
  { key: 'home', label: 'نظرة عامة والتنبيهات', desc: 'ملخص المبيعات والأرقام العامة والتنبيهات.' },
  { key: 'orders', label: 'الطلبات', desc: 'كل أوردرات المنصة وتغيير حالتها وحذفها.' },
  { key: 'deliveries', label: 'التوصيل', desc: 'توصيلات علينا: الاستلام والتسليم وتعيين المندوب.' },
  { key: 'requests', label: 'الطلبات الخاصة', desc: 'طلبات من برّه، التصميمات المخصصة، جهاز العروسة، وخدمات المحلات.' },
  { key: 'stores', label: 'المحلات والاشتراكات', desc: 'تفعيل المحلات وإيقافها وإدارتها والاشتراكات.' },
  { key: 'catalog', label: 'المنتجات والأقسام والصور', desc: 'المنتجات، الأقسام، مكتبة الصور، الستوري، وروابط SEO.' },
  { key: 'customers', label: 'العملاء', desc: 'حسابات العملاء وبياناتهم.' },
  { key: 'marketing', label: 'التسويق والعروض', desc: 'الكوبونات، الحملات، عجلة الحظ، أدوات النمو، والإعلانات.' },
  { key: 'network', label: 'شبكة التوصيل', desc: 'مناطق التوصيل والرسوم وأفراد الدليفري.' },
  { key: 'finance', label: 'الفلوس والعمولات', desc: 'حساب المناديب، العمولات، التسويات، والأرباح.' },
  { key: 'analytics', label: 'التحليلات والتقارير', desc: 'الزيارات، رحلة الزوار، التقارير، وتصدير البيانات.' },
  { key: 'reviews', label: 'التقييمات', desc: 'مراجعة التقييمات وإخفاؤها والرد عليها.' },
  { key: 'ai', label: 'الذكاء الاصطناعي', desc: 'تويلا: الإعدادات والتدريب والمراجعة.' },
  { key: 'system', label: 'الإعدادات والربط وسجل الحركات', desc: 'واتساب، الكاشير، النسخ الاحتياطي، وسجل الحركات.' },
];
export const SECTION_KEYS = SECTIONS.map((s) => s.key);

/** First match wins. Anything not listed is refused for staff (safe by default). */
const RULES = [
  [/^\/(me|notifications|push|inbox)(\/|$)/, '*'],
  [/^\/staff(\/|$)/, 'owner'],
  [/^\/deliveries\/(commission|settlement|owed|settle|settle-courier)(\/|$)/, 'finance'],
  [/^\/(couriers|commission|economics)(\/|$)/, 'finance'],
  [/^\/(overview|today|alerts)(\/|$)/, 'home'],
  [/^\/(deliveries|delivery-runs)(\/|$)/, 'deliveries'],
  [/^\/(orders|returns)(\/|$)/, 'orders'],
  [/^\/(sourcing|custom-requests|brides|services)(\/|$)/, 'requests'],
  [/^\/(stores|subscriptions|applications)(\/|$)/, 'stores'],
  [/^\/(products|departments|category-aliases|category-migrations|category-requests|category-review|image-library|photos|stories|look-of-day|visual|visual-tags|slug-redirects|broken-links)(\/|$)/, 'catalog'],
  [/^\/(buyers|customers)(\/|$)/, 'customers'],
  [/^\/(sale-campaigns|coupons|wheel|growth-tools|notify|featured|homepage-ads|campaigns|free-shipping)(\/|$)/, 'marketing'],
  [/^\/(delivery-zones|delivery-rates|delivery-people)(\/|$)/, 'network'],
  [/^\/(traffic|visitors|insights|growth|metrics|reports|export|search-fix|search-synonyms)(\/|$)/, 'analytics'],
  [/^\/(reviews|questions)(\/|$)/, 'reviews'],
  [/^\/(stylist|stylist-log|look-review|moda-prompts|ai-usage)(\/|$)/, 'ai'],
  [/^\/(whatsapp|cashier-sync|backup|status|resources|audit)(\/|$)/, 'system'],
];
export const sectionOf = (path) => { for (const [re, s] of RULES) if (re.test(path)) return s; return null; };

const LEVELS = { none: 0, view: 1, edit: 2 };
const parsePerms = (json) => { try { const o = JSON.parse(json || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };

/** Clean a perms object from the UI: only known sections, only none/view/edit; "*" means everything. */
export function cleanPerms(input) {
  const out = {};
  if (input && typeof input === 'object') {
    if (LEVELS[input['*']] > 0) out['*'] = input['*'];
    for (const k of SECTION_KEYS) if (LEVELS[input[k]] > 0) out[k] = input[k];
  }
  return out;
}
export function levelOf(user, section) {
  if (!user) return 'edit';
  if (user.role === 'owner') return 'edit';
  const p = user.perms || {};
  return p[section] || p['*'] || 'none';
}
/** Resolved level for every section (what the panel uses to build its menu). */
export const resolvedPerms = (user) => Object.fromEntries(SECTION_KEYS.map((k) => [k, levelOf(user, k)]));

/** null = allowed; otherwise a message for the 403. */
export function denyReason(user, method, path) {
  if (!user) return null; // the key holder
  const sec = sectionOf(path);
  if (sec === '*') return null;
  if (sec === 'owner') return user.role === 'owner' ? null : 'إدارة الموظفين للمالك بس.';
  if (!sec) return 'القسم ده مش متاح للحسابات المحدودة.';
  const need = method === 'GET' || method === 'HEAD' ? 1 : 2;
  const has = LEVELS[levelOf(user, sec)];
  if (has >= need) return null;
  const label = SECTIONS.find((s) => s.key === sec)?.label || sec;
  return has === 0 ? `مفيش عندك صلاحية على قسم «${label}».` : `عندك صلاحية عرض بس في قسم «${label}»، مش تعديل.`;
}

/* ---- tokens ---- */
const TOKEN_MS = 12 * 3600e3;
const macOf = (uid, exp, tv) => crypto.createHmac('sha256', `${config.jwtSecret}|admin-staff`).update(`${uid}.${exp}.${tv}`).digest('base64url');
export const isStaffToken = (v) => typeof v === 'string' && v.startsWith('staff.');
export function makeStaffToken(user) {
  const exp = Date.now() + TOKEN_MS;
  return `staff.${user.id}.${exp}.${macOf(user.id, exp, user.token_version)}`;
}
export const publicUser = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, perms: parsePerms(u.perms_json), active: !!u.active, lastLogin: u.last_login || null, createdAt: u.created_at });
export function verifyStaffToken(tok) {
  const [, id, exp, mac] = String(tok || '').split('.');
  if (!id || !exp || !mac || !(Number(exp) > Date.now())) return null;
  const u = q.get('SELECT * FROM admin_users WHERE id=?', [Number(id)]);
  if (!u || !u.active) return null;
  const want = Buffer.from(macOf(u.id, exp, u.token_version)); const got = Buffer.from(mac);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  return { id: u.id, username: u.username, name: u.name, role: u.role, perms: parsePerms(u.perms_json) };
}
