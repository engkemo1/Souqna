import PageHero from '../../components/market/PageHero.jsx';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LocateFixed, Navigation } from 'lucide-react';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import MobileBottomNav from '../../components/market/MobileBottomNav.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Field, Select, Switch } from '../../components/ui/Field.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { useApi, useLocalState } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { sp } from '../../lib/store.jsx';
import { useTitle } from '../../lib/useTitle.js';

const far = (km, ar) => (km < 1 ? (ar ? `${Math.max(50, Math.round(km * 20) * 50)} متر` : `${Math.max(50, Math.round(km * 20) * 50)} m`) : (ar ? `${km} كم` : `${km} km`));

const BANHA = { lat: 30.46, lng: 31.18 }; // the middle of Banha

/** «قريب منك»: pick your area (or let the phone say where you are) and see the closest shops and who is open now. */
export default function NearMe() {
  const { lang, tr } = useI18n(); const ar = lang === 'ar'; useTitle(ar ? 'محلات ملابس قريبة منك ومفتوحة دلوقتي' : 'Shops near you');
  const [pt, setPt] = useLocalState('twist.near', null); const [asking, setAsking] = useState(false); const [say, setSay] = useState(''); const [openOnly, setOpenOnly] = useState(false);
  const areas = useApi('/marketplace/delivery-areas');
  const list = useMemo(() => (areas.data?.areas || []).filter((a) => a.lat != null && a.lng != null).sort((a, b) => a.city.localeCompare(b.city, 'ar')), [areas.data]);
  const at = pt || BANHA; // nothing chosen yet: the shops of Banha, without distances
  const { data, error, reload } = useApi(`/near-stores?lat=${at.lat}&lng=${at.lng}`, { keepPrevious: false });
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const locate = () => {
    if (!navigator.geolocation) { setSay(ar ? 'المتصفح ده مش بيحدد المكان. اختار منطقتك.' : 'Choose your area instead.'); return; }
    setAsking(true); setSay('');
    navigator.geolocation.getCurrentPosition((p) => { setAsking(false); setPt({ id: 'gps', lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000 }); },
      () => { setAsking(false); setSay(ar ? 'مقدرناش نحدد مكانك. اختار منطقتك من القايمة.' : 'Could not find you. Choose your area.'); }, { timeout: 10000, maximumAge: 300000 });
  };
  const items = (data?.items || []).filter((s) => !openOnly || s.open); const known = (data?.items || []).some((s) => s.open != null);
  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <MarketHeader />
      <main className="container max-w-2xl pb-28 pt-6 sm:pt-10">
        <PageHero art="location" title={ar ? 'محلات قريبة منك' : 'Shops near you'} sub={ar ? 'اختار منطقتك وشوف أقرب محل ليك، ومين فاتح دلوقتي.' : 'Choose your area: the nearest shops, and who is open now.'} />
        <div className="mt-4 grid items-end gap-3 rounded-3xl border border-line bg-elevated p-4 sm:grid-cols-[1fr_auto]">
          <Field label={ar ? 'إنت فين؟' : 'Where are you?'}><Select value={pt?.id && pt.id !== 'gps' ? String(pt.id) : ''} onChange={(e) => { const a = list.find((x) => String(x.id) === e.target.value); if (a) setPt({ id: a.id, lat: a.lat, lng: a.lng }); }}><option value="" disabled>{pt?.id === 'gps' ? (ar ? 'مكاني الحالي' : 'My location') : (ar ? 'اختار منطقتك' : 'Choose your area')}</option>{list.map((a) => <option key={a.id} value={a.id}>{a.city}</option>)}</Select></Field>
          <Button variant="outline" icon={LocateFixed} loading={asking} onClick={locate}>{ar ? 'حدد مكاني' : 'Locate me'}</Button>
          {say && <p role="alert" className="text-sm text-sale sm:col-span-2">{say}</p>}
        </div>
        {known && <div className="mt-4"><Switch checked={openOnly} onChange={setOpenOnly} label={ar ? 'المفتوح دلوقتي بس' : 'Open now only'} /></div>}
        <div className="mt-4">
          {!pt && data?.items?.length > 0 && <p className="mb-3 text-sm text-muted">{ar ? 'اختار منطقتك فوق ونرتّبهم لك بالأقرب.' : 'Choose your area and we sort them by distance.'}</p>}
          {error ? <ErrorState error={error} onRetry={reload} /> : !data ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}</div>
            : !items.length ? <EmptyState art="shop" title={openOnly ? (ar ? 'مفيش محل مفتوح دلوقتي' : 'Nothing open now') : (ar ? 'مفيش محلات محددة مكانها قريب منك لسه' : 'No located shops near you yet')} body={ar ? 'كل محلات تويست بتوصّل لحد باب البيت.' : 'All Twist shops deliver to your door.'} action={<Button to="/stores">{ar ? 'شوف كل المحلات' : 'All shops'}</Button>} />
              : <ul className="space-y-3">{items.map((s) => (
                <li key={s.slug} className="flex items-center gap-3 rounded-2xl border border-line bg-elevated p-3">
                  <Link to={sp(s.slug)} className="flex min-w-0 flex-1 items-center gap-3">
                    {s.logo ? <SmartImage media={s.logo} alt="" className="h-16 w-16 shrink-0 rounded-2xl" sizes="64px" /> : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-lg font-bold text-white" style={{ background: s.logoColor }}>{s.logoInitials || tr(s.name).slice(0, 1)}</span>}
                    <span className="min-w-0"><b className="block truncate">{tr(s.name)}</b><span className="block truncate text-[13px] text-muted">{tr(s.address) || (ar ? `${s.productCount} منتج` : `${s.productCount} products`)}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-[13px] font-semibold">{pt && <span className="text-brand">{far(s.km, ar)}</span>}{s.open != null && <span className={s.open ? 'text-emerald-700' : 'text-sale'}>{s.open ? (ar ? 'مفتوح دلوقتي' : 'Open now') : (ar ? 'مقفول دلوقتي' : 'Closed now')}</span>}</span></span>
                  </Link>
                  <a href={s.mapUrl} target="_blank" rel="noopener noreferrer" aria-label={`${ar ? 'الطريق لمحل' : 'Directions to'} ${tr(s.name)}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-brand"><Navigation className="h-5 w-5" /></a>
                </li>))}</ul>}
        </div>
      </main>
      <MobileBottomNav />
    </div>
  );
}
