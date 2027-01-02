import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Camera, ClipboardPaste, Crop, ImageUp, PackagePlus, RefreshCcw, Share2, Smartphone } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import { api, upload } from '../../lib/api.js';
import { expectedVisualMs, recordVisualMs } from '../../lib/visualTiming.js';
import { useInstall } from '../../lib/pwa.js';
import { useApi } from '../../lib/hooks.js';
import { useDepartments } from '../../lib/departments.js';
import { visualHandoff } from '../../lib/visualHandoff.js';
import { useViewMemory } from '../../lib/viewMemory.js';
import { EN_LABELS } from '../../lib/visualLabels.js';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import Brand from '../../components/market/Brand.jsx';
import ProductRail from '../../components/market/ProductRail.jsx';
import PhotoCrop from '../../components/market/PhotoCrop.jsx';
import SearchProgress from '../../components/market/SearchProgress.jsx';
import StylistChat from '../../components/market/StylistChat.jsx';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../../components/store/ProductCard.jsx';
import Button from '../../components/ui/Button.jsx';
import { errorMessage } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';

/** shrink big phone photos before upload (faster on mobile data, same search quality) */
async function shrink(file, max = 1000) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); // a cut-out PNG has no background: JPEG would turn it black
  x.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.85));
}

/** What went wrong and what to do about it, in the shopper's words. */
function problemText(t, error, ar) {
  const own = {
    photo_unreadable: ar ? 'الصورة دي نوعها مش بيتفتح عندنا. خد لها سكرين شوت وارفع السكرين شوت.' : 'We cannot open this type of photo. Take a screenshot of it and upload that.',
    visual_provider_unavailable: ar ? 'فيه ضغط على البحث بالصورة دلوقتي. استنى ثواني ودوس «دوّر تاني».' : 'Photo search is busy right now. Wait a few seconds and try again.',
    network: ar ? 'النت قطع والصورة بتترفع. اتأكد من النت ودوس «دوّر تاني».' : 'The connection dropped during the upload. Check it and try again.',
  };
  return own[error?.code] || errorMessage(t, error);
}
const pieces = (n) => (n === 1 ? 'قطعة واحدة' : n === 2 ? 'قطعتين' : n <= 10 ? `${n} قطع` : `${n} قطعة`);

