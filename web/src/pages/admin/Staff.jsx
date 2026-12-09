import { useState } from 'react';
import { UserCog, Plus, KeyRound, Shuffle, Copy, ShieldCheck } from 'lucide-react';
import { PageHeader } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Field, Input, Segmented } from '../../components/ui/Field.jsx';
import Sheet from '../../components/ui/Sheet.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi, fmtDateTime } from './adminApi.js';
import DeleteButton from './DeleteButton.jsx';

const LEVELS = [{ value: 'none', label: 'بدون' }, { value: 'view', label: 'عرض' }, { value: 'edit', label: 'تعديل' }];
const KINDS = [
  { value: 'limited', label: 'صلاحيات محددة' },
  { value: 'full', label: 'صلاحيات كاملة' },
  { value: 'owner', label: 'مالك' },
];
const KIND_HELP = {
  limited: 'تختار بنفسك كل قسم: بدون / عرض بس / تعديل.',
  full: 'يشوف ويعدّل في كل الأقسام، لكن مايقدرش يدير الموظفين.',
  owner: 'زيك بالظبط: كل الأقسام وكمان إدارة الموظفين. اديها لحد واثق فيه جدًا.',
};
const PRESETS = [
  { label: 'مشرف طلبات', perms: { home: 'view', orders: 'edit', deliveries: 'edit', requests: 'edit' } },
  { label: 'محاسب (عرض)', perms: { home: 'view', orders: 'view', deliveries: 'view', finance: 'edit', analytics: 'view' } },
  { label: 'تسويق', perms: { home: 'view', marketing: 'edit', analytics: 'view', customers: 'view' } },
  { label: 'محتوى وكتالوج', perms: { catalog: 'edit', stores: 'view', reviews: 'edit' } },
  { label: 'عرض بس في كل حاجة', perms: { home: 'view', orders: 'view', deliveries: 'view', requests: 'view', stores: 'view', catalog: 'view', customers: 'view', marketing: 'view', network: 'view', analytics: 'view', reviews: 'view' } },
];

const kindOf = (u) => (u.role === 'owner' ? 'owner' : u.perms?.['*'] === 'edit' ? 'full' : 'limited');
const summary = (u, sections) => {
  const k = kindOf(u);
  if (k === 'owner') return 'مالك: كل حاجة + إدارة الموظفين';
  if (k === 'full') return 'صلاحيات كاملة';
  const on = sections.filter((s) => u.perms?.[s.key]);
  if (!on.length) return 'مفيش أقسام';
  return `${on.length} من ${sections.length} قسم · ${on.filter((s) => u.perms[s.key] === 'edit').length} تعديل`;
};
const genPassword = () => {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(12); crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join('');
};

