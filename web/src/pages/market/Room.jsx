import { EmptyState } from '../../components/ui/States.jsx';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, CheckCircle2, Circle, CircleDot, Clock, Copy, Link2, Share2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatMoney } from '../../lib/format.js';
import { useI18n } from '../../lib/i18n.jsx';
import { shareLink } from '../../lib/share.js';
import { useBuyer } from '../../lib/buyer.jsx';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import { useToast } from '../../components/ui/Toast.jsx';

/** «غرفة الصحاب»: one shopper opens a room for their area, friends join from the shared link, everyone gets a delivery coupon when it closes. */
const MSG = {
  rooms_off: 'غرفة الصحاب مش شغالة دلوقتي',
  already_in_room: 'انت في غرفة مفتوحة بالفعل. خلّصها الأول',
  room_cooldown: 'خدت مكافأة غرفة قريب. جرّب تاني كمان كام يوم',
  room_closed: 'الغرفة دي اتقفلت',
  room_full: 'الغرفة اكتملت',
  room_not_found: 'الغرفة دي مش موجودة',
  need_more: 'استنى لحد ما يدخل صاحب واحد على الأقل',
  rate_limited: 'محاولات كتير. جرّب كمان شوية',
};
const errText = (e) => MSG[e?.code] || e?.message || 'حصل خطأ، جرّب تاني';
const goLogin = (path) => { try { sessionStorage.setItem('twist.after.login', path); } catch { /* private mode */ } };

function useLeft(closesAt, live) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!live) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [live]);
  const ms = Math.max(0, new Date(closesAt).getTime() - now);
  const p = (n) => String(n).padStart(2, '0');
  const s = Math.floor(ms / 1000);
  return { ms, text: `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}` };
}

function Copyable({ text }) {
  const toast = useToast();
  const [ok, setOk] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setOk(true); toast({ title: 'اتنسخ' }); setTimeout(() => setOk(false), 2000); } catch { /* shown on screen */ } };
  return <button type="button" onClick={copy} className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 font-mono text-base font-bold" dir="ltr">{text}{ok ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4 text-muted" />}</button>;
}

const AVA = ['bg-orange-100 text-orange-700', 'bg-emerald-100 text-emerald-700', 'bg-sky-100 text-sky-700', 'bg-violet-100 text-violet-700', 'bg-rose-100 text-rose-700', 'bg-amber-100 text-amber-700'];
const card = 'rounded-3xl border border-line bg-elevated shadow-[0_10px_30px_-18px_rgba(3,36,77,.35)]';

/** Round avatar with the first letter; the host has an orange ring. */
function Avatar({ m, i, size = 'h-12 w-12' }) {
  return <span title={m.name} className={`grid ${size} shrink-0 place-items-center rounded-full text-base font-extrabold ${AVA[i % AVA.length]} ${m.host ? 'ring-2 ring-brand ring-offset-2' : ''}`}>{m.name.slice(0, 1)}</span>;
}

/** The friends row: joined members with names, then dashed «+» slots. */
function Members({ room }) {
  const slots = Array.from({ length: room.max }, (_, i) => room.members[i] || null);
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
      {slots.map((m, i) => m ? (
        <div key={i} className="w-14 text-center"><Avatar m={m} i={i} /><p className="mt-1 truncate text-[11px] text-muted">{m.name}{m.host ? ' (صاحب الغرفة)' : ''}</p></div>
      ) : (
        <div key={i} className="w-14 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full border-2 border-dashed border-line text-lg text-muted" aria-hidden="true">+</span>{i === room.members.length && <p className="mt-1 text-[11px] text-muted">إضافة صديق</p>}</div>
      ))}
    </div>
  );
}

