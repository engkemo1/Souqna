import { WhatsApp } from './SocialLinks.jsx';
import { SALES_WHATSAPP } from '../../config/contact.js';

/** The message, ready to send: what he wants, what he wrote and chose on the page, and the question. He can still change it inside WhatsApp before sending. */
export function waMessage({ hello = 'أهلاً Twist', intro, said = '', answers = [], ask }) {
  const body = [said.trim().slice(0, 700), ...answers.filter(([, v]) => String(v || '').trim()).map(([k, v]) => `${k}: ${String(v).trim()}`)].filter(Boolean);
  return body.length ? `${hello}\n${intro}:\n\n${body.join('\n')}\n\n${ask}` : `${hello}\n${intro}.\n${ask}`;
}

/**
 * A round WhatsApp button that stays on the screen of the service pages. It opens with the message already written (see waMessage).
 * On phones it steps aside while something is being typed, so it never covers the field.
 */
export default function ContactBubbles(message) {
  const text = waMessage(message);
  return (
    <a href={`https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" aria-label="كلمنا على واتساب" title="كلمنا على واتساب"
      className="fixed left-4 z-40 grid h-[54px] w-[54px] place-items-center rounded-full bg-[#25D366] text-white shadow-[0_10px_24px_rgba(3,36,77,.32)] ring-[3px] ring-white transition bottom-[calc(88px+env(safe-area-inset-bottom))] hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:shadow-ring max-md:[body:has(main_:is(input,textarea):focus)_&]:hidden md:bottom-6">
      <WhatsApp className="h-7 w-7" aria-hidden="true" />
    </a>
  );
}
