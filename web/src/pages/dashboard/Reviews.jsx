import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Star, EyeOff, Eye, Reply } from 'lucide-react';
import { useApi, invalidate } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { usePicker, PickAll, PickBar, PickBox } from '../../components/dash/Picker.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { PageHeader, Panel, FilterTabs } from '../../components/dash/Kit.jsx';
import { Stars } from '../../components/store/ReviewsSection.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import PageTransition from '../../components/PageTransition.jsx';
import { pickSrc } from '../../lib/image.js';

export default function Reviews() {
  const { t, tr, lang } = useI18n();
  const toast = useToast();
  const { data, error, reload } = useApi('/owner/reviews');
  const { data: msgs } = useApi('/owner/quick-messages');
  const [params, setParams] = useSearchParams();
  const filter = params.get('filter') || 'all';
  const L = (a, e) => (lang === 'ar' ? a : e);
  const [busy, setBusy] = useState(0);
  const [draft, setDraft] = useState({}); // review id → reply being typed
  const sendReply = async (r) => {
    setBusy(r.id);
    try { await api(`/owner/reviews/${r.id}`, { method: 'PATCH', body: { reply: (draft[r.id] ?? r.reply ?? '').trim() } }); invalidate('/owner/reviews'); reload(); setDraft((d) => { const { [r.id]: _x, ...rest } = d; return rest; }); }
    catch { toast({ tone: 'error', title: t('error.body') }); }
    setBusy(0);
  };
  const toggle = async (r) => {
    setBusy(r.id);
    try { await api(`/owner/reviews/${r.id}`, { method: 'PATCH', body: { status: r.status === 'published' ? 'hidden' : 'published' } }); invalidate('/owner/reviews'); reload(); }
    catch { toast({ tone: 'error', title: t('error.body') }); }
    setBusy(0);
  };
  const all = data?.items || [];
  const tests = { all: () => true, noreply: (r) => !r.reply && r.status === 'published', low: (r) => r.rating <= 3 && r.status === 'published', hidden: (r) => r.status === 'hidden' };
  const list = all.filter(tests[filter] || tests.all);
  const pick = usePicker(list);
  const patchAll = (body) => (r) => api(`/owner/reviews/${r.id}`, { method: 'PATCH', body });
  const afterAll = () => { invalidate('/owner/reviews'); reload(); };
  const actions = [
    { key: 'reply', label: L('رد واحد', 'One reply'), icon: Reply, variant: 'primary', only: (r) => !r.reply, ask: { title: L('الرد', 'Reply'), text: msgs?.review?.[0]?.text || '', hint: L('الرد هيظهر تحت كل تقييم محدد مالوش رد.', 'Shown under every selected review that has no reply yet.') }, run: (r, reply) => api(`/owner/reviews/${r.id}`, { method: 'PATCH', body: { reply } }), done: L('اتنشر الرد', 'Reply posted') },
    { key: 'hide', label: t('rev.dash.hide'), icon: EyeOff, only: (r) => r.status === 'published', run: patchAll({ status: 'hidden' }), done: L('اتخفوا', 'Hidden') },
    { key: 'show', label: t('rev.dash.show'), icon: Eye, only: (r) => r.status !== 'published', run: patchAll({ status: 'published' }), done: L('ظهروا', 'Shown') },
  ];
  const count = (k) => all.filter(tests[k]).length;
  const live = all.filter((r) => r.status === 'published');
  const avg = live.length ? live.reduce((a, r) => a + r.rating, 0) / live.length : 0;
  return (
    <PageTransition>
      <PageHeader title={t('dash.reviews')} subtitle={t('rev.ctaSub')} />
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : !data ? <Skeleton className="h-48 w-full rounded-2xl" /> : !data.items.length ? <EmptyState icon={Star} title={t('dash.reviews')} body={t('rev.empty')} /> : (
        <>
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line bg-elevated p-4 sm:p-5">
          <div><p className="text-3xl font-semibold tabular">{avg.toFixed(1)}</p><Stars value={avg} /></div>
          <ul className="min-w-[200px] flex-1 space-y-1">{[5, 4, 3, 2, 1].map((n) => { const x = live.filter((r) => r.rating === n).length; return <li key={n} className="flex items-center gap-2 text-xs text-muted"><span className="w-3 tabular">{n}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-fg/[0.06]"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${live.length ? (x / live.length) * 100 : 0}%` }} /></span><span className="w-6 text-end tabular">{x}</span></li>; })}</ul>
        </div>
        <FilterTabs className="mb-4" value={filter} onChange={(v) => setParams(v === 'all' ? {} : { filter: v }, { replace: true })} options={[
          { value: 'all', label: t('common.all'), count: all.length }, { value: 'noreply', label: L('من غير رد', 'No reply'), count: count('noreply') }, { value: 'low', label: L('٣ نجوم أو أقل', '3 stars or less'), count: count('low') }, ...(count('hidden') ? [{ value: 'hidden', label: L('مخفي', 'Hidden'), count: count('hidden') }] : []),
        ]} />
        <PickBar pick={pick} actions={actions} onDone={afterAll} />
        <PickAll pick={pick} />
        {!list.length && <p className="py-10 text-center text-sm text-muted">{L('مفيش تقييمات في الفلتر ده.', 'No reviews in this filter.')}</p>}
        <ul className="space-y-3">
          {list.map((r) => (
            <li key={r.id}><Panel>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2"><PickBox pick={pick} id={r.id} label={r.name} /><Stars value={r.rating} /><span className="font-semibold">{r.name}</span><span className="text-sm text-muted">· {tr(r.product.name)}</span>{r.status === 'hidden' && <Badge tone="neutral">{t('rev.dash.hidden')}</Badge>}</div>
                <Button size="xs" variant="outline" icon={r.status === 'published' ? EyeOff : Eye} loading={busy === r.id} onClick={() => toggle(r)}>{r.status === 'published' ? t('rev.dash.hide') : t('rev.dash.show')}</Button>
              </div>
              {r.comment && <p className="mt-2 whitespace-pre-line text-[15px]">{r.comment}</p>}
              {r.photos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{r.photos.map((p) => <a key={p.id} href={pickSrc(p, 900, 'jpg')} target="_blank" rel="noreferrer" className="block w-20 overflow-hidden rounded-xl"><SmartImage media={p} ratio="1 / 1" sizes="80px" /></a>)}</div>}
              <div className="mt-3">
                {!r.reply && !draft[r.id] && msgs?.review?.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5">{msgs.review.map((m, i) => <button key={i} type="button" title={m.text} onClick={() => setDraft((d) => ({ ...d, [r.id]: m.text }))} className="rounded-full border border-line px-3 py-1.5 text-xs font-medium transition hover:border-brand">{m.title}</button>)}</div>}
                <textarea rows={2} maxLength={500} value={draft[r.id] ?? r.reply ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [r.id]: e.target.value }))} placeholder={lang === 'ar' ? 'اكتب ردك على التقييم (بيظهر للكل تحته)' : 'Write a public reply'} className="w-full rounded-xl border border-line-strong bg-transparent p-2 text-sm" />
                {(draft[r.id] !== undefined && draft[r.id] !== (r.reply ?? '')) && <Button size="xs" loading={busy === r.id} onClick={() => sendReply(r)}>{lang === 'ar' ? 'نشر الرد' : 'Post reply'}</Button>}
              </div>
            </Panel></li>
          ))}
        </ul>
        </>
      )}
    </PageTransition>
  );
}
