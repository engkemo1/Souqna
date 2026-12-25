import { useEffect, useState } from 'react';
import { Star, BadgeCheck, Camera, ThumbsUp, Store as StoreIcon } from 'lucide-react';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatNumber } from '../../lib/format.js';
import { pickSrc } from '../../lib/image.js';
import SmartImage from '../ui/SmartImage.jsx';
import { cx } from '../ui/cx.js';
import { api } from '../../lib/api.js';
import { journeyVid } from '../../lib/journey.js';
import { useBuyer } from '../../lib/buyer.jsx';
import ReviewForm from '../track/ReviewForm.jsx';
import { getRecentOrders } from '../../lib/recentOrders.js';
import Button from '../ui/Button.jsx';
import { typePhone } from '../../lib/phone.js';

/**
 * «قيّم المنتج»: the review form is only handed to a customer who really received this product
 * (signed in → their own delivered orders; guest → order number + phone). Everyone else is told how to become one.
 */
function WriteReview({ slug, pslug, productId, ar }) {
  const buyer = useBuyer()?.buyer;
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null); // { eligible, token } | { eligible:false, reason }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [number, setNumber] = useState('');
  const [phone, setPhone] = useState('');
  const check = async (body) => {
    setBusy(true); setErr('');
    try { setState(await api(`/stores/${slug}/products/${pslug}/review-access`, { method: 'POST', body })); }
    catch (e) { setErr(e?.status === 404 ? (ar ? 'مالقيناش طلب بالبيانات دي. اتأكد من رقم الطلب والموبايل.' : 'No order found with these details.') : e?.status === 429 ? (ar ? 'محاولات كتير، جرّب بعد شوية.' : 'Too many attempts, try again later.') : (ar ? 'حصلت مشكلة، جرّب تاني.' : 'Something went wrong.')); }
    setBusy(false);
  };
  // a customer who really received this product, on this device or in their account, gets the form with one tap and nothing to type
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    let live = true;
    const tokens = getRecentOrders().map((o) => o.token).filter(Boolean).slice(0, 40);
    if (!tokens.length && !buyer) return undefined;
    api(`/stores/${slug}/products/${pslug}/review-access`, { method: 'POST', body: tokens.length ? { tokens } : {} })
      .then((r) => { if (live && r.eligible) { setState(r); setAuto(true); } })
      .catch(() => {});
    return () => { live = false; };
  }, [slug, pslug, buyer?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => { const next = !open; setOpen(next); if (next && buyer && !state) check({}); };
  return (
    <div className="mt-4">
      {auto && !open && <p className="mb-2 text-sm font-medium">{ar ? 'استلمت المنتج ده؟ قيّمه في ثواني وساعد غيرك يختار.' : 'Received this product? Review it in seconds.'}</p>}
      <Button size="sm" variant={auto ? 'primary' : 'outline'} icon={Star} onClick={toggle} aria-expanded={open}>{ar ? 'قيّم المنتج' : 'Write a review'}</Button>
      {open && (
        <div className="mt-3 max-w-xl rounded-2xl border border-line bg-surface p-4">
          {state?.eligible ? (
            <div><p className="mb-2 text-sm text-muted">{ar ? `طلب ${state.number} · اتسلّم` : `Order ${state.number} · delivered`}</p><ReviewForm token={state.token} item={{ productId, reviewed: false }} storeSlug={slug} startOpen onDone={() => setOpen(false)} /></div>
          ) : state?.reason === 'reviewed' ? (
            <p className="text-sm">{ar ? 'قيّمت المنتج ده قبل كده. شكرًا ليك!' : 'You already reviewed this product. Thank you!'}</p>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); if (number.trim() && phone.trim()) check({ number: number.trim(), phone: phone.trim() }); }} className="space-y-3">
              <p className="text-sm leading-6">{state?.reason === 'not_received' ? (ar ? 'مفيش طلب اتسلّم فيه المنتج ده بالبيانات دي.' : 'No delivered order with this product.') : (ar ? 'التقييم للعملاء اللي استلموا المنتج فعلًا. اكتب رقم طلبك والموبايل اللي طلبت بيه:' : 'Reviews come from customers who received this product. Enter your order number and phone:')}</p>
              <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder={ar ? 'رقم الطلب (مثال TW-1234)' : 'Order number'} dir="ltr" className="h-11 w-full rounded-xl border border-line-strong bg-transparent px-3 text-sm" />
              <input value={phone} onChange={(e) => setPhone(typePhone(e.target.value))} placeholder={ar ? 'رقم الموبايل' : 'Phone number'} inputMode="tel" dir="ltr" className="h-11 w-full rounded-xl border border-line-strong bg-transparent px-3 text-sm" />
              {err && <p role="alert" className="text-[13px] font-medium text-sale">{err}</p>}
              <Button type="submit" size="sm" loading={busy}>{ar ? 'تأكيد' : 'Continue'}</Button>
              <p className="text-xs leading-5 text-muted">{ar ? 'لسه ما اشتريتش المنتج؟ اطلبه وهتقدر تقيّمه بعد الاستلام.' : 'Not bought it yet? Order it and review after delivery.'}</p>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export const Stars = ({ value, className = 'h-4 w-4' }) => (
  <span className="inline-flex" role="img" aria-label={`${value}/5`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cx(className, i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-line-strong')} />)}</span>
);

const day = (iso, lang) => { try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso.replace(' ', 'T') + 'Z')); } catch { return ''; } };

/** Verified-buyer reviews of a product, with the customers' own photos. */
export default function ReviewsSection({ slug, pslug }) {
  const { t, lang } = useI18n();
  const ar = lang === 'ar';
  const [sort, setSort] = useState('helpful');
  const [stars, setStars] = useState(0);
  const [topic, setTopic] = useState('');
  const { data } = useApi(`/stores/${slug}/products/${pslug}/reviews?sort=${sort}${stars ? `&stars=${stars}` : ''}${topic ? `&topic=${topic}` : ''}`);
  const [photosOnly, setPhotosOnly] = useState(false);
  const [votes, setVotes] = useState({}); // id → { voted, helpful } for this browser
  const vote = async (id) => {
    try { const r = await api(`/reviews/${id}/helpful`, { method: 'POST', body: { vid: journeyVid() } }); setVotes((v) => ({ ...v, [id]: r })); } catch { /* ignore */ }
  };
  const SORTS = [['helpful', ar ? 'الأكثر فائدة' : 'Most helpful'], ['new', ar ? 'الأحدث' : 'Newest'], ['high', ar ? 'الأعلى تقييم' : 'Highest rated'], ['low', ar ? 'الأقل تقييم' : 'Lowest rated']];
  const SRC = { whatsapp: ar ? 'تقييم من واتساب' : 'Via WhatsApp', instagram: ar ? 'تقييم من إنستجرام' : 'Via Instagram', facebook: ar ? 'تقييم من فيسبوك' : 'Via Facebook', other: ar ? 'تقييم من العميل' : 'Customer review' };
  const FIT = { small: ar ? 'ضيق' : 'Runs small', true: ar ? 'مقاسه مضبوط' : 'True to size', large: ar ? 'واسع' : 'Runs large' };
  if (!data) return null;
  const { summary, items } = data;
  const shown = photosOnly ? items.filter((r) => r.photos.length) : items;
  const hasPhotos = items.some((r) => r.photos.length);
  return (
    <section className={cx('container', summary.count ? 'mt-14 sm:mt-20' : 'mt-8 sm:mt-10')} aria-labelledby="reviews-h">
      <h2 id="reviews-h" className="font-display text-xl font-bold sm:text-2xl">{t('rev.title')}</h2>
      <WriteReview slug={slug} pslug={pslug} productId={data.productId} ar={ar} />
      {!summary.count ? <p className="mt-2 text-[13px] text-muted">{t('rev.empty')}</p> : (
        <div className="mt-5 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="flex items-end gap-3"><span className="font-display text-5xl font-bold leading-none tabular">{summary.avg}</span><div><Stars value={summary.avg} className="h-5 w-5" /><p className="mt-1 text-sm text-muted">{t('rev.count', { n: formatNumber(summary.count, lang) })}</p></div></div>
            <ul className="mt-4 space-y-1.5">
              {[5, 4, 3, 2, 1].map((n) => (
                <li key={n}><button type="button" onClick={() => setStars(stars === n ? 0 : n)} aria-pressed={stars === n} className={cx('flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-sm transition hover:bg-fg/[0.05]', stars === n && 'bg-secondary')}><span className="w-3 tabular">{n}</span><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${(summary.dist[n - 1] / summary.count) * 100}%` }} /></span>
                  <span className="w-6 text-end text-muted tabular">{summary.dist[n - 1]}</span></button></li>
              ))}
            </ul>
            {data.topics?.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-sm font-semibold">{ar ? 'الناس بتتكلم عن' : 'Customers mention'}</p>
                <div className="flex flex-wrap gap-2">{data.topics.map((tp) => (
                  <button key={tp.key} type="button" onClick={() => setTopic(topic === tp.key ? '' : tp.key)} aria-pressed={topic === tp.key} className={cx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition', topic === tp.key ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:bg-fg/[0.04]')}>
                    <span>{tp.label}</span><span className="text-xs opacity-70">{formatNumber(tp.count, lang)}</span>
                    {tp.positive > tp.negative * 2 && tp.positive >= 2 ? <span aria-hidden>👍</span> : tp.negative > tp.positive ? <span aria-hidden>👎</span> : null}
                  </button>))}
                </div>
              </div>
            )}
            {summary.fit && (() => { const tot = summary.fit.small + summary.fit.true + summary.fit.large; const top = ['true', 'small', 'large'].sort((a, b) => summary.fit[b] - summary.fit[a])[0]; return (
              <p className="mt-4 rounded-xl bg-secondary px-3 py-2 text-sm"><span className="font-semibold">{ar ? 'المقاس: ' : 'Fit: '}</span>{ar ? `${Math.round((summary.fit[top] / tot) * 100)}٪ من المشترين قالوا «${FIT[top]}»` : `${Math.round((summary.fit[top] / tot) * 100)}% say “${FIT[top]}”`}</p>); })()}
            {hasPhotos && <button type="button" onClick={() => setPhotosOnly((v) => !v)} aria-pressed={photosOnly} className={cx('mt-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition', photosOnly ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:bg-fg/[0.04]')}><Camera className="h-4 w-4" />{t('rev.photosOnly')}</button>}
          </div>
          <div className="lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-2"><span className="text-muted">{ar ? 'ترتيب:' : 'Sort:'}</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 rounded-full border border-line-strong bg-transparent px-3 text-sm">{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            {topic && <button type="button" onClick={() => setTopic('')} className="inline-flex items-center gap-1 rounded-full border border-fg px-3 py-1.5 text-sm font-semibold">{(data.topics || []).find((x) => x.key === topic)?.label || topic} ✕</button>}
            {stars > 0 && <button type="button" onClick={() => setStars(0)} className="inline-flex items-center gap-1 rounded-full border border-fg px-3 py-1.5 text-sm font-semibold">{stars} ★ ✕</button>}
          </div>
          {!stars && !topic && !photosOnly && summary.count >= 4 && (data.highlights?.positive || data.highlights?.critical) && (
            <div className="mb-6 grid gap-3 sm:grid-cols-2">
              {[['positive', ar ? 'أفضل تقييم إيجابي' : 'Top positive review'], ['critical', ar ? 'أفضل تقييم نقدي' : 'Top critical review']].map(([k, label]) => { const r = data.highlights[k]; return r ? (
                <div key={k} className="rounded-2xl border border-line p-4"><p className="mb-2 text-xs font-semibold text-muted">{label}</p>
                  <div className="flex items-center gap-2"><Stars value={r.rating} /><span className="text-sm font-semibold">{r.name}</span></div>
                  <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm leading-relaxed">{r.comment}</p>
                  {r.helpful > 0 && <p className="mt-2 text-xs text-muted">{ar ? `${formatNumber(r.helpful, lang)} شخص لقوه مفيد` : `${formatNumber(r.helpful, lang)} found this helpful`}</p>}</div>) : null; })}
            </div>)}
          {!stars && !topic && !photosOnly && data.gallery?.length > 0 && (
            <div className="mb-6"><p className="mb-2 text-sm font-semibold">{ar ? 'صور من العملاء' : 'Reviews with images'}</p>
              <div className="flex gap-2 overflow-x-auto pb-1">{data.gallery.map((g, i) => (
                <a key={i} href={pickSrc(g.photo, 900, 'jpg')} target="_blank" rel="noreferrer" className="block w-20 shrink-0 overflow-hidden rounded-xl sm:w-24"><SmartImage media={g.photo} ratio="1 / 1" sizes="96px" /></a>))}</div></div>)}
          {!shown.length && <p className="rounded-2xl bg-secondary p-4 text-sm text-on-secondary">{ar ? 'مفيش تقييمات بالفلتر ده.' : 'No reviews match this filter.'}</p>}
          <ul className="space-y-5">
            {shown.map((r) => (
              <li key={r.id} className="border-b border-line pb-5 last:border-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><Stars value={r.rating} /><span className="font-semibold">{r.name}</span>{r.verified === false
                  ? <span className="inline-flex items-center gap-1 text-xs text-muted">{SRC[r.source] || SRC.other}</span>
                  : <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><BadgeCheck className="h-3.5 w-3.5" />{t('rev.verified')}</span>}<span className="text-xs text-muted">{day(r.createdAt, lang)}</span></div>
                {r.fit && <p className="mt-1.5 text-xs text-muted">{ar ? 'المقاس: ' : 'Fit: '}{FIT[r.fit]}</p>}
                {r.comment && <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{r.comment}</p>}
                {r.photos.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.photos.map((p) => (
                      <a key={p.id} href={pickSrc(p, 900, 'jpg')} target="_blank" rel="noreferrer" className="block w-24 overflow-hidden rounded-xl sm:w-28"><SmartImage media={p} ratio="1 / 1" sizes="112px" /></a>
                    ))}
                  </div>
                )}
                {r.reply && <div className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm"><p className="mb-0.5 inline-flex items-center gap-1 text-xs font-semibold text-muted"><StoreIcon className="h-3.5 w-3.5" />{ar ? 'رد المحل' : 'Reply from the shop'}</p><p className="whitespace-pre-line leading-relaxed">{r.reply}</p></div>}
                <div className="mt-3">{(() => { const v = votes[r.id]; const n = v ? v.helpful : r.helpful; return (
                  <button type="button" onClick={() => vote(r.id)} aria-pressed={!!v?.voted} className={cx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition', v?.voted ? 'border-fg bg-fg text-canvas' : 'border-line-strong hover:bg-fg/[0.04]')}><ThumbsUp className="h-3.5 w-3.5" />{ar ? 'مفيد' : 'Helpful'}{n > 0 ? ` (${formatNumber(n, lang)})` : ''}</button>); })()}</div>
              </li>
            ))}
          </ul>
          </div>
        </div>
      )}
    </section>
  );
}
