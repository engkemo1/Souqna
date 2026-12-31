import AppReleasePanel from './AppReleasePanel.jsx';
import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, Download, DatabaseBackup, Sparkles, Search, Plus, Trash2, HardDrive, Database, Cloud } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { PageHeader, Panel } from '../../components/dash/Kit.jsx';
import { Switch, Input, Textarea, Select } from '../../components/ui/Field.jsx';
import { ErrorState } from '../../components/ui/States.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useAdminApi, adminApi, adminUpload, adminKey, adminSession, fmtDateTime, fmtMoney } from './adminApi.js';
import { useSearchParams } from 'react-router-dom';
import CashierTools from './CashierTools.jsx';

const uptime = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return [d && `${d} يوم`, h && `${h} ساعة`, `${m} دقيقة`].filter(Boolean).join(' ') ; };

function VisualPanel() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/visual');
  const { data: dem, reload: reloadDem } = useAdminApi('/visual/demand');
  const { data: fb } = useAdminApi('/visual/feedback');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  if (data && !f) setF({ enabled: data.enabled, model: data.model, dailyFree: String(data.dailyFree), minSimilarity: String(data.minSimilarity) });
  if (!data || !f) return <Panel title="البحث بالصورة"><Skeleton className="h-40 w-full" /></Panel>;
  const dirty = f.enabled !== data.enabled || f.model !== data.model || Number(f.dailyFree) !== data.dailyFree || Number(f.minSimilarity) !== data.minSimilarity;
  const save = async () => {
    setBusy(true);
    try { await adminApi('/visual', { method: 'PUT', body: { enabled: f.enabled, model: f.model, dailyFree: Number(f.dailyFree) || 0, minSimilarity: Number(f.minSimilarity) || 0 } }); toast({ title: 'اتحفظ' }); setF(null); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const idx = data.indexed || {};
  const P = data.providers || {};
  const jinaReady = Boolean(P.jina?.configured);
  const clipReady = P.clip?.available !== false;
  const clipIndexed = Object.entries(idx).filter(([k]) => k.startsWith('clip:')).reduce((n, [, v]) => n + v, 0);
  const OPTS = [
    ['clip', 'رؤية حاسوبية مجانية (CLIP) — الأفضل', 'مجاني بالكامل ومن غير مفتاح API. بيفهم نوع القطعة (قميص/بنطلون/جزمة…)، بيكتشف كذا قطعة في صورة اللبس الكاملة، وبيتعلم من منتجات بنها نفسها. بيشتغل على سيرفرنا والصور مش بتخرج برّه. محتاج حوالي 400MB رام، ولو ماقدرش يتحمّل بيرجع للألوان أوتوماتيك.', clipReady],
    ['color', 'مقارنة الألوان والشكل', 'مجاني وبيخلي الصور داخل سيرفر بنها. مناسب للألوان والتشابه العام، لكنه مش بيفهم نوع القطعة بدقة.', true],
    ['jina', 'فهم بصري ذكي (Jina)', 'يقارن الصورة بمعناها البصري، وده الاختيار الأفضل لتقليل نتائج الملابس غير المشابهة. يحتاج مفتاح Jina.', jinaReady],
  ];
  const Opt = ({ id, title, body, available }) => {
    return (
      <button type="button" disabled={!available} onClick={() => setF({ ...f, model: id, minSimilarity: String(data.minSimilarityByModel?.[id] ?? f.minSimilarity) })} aria-pressed={f.model === id}
        className={`rounded-xl border p-3 text-start transition disabled:cursor-not-allowed disabled:opacity-60 ${f.model === id ? 'border-fg bg-secondary' : 'border-line-strong hover:border-fg'}`}>
        <p className="font-semibold">{title}</p><p className="mt-0.5 text-[12.5px] text-muted">{body}</p>
        {id === 'clip' && !available && <p className="mt-1.5 text-[12px] font-medium text-sale">النموذج مش قادر يتحمّل دلوقتي ({P.clip?.error}) — البحث شغال بمقارنة الألوان لحد ما يتصلح.</p>}
        {id === 'jina' && !available && <p className="mt-1.5 text-[12px] font-medium text-sale">أضف <span dir="ltr">JINA_API_KEY</span> في ملف <span dir="ltr">.env</span> على السيرفر لتفعيل الاختيار.</p>}
      </button>
    );
  };
  return (
    <Panel title="البحث بالصورة" subtitle="«صوّرها ولاقيها في بنها»" className="lg:col-span-2">
      <div className="space-y-4">
        <Switch checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} label="تفعيل البحث بالصورة للزباين" description="لو اتقفل، الزرار بيختفي من الموقع والبحث بيتوقف." />
        <div>
          <p className="mb-2 text-sm font-medium">نوع التحليل</p>
          <div className="grid gap-2 sm:grid-cols-2">{OPTS.map(([id, title, body, available]) => <Opt key={id} id={id} title={title} body={body} available={available} />)}</div>
          <p className="mt-2 text-[12.5px] text-muted">اختيار Jina يرسل صور المنتجات وصور البحث إلى خدمة Jina لتحليلها، وتُعاد فهرسة صور المنتجات على دفعات في الخلفية. لن يتم إرسال الصور عند اختيار مقارنة الألوان. راجع سياسة الخصوصية قبل تشغيل الخدمة.</p>
        </div>
        <label className="block max-w-xs"><span className="mb-1.5 block text-sm font-medium">أقل درجة تشابه لقبول النتيجة</span>
          <Input type="number" dir="ltr" min={0} max={100} step={1} value={f.minSimilarity} onChange={(e) => setF({ ...f, minSimilarity: e.target.value })} className="text-start" />
          <span className="mt-1 block text-[12px] text-muted">دي درجة مقارنة فنية وليست نسبة دقة مضمونة. رفعها يقلل النتائج الضعيفة؛ لو مفيش منتج يعدّيها منعرضش حاجة، ونعرض للعميل زر «نجيبهالك من برّه». لمعايرتها على منتجاتك الحقيقية شغّل على السيرفر: npm run train:visual -w server</span></label>
        <label className="block max-w-xs"><span className="mb-1.5 block text-sm font-medium">عمليات بحث مجانية لكل زائر في اليوم</span>
          <Input type="number" dir="ltr" min={0} max={1000} value={f.dailyFree} onChange={(e) => setF({ ...f, dailyFree: e.target.value })} className="text-start" />
          <span className="mt-1 block text-[12px] text-muted">0 = من غير حد. ده الأساس لو حبينا نعمل باقة مدفوعة بعدين.</span></label>
        <div className="flex flex-wrap items-center gap-3"><Button onClick={save} loading={busy} disabled={!dirty || !Number.isFinite(Number(f.minSimilarity)) || Number(f.minSimilarity) < 0 || Number(f.minSimilarity) > 100}>حفظ</Button>{dirty && <span className="text-[13px] text-muted">في تغييرات لسه ما اتحفظتش</span>}</div>
        <dl className="grid gap-2 border-t border-line pt-4 text-sm sm:grid-cols-2">
          {[['مفهرس بالرؤية الحاسوبية (CLIP)', clipIndexed], ['مفهرس بمقارنة الألوان', idx['color-v1'] || 0], ['مفهرس بالتحليل الذكي', idx['jina-embeddings-v5-omni-nano'] || 0], ['منتجات تنتظر الفهرسة', data.pending || 0], ['إجمالي المنتجات النشطة', data.total],
            ['حالة مفتاح Jina', jinaReady ? 'متصل' : 'غير مضاف']].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="font-medium" dir="auto">{v}</dd></div>
          ))}
        </dl>
        {fb && (
          <div className="border-t border-line pt-4">
            <p className="text-sm font-semibold">زباين قالوا «مش شبه» (آخر 30 يوم): {fb.total}</p>
            <p className="mt-1 text-[12.5px] text-muted">المنتجات اللي ظهرت في نتايج البحث بالصورة واتعلّم عليها إنها مش مناسبة. لو منتج تكرر هنا، غالباً صورته أو تصنيفه محتاج مراجعة.</p>
            {fb.items.length ? (
              <ul className="mt-2 divide-y divide-line text-sm">
                {fb.items.map((x) => <li key={x.id} className="flex justify-between gap-3 py-1.5"><span>{x.name_ar} <span className="text-muted">· {x.store_name}</span></span><span className="shrink-0 text-muted">{x.votes} صوت</span></li>)}
              </ul>
            ) : <p className="mt-2 text-[12.5px] text-muted">لسه مفيش ملاحظات.</p>}
          </div>
        )}
        {dem && (
          <div className="border-t border-line pt-4">
            <Switch checked={dem.ownersEnabled} onChange={async (v) => { try { await adminApi('/visual/demand/owners', { method: 'PUT', body: { enabled: v } }); toast({ title: v ? 'التقرير ظاهر لأصحاب المحلات' : 'التقرير مقفول عن أصحاب المحلات' }); reloadDem(); } catch (x) { toast({ tone: 'error', title: x.message }); } }} label="إظهار «الناس بتدوّر على إيه؟» لأصحاب المحلات" description="لما تفعّله بيظهر لكل صاحب محل كارت في لوحته وسطر في تقريره الأسبوعي بالقطع اللي الزباين بيدوّروا عليها ومش لاقينها. وهو دايمًا ظاهر لك هنا في الأدمن." />
            <p className="mt-4 text-sm font-semibold">الأكثر طلبًا ومش موجود (آخر {dem.totals.days} يوم)</p>
            <p className="mt-1 text-[12.5px] text-muted">{dem.totals.pieces} قطعة اتبحث عنها بالصورة من {dem.totals.people} زائر — اتلاقى ليها نتيجة: {dem.totals.found}، ماتلاقاش: {dem.totals.missed}، وطلبات «نوفرهالك» اللي جت من البحث بالصورة: {dem.totals.requests}.</p>
            {dem.items.length ? (
              <ul className="mt-2 divide-y divide-line text-sm">
                {dem.items.map((x) => <li key={`${x.family}-${x.color}`} className="flex justify-between gap-3 py-1.5"><span>{x.label}{x.colorLabel ? ` · ${x.colorLabel.ar}` : ''}</span><span className="text-muted">{x.people} زائر · {x.searches} بحث</span></li>)}
              </ul>
            ) : <p className="mt-2 text-[12.5px] text-muted">لسه مفيش بيانات كفاية.</p>}
          </div>
        )}
      </div>
    </Panel>
  );
}

