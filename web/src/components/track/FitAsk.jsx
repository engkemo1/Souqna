import { useState } from 'react';
import { api } from '../../lib/api.js';
import { invalidate } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';

/** «المقاس طلع إيه؟»: one tap after delivery, no form. Pressing another answer changes it. */
export default function FitAsk({ token, item }) {
  const { lang } = useI18n();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const [fit, setFit] = useState(item.fit || '');
  const [failed, setFailed] = useState(false);
  const send = async (v) => {
    const before = fit; setFit(v); setFailed(false);
    try { await api(`/track/${token}/fit`, { method: 'POST', body: { productId: item.productId, fit: v } }); invalidate('/stores/'); } catch { setFit(before); setFailed(true); }
  };
  return (
    <div className="mt-2 w-full basis-full rounded-xl bg-surface p-3">
      <p className="text-[13px] font-semibold">{fit ? L('شكرًا! ده بيساعد غيرك يختار مقاسه', 'Thanks! This helps others pick a size') : L('المقاس طلع إيه؟', 'How did the size fit?')}</p>
      <div className="mt-2 flex gap-2">
        {[['small', L('ضيق', 'Small')], ['true', L('مظبوط', 'True to size')], ['large', L('واسع', 'Large')]].map(([v, l]) => (
          <button key={v} type="button" aria-pressed={fit === v} onClick={() => send(v)} className={`min-h-10 flex-1 rounded-full border px-3 text-[13px] font-semibold transition ${fit === v ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-elevated hover:bg-fg/[0.04]'}`}>{l}</button>
        ))}
      </div>
      {failed && <p role="alert" className="mt-1.5 text-xs font-medium text-sale">{L('ماتسجّلتش، جرّب تاني.', 'Not saved, please try again.')}</p>}
    </div>
  );
}
