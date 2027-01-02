import { useEffect, useState } from 'react';
import { MessageCircleQuestion } from 'lucide-react';
import Button from '../ui/Button.jsx';
import { Field, Input, Textarea } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { api } from '../../lib/api.js';
import { useBuyer } from '../../lib/buyer.jsx';
import { askKey, saveShareName, shareName } from '../../lib/friends.js';
import { useI18n } from '../../lib/i18n.jsx';

/** «اسأل عن القطعة»: ask without leaving the page; the shop or Twist answers, and the answer stays for the next shopper. */
export default function ProductQuestions({ slug, pslug, storeName, waHref }) {
  const { lang } = useI18n(); const ar = lang === 'ar'; const toast = useToast(); const { buyer } = useBuyer() || {};
  const [data, setData] = useState({ items: [], total: 0 }); const [open, setOpen] = useState(false); const [all, setAll] = useState(false);
  const [text, setText] = useState(''); const [name, setName] = useState(shareName); const [busy, setBusy] = useState(false); const [bad, setBad] = useState('');
  const url = `/stores/${slug}/products/${encodeURIComponent(pslug)}/questions`;
  useEffect(() => { let on = true; setAll(false); setData({ items: [], total: 0 }); api(`${url}?mine=${askKey()}`).then((r) => { if (on) setData(r); }).catch(() => {}); return () => { on = false; }; }, [url]);
  const send = async (e) => {
    e.preventDefault(); if (text.trim().length < 4) { setBad(ar ? 'اكتب سؤالك الأول' : 'Write your question'); return; }
    setBusy(true); setBad('');
    try { const r = await api(url, { method: 'POST', body: { text, name: buyer?.name || name || undefined, key: askKey() } }); setData(r); setText(''); setOpen(false); if (!buyer) saveShareName(name); toast({ title: ar ? 'سؤالك وصل، والرد هيظهر هنا' : 'Sent. The answer will show here', duration: 4000 }); } catch (err) { setBad(err.message); }
    setBusy(false);
  };
  const shown = all ? data.items : data.items.slice(0, 3);
  return (
    <section id="ask" className="container mt-12 scroll-mt-24 min-[1600px]:max-w-[1440px] sm:mt-16" aria-label={ar ? 'أسئلة عن القطعة' : 'Questions'}>
      <div className="rounded-3xl border border-line bg-elevated p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-display text-xl font-bold sm:text-2xl">{ar ? 'اسأل عن القطعة' : 'Ask about this piece'}{data.total > 0 && <span className="ms-2 text-base font-medium text-muted">({data.total})</span>}</h2>
            <p className="mt-0.5 text-sm text-muted">{ar ? `${storeName} أو فريق تويست هيرد عليك، والرد بيظهر لكل الناس.` : `${storeName} or the Twist team answers, for everyone to see.`}{waHref && <> <a href={waHref} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 underline underline-offset-4">{ar ? 'أو كلّم Twist على واتساب' : 'Or message Twist on WhatsApp'}</a></>}</p></div>
          {!open && <Button variant="outline" icon={MessageCircleQuestion} onClick={() => setOpen(true)}>{ar ? 'اكتب سؤالك' : 'Ask'}</Button>}
        </div>
        {open && (
          <form onSubmit={send} className="mt-4 space-y-3">
            <Field label={ar ? 'سؤالك' : 'Your question'} error={bad}><Textarea rows={2} maxLength={400} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={ar ? 'مثلاً: القماش بيشف؟ المقاس واسع ولا مظبوط؟' : 'e.g. Is the fabric see-through?'} /></Field>
            {!buyer && <Field label={ar ? 'اسمك' : 'Your name'} optional={ar ? 'اختياري' : 'optional'}><Input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></Field>}
            <div className="flex gap-2"><Button type="submit" loading={busy}>{ar ? 'ابعت السؤال' : 'Send'}</Button><Button variant="ghost" onClick={() => { setOpen(false); setBad(''); }}>{ar ? 'إلغاء' : 'Cancel'}</Button></div>
          </form>
        )}
        {shown.length > 0 && <ul className="mt-5 divide-y divide-line">{shown.map((x) => (
          <li key={x.id} className="py-4 first:pt-0 last:pb-0"><p className="font-semibold leading-7" dir="auto">{x.text}</p>
            {x.answer ? <p className="mt-1 leading-7 text-muted" dir="auto"><b className="text-fg">{x.by === 'twist' ? (ar ? 'تويست' : 'Twist') : storeName}: </b>{x.answer}</p> : <p className="mt-1 text-sm text-amber-700">{ar ? 'سؤالك وصل، مستنيين الرد. باين لك إنت بس دلوقتي.' : 'Waiting for an answer. Only you see this for now.'}</p>}</li>))}</ul>}
        {!all && data.items.length > 3 && <button type="button" onClick={() => setAll(true)} className="mt-4 min-h-11 text-sm font-semibold text-brand hover:underline">{ar ? `شوف كل الأسئلة (${data.items.length})` : `All questions (${data.items.length})`}</button>}
      </div>
    </section>
  );
}
