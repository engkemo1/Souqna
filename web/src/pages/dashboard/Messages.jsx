import { useEffect, useState } from 'react';
import { Plus, Trash2, RotateCcw } from 'lucide-react';
import { useApi, invalidate } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { fillMessage } from '../../lib/ownerDesk.js';
import { PageHeader, Panel, FilterTabs, ListSkeleton } from '../../components/dash/Kit.jsx';
import Button, { IconButton } from '../../components/ui/Button.jsx';
import { Input, Textarea } from '../../components/ui/Field.jsx';
import { ErrorState, errorMessage } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import PageTransition from '../../components/PageTransition.jsx';

const WORDS = { order: [['name', 'اسم العميل'], ['number', 'رقم الطلب'], ['total', 'المبلغ'], ['shop', 'اسم المحل'], ['link', 'رابط المحل']], customer: [['name', 'اسم العميل'], ['shop', 'اسم المحل'], ['link', 'رابط المحل']], review: [] };

/** The shop's own wording for the ready WhatsApp messages and review replies. */
export default function Messages() {
  const { t, tr, lang } = useI18n();
  const { store } = useAuth();
  const toast = useToast();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const { data, error, reload } = useApi('/owner/quick-messages');
  const [kind, setKind] = useState('order');
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setList(data[kind].map((m) => ({ ...m }))); }, [data, kind]);
  const dirty = list && data && JSON.stringify(list) !== JSON.stringify(data[kind]);
  const valid = list?.every((m) => m.title.trim() && m.text.trim().length >= 2);
  const set = (i, patch) => setList((l) => l.map((m, x) => (x === i ? { ...m, ...patch } : m)));
  const put = async (value, msg) => {
    setBusy(true);
    try { await api('/owner/quick-messages', { method: 'PUT', body: { [kind]: value } }); invalidate('/owner/quick-messages'); await reload(); toast({ title: msg }); } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    setBusy(false);
  };
  const sample = { name: 'منى', number: 'T-1024', total: '850 ج.م', shop: store ? tr(store.name) : '', link: store ? `${window.location.origin}/s/${store.slug}` : '' };
  return (
    <PageTransition>
      <PageHeader title={L('الرسايل الجاهزة', 'Ready messages')} subtitle={L('بتظهر جنب كل طلب وعميل وتقييم. إنت اللي بتدوس إرسال.', 'Shown next to each order, customer and review. You press send.')} />
      <FilterTabs value={kind} onChange={setKind} options={[{ value: 'order', label: L('للطلبات', 'Orders') }, { value: 'customer', label: L('للعملاء', 'Customers') }, { value: 'review', label: L('رد على التقييم', 'Review replies') }]} />
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : !list ? <ListSkeleton rows={3} /> : (
        <div className="mt-4 space-y-3">
          {WORDS[kind].length > 0 && <p className="text-sm text-muted">{L('كلمات بتتبدّل لوحدها: ', 'Words filled in for you: ')}{WORDS[kind].map(([k, ar]) => <span key={k} className="me-2 inline-block"><code dir="ltr" className="rounded bg-fg/[0.06] px-1.5 py-0.5 text-xs">{`{${k}}`}</code> {L(ar, '')}</span>)}</p>}
          {list.map((m, i) => (
            <Panel key={i}>
              <div className="flex items-center gap-2"><Input size="sm" className="flex-1" maxLength={40} value={m.title} onChange={(e) => set(i, { title: e.target.value })} aria-label={L('عنوان الرسالة', 'Title')} placeholder={L('عنوان قصير', 'Short title')} /><IconButton size="sm" label={t('common.delete')} icon={Trash2} iconClass="h-4 w-4 text-sale" onClick={() => setList((l) => l.filter((_, x) => x !== i))} /></div>
              <Textarea className="mt-2" rows={3} maxLength={600} value={m.text} onChange={(e) => set(i, { text: e.target.value })} aria-label={L('نص الرسالة', 'Message')} />
              {/\{\w+\}/.test(m.text) && <p className="mt-2 rounded-xl bg-[#1FA855]/[0.08] px-3 py-2 text-[13px] leading-6">{fillMessage(m.text, sample)}</p>}
            </Panel>
          ))}
          <div className="flex flex-wrap gap-2">
            {list.length < 12 && <Button variant="outline" size="sm" icon={Plus} onClick={() => setList((l) => [...l, { title: '', text: '' }])}>{L('رسالة جديدة', 'New message')}</Button>}
            <Button variant="ghost" size="sm" icon={RotateCcw} disabled={busy} onClick={() => put(null, L('رجعت الرسايل الأصلية', 'Original messages restored'))}>{L('رجّع الأصلي', 'Restore originals')}</Button>
            <Button size="sm" className="ms-auto" loading={busy} disabled={!dirty || !valid} onClick={() => put(list.map((m) => ({ title: m.title.trim(), text: m.text.trim() })), L('اتحفظت الرسايل', 'Messages saved'))}>{t('common.save')}</Button>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
