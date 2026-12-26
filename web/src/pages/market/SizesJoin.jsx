import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Users, Lock } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useTitle } from '../../lib/useTitle.js';
import { useI18n } from '../../lib/i18n.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import { ErrorState, errorMessage, fieldErrors } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { KIND_AR } from '../../lib/customDesign.js';
import { CustomShell } from './CustomDesign.jsx';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

/** The page a member of the group opens from the shared link: name, size, done. His phone remembers him, so he can correct it later. */
export default function SizesJoin() {
  const { t } = useI18n(); const toast = useToast(); const { token } = useParams(); const key = `bo.sizes.${token}`;
  useTitle('اكتب مقاسك');
  const { data: x, error, reload, mutate } = useApi(`/custom-sizes/${token}`);
  const [mine, setMine] = useState(() => read(key)); const [editing, setEditing] = useState(() => !read(key));
  const [f, setF] = useState({ name: mine?.name || '', size: mine?.size || '', note: mine?.note || '' });
  const [other, setOther] = useState(false); const [busy, setBusy] = useState(false); const [errors, setErrors] = useState({});
  const save = async (e) => {
    e.preventDefault();
    const er = {}; if (f.name.trim().length < 2) er.name = 'اكتب اسمك'; if (!f.size.trim()) er.size = 'اختار مقاسك'; setErrors(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const r = await api(`/custom-sizes/${token}`, { method: 'POST', body: { name: f.name.trim(), size: f.size.trim(), ...(f.note.trim() ? { note: f.note.trim() } : {}), ...(mine ? { id: mine.id, key: mine.key } : {}) } });
      const me = { id: r.id, key: r.key, name: f.name.trim(), size: f.size.trim(), note: f.note.trim() }; try { localStorage.setItem(key, JSON.stringify(me)); } catch { /* private mode */ }
      setMine(me); setEditing(false); mutate((y) => ({ ...y, count: r.count }));
    } catch (err) { setErrors(fieldErrors(t, err)); toast({ tone: 'error', title: err.status === 409 ? 'المقاسات اتقفلت. كلّم اللي بعتلك اللينك.' : errorMessage(t, err) }); if (err.status === 409) reload(); }
    setBusy(false);
  };
  const box = 'rounded-3xl border border-line bg-elevated p-5 sm:p-6';
  if (error && !x) return <CustomShell>{error.status === 404 ? <div className={cx(box, 'text-center font-semibold')}>اللينك ده مش شغال. اطلب لينك جديد من اللي بعتهولك.</div> : <ErrorState error={error} onRetry={reload} compact />}</CustomShell>;
  if (!x) return <CustomShell><Skeleton className="h-72 w-full rounded-3xl" /></CustomShell>;
  const shots = [x.previews.front, x.previews.back].filter(Boolean);
  return (
    <CustomShell>
      <div className={box}>
        <h1 className="font-display text-xl font-bold sm:text-2xl">اكتب مقاسك</h1>
        <p className="mt-1 text-[15px] text-muted">عشان {x.item || KIND_AR[x.kind]} مع {x.firstName}. اكتب اسمك واختار مقاسك وخلاص.</p>
        <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold"><Users className="h-4 w-4 text-[#F8620A]" />{x.count}{x.qty ? ` من ${x.qty}` : ''} كتبوا مقاسهم</p>
        {shots.length > 0 && <div className={cx('mt-4 grid gap-2.5', shots.length > 1 ? 'grid-cols-2' : 'mx-auto max-w-[260px]')}>{shots.map((s) => <img key={s} src={s} alt="شكل التصميم" className="w-full rounded-2xl" />)}</div>}
        {!x.open ? <p className="mt-5 flex items-center gap-2 rounded-2xl bg-surface p-4 text-sm font-semibold"><Lock className="h-4 w-4" />المقاسات اتقفلت لأن التنفيذ بدأ.</p>
          : !editing && mine ? (
            <div className="mt-5 rounded-2xl bg-emerald-50 p-4 text-emerald-900"><p className="flex items-center gap-2 font-semibold"><Check className="h-5 w-5" />اتسجّل: {mine.name} · <span dir="ltr">{mine.size}</span></p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="white" onClick={() => setEditing(true)}>عدّل مقاسي</Button><Button size="sm" variant="ghost" onClick={() => { setMine(null); setF({ name: '', size: '', note: '' }); setOther(false); setEditing(true); }}>سجّل حد تاني</Button></div></div>
          ) : (
            <form onSubmit={save} noValidate className="mt-5 space-y-4">
              <Field label="اسمك" error={errors.name}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={40} autoComplete="name" /></Field>
              <div><p className="mb-2 text-sm font-medium">مقاسك</p><div className="grid grid-cols-4 gap-2">{x.sizes.map((s) => <button key={s} type="button" dir="ltr" aria-pressed={!other && f.size === s} onClick={() => { setOther(false); setF({ ...f, size: s }); }} className={cx('h-12 rounded-xl border text-base font-semibold transition', !other && f.size === s ? 'border-[#F8620A] bg-[#FFF3EB] text-[#B03A00] ring-1 ring-[#F8620A]' : 'border-line-strong hover:border-fg')}>{s}</button>)}</div>
                {other ? <Input className="mt-2" value={f.size} onChange={(e) => setF({ ...f, size: e.target.value })} placeholder="مثلاً: 10 سنين" aria-label="مقاس تاني" maxLength={16} autoFocus /> : <button type="button" onClick={() => { setOther(true); setF({ ...f, size: '' }); }} className="mt-1 h-10 text-sm font-semibold text-brand">مقاس تاني (أطفال مثلاً)</button>}
                {errors.size && <p role="alert" className="text-[13px] font-medium text-sale">{errors.size}</p>}</div>
              <Field label="ملاحظة" optional="اختياري"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="الاسم اللي يتكتب، رقمك…" maxLength={80} /></Field>
              <Button type="submit" size="lg" full loading={busy}>سجّل مقاسي</Button>
            </form>
          )}
      </div>
    </CustomShell>
  );
}
