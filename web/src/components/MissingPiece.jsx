import { useState } from 'react';
import { Repeat2, Undo2 } from 'lucide-react';
import Button from './ui/Button.jsx';
import { ConfirmDialog } from './ui/Sheet.jsx';
import { useToast } from './ui/Toast.jsx';

/** «القطعة خلصت» on one line of an open order (shop dashboard and admin). `send(method)` does the call; the shopper then chooses a replacement. */
export default function MissingPiece({ item, name, canReport, send, onDone }) {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async (method, title) => {
    setBusy(true);
    try { await send(method); toast({ title }); await onDone?.(); } catch (e) { toast({ tone: 'error', title: e.message }); }
    setBusy(false); setAsk(false);
  };
  if (item.missing) return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">خلصت · مستنيين العميل يختار بديل</span>
      <Button size="xs" variant="outline" icon={Undo2} loading={busy} onClick={() => go('DELETE', 'تمام، الطلب رجع زي ما كان')}>لقيتها</Button>
    </div>
  );
  if (!canReport) return null;
  return (
    <>
      <button type="button" onClick={() => setAsk(true)} className="mt-1.5 inline-flex min-h-8 items-center gap-1.5 text-[13px] font-semibold text-brand hover:underline"><Repeat2 className="h-3.5 w-3.5" />القطعة خلصت؟</button>
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} loading={busy} onConfirm={() => go('POST', 'اتبعت للعميل يختار بديل')} title="القطعة دي خلصت؟" confirmLabel="أيوه، خلصت"
        body={`«${name}» هتتشال من البيع، وهنبعت للعميل بدايل من نفس المحل وبنفس مقاسه. الطلب مش هيتغيّر غير لما يختار.`} />
    </>
  );
}
