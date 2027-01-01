import { useState } from 'react';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';
import { Field, Input } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { cx } from '../ui/cx.js';
import { useI18n } from '../../lib/i18n.jsx';
import { linkTo, saveMyList, saveShareName, shareName } from '../../lib/friends.js';
import { shareLink } from '../../lib/share.js';

const TITLES = ['قايمتي', 'هدومي للعيد', 'لعيد ميلادي', 'لخطوبتي', 'لفرحي'];

/** «قايمتي»: the favourites behind one link. Whoever opens it can buy from it. */
export default function ShareListSheet({ open, onClose, ids }) {
  const { lang } = useI18n(); const ar = lang === 'ar'; const toast = useToast();
  const [title, setTitle] = useState(TITLES[0]); const [name, setName] = useState(shareName); const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const token = await saveMyList({ productIds: ids.slice(0, 100), title, name: name.trim() || undefined }); saveShareName(name.trim());
      const how = await shareLink({ title, text: ar ? `${title}: دي الحاجات اللي عاجباني على تويست 👇` : 'Things I like on Twist 👇', url: linkTo(`/list/${token}`) });
      if (how === 'copied') toast({ title: ar ? 'اللينك اتنسخ، ابعته' : 'Link copied' });
      if (how !== 'cancelled') onClose();
    } catch (e) { toast({ tone: 'error', title: e.message }); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title={ar ? 'ابعت قايمتك' : 'Share your list'} description={ar ? 'لينك واحد فيه كل اللي حفظته. اللي يفتحه يقدر يشتريلك منه.' : 'One link with everything you saved. Anyone can buy from it.'}
      footer={<Button full size="lg" loading={busy} onClick={send}>{ar ? 'ابعت اللينك' : 'Send the link'}</Button>}>
      <p className="mb-2 text-sm font-semibold">{ar ? 'اسم القايمة' : 'List name'}</p>
      <div className="flex flex-wrap gap-2">{TITLES.map((x) => <button key={x} type="button" aria-pressed={title === x} onClick={() => setTitle(x)} className={cx('min-h-11 rounded-full border px-4 text-sm font-semibold', title === x ? 'border-brand bg-brand text-white' : 'border-line-strong')}>{x}</button>)}</div>
      <Field label={ar ? 'اسمك' : 'Your name'} optional={ar ? 'اختياري' : 'optional'} className="mt-4"><Input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></Field>
      <p className="mt-3 text-[13px] leading-6 text-muted">{ar ? 'لو غيّرت المفضلة بعدين، ابعت القايمة تاني ونفس اللينك هيتحدّث.' : 'Changed your favourites? Send it again and the same link is updated.'}</p>
    </Sheet>
  );
}
