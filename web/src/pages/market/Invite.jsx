import { EmptyState } from '../../components/ui/States.jsx';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBuyer } from '../../lib/buyer.jsx';
import { Check, Copy, Share2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatMoney } from '../../lib/format.js';
import { useI18n } from '../../lib/i18n.jsx';
import { shareLink } from '../../lib/share.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import { useToast } from '../../components/ui/Toast.jsx';

const KEY = 'twist.invite.v1';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } };
const cleanPhone = (v) => String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '').replace(/^(\+?20|0020)(?=1\d{9}$)/, '0');
const goLogin = (code) => { try { sessionStorage.setItem('twist.after.login', `/invite?ref=${code}`); } catch { /* ok */ } };
const VT = (code) => `twist.invite.vt.${code}`;
const MSG = { visit_required: 'افتح رابط الدعوة تاني وجرّب', referral_off: 'الدعوات مش شغالة دلوقتي', phone_invalid: 'ضيف رقم موبايلك في حسابك الأول وجرّب تاني', unauthorized: 'سجّل دخول الأول', referral_self: 'مينفعش تدعو نفسك', referral_not_new: 'الهدية للعملاء الجدد بس', referral_code_invalid: 'كود الدعوة مش صحيح', rate_limited: 'حاولت كتير، جرّب بعد شوية' };
const errText = (e) => MSG[e?.code] || e?.message || 'حصل خطأ، جرّب تاني';

function Hero() {
  return (
    <picture className="-m-5 mb-4 block h-28 overflow-hidden sm:-m-6 sm:mb-5 sm:h-36">
      <source media="(min-width: 640px)" srcSet="/brand/invite-hero.webp" />
      <img src="/brand/invite-hero-sm.webp" alt="" width="640" height="272" decoding="async" className="block h-full w-full object-cover object-left" />
    </picture>
  );
}

function Copyable({ text }) {
  const toast = useToast();
  const [ok, setOk] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setOk(true); toast({ title: 'اتنسخ' }); setTimeout(() => setOk(false), 2000); } catch { /* shown on screen */ } };
  return <button type="button" onClick={copy} className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 font-mono text-base font-bold" dir="ltr">{text}{ok ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}</button>;
}

