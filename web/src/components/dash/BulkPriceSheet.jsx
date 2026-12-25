import { useState } from 'react';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney, formatNumber } from '../../lib/format.js';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';
import { Field, Input, Segmented } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { errorMessage } from '../ui/States.jsx';

/** Raise or lower the price itself (not a discount: no crossed-out old price), rounded to the nearest 5. */
export default function BulkPriceSheet({ open, items, count, onClose, onDone }) {
  const { t, tr, lang } = useI18n();
  const toast = useToast();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const [dir, setDir] = useState('up');
  const [v, setV] = useState('10');
  const [busy, setBusy] = useState(false);
  const n = Number(v);
  const valid = Number.isInteger(n) && n >= 1 && n <= (dir === 'up' ? 100 : 50);
  const pct = dir === 'up' ? n : -n;
  const sample = items[0];
  const go = async () => {
    setBusy(true);
    try {
      const r = await api('/owner/products/bulk', { method: 'POST', body: { ids: items.map((x) => x.id), action: 'price', percent: pct } });
      toast({ title: L(`اتغيّر سعر ${formatNumber(r.done, lang)} منتج`, `${r.done} prices changed`) });
      onDone(r); onClose();
    } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title={L(`سعر ${formatNumber(count, lang)} منتج`, `Price of ${count} products`)} side="end" size="md"
      footer={<Button full loading={busy} disabled={!valid || !items.length} onClick={go}>{dir === 'up' ? L('ارفع السعر', 'Raise prices') : L('نزّل السعر', 'Lower prices')}</Button>}>
      <div className="space-y-5 py-4">
        <Segmented value={dir} onChange={setDir} className="w-full [&>button]:flex-1" options={[{ value: 'up', label: L('ارفع', 'Raise') }, { value: 'down', label: L('نزّل', 'Lower') }]} />
        <Field label={L('بنسبة كام؟', 'By how much?')} hint={dir === 'up' ? L('من 1 لـ 100', '1 to 100') : L('من 1 لـ 50', '1 to 50')}><Input inputMode="numeric" suffix="%" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 3))} /></Field>
        {sample && valid && <p className="rounded-xl bg-fg/[0.04] p-3 text-sm">{L('مثال: ', 'Example: ')}<b>{tr(sample.name)}</b> — {L('من', 'from')} <span className="tabular">{formatMoney(sample.price, lang)}</span> {L('إلى', 'to')} <b className="tabular">{formatMoney(Math.max(1, Math.round((sample.price * (100 + pct)) / 500) * 5), lang)}</b></p>}
        <p className="text-xs leading-5 text-muted">{L('ده بيغيّر السعر نفسه ومش بيظهر كخصم. السعر بيتقرّب لأقرب 5 جنيه، والمنتج اللي عليه خصم بيتغيّر سعره قبل وبعد الخصم بنفس النسبة.', 'This changes the price itself and is not shown as a discount. Prices round to the nearest 5; products on sale move both prices.')}</p>
      </div>
    </Sheet>
  );
}
