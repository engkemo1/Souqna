import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Share2 } from 'lucide-react';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import MobileBottomNav from '../../components/market/MobileBottomNav.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { sp } from '../../lib/store.jsx';
import { linkTo, ownerHeaders, voterKey } from '../../lib/friends.js';
import { shareLink } from '../../lib/share.js';
import { useTitle } from '../../lib/useTitle.js';

/** «رأي صحابي»: the friend taps the one he likes; the one who asked watches the votes come in. */
export default function FriendVote() {
  const { token } = useParams(); const { lang, tr } = useI18n(); const ar = lang === 'ar'; const toast = useToast();
  const [v, setV] = useState(null); const [error, setError] = useState(null); const [busy, setBusy] = useState(0);
  useTitle(ar ? 'أنهي أحلى؟' : 'Which one?');
  const load = () => api(`/polls/${token}?voter=${voterKey()}`, { headers: ownerHeaders(token) }).then((r) => { setV(r); setError(null); }).catch(setError);
  useEffect(() => { load(); const id = setInterval(() => { if (!document.hidden) load(); }, 15000); return () => clearInterval(id); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const vote = async (id) => {
    if (busy || v.mine === id) return; setBusy(id);
    try { const r = await api(`/polls/${token}/vote`, { method: 'POST', body: { voter: voterKey(), productId: id } }); setV((old) => ({ ...r, owner: old.owner })); } catch (e) { toast({ tone: 'error', title: e.message }); }
    setBusy(0);
  };
  const share = async () => { const how = await shareLink({ title: ar ? 'رأيك يهمني' : 'Which one?', text: ar ? 'رأيك يهمني: أنهي أحلى؟ اختار بدوسة واحدة 👇' : 'Help me choose. One tap 👇', url: linkTo(`/vote/${token}`) }); if (how === 'copied') toast({ title: ar ? 'اللينك اتنسخ' : 'Copied' }); };
  const canVote = v && v.open && !v.owner; const shown = v && v.products.some((p) => p.votes != null); const top = shown ? Math.max(...v.products.map((p) => p.votes || 0)) : 0;
  const title = !v ? '' : v.question || (v.owner ? (ar ? 'رأي صحابك' : 'Your friends say') : v.name ? (ar ? `رأيك يهم ${v.name}: أنهي أحلى؟` : `${v.name} needs your opinion`) : (ar ? 'أنهي أحلى؟' : 'Which one?'));
  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <MarketHeader />
      <main className="container max-w-3xl pb-28 pt-6 sm:pt-10">
        {error && !v ? (error.status === 404 ? <EmptyState title={ar ? 'اللينك ده مش شغال' : 'This link does not work'} body={ar ? 'ممكن يكون ناقص حرف. اطلب من صاحبك يبعته تاني.' : 'Ask your friend to send it again.'} action={<Button to="/">{ar ? 'شوف تويست' : 'Visit Twist'}</Button>} /> : <ErrorState error={error} onRetry={load} />)
          : !v ? <div className="grid grid-cols-2 gap-3">{[0, 1].map((i) => <Skeleton key={i} className="aspect-[3/4] w-full rounded-3xl" />)}</div> : (<>
            <h1 className="font-display text-2xl font-bold sm:text-3xl" dir="auto">{title}</h1>
            <p className="mt-1.5 text-sm text-muted" role="status">{!v.open ? (ar ? `التصويت خلص · ${v.total} صوت` : `Closed · ${v.total} votes`) : v.owner ? (v.total ? (ar ? `${v.total} صوت لحد دلوقتي. الصفحة بتتحدّث لوحدها.` : `${v.total} votes so far`) : (ar ? 'ابعت اللينك لصحابك، وهتشوف رأيهم هنا.' : 'Send the link; votes show here.')) : v.mine ? (ar ? `شكراً! صوتك وصل · ${v.total} صوت. تقدر تغيّره.` : `Thanks! ${v.total} votes. You can change yours.`) : (ar ? 'دوس على اللي يعجبك. من غير تسجيل.' : 'Tap the one you like. No sign-in.')}</p>
            <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-4">
              {v.products.map((p) => { const mine = v.mine === p.id; const pct = v.total ? Math.round(((p.votes || 0) / v.total) * 100) : 0; return (
                <li key={p.id} className={cx('overflow-hidden rounded-3xl border-2 bg-elevated', mine ? 'border-brand' : 'border-line')}>
                  <button type="button" disabled={!canVote || !!busy} aria-pressed={mine} aria-label={`${ar ? 'اختار' : 'Choose'} ${tr(p.name)}`} onClick={() => vote(p.id)} className="relative block w-full">
                    <SmartImage media={p.image} alt={tr(p.name)} className="aspect-[3/4] w-full" sizes="(min-width:640px) 360px, 48vw" />
                    {mine && <span className="absolute end-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-brand text-white shadow"><Check className="h-5 w-5" strokeWidth={3} /></span>}
                    {shown && p.votes === top && top > 0 && <span className="absolute start-2 top-2 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-bold text-[#03244D]">{ar ? 'الأكتر اختيارًا' : 'Favourite'}</span>}
                  </button>
                  <div className="p-3">
                    <p className="line-clamp-2 text-sm font-medium leading-5">{tr(p.name)}</p><p className="mt-1 font-bold">{formatMoney(p.price, lang)}</p>
                    {shown && <div className="mt-2"><div className="h-2 overflow-hidden rounded-full bg-fg/[0.08]"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div><p className="mt-1 text-[13px] font-semibold">{ar ? `${p.votes} صوت · ${pct}%` : `${p.votes} · ${pct}%`}</p></div>}
                    {canVote && <Button full size="sm" className="mt-2.5" variant={mine ? 'outline' : undefined} loading={busy === p.id} onClick={() => vote(p.id)}>{mine ? (ar ? 'ده اختيارك' : 'Your pick') : (ar ? 'ده أحلى' : 'This one')}</Button>}
                    <Link to={sp(p.store.slug, `p/${p.slug}`)} className="mt-2 flex min-h-11 items-center justify-center text-[13px] font-semibold text-brand hover:underline">{v.owner ? (ar ? 'اطلبها' : 'Order it') : (ar ? 'شوف القطعة' : 'View')}</Link>
                  </div>
                </li>); })}
            </ul>
            {v.owner && v.open && <Button full size="lg" className="mt-5" icon={Share2} onClick={share}>{ar ? 'ابعت اللينك لصحابك' : 'Send the link'}</Button>}
          </>)}
      </main>
      <MobileBottomNav />
    </div>
  );
}
