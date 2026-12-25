import { useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, Search } from 'lucide-react';
import { cx } from '../../components/ui/cx.js';

const isOn = (n, location) => {
  if (n.to.startsWith('/admin/system')) return location.pathname === '/admin/system' && (new URLSearchParams(location.search).get('section') || 'security') === (n.to.split('section=')[1] || 'security');
  const path = location.pathname.replace(/\/$/, '');
  return n.end ? path === n.to : path === n.to || path.startsWith(`${n.to}/`);
};

/** The admin's side menu: a search box and groups that open one at a time (the group you are in is open by itself), so nothing needs a long scroll. */
export default function NavGroups({ groups, counts }) {
  const location = useLocation();
  const here = groups.find((g) => g.items.some((n) => isOn(n, location)))?.label;
  const [picked, setPicked] = useState(null); // { at: the group we were in, open: label | '' }
  const [term, setTerm] = useState('');
  const open = picked && picked.at === here ? picked.open : here;
  const needle = term.trim();
  const found = useMemo(() => (needle ? groups.flatMap((g) => g.items.filter((n) => n.label.includes(needle) || n.desc?.includes(needle) || g.label.includes(needle))) : []), [groups, needle]);
  const badge = (n) => (n.badge ? counts[n.badge] || 0 : 0);
  const link = (n) => (
    <NavLink key={n.to} to={n.to} end={n.end} title={n.desc} onClick={() => setTerm('')} className={cx('flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition', isOn(n, location) ? 'bg-fg text-canvas' : 'text-fg hover:bg-fg/[0.06]')}>
      <n.icon className="h-[18px] w-[18px] shrink-0" /><span className="truncate">{n.label}</span>
      {badge(n) > 0 && <span className="ms-auto rounded-full bg-sale px-2 text-xs font-bold text-on-sale">{badge(n)}</span>}
    </NavLink>
  );
  return (
    <>
      <label className="relative mb-2 block"><Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input value={term} onChange={(e) => setTerm(e.target.value)} type="search" placeholder="دوّر على أي صفحة" aria-label="دوّر على أي صفحة" className="h-10 w-full rounded-xl border border-line bg-canvas ps-9 pe-3 text-sm" />
      </label>
      {needle ? (found.length ? <div className="space-y-0.5">{found.map(link)}</div> : <p className="px-3 py-6 text-center text-sm text-muted">مفيش صفحة بالاسم ده</p>) : groups.map((g) => {
        const on = open === g.label;
        const waiting = g.items.reduce((s, n) => s + badge(n), 0);
        return (
          <section key={g.label}>
            <button type="button" aria-expanded={on} onClick={() => setPicked({ at: here, open: on ? '' : g.label })} className={cx('flex h-10 w-full items-center gap-2 rounded-xl px-3 text-[13px] font-bold hover:bg-fg/[0.05]', on ? 'text-fg' : 'text-muted')}>
              <span className="truncate">{g.label}</span>
              {waiting > 0 && !on && <span className="rounded-full bg-sale px-2 text-xs font-bold text-on-sale">{waiting}</span>}
              <ChevronDown className={cx('ms-auto h-4 w-4 shrink-0 transition', on && 'rotate-180')} />
            </button>
            {on && <div className="space-y-0.5 pb-2 pt-0.5">{g.items.map(link)}</div>}
          </section>
        );
      })}
    </>
  );
}
