import { useEffect, useMemo, useState } from 'react';
import { Truck } from 'lucide-react';
import { GOVERNORATES } from '@souqna/shared';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { ask } from '../../lib/ask.js';
import { formatMoney } from '../../lib/format.js';
import { tryOnAt } from '../../lib/tryOn.js';
import { areasFor, feeFor, readShipTo, saveShipTo } from '../../lib/shipTo.js';
import { cx } from '../ui/cx.js';
import ShipByPhone from './ShipByPhone.jsx';

const OTHER = '__other';
const box = 'h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-elevated px-3 text-[15px] font-semibold text-fg outline-none focus:border-ring';

/**
 * «التوصيل لحد عندك»: the shopper picks the governorate (and the area around Banha) and sees the delivery price at once.
 * `stores` (the basket: [{ slug, items }]) asks the server, so several shops, free delivery and campaigns are priced exactly as in the checkout.
 * `value` + `onChange` make it follow a form (the checkout); without them it remembers the choice itself.
 */
export default function ShipTo({ stores = null, value = null, onChange = null, onFee = null, free = false, className = '' }) {
  const { lang, t } = useI18n(); const ar = lang === 'ar';
  const { data } = useApi('/marketplace/delivery-areas');
  const [own, setOwn] = useState(() => readShipTo() || { governorate: '', city: '' });
  const place = value || own;
  const [other, setOther] = useState(false); // «منطقة تانية»
  const list = useMemo(() => {
    const seen = new Set();
    return areasFor(data?.areas, 'Qalyubia').map((a) => ({ name: a.city || a.name, fee: a.fee })).filter((a) => a.name && !seen.has(a.name) && seen.add(a.name))
      .sort((a, b) => a.fee - b.fee || a.name.localeCompare(b.name, 'ar'));
  }, [data]);
  // Banha's own neighbourhoods first: they cost less than the general «بنها» price, which is only for a neighbourhood that is not named
  const [town, around] = useMemo(() => { const rest = list.filter((a) => !/^(بنها|Banha)$/.test(a.name)); const top = list.find((a) => a.name === 'بنها')?.fee || 45; return [rest.filter((a) => a.fee < top), rest.filter((a) => a.fee >= top).sort((a, b) => a.name.localeCompare(b.name, 'ar'))]; }, [list]);
  const put = (next) => { if (onChange) onChange(next); else { setOwn(next); } saveShipTo({ ...next, banha: tryOnAt(next, data?.areas) === 'yes' }); };
  const near = place.governorate === 'Qalyubia';
  const listed = list.some((a) => a.name === place.city);
  const ready = Boolean(place.governorate) && (!near || other || Boolean(place.city));
  const cityToAsk = place.city || (ready ? t(`gov.${place.governorate}`) : '');

  // the basket's exact price; a single product uses the price list
  const [live, setLive] = useState(null); const [again, setAgain] = useState(0);
  const key = stores ? JSON.stringify([stores, place.governorate, cityToAsk]) : '';
  useEffect(() => {
    if (!stores?.length || !ready || cityToAsk.length < 2) { setLive(null); return undefined; }
    let on = true; setLive(null);
    const id = setTimeout(() => {
      ask('/marketplace/delivery-fee', { governorate: place.governorate, city: cityToAsk, stores }, { alive: () => on })
        .then((r) => { if (on) setLive({ fee: r.feeStatus === 'pending' ? null : r.fee }); }).catch(() => { if (on) setLive({ failed: true }); });
    }, 250);
    return () => { on = false; clearTimeout(id); };
  }, [key, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const fee = !ready ? undefined : free ? 0 : stores ? live?.fee : feeFor(data, place.governorate, place.city || (other ? OTHER : ''));
  useEffect(() => { onFee?.(ready ? fee : undefined); }, [fee, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const failed = Boolean(stores && ready && !free && live?.failed);

  if (!data) return null;
  const from = list[0]?.fee;
  return (
    <section className={cx('rounded-2xl border border-line bg-elevated p-4', className)} aria-label={ar ? 'سعر التوصيل' : 'Delivery price'}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-bold"><Truck className="h-[18px] w-[18px] shrink-0 text-brand" strokeWidth={1.9} />{ar ? 'التوصيل لحد عندك' : 'Delivery to you'}</h2>
        <strong className="text-base font-bold tabular" role="status">{fee === undefined ? (ready && stores && !failed ? '…' : '') : fee === null ? '' : fee === 0 ? (ar ? 'مجاني' : 'Free') : formatMoney(fee, lang)}</strong>
      </div>
      <div className="mt-3 flex gap-2">
        <select aria-label={ar ? 'المحافظة' : 'Governorate'} value={place.governorate} className={box} onChange={(e) => { setOther(false); put({ governorate: e.target.value, city: '' }); }}>
          {!place.governorate && <option value="">{ar ? 'اختار محافظتك' : 'Choose your governorate'}</option>}
          {GOVERNORATES.map((g) => <option key={g} value={g}>{t(`gov.${g}`)}</option>)}
        </select>
        {near && (
          <select aria-label={ar ? 'المنطقة' : 'Area'} value={listed ? place.city : place.city || other ? OTHER : ''} className={box}
            onChange={(e) => { const v = e.target.value; setOther(v === OTHER); put({ governorate: 'Qalyubia', city: v === OTHER ? '' : v }); }}>
            {!listed && !place.city && !other && <option value="">{ar ? 'اختار منطقتك' : 'Choose your area'}</option>}
            {town.length > 0 && <optgroup label={ar ? 'بنها' : 'Banha'}>{town.map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}{list.some((a) => a.name === 'بنها') && <option value="بنها">{ar ? 'بنها، حي تاني' : 'Banha, another area'}</option>}</optgroup>}
            {around.length > 0 && <optgroup label={ar ? 'قرى ومراكز' : 'Around Banha'}>{around.map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}</optgroup>}
            <option value={OTHER}>{place.city && !listed ? place.city : (ar ? 'منطقة تانية' : 'Another area')}</option>
          </select>
        )}
      </div>
      {ready && !failed && fee === null ? <ShipByPhone className="mt-3" place={place.city || (ar || near ? t(`gov.${place.governorate}`) : place.governorate)} /> : <p className="mt-2.5 text-[13px] leading-5 text-muted">
        {!ready ? (ar ? `اختار مكانك وشوف السعر${from ? `. جوه بنها من ${formatMoney(from, lang)}` : ''}.` : 'Choose your place to see the price.')
          : failed ? <>{ar ? 'مقدرناش نجيب السعر دلوقتي. ' : 'We could not get the price. '}<button type="button" className="min-h-11 font-bold text-brand underline" onClick={() => setAgain((n) => n + 1)}>{ar ? 'جرّب تاني' : 'Try again'}</button></>
          : fee === undefined ? (ar ? 'بنحسب السعر…' : 'Getting the price…')
          : fee === 0 ? (ar ? 'مفيش مصاريف توصيل على طلبك.' : 'No delivery cost on this order.')
            : (ar ? 'الشحن بيتدفع مرة واحدة: زوّد من نفس المحل والسعر زي ما هو.' : 'You pay delivery once: add more from the same shop at no extra delivery.')}
      </p>}
    </section>
  );
}
