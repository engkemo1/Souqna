import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { formatMoney } from '../../lib/format.js';
import { EGYPT_AREAS, GOV_CODE_BY_AR } from '../../lib/egyptAreas.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

// One search box for the area: pick a listed area (with its fee) or just type any name (then Twist team calls the customer about shipping).
export default function AreaCombobox({ id, areas, value, onText, onPick, govFees = {}, gov = '', lang = 'ar', placeholder, invalid = false, quiet = false }) {
  const ar = lang === 'ar';
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('touchstart', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); };
  }, []);
  const list = useMemo(() => {
    const q = norm(value);
    const exact = areas.some((a) => norm(a.name) === q);
    const base = !q ? areas : exact ? [...areas.filter((a) => norm(a.name) === q), ...areas.filter((a) => norm(a.name) !== q)] : areas.filter((a) => norm(a.name).includes(q));
    return base.slice(0, 40);
  }, [areas, value]);
  // Real Egyptian places that are not on the price list (6 أكتوبر, كفر بطا…): offered as plain suggestions so the shopper picks a correctly spelled name instead of typing one by hand.
  const others = useMemo(() => {
    const q = norm(value);
    if (q.length < 2) return [];
    const have = new Set(areas.map((a) => norm(a.name)));
    const out = [];
    for (const [gov, names] of Object.entries(EGYPT_AREAS)) for (const n of names) { const k = norm(n); if (!have.has(k) && k.includes(q) && !out.some((o) => o.k === k)) out.push({ k, name: n, gov: gov.replace(/_/g, ' ') }); }
    return out.sort((a, b) => (a.k.startsWith(q) ? 0 : 1) - (b.k.startsWith(q) ? 0 : 1)).slice(0, 8);
  }, [areas, value]);
  const listed = areas.some((a) => a.name === value) || Boolean(govFees[gov]); // a governorate with a fixed price needs no «we will call you»
  return (
    <div ref={box} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input id={id} type="text" autoComplete="off" role="combobox" aria-expanded={open} aria-invalid={invalid || undefined} value={value}
          onFocus={() => setOpen(true)} onChange={(e) => { onText(e.target.value); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Enter') { if (e.key === 'Enter') e.preventDefault(); setOpen(false); } }}
          placeholder={placeholder || (ar ? 'اكتب أو اختار منطقتك…' : 'Type or choose your area…')}
          className={`h-12 w-full rounded-xl border bg-elevated ps-10 pe-3 text-base text-fg outline-none transition placeholder:text-muted/70 focus:shadow-ring ${invalid ? 'border-sale focus:border-sale' : 'border-line-strong hover:border-fg/30 focus:border-ring'}`} />
      </div>
      {open && (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-line bg-elevated py-1 shadow-lg">
          {list.map((a) => (
            <li key={a.name} role="option" aria-selected={a.name === value}>
              <button type="button" onClick={() => { onPick(a); setOpen(false); }} className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start text-sm hover:bg-sunken">
                <span className="font-medium text-fg">{a.name}{a.banha && !/بنها/.test(a.name) && <span className="ms-1.5 text-xs font-normal text-muted">{ar ? 'بنها' : 'Banha'}</span>}</span>
                <span className="shrink-0 text-xs text-muted">{formatMoney(a.fee, lang)}</span>
              </button>
            </li>
          ))}
          {others.length > 0 && <li className="border-t border-line bg-sunken/40 px-3.5 py-1.5 text-[11px] font-semibold text-muted">{ar ? 'أماكن تانية' : 'Other places (shipping confirmed by Twist)'}</li>}
          {others.map((o) => (
            <li key={o.k} role="option" aria-selected={false}>
              <button type="button" onClick={() => { onText(o.name, o.gov); setOpen(false); }} className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start text-sm hover:bg-sunken">
                <span className="font-medium text-fg">{o.name}</span><span className="shrink-0 text-xs text-muted">{o.gov}{govFees[GOV_CODE_BY_AR[o.gov]] ? ` · ${formatMoney(govFees[GOV_CODE_BY_AR[o.gov]], lang)}` : ''}</span>
              </button>
            </li>
          ))}
          {!!list.length && <li className="border-t border-line px-3.5 py-2.5 text-xs leading-5 text-muted">{govFees[gov] ? (ar ? `مش لاقي منطقتك؟ اكتبها بنفسك وكمّل الطلب. التوصيل لها ${formatMoney(govFees[gov], lang)}.` : `Can't find your area? Type it and continue. Delivery there is ${formatMoney(govFees[gov], lang)}.`) : ar ? 'مش لاقي منطقتك؟ اكتبها بنفسك زي ما هي (مثلاً: 6 أكتوبر) وكمّل الطلب. بنوصّل لها، وهنكلمك بسعر الشحن.' : "Can't find your area? Type it yourself (e.g. 6th of October) and continue; the Twist team will contact you about shipping."}</li>}
          {!list.length && !others.length && <li className="px-3.5 py-3 text-sm text-muted">{govFees[gov] ? (ar ? `اكتب منطقتك زي ما هي وكمّل. التوصيل لها ${formatMoney(govFees[gov], lang)}.` : `Type your area as is and continue. Delivery there is ${formatMoney(govFees[gov], lang)}.`) : ar ? 'اكتب منطقتك زي ما هي وكمّل. بنوصّل لها، وهنكلمك بسعر الشحن.' : 'Not on our list. Type your area as is and continue; the Twist team will contact you about shipping.'}</li>}
        </ul>
      )}
      {!value.trim() && !open && <p className="mt-1.5 text-xs text-muted">{ar ? 'منطقتك مش في القايمة؟ اكتبها بنفسك وكمّل.' : 'Area not on the list? Just type it.'}</p>}
      {!quiet && !!value.trim() && !listed && !open && <p className="mt-1.5 text-xs text-muted">{ar ? 'منطقة مكتوبة يدويًا، فريق تويست هيتواصل معاك بسعر الشحن.' : 'Area typed manually.'}</p>}
    </div>
  );
}
