import { useMemo, useState } from 'react';
import BulkBar from '../ui/BulkBar.jsx';
import Sheet, { ConfirmDialog } from '../ui/Sheet.jsx';
import { Textarea } from '../ui/Field.jsx';
import { useToast } from '../ui/Toast.jsx';
import { cx } from '../ui/cx.js';

/*
 * One way to select many rows and act on them, shared by the lists of both admin panels.
 *   const pick = usePicker(list);
 *   <PickAll pick={pick} />  <PickBar pick={pick} actions={[…]} onDone={reload} />  and in every row <PickBox pick={pick} id={x.id} label={x.name} />
 *
 * An action: { key, label, icon, variant, danger, run: async (item, value) => {}, only: (item) => bool, confirm: true | 'text',
 *              ask: { title, options: [[value, label]] } | { title, text: 'initial', hint }, done: 'اتقبل',
 *              group: (item) => key  — rows that share a key move together on the server, so one request is enough for them,
 *              together: true        — one request for the whole selection: run(items), min: how many it needs }
 * Every row goes through the same request its own button uses, one after the other, so the rules on the server never differ.
 * A row that fails stays selected, and the message says why.
 */
const n2 = new Intl.NumberFormat('ar-EG');

export function usePicker(items, idOf = (x) => x.id) {
  const [ids, setIds] = useState(() => new Set());
  const list = items || [];
  // only what is on the screen counts: a row that left the list (another filter, deleted) is never acted on by mistake
  const chosen = useMemo(() => list.filter((x) => ids.has(idOf(x))), [list, ids]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    list, chosen, idOf, count: chosen.length,
    all: list.length > 0 && chosen.length === list.length,
    has: (id) => ids.has(id),
    toggle: (id) => setIds((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }),
    toggleAll: () => setIds(chosen.length === list.length ? new Set() : new Set(list.map(idOf))),
    keep: (left) => setIds(new Set(left)),
    clear: () => setIds(new Set()),
  };
}

export function PickBox({ pick, id, label, className }) {
  return (
    <label className={cx('-m-1.5 grid h-9 w-9 shrink-0 cursor-pointer place-items-center', className)}>
      <input type="checkbox" checked={pick.has(id)} onChange={() => pick.toggle(id)} aria-label={`حدد ${label || ''}`} className="h-[18px] w-[18px] accent-[rgb(var(--c-primary))]" />
    </label>
  );
}

export function PickAll({ pick, className }) {
  if (pick.list.length < 2) return null;
  return (
    <label className={cx('mb-3 inline-flex min-h-[2.25rem] cursor-pointer items-center gap-2.5 text-sm font-semibold', className)}>
      <input type="checkbox" checked={pick.all} ref={(el) => { if (el) el.indeterminate = pick.count > 0 && !pick.all; }} onChange={pick.toggleAll} className="h-[18px] w-[18px] accent-[rgb(var(--c-primary))]" />
      حدد الكل <span className="font-normal text-muted">({n2.format(pick.list.length)})</span>
    </label>
  );
}

export function PickBar({ pick, actions, onDone, top, className }) {
  const toast = useToast();
  const [open, setOpen] = useState(null); // the action waiting for a yes, a choice or a text
  const [text, setText] = useState('');
  const [run, setRun] = useState(null); // { key, i, n }
  if (!pick.count && !run) return null;
  const targets = (a) => (a.only ? pick.chosen.filter(a.only) : pick.chosen);

  const go = async (a, value) => {
    const rows = targets(a);
    const keyOf = a.together ? () => 'all' : a.group || pick.idOf;
    const sets = [...rows.reduce((m, x) => m.set(keyOf(x), [...(m.get(keyOf(x)) || []), x]), new Map()).values()];
    const failed = []; let why = '';
    for (let i = 0; i < sets.length; i++) {
      setRun({ key: a.key, i: i + 1, n: sets.length });
      try { await a.run(a.together ? sets[i] : sets[i][0], value); } catch (e) { failed.push(...sets[i].map(pick.idOf)); why ||= (a.explain && a.explain(e)) || e?.message || ''; }
    }
    setRun(null); setOpen(null);
    pick.keep(failed);
    const ok = rows.length - failed.length;
    if (failed.length) toast({ tone: 'error', title: `${ok ? `تم ${n2.format(ok)}، و` : ''}${n2.format(failed.length)} لأ${why ? `: ${why}` : ''}` });
    else toast({ title: `${a.done || 'تم'} (${n2.format(ok)})` });
    onDone?.();
  };
  const start = (a) => {
    if (a.ask || a.danger || a.confirm) { setText(a.ask?.text || ''); setOpen(a); } else go(a);
  };
  const button = (a) => ({
    key: a.key, icon: a.icon, danger: a.danger, variant: a.variant || (a.danger ? 'danger-ghost' : 'secondary'),
    label: a.label, onClick: () => start(a), loading: run?.key === a.key, disabled: !!run || targets(a).length < (a.min || 1),
  });
  const shown = actions.filter(Boolean);
  const skipped = open ? pick.count - targets(open).length : 0;
  const n = open ? targets(open).length : 0;
  const note = skipped > 0 ? `${n2.format(skipped)} من المحدد مش هيتأثر.` : '';
  const isText = open?.ask && !open.ask.options;
  return (
    <>
      <BulkBar count={n2.format(pick.count)} selected={pick.count} onClear={pick.clear} top={top} className={className}
        label={run ? `${n2.format(run.i)} من ${n2.format(run.n)}…` : undefined}
        primary={shown.slice(0, shown.length > 3 ? 2 : 3).map(button)} more={shown.length > 3 ? shown.slice(2).map(button) : []} />
      {open?.ask?.options ? (
        <Sheet open onClose={() => !run && setOpen(null)} title={open.ask.title || open.label} size="sm" side="auto" desktop="center">
          <div className="space-y-2 pb-5">
            <p className="text-sm text-muted">هيتطبق على {n2.format(n)}. {note} {open.ask.hint || ''}</p>
            {open.ask.options.length === 0 && <p className="py-4 text-center text-sm text-muted">{open.ask.empty || 'مفيش اختيارات'}</p>}
            {open.ask.options.map(([v, l]) => (
              <button key={v} type="button" disabled={!!run} onClick={() => go(open, v)} className="block min-h-[2.75rem] w-full rounded-xl border border-line px-4 text-start text-[15px] font-semibold hover:border-brand disabled:opacity-50">{l}</button>
            ))}
          </div>
        </Sheet>
      ) : (
        <ConfirmDialog open={!!open} onClose={() => !run && setOpen(null)} loading={!!run} danger={!!open?.danger}
          title={open ? `${open.ask?.title || open.label} (${n2.format(n)})` : ''} confirmLabel={open?.label || ''}
          body={open ? [typeof open.confirm === 'function' ? open.confirm(targets(open)) : typeof open.confirm === 'string' ? open.confirm : open.danger && !isText ? 'مش هينفع ترجّعهم بعد كده.' : '', note].filter(Boolean).join(' ') : ''}
          onConfirm={() => { if (isText && text.trim().length < 3) { toast({ tone: 'error', title: 'اكتب السبب الأول' }); return; } go(open, isText ? text.trim() : undefined); }}>
          {isText && <><Textarea rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} aria-label={open.ask.title} /><p className="mt-1.5 text-xs">{open.ask.hint}</p></>}
        </ConfirmDialog>
      )}
    </>
  );
}
