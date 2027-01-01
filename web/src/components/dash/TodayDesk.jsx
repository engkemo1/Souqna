import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircleQuestion, Clock3, BellRing, MessageSquareWarning, Flag, PackageX, PackageMinus, MessageSquareText, ImageOff, Hourglass, Snail, UserRoundX, ChevronLeft, ChevronRight, CheckCircle2, Target, Pencil } from 'lucide-react';
import { useApi } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney, formatNumber } from '../../lib/format.js';
import { Panel } from './Kit.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';
import { Field, Input } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { errorMessage } from '../ui/States.jsx';
import { cx } from '../ui/cx.js';

const RED = 'bg-red-50 text-red-700'; const AMBER = 'bg-amber-50 text-amber-800'; const CALM = 'bg-secondary text-brand';
const ITEMS = {
  late: [Clock3, RED, 'طلبات متأخرة', 'Late orders', 'جديدة من أكتر من ساعتين أو متأكدة من يوم', 'New for 2+ hours, or accepted a day ago', '/dashboard/orders?late=1'],
  pending: [BellRing, AMBER, 'طلبات جديدة مستنية تأكيدك', 'New orders to confirm', 'كل ما أكدت أسرع، الإلغاء بيقل', 'Faster replies mean fewer cancellations', '/dashboard/orders?status=pending'],
  questions: [MessageCircleQuestion, AMBER, 'عملاء مستنيين ردك', 'Customers waiting for an answer', 'سألوا عن قطعة، واللي بيسأل قرّب يشتري', 'They asked about a piece and are close to buying', '/dashboard/questions'],
  lowReviews: [MessageSquareWarning, RED, 'تقييمات ٣ نجوم أو أقل من غير رد', 'Low reviews without a reply', 'ردك بيظهر لكل اللي بيقرا التقييم', 'Everyone reading the review sees your reply', '/dashboard/reviews?filter=low'],
  flagged: [Flag, RED, 'منتجات موقوفة محتاجة تعديل', 'Products paused until you fix them', 'فريق Twist كاتب المطلوب', 'The Twist team wrote what is needed', '/dashboard/products'],
  outSelling: [PackageX, AMBER, 'منتجات خلصت', 'Products out of stock', 'هات غيرها أو زوّد الكمية', 'Restock or update the quantity', '/dashboard/restock'],
  low: [PackageMinus, AMBER, 'منتجات قربت تخلص', 'Products running low', 'شوف بيتباع منها كام وهات كام', 'See how fast they sell and how many to bring', '/dashboard/restock'],
  reviews: [MessageSquareText, CALM, 'تقييمات حلوة من غير رد', 'Good reviews without a reply', 'كلمة شكر بترجّع العميل', 'A thank-you brings people back', '/dashboard/reviews?filter=noreply'],
  noPhoto: [ImageOff, AMBER, 'منتجات من غير صور', 'Products without photos', 'محدش بيشتري حاجة مش شايفها', 'Nobody buys what they cannot see', '/dashboard/products'],
  saleEnding: [Hourglass, CALM, 'خصومات هتخلص خلال يومين', 'Discounts ending in 2 days', 'مدّدها أو سيبها تخلص', 'Extend them or let them end', '/dashboard/products'],
  slow: [Snail, CALM, 'منتجات واقفة من شهر', 'Not sold for a month', 'جرّب عليها خصم أو صورة أحسن', 'Try a discount or a better photo', '/dashboard/products?stock=slow'],
  quiet: [UserRoundX, CALM, 'عملاء بقالهم فترة ماطلبوش', 'Customers who went quiet', 'رسالة «وحشتنا» ممكن ترجّعهم', 'A short message may bring them back', '/dashboard/customers?segment=quiet'],
};

function GoalSheet({ open, goal, onClose, onSaved }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const ideas = [1.1, 1.25, 1.5].map((x) => Math.round(((goal?.expected || 0) * x) / 500) * 500).filter((x) => x > 0);
  const save = async (target) => {
    setBusy(true);
    try { onSaved(await api('/owner/desk/goal', { method: 'PUT', body: { target } })); setV(''); onClose(); } catch (e) { toast({ tone: 'error', title: errorMessage(t, e) }); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title={L('هدف مبيعات الشهر', 'This month\'s sales goal')} size="sm"
      footer={<div className="flex gap-2">{goal?.target > 0 && <Button variant="danger-ghost" onClick={() => save(0)} disabled={busy}>{L('شيل الهدف', 'Remove')}</Button>}<Button full loading={busy} disabled={!Number(v)} onClick={() => save(Number(v))}>{t('common.save')}</Button></div>}>
      <div className="space-y-4 py-4">
        <Field label={L('عايز تبيع بكام الشهر ده؟', 'How much do you want to sell this month?')}><Input inputMode="numeric" suffix={t('common.currency')} value={v} placeholder={goal?.target ? String(goal.target) : ''} onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 9))} /></Field>
        {ideas.length > 0 && (
          <div><p className="mb-2 text-sm text-muted">{L(`بمعدلك الحالي هتوصل لحوالي ${formatMoney(goal.expected, lang)}. اقتراحات:`, `At your current pace you reach about ${formatMoney(goal.expected, lang)}. Ideas:`)}</p>
            <div className="flex flex-wrap gap-2">{ideas.map((x) => <button key={x} type="button" onClick={() => setV(String(x))} className="rounded-full border border-line px-4 py-2 text-sm font-semibold tabular hover:border-brand">{formatMoney(x, lang)}</button>)}</div></div>
        )}
      </div>
    </Sheet>
  );
}

