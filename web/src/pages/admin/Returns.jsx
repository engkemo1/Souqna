import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, PhoneCall } from 'lucide-react';
import { Panel } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Field, Input, Switch, Textarea } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { colorName } from '../../lib/colorName.js';
import { adminApi, adminBlobUrl, fmtDateTime, fmtMoney, fmtNum, useAdminApi, waLink } from './adminApi.js';

const REASON = { defect: 'فيها عيب', wrong: 'غير اللي طلبه', size: 'المقاس مش مظبوط', changed: 'غيّر رأيه' };
const STATUS = { new: 'مستني ردك', approved: 'اتوافق عليه', done: 'خلص', rejected: 'مرفوض', cancelled: 'العميل لغاه' };
const TONE = { new: 'bg-amber-100 text-amber-900', approved: 'bg-sky-100 text-sky-900', done: 'bg-emerald-100 text-emerald-900', rejected: 'bg-red-100 text-red-800', cancelled: 'bg-fg/[0.06] text-muted' };
const nice = (v) => String(v || '').split(' · ').map((w) => colorName(w) || w).filter(Boolean).join(' · ');

function Photo({ id, fid }) {
  const [url, setUrl] = useState('');
  useEffect(() => { let u = ''; let on = true; adminBlobUrl(`/returns/${id}/file/${fid}`).then((x) => { u = x; if (on) setUrl(x); else URL.revokeObjectURL(x); }).catch(() => {}); return () => { on = false; if (u) URL.revokeObjectURL(u); }; }, [id, fid]);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="صورة من العميل" className="h-24 w-24 rounded-xl object-cover" /></a> : <Skeleton className="h-24 w-24 rounded-xl" />;
}