/** A friend arrived through an invite link: leave a number, get the gift coupon. */
function Friend({ code, cfg }) {
  const { lang } = useI18n();
  const acc = useBuyer()?.buyer; const hasAcc = !!acc; // signed in (Google is enough): the invite is saved on the account itself
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState(null);
  const [vt, setVt] = useState(null);
  useEffect(() => { // the visit is what proves the friend really opened the invite link
    let stored = null; try { stored = localStorage.getItem(VT(code)); } catch { /* private mode */ }
    api('/growth/referral/visit', { method: 'POST', body: { code, vt: stored || undefined } })
      .then((r) => { setVt(r.vt); try { localStorage.setItem(VT(code), r.vt); } catch { /* ok */ } })
      .catch(() => {});
  }, [code]);
  const go = async (e) => {
    e?.preventDefault?.(); setBusy(true); setErr('');
    try { const r = await api('/growth/referral/claim', { method: 'POST', body: { code, vt } }); if (r.code) { try { localStorage.setItem('twist.pending.coupon', r.code); localStorage.setItem('twist.pending.gift', String(r.value || 0)); } catch { /* ok */ } } setRes(r); } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-elevated p-5 sm:p-6">
      <Hero />
      {cfg?.inviteeValue > 0 ? (
        <div className="mt-1 text-center">
          <p className="text-sm font-semibold text-muted">صاحبك باعتلك هدية 🎁</p>
          <p className="my-1 font-display text-5xl font-extrabold text-brand">{formatMoney(cfg.inviteeValue, lang)}</p>
          <p className="font-display text-lg font-bold">خصم على أول طلب ليك من Twist</p>
          <p className="mt-1 text-[13px] text-muted">كل المحلات اللي حواليك في مكان واحد · الدفع عند الاستلام</p>
        </div>
      ) : <h1 className="mt-1 font-display text-2xl font-bold">صاحبك دعاك لـ Twist 🎁</h1>}
      {res && !res.code ? (
        <div className="mt-4 space-y-3">
          <p>اتسجّلت دعوة صاحبك ✅ اطلب أول طلب ليك{res.min ? ` (من ${formatMoney(res.min, lang)} فأكتر)` : ''} وأول ما تستلمه صاحبك بياخد هديته.</p>
          <p><Button to="/search">ابدأ التسوق</Button></p>
        </div>
      ) : res ? (
        <div className="mt-4 space-y-3">
          <p>🎉 هديتك جاهزة: خصم <b>{formatMoney(res.value, lang)}</b> على طلبك الأول{res.min ? ` (للطلبات من ${formatMoney(res.min, lang)})` : ''}. هتتطبّق لوحدها في السلة، ولو احتجته الكود هنا:</p>
          <Copyable text={res.code} />
          <p><Button to="/search">ابدأ التسوق</Button></p>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-muted">{cfg?.inviteeValue > 0 ? <>سجّل دخول وخد خصم {formatMoney(cfg.inviteeValue, lang)} على أول طلب{cfg?.inviteeMin ? ` (للطلبات من ${formatMoney(cfg.inviteeMin, lang)})` : ''}. للعملاء الجدد بس.</> : <>سجّل دخول عشان نسجّل إنك جيت من دعوة صاحبك. للعملاء الجدد بس.</>}</p>
          {err && <p role="alert" className="text-sm text-danger">{err}</p>}
          {hasAcc
            ? <Button onClick={go} loading={busy} disabled={!vt} size="lg" full>{cfg?.inviteeValue > 0 ? 'هات الهدية' : 'سجّل دعوتي'}</Button>
            : <><Button to="/account" size="lg" full onClick={() => goLogin(code)}>سجّل دخول وخد الهدية</Button><p className="text-center text-[12.5px] text-muted">بعد التسجيل هترجع هنا لوحدك وتاخد هديتك.</p></>}
        </div>
      )}
    </div>
  );
}