/** How much of Gemini's free daily limit is used (product photo checks + Moda). Google does not report what is left, so we count. */
function GeminiUsagePanel() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/ai-usage');
  const [limit, setLimit] = useState(null);
  const [busy, setBusy] = useState(false);
  const g = data?.gemini;
  if (!g) return <Panel title="Gemini — الحد اليومي"><Skeleton className="h-28 w-full" /></Panel>;
  const shown = limit ?? String(g.limit || '');
  const t = g.today;
  const pct = g.limit ? Math.min(100, Math.round((t.total / g.limit) * 100)) : null;
  const at = (iso) => (iso ? new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '—');
  const near = pct != null && pct >= 80;
  const save = async () => {
    setBusy(true);
    try { await adminApi('/ai-usage', { method: 'PUT', body: { geminiDailyLimit: Number(shown) || 0 } }); toast({ title: 'اتحفظ' }); setLimit(null); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  return (
    <Panel title="Gemini — الحد اليومي" subtitle="فحص صور المنتجات قبل تغيير الخلفية + المساعد الذكي">
      {!g.configured ? <p className="text-sm text-muted">Gemini مش متوصل (محتاج <span dir="ltr">GEMINI_API_KEY</span> في ملف .env على السيرفر).</p> : (
        <div className="space-y-4">
          <div className={'rounded-xl px-3 py-2.5 text-sm font-medium ' + (g.stopped ? 'bg-sale/10 text-sale' : near ? 'bg-amber-100 text-amber-900' : 'bg-success/10 text-success')}>
            {g.stopped ? `الحد خلص النهارده. بيرجع ${at(g.resetsAt)}. لحد ما يرجع: لو Claude متوصل بيراجع هو؛ لو لأ، صور اللوحة بتتقص بالفحص المحلي وصاحب المحل شايفها قبل الحفظ، وتصليح الصور القديمة بيستنى.` : near ? `قرّب يخلص — بيتجدد ${at(g.resetsAt)}` : `شغال — بيتجدد ${at(g.resetsAt)}`}
          </div>
          <div>
            <div className="flex items-end justify-between gap-2"><span className="text-sm text-muted">النهارده</span><span className="text-2xl font-bold tabular-nums">{t.total}{g.limit ? <span className="text-base font-medium text-muted"> / {g.limit}</span> : null}</span></div>
            {pct != null && <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-fg/10"><div className={'h-full rounded-full ' + (g.stopped || pct >= 95 ? 'bg-sale' : near ? 'bg-amber-500' : 'bg-success')} style={{ width: `${pct}%` }} /></div>}
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
              <div className="rounded-lg bg-secondary/60 px-3 py-2"><dt className="text-muted">فحص صور</dt><dd className="font-semibold tabular-nums">{t.kinds.photo_check || 0}</dd></div>
              <div className="rounded-lg bg-secondary/60 px-3 py-2"><dt className="text-muted">المساعد الذكي</dt><dd className="font-semibold tabular-nums">{t.kinds.moda || 0}</dd></div>
              <div className="rounded-lg bg-secondary/60 px-3 py-2"><dt className="text-muted">اترفض عشان الحد</dt><dd className="font-semibold tabular-nums">{t.limited}</dd></div>
              <div className="rounded-lg bg-secondary/60 px-3 py-2"><dt className="text-muted">أخطاء تانية</dt><dd className="font-semibold tabular-nums">{t.failed}</dd></div>
            </dl>
          </div>
          {g.history.length > 1 && (
            <div><p className="mb-1.5 text-sm font-medium">آخر 7 أيام</p>
              <ul className="space-y-1 text-[13px]">{g.history.map((d) => <li key={d.day} className="flex justify-between gap-3"><span className="text-muted" dir="ltr">{d.day}</span><span className="tabular-nums">{d.total}{d.limited ? <span className="text-sale"> · وقف {d.limited}</span> : null}</span></li>)}</ul>
            </div>)}
          <label className="block max-w-xs"><span className="mb-1.5 block text-sm font-medium">الحد اليومي بتاعك</span>
            <Input type="number" dir="ltr" min={0} value={shown} onChange={(e) => setLimit(e.target.value)} placeholder="مثلاً 500" className="text-start" />
            <span className="mt-1 block text-[12px] text-muted">جوجل مش بيقول للبرنامج فاضل قد إيه، فاكتب الرقم من Google AI Studio (Rate limits ← عمود RPD في صف الموديل المكتوب تحت «فحص الصور»). 0 = من غير شريط.</span></label>
          {(g.models.photo_check || g.models.moda) && <p className="text-[12px] text-muted">الموديل اللي شغال: {g.models.photo_check && <>فحص الصور <span dir="ltr" className="font-medium text-fg">{g.models.photo_check}</span></>}{g.models.photo_check && g.models.moda ? ' · ' : ''}{g.models.moda && <>المساعد <span dir="ltr" className="font-medium text-fg">{g.models.moda}</span></>}</p>}
          <Button onClick={save} loading={busy} disabled={shown === String(g.limit || '')}>حفظ</Button>
          {g.lastError && <p className="rounded-xl bg-fg/[0.04] px-3 py-2 text-[12px] text-muted" dir="ltr">{g.lastError}</p>}
        </div>)}
    </Panel>
  );
}

/** Step-by-step help for running the Twist cashier in a shop, to read or to explain to a store owner. */
function CashierGuidePanel() {
  const steps = [
    ['1. تفعيل الكاشير للمحل', [
      'شغّل «مفتاح الكاشير العام» فوق (مرة واحدة للمنصة كلها).',
      'في لستة المحلات تحت: اختار «كاشير Twist» للمحل، والحالة «مفعّل»، وحدد لحد إمتى الاشتراك، واحفظ.',
      'لما الاشتراك يخلص المحل بياخد أيام سماح، وبعدها الكاشير بيقف لوحده وبياناته محفوظة لحد ما تجدد.',
    ]],
    ['2. فتح الكاشير', [
      'صاحب المحل يسجّل دخول من نفس حساب لوحة المحل، ويفتح twistegy.com/pos على الكمبيوتر أو التابلت.',
      'أول مرة لازم يكون فيه نت (بيحمّل المنتجات). بعدها يشتغل من غير نت، والفواتير تتبعت لوحدها لما النت يرجع.',
      'يقدر يثبّته كتطبيق: من المتصفح «تثبيت» أو «إضافة للشاشة الرئيسية».',
      'كل يوم: «الوردية» ← افتح بالنقدية اللي في الدرج، وفي آخر اليوم اقفل وعدّ النقدية.',
    ]],
    ['3. قارئ باركود USB أو Bluetooth', [
      'ركّب القارئ في الكمبيوتر وخلاص: أي كود يتقري بيتضاف للسلة على طول (مش محتاج تدوس في خانة البحث).',
      'لو القارئ Bluetooth، اعمله Pair من إعدادات الجهاز الأول.',
    ]],
    ['4. كاميرا نفس الجهاز (موبايل أو تابلت شغال عليه الكاشير)', [
      'زرار «مسح بالكاميرا» ← اسمح بالكاميرا ← وجّهها للباركود.',
    ]],
    ['5. الموبايل كقارئ باركود للكمبيوتر', [
      'على الكمبيوتر في الكاشير: زرار «موبايل كقارئ» ← «اعمل كود الربط» ← هيظهر QR.',
      'افتح كاميرا الموبايل ووجّهها للـ QR، وافتح اللينك. مش محتاج تسجيل دخول ولا تطبيق على الموبايل.',
      'اسمح للصفحة تستخدم الكاميرا، وامسح: الصنف ينزل في السلة على الكمبيوتر، والموبايل يصفّر ويكتب اسم الصنف (أو إن الكود مش متسجل).',
      'الزرار على الكمبيوتر بيبقى أخضر «الموبايل متوصل» طول ما الصفحة مفتوحة على الموبايل.',
      'الربط بيفضل شغال 30 يوم. لو الموبايل ضاع أو اتغيّر: «موبايل كقارئ» ← «فك الربط» واعمل كود جديد.',
      'لازم الموبايل والكمبيوتر يكون عليهم نت (الطريقة دي بس اللي محتاجة نت). على iPhone افتح اللينك في Safari.',
      'لو الكمبيوتر فاتح شاشة (الدفع مثلاً) الموبايل بيقول «قفلها الأول» عشان محدش يغيّر الفاتورة وهي بتتدفع.',
    ]],
    ['6. مشاكل شائعة', [
      '«فواتير مستنية»: النت فاصل، هتتبعت لوحدها. «مرفوضة»: افتحها واقرا السبب، وجرّب «إعادة المحاولة».',
      'الكاميرا مش بتفتح: اسمح بالكاميرا من إعدادات المتصفح للموقع، أو اعمل Reload للصفحة بعد أي تحديث.',
      'الباركود مش متسجل: الكاشير بيعرض «أضف الصنف بنفس الكود» من نفس الشاشة.',
    ]],
  ];
  return (
    <Panel title="دليل الكاشير خطوة بخطوة" subtitle="للتشغيل في المحل، أو عشان تشرحه لصاحب المحل" className="lg:col-span-2">
      <div className="space-y-2">
        {steps.map(([title, lines], i) => (
          <details key={title} open={i === 4} className="rounded-xl border border-line-strong p-3">
            <summary className="cursor-pointer font-semibold">{title}</summary>
            <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-muted">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
          </details>
        ))}
      </div>
    </Panel>
  );
}

/** Products added by WhatsApp: switch the feature on/off, set the monthly cap (the default and per store), and see who is using it. */
function WaProductsPanel() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/whatsapp/quota');
  const [def, setDef] = useState(null);
  const [pick, setPick] = useState('');
  const [lim, setLim] = useState('');
  const [msg, setMsg] = useState({});
  const [bot, setBot] = useState(null);
  const [price, setPrice] = useState(null);
  const save = async (body, okText) => {
    try { await adminApi('/whatsapp/quota', { method: 'PUT', body }); toast({ title: okText || 'اتحفظ' }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); }
  };
  if (!data) return <Panel title="إضافة المنتجات بواتساب"><Skeleton className="h-32 w-full" /></Panel>;
  const shownDef = def ?? String(data.default);
  return (
    <Panel title="إضافة المنتجات بواتساب">
      <div className="space-y-5">
        <p className="text-xs text-fg-muted">كل منتج بيتضاف بواتساب بيكلّفنا حوالي رسالتين. الحد الشهري بيحمي الفاتورة، ولو محل عايز أكتر زوّد حده بعد الاشتراك. المحل دايمًا يقدر يضيف من لوحة التحكم بدون حد.</p>
        <Switch checked={data.enabled} onChange={(v) => save({ enabled: v }, v ? 'الميزة اتفعّلت لكل المحلات' : 'الميزة اتقفلت لكل المحلات')} label="تفعيل الإضافة بواتساب" description="لو قفلتها، أي صاحب محل يبعت صورة هيجيله رد إن الخدمة موقوفة، ومفيش منتج بيتحط." />
        <div className="flex flex-wrap items-end gap-2">
          <label className="block"><span className="mb-1.5 block text-sm font-medium">سعر الاشتراك الشهري (نص يظهر للمحلات، اختياري)</span><Input placeholder="مثلاً 49 ج.م/شهر" maxLength={40} value={price ?? data.planPrice} onChange={(e) => setPrice(e.target.value)} className="w-56" /></label>
          <button type="button" onClick={async () => { await save({ planPrice: price ?? data.planPrice }, 'اتحفظ السعر'); setPrice(null); }} className="rounded-full bg-btn px-5 py-2 text-sm font-bold text-on-btn">حفظ السعر</button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block"><span className="mb-1.5 block text-sm font-medium">رقم واتساب الأعمال اللي أصحاب المحلات بيبعتوله الصور</span><Input dir="ltr" inputMode="tel" placeholder="2010xxxxxxxx" value={bot ?? data.botNumber} onChange={(e) => setBot(e.target.value.replace(/[^\d+ ]/g, ''))} className="w-56 text-start" /></label>
          <button type="button" onClick={async () => { await save({ botNumber: bot ?? data.botNumber }, 'اتحفظ الرقم'); setBot(null); }} className="rounded-full bg-btn px-5 py-2 text-sm font-bold text-on-btn">حفظ الرقم</button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block"><span className="mb-1.5 block text-sm font-medium">الحد الشهري الافتراضي لكل محل (قطعة)</span><Input dir="ltr" inputMode="numeric" value={shownDef} onChange={(e) => setDef(e.target.value.replace(/\D/g, ''))} className="w-32 text-start" /></label>
          <button type="button" onClick={() => { save({ default: Number(shownDef) || 0 }); setDef(null); }} className="rounded-full bg-btn px-5 py-2 text-sm font-bold text-on-btn">حفظ</button>
        </div>
        <div className="space-y-3 rounded-xl border border-line p-3">
          <div className="text-sm font-semibold">الرسايل اللي بتتبعت لصاحب المحل</div>
          <label className="block"><span className="mb-1.5 block text-xs text-fg-muted">لما يوصل للحد الشهري (اكتب {'{limit}'} عشان يتحط رقم الحد). سيبها فاضية للنص الافتراضي.</span>
            <Textarea rows={3} value={msg.limit ?? data.messages.limit} placeholder={data.defaults.limit} onChange={(e) => setMsg({ ...msg, limit: e.target.value })} /></label>
          <label className="block"><span className="mb-1.5 block text-xs text-fg-muted">الرد بعد ما يضغط «عايز أزوّد الحد». سيبها فاضية للنص الافتراضي.</span>
            <Textarea rows={2} value={msg.upg ?? data.messages.upg} placeholder={data.defaults.upg} onChange={(e) => setMsg({ ...msg, upg: e.target.value })} /></label>
          <label className="block"><span className="mb-1.5 block text-xs text-fg-muted">لما الميزة تكون موقوفة (عامة أو للمحل ده). سيبها فاضية للنص الافتراضي.</span>
            <Textarea rows={3} value={msg.off ?? data.messages.off} placeholder={data.defaults.off} onChange={(e) => setMsg({ ...msg, off: e.target.value })} /></label>
          <button type="button" disabled={msg.limit === undefined && msg.off === undefined && msg.upg === undefined} onClick={async () => { await save({ message: msg }, 'اتحفظت الرسايل'); setMsg({}); }} className="rounded-full bg-btn px-5 py-2 text-sm font-bold text-on-btn disabled:opacity-40">حفظ الرسايل</button>
        </div>
        <div className="space-y-2 rounded-xl border border-line p-3">
          <div className="text-sm font-semibold">تعديل محل بعينه (اشتراك أو إيقاف)</div>
          <div className="flex flex-wrap items-end gap-2">
            <select value={pick} onChange={(e) => { setPick(e.target.value); const s = data.stores.find((x) => String(x.id) === e.target.value); setLim(s ? String(s.limit) : ''); }} className="h-10 min-w-[12rem] rounded-xl border border-line-strong bg-elevated px-3 text-sm">
              <option value="">اختار المحل</option>
              {data.all.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <Input dir="ltr" inputMode="numeric" placeholder="الحد" value={lim} onChange={(e) => setLim(e.target.value.replace(/\D/g, ''))} className="w-28 text-start" />
            <button type="button" disabled={!pick || lim === ''} onClick={() => save({ store_id: Number(pick), limit: Number(lim) }, 'اتحفظ حد المحل')} className="rounded-full bg-btn px-4 py-2 text-sm font-bold text-on-btn disabled:opacity-40">حفظ حد المحل</button>
            <button type="button" disabled={!pick} onClick={() => { save({ store_id: Number(pick), limit: null }, 'رجع للحد الافتراضي'); setLim(''); }} className="rounded-full border border-line-strong px-4 py-2 text-sm font-semibold disabled:opacity-40">رجّعه للافتراضي</button>
          </div>
        </div>
        {data.stores.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-4 text-sm text-fg-muted">لسه مفيش محل استخدم الإضافة بواتساب.</p>
        ) : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-xs text-fg-muted"><th className="py-1 text-start">المحل</th><th className="text-start">الشهر ده</th><th className="text-start">الحد</th><th className="text-start">مفعّل</th></tr></thead>
            <tbody>{data.stores.map((s) => (
              <tr key={s.id} className="border-t border-line">
                <td className="py-1.5">{s.name}{s.requested ? <span className="ms-2 rounded-full bg-brand/10 px-2 py-0.5 text-xs font-bold text-brand">طلب زيادة</span> : null}</td>
                <td className={s.used >= s.limit ? 'font-bold text-danger' : ''}>{s.used}</td>
                <td>{s.limit}{s.custom ? ' ✱' : ''}</td>
                <td><Switch checked={s.enabled} onChange={(v) => save({ store_id: s.id, store_enabled: v }, v ? 'اتفعّل للمحل' : 'اتوقف للمحل')} label="" /></td>
              </tr>))}</tbody></table>
            <p className="mt-1 text-xs text-fg-muted">✱ حد مخصص للمحل ده.</p></div>
        )}
      </div>
    </Panel>
  );
}

const WA_CAT_LABEL = { utility: 'خدمية (تحديثات الطلبات)', authentication: 'كود دخول', marketing: 'تسويقية', service: 'ردود خلال 24 ساعة (مجانية)', unknown: 'غير محددة' };