/** The discount ladder as three calm rows: reached = green tick, current = orange ring, upcoming = empty circle. */
function Tiers({ room, lang }) {
  const top = Math.max(...room.tiers.map((x) => x.n));
  const cur = [...room.tiers].reverse().find((t) => room.count >= t.n && room.count >= 2);
  return (
    <ul className="space-y-2.5">
      {room.tiers.map((t) => {
        const reached = !!cur && t.n <= cur.n; const current = cur?.n === t.n;
        const Icon = current ? CircleDot : reached ? CheckCircle2 : Circle;
        return (
          <li key={t.n} className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${current ? 'border-brand bg-brand/5' : reached ? 'border-emerald-300 bg-emerald-50' : 'border-line bg-surface'}`}>
            <span className="font-bold">{t.n === top ? `${t.n} أصحاب أو أكتر` : `${t.n} أصحاب`}: <span className="font-display">خصم {formatMoney(t.off, lang)}</span></span>
            <Icon className={`h-6 w-6 ${current ? 'text-brand' : reached ? 'text-emerald-600' : 'text-line'}`} aria-hidden="true" />
          </li>
        );
      })}
    </ul>
  );
}

/** Friends around one Twist delivery bag (illustration, transparent background). */
function Hero() {
  return <img src="/brand/room-hero.webp" alt="" width="900" height="738" decoding="async" fetchpriority="high" className="mx-auto mb-1 block h-auto w-full max-w-[340px]" />;
}

/** Start a room: pick the area, get a link. */
function Create() {
  const nav = useNavigate();
  const { lang } = useI18n();
  const acc = useBuyer()?.buyer;
  const [areas, setAreas] = useState([]);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cfg, setCfg] = useState(undefined);
  useEffect(() => { api('/growth/config').then((r) => setCfg(r.rooms || { on: false })).catch(() => setCfg({ on: false })); }, []);
  useEffect(() => { api('/marketplace/delivery-areas').then((d) => setAreas((d?.areas || []).filter((a, i, arr) => a.city && arr.findIndex((x) => x.city === a.city) === i).sort((a, b) => String(a.city).localeCompare(String(b.city), 'ar')))).catch(() => {}); }, []);
  useEffect(() => { if (acc) api('/growth/rooms/mine').then((r) => { if (r.room) nav(`/room/${r.room.code}`, { replace: true }); }).catch(() => {}); }, [acc, nav]);
  const go = async () => {
    const a = areas.find((x) => x.city === pick); if (!a) return;
    setBusy(true); setErr('');
    try { const r = await api('/growth/rooms', { method: 'POST', body: { governorate: a.governorate && a.governorate !== '*' ? a.governorate : 'Qalyubia', city: a.city } }); nav(`/room/${r.room.code}`); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  if (cfg === undefined) return <p className="text-muted">لحظة...</p>;
  if (!cfg.on) return <EmptyState art="friends" title="غرفة الصحاب مش شغالة دلوقتي" body="هترجع قريب. تقدر تطلب عادي والتوصيل لحد بابك." action={<Button to="/search">اكتشف المنتجات</Button>} />;
  const tiers = cfg.tiers || [];
  const steps = [['1', 'افتح غرفة لمنطقتك'], ['2', 'شارك الرابط على واتساب'], ['3', 'الكل يوفر في التوصيل']];
  return (
    <div className={`${card} overflow-hidden p-5 sm:p-6`}>
      <Hero />
      <div className="text-center">
        <h1 className="mt-2 font-display text-2xl font-extrabold">اطلب مع صحابك ووفّروا سوا</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-7 text-muted">افتح غرفة لمنطقتك، ابعت الرابط لصحابك، والخصم يزيد مع كل واحد يدخل!</p>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {steps.map(([n, t]) => (
          <div key={n} className="rounded-2xl border border-line bg-surface p-3 text-center">
            <span className="mx-auto grid h-7 w-7 place-items-center rounded-full bg-brand text-sm font-bold text-white">{n}</span>
            <p className="mt-2 text-[12.5px] leading-5">{t}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 space-y-3">
        {!acc ? (
          <><Button to="/account" size="lg" full onClick={() => goLogin('/room')}>سجّل دخول وافتح غرفة</Button><p className="text-center text-[12.5px] text-muted">حساب جوجل كفاية.</p></>
        ) : (
          <>
            <label className="block font-display text-lg font-bold">اختار منطقتك
              <select value={pick} onChange={(e) => { setPick(e.target.value); setErr(''); }} className="mt-2 h-12 w-full rounded-xl border border-line bg-surface px-3 text-base font-normal">
                <option value="">مثال: الفلل، المنشية، الأهرام</option>
                {areas.map((a) => <option key={a.id ?? a.city} value={a.city}>{a.city}</option>)}
              </select>
            </label>
            {err && <p role="alert" className="text-sm text-danger">{err}</p>}
            <Button size="lg" full loading={busy} disabled={!pick} onClick={go}>افتح الغرفة</Button>
          </>
        )}
        {tiers.length > 0 && <p className="text-center text-[12.5px] text-muted">التوصيل يوصل لحد {tiers.map((t) => formatMoney(t.off, lang)).join(' أو ')} خصم</p>}
      </div>
    </div>
  );
}

function View({ code }) {
  const { lang } = useI18n();
  const toast = useToast();
  const acc = useBuyer()?.buyer;
  const [room, setRoom] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/growth/rooms/${encodeURIComponent(code)}`).then((r) => { setRoom(r.room); setErr(''); }).catch((e) => setErr(errText(e))), [code]);
  useEffect(() => { load(); }, [load, acc?.id]);
  const open = room?.status === 'open';
  useEffect(() => { if (!open) return undefined; const t = setInterval(load, 15000); return () => clearInterval(t); }, [open, load]);
  const left = useLeft(room?.closesAt, open);
  useEffect(() => { if (open && room && left.ms === 0) load(); }, [open, room, left.ms, load]);

  const act = async (path) => {
    setBusy(true);
    try { const r = await api(`/growth/rooms/${encodeURIComponent(code)}/${path}`, { method: 'POST', body: {} }); setRoom(r.room); }
    catch (e) { toast({ title: errText(e), tone: 'error' }); } finally { setBusy(false); }
  };
  if (err && !room) return <div role="alert"><EmptyState art="expired" title={err} body="اطلب من صاحبك يبعتلك الرابط تاني، أو افتح غرفة جديدة." action={<Button to="/room">افتح غرفة</Button>} /></div>;
  if (!room) return <p className="text-muted">لحظة...</p>;

  const link = `${window.location.origin}/room/${room.code}`;
  const top = room.tiers[room.tiers.length - 1]?.off || 0;
  const share = async () => {
    const how = await shareLink({ title: 'غرفة الصحاب من Twist', text: `👯 ${room.mine.joined && room.mine.host ? 'فتحت' : `${room.hostName} فتح`} غرفة طلب جماعي من Twist لمنطقة ${room.city}! ادخل معانا والخصم بيكبر مع كل واحد (لحد ${top} جنيه). الغرفة بتقفل كمان ${left.text.slice(0, 5)} ساعة، ادخل بسرعة:`, url: link });
    if (how === 'copied') toast({ title: 'اتنسخ الرابط' });
  };
  const copyLink = async () => { try { await navigator.clipboard.writeText(link); toast({ title: 'اتنسخ الرابط' }); } catch { /* shown on screen */ } };
  const pct = Math.min(100, Math.round((room.count / Math.max(2, Math.min(room.max, 4))) * 100));
  const invited = open && !room.mine.joined;

  if (room.status === 'expired') {
    return (
      <div className={`${card} p-6 text-center`}>
        <img src="/brand/room-expired.webp" alt="" width="600" height="600" decoding="async" className="mx-auto block h-auto w-full max-w-[220px]" />
        <h1 className="mt-4 font-display text-2xl font-extrabold">انتهى وقت الغرفة</h1>
        <p className="mx-auto mt-2 max-w-xs leading-7 text-muted">مرت ساعتان ولم تكتمل الغرفة، فمفيش كوبونات. تقدر تفتح غرفة جديدة وتجرب تاني!</p>
        <div className="mt-6"><Button to="/room" size="lg" full>افتح غرفة جديدة</Button></div>
      </div>
    );
  }

  if (room.status === 'done') {
    return (
      <div className={`${card} relative overflow-hidden p-6 text-center`}>
        <img src="/brand/room-done.webp" alt="" width="800" height="576" decoding="async" className="mx-auto block h-auto w-full max-w-[320px]" />
        <h1 className="mt-3 font-display text-2xl font-extrabold leading-9">{room.mine.joined ? `مبروك! الغرفة اكتملت والخصم وصل ${formatMoney(room.mine.value, lang)}!` : 'الغرفة دي اكتملت'}</h1>
        {room.mine.code ? (
          <div className="relative mt-5 rounded-2xl border-2 border-dashed border-line bg-white p-4">
            <p className="font-display text-lg font-bold">خصم التوصيل: {formatMoney(room.mine.value, lang)}</p>
            <div className="mt-3 flex justify-center"><Copyable text={room.mine.code} /></div>
            <p className="mt-3 text-[12.5px] text-muted">صالح {room.couponDays} يوم{room.min ? `، للطلبات من ${formatMoney(room.min, lang)}` : ''}، وهيتطبّق في السلة.</p>
          </div>
        ) : <p className="mt-4 rounded-2xl bg-secondary p-4">افتح غرفتك انت وابعتها لصحابك.</p>}
        <div className="mt-5 space-y-2.5">{room.mine.code ? <Button to="/search" size="lg" full>اطلب دلوقتي واستخدم الخصم</Button> : <Button to="/room" size="lg" full>افتح غرفتي</Button>}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {invited && <p className="rounded-2xl bg-orange-50 px-4 py-2.5 text-center text-sm font-semibold text-orange-800">{room.hostName} عزمك على غرفة الصحاب في {room.city}</p>}
      <div className={`${card} p-5 sm:p-6`}>
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-xl font-extrabold leading-8 sm:text-2xl">{invited ? <>غرفة {room.hostName}<br />لمنطقة {room.city}</> : `غرفة ${room.hostName} - منطقة ${room.city}`}</h1>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />مباشر</span>
        </div>

        <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
          <p className="mx-auto mb-3 flex w-fit items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-sm font-bold text-orange-800" dir="ltr"><Clock className="h-4 w-4" aria-hidden="true" />{left.text}<span dir="rtl" className="font-medium">ينتهي خلال</span></p>
          <div className="h-2.5 overflow-hidden rounded-full bg-white ring-1 ring-line" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100"><div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${pct}%` }} /></div>
          <div className="mt-4"><Members room={room} /></div>
          <p className="mt-3 text-[13px] text-muted">{room.count} من {room.max} دخلوا{room.off > 0 ? ` · الخصم دلوقتي ${formatMoney(room.off, lang)}` : ''}</p>
        </div>

        <div className="mt-4"><Tiers room={room} lang={lang} /></div>
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-surface px-3 py-2.5 text-[13px] leading-6 text-muted"><span aria-hidden="true">ℹ️</span>{room.count < 2 ? 'محتاجين صاحب واحد على الأقل علشان الخصم يشتغل.' : room.next ? `لو دخل صاحب كمان الخصم يبقى ${formatMoney(room.next.off, lang)}.` : 'وصلتوا لأعلى خصم 🎯'}</p>

        <div className="mt-5 space-y-3">
          {invited && (acc
            ? <Button size="lg" full loading={busy} onClick={() => act('join')}>ادخل الغرفة ووفّر معاهم</Button>
            : <><Button to="/account" size="lg" full onClick={() => goLogin(`/room/${room.code}`)}>ادخل الغرفة ووفّر معاهم</Button><p className="text-center text-[12.5px] text-muted">حساب جوجل كفاية · ثانية واحدة</p></>)}
          {open && room.mine.joined && (
            <>
              <button type="button" onClick={share} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] text-base font-bold text-white shadow-sm transition active:scale-[.99]"><Share2 className="h-5 w-5" aria-hidden="true" />شارك الرابط على واتساب</button>
              <button type="button" onClick={copyLink} className="flex h-12 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 text-sm" dir="ltr"><span className="truncate text-muted">{link.replace(/^https?:\/\//, '')}</span><span className="inline-flex shrink-0 items-center gap-1.5 font-semibold" dir="rtl">نسخ الرابط<Link2 className="h-4 w-4" aria-hidden="true" /></span></button>
              {room.mine.host && room.count >= 2 && <Button size="lg" full variant="outline" loading={busy} onClick={() => act('close')}>كفاية كده، اقفل الغرفة</Button>}
              <p className="text-center text-[12.5px] text-muted">لما الغرفة تقفل بتاخد كوبونك هنا وفي حسابك. لو اتقفلت وانت لوحدك مفيش حاجة بتتخصم.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Room() {
  const { code } = useParams();
  return (
    <div className="min-h-dvh"><MarketHeader />
      <main className="container max-w-xl py-6 sm:py-10">{code ? <View code={code} /> : <Create />}</main>
    </div>
  );
}
