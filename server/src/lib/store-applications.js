import { q, update } from '../db/index.js';
import { config } from '../config.js';
import { notifyStore } from './push.js';

/** Shop join requests: what was sent, and the two answers (used by the requests page, the shop editor and the bulk actions). */
export const applicationOf = (store) => { try { return JSON.parse(store?.application_json || '{}') || {}; } catch { return {}; } };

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
