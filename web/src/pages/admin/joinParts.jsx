import { useState } from 'react';
import { CheckCircle2, MessageCircle, XCircle } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { Field, Textarea } from '../../components/ui/Field.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, waLink } from './adminApi.js';

/* Answering a shop's join request, the same way from the requests page and from the admin home. */

export const REASONS = ['محتاجين عنوان المحل بالتفصيل', 'محتاجين لينك انستجرام أو فيسبوك المحل', 'اسم المحل مش واضح', 'محتاجين نعرف بتبيع إيه بالظبط', 'المحل برّه منطقتنا حاليًا'];

/** «من ٣ ساعات»: how long the shop has been waiting for us. */
export const waitedFor = (iso) => {
  const t = Date.parse(/[zZ]$/.test(String(iso)) ? iso : `${String(iso).replace(' ', 'T')}Z`);
  if (!Number.isFinite(t)) return '';
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  const f = new Intl.RelativeTimeFormat('ar-EG', { numeric: 'always' });
  return m < 60 ? f.format(-Math.max(1, m), 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day');
};

/** Returns { answer(kind, application), sheets }: put `sheets` once in the page. */
export function useJoinAnswer(onDone) {
  const toast = useToast();
  const [ask, setAsk] = useState(null); // { kind, a }
  const [reason, setReason] = useState('');
  const [sent, setSent] = useState(null); // { kind, a, message }
  const [busy, setBusy] = useState(false);
  const answer = (kind, a) => { setReason(''); setAsk({ kind, a }); };
  const run = async () => {
    const { kind, a } = ask;
    setBusy(true);
    try {
      const r = await adminApi(`/applications/${a.id}/${kind}`, { method: 'POST', body: kind === 'reject' ? { reason: reason.trim() } : {} });
      setAsk(null); setSent({ kind, a, message: r.message });
    } catch (x) { toast({ title: x?.message || 'حصل خطأ', tone: 'error' }); setAsk(null); }
    setBusy(false);
    onDone();
  };
  const no = ask?.kind === 'reject';
  const sheets = (
    <>
      <Sheet open={!!ask} onClose={() => setAsk(null)} title={no ? 'إيه اللي محتاج يتعدّل؟' : 'توافق على المحل؟'}
        description={no ? 'صاحب المحل هيشوف الكلام ده ويقدر يعدّل ويبعت تاني.' : `«${ask?.a.name || ''}» هيقدر يضيف منتجاته، ومحله هيظهر للزباين.`}
        footer={<div className="flex gap-2"><Button full variant={no ? 'danger' : 'primary'} loading={busy} disabled={no && reason.trim().length < 3} onClick={run}>{no ? 'ابعت الرد' : 'وافق وفعّل المحل'}</Button><Button variant="outline" onClick={() => setAsk(null)}>إلغاء</Button></div>}>
        {no ? (
          <div className="space-y-3 py-4">
            <div className="flex flex-wrap gap-2">{REASONS.map((x) => <button key={x} type="button" aria-pressed={reason === x} onClick={() => setReason(x)} className={`min-h-10 rounded-full border px-3.5 text-sm font-medium ${reason === x ? 'border-brand bg-brand text-white' : 'border-line hover:bg-secondary'}`}>{x}</button>)}</div>
            <Field label="أو اكتبه بكلامك"><Textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          </div>
        ) : <div className="py-2" />}
      </Sheet>
      <Sheet open={!!sent} onClose={() => setSent(null)} title={sent?.kind === 'approve' ? 'المحل اتفعّل' : 'الرد اتسجّل'} description="صاحب المحل بيوصله إشعار لو مفعّل الإشعارات. ابعتله واتساب كمان عشان تتأكد إنه عرف."
        footer={<div className="flex gap-2"><Button full icon={MessageCircle} href={sent ? waLink(sent.message?.phone, sent.message?.text) : '#'} target="_blank" rel="noreferrer" onClick={() => setSent(null)}>ابعتله واتساب</Button><Button variant="outline" onClick={() => setSent(null)}>مش دلوقتي</Button></div>}>
        <p className="my-4 whitespace-pre-line break-words rounded-2xl bg-surface p-4 text-sm leading-relaxed">{sent?.message?.text}</p>
      </Sheet>
    </>
  );
  return { answer, sheets };
}

export function JoinButtons({ a, answer, size = 'md' }) {
  return (
    <>
      <Button size={size} icon={CheckCircle2} onClick={() => answer('approve', a)}>وافق</Button>
      {a.status !== 'rejected' && <Button size={size} variant="danger-ghost" icon={XCircle} onClick={() => answer('reject', a)}>محتاج تعديل</Button>}
    </>
  );
}
