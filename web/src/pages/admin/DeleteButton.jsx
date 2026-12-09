import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi } from './adminApi.js';

/** زرار حذف بتأكيد على مرحلتين (من غير نافذة منبثقة): ضغطة تظهر «أيوه احذف / لأ»، والتانية تحذف فعلًا. */
export default function DeleteButton({ path, what = 'العنصر', note, label = 'حذف', onDone, size = 'xs', className = '' }) {
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { await adminApi(path, { method: 'DELETE' }); toast({ title: 'اتحذف' }); onDone?.(); }
    catch (x) { toast({ tone: 'error', title: x.message }); setBusy(false); setSure(false); }
  };
  if (!sure) return <Button size={size} variant="outline" icon={Trash2} onClick={() => setSure(true)} className={`!text-red-600 ${className}`}>{label}</Button>;
  return (
    <span role="alert" className={`inline-flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-1.5 text-sm text-red-800 ${className}`}>
      <span className="font-semibold">نحذف {what} نهائيًا؟{note ? ` ${note}` : ''}</span>
      <Button size="xs" variant="danger" loading={busy} onClick={run}>أيوه، احذف</Button>
      <Button size="xs" variant="outline" onClick={() => setSure(false)}>لأ</Button>
    </span>
  );
}
