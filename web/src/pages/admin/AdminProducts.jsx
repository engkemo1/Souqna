import { ageLabel } from '../../lib/childSize.js';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Package, AlertTriangle, CheckCircle2, Clock, Store as StoreIcon, Camera, Sparkles, Pencil, Trash2,
  ExternalLink, MessageCircle, Eye, EyeOff, Star, Check, X, RefreshCw, ShieldAlert, Tags, Filter, ImagePlus, Replace, Plus, Search,
} from 'lucide-react';
import { PageHeader, FilterTabs, SearchInput, Pagination, KpiCard } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import DeleteButton from './DeleteButton.jsx';
import BulkBar from '../../components/ui/BulkBar.jsx';
import Sheet, { ConfirmDialog } from '../../components/ui/Sheet.jsx';
import { Field, Input, Select, Textarea, Switch, Segmented } from '../../components/ui/Field.jsx';
import { QtyStepper } from '../../components/ui/Commerce.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { ColorGallery, LookStrip } from '../../components/dash/ProductLook.jsx';
import ColorsAdmin, { PhotoColorSelect } from '../../components/admin/ColorsAdmin.jsx';
import { sameHex } from '../../lib/colorPresets.js';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { ErrorState, EmptyState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { useDebounced } from '../../lib/hooks.js';
import { cx } from '../../components/ui/cx.js';
import { adminApi, adminUploadMany, useAdminApi, fmtMoney, fmtNum, fmtDateTime, useAdminDepartments, waLink } from './adminApi.js';

function fmtRelativeTime(sqlDate) {
  if (!sqlDate) return '';
  const ms = Date.parse(`${String(sqlDate).replace(' ', 'T')}Z`);
  if (!Number.isFinite(ms)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 2) return 'لسه نازل حالاً';
  if (diffMin < 60) return `منذ ${fmtNum(diffMin)} دقيقة`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${fmtNum(diffHr)} ساعة`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'منذ يوم';
  if (diffDays === 2) return 'منذ يومين';
  if (diffDays <= 10) return `منذ ${fmtNum(diffDays)} أيام`;
  return `منذ ${fmtNum(diffDays)} يوم`;
}

const QUALITY_BADGE = (q) => {
  if (q == null) return null;
  if (q >= 75) return { label: `جودة ممتازة (${q})`, cls: 'bg-emerald-500 text-white' };
  if (q >= 50) return { label: `جودة مقبولة (${q})`, cls: 'bg-amber-400 text-neutral-900' };
  return { label: `صورة ضعيفة (${q})`, cls: 'bg-red-600 text-white' };
};

const ISSUE_TONE = {
  critical: 'bg-red-100 text-red-950 border border-red-300',
  warning: 'bg-amber-100 text-amber-950 border border-amber-300',
  info: 'bg-sky-100 text-sky-950 border border-sky-300',
};

const ISSUE_INLINE_STYLE = {
  critical: { backgroundColor: '#FEE2E2', color: '#7F1D1D', borderColor: '#FCA5A5' },
  warning: { backgroundColor: '#FEF3C7', color: '#78350F', borderColor: '#FCD34D' },
  info: { backgroundColor: '#E0F2FE', color: '#0C4A6E', borderColor: '#7DD3FC' },
};

const STATUS_META = {
  active: { label: 'ظاهر في الموقع', tone: 'success' },
  draft: { label: 'موقوف من الظهور (مخفي)', tone: 'danger' },
  archived: { label: 'مؤرشف', tone: 'neutral' },
};

/** A live product in a suspended shop is not on the site at all. */
const statusMeta = (p) => (p.status === 'active' && p.store?.status && p.store.status !== 'active' ? { label: 'مش ظاهر: المحل موقوف', tone: 'danger' } : STATUS_META[p.status]);

const REVIEW_META = {
  approved: { label: 'تمت المعاينة ✓', tone: 'success' },
  flagged: { label: 'فيه مشكلة ⚠️', tone: 'danger' },
  pending: { label: 'بانتظار المعاينة', tone: 'warning' },
};

const QUICK_NOTE_TEMPLATES = [
  'الصور المضافة ملهاش علاقة بالمنتج — يا ريت ترفع صور المنتج الحقيقية.',
  'جودة الصورة ضعيفة أو مش واضحة — يا ريت ترفع صورة بإضاءة أوضح.',
  'اسم المنتج مش واضح — يا ريت تكتب نوع القطعة واللون أو الخامة (مثال: فستان سهرة ستان كحلي).',
  'القسم المختار ملهوش علاقة بالمنتج — يا ريت تختار القسم الصحيح.',
  'يا ريت تضيف المقاسات المتاحة ووصف الخامة عشان العملاء تقدر تطلب.',
];

function buildWhatsAppModerationMessage(p, customNote, selectedFlags, issueTypes) {
  const storeName = p.store?.name_ar || 'المحل';
  const issueMap = new Map((issueTypes || []).map((i) => [i.code, i.label]));
  const reasons = [
    ...(p.moderation?.issues || []).map((i) => i.detail || i.label),
    ...(selectedFlags || []).map((c) => issueMap.get(c)).filter(Boolean),
  ];
  const uniqueReasons = [...new Set(reasons)];
  const editUrl = typeof window !== 'undefined' ? `${window.location.origin}/dashboard/products/${p.id}` : `/dashboard/products/${p.id}`;
  const lines = [
    `أهلاً ${storeName} 👋،`,
    `بخصوص منتج «${p.name_ar}» على منصة Twist:`,
  ];
  if (customNote?.trim()) {
    lines.push(`\n💬 ملاحظة إدارة المنصة:\n${customNote.trim()}`);
  }
  if (uniqueReasons.length) {
    lines.push('\nالملاحظات المطلوب تعديلها:');
    uniqueReasons.forEach((r) => lines.push(`• ${r}`));
  }
  lines.push(`\nتقدر تدخل تعدّل المنتج مباشرة من لوحة تحكم المحل من هنا:\n${editUrl}`);
  return lines.join('\n');
}

function AdminNoteDialog({ product, onClose, onSaved, issueTypes }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [flags, setFlags] = useState([]);
  const [hideProduct, setHideProduct] = useState(false);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!product) return;
    setNote(product.moderation?.reviewNote || '');
    setFlags(product.moderation?.manualFlags || []);
    setHideProduct(product.status === 'draft');
  }, [product]);

  if (!product) return <Sheet open={false} onClose={onClose} />;

  const toggleFlag = (code) => {
    setFlags((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const appendTemplate = (tpl) => {
    setNote((prev) => (prev.trim() ? `${prev.trim()}\n${tpl}` : tpl));
  };

  const submit = async (sendWa = false) => {
    setBusy(sendWa ? 'wa' : 'save');
    try {
      const body = {
        review_note: note.trim() || null,
        admin_flags: flags,
        review_status: note.trim() || flags.length || hideProduct ? 'flagged' : 'pending',
        status: hideProduct ? 'draft' : product.status,
      };
      const res = await adminApi(`/products/${product.id}`, { method: 'PATCH', body });
      toast({
        title: hideProduct
          ? 'تم إرسال الكومنت للوحة المحل وإيقاف ظهور المنتج مؤقتاً ✅'
          : 'تم حفظ الكومنت وهيظهر لصاحب المحل على المنتج في لوحته ✅',
      });
      if (sendWa && product.store?.whatsapp) {
        const url = waLink(product.store.whatsapp, buildWhatsAppModerationMessage(product, note, flags, issueTypes));
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      onSaved(res.product);
      onClose();
    } catch (e) {
      toast({ tone: 'error', title: e.message || 'تعذر حفظ الكومنت' });
    }
    setBusy('');
  };

  return (
    <Sheet
      open={!!product}
      onClose={onClose}
      title={`كومنت لصاحب المحل: ${product.name_ar}`}
      description={`محل: ${product.store?.name_ar} ${product.store?.owner_name ? `(${product.store.owner_name})` : ''} — الكومنت هيظهرله فوراً في لوحة تحكم المحل على المنتج ده`}
      side="end"
      size="md"
      footer={(
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => submit(false)}
            loading={busy === 'save'}
            className="flex-1"
          >
            حفظ الكومنت في لوحة المحل ✓
          </Button>
          {product.store?.whatsapp && (
            <Button
              variant="outline"
              icon={MessageCircle}
              onClick={() => submit(true)}
              loading={busy === 'wa'}
              className="!border-emerald-600/50 !bg-emerald-50 !text-emerald-950 hover:!bg-emerald-100"
              style={{ backgroundColor: '#ECFDF5', color: '#064E3B', borderColor: '#6EE7B7' }}
            >
              حفظ + إرسال واتساب للمحل 💬
            </Button>
          )}
        </div>
      )}
    >
      <div className="space-y-4 py-4">
        <Field
          label="اكتب الكومنت / التعديل المطلوب من صاحب المحل"
          hint="هيظهر لصاحب المحل في تنبيه واضح فوق المنتج في صفحة المنتجات وصفحة تعديل المنتج"
        >
          <Textarea
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثال: يا ريت تغيّر الصورة التانية لأنها مش واضحة، وتكتب اسم الموديل والخامة بالتفصيل…"
          />
        </Field>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted">جُمل سريعة جاهزة (اضغط لإضافتها في الكومنت):</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_NOTE_TEMPLATES.map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => appendTemplate(tpl)}
                className="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-start text-xs font-medium hover:bg-fg/[0.05]"
              >
                + {tpl}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted">تحديد نوع المشكلة (تظهر كعلامات على المنتج):</p>
          <div className="flex flex-wrap gap-1.5">
            {(issueTypes || []).filter((it) => it.manual).map((it) => {
              const on = flags.includes(it.code);
              return (
                <button
                  key={it.code}
                  type="button"
                  onClick={() => toggleFlag(it.code)}
                  className={cx(
                    'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition',
                    on ? 'bg-red-600 text-white' : 'border border-line-strong bg-canvas text-fg hover:bg-fg/[0.05]',
                  )}
                >
                  {on && <Check className="h-3 w-3" />}
                  {it.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-3.5">
          <Switch
            checked={hideProduct}
            onChange={setHideProduct}
            label="إيقاف ظهور المنتج من الموقع لحد ما صاحب المحل يعدّله"
            description="لو فعّلت الاختيار ده، المنتج هيتحول لمخفي ومش هيظهر للعملاء غير لما يتعدل ويتراجع"
          />
        </div>
      </div>
    </Sheet>
  );
}

function SmartFixDialog({ product, onClose, onSaved, depts }) {
  const toast = useToast();
  const [checked, setChecked] = useState({});
  const [custom, setCustom] = useState({});
  const [enhancePhotos, setEnhancePhotos] = useState(false);
  const [busy, setBusy] = useState('');

  const sf = product?.moderation?.smartFix;
  const fields = sf?.fields || {};
  const hasWeakPhoto = Boolean(product?.moderation?.issues?.some((i) => i.code === 'weak_photo') || (product?.primary_quality != null && product.primary_quality < 65));

  useEffect(() => {
    if (!product) return;
    const f = product.moderation?.smartFix?.fields || {};
    setChecked({
      department: Boolean(f.department),
      name_ar: Boolean(f.name_ar),
      description_ar: Boolean(f.description_ar),
      sizes: false, // suggested sizes are a guess: only applied when the admin turns them on
      moda_key: Boolean(f.moda_key || f.audience),
    });
    setCustom({
      department: f.department || product.department || '',
      name_ar: f.name_ar || product.name_ar || '',
      description_ar: f.description_ar || product.description_ar || '',
      sizes_text: (f.sizes || product.sizes || []).join('، '),
    });
    setEnhancePhotos(Boolean(product.moderation?.issues?.some((i) => i.code === 'weak_photo')));
  }, [product]);

  if (!product) return <Sheet open={false} onClose={onClose} />;

  const activeDepts = depts.list.filter((d) => d.active);
  const toggleKey = (k) => setChecked((prev) => ({ ...prev, [k]: !prev[k] }));

  const apply = async (approveAfter = true) => {
    setBusy(approveAfter ? 'approve' : 'save');
    try {
      const selectedKeys = [];
      const customFields = {};
      if (checked.department && custom.department) {
        selectedKeys.push('department');
        customFields.department = custom.department;
      }
      if (checked.name_ar && custom.name_ar.trim()) {
        selectedKeys.push('name_ar', 'name_en');
        customFields.name_ar = custom.name_ar.trim();
      }
      if (checked.description_ar && custom.description_ar.trim()) {
        selectedKeys.push('description_ar');
        customFields.description_ar = custom.description_ar.trim();
      }
      if (checked.sizes && custom.sizes_text.trim()) {
        const parsedSizes = custom.sizes_text.split(/[,،\s-]+/).map((s) => s.trim()).filter(Boolean);
        if (parsedSizes.length) {
          selectedKeys.push('sizes');
          customFields.sizes = parsedSizes;
        }
      }
      if (checked.moda_key) {
        if (fields.moda_key) selectedKeys.push('moda_key');
        if (fields.audience) selectedKeys.push('audience');
      }

      const res = await adminApi(`/products/${product.id}/smart-fix`, {
        method: 'POST',
        body: {
          selected_keys: selectedKeys,
          custom_fields: customFields,
          enhance_photos: enhancePhotos,
          approve: approveAfter,
        },
      });
      toast({
        title: approveAfter
          ? `تم إصلاح بيانات «${res.product.name_ar}» واعتماده بنجاح ✨`
          : `تم تطبيق الإصلاحات الذكية على «${res.product.name_ar}» ✨`,
      });
      onSaved(res.product);
      onClose();
    } catch (e) {
      toast({ tone: 'error', title: e.message || 'تعذر تطبيق الإصلاح الذكي' });
    }
    setBusy('');
  };

  return (
    <Sheet
      open={!!product}
      onClose={onClose}
      title={`✨ المساعد الذكي لتصليح المنتج: ${product.name_ar}`}
      description={`محل: ${product.store?.name_ar} — مراجعة وتصليح تلقائي مؤكد ١٠٠٪ من قاموس المنصة وبيانات المنتج (اختار البنود اللي تحب تطبّقها)`}
      side="end"
      size="md"
      footer={(
        <div className="flex flex-wrap gap-2">
          <Button
            icon={Sparkles}
            onClick={() => apply(true)}
            loading={busy === 'approve'}
            className="flex-1"
          >
            تطبيق الإصلاحات واعتماد المنتج ✓
          </Button>
          <Button
            variant="outline"
            onClick={() => apply(false)}
            loading={busy === 'save'}
          >
            تطبيق بدون اعتماد
          </Button>
        </div>
      )}
    >
      <div className="space-y-4 py-4">
        <div
          className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-950"
          style={{ backgroundColor: '#ECFDF5', color: '#064E3B', borderColor: '#6EE7B7' }}
        >
          <p className="font-bold">إزاي بيشتغل المساعد الذكي؟</p>
          <p className="mt-1">
            بيحلل اسم المنتج وخامته وأقسام المحل ويقترح تصليحات مؤكدة ١٠٠٪ بدون أي تخمين عشوائي. تقدر تعدّل أي حقل أو تلغي علامة الصح من أي بند مش عاوزه قبل الحفظ.
          </p>
        </div>

        {/* 1. Department Fix */}
        {(fields.department || !product.department) && (
          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={Boolean(checked.department)}
                onChange={() => toggleKey('department')}
                className="mt-1 h-4 w-4 rounded accent-[rgb(var(--c-primary))]"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-sm font-bold">تظبيط قسم المنصة الصحيح</span>
                  <span className="text-xs text-muted">
                    الحالي: <strong className="text-red-700">{product.department_label || 'بدون قسم'}</strong>
                  </span>
                </div>
                <Select
                  size="sm"
                  value={custom.department || ''}
                  onChange={(e) => {
                    setCustom({ ...custom, department: e.target.value });
                    setChecked({ ...checked, department: true });
                  }}
                >
                  <option value="">— اختر القسم —</option>
                  {activeDepts.map((d) => (
                    <option key={d.slug} value={d.slug}>{depts.label(d.slug)}</option>
                  ))}
                </Select>
              </div>
            </label>
          </div>
        )}

        {/* 2. Product Name Clarity Fix */}
        {fields.name_ar && (
          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={Boolean(checked.name_ar)}
                onChange={() => toggleKey('name_ar')}
                className="mt-1 h-4 w-4 rounded accent-[rgb(var(--c-primary))]"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-sm font-bold">توضيح وتظبيط اسم المنتج</span>
                  <span className="text-xs text-muted">قبل: «{product.name_ar}»</span>
                </div>
                <Input
                  value={custom.name_ar || ''}
                  onChange={(e) => {
                    setCustom({ ...custom, name_ar: e.target.value });
                    setChecked({ ...checked, name_ar: true });
                  }}
                />
              </div>
            </label>
          </div>
        )}

        {/* 3. Auto-Generated Factual Description */}
        {(fields.description_ar || !product.description_ar || product.description_ar.length < 15) && (
          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={Boolean(checked.description_ar)}
                onChange={() => toggleKey('description_ar')}
                className="mt-1 h-4 w-4 rounded accent-[rgb(var(--c-primary))]"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-sm font-bold">كتابة وصف تفصيلي للمنتج (تلقائي من بياناته)</span>
                  <span className="text-xs text-emerald-700 font-semibold">يحل مشكلة «من غير وصف»</span>
                </div>
                <Textarea
                  rows={3}
                  value={custom.description_ar || ''}
                  onChange={(e) => {
                    setCustom({ ...custom, description_ar: e.target.value });
                    setChecked({ ...checked, description_ar: true });
                  }}
                />
              </div>
            </label>
          </div>
        )}

        {/* 4. Standard Sizes Suggestion */}
        {fields.sizes?.length > 0 && (
          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={Boolean(checked.sizes)}
                onChange={() => toggleKey('sizes')}
                className="mt-1 h-4 w-4 rounded accent-[rgb(var(--c-primary))]"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-sm font-bold">إضافة المقاسات القياسية المناسبة للقطعة</span>
                  <span className="text-xs text-amber-700 font-semibold">اقتراح عام، مش مقاسات المحل الفعلية. فعّله بس لو متأكد منها.</span>
                </div>
                <Input
                  value={custom.sizes_text || ''}
                  onChange={(e) => {
                    setCustom({ ...custom, sizes_text: e.target.value });
                    setChecked({ ...checked, sizes: true });
                  }}
                  placeholder="مثال: M، L، XL، XXL"
                />
              </div>
            </label>
          </div>
        )}

        {/* 5. Garment Type & Audience */}
        {(fields.moda_key || fields.audience) && (
          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={Boolean(checked.moda_key)}
                onChange={() => toggleKey('moda_key')}
                className="mt-1 h-4 w-4 rounded accent-[rgb(var(--c-primary))]"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">ربط نوع القطعة والفئة بمحرك البحث وتويلا</p>
                <p className="mt-1 text-xs text-muted">
                  {fields.moda_label && <span>نوع القطعة: <strong className="text-fg">{fields.moda_label}</strong> · </span>}
                  {fields.audience_label && <span>الفئة: <strong className="text-fg">{fields.audience_label}</strong></span>}
                </p>
              </div>
            </label>
          </div>
        )}

        {/* 6. Photo Quality Enhancement */}
        {hasWeakPhoto && (
          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={enhancePhotos}
                onChange={(e) => setEnhancePhotos(e.target.checked)}
                className="mt-1 h-4 w-4 rounded accent-[rgb(var(--c-primary))]"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">تحسين إضاءة ووضوح صور المنتج تلقائياً ✨</p>
                <p className="mt-1 text-xs text-muted">
                  تفتيح الإضاءة وزيادة وضوح التفاصيل (Sharpness & Contrast) واختيار أفضل صورة كغلاف رئيسي للمنتج.
                </p>
              </div>
            </label>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** اختيار قسم بالبحث: بتكتب جزء من الاسم (أو الأب) وتختار من النتايج. */
function DeptSearch({ value, onChange, options }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const current = options.find((o) => o.slug === value);
  const norm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْ]/g, '');
  const t = norm(term).trim();
  const list = (t ? options.filter((o) => t.split(/\s+/).every((w) => norm(`${o.label} ${o.slug}`).includes(w))) : options).slice(0, 60);
  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl border border-line-strong bg-canvas px-3 py-2">
        <Search className="h-4 w-4 shrink-0 text-muted" />
        <input
          value={open ? term : (current?.label || '')}
          placeholder="ابحث عن قسم… (مثلاً: أحذية، أطفال، حريمي)"
          onFocus={() => { setTerm(''); setOpen(true); }}
          onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        {value && (
          <button type="button" className="text-xs text-muted hover:text-fg" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(''); setTerm(''); }}>مسح</button>
        )}
      </div>
      {open && (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-canvas p-1 shadow-lg">
          {list.length === 0 && <li className="px-3 py-2 text-sm text-muted">مفيش قسم بالاسم ده</li>}
          {list.map((o) => (
            <li key={o.slug}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(o.slug); setOpen(false); setTerm(''); }}
                className={cx('block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-fg/[0.06]', o.slug === value && 'bg-fg/[0.08] font-bold')}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const QUICK_SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL', '36', '38', '40', '42', '44'];

/** تحكم كامل في المقاسات: تعديل الاسم، حذف، إضافة (بعدة مقاسات مرة واحدة)، والمخزون لكل مقاس. التغييرات بتتبعت مع «حفظ». */
function VariantsAdmin({ p, colors, varStocks, setVarStocks, vEdit, setVEdit, colorName, stock, setStock }) {
  // the stock rows of a colour taken off leave with it
  const kept = (p.variants || []).filter((v) => !vEdit.removed.includes(v.id) && (!v.color || !colors.length || colors.some((c) => sameHex(c.was, v.color) || sameHex(c.hex, v.color))));
  const [sizesText, setSizesText] = useState('');
  const [color, setColor] = useState('');
  const [qty, setQty] = useState(0);
  const hexNow = (v) => colors.find((c) => c.was && sameHex(c.was, v.color))?.hex || v.color;
  const addSizes = (list) => {
    const sizes = [...new Set(list.map((x) => String(x).trim()).filter(Boolean))];
    if (!sizes.length) return;
    setVEdit((e) => ({ ...e, added: [...e.added, ...sizes.map((size) => ({ k: `${Date.now()}-${Math.random()}`, size, color: color || null, stock: Number(qty) || 0 }))] }));
    setSizesText('');
  };
  const rename = (v, patch) => setVEdit((e) => ({ ...e, renames: { ...e.renames, [v.id]: { size: v.size || '', color: v.color || null, ...(e.renames[v.id] || {}), ...patch } } }));
  const none = !kept.length && !vEdit.added.length;
  return (
    <div className="space-y-3">
      {none ? (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted">الكمية المتاحة (من غير مقاسات)</span>
          <QtyStepper min={0} max={9999} value={Number(stock) || 0} onChange={setStock} />
        </div>
      ) : (
        <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {kept.map((v) => {
            const r = vEdit.renames[v.id];
            return (
              <li key={v.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  {v.color && colors.length > 0 && <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: hexNow(v) }} />}
                  <span className="truncate">{colors.length > 0 && colorName(v.color)}</span>
                  <input
                    value={r ? r.size : (v.size || '')}
                    onChange={(e) => rename(v, { size: e.target.value })}
                    placeholder="المقاس"
                    className="w-20 rounded border border-line-strong bg-canvas px-2 py-1 text-xs font-bold"
                  />
                </span>
                <span className="flex items-center gap-2">
                  <QtyStepper size="sm" min={0} max={9999} value={varStocks[v.id] ?? 0} onChange={(n) => setVarStocks((s) => ({ ...s, [v.id]: n }))} />
                  <button type="button" aria-label="حذف المقاس" className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" onClick={() => setVEdit((e) => ({ ...e, removed: [...e.removed, v.id] }))}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </span>
              </li>
            );
          })}
          {vEdit.added.map((a) => (
            <li key={a.k} className="flex items-center justify-between gap-2 bg-emerald-50/60 px-3 py-2 text-sm">
              <span className="flex items-center gap-2">
                {a.color && <span className="h-3.5 w-3.5 rounded-full ring-1 ring-black/15" style={{ background: a.color }} />}
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-bold text-emerald-900">جديد · {[colorName(a.color), a.size && ageLabel(a.size, 'ar')].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="flex items-center gap-2">
                <QtyStepper size="sm" min={0} max={9999} value={a.stock} onChange={(n) => setVEdit((e) => ({ ...e, added: e.added.map((x) => (x.k === a.k ? { ...x, stock: n } : x)) }))} />
                <button type="button" aria-label="شيل" className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" onClick={() => setVEdit((e) => ({ ...e, added: e.added.filter((x) => x.k !== a.k) }))}>
                  <X className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {vEdit.removed.length > 0 && (
        <p className="text-xs text-red-700">
          هيتحذف {fmtNum(vEdit.removed.length)} مقاس عند الحفظ.{' '}
          <button type="button" className="font-bold underline" onClick={() => setVEdit((e) => ({ ...e, removed: [] }))}>تراجع</button>
        </p>
      )}
      <div className="space-y-2 rounded-xl border border-dashed border-line-strong p-3">
        <p className="text-xs font-bold">إضافة مقاسات</p>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_SIZES.map((sz) => (
            <button key={sz} type="button" onClick={() => addSizes([sz])} className="rounded-full border border-line-strong px-2.5 py-1 text-xs font-semibold hover:bg-fg/[0.06]">+ {sz}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={sizesText}
            onChange={(e) => setSizesText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSizes(sizesText.split(/[,،\s]+/)); } }}
            placeholder="مقاسات بفاصلة: 2-3 سنين، 4-5 سنين"
            className="min-w-[10rem] flex-1 rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm"
          />
          {colors.length > 0 && (
            <select value={color} onChange={(e) => setColor(e.target.value)} className="rounded-lg border border-line-strong bg-canvas px-2 py-2 text-sm">
              <option value="">بدون لون</option>
              {colors.map((c) => <option key={c.hex} value={c.hex}>{c.name_ar || c.name_en || c.hex}</option>)}
            </select>
          )}
          <QtyStepper size="sm" min={0} max={9999} value={qty} onChange={setQty} />
          <Button size="sm" variant="outline" icon={Plus} onClick={() => addSizes(sizesText.split(/[,،]+/))} disabled={!sizesText.trim()}>إضافة</Button>
        </div>
        <p className="text-[11px] text-muted">اكتب مقاس أو أكتر بفاصلة (،) واضغط إضافة. التغييرات (حذف / تعديل / إضافة) بتتحفظ مع زرار «حفظ».</p>
      </div>
    </div>
  );
}

function AdminProductSheet({ productId, onClose, onSaved, depts, issueTypes, audiences, modaTypes }) {
  const toast = useToast();
  const { data, error, loading, reload } = useAdminApi(productId ? `/products/${productId}` : null);
  const p = productId && data?.product?.id === productId ? data.product : null;

  const [form, setForm] = useState(null);
  const [varStocks, setVarStocks] = useState({});
  const [removedMedia, setRemovedMedia] = useState([]);
  const [primaryMediaId, setPrimaryMediaId] = useState(null);
  const [origPreview, setOrigPreview] = useState({});
  const [busy, setBusy] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const [zoomMedia, setZoomMedia] = useState(null);
  const [photoStyle, setPhotoStyle] = useState('asis'); // must stay above the early return below (hooks order)
  const [vEdit, setVEdit] = useState({ removed: [], renames: {}, added: [] });
  const [cols, setCols] = useState([]); // the colours being edited; `was` = the code each one had when the page opened
  const [photoCol, setPhotoCol] = useState({}); // photo id → colour code

  useEffect(() => {
    if (!p) {
      setForm(null);
      return;
    }
    setForm({
      name_ar: p.name_ar || '',
      name_en: p.name_en || '',
      description_ar: p.description_ar || '',
      price: String(p.price ?? ''),
      compare_at_price: p.compare_at_price ? String(p.compare_at_price) : '',
      stock: Number(p.stock ?? 0),
      status: p.status || 'active',
      featured: Boolean(p.featured),
      department: p.department || '',
      category_id: p.category_id ? String(p.category_id) : '',
      audience: p.audience || '',
      moda_key: p.moda_key || '',
      review_note: p.moderation?.reviewNote || '',
      admin_flags: p.moderation?.manualFlags || [],
    });
    setVarStocks(Object.fromEntries((p.variants || []).map((v) => [v.id, v.stock])));
    setVEdit({ removed: [], renames: {}, added: [] });
    setRemovedMedia([]);
    setCols((p.colors || []).map((c) => ({ ...c, was: c.hex })));
    setPhotoCol(Object.fromEntries((p.media || []).map((m) => [m.id, m.color_hex || null])));
    const prim = (p.media || []).find((m) => m.is_primary)?.id || p.media?.[0]?.id || null;
    setPrimaryMediaId(prim);
    setOrigPreview({});
  }, [p]);

  if (!productId) return <Sheet open={false} onClose={onClose} />;

  const activeDepts = depts.list.filter((d) => d.active);
  const visibleMedia = (p?.media || []).filter((m) => !removedMedia.includes(m.id));
  const hasVariants = (p?.variants || []).length > 0;

  const toggleFlag = (code) => {
    if (!form) return;
    const exists = form.admin_flags.includes(code);
    setForm({
      ...form,
      admin_flags: exists ? form.admin_flags.filter((c) => c !== code) : [...form.admin_flags, code],
    });
  };

  // a new colour gets a stock row for every size (0 until someone types the quantity); the first colour takes the stock that has no colour yet
  const addColor = (c) => {
    const kept = (p.variants || []).filter((v) => !vEdit.removed.includes(v.id));
    const plain = [...kept, ...vEdit.added].filter((v) => !v.color);
    setCols((l) => [...l, c]);
    setVEdit((e) => {
      if (!cols.length && plain.length) return { ...e, renames: { ...e.renames, ...Object.fromEntries(kept.filter((v) => !v.color).map((v) => [v.id, { size: v.size || '', ...(e.renames[v.id] || {}), color: c.hex }])) }, added: e.added.map((a) => (a.color ? a : { ...a, color: c.hex })) };
      const sizes = [...new Set([...kept, ...e.added].map((v) => (e.renames[v.id]?.size ?? v.size) || ''))];
      return { ...e, added: [...e.added, ...(sizes.length ? sizes : ['']).map((size) => ({ k: `${Date.now()}-${Math.random()}`, size, color: c.hex, stock: !kept.length && !e.added.length ? Number(form.stock) || 0 : 0 }))] };
    });
  };
  const changeColor = (i, patch) => {
    const old = cols[i].hex;
    if (patch.hex && patch.hex !== old) {
      if (cols.some((c, x) => x !== i && sameHex(c.hex, patch.hex))) return;
      setPhotoCol((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, sameHex(v, old) ? patch.hex : v])));
      setVEdit((e) => ({ ...e, added: e.added.map((a) => (sameHex(a.color, old) ? { ...a, color: patch.hex } : a)), renames: Object.fromEntries(Object.entries(e.renames).map(([k, r]) => [k, sameHex(r.color, old) ? { ...r, color: patch.hex } : r])) }));
    }
    setCols((l) => l.map((c, x) => (x === i ? { ...c, ...patch } : c)));
  };
  const removeColor = (i) => {
    const gone = cols[i].hex;
    setPhotoCol((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, sameHex(v, gone) ? null : v])));
    setVEdit((e) => ({ ...e, added: e.added.filter((a) => !sameHex(a.color, gone)), renames: Object.fromEntries(Object.entries(e.renames).map(([k, r]) => [k, sameHex(r.color, gone) ? { ...r, color: null } : r])) }));
    setCols((l) => l.filter((_, x) => x !== i));
  };

  const removePhoto = (mid) => {
    const nextRemoved = [...removedMedia, mid];
    setRemovedMedia(nextRemoved);
    if (primaryMediaId === mid) {
      const rem = (p?.media || []).filter((m) => !nextRemoved.includes(m.id));
      setPrimaryMediaId(rem[0]?.id || null);
    }
  };

  const restorePhotos = () => {
    setRemovedMedia([]);
    const prim = (p?.media || []).find((m) => m.is_primary)?.id || p?.media?.[0]?.id || null;
    setPrimaryMediaId(prim);
  };

  const applySuggestion = () => {
    if (!p || !form) return;
    const sf = p.moderation?.smartFix?.fields || {};
    setForm({
      ...form,
      name_ar: sf.name_ar || form.name_ar,
      name_en: sf.name_en || form.name_en,
      description_ar: (!form.description_ar || form.description_ar.trim().length < 15) && sf.description_ar ? sf.description_ar : form.description_ar,
      department: sf.department || p.moderation?.suggestedDepartment?.slug || form.department,
      moda_key: sf.moda_key || p.moderation?.suggestedModa?.key || form.moda_key,
      audience: sf.audience || p.moderation?.suggestedAudience || form.audience,
      sizes: sf.sizes || form.sizes,
    });
    toast({ title: '✨ تم ملء وتصليح البيانات الناقصة تلقائياً — راجعها واضغط حفظ للتأكيد' });
  };

  const uploadPhotos = async (fileList, replaceId = 0) => {
    const files = [...(fileList || [])].filter((f) => /^image\//.test(f.type));
    if (!p || !files.length) return;
    setBusy(replaceId ? `replace-${replaceId}` : 'upload');
    try {
      const r = await adminUploadMany(`/products/${p.id}/photos`, files, { style: photoStyle, ...(replaceId ? { replace: replaceId } : {}) });
      toast({ title: replaceId ? 'اتبدّلت الصورة ✅' : `اتضافت ${fmtNum(r.added || files.length)} صورة ✅` });
      reload();
      onSaved(r.product);
    } catch (e) {
      toast({ tone: 'error', title: e.message || 'تعذر رفع الصورة' });
    }
    setBusy('');
  };

  const handleEnhancePhotos = async () => {
    if (!p) return;
    setBusy('enhance');
    try {
      const r = await adminApi(`/products/${p.id}/enhance-photos`, { method: 'POST' });
      if (!r.enhanced) toast({ tone: 'error', title: 'مفيش صورة اتحسّنت: الملف الأصلي مش متاح أو الصور جودتها كويسة أصلاً. الصور زي ما هي.' });
      else toast({ title: `✨ تم تحسين ${fmtNum(r.enhanced)} صورة. الصور الأصلية لسه محفوظة.` });
      reload();
      onSaved(r.product);
    } catch (e) {
      toast({ tone: 'error', title: e.message || 'تعذر تحسين الصور' });
    }
    setBusy('');
  };

  const save = async (mode = 'save') => {
    if (!p || !form) return;
    setBusy(mode);
    try {
      const body = {
        name_ar: form.name_ar.trim(),
        name_en: form.name_en.trim() || form.name_ar.trim(),
        description_ar: form.description_ar.trim(),
        price: Number(form.price),
        compare_at_price: form.compare_at_price ? Number(form.compare_at_price) : null,
        status: mode === 'flag_hide' ? 'draft' : form.status,
        featured: Boolean(form.featured),
        department: form.department || null,
        category_id: form.category_id ? Number(form.category_id) : null,
        audience: form.audience || null,
        moda_key: form.moda_key || null,
        sizes: Array.isArray(form.sizes) && form.sizes.length ? form.sizes : undefined,
        review_note: form.review_note.trim() || null,
        admin_flags: mode === 'approve' ? [] : form.admin_flags,
        remove_media_ids: removedMedia.length ? removedMedia : undefined,
        primary_media_id: primaryMediaId,
      };
      if (mode === 'approve') body.review_status = 'approved';
      else if (mode === 'flag_hide' || mode === 'flag') body.review_status = 'flagged';

      const colorsChanged = JSON.stringify(cols.map((c) => [c.hex, c.name_ar.trim()])) !== JSON.stringify((p.colors || []).map((c) => [c.hex, c.name_ar]));
      if (colorsChanged) {
        if (cols.some((c) => !c.name_ar.trim())) throw new Error('اكتب اسم كل لون.');
        body.colors = cols.map((c) => ({ hex: c.hex, name_ar: c.name_ar.trim(), name_en: (c.name_en || '').trim() || undefined, was: c.was && !sameHex(c.was, c.hex) ? c.was : undefined }));
      }
      if ((p.media || []).some((m) => (m.color_hex || null) !== (photoCol[m.id] || null))) body.media_colors = Object.fromEntries((p.media || []).filter((m) => !removedMedia.includes(m.id)).map((m) => [m.id, photoCol[m.id] || null]));
      const lastColorGone = colorsChanged && !cols.length; // the server adds up the stock of each size
      const keptV = (p.variants || []).filter((v) => !vEdit.removed.includes(v.id) && (!v.color || !cols.length || cols.some((c) => sameHex(c.was, v.color) || sameHex(c.hex, v.color))));
      const adds = vEdit.added.filter((a) => String(a.size).trim() || a.color).map((a) => ({ size: String(a.size).trim(), color: a.color || null, stock: Number(a.stock) || 0 }));
      const renames = keptV.filter((v) => vEdit.renames[v.id] && (String(vEdit.renames[v.id].size).trim() !== String(v.size || '').trim() || (!v.color && vEdit.renames[v.id].color)))
        .map((v) => ({ id: v.id, size: String(vEdit.renames[v.id].size).trim(), ...(!v.color && vEdit.renames[v.id].color ? { color: vEdit.renames[v.id].color } : {}) }));
      if (vEdit.removed.length || renames.length || adds.length) body.variants_edit = { remove: vEdit.removed.length ? vEdit.removed : undefined, rename: renames.length ? renames : undefined, add: adds.length ? adds : undefined };
      if (keptV.length && !lastColorGone) body.variants_stock = keptV.map((v) => ({ id: v.id, stock: Number(varStocks[v.id] ?? v.stock) }));
      if (!keptV.length && !adds.length && !lastColorGone) body.stock = Number(form.stock) || 0;

      const res = await adminApi(`/products/${p.id}`, { method: 'PATCH', body });
      toast({
        title: mode === 'approve'
          ? 'تم حفظ التعديلات واعتماد معاينة المنتج ✅'
          : mode === 'flag_hide'
            ? 'تم تعليم المنتج وتحويله لمسودة مؤقتاً ⚠️'
            : 'تم حفظ تعديلات المنتج من أدمن تويست ✅',
      });
      onSaved(res.product);
      if (mode === 'approve' || mode === 'flag_hide') onClose();
      else reload();
    } catch (e) {
      toast({ tone: 'error', title: e.message || 'تعذر حفظ التعديلات' });
    }
    setBusy('');
  };

  const handleDelete = async () => {
    if (!p) return;
    setBusy('delete');
    try {
      const r = await adminApi(`/products/${p.id}`, { method: 'DELETE' });
      toast({ title: r.archived ? 'المنتج عليه طلبات سابقة — تم أرشفته وإخفاؤه' : 'تم حذف المنتج نهائياً' });
      setConfirmDel(false);
      onSaved(null);
      onClose();
    } catch (e) {
      toast({ tone: 'error', title: e.message || 'تعذر حذف المنتج' });
    }
    setBusy('');
  };

  const colorName = (hex) => {
    const c = hex ? cols.find((x) => sameHex(x.was, hex)) || cols.find((x) => sameHex(x.hex, hex)) : null;
    return c ? (c.name_ar || c.name_en) : '';
  };

  const waUrl = p && form && p.store?.whatsapp
    ? waLink(p.store.whatsapp, buildWhatsAppModerationMessage(p, form.review_note, form.admin_flags, issueTypes))
    : null;

  return (
    <Sheet
      open={!!productId}
      onClose={onClose}
      title={p ? `معاينة وتعديل: ${p.name_ar}` : 'معاينة المنتج'}
      description={p ? `محل: ${p.store.name_ar} (${p.store.owner_name || 'صاحب المحل'}) · نزل ${fmtDateTime(p.created_at)}` : ''}
      side="end"
      size="lg"
      footer={p && form && (
        <div className="flex flex-wrap gap-2">
          <Button
            icon={CheckCircle2}
            onClick={() => save('approve')}
            loading={busy === 'approve'}
            className="flex-1"
          >
            حفظ واعتماد المعاينة ✓
          </Button>
          <Button
            variant="outline"
            onClick={() => save('save')}
            loading={busy === 'save'}
          >
            حفظ التعديلات
          </Button>
          <Button
            variant="outline"
            icon={EyeOff}
            onClick={() => save('flag_hide')}
            loading={busy === 'flag_hide'}
            className="!border-red-300 !bg-red-50 !text-red-900 hover:!bg-red-100"
            style={{ backgroundColor: '#FEF2F2', color: '#7F1D1D', borderColor: '#FCA5A5' }}
          >
            إيقاف الظهور من الموقع
          </Button>
        </div>
      )}
    >
      {error ? (
        <ErrorState error={error} onRetry={reload} compact />
      ) : loading || !p || !form ? (
        <div className="space-y-4 py-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-6 py-4">
          {/* Quick Links & Status Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={REVIEW_META[p.moderation.reviewStatus]?.tone || 'warning'} dot>
                {REVIEW_META[p.moderation.reviewStatus]?.label}
              </Badge>
              <Badge tone={statusMeta(p)?.tone || 'neutral'}>
                {statusMeta(p)?.label || p.status}
              </Badge>
              <span className="text-xs text-muted" dir="ltr">#{p.id}</span>
              <span className="text-xs text-muted">· {fmtRelativeTime(p.created_at)}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Link
                to={`/admin/manage/${p.store.slug}/products/${p.id}`}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-line bg-elevated px-2.5 text-xs font-semibold hover:bg-fg/[0.05]"
              >
                <Pencil className="h-3.5 w-3.5" />المحرر الكامل (رفع صور/مقاسات)
              </Link>
              <a
                href={`/s/${p.store.slug}/p/${encodeURIComponent(p.slug)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-line bg-elevated px-2.5 text-xs font-semibold hover:bg-fg/[0.05]"
              >
                <ExternalLink className="h-3.5 w-3.5" />معاينة في المتجر
              </a>
            </div>
          </div>

          {/* Detected Issues & Suggested Fixes */}
          {(p.moderation.issues.length > 0 || p.moderation.suggestedDepartment) && (
            <div
              className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
              style={{ backgroundColor: '#FFFBEB', color: '#78350F', borderColor: '#FCD34D' }}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-bold text-amber-950" style={{ color: '#78350F' }}>
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" style={{ color: '#B45309' }} />
                  ملاحظات الفحص التلقائي للمنتج ({fmtNum(p.moderation.issues.length)})
                </p>
                {(p.moderation.smartFix?.canAutoFix || p.moderation.suggestedDepartment || p.moderation.suggestedModa) && (
                  <button
                    type="button"
                    onClick={applySuggestion}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-amber-800"
                    style={{ backgroundColor: '#B45309', color: '#FFFFFF' }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    المساعد الذكي: تكميل وتصليح البيانات الناقصة تلقائياً
                  </button>
                )}
              </div>
              <ul className="space-y-1.5">
                {p.moderation.issues.map((iss) => (
                  <li key={iss.code} className="flex items-start gap-2 text-xs font-medium text-amber-950" style={{ color: '#78350F' }}>
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-700" style={{ backgroundColor: '#B45309' }} />
                    <span>
                      <strong className="font-bold">{iss.label}:</strong> {iss.detail}
                    </span>
                  </li>
                ))}
              </ul>
              {p.moderation.suggestedDepartment && form.department !== p.moderation.suggestedDepartment.slug && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white p-2.5 text-xs text-neutral-900"
                  style={{ backgroundColor: '#FFFFFF', color: '#171717', borderColor: '#FDE68A' }}
                >
                  <span>
                    القسم المقترح من اسم المنتج: <strong className="font-bold">{p.moderation.suggestedDepartment.label}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, department: p.moderation.suggestedDepartment.slug })}
                    className="rounded-lg bg-fg px-2.5 py-1 font-bold text-canvas"
                  >
                    اختيار هذا القسم
                  </button>
                </div>
              )}
            </div>
          )}

          {/* المعاينة: زي ما العميل هيشوفه */}
          <div className="rounded-2xl border border-line p-4">
            <ColorGallery media={visibleMedia} colors={cols} colorOf={(m) => photoCol[m.id] || null} onZoom={setZoomMedia} />
          </div>

          {/* Section 1: Photos Inspector */}
          <div className="space-y-3 rounded-2xl border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold">صور المنتج ({fmtNum(visibleMedia.length)})</p>
                <p className="text-xs text-muted">تقدر تحذف أي صورة وحشة أو ملهاش علاقة بالمنتج، أو تغيّر الصورة الرئيسية أو تحسّن جودتها.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={photoStyle}
                  onChange={(e) => setPhotoStyle(e.target.value)}
                  aria-label="شكل الصورة بعد الرفع"
                  className="h-8 rounded-lg border border-line bg-surface px-2 text-xs"
                >
                  <option value="asis">كما هي (من غير تعديل)</option>
                  <option value="white">خلفية بيضاء</option>
                  <option value="cream">خلفية كريمي</option>
                </select>
                <label className={cx('inline-flex cursor-pointer items-center gap-1 rounded-xl border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-bold hover:bg-fg/[0.06]', busy === 'upload' && 'pointer-events-none opacity-60')}>
                  <ImagePlus className="h-3.5 w-3.5" />
                  {busy === 'upload' ? 'جارٍ الرفع…' : 'إضافة صورة'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { uploadPhotos(e.target.files); e.target.value = ''; }} />
                </label>
                {visibleMedia.some((m) => m.quality == null || m.quality < 75) && (
                  <button
                    type="button"
                    disabled={busy === 'enhance'}
                    onClick={handleEnhancePhotos}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-950 hover:bg-emerald-100"
                    style={{ backgroundColor: '#ECFDF5', color: '#064E3B', borderColor: '#6EE7B7' }}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                    {busy === 'enhance' ? 'جارٍ تحسين الصور…' : '✨ تحسين إضاءة وجودة الصور تلقائياً'}
                  </button>
                )}
                {removedMedia.length > 0 && (
                  <button type="button" onClick={restorePhotos} className="text-xs font-semibold text-brand hover:underline">
                    تراجع عن حذف الصور ({removedMedia.length})
                  </button>
                )}
              </div>
            </div>

            {!visibleMedia.length ? (
              <div className="rounded-xl border border-dashed border-red-300 bg-red-50 p-6 text-center text-sm text-red-900">
                المنتج بدون صور حالياً! اضغط «إضافة صورة» فوق، أو ارفع من <Link to={`/admin/manage/${p.store.slug}/products/${p.id}`} className="font-bold underline">المحرر الكامل</Link>.
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {visibleMedia.map((m) => {
                  const qb = QUALITY_BADGE(m.quality);
                  const isPrim = primaryMediaId === m.id;
                  const showOrig = origPreview[m.id];
                  return (
                    <li key={m.id} className={cx(' overflow-hidden rounded-xl border bg-surface p-2 transition', isPrim ? 'border-fg ring-1 ring-fg' : 'border-line')}>
                      <div className="relative overflow-hidden rounded-lg bg-neutral-100">
                        {showOrig ? (
                          <div className="relative aspect-[4/5]">
                            <img src={`${m.base}/source.jpg`} alt="" className="absolute inset-0 h-full w-full object-contain" loading="lazy" />
                          </div>
                        ) : (
                          <SmartImage media={m} ratio="4 / 5" sizes="180px" />
                        )}
                        <button
                          type="button"
                          onClick={() => setZoomMedia(m)}
                          aria-label="تكبير الصورة"
                          className="absolute inset-0 z-[1] cursor-zoom-in"
                        />
                        <span className="pointer-events-none absolute end-1.5 top-1.5 z-[2] grid h-7 w-7 place-items-center rounded-full bg-black/55 text-white"><Search className="h-3.5 w-3.5" /></span>
                        {qb && (
                          <span className={cx('absolute bottom-1.5 end-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm', qb.cls)}>
                            {qb.label}
                          </span>
                        )}
                        {isPrim && (
                          <span className="absolute start-1.5 top-1.5 rounded-full bg-fg px-2 py-0.5 text-[10px] font-bold text-canvas">
                            الرئيسية ★
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                        {!isPrim ? (
                          <button
                            type="button"
                            onClick={() => setPrimaryMediaId(m.id)}
                            className="rounded-md bg-fg/[0.06] px-2 py-1 font-semibold hover:bg-fg/[0.12]"
                          >
                            خلّيها رئيسية
                          </button>
                        ) : <span className="font-semibold text-muted">صورة الغلاف</span>}

                        <div className="flex items-center gap-1">
                          <label title="استبدال الصورة دي بصورة جديدة" className={cx('cursor-pointer rounded-md px-1.5 py-1 text-muted hover:bg-fg/[0.06] hover:text-fg', busy === `replace-${m.id}` && 'pointer-events-none opacity-50')}>
                            <Replace className="h-3.5 w-3.5" />
                            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { uploadPhotos(e.target.files, m.id); e.target.value = ''; }} />
                          </label>
                          {m.quality != null && (
                            <button
                              type="button"
                              onClick={() => setOrigPreview((o) => ({ ...o, [m.id]: !o[m.id] }))}
                              title="مقارنة الصورة الأصلية"
                              className="rounded-md px-1.5 py-1 text-muted hover:bg-fg/[0.06] hover:text-fg"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removePhoto(m.id)}
                            title="حذف هذه الصورة"
                            className="rounded-md px-1.5 py-1 text-sale hover:bg-sale/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <PhotoColorSelect value={photoCol[m.id]} colors={cols} onChange={(hex) => setPhotoCol((x) => ({ ...x, [m.id]: hex }))} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-line p-4">
            <div><p className="text-sm font-bold">ألوان المنتج ({fmtNum(cols.length)})</p><p className="text-xs text-muted">بعد ما تضيف اللون، اختاره تحت الصورة بتاعته فوق، عشان لما العميل يختاره الصورة تتغير.</p></div>
            <ColorsAdmin colors={cols} photosOf={(hex) => visibleMedia.filter((m) => sameHex(photoCol[m.id], hex)).length} onAdd={addColor} onChange={changeColor} onRemove={removeColor} />
          </div>

          {/* Section 2: Edit Product Name, Department, Type & Price */}
          <div className="space-y-4 rounded-2xl border border-line p-4">
            <p className="text-sm font-bold">بيانات المنتج والتصنيف (تعديل مباشر من أدمن تويست)</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="اسم المنتج (عربي)">
                <Input value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} placeholder="مثال: فستان سهرة ستان كحلي" />
              </Field>
              <Field label="اسم المنتج (إنجليزي)" optional="اختياري">
                <Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="قسم المنصة (Twist)"
                hint="لو اخترت قسم جديد هيتضاف للمحل ويتظبط تلقائياً"
                error={!form.department ? 'القسم مش متحدد' : undefined}
              >
                <DeptSearch value={form.department} onChange={(slug) => setForm({ ...form, department: slug })} options={activeDepts.map((d) => ({ slug: d.slug, label: depts.label(d.slug) }))} />
              </Field>

              <Field label="قسم المحل الداخلي" optional="اختياري">
                <Select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="">— تلقائي حسب قسم المنصة —</option>
                  {(p.store_categories || []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name_ar}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="الفئة (لمين؟)" optional="لمحرك البحث وتويلا">
                <Select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                  <option value="">— تلقائي من الاسم —</option>
                  {(audiences || []).map((a) => (
                    <option key={a.key} value={a.key}>{a.ar}</option>
                  ))}
                </Select>
              </Field>

              <Field label="نوع القطعة (قاموس تويلا)" optional="اختياري">
                <Select value={form.moda_key} onChange={(e) => setForm({ ...form, moda_key: e.target.value })}>
                  <option value="">— تلقائي من الاسم —</option>
                  {(modaTypes || []).map((m) => (
                    <option key={m.key} value={m.key}>{m.label}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="السعر (ج.م)">
                <Input
                  inputMode="numeric"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value.replace(/\D/g, '') })}
                />
              </Field>
              <Field label="السعر قبل الخصم" optional="اختياري">
                <Input
                  inputMode="numeric"
                  value={form.compare_at_price}
                  onChange={(e) => setForm({ ...form, compare_at_price: e.target.value.replace(/\D/g, '') })}
                />
              </Field>
              <Field label="حالة الظهور" className="col-span-2 sm:col-span-1">
                <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="active">منشور (ظاهر للعملاء)</option>
                  <option value="draft">مسودة (مخفي عن العملاء)</option>
                  <option value="archived">مؤرشف</option>
                </Select>
              </Field>
            </div>

            <Field label="وصف المنتج (عربي)" optional="بيساعد في البحث وفهم الخامة">
              <Textarea
                rows={3}
                value={form.description_ar}
                onChange={(e) => setForm({ ...form, description_ar: e.target.value })}
                placeholder="اكتب وصف واضح للخامة والموديل والتفاصيل…"
              />
            </Field>

            <Switch
              checked={form.featured}
              onChange={(v) => setForm({ ...form, featured: v })}
              label="تثبيت المنتج في أول صفحة المحل (Featured)"
            />

            {/* Inventory */}
            <div className="border-t border-line pt-3">
              <p className="mb-2 text-sm font-semibold">المخزون والمقاسات</p>
              <VariantsAdmin p={p} colors={cols} varStocks={varStocks} setVarStocks={setVarStocks} vEdit={vEdit} setVEdit={setVEdit} colorName={colorName} stock={form.stock} setStock={(n) => setForm({ ...form, stock: n })} />
            </div>
          </div>

          {/* Section 3: Manual Moderation Flags & Store Owner Notification */}
          <div className="space-y-3 rounded-2xl border border-line p-4">
            <p className="text-sm font-bold">تحديد مشاكل المنتج والتواصل مع صاحب المحل</p>
            <p className="text-xs text-muted">علّم على المشاكل الموجودة في المنتج (زي صور ملهاش علاقة بالمنتج أو اسم مش واضح) عشان تظهر في الفلتر وتتبعت لصاحب المحل.</p>
            <div className="flex flex-wrap gap-2">
              {(issueTypes || []).filter((it) => it.manual).map((it) => {
                const on = form.admin_flags.includes(it.code);
                return (
                  <button
                    key={it.code}
                    type="button"
                    onClick={() => toggleFlag(it.code)}
                    aria-pressed={on}
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition',
                      on
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'border border-line-strong bg-canvas text-fg hover:bg-fg/[0.05]',
                    )}
                  >
                    {on && <Check className="h-3.5 w-3.5" />}
                    {it.label}
                  </button>
                );
              })}
            </div>

            <Field label="كومنت لصاحب المحل (بيظهرله على المنتج في لوحة المحل + في رسالة الواتساب)" optional="اختياري">
              <Textarea
                rows={3}
                value={form.review_note}
                onChange={(e) => setForm({ ...form, review_note: e.target.value })}
                placeholder="مثال: الصورة التانية ملهاش علاقة بالبنطلون، يا ريت ترفع صورة واضحة للمنتج…"
              />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_NOTE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => setForm({ ...form, review_note: form.review_note.trim() ? `${form.review_note.trim()}\n${tpl}` : tpl })}
                  className="rounded-lg border border-line bg-surface px-2 py-1 text-start text-[11px] font-medium hover:bg-fg/[0.05]"
                >
                  + {tpl}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                {waUrl && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={MessageCircle}
                    onClick={async () => {
                      await save('flag');
                      window.open(waUrl, '_blank', 'noopener,noreferrer');
                    }}
                    loading={busy === 'flag'}
                    className="!border-emerald-600/50 !bg-emerald-50 !text-emerald-950 hover:!bg-emerald-100"
                    style={{ backgroundColor: '#ECFDF5', color: '#064E3B', borderColor: '#6EE7B7' }}
                  >
                    حفظ الكومنت + إرسال واتساب للمحل ({p.store.name_ar})
                  </Button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setConfirmDel(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-sale hover:bg-sale/10"
              >
                <Trash2 className="h-4 w-4" />حذف المنتج
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomMedia && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/85 p-4" role="dialog" aria-label="عرض الصورة" onClick={() => setZoomMedia(null)}>
          <button type="button" aria-label="إغلاق" className="absolute end-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25" onClick={() => setZoomMedia(null)}><X className="h-5 w-5" /></button>
          <img src={`${zoomMedia.base}/source.jpg`} alt="" className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        </div>
      )}

      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        onConfirm={handleDelete}
        loading={busy === 'delete'}
        tone="danger"
        title="حذف المنتج؟"
        body={p ? `متأكد إنك عايز تحذف «${p.name_ar}» من محل «${p.store.name_ar}»؟ لو عليه طلبات سابقة هيتحوّل للأرشيف تلقائياً.` : ''}
        confirmLabel="نعم، احذف"
      />
    </Sheet>
  );
}

export default function AdminProducts() {
  const navigate = useNavigate();
  const toast = useToast();
  const depts = useAdminDepartments();
  const [params, setParams] = useSearchParams();

  const [tab, setTab] = useState(() => params.get('tab') || 'all');
  const [issue, setIssue] = useState(() => params.get('issue') || '');
  const [store, setStore] = useState(() => params.get('store') || '');
  const [department, setDepartment] = useState(() => params.get('department') || '');
  const [status, setStatus] = useState(() => params.get('status') || 'all');
  const [days, setDays] = useState(() => params.get('days') || '');
  const [sort, setSort] = useState(() => params.get('sort') || 'newest');
  const [term, setTerm] = useState(() => params.get('q') || '');
  const [page, setPage] = useState(1);

  const [editingId, setEditingId] = useState(null);
  const [noteProduct, setNoteProduct] = useState(null);
  const [smartFixProduct, setSmartFixProduct] = useState(null);
  const [confirmPageFix, setConfirmPageFix] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDept, setBulkDept] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const dq = useDebounced(term, 250);

  const queryStr = useMemo(() => {
    const sp = new URLSearchParams();
    if (tab && tab !== 'all') sp.set('tab', tab);
    if (issue) sp.set('issue', issue);
    if (store) sp.set('store', store);
    if (department) sp.set('department', department);
    if (status && status !== 'all') sp.set('status', status);
    if (days) sp.set('days', days);
    if (sort && sort !== 'newest') sp.set('sort', sort);
    if (dq) sp.set('q', dq);
    if (page > 1) sp.set('page', String(page));
    return sp.toString();
  }, [tab, issue, store, department, status, days, sort, dq, page]);

  useEffect(() => {
    if (params.toString() !== queryStr) {
      setParams(queryStr ? new URLSearchParams(queryStr) : {}, { replace: true });
    }
  }, [queryStr]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, error, loading, reload } = useAdminApi(`/products${queryStr ? `?${queryStr}` : ''}`);

  useEffect(() => {
    setSelectedIds([]);
  }, [queryStr]);

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const items = data?.items || [];
  const counts = data?.counts || {};
  const issueCounts = data?.issueCounts || {};
  const issueTypes = data?.issueTypes || [];
  const stores = data?.stores || [];
  const selectedStoreObj = store ? stores.find((s) => s.slug === store) : null;
  const activeDepts = depts.list.filter((d) => d.active);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const allSelectedOnPage = items.length > 0 && items.every((it) => selectedIds.includes(it.id));
  const toggleSelectAll = () => {
    if (allSelectedOnPage) setSelectedIds([]);
    else setSelectedIds(items.map((it) => it.id));
  };

  const quickApprove = async (p) => {
    setBusyId(`approve:${p.id}`);
    try {
      await adminApi(`/products/${p.id}`, { method: 'PATCH', body: { review_status: 'approved', status: 'active' } });
      toast({ title: `تم اعتماد وإظهار «${p.name_ar}» ✓` });
      reload();
    } catch (e) {
      toast({ tone: 'error', title: e.message });
    }
    setBusyId(null);
  };

  const quickToggleVisibility = async (p) => {
    const isVisible = p.status === 'active';
    setBusyId(`vis:${p.id}`);
    try {
      if (isVisible) {
        await adminApi(`/products/${p.id}`, {
          method: 'PATCH',
          body: { status: 'draft', review_status: 'flagged' },
        });
        toast({ title: `تم إيقاف ظهور «${p.name_ar}» من الموقع 🚫` });
      } else {
        await adminApi(`/products/${p.id}`, {
          method: 'PATCH',
          body: { status: 'active', review_status: 'approved' },
        });
        toast({ title: `تم إعادة إظهار «${p.name_ar}» في الموقع ✓` });
      }
      reload();
    } catch (e) {
      toast({ tone: 'error', title: e.message });
    }
    setBusyId(null);
  };

  const quickFixDept = async (p) => {
    const sug = p.moderation?.suggestedDepartment;
    if (!sug?.slug) return;
    setBusyId(`dept:${p.id}`);
    try {
      await adminApi(`/products/${p.id}`, {
        method: 'PATCH',
        body: {
          department: sug.slug,
          ...(p.moderation?.suggestedModa?.key && !p.moda_key ? { moda_key: p.moderation.suggestedModa.key } : {}),
          ...(p.moderation?.suggestedAudience && !p.audience ? { audience: p.moderation.suggestedAudience } : {}),
        },
      });
      toast({ title: `تم نقل «${p.name_ar}» لقسم «${sug.label}» ✨` });
      reload();
    } catch (e) {
      toast({ tone: 'error', title: e.message });
    }
    setBusyId(null);
  };

  const quickSmartFix = async (p) => {
    setBusyId(`smart:${p.id}`);
    try {
      const hasWeakPhoto = Boolean(p.moderation?.issues?.some((i) => i.code === 'weak_photo'));
      const r = await adminApi(`/products/${p.id}/smart-fix`, {
        method: 'POST',
        body: { enhance_photos: hasWeakPhoto, approve: false },
      });
      toast({ title: `✨ تم إصلاح «${r.product.name_ar}». راجع الوصف والقسم واعتمده بنفسك.` });
      reload();
    } catch (e) {
      toast({ tone: 'error', title: e.message });
    }
    setBusyId(null);
  };

  const fixableOnPageIds = items
    .filter((it) => it.moderation?.smartFix?.canAutoFix && (it.moderation?.hasIssues || it.moderation?.reviewStatus !== 'approved'))
    .map((it) => it.id)
    .slice(0, 20); // 20 at a time so the result can actually be reviewed

  const runPageSmartFix = async () => {
    if (!fixableOnPageIds.length) return;
    setBulkBusy(true);
    try {
      const r = await adminApi('/products/bulk', {
        method: 'POST',
        body: { ids: fixableOnPageIds, action: 'smart_fix', approve: false },
      });
      toast({ title: `✨ تم إصلاح ${fmtNum(r.updated)} منتج. لسه محتاجين مراجعتك واعتمادك.` });
      setConfirmPageFix(false);
      reload();
    } catch (e) {
      toast({ tone: 'error', title: e.message });
    }
    setBulkBusy(false);
  };

  // «select every result» of the current filter (all pages), not just what's on screen
  const selectAllResults = async () => {
    setBulkBusy(true);
    try {
      const r = await adminApi(`/products?${new URLSearchParams([...new URLSearchParams(queryStr).entries()].filter(([k]) => k !== 'page')).toString()}${queryStr ? '&' : ''}ids_only=1`);
      setSelectedIds(r.ids || []);
      if (r.total > (r.ids || []).length) toast({ title: `اتحدد أول ${fmtNum((r.ids || []).length)} منتج من ${fmtNum(r.total)}` });
    } catch (e) {
      toast({ tone: 'error', title: e.message });
    }
    setBulkBusy(false);
  };

  const runBulk = async (payload, successMsg) => {
    if (!selectedIds.length) return;
    setBulkBusy(true);
    try {
      // the server takes up to 200 at a time (20 for the smart fix), so a big selection goes in chunks
      const size = payload.action === 'smart_fix' ? 20 : 200;
      let updated = 0;
      for (let i = 0; i < selectedIds.length; i += size) {
        const r = await adminApi('/products/bulk', { method: 'POST', body: { ids: selectedIds.slice(i, i + size), ...payload } });
        updated += Number(r.updated) || 0;
      }
      toast({ title: `${successMsg} (${fmtNum(updated)} منتج)` });
      setSelectedIds([]);
      setBulkDept('');
      reload();
    } catch (e) {
      toast({ tone: 'error', title: e.message });
    }
    setBulkBusy(false);
  };

  const resetFilters = () => {
    setTab('all');
    setIssue('');
    setStore('');
    setDepartment('');
    setStatus('all');
    setDays('');
    setSort('newest');
    setTerm('');
    setPage(1);
  };

  const hasActiveFilters = tab !== 'all' || issue || store || department || status !== 'all' || days || term;

  return (
    <div>
      <PageHeader
        title="المنتجات ومعاينة الكتالوج"
        subtitle="كل المنتجات ووقت نزولها، وفلتر أصحاب المحلات، وكشف تلقائي للمنتجات اللي محتاجة معاينة أو تعديل"
        actions={
          <div className="flex flex-wrap gap-2">
            {hasActiveFilters && (
              <Button size="sm" variant="outline" icon={X} onClick={resetFilters}>
                مسح الفلاتر
              </Button>
            )}
            <Button size="sm" variant="outline" icon={RefreshCw} onClick={reload}>
              تحديث
            </Button>
            {store ? (
              <Button size="sm" icon={Package} onClick={() => navigate(`/admin/manage/${store}/products/new`)}>
                إضافة منتج لـ «{selectedStoreObj?.name_ar || store}»
              </Button>
            ) : (
              <select
                value=""
                onChange={(e) => { if (e.target.value) navigate(`/admin/manage/${e.target.value}/products/new`); }}
                aria-label="إضافة منتج لمحل"
                className="h-9 rounded-xl border border-line-strong bg-fg px-3 text-xs font-bold text-canvas"
              >
                <option value="">＋ إضافة منتج لمحل…</option>
                {stores.map((st) => <option key={st.slug} value={st.slug}>{st.name_ar}</option>)}
              </select>
            )}
          </div>
        }
      />

      {/* Top Summary KPI Cards (Clickable) */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button type="button" onClick={() => { setTab('all'); setIssue(''); setPage(1); }} className="text-start">
          <KpiCard label="كل المنتجات النشطة" value={counts.all ?? 0} icon={Package} tone="sky" format={fmtNum} loading={loading && !data} hint="اضغط لعرض الكل" />
        </button>
        <button type="button" onClick={() => { setTab('needs_review'); setPage(1); }} className="text-start">
          <KpiCard label="منتجات محتاجة معاينة" value={counts.needs_review ?? 0} icon={Clock} tone="accent" format={fmtNum} loading={loading && !data} hint="جديدة أو فيها ملاحظات" />
        </button>
        <button type="button" onClick={() => { setTab('issues'); setPage(1); }} className="text-start">
          <KpiCard label="فيها مشاكل واضحة ⚠️" value={counts.issues ?? 0} icon={AlertTriangle} tone="brand" format={fmtNum} loading={loading && !data} hint="صورة / اسم / قسم غلط أو ناقص" />
        </button>
        <button type="button" onClick={() => { setTab('approved'); setIssue(''); setPage(1); }} className="text-start">
          <KpiCard label="تمت معاينتها ✓" value={counts.approved ?? 0} icon={CheckCircle2} tone="violet" format={fmtNum} loading={loading && !data} hint="معتمدة وسليمة" />
        </button>
      </div>

      {/* Search & Filters Grid */}
      <div className="mb-4 space-y-3 rounded-2xl border border-line bg-elevated p-4">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <SearchInput
            className="sm:col-span-2"
            value={term}
            onChange={(v) => { setTerm(v); setPage(1); }}
            placeholder="ابحث باسم المنتج، رقم #ID، الكود/الباركود، أو اسم المحل وصاحبه…"
          />

          {/* Store / Store Owner Filter */}
          <Select
            size="sm"
            value={store}
            onChange={(e) => { setStore(e.target.value); setPage(1); }}
            aria-label="فلتر المحل / صاحب المحل"
            className="h-11"
          >
            <option value="">كل المحلات وأصحابها ({fmtNum(stores.length)})</option>
            {stores.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name_ar} {s.owner_name ? `(${s.owner_name})` : ''} — {fmtNum(s.total_products)} منتج{s.issue_products > 0 ? ` · ⚠️ ${fmtNum(s.issue_products)}` : ''}
              </option>
            ))}
          </Select>

          {/* Department Filter */}
          <Select
            size="sm"
            value={department}
            onChange={(e) => { setDepartment(e.target.value); setPage(1); }}
            aria-label="فلتر القسم"
            className="h-11"
          >
            <option value="">كل الأقسام</option>
            <option value="__none__">🚫 بدون قسم / قسم غير مفعّل</option>
            {activeDepts.map((d) => (
              <option key={d.slug} value={d.slug}>{depts.label(d.slug)}</option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {/* Time Filter */}
          <Select
            size="sm"
            value={days}
            onChange={(e) => { setDays(e.target.value); setPage(1); }}
            aria-label="وقت نزول المنتج"
          >
            <option value="">وقت النزول: كل الأوقات</option>
            <option value="1">نزل النهاردة (آخر ٢٤ ساعة)</option>
            <option value="3">آخر ٣ أيام</option>
            <option value="7">آخر ٧ أيام</option>
            <option value="30">آخر ٣٠ يوم</option>
          </Select>

          {/* Status Filter */}
          <Select
            size="sm"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            aria-label="حالة المنتج"
          >
            <option value="all">الحالة: الكل (المنشور والمسودة)</option>
            <option value="active">منشور فقط (ظاهر للعملاء)</option>
            <option value="draft">مسودة فقط (مخفي)</option>
            <option value="out_of_stock">خلص من المخزون</option>
            <option value="archived">الأرشيف</option>
          </Select>

          {/* Sort Order */}
          <Select
            size="sm"
            value={sort}
            onChange={(e) => { setSort(e.target.value); setPage(1); }}
            aria-label="الترتيب"
            className="col-span-2 sm:col-span-1"
          >
            <option value="newest">الترتيب: الأحدث نزولاً أولاً</option>
            <option value="issues_desc">الأكثر مشاكل (الأولى بالمعاينة)</option>
            <option value="quality_asc">الأضعف جودة صور أولاً</option>
            <option value="oldest">الأقدم نزولاً أولاً</option>
            <option value="price_asc">السعر: الأقل للأعلى</option>
            <option value="price_desc">السعر: الأعلى للأقل</option>
          </Select>
        </div>

        {/* Selected Store Owner Banner */}
        {selectedStoreObj && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary/60 px-3.5 py-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StoreIcon className="h-4 w-4 text-brand" />
              <span className="font-bold">{selectedStoreObj.name_ar}</span>
              {selectedStoreObj.owner_name && <span className="text-muted">· صاحب المحل: {selectedStoreObj.owner_name}</span>}
              <span className="text-xs text-muted">
                ({fmtNum(selectedStoreObj.total_products)} منتج · {fmtNum(selectedStoreObj.issue_products)} فيه ملاحظات)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/admin/manage/${selectedStoreObj.slug}/products`}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-fg px-3 text-xs font-semibold text-canvas"
              >
                <Pencil className="h-3.5 w-3.5" />إدارة منتجات المحل الكاملة
              </Link>
              {selectedStoreObj.whatsapp && (
                <a
                  href={waLink(selectedStoreObj.whatsapp, `أهلاً ${selectedStoreObj.name_ar}، بخصوص منتجات متجرك على Twist:`)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-canvas px-2.5 text-xs font-semibold hover:bg-fg/[0.05]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />واتساب الصاحب
                </a>
              )}
              <button
                type="button"
                onClick={() => setStore('')}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted hover:text-fg"
              >
                إلغاء فلتر المحل ✕
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Moderation Status Tabs */}
      <div className="mb-3">
        <FilterTabs
          value={tab}
          onChange={(v) => { setTab(v); setPage(1); }}
          options={[
            { value: 'all', label: 'كل المنتجات', count: counts.all },
            { value: 'needs_review', label: 'محتاجة معاينة', count: counts.needs_review },
            { value: 'issues', label: 'فيها مشاكل ⚠️', count: counts.issues },
            { value: 'unreviewed', label: 'جديدة (غير مراجعة)', count: counts.unreviewed },
            { value: 'approved', label: 'تمت المعاينة ✓', count: counts.approved },
            { value: 'flagged', label: 'موقوفة من الظهور 🚫', count: counts.flagged },
          ]}
        />
      </div>

      {/* Specific Quality Issue Quick-Filter Pills */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <span className="me-1 inline-flex items-center gap-1 text-xs font-semibold text-fg">
          <Filter className="h-3.5 w-3.5" />فلتر نوع المشكلة:
        </span>
        <button
          type="button"
          onClick={() => { setIssue(''); setPage(1); }}
          className={cx(
            'rounded-full px-3 py-1 text-xs font-semibold transition',
            !issue ? 'bg-fg text-canvas' : 'bg-elevated text-fg ring-1 ring-line hover:bg-fg/[0.05]',
          )}
        >
          الكل
        </button>
        {issueTypes.map((it) => {
          const cnt = issueCounts[it.code] || 0;
          const active = issue === it.code;
          return (
            <button
              key={it.code}
              type="button"
              onClick={() => { setIssue(active ? '' : it.code); setPage(1); }}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition',
                active
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'bg-elevated text-fg ring-1 ring-line hover:bg-fg/[0.05]',
              )}
              style={active ? { backgroundColor: '#DC2626', color: '#FFFFFF' } : undefined}
            >
              <span>{it.label}</span>
              <span
                className={cx(
                  'rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular',
                  active
                    ? 'bg-white text-red-700'
                    : cnt > 0
                      ? 'bg-red-600 text-white'
                      : 'bg-neutral-200 text-neutral-700',
                )}
                style={
                  active
                    ? { backgroundColor: '#FFFFFF', color: '#B91C1C' }
                    : cnt > 0
                      ? { backgroundColor: '#DC2626', color: '#FFFFFF' }
                      : { backgroundColor: '#E5E7EB', color: '#374151' }
                }
              >
                {fmtNum(cnt)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <BulkBar
          count={fmtNum(selectedIds.length)}
          noun="منتج"
          onClear={() => setSelectedIds([])}
          lead={(data?.total || 0) > selectedIds.length ? <button type="button" disabled={bulkBusy} onClick={selectAllResults} className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs hover:border-brand disabled:opacity-50">كل النتائج ({fmtNum(data.total)})</button> : null}
          primary={[
            { key: 'approve', label: 'اعتماد ✓', icon: CheckCircle2, variant: 'primary', loading: bulkBusy, onClick: () => runBulk({ action: 'approve' }, 'تم اعتماد معاينة المنتجات المحددة') },
            { key: 'smart', label: 'إصلاح ذكي', icon: Sparkles, loading: bulkBusy, onClick: () => runBulk({ action: 'smart_fix', approve: false }, '✨ تم الإصلاح الذكي. راجع المنتجات المحددة واعتمدها.') },
          ]}
          more={[
            { key: 'sugg', label: 'تطبيق القسم المقترح ✨', onClick: () => runBulk({ action: 'apply_suggested_department' }, 'تم تطبيق القسم المقترح') },
            { key: 'nophoto', label: 'تحويل اللي بدون صورة لمسودة', onClick: () => runBulk({ action: 'draft_no_photo' }, 'اتحوّلوا لمسودة (من غير صورة)') },
            { key: 'hide', label: 'إيقاف الظهور في الموقع', danger: true, onClick: () => runBulk({ action: 'flag', status: 'draft' }, 'تم إيقاف ظهور المنتجات المحددة من الموقع') },
            { key: 'show', label: 'إعادة الإظهار في الموقع', onClick: () => runBulk({ action: 'set_status', status: 'active' }, 'تم إعادة إظهار المنتجات في الموقع') },
          ]}
          moreContent={(close) => (
            <div className="flex items-center gap-1.5">
              <select
                value={bulkDept}
                onChange={(e) => setBulkDept(e.target.value)}
                aria-label="نقل لقسم"
                className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-sm text-fg outline-none"
              >
                <option value="">نقل المحدد لقسم…</option>
                {activeDepts.map((d) => (
                  <option key={d.slug} value={d.slug}>{depts.label(d.slug)}</option>
                ))}
              </select>
              <Button size="xs" disabled={!bulkDept} loading={bulkBusy} onClick={() => { runBulk({ action: 'set_department', department: bulkDept }, 'تم نقل المنتجات للقسم الجديد'); close(); }}>نقل</Button>
            </div>
          )}
        />
      )}

      {/* Products List */}
      {loading && !data ? (
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 w-full rounded-2xl" />)}
        </div>
      ) : !items.length ? (
        <EmptyState
          icon={Package}
          title="مفيش منتجات مطابقة للفلتر ده"
          body="جرّب تغيّر الفلتر أو تبحث بكلمة تانية."
          action={hasActiveFilters && <Button variant="outline" onClick={resetFilters}>إظهار كل المنتجات</Button>}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-elevated">
          {/* Table Header / Select All */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/60 px-4 py-2.5 text-xs font-semibold text-muted">
            <label className="inline-flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={allSelectedOnPage}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded border-line-strong accent-[rgb(var(--c-primary))]"
              />
              <span>تحديد كل الصفحة ({fmtNum(items.length)} من إجمالي {fmtNum(data?.total || 0)})</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {fixableOnPageIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmPageFix(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-950 shadow-sm transition hover:bg-emerald-100"
                  style={{ backgroundColor: '#ECFDF5', color: '#064E3B', borderColor: '#6EE7B7' }}
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-700" style={{ color: '#047857' }} />
                  ✨ إصلاح ذكي لمنتجات الصفحة ({fmtNum(fixableOnPageIds.length)} منتج)
                </button>
              )}
              <span>اضغط على أي منتج أو زر «المساعد الذكي» للتصليح الاختياري السريع</span>
            </div>
          </div>

          <ul className="divide-y divide-line">
            {items.map((p) => {
              const selected = selectedIds.includes(p.id);
              const qb = QUALITY_BADGE(p.primary_quality);
              const issues = p.moderation?.issues || [];
              const sugDept = p.moderation?.suggestedDepartment;
              const revMeta = REVIEW_META[p.moderation?.reviewStatus] || REVIEW_META.pending;
              const stMeta = statusMeta(p) || STATUS_META.active;

              return (
                <li
                  key={p.id}
                  className={cx(
                    'p-4 transition hover:bg-fg/[0.015] sm:px-5',
                    selected && 'bg-brand/[0.04]',
                    p.moderation?.hasMajorIssues && p.moderation?.reviewStatus !== 'approved' && 'border-s-4 border-s-amber-500',
                  )}
                >
                  <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
                    {/* Checkbox + Product Thumbnail */}
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelect(p.id)}
                        aria-label={`تحديد ${p.name_ar}`}
                        className="mt-2 h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong accent-[rgb(var(--c-primary))]"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingId(p.id)}
                        className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl border border-line bg-surface text-start"
                      >
                        {p.image ? (
                          <SmartImage media={p.image} ratio="4 / 5" sizes="80px" className="h-full w-full" />
                        ) : (
                          <div className="grid h-full w-full place-items-center bg-red-50 text-red-600">
                            <Camera className="h-6 w-6" />
                          </div>
                        )}
                        <span className="absolute bottom-1 start-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {p.photo_count ? `${fmtNum(p.photo_count)} صور` : 'بدون صور'}
                        </span>
                        {qb && p.primary_quality < 50 && (
                          <span className="absolute end-1 top-1 rounded bg-red-600 px-1 py-0.5 text-[9px] font-bold text-white">
                            {p.primary_quality}
                          </span>
                        )}
                      </button>

                      {/* Mobile title preview next to image */}
                      <div className="min-w-0 flex-1 sm:hidden">
                        <button type="button" onClick={() => setEditingId(p.id)} className="text-start font-bold hover:underline">
                          {p.name_ar}
                        </button>
                        {p.sku && <p className="mt-0.5 text-xs text-muted" dir="ltr">كود المنتج: {p.sku}</p>}
                        <p className="mt-0.5 text-sm font-bold tabular text-brand">{fmtMoney(p.price)}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {p.store.name_ar} · {fmtRelativeTime(p.created_at)}
                        </p>
                      </div>
                    </div>

                    {/* Main Content */}
                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Top row: Title, Badges, Price */}
                      <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(p.id)}
                            className="truncate text-base font-bold hover:text-brand hover:underline"
                          >
                            {p.name_ar}
                          </button>
                          {p.sku && <span className="text-xs text-muted" dir="ltr">كود المنتج: {p.sku}</span>}
                          <span className="text-xs text-muted" dir="ltr">#{p.id}</span>
                          {p.featured && <Badge tone="brand" size="sm">مثبت ★</Badge>}
                          <Badge tone={stMeta.tone} size="sm">{stMeta.label}</Badge>
                          <Badge tone={revMeta.tone} size="sm" dot>{revMeta.label}</Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          {p.compare_at_price > p.price && (
                            <span className="text-xs text-muted line-through tabular">{fmtMoney(p.compare_at_price)}</span>
                          )}
                          <span className="text-base font-bold tabular">{fmtMoney(p.price)}</span>
                        </div>
                      </div>

                      {/* Second row: Store Owner, Upload Time, Department, Stock */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                        <button
                          type="button"
                          onClick={() => { setStore(p.store.slug); setPage(1); }}
                          className="inline-flex items-center gap-1 font-semibold text-fg hover:text-brand hover:underline"
                          title="فلتر بمنتجات هذا المحل"
                        >
                          <StoreIcon className="h-3.5 w-3.5 text-brand" />
                          <span>{p.store.name_ar}</span>
                          {p.store.owner_name && <span className="font-normal text-muted">({p.store.owner_name})</span>}
                        </button>

                        <span className="inline-flex items-center gap-1" title="وقت نزول المنتج">
                          <Clock className="h-3.5 w-3.5" />
                          <strong className="font-semibold text-fg">{fmtRelativeTime(p.created_at)}</strong>
                          <span>({fmtDateTime(p.created_at)})</span>
                        </span>

                        <span className="inline-flex items-center gap-1">
                          <Tags className="h-3.5 w-3.5" />
                          {p.department_label ? (
                            <span className="font-medium text-fg">{p.department_label}</span>
                          ) : (
                            <span className="font-bold text-red-600">بدون قسم!</span>
                          )}
                          {p.moda_label && <span className="text-muted">· {p.moda_label}</span>}
                        </span>

                        <span>
                          المخزون:{' '}
                          <strong className={cx('font-semibold tabular', p.stock_status === 'out' ? 'text-red-600' : 'text-fg')}>
                            {p.track_stock ? (p.stock <= 0 ? 'خلص (0)' : fmtNum(p.stock)) : 'غير متتبع'}
                          </strong>
                          {p.variant_count > 0 && ` (${fmtNum(p.variant_count)} مقاس/لون)`}
                        </span>
                      </div>

                      <LookStrip colors={p.colors} photos={p.photos} photoCount={p.photo_count} />

                      {/* Detected / Flagged Issues Pills & Details */}
                      {issues.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {issues.map((iss) => (
                            <span
                              key={iss.code}
                              className={cx('inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold', ISSUE_TONE[iss.severity] || ISSUE_TONE.warning)}
                              style={ISSUE_INLINE_STYLE[iss.severity] || ISSUE_INLINE_STYLE.warning}
                            >
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                <strong className="font-bold">{iss.label}:</strong> {iss.detail}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                      {p.moderation?.reviewNote && (
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-950"
                          style={{ backgroundColor: '#FEF2F2', color: '#7F1D1D', borderColor: '#FCA5A5' }}
                        >
                          <span className="flex items-start gap-1.5">
                            <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" style={{ color: '#B91C1C' }} />
                            <span>
                              <strong className="font-bold">كومنت ظاهر لصاحب المحل:</strong> {p.moderation.reviewNote}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setNoteProduct(p)}
                            className="font-bold text-red-900 underline hover:text-red-700"
                            style={{ color: '#7F1D1D' }}
                          >
                            تعديل الكومنت
                          </button>
                        </div>
                      )}

                      {/* Optional 100% Deterministic Smart Assistant Fix Bar */}
                      {(p.moderation?.smartFix?.canAutoFix || sugDept || p.moderation?.issues?.some((i) => i.code === 'weak_photo')) && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {(p.moderation?.smartFix?.canAutoFix || p.moderation?.issues?.some((i) => i.code === 'weak_photo')) && (
                            <>
                              <button
                                type="button"
                                onClick={() => setSmartFixProduct(p)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-950 transition hover:bg-emerald-100"
                                style={{ backgroundColor: '#ECFDF5', color: '#064E3B', borderColor: '#6EE7B7' }}
                              >
                                <Sparkles className="h-3.5 w-3.5 text-emerald-700" style={{ color: '#047857' }} />
                                ✨ المساعد الذكي: معاينة وتصليح ({fmtNum(p.moderation?.smartFix?.actionsCount || 1)})
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `smart:${p.id}`}
                                onClick={() => quickSmartFix(p)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800"
                                style={{ backgroundColor: '#047857', color: '#FFFFFF' }}
                              >
                                <Check className="h-3.5 w-3.5" />
                                {busyId === `smart:${p.id}` ? 'جارٍ الإصلاح…' : 'صلّح واعتمد فوراً بضغطة واحدة'}
                              </button>
                            </>
                          )}
                          {sugDept && (p.moderation.issues.some((i) => i.code === 'no_department' || i.code === 'dept_mismatch')) && (
                            <button
                              type="button"
                              disabled={busyId === `dept:${p.id}`}
                              onClick={() => quickFixDept(p)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-950 transition hover:bg-amber-200"
                              style={{ backgroundColor: '#FEF3C7', color: '#78350F', borderColor: '#FCD34D' }}
                            >
                              <Sparkles className="h-3.5 w-3.5 text-amber-700" style={{ color: '#B45309' }} />
                              {busyId === `dept:${p.id}` ? 'جارٍ النقل…' : `نقل لقسم «${sugDept.label}» فقط`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons Column */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                      <Button size="xs" variant="brand" icon={Pencil} onClick={() => setEditingId(p.id)}>
                        تعديل ومعاينة
                      </Button>
                      <Button
                        size="xs"
                        variant="secondary"
                        icon={MessageCircle}
                        onClick={() => setNoteProduct(p)}
                      >
                        {p.moderation?.reviewNote ? 'تعديل الكومنت' : 'كومنت للمحل + واتساب'}
                      </Button>
                      {p.status === 'active' ? (
                        <Button
                          size="xs"
                          variant="danger-ghost"
                          icon={EyeOff}
                          loading={busyId === `vis:${p.id}`}
                          onClick={() => quickToggleVisibility(p)}
                          className="border border-red-300 !bg-red-50 !text-red-900 hover:!bg-red-100"
                          style={{ backgroundColor: '#FEF2F2', color: '#7F1D1D', borderColor: '#FCA5A5' }}
                        >
                          إيقاف الظهور
                        </Button>
                      ) : (
                        <Button
                          size="xs"
                          variant="secondary"
                          icon={Eye}
                          loading={busyId === `vis:${p.id}`}
                          onClick={() => quickToggleVisibility(p)}
                          className="border border-emerald-300 !bg-emerald-50 !text-emerald-950 hover:!bg-emerald-100"
                          style={{ backgroundColor: '#ECFDF5', color: '#064E3B', borderColor: '#6EE7B7' }}
                        >
                          إعادة الإظهار
                        </Button>
                      )}
                      <DeleteButton path={`/products/${p.id}`} what={`«${p.name_ar}»`} note="لو عليه طلبات سابقة هيتحوّل للأرشيف." onDone={() => reload()} />
                      {p.moderation?.reviewStatus !== 'approved' && p.status === 'active' && (
                        <Button
                          size="xs"
                          variant="outline"
                          icon={Check}
                          loading={busyId === `approve:${p.id}`}
                          onClick={() => quickApprove(p)}
                        >
                          اعتماد (سليم)
                        </Button>
                      )}
                      <Link
                        to={`/admin/manage/${p.store.slug}/products/${p.id}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-fg/[0.05] hover:text-fg"
                      >
                        المحرر الكامل
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Pagination page={data?.page || 1} pages={data?.pages || 1} onChange={setPage} />

      <AdminProductSheet
        productId={editingId}
        onClose={() => setEditingId(null)}
        onSaved={() => reload()}
        depts={depts}
        issueTypes={issueTypes}
        audiences={data?.audiences}
        modaTypes={data?.modaTypes}
      />

      <AdminNoteDialog
        product={noteProduct}
        onClose={() => setNoteProduct(null)}
        onSaved={() => reload()}
        issueTypes={issueTypes}
      />

      <SmartFixDialog
        product={smartFixProduct}
        onClose={() => setSmartFixProduct(null)}
        onSaved={() => reload()}
        depts={depts}
      />

      <ConfirmDialog
        open={confirmPageFix}
        onClose={() => setConfirmPageFix(false)}
        onConfirm={runPageSmartFix}
        loading={bulkBusy}
        title="✨ إصلاح ذكي لمنتجات الصفحة؟"
        body={`سيقوم المساعد الذكي بتظبيط الأقسام وكتابة الوصف الناقص وتوضيح الأسماء لعدد (${fmtNum(fixableOnPageIds.length)}) منتج (حد أقصى ٢٠). المقاسات مش هتتضاف، والمنتجات مش هتتعتمد: هتفضل في المراجعة لحد ما تعتمدها بنفسك.`}
        confirmLabel="نعم، صلّح للمراجعة"
      />
    </div>
  );
}
