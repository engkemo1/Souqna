import { Link } from 'react-router-dom';
import { MessageCircle, Pencil } from 'lucide-react';
import { useApi } from '../../lib/hooks.js';
import { useAuth } from '../../lib/auth.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { fillMessage, firstName, waLink } from '../../lib/ownerDesk.js';

/** The shop's ready WhatsApp messages: one tap opens the chat with the text written; the owner still presses send. */
export default function QuickMessages({ kind, name, phone, number, total }) {
  const { tr, lang } = useI18n();
  const { store, user } = useAuth();
  const { data } = useApi('/owner/quick-messages');
  const list = data?.[kind] || [];
  if (!list.length || !phone) return null;
  const vars = { name: firstName(name), number, total, shop: store ? tr(store.name) : '', link: store ? `${window.location.origin}/s/${store.slug}` : '' };
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{lang === 'ar' ? 'رسالة جاهزة على واتساب' : 'Ready WhatsApp message'}</p>
        {store && user?.staffPerm !== 'orders' && <Link to="/dashboard/messages" className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"><Pencil className="h-3 w-3" />{lang === 'ar' ? 'عدّل الرسايل' : 'Edit'}</Link>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {list.map((m, i) => (
          <a key={i} href={waLink(phone, fillMessage(m.text, vars))} title={fillMessage(m.text, vars)} target="_blank" rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-medium transition hover:border-[#1FA855] hover:bg-[#1FA855]/5">
            <MessageCircle className="h-3.5 w-3.5 text-[#0B6B5E]" />{m.title}
          </a>
        ))}
      </div>
    </div>
  );
}
