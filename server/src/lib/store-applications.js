import { q, update } from '../db/index.js';
import { config } from '../config.js';
import { notifyStore } from './push.js';

/** Shop join requests: what was sent, and the two answers (used by the requests page, the shop editor and the bulk actions). */
export const applicationOf = (store) => { try { return JSON.parse(store?.application_json || '{}') || {}; } catch { return {}; } };

/** Where the shop sells from: it decides what else is worth asking (a street shop has a map and hours, an online page has neither). */
export const SELLS_FROM = ['street', 'home', 'online'];
export const PIECES = ['few', 'some', 'many']; // under 20, 20 to 100, more

/** What the request still lacks, in the words both apps and the team read. [] = complete. Only what we cannot decide without: the map, the hours, the logo and the rest are welcome, never asked for. */
export function missingOf(s, a = applicationOf(s)) {
  return [
    !a.kind && ['kind', 'بتبيع إيه'],
    !a.pieces && ['pieces', 'عدد القطع'],
    !SELLS_FROM.includes(a.sellsFrom) && ['where', 'بتبيع منين'],
    a.sellsFrom !== 'online' && !s.address_ar && ['address', 'العنوان'],
    a.sellsFrom === 'online' && !(a.page || s.instagram || s.facebook || s.tiktok) && ['page', 'صفحة المحل'],
  ].filter(Boolean).map(([key, label]) => ({ key, label }));
}

/** One box for «صفحة المحل»: a pasted link or a name → the column the shop's page reads. */
export function pageColumns(page) {
  const out = { instagram: null, facebook: null, tiktok: null };
  const raw = String(page || '').trim(); if (!raw) return out;
  const to = /facebook\.|fb\.|m\.me/i.test(raw) ? 'facebook' : /tiktok\./i.test(raw) ? 'tiktok' : 'instagram';
  let name = raw;
  if (/[./]/.test(raw) && /(instagram|tiktok|facebook|fb)\.\w+\/?|m\.me/i.test(raw)) {
    try {
      const u = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`); const seg = u.pathname.split('/').filter(Boolean);
      name = seg[0] === 'profile.php' ? u.searchParams.get('id') || '' : ['share', 'groups', 'pages', 'p', 'reel'].includes(seg[0]) ? '' : seg[0] || ''; // a share link has no name in it: the team still sees the link itself
    } catch { name = ''; }
  }
  else if (!raw.startsWith('@')) name = ''; // a bare name may be on any site: the team sees it, but no public link is guessed from it
  name = name.replace(/^@/, '').trim();
  if (/^[\w.-]{2,60}$/.test(name)) out[to] = name;
  return out;
}

const site = () => String(config.siteUrl || 'https://twistegy.com').replace(/\/$/, '');
const load = (id) => q.get('SELECT id, name_ar, phone, status, application_json FROM stores WHERE id=?', [id]);

/** Ready WhatsApp text the team can send by hand: a new shop often has no alerts turned on yet. */
const message = (s, text) => ({ phone: s.phone, text });

export function approveStore(id) {
  const s = load(id);
  update('stores', s.id, { status: 'active', review_note: null, application_json: JSON.stringify({ ...applicationOf(s), reviewedAt: new Date().toISOString() }) });
  notifyStore(s.id, { title: 'محلك اتفعّل 🎉', body: 'مبروك! تقدر دلوقتي تضيف منتجاتك وتستقبل أول طلب.', url: '/dashboard', tag: 'store-approved' });
  return message(s, `مبروك 🎉 محلك «${s.name_ar}» اتفعّل على Twist.\nادخل لوحة محلك دلوقتي وضيف منتجاتك: ${site()}/login\nلو محتاج أي مساعدة إحنا معاك.`);
}

export function rejectStore(id, reason) {
  const s = load(id);
  update('stores', s.id, { status: 'rejected', review_note: reason, application_json: JSON.stringify({ ...applicationOf(s), reviewedAt: new Date().toISOString() }) });
  notifyStore(s.id, { title: 'طلب محلك محتاج تعديل', body: reason, url: '/dashboard', tag: 'store-rejected' });
  return message(s, `أهلاً، معاك فريق Twist بخصوص طلب محل «${s.name_ar}».\nمحتاجين تعديل بسيط: ${reason}\nعدّل الطلب وابعته تاني من هنا: ${site()}/login`);
}
