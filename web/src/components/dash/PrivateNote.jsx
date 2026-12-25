import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import Button from '../ui/Button.jsx';
import { Textarea } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { errorMessage } from '../ui/States.jsx';

/** A note only the shop sees (never the customer or the courier). `path` = the owner API address that stores it. */
export default function PrivateNote({ path, value, onSaved, placeholder }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [text, setText] = useState(value || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setText(value || ''); }, [value, path]);
  const dirty = text.trim() !== (value || '');
  const save = async () => {
    setBusy(true);
    try {
      const r = await api(path, { method: 'PUT', body: { note: text.trim() } });
      onSaved?.(r.note);
      toast({ title: lang === 'ar' ? 'اتحفظت الملاحظة' : 'Note saved' });
    } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    setBusy(false);
  };
  return (
    <div>
      <Textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} aria-label={lang === 'ar' ? 'ملاحظة خاصة' : 'Private note'} placeholder={placeholder || (lang === 'ar' ? 'مثال: يتصل بعد العصر' : 'e.g. call after 4 pm')} />
      <div className="mt-2 flex min-h-8 items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1 text-xs text-muted"><Lock className="h-3 w-3" />{lang === 'ar' ? 'بتظهر ليك وللموظفين بس' : 'Only you and your staff see it'}</span>
        {dirty && <Button size="xs" loading={busy} onClick={save}>{t('common.save')}</Button>}
      </div>
    </div>
  );
}
