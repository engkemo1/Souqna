import { useEffect, useMemo, useState } from 'react';
import { Camera, RefreshCw, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { colorName } from '../../lib/colorName.js';
import { ageLabel } from '../../lib/childSize.js';
import { shrinkPhoto } from '../../lib/shrinkPhoto.js';
import { Field, Select, Textarea } from '../ui/Field.jsx';
import Button from '../ui/Button.jsx';
import SmartImage from '../ui/SmartImage.jsx';
import { useToast } from '../ui/Toast.jsx';
import { cx } from '../ui/cx.js';

const REASONS = [['size', 'المقاس مش مظبوط', 'Wrong fit'], ['defect', 'فيها عيب', 'It is faulty'], ['wrong', 'غير اللي طلبته', 'Not what I ordered'], ['changed', 'غيّرت رأيي', 'Changed my mind']];
const STATUS = {
  new: ['bg-amber-100 text-amber-900', 'بنراجعه', 'In review'], approved: ['bg-emerald-100 text-emerald-900', 'اتوافق عليه', 'Approved'],
  rejected: ['bg-red-100 text-red-800', 'متوافقش عليه', 'Not approved'], done: ['bg-emerald-100 text-emerald-900', 'خلص', 'Done'], cancelled: ['bg-fg/[0.06] text-muted', 'اتلغى', 'Cancelled'],
};
const chip = (on) => cx('min-h-11 rounded-xl border px-4 text-sm font-semibold transition', on ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:border-fg/50');

/** «عايز تبدّل أو ترجّع؟» on a delivered order. The server decides which pieces can still be asked about and for which reasons. */
export default function ReturnCard({ token }) {
  const { lang, tr } = useI18n(); const ar = lang === 'ar'; const L = (a, e) => (ar ? a : e);
  const toast = useToast();
  const { data, reload } = useApi(`/track/${token}/returns`);
  const [open, setOpen] = useState(false); const [kind, setKind] = useState('exchange'); const [reason, setReason] = useState('');
  const [picked, setPicked] = useState({}); // itemId -> { qty, want }
  const [note, setNote] = useState(''); const [files, setFiles] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  if (!data || (!data.items.length && !data.requests.length)) return null;

  const fault = reason === 'defect' || reason === 'wrong';
  const label = (x) => [ageLabel(x.size, lang), colorName(x.color)].filter(Boolean).join(' · ');
  const list = data.items.filter((i) => !reason || i.reasons.includes(reason));
  const reasons = REASONS.filter(([k]) => data.items.some((i) => i.reasons.includes(k)));
  const last = data.items.length ? new Date(Math.max(...data.items.map((i) => new Date(i.until).getTime()))) : null;
  const toggle = (i) => setPicked((p) => { const n = { ...p }; if (n[i.itemId]) delete n[i.itemId]; else n[i.itemId] = { qty: 1, want: '' }; return n; });
  const set = (id, x) => setPicked((p) => ({ ...p, [id]: { ...p[id], ...x } }));

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    const items = list.filter((i) => picked[i.itemId]).map((i) => ({ itemId: i.itemId, qty: picked[i.itemId].qty, ...(kind === 'exchange' && picked[i.itemId].want ? { wantVariantId: Number(picked[i.itemId].want) } : {}) }));
    if (!reason) return setErr(L('اختار السبب.', 'Choose the reason.'));
    if (!items.length) return setErr(L('اختار القطعة.', 'Choose the piece.'));
    if (reason === 'defect' && !files.length && !note.trim()) return setErr(L('صوّر العيب أو اكتبه عشان نحلها أسرع.', 'Add a photo of the fault or describe it.'));
    const fd = new FormData(); fd.set('kind', kind); fd.set('reason', reason); if (note.trim()) fd.set('note', note.trim()); fd.set('items', JSON.stringify(items)); files.forEach((f) => fd.append('photos', f));
    setBusy(true);
    try {
      await api(`/track/${token}/returns`, { method: 'POST', body: fd });
      toast({ title: L('طلبك وصلنا، وهنرد عليك قريب', 'We got your request and will answer soon') });
      setOpen(false); setPicked({}); setNote(''); setFiles([]); setReason(''); await reload();
    } catch (x) {
      setErr(x.code === 'want_sold_out' ? L('المقاس ده خلص، اختار غيره.', 'That size just sold out. Choose another.') : x.code === 'return_closed' ? L('القطعة دي مدتها خلصت أو عليها طلب مفتوح.', 'The period ended or there is an open request.') : L('الطلب ماتبعتش. جرّب تاني.', 'It was not sent. Please try again.'));
      if (x.code === 'want_sold_out' || x.code === 'return_closed') reload();
    }
    setBusy(false); return undefined;
  };
  const withdraw = async (id) => { try { await api(`/track/${token}/returns/${id}/cancel`, { method: 'POST', body: {} }); } catch { toast({ tone: 'error', title: L('الطلب اترد عليه خلاص. كلمنا واتساب.', 'It was already answered. Please message us.') }); } reload(); };

  return (
    <section className="mt-5 rounded-3xl border border-line bg-elevated p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-semibold"><RefreshCw className="h-[18px] w-[18px] shrink-0 text-brand" strokeWidth={1.9} />{L('عايز تبدّل أو ترجّع؟', 'Exchange or return?')}</h2>
      {data.requests.map((r) => (
        <div key={r.id} className="mt-3 rounded-2xl border border-line p-4 text-sm">
          <div className="flex items-start justify-between gap-3"><p className="font-semibold">{r.kind === 'exchange' ? L('استبدال', 'Exchange') : L('استرجاع', 'Return')}: {r.items.map((i) => `${tr(i.name)}${i.want ? ` ← ${i.wantVariantId ? i.want.split(' · ').map((w) => colorName(w) || w).join(' · ') : i.want}` : ''}`).join('، ')}</p><span className={cx('shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold', STATUS[r.status][0])}>{ar ? STATUS[r.status][1] : STATUS[r.status][2]}</span></div>
          {['new', 'approved'].includes(r.status) && <p className="mt-1.5 text-muted">{r.shipBy === 'shop' ? L('الشحن علينا.', 'Delivery is on us.') : L('مصاريف الشحن عليك.', 'You pay the delivery.')}</p>}
          {r.answer && <p className="mt-2 rounded-xl bg-surface px-3 py-2 leading-6">{r.answer}</p>}
          {r.status === 'new' && <button type="button" onClick={() => withdraw(r.id)} className="mt-1 min-h-11 text-[13px] font-semibold text-muted underline">{L('الغي الطلب ده', 'Withdraw this request')}</button>}
        </div>
      ))}
      {data.items.length > 0 && !open && <><p className="mt-2 text-sm leading-6 text-muted">{L(`تقدر تطلب لحد ${last.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })}. القطعة لازم تكون بحالتها ومن غير استخدام.`, `You can ask until ${last.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. The piece must be unused.`)}</p><Button className="mt-3" variant="outline" onClick={() => setOpen(true)}>{L('اطلب استبدال أو استرجاع', 'Ask for an exchange or a return')}</Button></>}
      {open && (
        <form onSubmit={submit} className="mt-4 space-y-5">
          <div className="grid grid-cols-2 gap-2">{[['exchange', L('أبدّلها', 'Exchange')], ['return', L('أرجّعها', 'Return')]].map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{l}</button>)}</div>
          <div><p className="mb-2 text-sm font-medium">{L('السبب', 'Reason')}</p><div className="flex flex-wrap gap-2">{reasons.map(([k, a, e]) => <button key={k} type="button" aria-pressed={reason === k} onClick={() => setReason(k)} className={chip(reason === k)}>{ar ? a : e}</button>)}</div></div>
          <div>
            <p className="mb-2 text-sm font-medium">{L('القطعة', 'The piece')}</p>
            <ul className="space-y-2">
              {list.map((i) => { const p = picked[i.itemId]; return (
                <li key={i.itemId} className={cx('rounded-2xl border p-3', p ? 'border-fg' : 'border-line')}>
                  <label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={Boolean(p)} onChange={() => toggle(i)} className="h-5 w-5 shrink-0 accent-[#03244D]" /><SmartImage media={i.image} ratio="4 / 5" sizes="48px" className="w-12 shrink-0 rounded-lg" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{tr(i.name)}</span><span className="block text-[13px] text-muted">{label(i)}</span></span></label>
                  {p && (i.qty > 1 || (kind === 'exchange' && i.options.length > 0)) && <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {i.qty > 1 && <Field label={L('كام قطعة؟', 'How many?')}><Select value={p.qty} onChange={(e) => set(i.itemId, { qty: Number(e.target.value) })}>{Array.from({ length: i.qty }, (_, k) => <option key={k} value={k + 1}>{k + 1}</option>)}</Select></Field>}
                    {kind === 'exchange' && i.options.length > 0 && <Field label={L('عايزها إيه؟', 'What do you want instead?')}><Select value={p.want} onChange={(e) => set(i.itemId, { want: e.target.value })}><option value="">{L('هنتفق على الموبايل', 'We agree by phone')}</option>{i.options.map((o) => <option key={o.variantId} value={o.variantId}>{label(o)}</option>)}</Select></Field>}
                  </div>}
                </li>); })}
            </ul>
          </div>
          <Field label={reason === 'defect' ? L('إيه العيب؟', 'What is wrong with it?') : L('حابب تقول حاجة؟', 'Anything to add?')} optional={L('اختياري', 'optional')}><Textarea rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="flex flex-wrap gap-2">
            {urls.map((u, k) => <span key={u} className="relative h-20 w-20 overflow-hidden rounded-xl"><img src={u} alt="" className="h-full w-full object-cover" /><button type="button" aria-label={L('شيل الصورة', 'Remove photo')} onClick={() => setFiles((x) => x.filter((_, j) => j !== k))} className="absolute end-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"><X className="h-3.5 w-3.5" /></button></span>)}
            {files.length < 3 && <label className="grid h-20 w-20 cursor-pointer place-items-center rounded-xl border border-dashed border-line-strong text-center text-xs font-medium text-muted"><span><Camera className="mx-auto mb-1 h-5 w-5" />{L('ضيف صورة', 'Add photo')}</span><input type="file" accept="image/*" multiple className="sr-only" onChange={async (e) => { const more = await Promise.all([...e.target.files].slice(0, 3 - files.length).map((f) => shrinkPhoto(f))); setFiles((x) => [...x, ...more].slice(0, 3)); }} /></label>}
          </div>
          {reason && <p className="rounded-2xl bg-secondary px-4 py-3 text-sm font-medium">{fault ? L('الشحن علينا في الحالة دي.', 'Delivery is on us in this case.') : L('مصاريف الشحن عليك في الحالة دي، وهنقولك المبلغ قبل ما المندوب يتحرك.', 'You pay the delivery in this case. We tell you the amount before the courier moves.')}</p>}
          {err && <p role="alert" className="text-sm font-medium text-sale">{err}</p>}
          <div className="flex gap-2"><Button type="submit" loading={busy}>{L('ابعت الطلب', 'Send the request')}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{L('رجوع', 'Back')}</Button></div>
        </form>
      )}
    </section>
  );
}