/** The inviter: gets a link (stable per number) and later sees the rewards earned. */
function Inviter({ cfg }) {
  const { lang } = useI18n();
  const toast = useToast();
  const [mine, setMine] = useState(read());
  const [err, setErr] = useState('');
  const [st, setSt] = useState(null);
  const acc = useBuyer()?.buyer; const accPhone = acc ? (acc.hasPhone ? cleanPhone(acc.phone) : 'account') : ''; // signed-in shopper: the account number is used, nothing to type
  useEffect(() => {
    if (mine || !accPhone) return;
    api('/growth/referral/join', { method: 'POST', body: {} }).then((r) => { save({ code: r.code, token: r.token }); setMine({ code: r.code, token: r.token }); }).catch((x) => setErr(errText(x)));
  }, [accPhone, mine]);
  useEffect(() => { if (mine?.token) api(`/growth/referral/status?token=${encodeURIComponent(mine.token)}`).then(setSt).catch(() => {}); }, [mine?.token]);
  const link = mine ? `${window.location.origin}/invite?ref=${mine.code}` : '';
  const share = async () => {
    const how = await shareLink({ title: 'هدية من Twist', text: cfg?.inviteeValue > 0 ? `🎁 باعتلك هدية ${formatMoney(cfg.inviteeValue, lang)} خصم على أول طلب ليك من Twist! كل المحلات اللي حواليك في مكان واحد والدفع عند الاستلام. افتح الرابط وخدها:` : '🎁 جرّب Twist: كل المحلات اللي حواليك في مكان واحد والدفع عند الاستلام. افتح الرابط:', url: link });
    if (how === 'copied') toast({ title: 'اتنسخ الرابط' });
  };
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-elevated p-5 sm:p-6">
      <Hero />
      <h1 className="mt-1 font-display text-2xl font-bold">{cfg?.inviteeValue > 0 ? 'ادعُ صاحبك وخدوا هدية' : 'ادعُ صاحبك وخد هدية'}</h1>
      <p className="mt-2 text-muted">{cfg?.inviteeValue > 0 ? `صاحبك بياخد ${formatMoney(cfg.inviteeValue, lang)} خصم على أول طلب، وانت` : 'ابعت الرابط لصاحبك، ولما يطلب أول طلب ويستلمه، انت'} بتاخد كوبون خصم {formatMoney(cfg?.inviterValue || 0, lang)} على طلبك الجاي.</p>
      <p className="mt-1 text-[13px] text-muted">الدعوة للعملاء الجدد بس{cfg?.inviteeMin ? `، وطلب صاحبك لازم يكون من ${formatMoney(cfg.inviteeMin, lang)} فأكتر` : ''}. الكوبون له صلاحية وبيتستخدم مرة واحدة.</p>
      {!mine ? (
        accPhone ? (
          <p className="mt-4 rounded-2xl bg-surface p-4 text-center text-sm text-muted" role="status">{err ? <span className="text-danger">{err}</span> : 'بنجهّز رابطك على حسابك…'}</p>
        ) : (
          <div className="mt-4 space-y-3">
            <Button to="/account" size="lg" full onClick={() => { try { sessionStorage.setItem('twist.after.login', '/invite'); } catch { /* ok */ } }}>سجّل دخول وخد رابطك</Button>
            <p className="text-center text-[12.5px] text-muted">رابطك بيتحفظ على حسابك، وكوبونات المكافأة بتوصلك فيه.</p>
          </div>
        )
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3"><Copyable text={link} /><Button icon={Share2} onClick={share}>ابعته لصاحبك</Button></div>
          {st && (
            <div className="rounded-2xl bg-surface p-4 text-sm">
              <p>فتحوا رابطك: <b>{st.opened}</b> · سجّلوا: <b>{st.joined}</b> · اتكافأت عن: <b>{st.rewarded}</b></p>
              {st.rewards.length > 0 && <div className="mt-2 space-y-1.5"><p className="text-muted">كوبونات مكافأتك (خصم {formatMoney(st.inviterValue, lang)}{st.inviterMin ? ` للطلبات من ${formatMoney(st.inviterMin, lang)}` : ''}):</p><div className="flex flex-wrap gap-2">{st.rewards.map((c) => <Copyable key={c} text={c} />)}</div></div>}
              {st.milestoneCount > 0 && st.milestoneValue > 0 && <p className="mt-2 text-[13px]">وكل <b>{st.milestoneCount}</b> دعوات ناجحة بتاخد كوبون إضافي {formatMoney(st.milestoneValue, lang)} 🎉 (دعواتك الناجحة: {st.rewarded})</p>}
              {st.joined > st.rewarded && <p className="mt-2 text-[13px] text-muted">المكافأة بتوصلك أول ما صاحبك يستلم طلبه.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Invite() {
  const [sp] = useSearchParams();
  const ref = (sp.get('ref') || '').trim();
  const [cfg, setCfg] = useState(undefined);
  useEffect(() => { api('/growth/config').then((r) => setCfg(r.referral || { on: false })).catch(() => setCfg({ on: false })); }, []);
  return (
    <div className="min-h-dvh"><MarketHeader />
      <main className="container max-w-xl py-8 sm:py-12">
        {cfg === undefined ? <p className="text-muted">لحظة...</p> : !cfg.on ? <EmptyState art="coupon" title="الدعوات مش شغالة دلوقتي" body="هترجع قريب. لحد ما ترجع، شوف عروض المحلات." action={<Button to="/search">اكتشف المنتجات</Button>} /> : ref ? <Friend code={ref} cfg={cfg} /> : <Inviter cfg={cfg} />}
      </main>
    </div>
  );
}
