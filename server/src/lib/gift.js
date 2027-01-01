/**
 * «ابعتها هدية». Everything is paid in cash, so there are two honest ways: the shopper receives it with a written card and gives it himself (and pays as usual),
 * or it goes straight to the other person, and the team agrees the payment with the SENDER first. The person who gets a gift is never asked for money.
 * It is written at the top of the order's notes, which the shop, the team, the courier's sheet and both apps already show, so nobody can miss it.
 */
import { z } from 'zod';
import { normPhone } from './phone.js';

const line = (max) => z.string().max(max * 2).transform((v) => v.replace(/<[^>]*>/g, '').replace(/[<>\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max));
export const giftField = z.object({
  way: z.enum(['self', 'direct']).default('self'),
  to: line(60).optional().default(''),
  phone: z.string().trim().max(30).optional().default('').transform((v) => (v ? normPhone(v) : '')),
  message: line(200).optional().default(''),
}).superRefine((g, ctx) => {
  if (g.way !== 'direct') return;
  if (g.to.length < 2) ctx.addIssue({ code: 'custom', path: ['to'], message: 'name_required' });
  if (!/^01[0125]\d{8}$/.test(g.phone)) ctx.addIssue({ code: 'custom', path: ['phone'], message: 'phone_invalid' });
}).nullable().optional();

// What tells the courier not to take money is written only here: the same words typed by a shopper are taken out of his own text.
const own = (v) => String(v || '').replace(/🎁/g, '').replace(/توصل\s+للمستلم\s+على\s+طول/g, '').trim();
export const giftNotes = (gift, text = '') => {
  const notes = own(text); const g = gift && { ...gift, to: own(gift.to), message: own(gift.message) };
  if (!g) return notes;
  return [
    `🎁 هدية${g.to ? ` لـ ${g.to}` : ''}. من غير فاتورة ولا سعر جوه الكيس.`,
    g.message ? `اكتبوا على الكارت: «${g.message}»` : '',
    g.way === 'direct' ? `توصل للمستلم على طول (${g.phone}). ماتحصّلوش منه أي فلوس: الدفع من صاحب الطلب قبل ما تخرج.` : '',
    notes,
  ].filter(Boolean).join('\n');
};