/** Top of the overview: what needs the owner right now, today against the same time yesterday, and the month's goal. */
export default function TodayDesk() {
  const { lang, isRtl } = useI18n();
  const L = (a, e) => (lang === 'ar' ? a : e);
  const { data: d, error, mutate } = useApi('/owner/desk');
  const [goalOpen, setGoalOpen] = useState(false);
  const [all, setAll] = useState(false);
  if (error && !d) return null;
  if (!d) return <Skeleton className="h-44 w-full rounded-2xl" />;
  const Chevron = isRtl ? ChevronLeft : ChevronRight;
  const g = d.goal;
  const diff = d.today.sales - d.yesterday.sales;
  const shown = all ? d.todo : d.todo.slice(0, 5);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Panel className="lg:col-span-2" title={L('محتاج منك دلوقتي', 'Needs you now')} bodyClassName="!pt-2">
        {!d.todo.length ? <p className="flex items-center gap-2.5 py-3 text-sm text-muted"><CheckCircle2 className="h-5 w-5 text-success" />{L('كله تمام، مفيش حاجة مستنياك.', 'All clear, nothing is waiting for you.')}</p> : (
          <ul className="-mx-2 grid sm:grid-cols-2 sm:gap-x-3">
            {shown.filter((x) => ITEMS[x.key]).map((x) => {
              const [Icon, tone, ar, en, hintAr, hintEn, to] = ITEMS[x.key];
              return (
                <li key={x.key}><Link to={to} className="flex min-h-[60px] items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-fg/[0.04]">
                  <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tone)}><Icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-snug">{L(ar, en)}</span><span className="block truncate text-xs text-muted">{x.key === 'slow' && x.value ? L(`بضاعة بـ ${formatMoney(x.value, lang)} واقفة`, `${formatMoney(x.value, lang)} of stock`) : L(hintAr, hintEn)}</span></span>
                  <span className="text-lg font-bold tabular">{formatNumber(x.count, lang)}</span><Chevron className="h-4 w-4 shrink-0 text-muted" />
                </Link></li>
              );
            })}
          </ul>
        )}
        {d.todo.length > 5 && <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 text-sm font-semibold text-brand hover:underline">{all ? L('أقل', 'Show less') : L(`كمان ${formatNumber(d.todo.length - 5, lang)}`, `${d.todo.length - 5} more`)}</button>}
      </Panel>
      <Panel title={L('هدف الشهر', 'Month goal')} action={g.target > 0 && <button type="button" onClick={() => setGoalOpen(true)} aria-label={L('عدّل الهدف', 'Edit goal')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-fg/[0.06]"><Pencil className="h-4 w-4" /></button>}>
        {g.target > 0 ? (
          <>
            <p className="flex items-baseline justify-between gap-2"><span className="text-xl font-semibold tabular">{formatMoney(g.sales, lang)}</span><span className="text-sm text-muted">{L('من', 'of')} {formatMoney(g.target, lang)}</span></p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-fg/[0.07]" role="progressbar" aria-valuenow={Math.min(100, g.percent)} aria-valuemin={0} aria-valuemax={100} aria-label={L('هدف الشهر', 'Month goal')}><span className={cx('block h-full rounded-full', g.percent >= 100 ? 'bg-emerald-600' : 'bg-[#F8620A]')} style={{ width: `${Math.min(100, g.percent)}%` }} /></div>
            <p className="mt-3 text-sm leading-6 text-muted">{g.percent >= 100 ? L('وصلت لهدفك. مبروك!', 'Goal reached. Well done!') : L(`محتاج ${formatMoney(g.perDay, lang)} في اليوم لمدة ${formatNumber(g.daysLeft, lang)} يوم.`, `You need ${formatMoney(g.perDay, lang)} a day for ${g.daysLeft} days.`)}{g.percent < 100 && <> {L(`بمعدلك الحالي هتقفل على ${formatMoney(g.expected, lang)}.`, `At this pace you end at ${formatMoney(g.expected, lang)}.`)}</>}</p>
          </>
        ) : (
          <div><p className="text-sm leading-6 text-muted">{L(`بعت الشهر ده بـ ${formatMoney(g.sales, lang)}. حط هدف وتابع ناقصك كام كل يوم.`, `You sold ${formatMoney(g.sales, lang)} this month. Set a goal and see what is left each day.`)}</p><Button size="sm" variant="outline" icon={Target} className="mt-3" onClick={() => setGoalOpen(true)}>{L('حط هدف', 'Set a goal')}</Button></div>
        )}
        <p className="mt-4 border-t border-line pt-3 text-sm text-muted">{d.yesterday.orders || d.today.orders ? <>{L('امبارح لحد نفس الوقت: ', 'Yesterday by this time: ')}<b className="text-fg tabular">{formatMoney(d.yesterday.sales, lang)}</b>{diff !== 0 && <span className={cx('ms-2 font-semibold', diff > 0 ? 'text-emerald-700' : 'text-red-700')}>{diff > 0 ? L('إنت أعلى بـ', 'up') : L('إنت أقل بـ', 'down')} {formatMoney(Math.abs(diff), lang)}</span>}</> : L('مفيش طلبات النهاردة ولا امبارح لحد دلوقتي.', 'No orders today or yesterday by this time.')}</p>
      </Panel>
      <GoalSheet open={goalOpen} goal={g} onClose={() => setGoalOpen(false)} onSaved={(goal) => mutate((x) => ({ ...x, goal }))} />
    </div>
  );
}
