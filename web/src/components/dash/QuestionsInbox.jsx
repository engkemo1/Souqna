import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Panel } from './Kit.jsx';
import Button from '../ui/Button.jsx';
import SmartImage from '../ui/SmartImage.jsx';
import { Field, Textarea } from '../ui/Field.jsx';
import { EmptyState, ErrorState } from '../ui/States.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import { cx } from '../ui/cx.js';

const QUICK = ['متوفر يا فندم، اطلبه دلوقتي.', 'المقاس مظبوط، خد مقاسك العادي.', 'الخامة مابتشفّش.', 'لو إنت في بنها، تقدر تقيسه قدام المندوب قبل ما تدفع.'];

function One({ x, save, team, done }) {
  const toast = useToast(); const [text, setText] = useState(x.answer || ''); const [edit, setEdit] = useState(!x.answer); const [busy, setBusy] = useState('');
  const act = async (body, what, title) => { setBusy(what); try { await save(x.id, body); toast({ title }); if (what === 'answer') setEdit(false); await done(); } catch (e) { toast({ tone: 'error', title: e.message }); } setBusy(''); };
  return (
    <Panel>
      <div className="flex gap-3">
        <Link to={`/s/${x.store.slug}/p/${x.product.slug}`} target="_blank" className="shrink-0"><SmartImage media={x.product.image} alt="" className="h-20 w-16 rounded-xl" sizes="64px" /></Link>
        <div className="min-w-0 flex-1"><p className="truncate text-[13px] text-muted">{x.product.name.ar}{team ? ` · ${x.store.name.ar}` : ''}</p><p className="mt-0.5 font-semibold leading-7" dir="auto">{x.text}</p><p className="text-[12.5px] text-muted">{x.name || 'عميل'} · <span dir="ltr">{String(x.at).slice(0, 10)}</span>{x.status === 'hidden' ? ' · مخفي' : ''}</p></div>
      </div>
      {edit ? (
        <div className="mt-3 space-y-3">
          {!x.answer && <div className="flex flex-wrap gap-2">{QUICK.map((s) => <button key={s} type="button" onClick={() => setText(s)} className="min-h-10 rounded-full border border-line-strong px-3 text-[13px] font-medium">{s}</button>)}</div>}
          <Field label="ردك (بيظهر لكل اللي يفتح المنتج)"><Textarea rows={2} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <div className="flex flex-wrap gap-2"><Button loading={busy === 'answer'} disabled={text.trim().length < 2} onClick={() => act({ answer: text }, 'answer', 'الرد اتنشر تحت المنتج')}>انشر الرد</Button>{x.answer && <Button variant="ghost" onClick={() => { setText(x.answer); setEdit(false); }}>إلغاء</Button>}</div>
        </div>
      ) : <div className="mt-3 rounded-xl bg-surface p-3"><p className="leading-7" dir="auto"><b>{x.by === 'twist' ? 'رد تويست' : 'رد المحل'}: </b>{x.answer}</p><button type="button" onClick={() => setEdit(true)} className="mt-1 min-h-10 text-sm font-semibold text-brand hover:underline">عدّل الرد</button></div>}
      {team && <button type="button" disabled={!!busy} onClick={() => act({ hidden: x.status !== 'hidden' }, 'hide', x.status === 'hidden' ? 'السؤال رجع' : 'السؤال اتخفى')} className="mt-2 min-h-10 text-sm font-semibold text-muted hover:underline">{x.status === 'hidden' ? 'رجّعه' : 'اخفي السؤال'}</button>}
    </Panel>
  );
}

/** «أسئلة العملاء»: one inbox for the shop and, with every shop in it, for the team. */
export default function QuestionsInbox({ data, error, reload, status, setStatus, save, team = false }) {
  const tabs = [['', 'الكل'], ['new', `مستني رد${data?.counts.new ? ` (${data.counts.new})` : ''}`], ['answered', 'اترد عليه'], ...(team ? [['hidden', 'مخفي']] : [])];
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold">أسئلة العملاء</h1><p className="mt-1 text-sm text-muted">{team ? 'كل سؤال بيتكتب تحت أي منتج. المحل بيوصله برضه، واللي يرد الأول ردّه بيظهر.' : 'ردّ بسرعة: اللي بيسأل بيكون قرّب يشتري.'}</p></div>
      <div className="flex flex-wrap gap-2">{tabs.map(([k, l]) => <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={cx('min-h-10 rounded-full border px-4 text-sm font-semibold', status === k ? 'border-brand bg-brand text-white' : 'border-line-strong')}>{l}</button>)}</div>
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : !data ? <Skeleton className="h-40 w-full rounded-2xl" />
        : data.items.length ? data.items.map((x) => <One key={`${x.id}-${x.status}`} x={x} save={save} team={team} done={reload} />) : <EmptyState compact title="مفيش أسئلة هنا" body="لما عميل يسأل تحت منتج هتلاقي سؤاله هنا وهيوصلك إشعار." />}
    </div>
  );
}
