import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';
import { Field, Input } from '../ui/Field.jsx';
import SmartImage from '../ui/SmartImage.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import { cx } from '../ui/cx.js';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { useMarketCart, useMarketFavorites } from '../../lib/cart.jsx';
import { getRecentlyViewed } from '../../lib/recentlyViewed.js';
import { linkTo, makePoll, saveShareName, shareName } from '../../lib/friends.js';
import { shareLink } from '../../lib/share.js';

/** «رأي صحابي»: tap 2 to 4 pieces (from the favourites, the basket and what was just opened), then send one link. */
export default function PollSheet({ open, onClose, seed = null }) {
  const { lang, tr } = useI18n(); const ar = lang === 'ar'; const nav = useNavigate(); const toast = useToast();
  const { ids: favs } = useMarketFavorites(); const { items: basket } = useMarketCart();
  const [items, setItems] = useState(null); const [picked, setPicked] = useState([]); const [name, setName] = useState(shareName); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    let live = true; setPicked(seed ? [seed] : []); setItems(null);
    const ids = [...new Set([...(seed ? [seed] : []), ...favs, ...basket.map((l) => l.productId), ...getRecentlyViewed()])].slice(0, 30);
    if (!ids.length) { setItems([]); return undefined; }
    api(`/search?ids=${ids.join(',')}`).then((r) => { if (live) setItems(ids.map((id) => r.items.find((p) => p.id === id)).filter(Boolean)); }).catch(() => { if (live) setItems([]); });
    return () => { live = false; };
  }, [open, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (id) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length >= 4 ? l : [...l, id]));
  const send = async () => {
    setBusy(true);
    try {
      const token = await makePoll({ productIds: picked, name: name.trim() || undefined }); saveShareName(name.trim());
      const how = await shareLink({ title: ar ? 'رأيك يهمني' : 'Which one?', text: ar ? 'رأيك يهمني: أنهي أحلى؟ اختار بدوسة واحدة 👇' : 'Help me choose. One tap 👇', url: linkTo(`/vote/${token}`) });
      if (how === 'copied') toast({ title: ar ? 'اللينك اتنسخ، ابعته لصحابك' : 'Link copied' });
      onClose(); nav(`/vote/${token}`);
    } catch (e) { toast({ tone: 'error', title: e.message }); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title={ar ? 'خد رأي صحابك' : 'Ask your friends'} description={ar ? 'اختار من 2 لـ 4 قطع، وصحابك يختاروا بدوسة واحدة من غير تسجيل.' : 'Pick 2 to 4 pieces. Friends vote with one tap, no sign-in.'}
      footer={<Button full size="lg" loading={busy} disabled={picked.length < 2} onClick={send}>{picked.length < 2 ? (ar ? `اختار ${picked.length ? 'قطعة كمان' : 'قطعتين'}` : 'Pick two or more') : (ar ? `ابعت الـ ${picked.length} لصحابك` : `Send ${picked.length} to friends`)}</Button>}>
      {!items ? <div className="grid grid-cols-3 gap-2.5">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[3/4] w-full rounded-2xl" />)}</div>
        : items.length < 2 ? <p className="rounded-2xl bg-secondary p-4 text-sm leading-6">{ar ? 'احفظ بالقلب القطع اللي محتار بينها الأول، أو افتحها، وبعدين ارجع هنا تلاقيها.' : 'Heart or open the pieces you are choosing between first; they will show here.'}</p>
          : (<>
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {items.map((p) => { const on = picked.includes(p.id); return (
                <li key={p.id}><button type="button" aria-pressed={on} onClick={() => tap(p.id)} className={cx('relative block w-full overflow-hidden rounded-2xl border-2 text-start transition', on ? 'border-brand' : 'border-line', !on && picked.length >= 4 && 'opacity-45')}>
                  <SmartImage media={p.image} alt={tr(p.name)} className="aspect-[3/4] w-full" sizes="140px" />
                  <span className="block truncate px-2 pt-1.5 text-[12.5px]">{tr(p.name)}</span><span className="block px-2 pb-2 text-[13px] font-bold">{formatMoney(p.price, lang)}</span>
                  {on && <span className="absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-brand text-white"><Check className="h-4 w-4" strokeWidth={3} /></span>}
                </button></li>); })}
            </ul>
            <Field label={ar ? 'اسمك (يظهر لصحابك)' : 'Your name'} optional={ar ? 'اختياري' : 'optional'} className="mt-4"><Input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></Field>
          </>)}
    </Sheet>
  );
}
