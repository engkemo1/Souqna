import { useState } from 'react';
import { Repeat2, Check, Trash2 } from 'lucide-react';
import { ageLabel } from '../../lib/childSize.js';
import { colorName } from '../../lib/colorName.js';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import SmartImage from '../ui/SmartImage.jsx';
import Button from '../ui/Button.jsx';
import { useToast } from '../ui/Toast.jsx';

const KNOWN = ['swap_closed', 'option_gone', 'total_changed'];

/** «قطعة من طلبك خلصت»: pick a replacement from the same shop in the same size, or carry on without it. Nothing changes before the final button. */
export default function SwapCard({ swap: s, order, token, reload }) {
  const { tr, lang } = useI18n();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const toast = useToast();
  const [pick, setPick] = useState(null); // option index | 'remove'
  const [busy, setBusy] = useState(false);
  const opt = typeof pick === 'number' ? s.options[pick] : null;
  const variant = (x) => [colorName(x.color), ageLabel(x.size, lang)].filter(Boolean).join(' · ');
  const diff = (d) => (d === 0 ? L('نفس السعر', 'Same price') : d > 0 ? L(`+${formatMoney(d, lang)}`, `+${formatMoney(d, lang)}`) : L(`أوفر ${formatMoney(-d, lang)}`, `Save ${formatMoney(-d, lang)}`));
  const send = async () => {
    setBusy(true);
    try {
      await api(`/track/${token}/swap`, { method: 'POST', body: opt ? { action: 'swap', swapId: s.id, productId: opt.productId, variantId: opt.variantId, expectedTotal: opt.total } : { action: 'remove', swapId: s.id } });
      toast({ title: opt ? L('تمام، بدّلنا القطعة في طلبك', 'Done, the piece is replaced') : s.only ? L('الطلب اتلغى', 'Order cancelled') : L('تمام، هنكمّل بالباقي', 'Done, we carry on with the rest') });
    } catch (e) { toast({ tone: 'error', title: KNOWN.includes(e.code) && lang === 'ar' ? e.message : L('حصلت مشكلة، جرّب تاني', 'Something went wrong. Please try again.') }); }
    setPick(null);
    await reload();
    setBusy(false);
  };
  return (
    <section className="mb-4 rounded-3xl border-2 border-brand/30 bg-elevated p-5">
      <div className="flex items-center gap-3">
        <SmartImage media={s.image} ratio="4 / 5" sizes="56px" className="w-12 shrink-0 rounded-lg opacity-60 grayscale" />
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold"><Repeat2 className="h-4 w-4 shrink-0 text-brand" />{L('القطعة دي خلصت من المحل', 'This piece is sold out')}</h2>
          <p className="truncate text-sm text-muted">{[tr(s.name), variant(s), s.qty > 1 && `× ${s.qty}`].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {s.options?.length > 0 ? (
        <>
          <p className="mt-4 text-sm font-medium">{L(`اختار بديل من نفس المحل${s.size ? ' وبنفس مقاسك' : ''}:`, `Pick a replacement from the same shop${s.size ? ' in your size' : ''}:`)}</p>
          <div className="no-scrollbar -mx-5 mt-2 flex snap-x scroll-px-5 gap-2.5 overflow-x-auto px-5 pb-1" role="radiogroup" aria-label={L('البدايل', 'Replacements')}>
            {s.options.map((x, i) => (
              <button key={`${x.productId}-${x.variantId}`} type="button" role="radio" aria-checked={pick === i} onClick={() => setPick(i)} className={`relative w-32 shrink-0 snap-start overflow-hidden rounded-2xl border-2 text-start transition ${pick === i ? 'border-primary' : 'border-line hover:border-line-strong'}`}>
                <SmartImage media={x.image} ratio="4 / 5" sizes="128px" className="w-full" />
                {pick === i && <span className="absolute end-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-on-primary"><Check className="h-4 w-4" /></span>}
                <span className="block p-2">
                  <span className="block truncate text-[13px] font-semibold">{x.sameProduct ? L('نفس القطعة، لون تاني', 'Same piece, other colour') : tr(x.name)}</span>
                  <span className="block truncate text-xs text-muted">{variant(x) || ' '}</span>
                  <span className="mt-0.5 block text-[13px] font-bold tabular">{formatMoney(x.price, lang)}</span>
                  <span className={`block text-xs font-semibold ${x.diff > 0 ? 'text-muted' : 'text-success'}`}>{diff(x.diff)}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      ) : <p className="mt-4 text-sm text-muted">{L('للأسف مفيش بديل قريب بمقاسك في المحل دلوقتي.', 'Sorry, the shop has no close replacement in your size right now.')}</p>}
      <button type="button" aria-pressed={pick === 'remove'} onClick={() => setPick('remove')} className={`mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-start text-sm font-semibold ${pick === 'remove' ? 'border-primary' : 'border-line hover:border-line-strong'}`}>
        <Trash2 className="h-4 w-4 shrink-0 text-muted" />{s.only ? L('مش عايز بديل، الغي الطلب', 'No replacement, cancel the order') : L('كمّل من غيرها', 'Carry on without it')}
      </button>
      {pick !== null && (
        <Button full className="mt-3" loading={busy} onClick={send}>
          {pick === 'remove' && s.only ? L('أكّد إلغاء الطلب', 'Confirm cancelling') : L(`أكّد · الإجمالي ${formatMoney(opt ? opt.total : s.removeTotal, lang)}`, `Confirm · total ${formatMoney(opt ? opt.total : s.removeTotal, lang)}`)}
        </Button>
      )}
      {pick !== null && !(pick === 'remove' && s.only) && order.deliveryGroupCount > 1 && <p className="mt-2 text-center text-xs text-muted">{L('ده إجمالي طلب المحل ده بس، من غير باقي السلة.', "This is this shop's order only, not the whole basket.")}</p>}
    </section>
  );
}
