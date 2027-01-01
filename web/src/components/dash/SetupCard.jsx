import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Clock3, Image, ImagePlus, Link2, Package, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { invalidate, useApi } from '../../lib/hooks.js';
import { useAuth } from '../../lib/auth.jsx';
import { shrinkPhoto } from '../../lib/shrinkPhoto.js';
import { DAYS, timeName } from '../../lib/storeJoin.js';
import { Input, Select } from '../ui/Field.jsx';
import Button from '../ui/Button.jsx';
import { useToast } from '../ui/Toast.jsx';

/* «كمّل محلك»: what we do not ask while the shop signs up. One thing at a time, answered right here. The server hides it once it is done
   (server/src/lib/shop-setup.js); «مش دلوقتي» hides it on this phone for a week. */

const TEXT = { products: ['ضيف أول 5 منتجات', Package], logo: ['لوجو المحل', ImagePlus], cover: ['صورة الكفر', Image, 'الصورة الكبيرة اللي فوق في صفحة محلك'], hours: ['مواعيد المحل', Clock3], page: ['صفحتك على السوشيال', Link2] };
const SITES = [['facebook', 'فيسبوك'], ['instagram', 'انستجرام'], ['tiktok', 'تيك توك']];
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const LATER = 'souqna.setupLater';
const hidden = (id) => { try { const [who, at] = (localStorage.getItem(LATER) || '').split(':'); return who === String(id) && Date.now() - Number(at) < 7 * 864e5; } catch { return false; } };

export default function SetupCard({ className }) {
  const { store, user, refreshSession } = useAuth();
  const toast = useToast();
  const { data, reload } = useApi(user?.staffPerm && user.staffPerm !== 'manager' ? null : '/owner/setup-list');
  const [saved, setSaved] = useState(undefined);
  const [open, setOpen] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [page, setPage] = useState(''); const [site, setSite] = useState('facebook');
  const [hours, setHours] = useState({ open: '10:00', close: '22:00', off: null });
  const [gone, setGone] = useState(() => hidden(store?.id));
  const file = useRef(null); const slot = useRef('logo'); // which picture is being chosen: logo | cover
  const setup = saved !== undefined ? saved : data?.setup;
  if (!setup || gone) return null;
  const left = setup.items.filter((i) => !i.done).length; const total = setup.items.length;

  const done = (next) => { invalidate('/owner/store'); /* the settings page must not open on the old details and save them back */ setSaved(next); setOpen(''); setErr(''); toast({ title: next ? 'اتحفظ' : 'تمام، محلك جاهز', tone: 'success' }); };
  const put = async (body) => { setBusy('save'); setErr(''); try { done((await api('/owner/setup-list', { method: 'PUT', body })).setup); } catch (x) { setErr(x.fields?.page ? 'اكتب اسم الصفحة بالإنجليزي زي ما هو في اللينك، أو الصق اللينك.' : 'متحفظش. جرّب تاني.'); } setBusy(''); };
  const picture = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    const kind = slot.current; setBusy(kind); setErr('');
    try { const form = new FormData(); form.append('file', await shrinkPhoto(f, kind === 'cover' ? 2000 : 1200)); await api(`/owner/store/${kind}`, { method: 'POST', body: form }); const r = await api('/owner/setup-list'); done(r.setup); refreshSession(); reload(); } catch { setErr('الصورة مترفعتش. جرّب صورة تانية.'); }
    setBusy('');
  };
  const later = () => { try { localStorage.setItem(LATER, `${store.id}:${Date.now()}`); } catch { /* private mode */ } setGone(true); };

  return (
    <section className={`rounded-2xl border border-line bg-elevated p-4 sm:p-5 ${className || ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold">كمّل محلك</h2><p className="mt-0.5 text-sm text-muted">{left === 1 ? 'باقي حاجة واحدة' : left === 2 ? 'باقي حاجتين' : `باقي ${left} حاجات`} عشان الزباين تثق فيك وتطلب.</p></div>
        <button type="button" onClick={later} aria-label="مش دلوقتي" title="مش دلوقتي" className="-me-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/[0.05]"><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-fg/10" aria-hidden="true"><div className="h-full rounded-full bg-[#F8620A] transition-[width] duration-300" style={{ width: `${((total - left) / total) * 100}%` }} /></div>
      <ul className="mt-2 divide-y divide-line">
        {setup.items.map((i) => {
          const [label, Icon, hint] = TEXT[i.key] || [i.key, Check]; const photo = i.key === 'logo' || i.key === 'cover'; const on = open === i.key;
          const row = <><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${i.done ? 'bg-[#157337] text-white' : 'bg-secondary text-brand'}`}>{i.done ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" />}</span><span className={`min-w-0 flex-1 text-start text-[15px] font-semibold ${i.done ? 'text-muted line-through' : ''}`}>{label}{hint && !i.done && <span className="block text-[13px] font-normal text-muted">{hint}</span>}</span>{!i.done && <span className="shrink-0 text-sm font-bold text-brand">{i.key === 'products' ? (i.count ? `${i.count} من ${i.goal}` : 'ضيف') : busy === i.key ? 'بيترفع…' : on ? 'اقفل' : 'ضيف'}</span>}</>;
          const cls = 'flex min-h-[56px] w-full items-center gap-3 py-2';
          return (
            <li key={i.key}>
              {i.done ? <div className={cls}>{row}</div> : i.key === 'products' ? <Link to="/dashboard/products/new" className={cls}>{row}</Link>
                : <button type="button" aria-expanded={photo ? undefined : on} disabled={!!busy} onClick={() => { setErr(''); if (photo) { slot.current = i.key; file.current?.click(); } else setOpen(on ? '' : i.key); }} className={cls}>{row}</button>}
              {on && i.key === 'hours' && (
                <div className="grid gap-3 pb-4">
                  <div className="grid grid-cols-3 gap-2">
                    {[['open', 'بيفتح'], ['close', 'بيقفل']].map(([k, l]) => <label key={k} className="grid gap-1 text-[13px] text-muted">{l}<Select value={hours[k]} onChange={(e) => setHours({ ...hours, [k]: e.target.value })}>{TIMES.map((x) => <option key={x} value={x}>{timeName(x)}</option>)}</Select></label>)}
                    <label className="grid gap-1 text-[13px] text-muted">الإجازة<Select value={hours.off ?? ''} onChange={(e) => setHours({ ...hours, off: e.target.value === '' ? null : Number(e.target.value) })}><option value="">مفيش</option>{[6, 0, 1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}</Select></label>
                  </div>
                  <Button loading={busy === 'save'} onClick={() => put({ hours })}>احفظ المواعيد</Button>
                </div>
              )}
              {on && i.key === 'page' && (
                <form onSubmit={(e) => { e.preventDefault(); if (page.trim()) put({ page: page.trim(), site }); }} className="grid gap-3 pb-4">
                  <div className="flex flex-wrap gap-2">{SITES.map(([k, l]) => <button key={k} type="button" aria-pressed={site === k} onClick={() => setSite(k)} className={`min-h-10 rounded-full border px-4 text-sm font-medium ${site === k ? 'border-brand bg-brand text-white' : 'border-line-strong'}`}>{l}</button>)}</div>
                  <Input dir="ltr" value={page} onChange={(e) => { setPage(e.target.value); setErr(''); }} aria-label="اسم الصفحة أو اللينك" placeholder="mona.shop" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="text-start" />
                  <Button type="submit" loading={busy === 'save'} disabled={!page.trim()}>احفظ الصفحة</Button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {err && <p role="alert" className="mt-2 text-sm font-medium text-sale">{err}</p>}
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={picture} />
    </section>
  );
}