/** What WhatsApp messages cost: counts come from Meta's delivery receipts, the price per message is typed in from the Meta invoice. */
function WaCostPanel() {
  const toast = useToast();
  const [days, setDays] = useState('30');
  const { data, reload } = useAdminApi(`/whatsapp/usage?days=${days}`);
  const [rates, setRates] = useState(null);
  const [busy, setBusy] = useState(false);
  if (data && !rates) setRates({ utility: String(data.rates.utility || ''), authentication: String(data.rates.authentication || ''), marketing: String(data.rates.marketing || ''), service: String(data.rates.service || ''), fx: String(data.rates.fx || '') });
  if (!data || !rates) return <Panel title="تكلفة رسائل واتساب"><Skeleton className="h-32 w-full" /></Panel>;
  const saveRates = async () => {
    setBusy(true);
    try {
      const body = {}; for (const k of Object.keys(rates)) body[k] = Number(rates[k]) || 0;
      await adminApi('/whatsapp/rates', { method: 'PUT', body });
      toast({ title: 'اتحفظت الأسعار' }); reload();
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const t = data.totals;
  const rateField = (k, label) => (
    <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><Input dir="ltr" inputMode="decimal" placeholder="0.0000" value={rates[k]} onChange={(e) => setRates({ ...rates, [k]: e.target.value.replace(/[^0-9.]/g, '') })} className="text-start" /></label>
  );
  return (
    <Panel title="تكلفة رسائل واتساب">
      <div className="space-y-4">
        <p className="text-xs text-fg-muted">الأعداد جاية من إشعارات التسليم اللي ميتا بتبعتها للموقع (لازم الـwebhook يكون شغال ومشترك في messages). السعر بتاخده من فاتورة ميتا أو صفحة الأسعار وتكتبه تحت، لأنه بيتغير.</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {['7', '30', '90'].map((d) => (
            <button key={d} type="button" onClick={() => { setDays(d); }} className={`rounded-full border px-3 py-1 font-semibold ${days === d ? 'border-fg bg-fg text-bg' : 'border-line-strong'}`}>آخر {d} يوم</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line p-3"><div className="text-xs text-fg-muted">كل الرسائل</div><div className="text-xl font-bold">{t.messages}</div></div>
          <div className="rounded-xl border border-line p-3"><div className="text-xs text-fg-muted">المحسوبة (مدفوعة)</div><div className="text-xl font-bold">{t.billable}</div></div>
          <div className="rounded-xl border border-line p-3"><div className="text-xs text-fg-muted">التكلفة بالدولار</div><div className="text-xl font-bold" dir="ltr">${t.usd}</div></div>
          <div className="rounded-xl border border-line p-3"><div className="text-xs text-fg-muted">بالجنيه</div><div className="text-xl font-bold">{t.egp == null ? 'حط سعر الدولار' : fmtMoney(t.egp)}</div></div>
        </div>
        {data.byCategory.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-4 text-sm text-fg-muted">لسه مفيش رسائل مسجّلة. بعد ما الـwebhook يشتغل وتتبعت رسائل، الأعداد هتظهر هنا.</p>
        ) : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-start text-xs text-fg-muted"><th className="py-1 text-start">النوع</th><th className="text-start">العدد</th><th className="text-start">المحسوب</th><th className="text-start">فشل</th><th className="text-start">التكلفة $</th></tr></thead>
            <tbody>{data.byCategory.map((r) => (<tr key={r.category} className="border-t border-line"><td className="py-1.5">{WA_CAT_LABEL[r.category] || r.category}</td><td>{r.total}</td><td>{r.billable}</td><td>{r.failed}</td><td dir="ltr" className="text-start">{r.usd}</td></tr>))}</tbody></table></div>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {rateField('utility', 'سعر الرسالة الخدمية $')}
          {rateField('authentication', 'سعر كود الدخول $')}
          {rateField('marketing', 'سعر التسويقية $')}
          {rateField('service', 'سعر ردود الـ24 ساعة $')}
          {rateField('fx', 'سعر الدولار بالجنيه')}
        </div>
        <button type="button" disabled={busy} onClick={saveRates} className="rounded-full bg-btn px-5 py-2 text-sm font-bold text-on-btn disabled:opacity-50">حفظ الأسعار</button>
      </div>
    </Panel>
  );
}

function WhatsAppPanel() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/whatsapp');
  const [f, setF] = useState(null);
  const [testTo, setTestTo] = useState('');
  const [testTpl, setTestTpl] = useState('');
  const [testVars, setTestVars] = useState('4');
  const [testOrder, setTestOrder] = useState('');
  const [busy, setBusy] = useState(false);
  if (data && !f) setF({ token: '', phoneId: data.phoneId || '', template: data.template || '', customerTemplate: data.customerTemplate || '', ownerBtnTemplate: data.ownerBtnTemplate || '', customerBtnTemplate: data.customerBtnTemplate || '', authTemplate: data.authTemplate || '', lang: data.lang || 'ar' });
  if (!data || !f) return <Panel title="واتساب (Meta)"><Skeleton className="h-40 w-full" /></Panel>;
  const save = async () => {
    setBusy(true);
    try { await adminApi('/whatsapp', { method: 'PUT', body: f }); toast({ title: 'اتحفظ' }); setF(null); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const test = async () => {
    setBusy(true);
    try { await adminApi('/whatsapp/test', { method: 'POST', body: { to: testTo, template: testTpl.trim(), vars: Number(testVars) || 0 } }); toast({ title: 'اتبعتت رسالة تجربة، شوف الواتساب' }); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const testOrderSend = async (kind) => {
    setBusy(true);
    try { const r = await adminApi('/whatsapp/test-order', { method: 'POST', body: { order: testOrder.trim(), to: testTo, kind } }); toast({ title: `اتبعتت رسالة الأوردر ${r.order || ''} على رقمك` }); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const fld = (k, label, hint, ltr = true) => (
    <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><Input dir={ltr ? 'ltr' : undefined} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="text-start" />{hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}</label>
  );
  return (
    <Panel title="واتساب (Meta)" subtitle={data.configured ? 'متوصل ✓ — رسايل الأوردرات بتتبعت من رقمك' : 'مش متوصل: حط التوكن و Phone ID'} className="lg:col-span-2">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {fld('phoneId', 'Phone Number ID', 'من Meta → WhatsApp → API Setup (أرقام بس، مش رقم التليفون نفسه)')}
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Access Token {data.tokenSet && <span className="text-xs text-muted">(محفوظ {data.tokenHint} — سيبه فاضي لو مش هتغيره)</span>}</span><Input dir="ltr" type="password" autoComplete="off" value={f.token} onChange={(e) => setF({ ...f, token: e.target.value })} className="text-start" /></label>
          {fld('template', 'قالب «أوردر جديد» لصاحب المحل', 'يوصل لصاحب المحل عشان يدخل يأكد الطلب من لوحته')}
          {fld('customerTemplate', 'قالب العميل (استلام الطلب وتحديثاته)', '4 متغيرات: الاسم، رقم الطلب، النص، رابط التتبع')}
          {fld('ownerBtnTemplate', 'قالب صاحب المحل بالأزرار (اختياري)', 'لو اتحط، بيتبعت بدل القالب العادي ومعاه أزرار: تأكيد / مش هقدر / إزاي أأكد / افتح الطلب')}
          {fld('customerBtnTemplate', 'قالب العميل بالأسئلة الجاهزة (اختياري)', 'أزرار: فين طلبي / تغيير العنوان / إلغاء / كلّم المحل')}
          {fld('authTemplate', 'قالب كود الدخول (اختياري)', 'اسم قالب التوثيق (twist_login_code). لما يتحط، الدخول بكود واتساب بيشتغل، والحجز بيتطلب تأكيد الرقم بالكود')}
          {fld('lang', 'لغة القوالب', 'ar')}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <button type="button" disabled={busy} onClick={save} className="rounded-full bg-btn px-5 py-2 text-sm font-bold text-on-btn disabled:opacity-50">حفظ</button>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">تجربة إرسال</span><Input dir="ltr" placeholder="01xxxxxxxxx" value={testTo} onChange={(e) => setTestTo(e.target.value)} className="text-start" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">اسم القالب (اختياري)</span><Input dir="ltr" placeholder="order_update" value={testTpl} onChange={(e) => setTestTpl(e.target.value)} className="text-start" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">عدد المتغيرات</span><Input dir="ltr" inputMode="numeric" value={testVars} onChange={(e) => setTestVars(e.target.value.replace(/\D/g, '').slice(0, 2))} className="w-20 text-start" /></label>
          <button type="button" disabled={busy || !testTo} onClick={test} className="rounded-full border border-line-strong px-4 py-2 text-sm font-semibold hover:border-fg disabled:opacity-50">ابعت رسالة تجربة</button>
        </div>
        <div className="mt-4 space-y-2 rounded-xl border border-line p-3">
          <div className="text-sm font-semibold">جرّب أوردر موجود على رقمك</div>
          <p className="text-xs text-fg-muted">بيبعت رسالة الأوردر الحقيقية (بأزرارها) على الرقم اللي كتبته فوق في «تجربة إرسال». الأزرار بتأثر على الأوردر الفعلي (تأكيد، رفض...)، فاستخدم أوردر تجريبي بس.</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block"><span className="mb-1.5 block text-sm font-medium">رقم الأوردر</span><Input dir="ltr" placeholder="TW-1234" value={testOrder} onChange={(e) => setTestOrder(e.target.value)} className="text-start" /></label>
            <button type="button" disabled={busy || !testTo || !testOrder.trim()} onClick={() => testOrderSend('owner')} className="rounded-full border border-line-strong px-4 py-2 text-sm font-semibold hover:border-fg disabled:opacity-50">ابعت رسالة المحل</button>
            <button type="button" disabled={busy || !testTo || !testOrder.trim()} onClick={() => testOrderSend('customer')} className="rounded-full border border-line-strong px-4 py-2 text-sm font-semibold hover:border-fg disabled:opacity-50">ابعت رسالة العميل</button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function StylistPanel() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/stylist');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  if (data && !f) setF({ enabled: data.enabled, provider: data.provider, dailyFree: String(data.dailyFree), nameAr: data.name.ar, nameEn: data.name.en });
  if (!data || !f) return <Panel title="المساعد الذكي"><Skeleton className="h-40 w-full" /></Panel>;
  const dirty = f.enabled !== data.enabled || f.provider !== data.provider || Number(f.dailyFree) !== data.dailyFree || f.nameAr !== data.name.ar || f.nameEn !== data.name.en;
  const save = async () => {
    setBusy(true);
    try { const saved = await adminApi('/stylist', { method: 'PUT', body: { enabled: f.enabled, provider: f.provider, dailyFree: Number(f.dailyFree) || 0, nameAr: f.nameAr, nameEn: f.nameEn } }); window.dispatchEvent(new CustomEvent('stylist-settings-updated', { detail: { name: saved.name } })); toast({ title: 'اتحفظ' }); setF(null); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const PROV = [['cloudflare', 'Llama على Cloudflare', 'فيه 10,000 Neurons مجاناً كل يوم؛ على الخطة المجانية الطلبات بتقف بعد استهلاكها. أقل دقة شوية في العربي.', 'CF_AI_TOKEN'], ['anthropic', 'Claude (Anthropic)', 'أدق في فهم العامية المصرية، لكنه مدفوع حسب الاستخدام.', 'ANTHROPIC_API_KEY']];
  return (
    <Panel title="المساعد الذكي" subtitle="بيرشّح لوك كامل من منتجات المحلات الحقيقية (نص أو صوت)" className="lg:col-span-2">
      <div className="space-y-4">
        <Switch checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} label="تفعيل المساعد للزباين" description="لو اتقفل، زرار المساعد بيختفي من الموقع." />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="mb-1.5 block text-sm font-medium">اسم المساعد (عربي)</span><Input value={f.nameAr} maxLength={20} onChange={(e) => setF({ ...f, nameAr: e.target.value })} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">اسم المساعد (إنجليزي)</span><Input dir="ltr" value={f.nameEn} maxLength={20} onChange={(e) => setF({ ...f, nameEn: e.target.value })} className="text-start" /></label>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-line-strong p-3">
          <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-secondary"><img src={data.avatar || '/moda/moda.webp'} alt="" className="h-full w-full object-contain" /></div>
          <div className="min-w-0">
            <p className="text-sm font-medium">صورة {data.name.ar}</p>
            <p className="mt-0.5 text-[12.5px] text-muted">الصورة الافتراضية متحركة بالكامل (رمش، كلام، عيون بتتابعك). لو رفعت صورة تانية هتتحرك حركة أبسط (تنفّس وميلان وتموّجات) لأن الرمش والكلام متظبطين على الصورة الافتراضية بس.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center rounded-full border border-line-strong px-3.5 py-1.5 text-[13px] font-semibold hover:border-fg">رفع صورة
                <input type="file" accept="image/*" hidden onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; setBusy(true); try { await adminUpload('/stylist/avatar', file); toast({ title: 'اتغيرت الصورة' }); setF(null); reload(); } catch (x) { toast({ tone: 'error', title: x.code === 'image_too_small' ? 'الصورة صغيرة (200 بكسل على الأقل)' : x.message }); } setBusy(false); }} /></label>
              {data.avatar && <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await adminApi('/stylist/avatar', { method: 'DELETE' }); setF(null); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); } setBusy(false); }} className="rounded-full border border-line-strong px-3.5 py-1.5 text-[13px] font-semibold hover:border-fg">رجّع الافتراضية</button>}
            </div>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">الموديل اللي بيفهم الكلام</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {PROV.map(([id, title, body, need]) => {
              const miss = !data.providers[id].configured;
              return (
                <button key={id} type="button" disabled={miss} onClick={() => setF({ ...f, provider: id })} aria-pressed={f.provider === id}
                  className={'rounded-xl border p-3 text-start transition ' + (f.provider === id ? 'border-fg bg-secondary' : 'border-line-strong hover:border-fg') + (miss ? ' cursor-not-allowed opacity-60' : '')}>
                  <p className="font-semibold">{title}</p><p className="mt-0.5 text-[12.5px] text-muted">{body}</p>
                  {miss && <p className="mt-1.5 text-[12px] font-medium text-sale">محتاج متغير <span dir="ltr">{need}</span> في ملف .env على السيرفر{id === 'cloudflare' ? ' (و CF_ACCOUNT_ID أو R2_ACCOUNT_ID)' : ''}</p>}
                </button>
              );
            })}
          </div>
        </div>
        <label className="block max-w-xs"><span className="mb-1.5 block text-sm font-medium">رسايل مجانية لكل زائر في اليوم</span>
          <Input type="number" dir="ltr" min={0} max={1000} value={f.dailyFree} onChange={(e) => setF({ ...f, dailyFree: e.target.value })} className="text-start" />
          <span className="mt-1 block text-[12px] text-muted">0 = من غير حد لكل زائر؛ خلي رقم صغير عشان تتحكم في الاستهلاك.</span></label>
        <div className="flex flex-wrap items-center gap-3"><Button onClick={save} loading={busy} disabled={!dirty} icon={Sparkles}>حفظ</Button>{dirty && <span className="text-[13px] text-muted">في تغييرات لسه ما اتحفظتش</span>}</div>
        {data.lastError && <p className="rounded-xl bg-sale/10 px-3 py-2 text-[13px] text-sale" dir="auto">آخر خطأ من الموديل: {data.lastError}</p>}
      </div>
    </Panel>
  );
}

function ModaTestLabPanel() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/stylist/lab');
  const [form, setForm] = useState({ name: '', message: '', expectedGarment: '', expectedAudience: '', expectedContext: '', expectedQuestions: [], forbiddenGarments: [], maxBudget: '', answers: {} });
  const [result, setResult] = useState(null);
  const [labSession, setLabSession] = useState(null);
  const [answerDraft, setAnswerDraft] = useState({});
  const [answerHistory, setAnswerHistory] = useState({});
  const [batch, setBatch] = useState(null);
  const [correction, setCorrection] = useState('');
  const [busy, setBusy] = useState('');
  const field = 'w-full rounded-xl border border-line-strong bg-elevated px-3 py-2 text-sm';
  const run = async (values = form, { session = null, answers = {}, replayAnswers = false } = {}) => {
    if (values.message.trim().length < 2) return;
    setBusy('run'); setResult(null);
    try {
      const output = await adminApi('/stylist/lab/run', { method: 'POST', body: { ...values, maxBudget: values.maxBudget ? Number(values.maxBudget) : null, session, answers, replayAnswers } });
      setResult(output); setLabSession(output.session || null); setAnswerDraft({});
      setAnswerHistory((all) => ({ ...all, ...answers }));
    }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const startRun = () => { setLabSession(null); setAnswerHistory({}); setBatch(null); run(form); };
  const answerQuestions = () => run(form, { session: labSession, answers: answerDraft });
  const saveScenario = async () => {
    setBusy('save');
    try {
      await adminApi('/stylist/lab/scenarios', { method: 'POST', body: { ...form, answers: answerHistory, maxBudget: form.maxBudget ? Number(form.maxBudget) : null } });
      toast({ title: 'اتحفظ السيناريو' }); reload();
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const runAll = async () => {
    setBusy('all'); setBatch(null);
    try { setBatch(await adminApi('/stylist/lab/run-all', { method: 'POST', body: {} })); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const removeScenario = async (id) => {
    setBusy(id);
    try { await adminApi('/stylist/lab/scenarios/' + encodeURIComponent(id), { method: 'DELETE' }); toast({ title: 'اتحذف السيناريو' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const saveCorrection = async () => {
    if (correction.trim().length < 10) return;
    setBusy('lesson');
    try {
      await adminApi('/stylist/training/lessons', { method: 'POST', body: {
        topic: 'تصحيح من استوديو اختبار المساعد الذكي', question: form.message.trim(), answer: correction.trim(),
        tags: `استوديو الاختبار، ${form.expectedGarment || ''}`.slice(0, 160),
      } });
      toast({ title: 'اتحفظ التصحيح كمسودة للردود، راجعه واعتمده من قسم تعليم المساعد الذكي' }); setCorrection('');
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const chooseScenario = (item) => {
    const next = { ...form, name: item.name || '', message: item.message || '', expectedGarment: item.expectedGarment || '', expectedAudience: item.expectedAudience || '', expectedContext: item.expectedContext || '', expectedQuestions: item.expectedQuestions || [], forbiddenGarments: item.forbiddenGarments || [], answers: item.answers || {}, maxBudget: item.maxBudget ? String(item.maxBudget) : '' };
    setForm(next); setCorrection(''); setLabSession(null); setAnswerHistory({}); run(next, { answers: next.answers, replayAnswers: true });
  };
  return (
    <Panel title="استوديو اختبار المساعد الذكي" subtitle="جرّبوا كلام الزباين على المنتجات الحقيقية، راجعوا فهم المساعد الذكي، واحفظوا التصحيح كدرس" className="lg:col-span-2">
      <div className="space-y-4">
        <p className="rounded-xl border border-brand/20 bg-brand/5 p-3 text-sm leading-relaxed text-muted">الاختبار يستخدم محرك المساعد الذكي والكتالوج الحالي مباشرة من غير استدعاء موديل مدفوع. جاوب على أسئلته هنا وشوف الاقتراح النهائي، أو شغّل كل السيناريوهات المحفوظة قبل اعتماد أي تصحيح.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">اسم السيناريو (اختياري)</span><Input maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: تمييز كوتشي من كوتش" /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">القطعة المتوقع فهمها</span><select className={field} value={form.expectedGarment} onChange={(e) => setForm({ ...form, expectedGarment: e.target.value })}><option value="">من غير توقع</option>{(data?.garments || []).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">الطلب لمين؟ (اختياري)</span><select className={field} value={form.expectedAudience} onChange={(e) => setForm({ ...form, expectedAudience: e.target.value })}><option value="">من غير توقع</option><option value="women">حريمي</option><option value="women_hijab">محجبة</option><option value="men">رجالي</option><option value="boys">ولد</option><option value="girls">بنت</option></select></label>
          <label className="block"><span className="mb-1 block text-xs font-medium">المناسبة المتوقعة</span><select className={field} value={form.expectedContext} onChange={(e) => setForm({ ...form, expectedContext: e.target.value })}><option value="">من غير توقع</option>{(data?.contexts || []).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">أقصى ميزانية (اختياري، جنيه)</span><Input type="number" min={1} max={1000000} value={form.maxBudget} onChange={(e) => setForm({ ...form, maxBudget: e.target.value })} placeholder="مثال: 2000" /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium">أسئلة لازم تظهر قبل الاقتراح (اختياري)</span><select multiple className={`${field} min-h-24`} value={form.expectedQuestions} onChange={(e) => setForm({ ...form, expectedQuestions: [...e.target.selectedOptions].map((o) => o.value) })}>{(data?.questionIds || []).map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-xs font-medium">أنواع ممنوع تظهر في النتيجة (اختياري)</span><select multiple className={`${field} min-h-24`} value={form.forbiddenGarments} onChange={(e) => setForm({ ...form, forbiddenGarments: [...e.target.selectedOptions].map((o) => o.value) })}>{(data?.garments || []).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        </div>
        <label className="block"><span className="mb-1 block text-xs font-medium text-muted">رسالة الزبون</span><Textarea rows={2} maxLength={400} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="مثال: عايزة كوتشي أبيض يمشي مع بنطلون جينز" /></label>
        <div className="flex flex-wrap gap-2"><Button size="sm" icon={Sparkles} loading={busy === 'run'} disabled={form.message.trim().length < 2 || !!busy} onClick={startRun}>اختبر المساعد الذكي من الأول</Button><Button size="sm" variant="outline" icon={CheckCircle2} loading={busy === 'all'} disabled={!data?.scenarios?.length || !!busy} onClick={runAll}>شغّل كل السيناريوهات ({data?.scenarios?.length || 0})</Button><Button size="sm" variant="outline" icon={Plus} loading={busy === 'save'} disabled={form.message.trim().length < 2 || !!busy} onClick={saveScenario}>احفظ السيناريو</Button></div>
        {batch && <section className="space-y-2 rounded-2xl border border-line p-3"><p className="font-semibold">نتيجة مجموعة الاختبارات: {batch.passed} ناجح، {batch.failed} محتاج مراجعة، {batch.pending} محتاج معايير/إجابات من {batch.total}</p>{batch.results.map((item) => <details key={item.id} className="rounded-lg border border-line p-2"><summary className="cursor-pointer text-sm"><span className={item.passed === true ? 'text-emerald-700' : item.passed === false ? 'text-sale' : 'text-muted'}>{item.passed === true ? 'ناجح' : item.passed === false ? 'محتاج مراجعة' : 'معلّق'}</span> · {item.name}</summary><ul className="mt-2 space-y-1 text-xs">{item.checks.map((check) => <li key={check.id}>{check.passed ? '✓' : 'راجع'} · {check.label}</li>)}</ul></details>)}</section>}
        {result && <section className="space-y-3 rounded-2xl border border-line bg-canvas/50 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">نتيجة الاختبار · {({ shop: 'اقتراح منتجات', clarify: 'طلب توضيح', chat: 'رد محادثة', none: 'من غير منتجات', partial: 'اقتراح جزئي', full: 'اقتراح كامل', over_budget: 'فوق الميزانية', alternatives: 'بدائل' })[result.state] || result.state}</h3><span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (result.passed === null ? 'bg-secondary text-muted' : result.passed ? 'bg-emerald-600/10 text-emerald-700' : 'bg-sale/10 text-sale')}>{result.passed === null ? (result.questions?.length ? 'محتاج إجابات' : 'أضف معيار مقارنة') : result.passed ? 'الاختبار ناجح' : 'محتاج مراجعة'}</span></div>
          <p className="rounded-xl bg-elevated p-3 text-sm leading-relaxed">{result.say}</p>
          <div className="grid gap-2 text-sm sm:grid-cols-2"><p><span className="text-muted">القطع اللي فهمها:</span> {result.parsed.garments.length ? result.parsed.garments.map((g) => data?.garments?.find((item) => item.key === g.key)?.label || g.text || g.key).join('، ') : 'مفهمتش قطعة محددة'}</p><p><span className="text-muted">الشخص:</span> {result.parsed.persons.join('، ') || 'غير محدد'}</p></div>
          {result.checks.length > 0 && <ul className="space-y-1.5">{result.checks.map((check) => <li key={check.id} className="flex items-center justify-between gap-3 rounded-lg border border-line p-2 text-sm"><span>{check.label}{check.id === 'budget' ? ` · المتوقع حتى ${check.expected} جنيه، الفعلي ${check.actual ?? 'غير متاح'}` : ''}</span><strong className={check.passed ? 'text-emerald-700' : 'text-sale'}>{check.passed ? 'تمام' : 'راجع'}</strong></li>)}</ul>}
          {result.questions?.length > 0 && <div className="space-y-3 rounded-xl border border-brand/25 bg-brand/5 p-3"><p className="text-sm font-semibold">المساعد الذكي محتاج إجابات قبل الترشيح. اختار إجابة لكل سؤال وبعدين كمّل الاختبار.</p>{result.questions.map((question) => <div key={question.id}><p className="mb-1 text-sm font-medium">{question.text}</p><div className="flex flex-wrap gap-2">{question.options.map((option) => <button key={String(option.value)} type="button" aria-pressed={answerDraft[question.id] === option.value} onClick={() => setAnswerDraft((current) => ({ ...current, [question.id]: option.value }))} className={'rounded-full border px-3 py-1.5 text-xs ' + (answerDraft[question.id] === option.value ? 'border-brand bg-brand/10 text-brand' : 'border-line-strong bg-elevated')}>{option.label}</button>)}</div></div>)}{result.questions.every((question) => Object.hasOwn(answerDraft, question.id)) && <Button size="sm" loading={busy === 'run'} disabled={!!busy} onClick={answerQuestions}>كمّل بالإجابات دي</Button>}</div>}
          {result.turns?.length > 0 && <details><summary className="cursor-pointer text-xs font-semibold">خطوات الجولة دي ({result.turns.length})</summary><ol className="mt-2 space-y-1 text-xs">{result.turns.map((turn, i) => <li key={i}>الخطوة {i + 1}: {turn.state === 'clarify' ? 'أسئلة قبل عرض المنتجات' : `النتيجة: ${turn.selected.length} قطعة`}</li>)}</ol></details>}
          {result.selected.length > 0 ? <div><p className="mb-1 text-xs font-medium text-muted">المنتجات التي رشحها من الكتالوج · الإجمالي {result.total?.toLocaleString('ar-EG')} جنيه</p><ul className="space-y-1">{result.selected.map((item, i) => <li key={`${item.key}-${i}`} className="flex justify-between gap-3 rounded-lg bg-elevated px-3 py-2 text-sm"><span>{item.name || item.label || item.key}{item.store ? ` · ${item.store}` : ''}</span><span className="shrink-0">{item.price != null ? `${Number(item.price).toLocaleString('ar-EG')} ج.م` : ''}</span></li>)}</ul></div> : <p className="text-sm text-muted">مفيش منتجات متاحة للطلب ده حاليًا.</p>}
          <div className="space-y-2 border-t border-line pt-3"><p className="text-xs text-muted">ده تصحيح لمسودة ردّ في مسار الموديل؛ مش هيغيّر تصنيف المنتجات أو محرك الترشيح إلا بعد المراجعة والاعتماد. لتصحيح نوع قطعة بعينها، عدّل «تصنيف القطعة للمساعد الذكي» في المنتج.</p><Textarea rows={2} maxLength={1000} value={correction} onChange={(e) => setCorrection(e.target.value)} placeholder="لو الرد محتاج تصحيح، اكتب الإجابة الخبيرة…" /><Button size="sm" loading={busy === 'lesson'} disabled={correction.trim().length < 10 || !!busy} onClick={saveCorrection}>احفظ مسودة التصحيح</Button></div>
        </section>}
        {data?.scenarios?.length > 0 && <section className="space-y-2 border-t border-line pt-3"><h3 className="font-semibold">السيناريوهات المحفوظة ({data.scenarios.length})</h3>{data.scenarios.map((item) => <article key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3"><button type="button" disabled={!!busy} onClick={() => chooseScenario(item)} className="min-w-0 flex-1 text-start"><p className="truncate text-sm font-medium">{item.name}</p><p className="truncate text-xs text-muted">{item.message}{item.answers && Object.keys(item.answers).length ? ` · ${Object.keys(item.answers).length} إجابات محفوظة` : ''}</p></button><button type="button" disabled={!!busy} aria-label="حذف السيناريو" onClick={() => removeScenario(item.id)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-strong text-muted hover:border-sale hover:text-sale disabled:opacity-50"><Trash2 className="h-4 w-4" /></button></article>)}</section>}
      </div>
    </Panel>
  );
}

export function ModaTrainingPanel() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/stylist/training');
  const { data: feedbackData, reload: reloadFeedback } = useAdminApi('/stylist/feedback');
  const [guidance, setGuidance] = useState('');
  const [baseline, setBaseline] = useState(null);
  const [busy, setBusy] = useState('');
  const [lessonForm, setLessonForm] = useState({ topic: '', question: '', answer: '', tags: '' });
  const [feedbackAnswers, setFeedbackAnswers] = useState({});
  useEffect(() => {
    if (!data || baseline !== null) return;
    setGuidance(data.guidance || '');
    setBaseline(data.guidance || '');
  }, [data, baseline]);
  useEffect(() => {
    const refresh = () => reload();
    window.addEventListener('stylist-training-updated', refresh);
    return () => window.removeEventListener('stylist-training-updated', refresh);
  }, [reload]);
  if (!data || baseline === null) return <Panel title="تعليم المساعد الذكي"><Skeleton className="h-40 w-full" /></Panel>;
  const save = async () => {
    setBusy('save');
    try {
      await adminApi('/stylist/training', { method: 'PUT', body: { guidance } });
      setBaseline(guidance);
      toast({ title: 'اتحفظ توجيه المساعد الذكي' });
      reload();
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const remove = async (id) => {
    setBusy(id);
    try { await adminApi('/stylist/training/examples/' + encodeURIComponent(id), { method: 'DELETE' }); toast({ title: 'اتحذف المثال من تعليم المساعد الذكي' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const addLesson = async (event) => {
    event.preventDefault();
    setBusy('lesson');
    try {
      const result = await adminApi('/stylist/training/lessons', { method: 'POST', body: lessonForm });
      setLessonForm({ topic: '', question: '', answer: '', tags: '' });
      toast({ title: result.added ? 'اتحفظ كمسودة. راجعه واعتمده عشان يدخل مسار الموديل' : 'الدرس ده محفوظ بالفعل' });
      reload();
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const removeLesson = async (id) => {
    setBusy(id);
    try { await adminApi('/stylist/training/lessons/' + encodeURIComponent(id), { method: 'DELETE' }); toast({ title: 'اتحذف الدرس من تعليم المساعد الذكي' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const approveLesson = async (id) => {
    setBusy(id);
    try { await adminApi('/stylist/training/lessons/' + encodeURIComponent(id) + '/approve', { method: 'POST', body: {} }); toast({ title: 'اتعتمد الدرس لمسار الموديل' }); reload(); reloadFeedback(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const dismissFeedback = async (id) => {
    setBusy(id);
    try { await adminApi('/stylist/feedback/' + encodeURIComponent(id), { method: 'DELETE' }); toast({ title: 'الملاحظة اتحذفت من المراجعة' }); reloadFeedback(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const teachFeedback = async (item) => {
    const answer = String(feedbackAnswers[item.id] || '').trim();
    if (answer.length < 10) return;
    setBusy(item.id);
    try {
      await adminApi('/stylist/feedback/' + encodeURIComponent(item.id) + '/lesson', { method: 'POST', body: { answer } });
      toast({ title: 'التصحيح اتحفظ كمسودة للمراجعة، ولسه ما اتفعلش' });
      setFeedbackAnswers((all) => { const next = { ...all }; delete next[item.id]; return next; });
      reload(); reloadFeedback();
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const audienceName = { women: 'حريمي', men: 'رجالي', kids: 'أطفال' };
  return (
    <Panel title="تعليم المساعد الذكي" subtitle="اختياراتك المعتمدة وتوجيهك بيفضلوا محفوظين وبيساعدوا المساعد الذكي في اقتراحاته الجديدة" className="lg:col-span-2">
      <div className="space-y-4">
        <div className="rounded-xl border border-brand/20 bg-brand/5 p-3 text-sm leading-relaxed text-muted">الدروس الجديدة بتفضل مسودات لحد مراجعتها واعتمادها، وبتدخل في مسار الردود اللي بيستخدم الموديل فقط. ترشيح المساعد الذكي الأساسي بيقرأ نوع القطعة ودرجة رسميتها من الكتالوج؛ تصحيح نوع المنتج من محرر المنتج بيأثر على الترشيحات بعد حفظه.</div>
        <section className="space-y-3 rounded-2xl border border-line bg-canvas/50 p-3 sm:p-4">
          <div><h3 className="font-semibold">ملاحظات الزباين على اقتراحات المساعد الذكي</h3><p className="mt-1 text-xs text-muted">راجعوا الأسباب، واكتبوا الإجابة اللي شايفينها صح قبل ما تتحول الملاحظة لدرس تتعلم منه.</p></div>
          {feedbackData?.items?.length ? feedbackData.items.map((item) => <article key={item.id} className="space-y-2 rounded-xl border border-line bg-elevated p-3">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs text-muted">{item.rating === 'good' ? 'تقييم إيجابي' : 'محتاج مراجعة'}{item.reason ? ` · ${{ mismatch: 'القطع مش متناسقة', color: 'الألوان', occasion: 'المناسبة', price: 'السعر أو الميزانية', fit: 'المقاس أو الراحة', other: 'سبب آخر' }[item.reason] || item.reason}` : ''} · {new Date(item.createdAt).toLocaleDateString('ar-EG')}</p><p className="mt-1 text-sm font-medium">طلب الزبون: {item.question}</p>{item.reply && <p className="mt-1 text-sm text-muted">رد المساعد الذكي: {item.reply}</p>}{item.items?.length > 0 && <p className="mt-1 text-xs text-muted">القطع: {item.items.join('، ')}</p>}{item.note && <p className="mt-1 text-sm text-muted">ملاحظة: {item.note}</p>}</div>
              <button type="button" disabled={!!busy} onClick={() => dismissFeedback(item.id)} className="shrink-0 rounded-lg border border-line-strong px-2.5 py-1.5 text-xs text-muted hover:border-sale hover:text-sale">حذف</button></div>
            {item.rating === 'bad' && <><Textarea rows={2} maxLength={1000} value={feedbackAnswers[item.id] || ''} onChange={(e) => setFeedbackAnswers((all) => ({ ...all, [item.id]: e.target.value }))} placeholder="اكتبوا التصحيح المقترح؛ هيتحفظ للمراجعة قبل ما يدخل مسار الموديل…" />
              <Button size="sm" loading={busy === item.id} disabled={(feedbackAnswers[item.id] || '').trim().length < 10 || !!busy} onClick={() => teachFeedback(item)}>احفظ التصحيح كمسودة</Button></>}
          </article>) : <p className="text-sm text-muted">مفيش ملاحظات جديدة لحد دلوقتي.</p>}
        </section>
        <label className="block"><span className="mb-1.5 block text-sm font-medium">قواعد الذوق اللي عايز المساعد الذكي يلتزم بيها</span><Textarea rows={5} maxLength={5000} value={guidance} onChange={(e) => setGuidance(e.target.value)} placeholder="مثال: اختاري ألوان متناسقة ومناسبة للمناسبة، وراعي الاحتشام والعمر، وما تقترحيش قطع مش راكبة على بعض." /></label>
        <div className="flex flex-wrap items-center gap-3"><Button onClick={save} loading={busy === 'save'} disabled={guidance === baseline}>حفظ التوجيه</Button><span className="text-xs text-muted">{data.lessons.length} درس و{data.examples.length} أوتفيت محفوظين للمساعد الذكي</span></div>
        <form onSubmit={addLesson} className="space-y-3 rounded-2xl border border-line bg-canvas/50 p-3 sm:p-4">
          <h3 className="font-semibold">علّمها سؤال وإجابة خبير</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="mb-1 block text-xs font-medium text-muted">الموضوع (اختياري)</span><Input maxLength={80} value={lessonForm.topic} onChange={(e) => setLessonForm({ ...lessonForm, topic: e.target.value })} placeholder="تنسيق ألوان، لبس مقابلة، ميزانية…" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium text-muted">كلمات تساعد المساعد الذكي تلاقي الدرس (اختياري)</span><Input maxLength={160} value={lessonForm.tags} onChange={(e) => setLessonForm({ ...lessonForm, tags: e.target.value })} placeholder="كحلي، بيج، فرح، ١٥٠٠ جنيه…" /></label>
          </div>
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">السؤال أو الموقف</span><Textarea required rows={2} minLength={4} maxLength={400} value={lessonForm.question} onChange={(e) => setLessonForm({ ...lessonForm, question: e.target.value })} placeholder="مثال: أعمل طقم كامل لفرح بميزانية ١٥٠٠ جنيه؟" /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">الإجابة اللي تحب المساعد الذكي يتعلم منها</span><Textarea required rows={3} minLength={10} maxLength={1000} value={lessonForm.answer} onChange={(e) => setLessonForm({ ...lessonForm, answer: e.target.value })} placeholder="اكتب نصيحة خبير واضحة، ووضح القطع الأساسية وإزاي نوازن الميزانية…" /></label>
          <Button type="submit" size="sm" icon={Plus} loading={busy === 'lesson'} disabled={lessonForm.question.trim().length < 4 || lessonForm.answer.trim().length < 10}>حفظ للمراجعة</Button>
        </form>
        {data.lessons.length > 0 && <div className="space-y-2">
          <h3 className="font-semibold">دروس الأسئلة والإجابات</h3>
          {data.lessons.map((lesson) => <article key={lesson.id} className="flex min-w-0 items-start justify-between gap-3 rounded-xl border border-line p-3">
            <div className="min-w-0"><p className="font-semibold">{lesson.topic || lesson.question} <span className={'ms-2 rounded-full px-2 py-0.5 text-[10px] ' + (lesson.status === 'draft' ? 'bg-amber-500/10 text-amber-700' : 'bg-emerald-600/10 text-emerald-700')}>{lesson.status === 'draft' ? 'مسودة للمراجعة' : 'معتمد'}</span></p><p className="mt-1 text-xs text-muted">س: {lesson.question}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">ج: {lesson.answer}</p>{lesson.tags && <p className="mt-1 text-xs text-muted">كلمات: {lesson.tags}</p>}</div>
            <div className="flex shrink-0 gap-2">{lesson.status === 'draft' && <Button size="sm" disabled={!!busy} loading={busy === lesson.id} onClick={() => approveLesson(lesson.id)}>اعتمد</Button>}<button type="button" disabled={!!busy} aria-label="حذف الدرس" onClick={() => removeLesson(lesson.id)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-strong text-muted hover:border-sale hover:text-sale disabled:opacity-50"><Trash2 className="h-4 w-4" /></button></div>
          </article>)}
        </div>}
        {data.examples.length > 0 ? <div className="space-y-2">
          {data.examples.map((example) => (
            <article key={example.id} className="flex min-w-0 items-start justify-between gap-3 rounded-xl border border-line p-3">
              <div className="min-w-0"><p className="font-semibold">{example.occasion} · {audienceName[example.audience] || 'فئة أخرى'}{example.age ? ` · ${example.age}` : ''}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">{example.pieces.map((piece) => `${piece.role}: ${piece.nameAr || piece.nameEn}`).join('، ')}</p>
                {example.lesson && <p className="mt-1 text-xs text-muted">ذوق المساعد الذكي: {example.lesson}</p>}
              </div>
              <button type="button" disabled={!!busy} aria-label="حذف المثال" onClick={() => remove(example.id)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-strong text-muted hover:border-sale hover:text-sale disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
            </article>
          ))}
        </div> : <p className="text-sm text-muted">لسه مفيش أمثلة. من «لوك النهارده» اختار أوتفيت مناسب واضغط «أضف لسجل تعلّم المساعد الذكي» عشان يبدأ سجل ذوقه.</p>}
      </div>
    </Panel>
  );
}

const LOOK_OCCASIONS = ['أوتفيت خروجة', 'أوتفيت مقابلة شغل', 'أوتفيت سهرة', 'أوتفيت خطوبة', 'أوتفيت كتب كتاب', 'أوتفيت فرح', 'أوتفيت مناسبة خاصة', 'أوتفيت خروجة أطفال', 'أوتفيت عيد أطفال'];
const LOOK_PIECE_SUGGESTIONS = ['تيشيرت', 'قميص', 'بنطلون', 'فستان', 'جاكيت', 'حذاء', 'شنطة', 'كاب (إكسسوار)', 'طاقية (إكسسوار)'];
const blankOutfit = () => ({ audience: 'women', age: '', occasion: '', say: '', tips: '', coverImage: '', images: [], backImage: '', rightImage: '', leftImage: '', pieces: [] });
function lookOfDayForm(data) {
  const manual = data.manual || {};
  return {
    mode: data.mode || 'ai',
    manual: { showOthers: !!manual.showOthers, coverImage: manual.coverImage || '', title: manual.title || '', description: manual.description || '', badge: manual.badge || '', outfits: (manual.outfits || []).map((outfit) => ({
      audience: outfit.audience || 'women', age: outfit.age || '', say: outfit.say || '', tips: outfit.tips || '', occasion: outfit.occasion || '', coverImage: '', images: (outfit.images?.length ? outfit.images : [outfit.coverImage]).filter(Boolean), backImage: outfit.backImage || '', rightImage: outfit.rightImage || '', leftImage: outfit.leftImage || '',
      pieces: (outfit.pieces || []).map((piece) => ({ label: piece.label || '', productId: piece.product ? piece.productId : null, product: piece.product || null })),
    })) },
  };
}

function LookProductPicker({ product, onChange }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setItems([]); setBusy(false); return undefined; }
    let active = true;
    const id = setTimeout(() => {
      setBusy(true);
      adminApi('/look-of-day/products?q=' + encodeURIComponent(q))
        .then((result) => { if (active) setItems(result.items || []); })
        .catch(() => { if (active) setItems([]); })
        .finally(() => { if (active) setBusy(false); });
    }, 250);
    return () => { active = false; clearTimeout(id); };
  }, [query]);

  if (product) return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-brand/30 bg-secondary/40 p-2">
      {product.image?.base ? <img src={product.image.base + '/thumb.webp'} alt="" className="h-12 w-10 shrink-0 rounded-lg object-cover" /> : <span className="h-12 w-10 shrink-0 rounded-lg bg-secondary" />}
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{product.name?.ar || product.name?.en}</p><p className="truncate text-xs text-muted">{product.store?.name?.ar} · {fmtMoney(product.price)}</p></div>
      <button type="button" onClick={() => onChange(null)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-sale hover:bg-sale/10">تغيير</button>
    </div>
  );

  return (
    <div className="relative min-w-0">
      <div className="relative"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم المنتج أو المحل" className="ps-9" /></div>
      {query.trim().length >= 2 && (
        <div className="mt-1 max-h-56 overflow-y-auto rounded-xl border border-line bg-elevated shadow-soft">
          {busy ? <p className="p-3 text-sm text-muted">بدور على المنتجات…</p> : items.length ? items.map((item) => (
            <button key={item.id} type="button" onClick={() => { onChange(item); setQuery(''); setItems([]); }} className="flex w-full min-w-0 items-center gap-2 border-b border-line p-2 text-start last:border-0 hover:bg-secondary/60">
              {item.image?.base ? <img src={item.image.base + '/thumb.webp'} alt="" className="h-12 w-10 shrink-0 rounded-lg object-cover" /> : <span className="h-12 w-10 shrink-0 rounded-lg bg-secondary" />}
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{item.name?.ar || item.name?.en}</span><span className="block truncate text-xs text-muted">{item.store?.name?.ar} · {fmtMoney(item.price)}</span></span>
            </button>
          )) : <p className="p-3 text-sm text-muted">مفيش منتجات متاحة بالبحث ده.</p>}
        </div>
      )}
    </div>
  );
}

function LookOfDayPanel() {
  const toast = useToast();
  const { data, error, reload } = useAdminApi('/look-of-day');
  const [f, setF] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState('');
  const [teachingIndex, setTeachingIndex] = useState(null);
  useEffect(() => {
    if (!data) return;
    const next = lookOfDayForm(data);
    setF(next);
    setBaseline(next);
  }, [data]);
  if (error && !data) return <Panel title="لوك النهارده"><ErrorState error={error} onRetry={reload} /></Panel>;
  if (!data || !f || !baseline) return <Panel title="لوك النهارده"><Skeleton className="h-48 w-full" /></Panel>;

  const dirty = JSON.stringify(f) !== JSON.stringify(baseline);
  const outfitReady = (outfit) => {
    const completePieces = outfit.pieces.filter((piece) => piece.label.trim() && piece.productId).length;
    const partialPieces = outfit.pieces.some((piece) => piece.label.trim() || piece.productId)
      && outfit.pieces.some((piece) => !piece.label.trim() || !piece.productId);
    return outfit.occasion.trim().length >= 2 && completePieces >= 1 && !partialPieces;
  };
  const touchesOutfit = (outfit) => outfit.occasion.trim() || outfit.age.trim() || outfit.say.trim() || outfit.tips.trim()
    || outfit.pieces.some((piece) => piece.label.trim() || piece.productId);
  const manualOutfits = f.manual.outfits.filter(touchesOutfit);
  const manualReady = manualOutfits.length > 0 && manualOutfits.every(outfitReady);
  const changeOutfit = (index, fn) => setF((current) => ({
    ...current,
    manual: { ...current.manual, outfits: current.manual.outfits.map((outfit, i) => i === index ? fn(outfit) : outfit) },
  }));
  const save = async () => {
    setBusy(true);
    const manual = { showOthers: !!f.manual.showOthers, coverImage: f.manual.coverImage, title: f.manual.title.trim(), description: f.manual.description.trim(), badge: f.manual.badge.trim(), outfits: manualOutfits.filter((outfit) => outfit.pieces.filter((piece) => piece.label.trim() && piece.productId).length >= 1)
      .map((outfit) => ({
        audience: outfit.audience, age: outfit.age.trim(), say: outfit.say.trim(), tips: outfit.tips.trim(), occasion: outfit.occasion.trim(), coverImage: (outfit.images || [])[0] || '', images: outfit.images || [], backImage: outfit.backImage || '', rightImage: outfit.rightImage || '', leftImage: outfit.leftImage || '',
        pieces: outfit.pieces.filter((piece) => piece.label.trim() && piece.productId).map((piece) => ({ label: piece.label.trim(), productId: Number(piece.productId) })),
      })) };
    try {
      const saved = await adminApi('/look-of-day', { method: 'PUT', body: { mode: f.mode, manual } });
      const next = lookOfDayForm(saved);
      setF(next); setBaseline(next);
      toast({ title: 'اتحفظ إعداد لوك النهارده' }); reload();
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const teachOutfit = async (index) => {
    const outfit = f.manual.outfits[index];
    if (!outfitReady(outfit)) return;
    setTeachingIndex(index);
    try {
      const result = await adminApi('/stylist/training/examples', { method: 'POST', body: {
        audience: outfit.audience, age: outfit.age.trim(), occasion: outfit.occasion.trim(),
        lesson: [outfit.say, outfit.tips].map((x) => x.trim()).filter(Boolean).join(' — '),
        pieces: outfit.pieces.filter((piece) => piece.label.trim() && piece.productId).map((piece) => ({ label: piece.label.trim(), productId: Number(piece.productId) })),
      } });
      window.dispatchEvent(new Event('stylist-training-updated'));
      toast({ title: result.added ? 'اتضاف الأوتفيت لسجل تعلّم المساعد الذكي' : 'الأوتفيت ده محفوظ بالفعل في سجل التعلّم' });
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setTeachingIndex(null);
  };
  const generateAiProposal = async () => {
    setAiBusy('generate');
    try { await adminApi('/look-of-day/ai-proposal', { method: 'POST', body: {} }); toast({ title: 'جهزت اقتراحات للمراجعة في الأدمن' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setAiBusy('');
  };
  const approveAiProposal = async () => {
    setAiBusy('approve');
    try { await adminApi('/look-of-day/approve-ai', { method: 'POST', body: {} }); toast({ title: 'تم اعتماد الاقتراحات ونشرها' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setAiBusy('');
  };
  const discardAiProposal = async () => {
    setAiBusy('discard');
    try { await adminApi('/look-of-day/ai-proposal', { method: 'DELETE' }); toast({ title: 'اتشالت الاقتراحات من المراجعة' }); reload(); }
    catch (x) { toast({ tone: 'error', title: x.message }); }
    setAiBusy('');
  };
  const cutBackgrounds = async () => {
    setBusy(true);
    try {
      const r = await adminApi('/look-of-day/cut-background', { method: 'POST', body: {} });
      const fresh = lookOfDayForm(await adminApi('/look-of-day')); setF(fresh); setBaseline(fresh);
      toast({ title: r.changed ? `اتشالت الخلفية من ${r.changed} صورة` : 'مفيش صور محتاجة إزالة خلفية' });
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy(false);
  };
  const modes = [
    ['ai', 'اقتراحات الذكاء الاصطناعي', 'الاقتراحات تفضل خاصة في الأدمن لحد ما تراجعها وتعتمدها. لو مفيش اعتماد، مفيش اقتراح AI جديد هيظهر للزوار.'],
    ['manual', 'اختيار يدوي من الإدارة', 'ضيف كذا أوتفيت في اليوم، وحدد الفئة والعمر والمناسبة وقطع كل طقم. من غير استدعاء AI.'],
    ['off', 'إخفاء القسم', 'القسم مش هيظهر للزوار. اختياراتك اليدوية هتفضل محفوظة.'],
  ];
  return (
    <Panel title="لوك النهارده" subtitle="اختار طريقة تجهيز اللوك الظاهر في الصفحة الرئيسية" className="lg:col-span-2">
      <div className="space-y-4">
        <div className="grid gap-2 md:grid-cols-3">
          {modes.map(([mode, title, body]) => (
            <button key={mode} type="button" onClick={() => setF({ ...f, mode })} aria-pressed={f.mode === mode}
              className={'min-w-0 rounded-xl border p-3 text-start transition ' + (f.mode === mode ? 'border-brand bg-brand/5 ring-1 ring-brand/20' : 'border-line-strong hover:border-fg')}>
              <span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs leading-relaxed text-muted">{body}</span>
            </button>
          ))}
        </div>
        {f.mode === 'ai' && (
          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-semibold">اقتراحات الذكاء الاصطناعي</p><p className="text-xs text-muted">ولّد اقتراحات، راجع القطع والأسعار، وبعدها اعتمد المناسب بس.</p></div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" icon={Sparkles} loading={aiBusy === 'generate'} disabled={!!aiBusy} onClick={generateAiProposal}>توليد اقتراحات للمراجعة</Button>
                {data.proposal?.entries?.length > 0 && <Button size="sm" loading={aiBusy === 'approve'} disabled={!!aiBusy} onClick={approveAiProposal}>اعتماد ونشر الاقتراحات</Button>}
                {data.proposal?.entries?.length > 0 && <Button size="sm" variant="outline" icon={Trash2} loading={aiBusy === 'discard'} disabled={!!aiBusy} onClick={discardAiProposal}>تجاهل الاقتراحات</Button>}
              </div>
            </div>
            {data.approvedAt && <p className="text-xs text-emerald-700">آخر اعتماد: {fmtDateTime(data.approvedAt)}. اللوك المعتمد يفضل ظاهرًا لحد اعتماد اقتراح جديد أو تغيير طريقة العرض.</p>}
            {data.proposal?.entries?.length ? <div className="grid gap-3 md:grid-cols-2">
              {data.proposal.entries.map((entry, index) => (
                <section key={`${entry.audience}-${index}`} className="space-y-2 rounded-xl border border-line bg-canvas/60 p-3">
                  <div><p className="font-semibold">{entry.audience === 'women' ? 'حريمي' : entry.audience === 'men' ? 'رجالي' : `أطفال ${entry.age || ''}`} · {entry.occasion}</p>{entry.say && <p className="mt-1 text-xs text-muted">{entry.say}</p>}</div>
                  <div className="space-y-2">{entry.looks.map((look) => {
                    const item = look.items?.[look.pick];
                    return item ? <div key={look.label} className="flex min-w-0 items-center gap-2 rounded-lg bg-elevated p-2">
                      {item.image?.base ? <img src={`${item.image.base}/thumb.webp`} alt="" className="h-12 w-10 shrink-0 rounded-md object-cover" /> : <span className="h-12 w-10 shrink-0 rounded-md bg-secondary" />}
                      <div className="min-w-0"><p className="truncate text-xs text-muted">{look.label}</p><p className="truncate text-sm font-medium">{item.name?.ar || item.name?.en}</p><p className="text-xs">{fmtMoney(item.price)}</p></div>
                    </div> : null;
                  })}</div>
                  {entry.tips && <p className="text-xs text-muted">{entry.tips}</p>}
                  <p className="text-xs font-semibold">الإجمالي: {fmtMoney(entry.total)}</p>
                </section>
              ))}
            </div> : <p className="rounded-xl bg-secondary/50 p-3 text-sm text-muted">مفيش اقتراحات AI للمراجعة حاليًا. التوليد مش هيأثر على اللي ظاهر للزوار قبل الاعتماد.</p>}
          </div>
        )}
        {f.mode === 'manual' && (
          <div className="space-y-4 border-t border-line pt-4">
            <p className="text-sm text-muted">ضيف عدة أوتفيتات كاملة لليوم. لكل طقم اختار الفئة (حريمي، رجالي أو أطفال)، والعمر لو مناسب، والمناسبة، ثم اختار القطع المتناسقة من منتجات المحلات. الكاب والطاقية ضمن الإكسسوارات.</p>
            <section className="grid gap-3 rounded-2xl border border-line bg-canvas/60 p-3 sm:grid-cols-2 sm:p-4">
              <div className="sm:col-span-2"><p className="font-semibold">شكل صفحة اللوك</p><p className="mt-1 text-xs text-muted">صورة الشخص اللابس الأوتفيت بترفعها لكل أوتفيت من جواه. الصورة هنا اختيارية وبتتستخدم للأوتفيتات اللي ملهاش صورة.</p></div>
              <label className="block"><span className="mb-1 block text-xs font-medium text-muted">عنوان الصفحة</span><Input value={f.manual.title} maxLength={100} onChange={(e) => setF((x) => ({ ...x, manual: { ...x.manual, title: e.target.value } }))} placeholder="لوك النهارده" /></label>
              <label className="block"><span className="mb-1 block text-xs font-medium text-muted">شارة صغيرة</span><Input value={f.manual.badge} maxLength={40} onChange={(e) => setF((x) => ({ ...x, manual: { ...x.manual, badge: e.target.value } }))} placeholder="الأكثر طلبًا ✨" /></label>
              <label className="block sm:col-span-2"><span className="mb-1 block text-xs font-medium text-muted">وصف الصفحة</span><Textarea rows={2} value={f.manual.description} maxLength={240} onChange={(e) => setF((x) => ({ ...x, manual: { ...x.manual, description: e.target.value } }))} placeholder="قطع متناسقة اختيرت بعناية من محلات بنها" /></label>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                {f.manual.coverImage ? <img src={f.manual.coverImage} alt="" className="h-20 w-28 rounded-xl object-cover" /> : <div className="grid h-20 w-28 place-items-center rounded-xl bg-secondary text-xs text-muted">صورة أول منتج</div>}
                <label className="inline-flex cursor-pointer items-center rounded-full border border-line-strong px-3.5 py-2 text-[13px] font-semibold hover:border-fg">{busy ? 'جاري الرفع…' : 'رفع صورة عامة'}<input type="file" accept="image/*" hidden disabled={busy} onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; setBusy(true); try { const result = await adminUpload('/look-of-day/image', file); setF((x) => ({ ...x, manual: { ...x.manual, coverImage: result.image } })); toast({ title: 'اترفعت الصورة؛ احفظ الإعداد لنشرها' }); } catch (x) { toast({ tone: 'error', title: x.message }); } setBusy(false); }} /></label>
                {f.manual.coverImage && <button type="button" onClick={() => setF((x) => ({ ...x, manual: { ...x.manual, coverImage: '' } }))} className="text-sm font-semibold text-sale">استخدم صورة المنتج بدلها</button>}
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-elevated p-3 text-sm font-semibold sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-[#F8620A]" checked={!!f.manual.showOthers} onChange={(e) => setF((x) => ({ ...x, manual: { ...x.manual, showOthers: e.target.checked } }))} />أظهر قسم "إطلالات أخرى قد تعجبك" أسفل صفحة اللوك</label>
            </section>
            <datalist id="look-of-day-occasions">{LOOK_OCCASIONS.map((occasion) => <option key={occasion} value={occasion} />)}</datalist>
            <datalist id="look-of-day-pieces">{LOOK_PIECE_SUGGESTIONS.map((piece) => <option key={piece} value={piece} />)}</datalist>
            <div className="space-y-3">
              {f.manual.outfits.map((outfit, outfitIndex) => (
                <section key={outfitIndex} className="min-w-0 space-y-3 rounded-2xl border border-line bg-canvas/60 p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">أوتفيت {outfitIndex + 1}</h3><div className="flex items-center gap-2"><Button size="sm" variant="outline" icon={Sparkles} loading={teachingIndex === outfitIndex} disabled={!outfitReady(outfit) || teachingIndex !== null} onClick={() => teachOutfit(outfitIndex)}>أضف لسجل تعلّم المساعد الذكي</Button><button type="button" aria-label="حذف الأوتفيت" onClick={() => setF((current) => ({ ...current, manual: { ...current.manual, outfits: current.manual.outfits.filter((_, i) => i !== outfitIndex) } }))} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line-strong text-muted hover:border-sale hover:text-sale"><Trash2 className="h-4 w-4" /></button></div></div>
                  <div className="grid min-w-0 gap-3 sm:grid-cols-3">
                    <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">الفئة</span><Select value={outfit.audience} onChange={(e) => changeOutfit(outfitIndex, (x) => ({ ...x, audience: e.target.value }))}><option value="women">حريمي</option><option value="men">رجالي</option><option value="kids">أطفال</option></Select></label>
                    <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">العمر أو الفئة العمرية (اختياري)</span><Input value={outfit.age} maxLength={40} onChange={(e) => changeOutfit(outfitIndex, (x) => ({ ...x, age: e.target.value }))} placeholder="مثال: ٨–١٠ سنين" /></label>
                    <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">المناسبة — مطلوبة</span><Input list="look-of-day-occasions" value={outfit.occasion} maxLength={80} onChange={(e) => changeOutfit(outfitIndex, (x) => ({ ...x, occasion: e.target.value }))} placeholder="أوتفيت كتب كتاب" /></label>
                  </div>
                  <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                    <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">تعليق المساعد الذكي (اختياري)</span><Input value={outfit.say} maxLength={700} onChange={(e) => changeOutfit(outfitIndex, (x) => ({ ...x, say: e.target.value }))} /></label>
                    <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">نصيحة تنسيق (اختياري)</span><Textarea rows={2} value={outfit.tips} maxLength={300} onChange={(e) => changeOutfit(outfitIndex, (x) => ({ ...x, tips: e.target.value }))} /></label>
                  </div>
                  <div className="rounded-xl border border-dashed border-line-strong bg-elevated p-3">
                    <p className="text-sm font-semibold">صور شخص لابس الأوتفيت ({(outfit.images || []).length}/6)</p>
                    <p className="mt-0.5 text-xs text-muted">الصورة الأولى (الأساسية) هي اللي بتظهر في صف الموديلات على الصفحة الرئيسية. الأحسن: الشخص واقف بجسمه كله، على خلفية بيضا صافية، ورجليه قريبة من حافة الصورة من تحت، وكل الأوتفيتات بنفس النسبة (طولية ٢:٣ أو ٣:٤). باقي الصور بتظهر كصور مصغّرة في صفحة اللوك.</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {(outfit.images || []).map((img, imgIndex) => (
                        <div key={img} className="relative">
                          <img src={img} alt="" className="h-24 w-[72px] rounded-xl object-cover object-top bg-secondary" />
                          {imgIndex === 0 && <span className="absolute inset-x-0 bottom-0 rounded-b-xl bg-black/55 text-center text-[10px] font-bold text-white">الأساسية</span>}
                          <button type="button" aria-label="حذف الصورة" onClick={() => changeOutfit(outfitIndex, (x) => ({ ...x, images: x.images.filter((_, i) => i !== imgIndex) }))} className="absolute -end-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-sale text-on-sale shadow"><Trash2 className="h-3 w-3" /></button>
                        </div>
                      ))}
                      {(outfit.images || []).length < 6 && <label className="grid h-24 w-[72px] cursor-pointer place-items-center rounded-xl border border-line-strong px-1 text-center text-[12px] font-semibold hover:border-fg">{busy ? '…' : '+ صورة'}<input type="file" accept="image/*" multiple hidden disabled={busy} onChange={async (e) => { const files = [...(e.target.files || [])].slice(0, 6 - (outfit.images || []).length); e.target.value = ''; if (!files.length) return; setBusy(true); try { const urls = []; for (const file of files) { const result = await adminUpload('/look-of-day/image', file); urls.push(result.image); } changeOutfit(outfitIndex, (x) => ({ ...x, images: [...(x.images || []), ...urls].slice(0, 6) })); toast({ title: 'اترفعت الصور؛ احفظ الإعداد لنشرها' }); } catch (x) { toast({ tone: 'error', title: x.message }); } setBusy(false); }} /></label>}
                    </div>
                  </div>
                  <div className="rounded-xl border border-dashed border-line-strong bg-elevated p-3">
                    <p className="text-sm font-semibold">زوايا اللف (اختياري)</p>
                    <p className="mt-0.5 text-xs text-muted">الصورة الأولى فوق هي القدام. ارفع الظهر على الأقل عشان العميل يقدر يلف الموديل؛ من غيره خاصية اللف مش بتظهر. كل ما زوّدت زوايا اللفّة بتبقى أقرب للحقيقة:</p>
                    <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs text-muted">
                      <li><b>قدام + ظهر</b>: لفّة بسيطة (الجسم بيضيق وتتبدل الصورة).</li>
                      <li><b>+ ٣/٤ يمين</b>: قدام ← ٣/٤ ← ظهر.</li>
                      <li><b>الأربع زوايا (يمين + ظهر + شمال)</b>: لفّة كاملة وأنعم، العميل بيسحب والموديل بيلف زاوية زاوية.</li>
                    </ul>
                    <p className="mt-1 text-xs text-muted">لازم كل الصور: نفس الشخص، نفس الوقفة، نفس الحجم ونفس موضع الجسم في الصورة، خلفية بيضا، والرجلين ظاهرين. لو اختلف الحجم أو الوقفة الموديل هيبان بيقفز وهو بيلف.</p>
                    <p className="mt-1 text-xs font-semibold">{[outfit.images?.[0], outfit.rightImage, outfit.backImage, outfit.leftImage].filter(Boolean).length} من ٤ صور جاهزة{outfit.backImage ? '' : ' — ناقص الظهر عشان اللف يشتغل'}</p>
                    <div className="mt-2 flex flex-wrap items-start gap-3">
                      {[['rightImage', '٣/٤ يمين'], ['backImage', 'الظهر'], ['leftImage', '٣/٤ شمال']].map(([field, label]) => (
                        <div key={field} className="text-center">
                          {outfit[field] ? (
                            <div className="relative">
                              <img src={outfit[field]} alt="" className="h-24 w-[72px] rounded-xl bg-secondary object-cover object-top" />
                              <button type="button" aria-label={`حذف ${label}`} onClick={() => changeOutfit(outfitIndex, (x) => ({ ...x, [field]: '' }))} className="absolute -end-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-line-strong bg-elevated text-xs font-bold shadow-sm">×</button>
                            </div>
                          ) : (
                            <label className="grid h-24 w-[72px] cursor-pointer place-items-center rounded-xl border border-line-strong px-1 text-center text-[12px] font-semibold hover:border-fg">{busy ? '…' : '+'}<input type="file" accept="image/*" hidden disabled={busy} onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; setBusy(true); try { const result = await adminUpload('/look-of-day/image', file); changeOutfit(outfitIndex, (x) => ({ ...x, [field]: result.image })); toast({ title: `اترفعت صورة ${label}؛ احفظ الإعداد لنشرها` }); } catch (x) { toast({ tone: 'error', title: x.message }); } setBusy(false); }} /></label>
                          )}
                          <p className="mt-1 text-[11px] font-semibold text-muted">{label}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">قطع الأوتفيت</p>
                    {outfit.pieces.map((piece, pieceIndex) => (
                      <div key={pieceIndex} className="grid min-w-0 gap-2 rounded-xl border border-line bg-elevated p-3 sm:grid-cols-[minmax(120px,.65fr)_minmax(0,1.35fr)_auto] sm:items-end">
                        <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">دورها في الأوتفيت</span><Input list="look-of-day-pieces" value={piece.label} maxLength={50} onChange={(e) => changeOutfit(outfitIndex, (x) => ({ ...x, pieces: x.pieces.map((p, i) => i === pieceIndex ? { ...p, label: e.target.value } : p) }))} placeholder="فستان، حذاء، كاب (إكسسوار)…" /></label>
                        <div className="min-w-0"><span className="mb-1 block text-xs font-medium text-muted">المنتج</span><LookProductPicker product={piece.product} onChange={(product) => changeOutfit(outfitIndex, (x) => ({ ...x, pieces: x.pieces.map((p, i) => i === pieceIndex ? { ...p, product, productId: product?.id || null } : p) }))} /></div>
                        <button type="button" aria-label="حذف القطعة" onClick={() => changeOutfit(outfitIndex, (x) => ({ ...x, pieces: x.pieces.filter((_, i) => i !== pieceIndex) }))} className="grid h-11 w-11 place-items-center rounded-xl border border-line-strong text-muted hover:border-sale hover:text-sale"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    ))}
                  </div>
                  <Button size="sm" variant="outline" icon={Plus} onClick={() => changeOutfit(outfitIndex, (x) => ({ ...x, pieces: [...x.pieces, { label: '', productId: null, product: null }] }))}>إضافة قطعة</Button>
                </section>
              ))}
              <Button size="sm" variant="outline" icon={Plus} disabled={f.manual.outfits.length >= 12} onClick={() => setF((current) => ({ ...current, manual: { ...current.manual, outfits: [...current.manual.outfits, blankOutfit()] } }))}>إضافة أوتفيت</Button>
              <p className="text-xs text-muted">تقدر تضيف لحد ١٢ أوتفيت في اليوم. الكاب والطاقية يتضافوا كإكسسوار من منتجات المحلات.</p>
            </div>
            {!manualReady && <p className="text-xs text-sale">لكل أوتفيت مضاف: اختار الفئة والمناسبة، وأضف قطعة واحدة على الأقل (الترينج أو الفستان قطعة كاملة بذاتها). تحديد العمر اختياري.</p>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Button onClick={save} loading={busy} disabled={!dirty || busy || (f.mode === 'manual' && !manualReady)}>حفظ الإعداد</Button>
          {f.mode === 'manual' && <Button variant="outline" onClick={cutBackgrounds} loading={busy} disabled={dirty || busy} title="بيشيل الخلفية من صور الأوتفيتات المحفوظة (اللي اترفعت قبل كده)">إزالة الخلفية من الصور المحفوظة</Button>}
          {dirty && <span className="text-[13px] text-muted">في تغييرات لسه ما اتحفظتش</span>}
        </div>
      </div>
    </Panel>
  );
}

/* اقتراحات تويلا الجاهزة: الأزرار السريعة في الرئيسية + الرسائل المثال في أول الشات. بتتعدّل من هنا أو المساعد الذكي يقترحها. */
const stripFlag = ({ understood, ...rest }) => rest;
function ModaPromptsPanel() {
  const toast = useToast();
  const { data, reload } = useAdminApi('/moda-prompts');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState('');
  if (data && !f) setF({ hero: data.hero.map(stripFlag), chips: data.chips.map(stripFlag) });
  if (!data || !f) return <Panel title="الاقتراحات الجاهزة"><Skeleton className="h-40 w-full" /></Panel>;
  const dirty = JSON.stringify(f) !== JSON.stringify({ hero: data.hero.map(stripFlag), chips: data.chips.map(stripFlag) });
  const run = async (key, fn, okTitle) => {
    setBusy(key);
    try { await fn(); if (okTitle) toast({ title: okTitle }); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const save = () => run('save', async () => { await adminApi('/moda-prompts', { method: 'PUT', body: f }); setF(null); reload(); }, 'اتحفظت الاقتراحات');
  const reset = () => run('reset', async () => { await adminApi('/moda-prompts', { method: 'DELETE' }); setF(null); reload(); }, 'رجعت الاقتراحات الافتراضية');
  const suggest = () => run('ai', async () => {
    const next = await adminApi('/moda-prompts/ai-suggest', { method: 'POST', body: {} });
    setF({ hero: (next.hero || []).slice(0, data.limits.hero), chips: (next.chips || []).slice(0, data.limits.chips) });
  }, 'المساعد اقترح قايمة جديدة. راجعها وبعدين اضغط حفظ');
  const setHero = (i, patch) => setF((c) => ({ ...c, hero: c.hero.map((p, k) => (k === i ? { ...p, ...patch } : p)) }));
  const setChip = (i, patch) => setF((c) => ({ ...c, chips: c.chips.map((p, k) => (k === i ? { ...p, ...patch } : p)) }));
  const warn = (flag) => !dirty && flag === false && <p className="mt-1 text-xs text-sale">تويلا مش هتفهم الرسالة دي (مفيش فيها مناسبة أو قطعة واضحة). عدّلها.</p>;
  return (
    <Panel title="الاقتراحات الجاهزة" subtitle="الأزرار السريعة في الصفحة الرئيسية والرسائل المثال اللي بتظهر في أول الشات" className="lg:col-span-2">
      <div className="space-y-6">
        <section className="space-y-3">
          <div>
            <p className="font-semibold">الأزرار السريعة (الصفحة الرئيسية)</p>
            <p className="text-xs text-muted">الزرار له اسم قصير، والرسالة هي اللي بتتبعت لتويلا لما الزبون يدوس عليه. اذكر فيها مناسبة أو قطعة واضحة (فرح، جامعة، شغل، كوتشي...).</p>
          </div>
          {f.hero.map((p, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-line bg-elevated p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-xs font-medium text-muted">اسم الزرار (عربي)</span><Input value={p.ar} maxLength={40} onChange={(e) => setHero(i, { ar: e.target.value })} /></label>
                <label className="block"><span className="mb-1 block text-xs font-medium text-muted">اسم الزرار (إنجليزي)</span><Input dir="ltr" value={p.en} maxLength={60} onChange={(e) => setHero(i, { en: e.target.value })} className="text-start" /></label>
                <label className="block"><span className="mb-1 block text-xs font-medium text-muted">الرسالة اللي تتبعت (عربي)</span><Input value={p.askAr} maxLength={250} onChange={(e) => setHero(i, { askAr: e.target.value })} /></label>
                <label className="block"><span className="mb-1 block text-xs font-medium text-muted">الرسالة (إنجليزي)</span><Input dir="ltr" value={p.askEn} maxLength={250} onChange={(e) => setHero(i, { askEn: e.target.value })} className="text-start" /></label>
              </div>
              {warn(data.hero[i]?.understood)}
              <button type="button" aria-label="حذف الزرار" onClick={() => setF((c) => ({ ...c, hero: c.hero.filter((_, k) => k !== i) }))} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-sale"><Trash2 className="h-3.5 w-3.5" />حذف</button>
            </div>
          ))}
          <Button size="sm" variant="outline" icon={Plus} disabled={f.hero.length >= data.limits.hero} onClick={() => setF((c) => ({ ...c, hero: [...c.hero, { ar: '', en: '', askAr: '', askEn: '' }] }))}>إضافة زرار</Button>
        </section>
        <section className="space-y-3">
          <div>
            <p className="font-semibold">الرسائل المثال (أول الشات)</p>
            <p className="text-xs text-muted">جمل كاملة زي اللي الزبون هيكتبها: لمين، المناسبة، قطعة عنده، أو ميزانية.</p>
          </div>
          {f.chips.map((c, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-line bg-elevated p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-xs font-medium text-muted">الرسالة (عربي)</span><Input value={c.ar} maxLength={250} onChange={(e) => setChip(i, { ar: e.target.value })} /></label>
                <label className="block"><span className="mb-1 block text-xs font-medium text-muted">الرسالة (إنجليزي)</span><Input dir="ltr" value={c.en} maxLength={250} onChange={(e) => setChip(i, { en: e.target.value })} className="text-start" /></label>
              </div>
              {warn(data.chips[i]?.understood)}
              <button type="button" aria-label="حذف الرسالة" onClick={() => setF((x) => ({ ...x, chips: x.chips.filter((_, k) => k !== i) }))} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-sale"><Trash2 className="h-3.5 w-3.5" />حذف</button>
            </div>
          ))}
          <Button size="sm" variant="outline" icon={Plus} disabled={f.chips.length >= data.limits.chips} onClick={() => setF((x) => ({ ...x, chips: [...x.chips, { ar: '', en: '' }] }))}>إضافة رسالة</Button>
        </section>
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Button onClick={save} loading={busy === 'save'} disabled={!dirty || !!busy}>حفظ الاقتراحات</Button>
          <Button variant="outline" icon={Sparkles} onClick={suggest} loading={busy === 'ai'} disabled={!!busy}>اقتراح بالمساعد الذكي</Button>
          {data.custom && <Button variant="outline" onClick={reset} loading={busy === 'reset'} disabled={!!busy}>رجّع الافتراضي</Button>}
          {dirty && <span className="text-[13px] text-muted">في تغييرات لسه ما اتحفظتش</span>}
        </div>
      </div>
    </Panel>
  );
}

function BackupPanel({ data, reload }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const download = async () => {
    setBusy('dl');
    try {
      const res = await fetch('/api/admin/backup/db', { headers: { 'x-admin-key': adminKey.get(), 'x-admin-session': adminSession.get() } });
      if (!res.ok) throw new Error('تعذر تحميل النسخة');
      const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = 'banha-outfit-' + new Date().toISOString().slice(0, 10) + '.db'; a.click(); URL.revokeObjectURL(a.href);
    } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const run = async () => {
    setBusy('run');
    try { await adminApi('/backup/run', { method: 'POST', body: {} }); toast({ title: 'تم أخذ النسخة المحلية' }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const runOffsite = async () => {
    setBusy('offsite');
    try { await adminApi('/backup/offsite', { method: 'POST', body: {} }); toast({ title: 'تم رفع نسخة قاعدة البيانات إلى R2' }); reload(); } catch (x) { toast({ tone: 'error', title: x.message }); }
    setBusy('');
  };
  const b = data.backup;
  const offsite = data.offsite || {};
  const localDate = b?.at ? fmtDateTime(b.at.slice(0, 19).replace('T', ' ')) : '';
  const offsiteDate = offsite.last?.at ? fmtDateTime(offsite.last.at.slice(0, 19).replace('T', ' ')) : '';
  return (
    <Panel title="النسخ الاحتياطي" subtitle="النسخ المحلية منفصلة عن نسخة Cloudflare R2">
      <div className="space-y-4">
        <section>
          <p className="font-medium">نسخة على قرص السيرفر — قاعدة البيانات والصور</p>
          <p className="mt-1 text-sm text-muted">{data.backupDir ? (b ? 'آخر نسخة: ' + localDate + ' — ' + (b.bytes / 1048576).toFixed(1) + ' ميجا، صور جديدة: ' + (b.media?.copied || 0) : 'مفيش نسخة لسه — هتتاخد تلقائياً بعد تشغيل السيرفر بدقيقة.') : 'غير مفعّلة: اضبط BACKUP_DIR على مجلد مربوط بقرص دائم.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.backupDir && <Button size="sm" variant="outline" icon={DatabaseBackup} loading={busy === 'run'} onClick={run}>خد نسخة محلية دلوقتي</Button>}
            <Button size="sm" variant="outline" icon={Download} loading={busy === 'dl'} onClick={download}>تحميل نسخة من قاعدة البيانات</Button>
          </div>
        </section>
        <section className="border-t border-line pt-4">
          <p className="font-medium">نسخة خارج السيرفر على Cloudflare R2 — قاعدة البيانات فقط</p>
          <p className="mt-1 text-sm text-muted">{offsite.enabled ? (offsite.last ? 'آخر رفع ناجح: ' + offsiteDate + ' — ' + (offsite.last.bytes / 1048576).toFixed(1) + ' ميجا.' : 'الإعداد موجود، لكن لسه مفيش رفع ناجح مسجل. شغّل نسخة دلوقتي للتأكد.') : 'غير مفعّلة. اضبط R2_ACCOUNT_ID وBACKUP_R2_BUCKET وR2_ACCESS_KEY_ID وR2_SECRET_ACCESS_KEY، أو مفاتيح BACKUP_R2 المخصصة.'}</p>
          <p className="mt-2 text-[12px] text-muted">استخدم bucket منفصل وخاص (Private) مع صلاحية كتابة للمفاتيح. CF_AI_TOKEN خاص بالذكاء الاصطناعي ولا يصلح للنسخ الاحتياطي. نسخة R2 تشمل قاعدة البيانات فقط؛ الصور تحتاج BACKUP_DIR على قرص دائم.</p>
          <div className="mt-3">
            <Button size="sm" variant="outline" icon={DatabaseBackup} loading={busy === 'offsite'} disabled={!offsite.enabled} onClick={runOffsite}>ارفع نسخة R2 دلوقتي</Button>
          </div>
        </section>
        <p className="text-[12px] text-muted">النسخ على نفس القرص لا تحميك لو القرص اتمسح. احتفظ بنسخة إضافية على جهازك أو Google Drive.</p>
      </div>
    </Panel>
  );
}

const fmtBytes = (n) => {
  if (!Number.isFinite(Number(n))) return 'غير متاح';
  const units = ['بايت', 'KB', 'MB', 'GB', 'TB'];
  let value = Number(n), i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
  return `${value.toFixed(i < 2 ? 0 : 1)} ${units[i]}`;
};

function ResourcePanel() {
  const { data, error, loading, reload } = useAdminApi('/resources');
  const disk = data?.disk;
  const database = data?.database;
  const r2 = data?.r2;
  const diskPercent = disk?.totalBytes ? Math.min(100, disk.usedBytes / disk.totalBytes * 100) : 0;
  const standardGB = (r2?.standardBytes || 0) / (1024 ** 3);
  const freeGB = Math.max(0, 10 - standardGB);
  return (
    <Panel title="مساحة الاستضافة والتخزين" subtitle="قياس السيرفر مباشر؛ قياس R2 قد يتأخر عدة دقائق." className="lg:col-span-3">
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-36 w-full" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border border-line bg-secondary/30 p-4">
            <div className="mb-3 flex items-center gap-2"><HardDrive className="h-5 w-5 text-brand" /><h3 className="font-semibold">قرص السيرفر</h3></div>
            {disk?.totalBytes ? <>
              <p className="text-sm">المستخدم <b>{fmtBytes(disk.usedBytes)}</b> من <b>{fmtBytes(disk.totalBytes)}</b></p>
              <div className="my-3 h-2 overflow-hidden rounded-full bg-line"><div className={`h-full rounded-full ${diskPercent > 90 ? 'bg-sale' : 'bg-brand'}`} style={{ width: `${diskPercent}%` }} /></div>
              <p className="text-sm text-muted">المتاح: {fmtBytes(disk.freeBytes)} · {diskPercent.toFixed(1)}% مستخدم</p>
              <p className="mt-2 break-all text-xs text-muted" dir="ltr">{disk.path}</p>
              <p className="mt-2 text-xs text-muted">ده حجم نظام الملفات على قرص قاعدة البيانات؛ حجم القرص راجعه من لوحة الاستضافة (Hostinger).</p>
              {diskPercent >= 85 && <p className="mt-3 rounded-xl bg-sale/10 px-3 py-2 text-sm font-medium text-sale">المساحة قربت تمتلئ؛ راجع الملفات أو كبّر الـVolume.</p>}
            </> : <p className="text-sm text-muted">تعذر قراءة مساحة القرص{disk?.error ? `: ${disk.error}` : ' من السيرفر'}.</p>}
            <p className="mt-3 border-t border-line pt-3 text-sm text-muted">حجم قاعدة البيانات: <b className="text-fg">{database?.bytes != null ? fmtBytes(database.bytes) : 'غير متاح'}</b></p>
          </section>
          <section className="rounded-2xl border border-line bg-secondary/30 p-4">
            <div className="mb-3 flex items-center gap-2"><Database className="h-5 w-5 text-brand" /><h3 className="font-semibold">ذاكرة التطبيق</h3></div>
            <p className="text-sm">استهلاك العملية: <b>{fmtBytes(data?.memory?.rssBytes)}</b></p>
            <p className="mt-1 text-sm text-muted">ذاكرة JavaScript: {fmtBytes(data?.memory?.heapUsedBytes)} من {fmtBytes(data?.memory?.heapTotalBytes)}</p>
            <p className="mt-2 text-xs text-muted">ده استهلاك تطبيق Node نفسه، مش حد الذاكرة أو الفاتورة. راجع Metrics في لوحة الاستضافة (Hostinger) للحد الكامل.</p>
          </section>
          <section className="rounded-2xl border border-line bg-secondary/30 p-4">
            <div className="mb-3 flex items-center gap-2"><Cloud className="h-5 w-5 text-brand" /><h3 className="font-semibold">Cloudflare R2</h3></div>
            {r2?.standardBytes != null ? <>
              <p className="text-sm">Standard: <b>{fmtBytes(r2.standardBytes)}</b> · {Number(r2.standardObjects || 0).toLocaleString('ar-EG')} عنصر</p>
              {!!r2.infrequentAccessBytes && <p className="mt-1 text-sm">Infrequent Access: <b>{fmtBytes(r2.infrequentAccessBytes)}</b></p>}
              <div className="my-3 h-2 overflow-hidden rounded-full bg-line"><div className={`h-full rounded-full ${standardGB >= 10 ? 'bg-sale' : 'bg-brand'}`} style={{ width: `${Math.min(100, standardGB / 10 * 100)}%` }} /></div>
              <p className="text-sm text-muted">متبقي تقديري من 10 GB-month المجانية: {freeGB.toFixed(2)} GB-month.</p>
              <p className="mt-2 text-xs text-muted">الرقم يشمل كل buckets الحساب، وقد يتأخر. 10 GB-month حد مجاني للفوترة وليس حدًا يمنع التخزين؛ الفاتورة تعتمد متوسط التخزين خلال الشهر.</p>
              <p className="mt-2 text-xs text-muted">آخر قياس: {r2.measuredAt ? fmtDateTime(r2.measuredAt.slice(0, 19).replace('T', ' ')) : '—'}</p>
            </> : <p className="text-sm text-muted">{r2?.error ? `تعذر جلب قياس R2: ${r2.error}` : 'لإظهار القياس، اضبط CF_R2_METRICS_TOKEN بصلاحية قراءة R2. يستخدم CF_ACCOUNT_ID أو R2_ACCOUNT_ID.'}</p>}
          </section>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-3"><p className="text-xs text-muted">{data?.checkedAt ? `آخر فحص: ${fmtDateTime(data.checkedAt.slice(0, 19).replace('T', ' '))}` : ''}</p><Button size="xs" variant="outline" loading={loading} onClick={reload}>تحديث المساحة</Button></div>
    </Panel>
  );
}

const LINK_STATUS_AR = { none: 'غير مربوط', pending: 'قيد التجهيز', active: 'مفعّل', paused: 'موقوف' };

function StoreCashierRow({ link, systems, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ cashierId: link.cashierId || '', status: link.cashier_id || link.cashierId ? link.status : 'pending', note: link.note || '' });
  const [saving, setSaving] = useState(false);
  const [tools, setTools] = useState(false);
  const dirty = f.cashierId !== (link.cashierId || '') || f.note !== (link.note || '') || (f.cashierId && f.status !== link.status);
  const system = systems.find((c) => c.id === f.cashierId);
  const save = async () => {
    setSaving(true);
    try {
      await adminApi(`/cashier-sync/stores/${link.slug}`, { method: 'PUT', body: { cashierId: f.cashierId || null, status: f.status, note: f.note } });
      toast({ title: 'تم الحفظ' }); onSaved();
    } catch (x) { toast({ tone: 'error', title: x.message }); } finally { setSaving(false); }
  };
  return (
    <div className="grid gap-2 rounded-xl border border-fg/10 p-3 md:grid-cols-[1.2fr_1.4fr_1fr_1.6fr_auto] md:items-end">
      <div><p className="font-medium">{link.storeName}</p><p className="text-xs text-muted" dir="ltr">{link.slug}</p>{link.cashierId && <p className="text-xs text-muted">الاشتراك: {({ off: 'غير مفعّل', pending: 'قيد التجهيز', paused: 'موقوف', active: 'ساري', grace: 'فترة سماح', expired: 'منتهي' })[link.state] || link.state}{link.endsAt ? ` حتى ${link.endsAt}` : ''}</p>}</div>
      <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">نظام الكاشير</span>
        <Select value={f.cashierId} onChange={(e) => setF({ ...f, cashierId: e.target.value })}>
          <option value="">بدون</option>
          {systems.map((c) => <option key={c.id} value={c.id}>{c.name}{c.connector !== 'ready' ? ' · الربط المباشر قيد التنفيذ' : ''}</option>)}
        </Select></label>
      <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">الحالة</span>
        <Select value={f.status} disabled={!f.cashierId} onChange={(e) => setF({ ...f, status: e.target.value })}>
          {['pending', 'active', 'paused'].map((k) => <option key={k} value={k} disabled={k === 'active' && system?.connector !== 'ready'}>{LINK_STATUS_AR[k]}{k === 'active' && system?.connector !== 'ready' ? ' · اختار ملف أو API' : ''}</option>)}
        </Select></label>
      <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-muted">ملاحظة</span>
        <Input value={f.note} maxLength={300} placeholder={system?.id === 'other' ? 'اسم البرنامج' : system?.note || ''} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      <div className="flex gap-2">
        <Button size="sm" loading={saving} disabled={!dirty} onClick={save}>حفظ</Button>
        <Button size="sm" variant="outline" onClick={() => setTools((v) => !v)}>{tools ? 'إخفاء' : 'إدارة الربط'}</Button>
      </div>
      {tools && <CashierTools slug={link.slug} link={link} onSaved={onSaved} />}
    </div>
  );
}

function CashierSyncPanel() {
  const toast = useToast();
  const { data, loading, reload } = useAdminApi('/cashier-sync');
  return (
    <>
      <Panel title="ربط أنظمة الكاشير" subtitle="تحكم في إتاحة ميزة المزامنة على المنصة" className="lg:col-span-3">
        <div className="space-y-4">
          <Switch checked={!!data?.enabled} disabled={loading || !data} onChange={async (enabled) => {
            try { await adminApi('/cashier-sync', { method: 'PUT', body: { enabled } }); toast({ title: enabled ? 'تم تسجيل قرار الإطلاق' : 'تم إيقاف الإتاحة' }); reload(); }
            catch (x) { toast({ tone: 'error', title: x.message }); }
          }} label="قرار إطلاق الميزة" description="المفتاح مقفول افتراضياً. تغييره يسجل قرار الإطلاق فقط؛ لن تظهر للتجار أو تبدأ المزامنة قبل تنفيذ موصل مدعوم." />
          <p className="rounded-xl bg-fg/[0.04] p-3 text-sm text-muted">المتاح حاليًا: كاشير Twist، واستيراد ملف، وربط API عام. الربط المباشر مع باقي برامج الكاشير لسه قيد التنفيذ؛ استخدم الملف أو API لحد ما يتوفر موصل البرنامج.</p>
        </div>
      </Panel>
      <Panel title="كاشير كل محل" subtitle="اختر البرنامج اللي بيستخدمه المحل، وهنظبط الموصل المناسب له في الكود" className="lg:col-span-3">
        {!data ? <Skeleton className="h-40 w-full rounded-2xl" /> : (
          <div className="space-y-2">
            {data.links.length === 0 && <p className="text-sm text-muted">لا توجد محلات.</p>}
            {data.links.map((l) => <StoreCashierRow key={`${l.slug}:${l.cashierId}:${l.status}:${l.note}`} link={l} systems={data.systems} onSaved={reload} />)}
          </div>
        )}
      </Panel>
    </>
  );
}

function BrokenLinksPanel() {
  const { data, loading } = useAdminApi('/broken-links');
  const items = data?.items || [];
  return (
    <Panel title="الروابط المفقودة الأكثر طلباً (404)" subtitle="روابط الإعلانات أو الواتساب أو المنتجات المحذوفة اللي الزوار دخلوها وملاقوهاش" className="lg:col-span-3">
      {loading && !data ? <Skeleton className="h-32 w-full" /> : !items.length ? (
        <p className="py-4 text-sm text-muted">مفيش أي روابط مفقودة مسجلة حتى الآن.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="pb-2 text-start font-medium">الرابط</th>
                <th className="pb-2 text-center font-medium">عدد الزيارات</th>
                <th className="pb-2 text-start font-medium">آخر زيارة</th>
                <th className="pb-2 text-start font-medium">المصدر (Referrer)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.slice(0, 15).map((row, i) => (
                <tr key={i} className="hover:bg-secondary/40">
                  <td className="py-2.5 font-mono text-xs" dir="ltr">{row.path}</td>
                  <td className="py-2.5 text-center font-bold text-sale">{row.hits}</td>
                  <td className="py-2.5 text-xs text-muted" dir="ltr">{fmtDateTime(row.last_hit)}</td>
                  <td className="py-2.5 truncate max-w-xs text-xs text-muted" dir="ltr">{row.referrer || 'مباشر'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export default function System() {
  const [searchParams] = useSearchParams();
  const requestedSection = searchParams.get('section');
  const section = ['moda', 'visual', 'security', 'cashier', 'whatsapp'].includes(requestedSection) ? requestedSection : 'security';
  const { data, error, loading, reload } = useAdminApi('/status');
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const required = (data?.checks || []).filter((c) => !c.optional);
  const bad = required.filter((c) => !c.ok);
  return (
    <div>
      <PageHeader
        title={section === 'moda' ? 'المساعد الذكي' : section === 'whatsapp' ? 'واتساب' : section === 'visual' ? 'البحث المرئي' : section === 'cashier' ? 'ربط أنظمة الكاشير' : 'السيرفر والنسخ'}
        subtitle={section === 'moda' ? 'إعداداته، اقتراحاته، ومراجعتها وتعليمه' : section === 'whatsapp' ? 'التوكن والقوالب ورسائل الطلبات' : section === 'visual' ? 'إعدادات البحث بالصور' : section === 'cashier' ? 'إتاحة الميزة ومتابعة جاهزيتها' : 'جاهزية الموقع، النسخ الاحتياطي، وحالة التشغيل'}
      />
      {loading && !data ? <Skeleton className="h-64 w-full rounded-2xl" /> : (
        <div className="grid gap-4 lg:grid-cols-3">
          {section === 'security' && <>
          <Panel title="قائمة الجاهزية" className="lg:col-span-2" subtitle={bad.length ? `${bad.length} حاجة لازم تتظبط قبل الإنتاج` : 'كل الإعدادات الأساسية تمام'}>
            <ul className="space-y-3">
              {data.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-3">
                  {c.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : c.optional ? <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-sale" />}
                  <div><p className="font-medium">{c.label}</p>{!c.ok && <p className="text-[13px] text-muted">{c.fix}</p>}</div>
                </li>
              ))}
            </ul>
          </Panel>
          <BackupPanel data={data} reload={reload} />
          <AppReleasePanel />
          <ResourcePanel />
          <GeminiUsagePanel />
          <BrokenLinksPanel />
          <Panel title="السيرفر">
            <dl className="space-y-3 text-sm">
              {[['البيئة', data.env], ['Node', data.node], ['شغال من', uptime(data.uptimeSec)], ['تخزين الصور', data.mediaR2Enabled ? 'Cloudflare R2' : 'قرص السيرفر (R2 غير مفعّل)'], ['واتساب API', data.whatsappConfigured ? 'متوصل' : 'غير متوصل'], ['قالب واتساب', data.template], ['التسجيل العام', data.registrationOpen ? 'مفتوح' : 'مقفول']].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="font-medium" dir="ltr">{v}</dd></div>
              ))}
            </dl>
          </Panel>
          </>}
          {section === 'visual' && <VisualPanel />}
          {section === 'cashier' && <><CashierSyncPanel /><CashierGuidePanel /></>}
          {section === 'whatsapp' && (<><WhatsAppPanel /><div className="mt-4"><WaProductsPanel /></div><div className="mt-4"><WaCostPanel /></div></>)}
          {section === 'moda' && <>
          <StylistPanel />
          <ModaPromptsPanel />
          <ModaTestLabPanel />
          <ModaTrainingPanel />
          <LookOfDayPanel />
          </>}
        </div>
      )}
    </div>
  );
}
