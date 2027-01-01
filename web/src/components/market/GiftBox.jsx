import { Gift } from 'lucide-react';
import { Field, Input, Switch, Textarea } from '../ui/Field.jsx';
import { cx } from '../ui/cx.js';
import { typePhone } from '../../lib/phone.js';

export const EMPTY_GIFT = { on: false, way: 'self', to: '', phone: '', message: '' };

/** «ابعتها هدية»: a written card and no price inside. Either the shopper gives it himself, or it goes straight to the other person and nobody asks them for money. */
export default function GiftBox({ ar, value: g, onChange, errors = {} }) {
  const set = (k) => (e) => onChange({ ...g, [k]: k === 'phone' ? typePhone(e.target.value) : e.target.value });
  return (
    <section className="rounded-3xl border border-line bg-elevated p-4 sm:p-5" aria-label={ar ? 'هدية' : 'Gift'}>
      <div className="flex items-start gap-3"><Gift className="mt-0.5 h-5 w-5 shrink-0 text-brand" /><div className="min-w-0 flex-1"><Switch checked={g.on} onChange={(on) => onChange({ ...g, on })} label={ar ? 'ابعتها هدية' : 'Send as a gift'} description={ar ? 'كارت مكتوب بكلامك، ومن غير سعر جوه الكيس. من غير رسوم زيادة.' : 'A card with your words and no price inside. No extra fee.'} /></div></div>
      {g.on && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          <div className="grid grid-cols-2 gap-2">{[['self', ar ? 'هستلمها وأديها بنفسي' : 'I will give it myself'], ['direct', ar ? 'توصل للشخص على طول' : 'Straight to them']].map(([k, l]) => <button key={k} type="button" aria-pressed={g.way === k} onClick={() => onChange({ ...g, way: k })} className={cx('min-h-12 rounded-2xl border px-3 py-2 text-sm font-semibold leading-5', g.way === k ? 'border-brand bg-brand text-white' : 'border-line-strong')}>{l}</button>)}</div>
          {g.way === 'direct' && (<>
            <p className="rounded-2xl bg-secondary p-3 text-[13px] leading-6">{ar ? 'اكتب فوق عنوان الشخص اللي هيستلم، وخلّي الاسم والموبايل بتوعك إنت. هنكلمك الأول نتفق نستلم منك الفلوس إزاي، ومش هنطلب منه أي فلوس.' : 'Put their address above and keep your own name and number. We call you first to agree how you pay; they are never asked for money.'}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="co-gift-to" label={ar ? 'اسم اللي هيستلم' : 'Who receives it'} error={errors.giftTo}><Input value={g.to} maxLength={60} onChange={set('to')} /></Field>
              <Field id="co-gift-phone" label={ar ? 'موبايله' : 'Their mobile'} error={errors.giftPhone}><Input dir="ltr" type="tel" inputMode="tel" value={g.phone} onChange={set('phone')} placeholder="01xxxxxxxxx" /></Field>
            </div>
          </>)}
          <Field label={ar ? 'نكتب إيه على الكارت؟' : 'What should the card say?'} optional={ar ? 'اختياري' : 'optional'}><Textarea rows={2} maxLength={200} value={g.message} onChange={set('message')} placeholder={ar ? 'كل سنة وإنتي طيبة يا ماما' : 'Happy birthday!'} /></Field>
        </div>
      )}
    </section>
  );
}