function Editor({ user, sections, onClose, onSaved }) {
  const toast = useToast();
  const isNew = !user;
  const [f, setF] = useState({ name: user?.name || '', username: user?.username || '', password: '', kind: user ? kindOf(user) : 'limited', perms: { ...(user?.perms || {}) } });
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState({});
  const setPerm = (key, level) => setF((p) => { const perms = { ...p.perms }; delete perms['*']; if (level === 'none') delete perms[key]; else perms[key] = level; return { ...p, perms }; });
  const save = async () => {
    setBusy(true); setErrs({});
    const role = f.kind === 'owner' ? 'owner' : 'staff';
    const perms = f.kind === 'full' ? { '*': 'edit' } : f.kind === 'owner' ? {} : f.perms;
    try {
      if (isNew) await adminApi('/staff', { method: 'POST', body: { username: f.username, password: f.password, name: f.name, role, perms } });
      else await adminApi(`/staff/${user.id}`, { method: 'PATCH', body: { name: f.name, role, perms, ...(f.password ? { password: f.password } : {}) } });
      toast({ title: isNew ? 'اتعمل الحساب' : 'اتحفظ' });
      onSaved();
    } catch (x) {
      const first = Object.entries(x.fields || {})[0];
      setErrs(first ? { [first[0]]: x.message } : { _: x.message });
      toast({ tone: 'error', title: x.message });
    }
    setBusy(false);
  };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast({ title: 'اتنسخ' }); } catch { /* ignore */ } };
  return (
    <Sheet open onClose={onClose} title={isNew ? 'موظف جديد' : `تعديل ${user.name || user.username}`} description={isNew ? 'اعمله اسم مستخدم وباسورد وحدد يشوف إيه.' : `@${user.username}`} size="lg" side="auto" desktop="center"
      footer={<div className="flex gap-2"><Button size="lg" loading={busy} onClick={save} disabled={isNew && (!f.username || f.password.length < 8)} className="flex-1 sm:flex-none">{isNew ? 'إنشاء الحساب' : 'حفظ'}</Button><Button size="lg" variant="outline" onClick={onClose}>إلغاء</Button></div>}>
      <div className="space-y-5 py-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="الاسم (للعرض)"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="مثلًا: سارة" /></Field>
          <Field label="اسم المستخدم" error={errs.username} hint={isNew ? 'إنجليزي من غير مسافات' : undefined}>
            <Input dir="ltr" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') })} disabled={!isNew} placeholder="sara" className="text-start" autoComplete="off" />
          </Field>
        </div>
        <Field label={isNew ? 'الباسورد' : 'باسورد جديد (سيبه فاضي لو مش عايز تغيّره)'} error={errs.password}>
          <div className="flex gap-2">
            <Input dir="ltr" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="٨ حروف على الأقل" className="text-start" autoComplete="new-password" />
            <Button type="button" variant="outline" icon={Shuffle} onClick={() => setF({ ...f, password: genPassword() })}>ولّد</Button>
            {f.password && <Button type="button" variant="outline" icon={Copy} onClick={() => copy(f.password)} aria-label="انسخ" />}
          </div>
          {!isNew && f.password && <p className="mt-1 text-xs text-muted">تغيير الباسورد بيطلّع الموظف من أي جلسة مفتوحة.</p>}
        </Field>
        <div>
          <p className="mb-2 text-sm font-semibold">نوع الحساب</p>
          <Segmented value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={KINDS} ariaLabel="نوع الحساب" />
          <p className="mt-2 text-[13px] text-muted">{KIND_HELP[f.kind]}</p>
        </div>
        {f.kind === 'limited' && (
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">الأقسام</span>
              <span className="text-xs text-muted">جاهز:</span>
              {PRESETS.map((p) => <button key={p.label} type="button" onClick={() => setF({ ...f, perms: { ...p.perms } })} className="rounded-full border border-line bg-elevated px-3 py-1 text-xs font-semibold hover:bg-secondary">{p.label}</button>)}
              <button type="button" onClick={() => setF({ ...f, perms: {} })} className="rounded-full px-2 py-1 text-xs font-semibold text-muted hover:text-fg">مسح الكل</button>
            </div>
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {sections.map((s) => (
                <li key={s.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{s.label}</p><p className="text-xs text-muted">{s.desc}</p></div>
                  <Segmented size="sm" value={f.perms[s.key] || 'none'} onChange={(v) => setPerm(s.key, v)} options={LEVELS} ariaLabel={s.label} />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">«عرض» = يشوف بس ومايقدرش يغيّر. «تعديل» = يشوف ويغيّر ويمسح. السيرفر هو اللي بيمنع، مش بس القايمة.</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export default function Staff() {
  const toast = useToast();
  const { data, error, loading, reload } = useAdminApi('/staff');
  const [edit, setEdit] = useState(null); // null | 'new' | user
  const sections = data?.sections || [];
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const toggle = async (u) => {
    try { await adminApi(`/staff/${u.id}`, { method: 'PATCH', body: { active: !u.active } }); toast({ title: u.active ? 'اتوقف الحساب' : 'اتفعّل الحساب' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
  };
  return (
    <div>
      <PageHeader title="الموظفين والصلاحيات" subtitle="اعمل حساب لكل موظف باسم مستخدم وباسورد، وحدد بالظبط يشوف إيه ويعدّل إيه."
        actions={<Button icon={Plus} onClick={() => setEdit('new')}>موظف جديد</Button>} />
      <p className="mb-4 flex items-start gap-2 rounded-2xl bg-secondary p-3 text-[13px] leading-6"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />الصلاحيات بتتفرض على السيرفر. الموظف اللي مالوش صلاحية على قسم مش هيشوفه ولا يقدر يفتحه. وكل حركة بيعملها بتتسجل باسمه في «سجل الحركات». مفتاح الإدارة بتاعك لسه شغال كمدخل طوارئ.</p>
      {loading && !data ? <Skeleton className="h-40 w-full rounded-2xl" /> : !data?.users.length ? (
        <EmptyState icon={UserCog} title="لسه مفيش موظفين" body="دوس «موظف جديد» واعمل أول حساب." />
      ) : (
        <ul className="space-y-3">
          {data.users.map((u) => (
            <li key={u.id} className={`rounded-2xl border p-4 ${u.active ? 'border-line bg-elevated' : 'border-line bg-fg/[0.03] opacity-80'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><span className="grid h-10 w-10 place-items-center rounded-full bg-brand/10 text-brand"><UserCog className="h-5 w-5" /></span>
                  <div><p className="font-bold">{u.name || u.username}</p><p className="text-xs text-muted" dir="ltr">@{u.username}</p></div></div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={kindOf(u) === 'owner' ? 'violet' : kindOf(u) === 'full' ? 'info' : 'neutral'}>{summary(u, sections)}</Badge>
                  {!u.active && <Badge tone="danger">موقوف</Badge>}
                </div>
              </div>
              <p className="mt-2 text-xs text-muted">{u.lastLogin ? `آخر دخول: ${fmtDateTime(u.lastLogin)}` : 'لسه ماسجّلش دخول'}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="xs" variant="primary" onClick={() => setEdit(u)}>تعديل الصلاحيات</Button>
                <Button size="xs" variant="outline" icon={KeyRound} onClick={() => setEdit(u)}>تغيير الباسورد</Button>
                <Button size="xs" variant="outline" onClick={() => toggle(u)}>{u.active ? 'إيقاف' : 'تفعيل'}</Button>
                <DeleteButton path={`/staff/${u.id}`} what={`حساب ${u.name || u.username}`} onDone={reload} className="ms-auto" />
              </div>
            </li>
          ))}
        </ul>
      )}
      {edit && <Editor user={edit === 'new' ? null : edit} sections={sections} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </div>
  );
}
