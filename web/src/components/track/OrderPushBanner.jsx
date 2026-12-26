import { useState } from 'react';
import { BellRing } from 'lucide-react';
import Button from '../ui/Button.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { useOrderPush } from '../../lib/orderPush.js';
import { useToast } from '../ui/Toast.jsx';

/** «Tell me on my phone when my order moves»: one tap, no account. Hidden when unsupported, already on, or blocked. */
export default function OrderPushBanner({ tokens, className = '', text = '', cta = '' }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const toast = useToast();
  const push = useOrderPush();
  const [busy, setBusy] = useState(false);
  if (!push.supported || !push.ready || push.enabled || push.permission === 'denied') return null;
  const on = async () => {
    setBusy(true);
    try { const ok = await push.enable(tokens); if (ok) toast({ title: ar ? 'تمام، هنبعتلك إشعار مع كل تحديث' : 'Done, we will notify you on every update' }); }
    catch { toast({ tone: 'error', title: ar ? 'مقدرناش نفعّل الإشعارات. جرّب تاني.' : 'Could not turn on notifications. Please try again.' }); }
    setBusy(false);
  };
  return (
    <div className={`flex items-center gap-3 rounded-2xl border border-brand/20 bg-brand/[0.04] p-3.5 ${className}`}>
      <BellRing className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm font-medium">{text || (ar ? 'عايز يوصلك إشعار على موبايلك لما طلبك يتأكد أو يخرج للتوصيل؟' : 'Get a phone notification when your order is confirmed or on its way?')}</p>
      <Button size="sm" loading={busy} onClick={on}>{cta || (ar ? 'فعّل الإشعارات' : 'Turn on')}</Button>
    </div>
  );
}