export default function VisualSearch() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const install = useInstall();
  const [sp, setSp] = useSearchParams();
  const { data: visualTypeData } = useApi('/visual-search/types');
  const { tops: list, label } = useDepartments();
  const [blob, setBlob] = useState(null);
  const [preview, setPreview] = useState('');
  const [box, setBox] = useState(null); // the part of the photo being searched (null = all of it)
  const [cropOpen, setCropOpen] = useState(false);
  const [dept, setDept] = useState('');
  const [type, setType] = useState(''); // '' = detect automatically
  const [active, setActive] = useState(0);
  const [state, setState] = useState({ loading: false, data: null, error: null });
  const [over, setOver] = useState(false);
  const { data: home } = useApi(preview ? null : '/marketplace?q=&category=all&sort=featured'); // something to look at under the empty page
  const input = useRef(null);
  const cam = useRef(null);
  const ar = lang === 'ar';
  const requestId = useRef(0);
  const [prog, setProg] = useState({ upload: 0, analysisStart: 0, expected: 6000 });
  const [voted, setVoted] = useState(() => new Set());
  const deptRef = useRef('');
  const canPasteBtn = typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.read);

  useEffect(() => { document.title = `${t('visual.title')} · ${t('app.name')}`; }, [t]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Back from a product = the same photo, results and place in the list (they used to be gone, and the photo had to be uploaded again).
  const view = useMemo(() => ({ blob, box, dept, type, active, data: state.data }), [blob, box, dept, type, active, state.data]);
  useViewMemory('visual', view, (v) => {
    if (!v?.blob || !v.data) return;
    setBlob(v.blob); setPreview(URL.createObjectURL(v.blob)); setBox(v.box); setDept(v.dept); deptRef.current = v.dept; setType(v.type); setActive(v.active);
    setState({ loading: false, data: v.data, error: null });
  }, () => {});

  const run = async (photo, department, garmentType, part = null) => {
    const id = ++requestId.current;
    setState({ loading: true, data: null, error: null });
    setProg({ upload: 0, analysisStart: 0, expected: expectedVisualMs() });
    try {
      // the same photo goes again with the frame; the server cuts it, so marking a piece is not counted as another search
      const fd = new FormData(); fd.append('file', photo, 'photo.jpg'); if (part) fd.append('box', part.map((v) => v.toFixed(4)).join(',')); if (department) fd.append('department', department); if (garmentType) fd.append('type', garmentType);
      let started = 0;
      const send = () => upload('/visual-search', fd, (pct) => {
        if (id !== requestId.current) return;
        if (pct >= 100 && !started) { started = Date.now(); setProg((p) => ({ ...p, upload: 100, analysisStart: started })); }
        else if (!started) setProg((p) => ({ ...p, upload: pct }));
      });
      // the server restarting, or a blip in the signal: one quiet second try before the shopper sees an error
      const data = await send().catch(async (e) => { if (![0, 502, 503, 504].includes(e?.status) || e?.code === 'visual_disabled') throw e; await new Promise((ok) => setTimeout(ok, 1500)); return send(); });
      if (!started) started = Date.now();
      if (id === requestId.current) { recordVisualMs(Date.now() - started); setActive(0); setState({ loading: false, data, error: null }); }
    } catch (e) { if (id === requestId.current) setState({ loading: false, data: null, error: e }); }
  };
  const handleFile = async (file) => {
    if (!file) return;
    if (!String(file.type || 'image/jpeg').startsWith('image/')) { toast({ tone: 'error', title: ar ? 'الملف ده مش صورة. اختار صورة للقطعة.' : 'This file is not a photo.' }); return; }
    let b; try { b = await shrink(file); } catch { b = file; }
    setBlob(b); setPreview(URL.createObjectURL(b)); setType(''); setBox(null); setCropOpen(false); run(b, deptRef.current, '');
    window.scrollTo({ top: 0 });
  };
  const pick = (e) => { const file = e.target.files?.[0]; e.target.value = ''; handleFile(file); };

  // a photo already picked on the home banner: search with it at once, never ask for it again
  useEffect(() => {
    const file = visualHandoff.search; visualHandoff.search = null;
    if (file) handleFile(file);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // a photo shared straight from Instagram / WhatsApp / the gallery (installed app → Share → Twist)
  useEffect(() => {
    const token = sp.get('shared'); if (!token) return;
    (async () => {
      try { const r = await fetch(`/api/visual-search/shared/${encodeURIComponent(token)}`); if (r.ok) await handleFile(await r.blob()); }
      catch { /* the photo expired — the normal picker is still there */ }
      setSp({}, { replace: true });
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Ctrl/Cmd+V or long-press → paste anywhere on the page
  useEffect(() => {
    const onPaste = (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); handleFile(f); } };
    window.addEventListener('paste', onPaste); return () => window.removeEventListener('paste', onPaste);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pasteFromClipboard = async () => {
    try {
      for (const item of await navigator.clipboard.read()) { const type = item.types.find((x) => x.startsWith('image/')); if (type) { handleFile(await item.getType(type)); return; } }
      toast({ tone: 'error', title: t('visual.pasteEmpty') });
    } catch { toast({ tone: 'error', title: t('visual.pasteEmpty') }); }
  };
  const onDrop = (e) => { e.preventDefault(); setOver(false); handleFile(e.dataTransfer?.files?.[0]); };

  const changeType = (value) => { setType(value); if (blob) run(blob, dept, value, box); };
  const searchPart = (part) => { setCropOpen(false); setBox(part); setType(''); run(blob, dept, '', part); };
  const wholePhoto = () => { setBox(null); setType(''); run(blob, dept, ''); };
  const changeDept = (d) => { setDept(d); deptRef.current = d; if (blob) run(blob, d, type, box); };

  const groupLabel = (g) => (lang === 'ar' ? g.label : (EN_LABELS[g.type] || g.label));
  const groups = (state.data?.groups || []).filter((g) => g.items.length);
  const current = groups[Math.min(active, Math.max(0, groups.length - 1))];
  const noMatch = Boolean(state.data) && groups.length === 0;
  // «closest alternatives» (below the strict floor, same garment type): shown under the exact matches or under the sourcing offer
  const similarSource = current ? current.similar || [] : (state.data?.groups || []).flatMap((g) => g.similar || []);
  const similar = [...new Map(similarSource.map((p) => [`${p.store.slug}-${p.id}`, p])).values()].slice(0, 12);
  const detectedLabel = (state.data?.detected || []).map(groupLabel).find(Boolean) || '';
  const requestHref = `/request?from=visual&title=${encodeURIComponent(t('visual.requestTitle', { item: detectedLabel || t('visual.itemFallback') }))}`;

  // «مش شبه»: tell us a result does not match, so we can fix the catalogue / model. Counted only; the shopper just gets a thank-you.
  const reportBad = async (p, family) => {
    setVoted((v) => new Set(v).add(p.id));
    try { await api('/visual-feedback', { method: 'POST', body: { product_id: p.id, model: state.data?.model || '', family: family || '' } }); toast({ title: lang === 'ar' ? 'شكراً، هنراجعها' : 'Thanks, we will review it' }); } catch { /* best effort */ }
  };

  const share = async () => {
    try {
      const items = groups.flatMap((g) => g.items.slice(0, 4).map((p) => ({ id: p.id, label: groupLabel(g) }))).slice(0, 12);
      const { url } = await api('/look-share', { method: 'POST', body: { title: t('visual.shareTitle'), kind: 'visual', items } });
      const link = `${window.location.origin}${url}`;
      if (navigator.share) { try { await navigator.share({ title: t('visual.shareTitle'), text: t('visual.shareText'), url: link }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      window.open(`https://wa.me/?text=${encodeURIComponent(`${t('visual.shareText')} ${link}`)}`, '_blank', 'noopener');
    } catch { toast({ tone: 'error', title: t('visual.shareFailed') }); }
  };

  return (
    <div className="min-h-dvh">
      <MarketHeader />
      <main className={cx('container pt-4 sm:pt-8', preview ? 'pb-20' : 'pb-2')}>
        <div className={cx('mx-auto', preview ? 'max-w-3xl' : 'max-w-6xl')}>
          <input ref={input} type="file" accept="image/*" className="sr-only" onChange={pick} aria-label={t('visual.pick')} />
          <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} aria-label={ar ? 'صوّر دلوقتي' : 'Take a photo'} />
          {!preview ? (
            <>
              <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}
                className="grid overflow-hidden rounded-3xl border border-line bg-elevated md:grid-cols-2">
                <div className="hidden place-items-center px-4 md:order-2 md:grid md:py-6" style={{ background: '#0B3985' }}>
                  <img src="/brand/photo-scan.webp" alt="" width="760" height="646" decoding="async" className="h-auto w-[min(68%,240px)] md:w-full md:max-w-[440px]" loading="lazy" />
                </div>
                <div className="flex flex-col justify-center p-4 sm:p-8 lg:p-12">
                  <div className="-mx-4 -mt-4 mb-4 flex h-[150px] items-center justify-center overflow-hidden md:hidden" style={{ background: '#0B3985' }}><img src="/brand/photo-scan.webp" alt="" width="760" height="646" decoding="async" className="h-[178px] w-auto max-w-none" /></div>
                  <h1 className="font-display text-[21px] font-bold leading-[1.3] text-[#03244D] sm:text-[26px] lg:text-[36px]">{ar ? <>شفت لبس عجبك؟ <span className="text-[#D94F00]">البسه زيه</span></> : t('visual.title')}</h1>
                  <p className="mt-1 text-[13.5px] leading-6 text-muted sm:mt-2 sm:text-[15px] sm:leading-7 lg:text-[16px]">{ar ? 'ارفع صورته، ونوريك أقرب قطع ليه في المحلات اللي حواليك بأسعارها.' : t('visual.sub')}</p>

                  {/* computers: one box to click, or to drop / paste a photo on. The camera button means nothing there. */}
                  <button type="button" onClick={() => input.current?.click()}
                    className={cx('mt-6 hidden w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition [@media(min-width:768px)_and_(hover:hover)_and_(pointer:fine)]:flex', over ? 'border-[#D94F00] bg-[#FFF3EB]' : 'border-line-strong bg-[#F6F8FB] hover:border-[#D94F00] hover:bg-[#FFF9F5]')}>
                    <span className="inline-flex h-[52px] items-center gap-2.5 rounded-2xl bg-[#03244D] px-7 text-[16px] font-bold text-white"><ImageUp className="h-5 w-5" aria-hidden="true" />{ar ? 'اختار الصورة' : 'Choose a photo'}</span>
                    <span className="text-[14px] text-muted">{t('visual.dropHint')}</span>
                  </button>
                  {/* phones and tablets: the gallery or the camera */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2.5 [@media(min-width:768px)_and_(hover:hover)_and_(pointer:fine)]:hidden">
                    <button type="button" onClick={() => input.current?.click()} className="inline-flex h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#03244D] text-[15px] font-bold text-white transition active:scale-[.98]"><ImageUp className="h-5 w-5" aria-hidden="true" />{ar ? 'اختار الصورة' : 'Choose a photo'}</button>
                    <button type="button" onClick={() => cam.current?.click()} className="inline-flex h-[54px] items-center justify-center gap-2 rounded-2xl border border-line-strong bg-white text-[15px] font-bold text-[#03244D] transition active:scale-[.98]"><Camera className="h-5 w-5" aria-hidden="true" />{ar ? 'صوّر دلوقتي' : 'Take a photo'}</button>
                  </div>
                  {canPasteBtn && <button type="button" onClick={pasteFromClipboard} className="mt-2 hidden min-h-11 items-center gap-1.5 self-center sm:inline-flex text-[14px] font-semibold text-[#03244D] underline-offset-4 hover:underline"><ClipboardPaste className="h-4 w-4" aria-hidden="true" />{t('visual.paste')}</button>}
                </div>
              </div>
            </>
          ) : (
            <>
              <style>{'.visual-scan{top:50%}@media (prefers-reduced-motion:no-preference){.visual-scan{animation:visual-scan 1.6s ease-in-out infinite alternate}@keyframes visual-scan{from{top:4%}to{top:95%}}}'}</style>
              <h1 className="sr-only">{t('visual.title')}</h1>
              <div className="rounded-3xl border border-line bg-elevated p-3 text-start sm:p-4">
                <div className="flex items-center gap-3.5">
                  <button type="button" onClick={() => setCropOpen(true)} disabled={state.loading} aria-label={ar ? 'حدّد القطعة في الصورة' : 'Mark the piece in the photo'} className="relative block h-28 w-24 shrink-0 overflow-hidden rounded-2xl bg-secondary sm:h-36 sm:w-28">
                    <img src={preview} alt={ar ? 'صورتك' : 'Your photo'} className="h-full w-full object-contain" />
                    {state.loading && <span aria-hidden="true" className="visual-scan absolute inset-x-0 h-0.5 bg-[#FF8A3D] shadow-[0_0_12px_3px_rgba(255,138,61,.7)]" />}
                    {box && !state.loading && <span className="absolute inset-x-1 bottom-1 rounded-lg bg-[#03244D]/90 py-0.5 text-center text-[11px] font-bold text-white">{ar ? 'جزء محدّد' : 'Marked part'}</span>}
                  </button>
                  <div className="min-w-0 flex-1" aria-live="polite">
                    <p className="text-[16px] font-bold leading-6">{state.loading ? t('visual.searching') : state.error ? t('visual.searchErrorTitle') : groups.length ? (ar ? `لقينا ${pieces(state.data.total)} شبه صورتك` : t('visual.results', { n: state.data.total })) : state.data ? (similar.length ? (ar ? 'مش نفسها بالظبط، بس دي أقرب حاجات عندنا' : t('visual.similarTitle')) : (ar ? 'مالقيناش حاجة شبهها' : t('visual.none'))) : ''}</p>
                    {state.loading ? <SearchProgress uploadPct={prog.upload} analysisStart={prog.analysisStart} expectedMs={prog.expected} /> : state.data && <p className="mt-1 text-[13px] leading-5 text-muted">{ar ? (box ? 'بندوّر على الجزء اللي حددته بس.' : 'فيه أكتر من حاجة في الصورة؟ حدّد القطعة اللي عايزها.') : (box ? 'Searching the part you marked.' : 'More than one thing in the photo? Mark the piece you want.')}</p>}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                  <Button variant="primary" icon={Crop} disabled={state.loading} onClick={() => setCropOpen(true)}>{ar ? 'حدّد القطعة' : 'Mark the piece'}</Button>
                  <Button variant="outline" icon={RefreshCcw} onClick={() => input.current?.click()}>{ar ? 'صورة تانية' : t('visual.again')}</Button>
                  {box && !state.loading && <button type="button" onClick={wholePhoto} className="col-span-2 min-h-11 text-sm font-semibold text-muted underline-offset-4 hover:underline sm:order-first">{ar ? 'ارجع للصورة كلها' : 'Search the whole photo'}</button>}
                </div>
              </div>
              <PhotoCrop open={cropOpen} onClose={() => setCropOpen(false)} src={preview} box={box} onSearch={searchPart} />
            </>
          )}
          {!preview && !install.installed && install.canPrompt && (
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-secondary p-4 text-start">
              <Smartphone className="h-6 w-6 shrink-0 text-brand" />
              <p className="flex-1 text-[13.5px] leading-relaxed">{t('visual.installTip')}</p>
              <Button variant="outline" onClick={install.install}>{t('visual.install')}</Button>
            </div>
          )}
        </div>

        {preview && !state.loading && (groups.length > 1 || type) && (
          <section className="mx-auto mt-6 max-w-5xl">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0 [scrollbar-width:none]" role="tablist" aria-label={t('visual.detected')}>
              {groups.length > 1 && <span className="shrink-0 self-center text-sm font-semibold text-muted">{t('visual.detected')}</span>}
              {groups.length > 1 && groups.map((g, i) => (
                <button key={g.type || i} type="button" role="tab" aria-selected={current === g} onClick={() => setActive(i)}
                  className={cx('shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition', current === g ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-elevated hover:border-fg')}>
                  {groupLabel(g)} <span className="opacity-70">({g.items.length})</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {preview && !state.loading && !state.error && (
          <details className="mx-auto mt-5 max-w-5xl rounded-3xl border border-line bg-elevated p-4 sm:p-5" open={Boolean(type)}>
            <summary className="cursor-pointer text-sm font-semibold">{t('visual.notThis')}</summary>
            <div className="mt-3 flex flex-wrap justify-center gap-2" role="group" aria-label={t('visual.chooseType')}>
              <button type="button" aria-pressed={!type} onClick={() => changeType('')}
                className={cx('rounded-full border px-3.5 py-2 text-sm font-medium transition', !type ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-elevated hover:border-fg')}>{t('visual.auto')}</button>
              {(visualTypeData?.types || []).map((option) => (
                <button key={option.key} type="button" aria-pressed={type === option.key} onClick={() => changeType(option.key)}
                  className={cx('rounded-full border px-3.5 py-2 text-sm font-medium transition', type === option.key ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-elevated hover:border-fg')}>
                  {lang === 'ar' ? option.ar : (EN_LABELS[option.key] || option.key)}
                </button>
              ))}
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <p className="mb-2 text-center text-sm font-semibold">{t('visual.departmentFilter')}</p>
              <div className="flex flex-wrap justify-center gap-2" role="tablist" aria-label={t('visual.departmentFilter')}>
                {[{ slug: '', name: t('visual.allDepts') }, ...list.map((d) => ({ slug: d.slug, name: label(d.slug) }))].map((d) => (
                  <button key={d.slug} type="button" role="tab" aria-selected={dept === d.slug} onClick={() => changeDept(d.slug)}
                    className={cx('h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition', dept === d.slug ? 'border-fg bg-fg text-canvas' : 'border-line-strong bg-elevated hover:border-fg')}>{d.name}</button>
                ))}
              </div>
            </div>
          </details>
        )}

        <div className="mx-auto mt-8 max-w-6xl">
          {state.data && state.data.reliable === false && !state.loading && <p role="note" className="mx-auto mb-5 max-w-2xl rounded-2xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">{lang === 'ar' ? 'البحث دلوقتي بالألوان والشكل بس، فممكن تظهر قطع لونها قريب ونوعها مختلف. لو مش شبه صورتك، دوس على «مش شبه».' : 'Search is matching colours and shape only right now, so some results may be a different type of item.'}</p>}
          {state.loading && <ProductGrid>{Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>}
          {state.error && <div role="alert" className="mx-auto max-w-xl rounded-3xl border border-sale/20 bg-sale/5 p-6 text-center"><p className="font-semibold">{t('visual.searchErrorTitle')}</p><p className="mt-2 text-sm text-muted">{problemText(t, state.error, ar)}</p><Button className="mt-4" onClick={() => blob && run(blob, dept, type, box)}>{t('visual.retry')}</Button></div>}
          {current && (
            <>
              <div className="mb-4 flex items-center justify-between gap-2"><h2 className="min-w-0 font-display text-xl font-bold">{ar ? 'الأقرب لصورتك' : t('visual.results', { n: current.items.length })}{groupLabel(current) && <span className="mt-0.5 block text-[14px] font-semibold text-muted">{groupLabel(current)}</span>}</h2><Button variant="outline" size="sm" className="shrink-0" icon={Share2} onClick={share}>{ar ? 'شارك' : t('visual.share')}</Button></div>
              <ProductGrid>{current.items.map((p, i) => (
                <div key={`${p.store.slug}-${p.id}`} className="relative">
                  <ProductCard product={p} slug={p.store.slug} index={i} showStore />
                  <button type="button" disabled={voted.has(p.id)} onClick={() => reportBad(p, current.type)} className="mt-1.5 w-full rounded-lg py-1.5 text-center text-[12.5px] text-muted underline-offset-4 hover:underline disabled:no-underline disabled:opacity-60">{voted.has(p.id) ? (lang === 'ar' ? 'اتسجّل، شكراً' : 'Noted, thanks') : (lang === 'ar' ? 'مش شبه صورتي؟' : 'Not like my photo?')}</button>
                </div>
              ))}</ProductGrid>
              <p className="mt-8 text-center text-sm text-muted">{t('visual.note')}</p>
            </>
          )}
          {similar.length > 0 && !state.loading && (
            <section className={current ? 'mt-12' : ''} aria-labelledby="similar-title">
              <div className="mb-5"><h2 id="similar-title" className="font-display text-xl font-bold">{t('visual.similarTitle')}</h2><p className="mt-1 text-sm text-muted">{t('visual.similarSub')}</p></div>
              <ProductGrid>{similar.map((p, i) => (
                <div key={`similar-${p.store.slug}-${p.id}`} className="relative">
                  <ProductCard product={p} slug={p.store.slug} index={i} showStore />
                </div>
              ))}</ProductGrid>
            </section>
          )}
          {noMatch && !state.loading && (
            <div className="mx-auto mt-8 max-w-xl rounded-3xl border border-line bg-elevated p-6 text-center sm:p-8">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-secondary text-brand"><PackagePlus className="h-6 w-6" /></span>
              <h2 className="mt-4 font-display text-xl font-bold">{t('visual.noMatchTitle')}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{ar ? 'ابعتلنا صورتها ونوفرهالك ونعاينها قبل ما تستلمها.' : t('visual.noMatchBody')}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Link to={requestHref} onClick={() => { visualHandoff.blob = blob; }} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-btn px-5 text-sm font-bold text-on-btn transition hover:opacity-90 active:scale-[0.98]"><PackagePlus className="h-4 w-4" />{t('visual.getIt')}</Link>
                <Button variant="outline" onClick={() => input.current?.click()} icon={RefreshCcw}>{t('visual.again')}</Button>
                {dept && <Button variant="outline" onClick={() => changeDept('')}>{t('visual.tryAllDepts')}</Button>}
              </div>
            </div>
          )}
        </div>
      </main>
      {!preview && <ProductRail title={t('market.newArrivals')} items={home?.newest} to="/search?sort=newest" />}
      <footer className="container flex items-center justify-between border-t border-line py-8 text-sm text-muted"><Brand /><p>© {new Date().getFullYear()} {t('market.footer')}</p></footer>
      <StylistChat />
    </div>
  );
}
