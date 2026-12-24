import { useState } from 'react';
import { UserPlus, Trash2, KeyRound } from 'lucide-react';
import { useApi, invalidate } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { PageHeader } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Sheet, { ConfirmDialog } from '../../components/ui/Sheet.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Field, Input, Switch } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import PageTransition from '../../components/PageTransition.jsx';

const PERMS = {
  orders: ['الطلبات والعملاء', 'يرد على الطلبات والمرتجعات والعملاء والتقييمات'],
  catalog: ['المنتجات', 'يرفع المنتجات والصور والأقسام'],
  manager: ['مدير', 'كل حاجة ما عدا إدارة الموظفين'],
};
const ERR = { email_taken: 'الإيميل ده مستخدم قبل كده', staff_limit: 'الحد الأقصى 10 موظفين' };

/** «الموظفين»: the owner adds people with their own sign-in and a limited role. */
export default function Staff() {
  const toast = useToast();
  const { data, error, reload } = useApi('/owner/staff');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: '', perm: 'orders' });
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState(null); // { s, value } while choosing a new temporary password
  const [del, setDel] = useState(null);
  const fail = (e) => toast({ tone: 'error', title: ERR[e.code] || e.message });
  const done = () => { invalidate('/owner/staff'); reload(); };
  const add = async () => {
    setBusy(true);
    try { await api('/owner/staff', { method: 'POST', body: { ...f, email: f.email.trim().toLowerCase() } }); setOpen(false); setF({ name: '', email: '', password: '', perm: 'orders' }); done(); toast({ tone: 'success', title: 'اتضاف الموظف' }); }
    catch (e) { fail(e); }
    setBusy(false);
  };
  const patch = async (s, body) => { try { await api(`/owner/staff/${s.id}`, { method: 'PUT', body }); done(); return true; } catch (e) { fail(e); return false; } };
  const reset = async () => { setBusy(true); if (await patch(pw.s, { password: pw.value })) { setPw(null); toast({ tone: 'success', title: 'اتغيّر الباسورد. ابعته للموظف.' }); } setBusy(false); };
  const remove = async () => { setBusy(true); try { await api(`/owner/staff/${del.id}`, { method: 'DELETE' }); setDel(null); done(); } catch (e) { fail(e); } setBusy(false); };
  return (
    <PageTransition>
      <PageHeader title="الموظفين" subtitle="كل واحد بحسابه وصلاحياته" actions={<Button icon={UserPlus} onClick={() => setOpen(true)}>موظف جديد</Button>} />
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : !data ? <Skeleton className="h-40 w-full rounded-2xl" /> : !data.items.length ? (
        <EmptyState icon={UserPlus} title="لسه مفيش موظفين" body="ضيف أول واحد وهو يدخل بإيميله وباسورده." />
      ) : (
        <ul className="space-y-3">
          {data.items.map((s) => (
            <li key={s.id} className="rounded-2xl border border-line bg-elevated p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-bold">{s.name}</p><p className="text-xs text-muted" dir="ltr">{s.email}</p></div>
                <Switch checked={s.active} onChange={() => patch(s, { active: !s.active })} label={s.active ? 'شغّال' : 'موقوف'} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {Object.entries(PERMS).map(([k, [label]]) => (
                  <button key={k} type="button" aria-pressed={s.perm === k} onClick={() => s.perm !== k && patch(s, { perm: k })} className={`h-8 rounded-lg border px-3 text-xs font-medium ${s.perm === k ? 'border-fg bg-fg text-canvas' : 'border-line hover:bg-fg/[0.05]'}`}>{label}</button>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" icon={KeyRound} onClick={() => setPw({ s, value: '' })}>باسورد جديد</Button>
                <Button size="sm" variant="outline" icon={Trash2} onClick={() => setDel(s)}>شيله</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <Sheet open onClose={() => !busy && setOpen(false)} title="موظف جديد" footer={<div className="flex gap-2"><Button full loading={busy} onClick={add} disabled={f.name.trim().length < 2 || !f.email.includes('@') || f.password.length < 8}>إضافة</Button><Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button></div>}>
          <div className="space-y-4">
            <Field label="الاسم"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} /></Field>
            <Field label="الإيميل (للدخول)"><Input dir="ltr" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <Field label="باسورد مؤقت" hint="8 حروف أو أكتر. هيطلب منه يغيّره أول دخول."><Input dir="ltr" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
            <div className="space-y-2">
              {Object.entries(PERMS).map(([k, [label, desc]]) => (
                <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${f.perm === k ? 'border-brand bg-secondary/50' : 'border-line'}`}>
                  <input type="radio" name="perm" checked={f.perm === k} onChange={() => setF({ ...f, perm: k })} className="mt-1" /><span><b className="block text-sm">{label}</b><span className="text-xs text-muted">{desc}</span></span>
                </label>
              ))}
            </div>
          </div>
        </Sheet>
      )}
      {pw && (
        <Sheet open onClose={() => !busy && setPw(null)} title={`باسورد جديد لـ ${pw.s.name}`} footer={<Button full loading={busy} onClick={reset} disabled={pw.value.length < 8}>حفظ</Button>}>
          <Field label="باسورد مؤقت" hint="8 حروف أو أكتر. هيتسجل خروجه، ويغيّره أول ما يدخل."><Input dir="ltr" value={pw.value} onChange={(e) => setPw({ ...pw, value: e.target.value })} /></Field>
        </Sheet>
      )}
      <ConfirmDialog open={!!del} onClose={() => !busy && setDel(null)} onConfirm={remove} title={`تشيل ${del?.name || ''}؟`} body="هيتسجل خروجه فورًا ومش هيقدر يدخل تاني." confirmLabel="شيله" danger loading={busy} />
    </PageTransition>
  );
}