function Request({ r, reload }) {
  const toast = useToast();
  const [answer, setAnswer] = useState(r.answer || ''); const [shipBy, setShipBy] = useState(r.shipBy); const [busy, setBusy] = useState('');
  const act = async (status) => {
    if (status === 'rejected' && !answer.trim()) { toast({ tone: 'error', title: 'اكتب للعميل السبب الأول' }); return; }
    setBusy(status);
    try {
      if (status === 'done' && r.kind === 'return') await adminApi(`/orders/${r.orderId}/returns`, { method: 'POST', body: { items: r.items.map((i) => ({ itemId: i.itemId, qty: i.qty })), reason: REASON[r.reason], restock: r.reason !== 'defect' } });
      await adminApi(`/returns/${r.id}`, { method: 'PATCH', body: { status, shipBy, answer: answer.trim() } });
      toast({ title: status === 'approved' ? 'وافقت، والعميل اتبلّغ' : status === 'done' ? 'اتقفل الطلب والمخزون اتظبط' : 'اترفض، والعميل اتبلّغ' });
    } catch (e) { toast({ tone: 'error', title: e.message }); }
    setBusy(''); reload();
  };
  const open = r.status === 'new' || r.status === 'approved';
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-bold">{r.kind === 'exchange' ? 'استبدال' : 'استرجاع'} · <Link to={`/admin/orders/${r.orderId}`} className="text-brand underline" dir="ltr">{r.number}</Link></h2><p className="mt-0.5 text-sm text-muted">{r.store} · {fmtDateTime(r.createdAt)}</p></div>
        <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${TONE[r.status]}`}>{STATUS[r.status]}</span>
      </div>
      <ul className="mt-3 space-y-1 text-sm">{r.items.map((i) => <li key={i.itemId}><b>{i.name.ar}</b> × {fmtNum(i.qty)} <span className="text-muted">{[i.size, colorName(i.color)].filter(Boolean).join(' · ')}{i.price != null ? ` · ${fmtMoney(i.price)}` : ''}</span>{r.kind === 'exchange' && <span className="font-semibold"> ← {i.want ? nice(i.want) : 'يتحدد بالتليفون'}</span>}</li>)}</ul>
      <p className="mt-2 text-sm">السبب: <b>{REASON[r.reason]}</b>{r.note ? `. «${r.note}»` : ''}</p>
      {r.photos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{r.photos.map((f) => <Photo key={f} id={r.id} fid={f} />)}</div>}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span>{r.customer} · {r.place}</span><Button size="sm" variant="outline" icon={PhoneCall} href={`tel:${r.phone}`}>{r.phone}</Button><Button size="sm" variant="outline" icon={MessageCircle} href={waLink(r.phone, `أهلاً ${String(r.customer || '').split(' ')[0]}، بخصوص طلب ${r.kind === 'exchange' ? 'الاستبدال' : 'الاسترجاع'} ${r.number}`)} target="_blank" rel="noreferrer">واتساب</Button></div>
      {open ? (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-medium">مين يدفع الشحن؟</span>{[['shop', 'إحنا / المحل'], ['customer', 'العميل']].map(([k, l]) => <button key={k} type="button" aria-pressed={shipBy === k} onClick={() => setShipBy(k)} className={`min-h-10 rounded-full border px-4 font-semibold ${shipBy === k ? 'border-fg bg-fg text-canvas' : 'border-line-strong'}`}>{l}</button>)}</div>
          <Field label="ردك للعميل"><Textarea rows={2} maxLength={500} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="مثلاً: المندوب هيعدّي عليك بكرة ومعاه المقاس الجديد" /></Field>
          <div className="flex flex-wrap gap-2">
            {r.status === 'new' ? <Button loading={busy === 'approved'} onClick={() => act('approved')}>وافق</Button> : <Button loading={busy === 'done'} onClick={() => act('done')}>{r.kind === 'exchange' ? 'اتبدّلت، اقفل الطلب' : 'رجعت، اقفل الطلب'}</Button>}
            <Button variant="outline" loading={busy === 'rejected'} onClick={() => act('rejected')}>ارفض</Button>
          </div>
          {r.status === 'approved' && <p className="text-[13px] text-muted">{r.kind === 'exchange' ? 'القفل بيبدّل المقاسين في المخزون.' : 'القفل بيسجّل المرتجع على الطلب وفلوسه.'}{r.reason === 'defect' ? ' القطعة اللي فيها عيب مش بترجع للبيع.' : ''}</p>}
        </div>
      ) : r.answer && <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-sm">ردك: {r.answer}</p>}
    </Panel>
  );
}

/** A small thank-you coupon for a review with a photo. */
function Reward({ value, reload }) {
  const toast = useToast(); const [f, setF] = useState(value); const [busy, setBusy] = useState(false);
  const save = async (next) => { setBusy(true); try { await adminApi('/returns/review-reward', { method: 'PUT', body: next }); toast({ title: 'اتحفظ' }); } catch (e) { setF(value); toast({ tone: 'error', title: e.message }); } setBusy(false); reload(); };
  return (
    <Panel>
      <Switch checked={f.on} disabled={busy} onChange={(on) => { const n = { ...f, on }; setF(n); save(n); }} label="خصم شكر للي يقيّم بصورة" description="بيظهر للعميل بعد ما التقييم يتبعت، مهما كان عدد النجوم. كوبون واحد في الشهر لكل رقم، وعلى حساب تويست." />
      <form onSubmit={(e) => { e.preventDefault(); save(f); }} className="mt-4 grid items-end gap-3 sm:grid-cols-4">
        {[['value', 'الخصم', 'ج.م'], ['min', 'لطلب من', 'ج.م'], ['days', 'صالح', 'يوم']].map(([k, l, s]) => <Field key={k} label={l}><Input inputMode="numeric" value={f[k]} suffix={s} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}
        <Button type="submit" variant="outline" loading={busy}>احفظ</Button>
      </form>
    </Panel>
  );
}

export default function Returns() {
  const [status, setStatus] = useState('');
  const { data, error, reload } = useAdminApi(`/returns${status ? `?status=${status}` : ''}`, { every: 60000 });
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">الاستبدال والاسترجاع</h1>
      <div className="flex flex-wrap gap-2">{[['', 'الكل'], ['new', STATUS.new], ['approved', STATUS.approved], ['done', STATUS.done], ['rejected', STATUS.rejected]].map(([k, l]) => <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${status === k ? 'border-fg bg-fg text-canvas' : 'border-line'}`}>{l}{data?.counts?.[k || 'all'] ? ` (${fmtNum(data.counts[k || 'all'])})` : ''}</button>)}</div>
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : !data ? <Skeleton className="h-48 w-full rounded-2xl" /> : (<>
        {data.items.length ? data.items.map((r) => <Request key={`${r.id}-${r.status}`} r={r} reload={reload} />) : <EmptyState compact title="مفيش طلبات هنا" body="لما عميل يطلب استبدال أو استرجاع من صفحة طلبه هيظهر هنا وهيوصلك إشعار." />}
        <Reward value={data.reviewReward} reload={reload} />
      </>)}
    </div>
  );
}
