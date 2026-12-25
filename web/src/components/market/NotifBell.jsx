import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { useBuyer } from '../../lib/buyer.jsx';
import { cx } from '../ui/cx.js';

function Panel({ onClose }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const { setUnread } = useBuyer();
  const { data } = useApi('/buyer/notifications');
  useEffect(() => { if (data?.unread > 0) api('/buyer/notifications/read', { method: 'POST' }).then(() => setUnread(0)).catch(() => {}); }, [data, setUnread]);
  const items = (data?.items || []).slice(0, 5);
  const when = (d) => { try { return new Date(d).toLocaleDateString(ar ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' }); } catch { return ''; } };
  return (
    <div role="dialog" aria-label={ar ? 'الإشعارات' : 'Notifications'} className="absolute end-0 top-full z-50 mt-2 w-[22rem] max-w-[92vw] overflow-hidden rounded-2xl border border-line bg-elevated shadow-[0_24px_48px_-16px_rgba(3,36,77,.35)]">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <p className="font-display text-[15px] font-bold">{ar ? 'الإشعارات' : 'Notifications'}</p>
        <Link to="/account?tab=alerts" onClick={onClose} className="text-[13px] font-semibold text-brand">{ar ? 'عرض الكل' : 'View all'}</Link>
      </div>
      {!data ? <p className="px-4 py-8 text-center text-sm text-muted">…</p> : !items.length ? (
        <div className="px-4 py-8 text-center"><Bell className="mx-auto h-7 w-7 text-muted/60" /><p className="mt-2 text-sm text-muted">{ar ? 'مفيش إشعارات جديدة' : 'Nothing new yet'}</p></div>
      ) : (
        <ul className="max-h-[22rem] divide-y divide-line overflow-y-auto">
          {items.map((n) => (
            <li key={n.id}><Link to={n.url || '/account'} onClick={onClose} className={cx('block px-4 py-3 transition hover:bg-secondary', !n.read && 'bg-[#FFF8F3]')}>
              <p className="text-[14px] font-semibold leading-snug">{n.title}</p>
              {n.body && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{n.body}</p>}
              <p className="mt-1 text-[11px] text-muted">{when(n.createdAt)}</p>
            </Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function NotifBell() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const me = useBuyer();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!me?.buyer) return null;
  const n = me.unread || 0;
  const label = ar ? 'الإشعارات' : 'Notifications';
  const badge = n > 0 && <span className="absolute end-0.5 top-0.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-sale px-1 text-[10px] font-bold text-white ring-2 ring-canvas tabular">{n > 9 ? '9+' : n}</span>;
  const cls = 'relative h-10 w-10 place-items-center rounded-full text-fg transition hover:bg-fg/[0.06]';
  return (
    <div ref={box} className="relative">
      {/* phones: go straight to the full list */}
      <Link to="/account?tab=alerts" aria-label={label} className={cx(cls, 'grid sm:hidden')}><Bell className="h-5 w-5" strokeWidth={1.75} />{badge}</Link>
      <button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen((v) => !v)} className={cx(cls, 'hidden sm:grid')}><Bell className="h-5 w-5" strokeWidth={1.75} />{badge}</button>
      {open && <div className="hidden sm:block"><Panel onClose={() => setOpen(false)} /></div>}
    </div>
  );
}
