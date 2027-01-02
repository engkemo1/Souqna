import { EmptyState } from '../../components/ui/States.jsx';
import OrderComments from '../../components/OrderComments.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Banknote, Lock, ShoppingBag, Store, MapPin, Tag, X } from 'lucide-react';
import { GOVERNORATES } from '@souqna/shared';
import { useMarketCart } from '../../lib/cart.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { formatMoney } from '../../lib/format.js';
import { api } from '../../lib/api.js';
import { useBuyer } from '../../lib/buyer.jsx';
import { useLocalState } from '../../lib/hooks.js';
import { syncOrderPush } from '../../lib/orderPush.js';
import { rememberOrder } from '../../lib/recentOrders.js';
import { Field, Input, Select, Textarea } from '../../components/ui/Field.jsx';
import Button from '../../components/ui/Button.jsx';
import FinalSaleNote from '../../components/market/FinalSaleNote.jsx';
import TrySizes from '../../components/market/TrySizes.jsx';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import ShipmentChoice from '../../components/market/ShipmentChoice.jsx';
import { useDeliveryPromise, daysText } from '../../lib/deliveryDays.js';
import DeliveryBreakdown from '../../components/market/DeliveryBreakdown.jsx';
import { loadGifts } from '../../lib/promoClient.js';
import { GiftRows, AppliedOffers } from '../../components/promo/CartOffers.jsx';
import SmartImage from '../../components/ui/SmartImage.jsx';
import { areaLooksReal } from '../../lib/areaCheck.js';
import { followGov, govCodesOfArea, GOV_CODE_BY_AR } from '../../lib/egyptAreas.js';
import { ask } from '../../lib/ask.js';
import { tryOnAt, tryOnText } from '../../lib/tryOn.js';
import { SHEET_GOVS, areasFor, isBanhaVillage, newerShipTo, readShipTo, saveShipTo } from '../../lib/shipTo.js';
import { markCheckout } from '../../components/market/WhyLeft.jsx';
import ShipByPhone from '../../components/market/ShipByPhone.jsx';
import AreaCombobox from '../../components/market/AreaCombobox.jsx';
import { CheckoutLocationPicker, reverseGeocode } from '../../components/ui/MapView.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { cx } from '../../components/ui/cx.js';
import { useTitle } from '../../lib/useTitle.js';
import { sizeWithWord } from '../../lib/childSize.js';
import { journeyPlace, journeyContact, journeyLog } from '../../lib/journey.js';
import StickyBuyBar from '../../components/market/StickyBuyBar.jsx';
import { cleanPhone, typePhone } from '../../lib/phone.js';
import GiftBox, { EMPTY_GIFT } from '../../components/market/GiftBox.jsx';

const PHONE = /^01[0125][0-9]{8}$/;
// fills the delivery fields from one of the signed-in shopper's saved addresses (name / phone only when still empty)
const nzArea = (v) => ` ${String(v || '').toLocaleLowerCase('ar-EG').replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ذ/g, 'ز').replace(/[,\-،_.\n]/g, ' ').replace(/\s+/g, ' ').trim()} `;
/** Longest listed area whose whole name appears in the text (null if none); `skip` = the name already chosen. */
const areaInText = (areas, gov, text, skip = '') => {
  const t = nzArea(text); let best = null;
  for (const a of areasFor(areas, gov)) {
    const n = nzArea(a.name); if (n.trim().length < 3 || n.trim() === nzArea(skip).trim()) continue;
    if (t.includes(n) && (!best || n.length > nzArea(best.name).length)) best = a;
  }
  return best;
};
/** The customer's own address text stays as typed; when he dropped a pin, its exact point is added as a map link so the courier opens the same spot (the order has no separate coordinates field). */
const withPin = (address, pin) => { const a = address.trim(); if (!pin || !Number.isFinite(pin.lat) || !Number.isFinite(pin.lng)) return a; const link = `📍 https://maps.google.com/?q=${pin.lat.toFixed(6)},${pin.lng.toFixed(6)}`; return `${a.slice(0, 240 - link.length - 1)}\n${link}`; };
const withSavedAddress = (f, a) => ({ ...f, governorate: a.governorate || f.governorate, city: a.city, address: a.address, name: f.name.trim() ? f.name : (a.name || f.name), phone: f.phone.trim() ? f.phone : (a.phone || f.phone) });

export default function MarketCheckout() {
  const cart = useMarketCart();
  const { lang, t } = useI18n();
  const ar = lang === 'ar';
  const navigate = useNavigate();
  const toast = useToast();
  const [saved, setSaved] = useLocalState('souqna.customer', { name: '', phone: '', governorate: 'Qalyubia', city: '', address: '' });
  // The saved customer can be partial (e.g. only {city}) or hold non-strings from an older build: fill every field so the form never holds undefined (.trim() on it crashed the page).
  const [newerPlace] = useState(() => newerShipTo(saved)); // chosen in the basket after the last order: the address must not go back to the old place (and its old price)
  const [form, setForm] = useState(() => ({ name: '', phone: '', governorate: 'Qalyubia', city: '', address: '', ...Object.fromEntries(Object.entries(saved && typeof saved === 'object' ? saved : {}).filter(([, v]) => typeof v === 'string')), ...(typeof saved?.city === 'string' && saved.city.trim() ? (newerPlace ? { ...newerPlace, address: '' } : {}) : readShipTo() || {}), notes: '' })); // the place chosen in the basket comes along
  useEffect(() => { if (cart.items.length) markCheckout(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [gift, setGift] = useState(EMPTY_GIFT);
  const { buyer } = useBuyer() || {};
  const [myAddrs, setMyAddrs] = useState([]);
  useEffect(() => {
    if (!buyer?.id) { setMyAddrs([]); return undefined; }
    let live = true;
    api('/buyer/addresses').then((r) => {
      if (!live) return;
      const items = r.items || []; setMyAddrs(items);
      const d = items.find((x) => x.isDefault);
      if (d && !(newerPlace && (newerPlace.governorate !== d.governorate || (newerPlace.city && newerPlace.city !== d.city)))) setForm((f) => (f.address.trim() ? f : withSavedAddress(f, d))); // only when nothing is typed yet, and never over a place just chosen in the basket
    }).catch(() => {});
    return () => { live = false; };
  }, [buyer?.id]);
  const [storeNotes, setStoreNotes] = useState({});   // slug -> this store's instructions
  const [coords, setCoords] = useState(null);
  const [quotes, setQuotes] = useState(null);
  useTitle(ar ? 'إتمام الطلب' : 'Checkout');
  const [deliveryQuote, setDeliveryQuote] = useState(null);
  const [shipMode, setShipMode] = useState('together'); // only matters when the stores' delivery times differ: one shipment or one per delivery time
  const [quotedMode, setQuotedMode] = useState('together'); // which choice the shown fee was calculated for: a tap on «place order» right after switching must never use the old fee
  const [mixedInfo, setMixedInfo] = useState(null); // kept while the fee is re-fetched so the choice card never flickers away
  const [quoteVersion, setQuoteVersion] = useState(0);
  const [error, setError] = useState('');
  const [fieldErr, setFieldErr] = useState({}); // what is missing, shown under its own field
  const [busy, setBusy] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [appliedCode, setAppliedCode] = useState(() => { try { return localStorage.getItem('twist.pending.coupon') || null; } catch { return null; } }); // the friend's invite gift is applied for them
  const [codes, setCodes] = useState({});
  const [couponMsg, setCouponMsg] = useState('');
  const [tryChoice, setTryPick] = useState(null);   // { key, altVariantId, size } - one piece sent in two sizes
  const [tryVersion, setTryVersion] = useState(0);
  const [applying, setApplying] = useState(false);
  const groups = useMemo(() => Object.values(cart.items.reduce((acc, line) => {
    (acc[line.storeSlug] ||= { slug: line.storeSlug, name: line.storeName, items: [] }).items.push(line);
    return acc;
  }, {})), [cart.items]);
  const groupKey = JSON.stringify(groups.map((g) => [g.slug, g.items.map((i) => [i.productId, i.variantId, i.qty])]));
  // A store that closed while its pieces sat in the basket would block pricing and delivery: drop it and tell the shopper.
  const slugKey = groups.map((g) => g.slug).sort().join(',');
  const deliveryInfo = useDeliveryPromise(groups.map((g) => g.slug), form.city);
  const deliveryDays = deliveryInfo.days;
  const promiseOf = (slug) => { const p = deliveryInfo.promise[slug]; const d = deliveryDays[slug] || 1; return { min: p?.min || d, max: p?.max || d }; };
  const maxDays = Math.max(1, ...groups.map((g) => promiseOf(g.slug).max));
  const minDaysAll = Math.max(1, ...groups.map((g) => promiseOf(g.slug).min));
  useEffect(() => {
    if (!slugKey) return undefined;
    let alive = true;
    api('/marketplace/cart-check', { method: 'POST', body: { slugs: slugKey.split(',') } }).then((r) => {
      if (!alive || !r?.closed?.length) return;
      const gone = new Set(r.closed);
      cart.items.filter((l) => gone.has(l.storeSlug)).forEach((l) => cart.remove(l.key));
      toast({ tone: 'error', title: ar ? 'شيلنا من سلتك منتجات من محل اتقفل. كمّل طلبك بالباقي.' : 'We removed items from a store that has closed. You can continue with the rest.' });
    }).catch(() => {});
    return () => { alive = false; };
  }, [slugKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const phone = cleanPhone(form.phone); // Arabic digits, +20 and spaces are fine
  const phoneForQuote = PHONE.test(phone) ? phone : '';
  useEffect(() => { if (!phoneForQuote) return undefined; const id = setTimeout(() => journeyContact(form.name, phoneForQuote), 1500); return () => clearTimeout(id); }, [phoneForQuote, form.name]); // admin «رحلة الزوار»: lets the team follow up on an abandoned cart
  // Returning buyer: a known number pre-fills the form. Anyone gets first name + area; full details only on the device that ordered (token kept after an order).
  const [returning, setReturning] = useState(null);
  useEffect(() => {
    if (!phoneForQuote) { setReturning(null); return undefined; }
    let live = true;
    const timer = setTimeout(() => {
      let token; try { token = (JSON.parse(localStorage.getItem('souqna.rb') || '{}'))[phoneForQuote]; } catch { /* private mode */ }
      api('/marketplace/returning', { method: 'POST', body: { phone: phoneForQuote, ...(token ? { token } : {}) } }).then((r) => {
        if (!live || !r?.found) { if (live) setReturning(null); return; }
        setReturning(r);
        // the last order's place fills an empty form only: an area typed just now, or chosen in the basket, is where this order goes
        const moved = (f) => (f.city.trim() && f.city.trim() !== String(r.city || '').trim()) || (newerPlace && newerPlace.governorate !== r.governorate);
        setForm((f) => ({
          ...f,
          name: f.name.trim() ? f.name : (r.verified ? r.name : f.name),
          ...(r.verified && !moved(f) ? { governorate: r.governorate || f.governorate, city: r.city || f.city, address: f.address.trim() ? f.address : (r.address || f.address) } : {}),
        }));
      }).catch(() => { if (live) setReturning(null); });
    }, 400);
    return () => { live = false; clearTimeout(timer); };
  }, [phoneForQuote]);
  const couponErrorText = (code, min) => ({
    coupon_invalid: ar ? 'الكود ده مش صحيح.' : 'This code is not valid.',
    coupon_expired: ar ? 'الكود ده انتهى.' : 'This code has expired.',
    coupon_not_started: ar ? 'الكود ده لسه مابدأش.' : 'This code has not started yet.',
    coupon_used_up: ar ? 'الكود ده خلص عدد مرات استخدامه.' : 'This code has been used up.',
    coupon_first_order_only: ar ? 'الكود ده لأول طلب بس.' : 'This code is for first orders only.',
    coupon_already_used: ar ? 'انت استخدمت الكود ده قبل كده.' : 'You already used this code.',
    coupon_min_subtotal: ar ? `الكود ده بيشتغل لما المنتجات توصل ${formatMoney(min || 0, lang)}.` : `This code needs at least ${formatMoney(min || 0, lang)} in items.`,
    coupon_one_store: ar ? 'الكود ده بيطبّق على محل واحد في السلة.' : 'This code applies to one store in the basket.',
  }[code] || (ar ? 'مش قادرين نطبّق الكود.' : 'The code could not be applied.'));

  useEffect(() => {
    let alive = true;
    if (!groups.length) { setQuotes(null); return () => { alive = false; }; }
    setQuotes(null);
    const askQuote = (group, code) => ask(`/stores/${group.slug}/quote`, { items: group.items.map((l) => ({ productId: l.productId, variantId: l.variantId, color: l.color || null, size: l.size || null, qty: l.qty })), gifts: loadGifts(group.slug), ...(code ? { coupon: code } : {}), ...(phoneForQuote ? { phone: phoneForQuote } : {}) }, { alive: () => alive });
    (async () => {
      let rows = await Promise.all(groups.map(async (group) => [group.slug, await askQuote(group, appliedCode)]));
      let used = Object.fromEntries(groups.map((g) => [g.slug, appliedCode || null]));
      if (appliedCode) {
        const ok = rows.filter(([, qt]) => qt.coupon);
        if (!ok.length) {
          const bad = rows.map(([, qt]) => qt).find((qt) => qt.couponError && qt.couponError !== 'coupon_invalid') || rows[0][1];
          if (alive) { setCouponMsg(couponErrorText(bad.couponError, bad.couponMinSubtotal)); setAppliedCode(null); }
          return;
        }
        // A fixed-amount / free-delivery Twist code is one gift per basket: give it to the biggest store only.
        if (ok.length > 1 && ok.some(([, qt]) => qt.coupon.source === 'platform' && qt.coupon.type !== 'percentage')) {
          const best = ok.reduce((m, r) => (r[1].subtotal > m[1].subtotal ? r : m))[0];
          rows = await Promise.all(rows.map(async ([slug, qt]) => (qt.coupon && slug !== best ? [slug, await askQuote(groups.find((g) => g.slug === slug), null)] : [slug, qt])));
          used = Object.fromEntries(rows.map(([slug, qt]) => [slug, qt.coupon ? appliedCode : null]));
        } else used = Object.fromEntries(rows.map(([slug, qt]) => [slug, qt.coupon ? appliedCode : null]));
        if (alive) setCouponMsg('');
      }
      if (alive) { setQuotes(Object.fromEntries(rows)); setCodes(used); }
    })().catch(() => { if (alive) setError(ar ? 'مش قادرين نراجع الأسعار والتوفر دلوقتي. جرّب تاني.' : 'We could not verify prices and availability. Please try again.'); });
    return () => { alive = false; };
  }, [groupKey, ar, quoteVersion, appliedCode, phoneForQuote]); // eslint-disable-line react-hooks/exhaustive-deps

  const [govFees, setGovFees] = useState({}); // governorates with one fixed delivery price
  // outside the price sheet the governorate alone is enough for a price: no need to type the area first
  const quoteCity = form.city.trim().length >= 2 ? form.city.trim() : form.governorate !== 'Qalyubia' && govFees[form.governorate] ? t(`gov.${form.governorate}`) : '';
  useEffect(() => {
    let alive = true;
    if (!groups.length || !quoteCity) { setDeliveryQuote(null); setMixedInfo(null); return () => { alive = false; }; }
    setDeliveryQuote(null);
    const timer = setTimeout(() => {
      ask('/marketplace/delivery-fee', { governorate: form.governorate, city: quoteCity, shipments: shipMode, ...(phoneForQuote ? { phone: phoneForQuote } : {}), stores: groups.map((g) => ({ slug: g.slug, gifts: loadGifts(g.slug), items: g.items.map((l) => ({ productId: l.productId, variantId: l.variantId, color: l.color || null, size: l.size || null, qty: l.qty })), ...(codes[g.slug] ? { coupon: codes[g.slug] } : {}) })) }, { alive: () => alive })
        .then((fee) => { if (alive) { setDeliveryQuote(fee); setQuotedMode(shipMode); setMixedInfo(fee.mixed || null); if (!fee.mixed) setShipMode('together'); } })
        .catch(() => { if (alive) setError(ar ? 'مش قادرين نحدد رسوم التوصيل للمنطقة دي. جرّب تاني.' : 'We could not calculate delivery for this area. Please try again.'); });
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [groupKey, ar, form.governorate, quoteCity, quoteVersion, JSON.stringify(codes), phoneForQuote, shipMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const [areas, setAreas] = useState([]);
  const tryOn = tryOnAt({ governorate: form.governorate, city: form.city }, areas.length ? areas : null); // trying at the door is for Banha only
  const tryPick = tryOn === 'yes' ? tryChoice : null;
  const [areaDoubt, setAreaDoubt] = useState(false); // the typed area does not look like a place: ask once before ordering
  const [areaOk, setAreaOk] = useState(''); // the area text the shopper confirmed
  useEffect(() => { let alive = true; api('/marketplace/delivery-areas').then((d) => { if (alive) setGovFees(d?.governorates || {}); if (alive) setAreas((d?.areas || []).map((x) => ({ ...x, name: x?.name || x?.city })).filter((x, i, arr) => x.name && arr.findIndex((y) => y.name === x.name) === i)); }).catch(() => {}); return () => { alive = false; }; }, []);
  // the governorate follows the area the shopper picks or types (when it names a place of one other governorate); changing the governorate by hand afterwards is left alone
  const govAuto = useRef(null); // what the area changed the governorate from / to, so half-typed names never leave a wrong governorate behind
  const zoneNames = useMemo(() => new Set(areas.map((x) => String(x.name || '').trim())), [areas]);
  useEffect(() => {
    const c = form.city.trim();
    const { gov: next, auto } = followGov(govAuto.current, c, form.governorate, isBanhaVillage(areas, c));
    govAuto.current = auto;
    if (next !== form.governorate) setForm((f) => ({ ...f, governorate: next })); // always applied: when it was skipped while typing fast, a half-typed name left its governorate behind («شبرا» → القاهرة for «شبرا الخيمة المنشية»)
  }, [form.city, zoneNames]); // eslint-disable-line react-hooks/exhaustive-deps
  const sortedAreas = useMemo(() => [...areas].sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')), [areas]);
  const [pinnedArea, setPinnedArea] = useState('');
  const [pinCoords, setPinCoords] = useState(null); // the exact point the customer dropped on the map; sent with the order as a map link
  const [areaTouched, setAreaTouched] = useState(false); // true once the shopper picked or typed the area himself
  const [pinChoices, setPinChoices] = useState([]); // up to 3 listed areas around the pin, shown as tap-to-confirm chips (never applied silently)
  const nearbyAreas = (lat, lng, skipName) => areas
    .filter((x) => x.lat != null && x.lng != null && x.name !== skipName)
    .map((x) => ({ x, km: Math.hypot((x.lat - lat) * 111, (x.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180)) }))
    .filter((e) => e.km <= 4).sort((m, n) => m.km - n.km).slice(0, 3).map((e) => e.x);
  const [showMap, setShowMap] = useState(false);

  const clearErr = (key) => { setError(''); setFieldErr((m) => (m[key] ? { ...m, [key]: '' } : m)); };
  const set = (key) => (event) => { const v = key === 'phone' ? typePhone(event.target.value) : event.target.value; clearErr(key); setForm((f) => ({ ...f, [key]: v })); };
  /** Another governorate by hand: an area that is not in it goes away, or a village near Banha stays written under Cairo. */
  const changeGov = (gov) => {
    const c = form.city.trim(); const fit = govCodesOfArea(c);
    const wrong = c && ((zoneNames.has(c) && !areasFor(areas, gov).some((a) => a.name === c)) || (fit?.length > 0 && !fit.includes(gov)));
    clearErr('city'); setPinnedArea(''); setAreaDoubt(false); govAuto.current = null;
    setForm((f) => ({ ...f, governorate: gov, ...(wrong ? { city: '' } : {}) }));
  };
  /** Name each missing field under the field itself and take the shopper to the first one (a general «راجع البيانات» at the bottom left people guessing). */
  const showFieldErrors = (errs) => {
    setFieldErr(errs);
    const first = ['city', 'address', 'name', 'phone', 'giftTo', 'giftPhone'].find((k) => errs[k]);
    const el = first && document.getElementById(`co-${{ giftTo: 'gift-to', giftPhone: 'gift-phone' }[first] || first}`);
    if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  };
  const missingFields = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = ar ? 'اكتب اسمك' : 'Enter your name';
    if (!phoneForQuote) e.phone = form.phone.trim() ? (ar ? 'الرقم ناقص أو غلط. لازم 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015' : 'Enter all 11 digits, starting with 010, 011, 012 or 015') : (ar ? 'اكتب رقم موبايلك عشان المندوب يكلمك' : 'Enter your mobile so the courier can call you');
    if (form.city.trim().length < 2) e.city = pinCoords ? (ar ? 'اختار منطقتك من الأزرار القريبة من الدبوس، أو اكتبها' : 'Pick your area from the buttons near your pin, or type it') : (ar ? 'اكتب منطقتك أو اختارها من القايمة' : 'Type or choose your area');
    if (gift.on && gift.way === 'direct') {
      if (gift.to.trim().length < 2) e.giftTo = ar ? 'اكتب اسم اللي هيستلم' : 'Enter their name';
      if (!PHONE.test(cleanPhone(gift.phone))) e.giftPhone = ar ? 'اكتب موبايله صح: 11 رقم' : 'Enter their 11-digit mobile';
    }
    if (form.address.trim().length < 6) e.address = ar ? 'اكتب الشارع ورقم العمارة أو علامة مميزة' : 'Add the street, building or a landmark';
    return e;
  };

  const handleLocationChange = async (lat, lng, details) => {
    setCoords({ lat, lng });
    // Nothing is applied from the pin by itself (a street called «شارع المحطة» must not become the area «المحطة»). A listed area named by the map goes first in the chips, then the nearest pinned ones; the customer taps to confirm.
    const near = areaInText(areas, form.governorate, [details?.primaryName, details?.secondaryName, details?.name, details?.city].filter(Boolean).join(' . '));
    setPinChoices([...(near ? [near] : []), ...nearbyAreas(lat, lng, near?.name)].slice(0, 3));
    setPinnedArea('');
    setPinCoords({ lat, lng });
    if (details?.primaryName || details?.name) {
      setForm((f) => ({
        ...f,
        city: areaTouched ? f.city : '',
        address: f.address.trim() ? f.address : (details.secondaryName || details.primaryName || f.address),
      }));
    } else {
      try {
        const place = await reverseGeocode(lat, lng);
        if (place) {
          setForm((f) => ({
            ...f,
            city: areaTouched ? f.city : '',
            address: f.address.trim() ? f.address : (place.primaryName || f.address),
          }));
        }
      } catch {
        // geocode fallback
      }
    }
  };

  // going back to the basket shows the same place and price
  useEffect(() => { if (deliveryQuote && quoteCity) saveShipTo({ governorate: form.governorate, city: form.city.trim(), banha: tryOn === 'yes' }); }, [deliveryQuote]); // eslint-disable-line react-hooks/exhaustive-deps

  const quoteRows = groups.map((g) => ({ group: g, quote: quotes?.[g.slug] }));
  const hasErrors = quoteRows.some(({ quote }) => quote?.hasErrors);
  const subtotal = quoteRows.reduce((sum, row) => sum + (row.quote?.subtotal || 0), 0);
  const discount = quoteRows.reduce((sum, row) => sum + (row.quote?.discount || 0), 0);
  const promoSaved = quoteRows.reduce((sum, row) => sum + (row.quote?.promoDiscount || 0), 0);
  const campSaved = quoteRows.reduce((sum, row) => sum + (row.quote?.campaignDiscount || 0), 0); // Twist sale campaign
  const codeSaved = discount - promoSaved - campSaved;
  const needsDeliveryFee = quoteRows.some(({ quote }) => (quote?.shipping || 0) > 0);
  const feePending = deliveryQuote?.feeStatus === 'pending'; // one courier trip = one fee for the whole basket (+10 when a shop is >5 km from the others); only an unlisted area is left to the Twist team // area not on the price list: customer service quotes the shipping
  const shipping = needsDeliveryFee && !feePending ? (deliveryQuote?.fee || 0) : 0;
  // The price comes from the Area field only. If it is not on the list but the address names a listed area, SUGGEST it (the customer taps to confirm; nothing is changed silently).
  const areaGuess = useMemo(() => {
    if (!feePending || deliveryQuote?.reason === 'shop_location') return null;
    return areaInText(sortedAreas, form.governorate, form.address, form.city);
  }, [feePending, deliveryQuote?.reason, form.address, form.city, form.governorate, sortedAreas]);
  const total = subtotal - discount + shipping;

  const applyCode = (event) => {
    event.preventDefault();
    const code = codeInput.trim().toUpperCase();
    if (!code) return;
    setApplying(true); setCouponMsg('');
    setAppliedCode(code);
    setTimeout(() => setApplying(false), 600);
  };
  const removeCode = () => { try { localStorage.removeItem('twist.pending.coupon'); localStorage.removeItem('twist.pending.gift'); } catch { /* ok */ } setAppliedCode(null); setCouponMsg(''); setCodeInput(''); };

  const waiting = !hasErrors && Boolean(groups.length) && Boolean(quoteCity) && (!quotes || !deliveryQuote);
  const [slow, setSlow] = useState(false); // the answer is late: offer the shopper a way to ask again
  useEffect(() => { setSlow(false); if (!waiting) return undefined; const id = setTimeout(() => setSlow(true), 6000); return () => clearTimeout(id); }, [waiting, quoteVersion]);

  const placeOrder = async (event) => {
    event.preventDefault(); setError('');
    const missing = missingFields();
    if (Object.keys(missing).length) { showFieldErrors(missing); return; }
    { const fit = govCodesOfArea(form.city); if (fit && fit.length && !fit.includes(form.governorate)) { setError(ar ? `«${form.city.trim()}» تابعة لمحافظة ${fit.map((c) => t(`gov.${c}`)).join(' أو ')}. غيّر المحافظة أو المنطقة عشان الطلب يوصل صح.` : `"${form.city.trim()}" is in ${fit.map((c) => t(`gov.${c}`)).join(' or ')}. Change the governorate or the area so the order reaches the right place.`); return; } }
    if (!hasErrors && (!quotes || !deliveryQuote)) { setQuoteVersion((v) => v + 1); setError(ar ? 'لسه بنحسب رسوم التوصيل. استنى ثانيتين ودوس تأكيد تاني.' : 'Still working out the delivery fee. Wait two seconds and confirm again.'); return; } // also retries a price request that failed
    if (hasErrors || (mixedInfo && quotedMode !== shipMode)) { setError(ar ? 'راجع توفر المنتجات ورسوم التوصيل للمنطقة، وحاول تاني.' : 'Review item availability and delivery fee for this area, then try again.'); return; }
    if (areaOk !== form.city.trim() && !(await areaLooksReal(form.city, form.address, areas, t(`gov.${form.governorate}`)))) {
      setAreaDoubt(true);
      setError(ar ? `«${form.city.trim()}» مش اسم منطقة معروف. اكتب منطقتك الصح (مثلاً: 6 أكتوبر) أو اضغط «أكّد» لو هي صح.` : `"${form.city.trim()}" does not look like an area name. Type your area (e.g. 6th of October) or tap Confirm if it is right.`);
      return;
    }
    setBusy(true);
    journeyPlace(`${form.city.trim()}${form.governorate ? `، ${t(`gov.${form.governorate}`)}` : ''}`, showMap && coords ? 'gps' : 'area'); // admin «رحلة الزوار»: confirmed location of this visitor
    try {
      const result = await api('/marketplace/orders', { method: 'POST', body: {
        name: form.name.trim(), phone, governorate: form.governorate, city: form.city.trim(), address: withPin(form.address, showMap ? pinCoords : null), notes: form.notes.trim(), ...(gift.on ? { gift: { way: gift.way, to: gift.way === 'direct' ? gift.to.trim() : '', phone: gift.way === 'direct' ? cleanPhone(gift.phone) : '', message: gift.message.trim() } } : {}), shipments: mixedInfo ? shipMode : 'together',
        ...(feePending ? {} : { expectedShipping: shipping }), expectedTotal: total,
        stores: groups.map((g) => ({ slug: g.slug, gifts: loadGifts(g.slug), storeNote: (storeNotes[g.slug] || '').trim(), items: g.items.map((l) => ({ productId: l.productId, variantId: l.variantId, color: l.color || null, size: l.size || null, qty: l.qty, ...(tryPick && tryPick.key === `${g.slug}:${l.productId}:${l.variantId || 0}` ? { tryVariantId: tryPick.altVariantId } : {}) })), ...(codes[g.slug] ? { coupon: codes[g.slug] } : {}) })),
      } });
      if (result.rememberToken) { try { const m = JSON.parse(localStorage.getItem('souqna.rb') || '{}'); m[phone] = result.rememberToken; localStorage.setItem('souqna.rb', JSON.stringify(m)); } catch { /* private mode */ } }
      if (gift.on && gift.way === 'direct') setSaved((s) => ({ ...s, name: form.name, phone })); // the address is the other person's
      else setSaved({ name: form.name, phone, governorate: form.governorate, city: form.city, address: form.address });
      journeyLog('order', (result.orders || []).map((o) => o.number).join(', '));
      for (const order of result.orders) rememberOrder({ number: order.number, token: order.trackToken, store: order.store?.[lang] || order.store?.ar || order.storeSlug });
      syncOrderPush(result.orders.map((order) => order.trackToken).filter(Boolean));
      markCheckout(false);
      cart.clear();
      try { localStorage.removeItem('twist.pending.coupon'); localStorage.removeItem('twist.pending.gift'); } catch { /* ok */ }
      navigate('/market-order-success', { replace: true, state: { orders: result.orders, name: form.name.split(' ')[0], phone, autoOpenWa: true } });
    } catch (e) {
      if (e.code?.startsWith('coupon_')) { setCouponMsg(couponErrorText(e.code)); setAppliedCode(null); setError(couponErrorText(e.code)); setBusy(false); return; }
      if (e.code === 'try_blocked' || e.code === 'try_unavailable' || e.code === 'try_one_only') {
        setTryPick(null); setTryVersion((v) => v + 1);
        setError(e.code === 'try_blocked' ? (ar ? 'خدمة «ابعتلي مقاسين» موقوفة مؤقتًا لرقمك. اطلب مقاس واحد.' : 'Two-size delivery is paused for your number. Order one size.') : (ar ? 'المقاس التاني لم يعد متاحًا. اختار تاني أو اطلب مقاس واحد.' : 'The second size is no longer available. Pick again or order one size.'));
        setBusy(false); return;
      }
      if (e.code === 'validation_failed' && e.fields && ['name', 'phone', 'city', 'address'].some((k) => e.fields[k])) {
        const say = { name: ar ? 'راجع الاسم' : 'Check the name', phone: ar ? 'راجع رقم الموبايل' : 'Check the mobile number', city: ar ? 'راجع المنطقة' : 'Check the area', address: ar ? 'العنوان لازم يكون من 6 لـ 240 حرف' : 'The address must be 6 to 240 characters' };
        showFieldErrors(Object.fromEntries(Object.keys(say).filter((k) => e.fields[k]).map((k) => [k, say[k]]))); setBusy(false); return;
      }
      if (e.code === 'delivery_fee_changed' || e.code === 'cart_changed') setQuoteVersion((version) => version + 1);
      setError(e.code === 'delivery_fee_changed' ? (ar ? 'الإجمالي اتغيّر بعد تحديث الأسعار. راجع المبلغ الجديد وأكّد تاني.' : 'The total changed after prices were updated. Review the new amount and confirm again.') : e.code === 'cart_changed' ? (ar ? 'في منتج خلص أو اتغيرت كميته. حدّث السلة وحاول تاني.' : 'An item sold out or its stock changed. Update your basket and try again.') : (ar ? `الطلب ماكملش. راجع البيانات وحاول تاني.${e.code ? ` (${e.code}${e.fields && typeof e.fields === 'object' ? ': ' + Object.keys(e.fields).slice(0, 4).join(', ') : ''})` : ''}` : `The order could not be completed. Please check your details and try again.${e.code ? ` (${e.code}${e.fields && typeof e.fields === 'object' ? ': ' + Object.keys(e.fields).slice(0, 4).join(', ') : ''})` : ''}`));
      setBusy(false);
    }
  };

  if (!cart.items.length) return <div className="min-h-dvh"><MarketHeader /><main className="container"><EmptyState art="cart" title={ar ? 'سلة Twist فاضية' : 'Your marketplace basket is empty'} body={ar ? 'ضيف اللي عاجبك وارجع كمّل طلبك من هنا.' : 'Add what you like, then finish your order here.'} action={<Button to="/search">{ar ? 'اكتشف المنتجات' : 'Explore products'}</Button>} /></main></div>;

  const firstLine = cart.items[0];
  const pieces = cart.items.reduce((n, l) => n + l.qty, 0);
  const fromFee = areas.length && form.governorate === 'Qalyubia' ? Math.min(...areas.map((a) => a.fee)) : 0; // the price sheet is for places around Banha only
  // no price for this governorate at all: say so the moment it is chosen, not after an area is typed
  const byPhone = !quoteCity && areas.length > 0 && !SHEET_GOVS.includes(form.governorate) && !govFees[form.governorate] && !areasFor(areas, form.governorate).length;
  const knowShipping = quotes && deliveryQuote && !feePending;
  const shipText = knowShipping ? (shipping ? formatMoney(shipping, lang) : (ar ? 'مجاني' : 'Free'))
    : feePending || byPhone ? (ar ? 'متاح، وهنكلمك بالسعر' : 'available, we call you with the price')
      : (ar ? `حسب منطقتك${fromFee ? `، من ${formatMoney(fromFee, lang)}` : ''}` : `by area${fromFee ? `, from ${formatMoney(fromFee, lang)}` : ''}`);
  const payable = formatMoney(!quotes ? cart.subtotal : knowShipping ? total : subtotal - discount, lang); // the basket's own prices until the server answers: never «…»
  const shopsText = ar ? (groups.length === 2 ? 'محلين' : `${groups.length} ${groups.length > 10 ? 'محل' : 'محلات'}`) : `${groups.length} stores`;
  const canSubmit = !hasErrors && !(mixedInfo && quotedMode !== shipMode);

  return <div className="min-h-dvh"><MarketHeader bottomNav={false} /><main className="container max-w-6xl py-7 sm:py-10">
    <Link to="/market-cart" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-fg"><ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />{ar ? 'الرجوع للسلة' : 'Back to basket'}</Link>
    <h1 className="mb-7 font-display text-2xl font-bold sm:text-3xl">{groups.length > 1 ? (ar ? `إتمام الطلب من ${shopsText}` : `Checkout from ${shopsText}`) : (ar ? 'إتمام الطلب' : 'Checkout')}</h1>
    {/* phones: what you are buying, what it costs and how you pay, before any field (half the visitors left this page without touching it) */}
    <section className="-mt-3 mb-6 rounded-3xl border border-line bg-elevated p-4 lg:hidden" aria-label={ar ? 'ملخص سريع' : 'Quick summary'}>
      <div className="flex items-center gap-3">
        <SmartImage media={firstLine.image} ratio="4 / 5" sizes="56px" className="w-14 shrink-0 rounded-xl ring-1 ring-line" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{firstLine.name?.[lang] || firstLine.name?.ar || firstLine.name}</p>
          <p className="mt-0.5 text-[13px] text-muted">{[firstLine.colorName?.[lang] || firstLine.colorName?.ar, sizeWithWord(firstLine, lang)].filter(Boolean).join(' · ')}{pieces > 1 ? `${firstLine.colorName || firstLine.size ? ' · ' : ''}${ar ? `${pieces} قطع في السلة` : `${pieces} pieces in the basket`}` : ''}</p>
          <p className="mt-1 text-[13px]"><span className="text-muted">{ar ? 'التوصيل: ' : 'Delivery: '}</span><b>{shipText}</b></p>
        </div>
        <div className="shrink-0 text-end"><p className="text-[11px] text-muted">{knowShipping ? (ar ? 'الإجمالي' : 'Total') : (ar ? 'المنتجات' : 'Items')}</p><p className="text-lg font-bold tabular">{payable}</p></div>
      </div>
      <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[13px] font-semibold text-emerald-800"><Banknote className="h-4 w-4 shrink-0" />{tryOn === 'yes' ? (ar ? 'مش هتدفع حاجة دلوقتي. قيس وعاين مع المندوب وبعدها ادفع كاش.' : 'Nothing to pay now. Try it on with the courier, then pay cash.') : (ar ? 'مش هتدفع حاجة دلوقتي. ادفع كاش لما الطلب يوصلك.' : 'Nothing to pay now. Pay cash when it arrives.')}</p>
    </section>
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <form id="co-form" noValidate onSubmit={placeOrder} className="min-w-0 space-y-7 lg:col-span-7">
        {/* The place comes first, with its delivery price right under it: most of the visitors who left this page never touched a field, and the price was what they looked for. */}
        <section className="rounded-3xl border border-line bg-elevated p-5 sm:p-6"><h2 className="mb-4 flex items-center gap-2 font-semibold"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs text-white">1</span>{ar ? 'عنوان التوصيل' : 'Delivery address'}</h2>
          {myAddrs.length > 0 && <div className="-mt-1 mb-4 flex flex-wrap gap-2" role="group" aria-label={ar ? 'عناويني المحفوظة' : 'My saved addresses'}>{myAddrs.map((a) => <button key={a.id} type="button" onClick={() => { setAreaTouched(true); setError(''); setFieldErr({}); setPinnedArea(''); setForm((f) => withSavedAddress(f, a)); }} className={cx('inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition', form.address.trim() === a.address && form.city === a.city ? 'border-[#F8620A] bg-[#FFF3EB]' : 'border-line bg-surface hover:border-fg/30')}><MapPin className="h-3.5 w-3.5 text-brand" />{a.label || a.city}</button>)}</div>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={ar ? 'المحافظة' : 'Governorate'}><Select value={form.governorate} onChange={(e) => changeGov(e.target.value)}>{GOVERNORATES.map((g) => <option key={g} value={g}>{t(`gov.${g}`)}</option>)}</Select></Field>
          <Field id="co-city" label={ar ? 'المنطقة' : 'Area'} hint={pinnedArea ? (ar ? `حددنا منطقتك من الدبوس: ${pinnedArea}. لو غلط غيّرها.` : `Area set from your pin: ${pinnedArea}. Change it if wrong.`) : undefined}>
            <AreaCombobox id="co-city" quiet invalid={Boolean(fieldErr.city)} areas={areasFor(sortedAreas, form.governorate)} govFees={govFees} gov={form.governorate} value={form.city} lang={lang}
              onText={(v, govName) => { setAreaTouched(true); clearErr('city'); setAreaDoubt(false); setPinnedArea(''); setPinChoices([]); const g = govName ? GOV_CODE_BY_AR[govName] : null; if (g) govAuto.current = null; setForm((f) => ({ ...f, city: v, ...(g ? { governorate: g } : {}) })); }}
              onPick={(a) => { setAreaTouched(true); clearErr('city'); setPinnedArea(''); setForm((f) => ({ ...f, city: a.name })); if (a.lat != null && a.lng != null) setCoords({ lat: a.lat, lng: a.lng }); }} />
            {fieldErr.city && <p role="alert" className="mt-1.5 text-[13px] font-medium text-sale">{fieldErr.city}</p>}
            {pinChoices.length > 0 && (
              <div className="mt-2">
                <p className="mb-1.5 text-xs font-semibold text-muted">{ar ? 'اختار منطقتك من القريب من الدبوس:' : 'Pick your area near the pin:'}</p>
                <div className="flex flex-wrap gap-1.5">
                  {pinChoices.map((a, i) => {
                    const on = form.city === a.name;
                    return (
                      <button key={a.id ?? a.name} type="button" aria-pressed={on}
                        onClick={() => { setAreaTouched(true); clearErr('city'); setPinnedArea(a.name); setForm((f) => ({ ...f, city: a.name })); }}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? 'border-brand bg-brand text-white' : 'border-line bg-white text-muted'}`}>
                        {a.name}{a.distanceKm == null && a.fee > 0 ? ` · ${formatMoney(a.fee, lang)}` : ''}{i === 0 && !on ? (ar ? ' (الأقرب)' : ' (closest)') : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {areaGuess && <button type="button" onClick={() => { setError(''); setPinnedArea(''); setForm((f) => ({ ...f, city: areaGuess.name })); if (areaGuess.lat != null && areaGuess.lng != null) setCoords({ lat: areaGuess.lat, lng: areaGuess.lng }); }} className="mt-1.5 block w-full rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-start text-xs font-semibold leading-5 text-brand">{ar ? `شايفين «${areaGuess.name}» في عنوانك. دوس هنا لو دي منطقتك وهنحسب التوصيل ليها.` : `We see “${areaGuess.name}” in your address. Tap here if that is your area and we will price delivery to it.`}</button>}
            {areaDoubt && areaOk !== form.city.trim() && <button type="button" onClick={() => { setError(''); setAreaOk(form.city.trim()); setAreaDoubt(false); }} className="mt-1.5 block w-full rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-start text-xs font-semibold text-amber-800">{ar ? `أكّد: «${form.city.trim()}» هي منطقتي` : `Confirm: "${form.city.trim()}" is my area`}</button>}
            {(byPhone || (deliveryQuote && feePending)) && <ShipByPhone className="mt-2" place={form.city.trim() || t(`gov.${form.governorate}`)} many={deliveryQuote?.reason === 'shop_location'} />}
            {deliveryQuote && !feePending && (
              knowShipping && <p role="status" className="mt-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-[13px] font-semibold leading-5 text-emerald-900">{shipping ? (ar ? `التوصيل لمنطقتك: ${formatMoney(shipping, lang)}` : `Delivery to your area: ${formatMoney(shipping, lang)}`) : (ar ? 'التوصيل لمنطقتك مجاني' : 'Delivery to your area is free')}{shipping > 0 && form.city.trim() === 'بنها' && fromFee < shipping && (ar ? `. اختار حيّك من القايمة، التوصيل جوه بنها من ${formatMoney(fromFee, lang)}` : `. Pick your neighbourhood: from ${formatMoney(fromFee, lang)} inside Banha`)}</p>)}
            {!deliveryQuote && !quoteCity && !fieldErr.city && fromFee > 0 && <p className="mt-1.5 text-[13px] font-semibold">{ar ? `اختار منطقتك وشوف سعر التوصيل. بيبدأ من ${formatMoney(fromFee, lang)}.` : `Choose your area to see the delivery price. From ${formatMoney(fromFee, lang)}.`}</p>}
            {waiting && <p role="status" className="mt-1.5 text-[13px] font-medium text-muted">{ar ? 'بنحسب سعر التوصيل…' : 'Working out the delivery price…'}{slow && <button type="button" onClick={() => { setError(''); setQuoteVersion((v) => v + 1); }} className="ms-2 inline-flex min-h-11 items-center rounded-lg border border-brand/40 px-3 font-bold text-brand">{ar ? 'احسب تاني' : 'Try again'}</button>}</p>}
          </Field>
          <Field id="co-address" error={fieldErr.address} label={ar ? 'العنوان بالتفصيل' : 'Full address'} className="sm:col-span-2" hint={ar ? 'الشارع ورقم العمارة والدور وأقرب علامة مميزة' : 'Street, building, floor and a nearby landmark'}><Textarea rows={2} autoComplete="street-address" value={form.address} onChange={set('address')} required minLength={6} /></Field>
          <div className="sm:col-span-2">
            <button type="button" onClick={() => setShowMap((v) => !v)} className="flex w-full items-center justify-between rounded-xl border border-dashed border-line px-3 py-2.5 text-sm font-medium">
              <span className="flex items-center gap-2"><MapPin className="h-4 w-4 text-brand" />{pinCoords ? (ar ? '✓ تم تحديد موقعك على الخريطة' : '✓ Location pinned') : (ar ? 'حدد موقعك على الخريطة (اختياري)' : 'Pin your location on the map (optional)')}</span>
              <span className="text-xs text-muted">{showMap ? (ar ? 'إخفاء' : 'Hide') : (ar ? 'فتح' : 'Open')}</span>
            </button>
            {showMap && <div className="mt-2"><CheckoutLocationPicker lat={coords?.lat} lng={coords?.lng} onChange={handleLocationChange} height={220} label={ar ? 'موقعي الحالي' : 'My location'} /></div>}
          </div>
        </div></section>
        <section className="rounded-3xl border border-line bg-elevated p-5 sm:p-6"><h2 className="mb-4 flex items-center gap-2 font-semibold"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs text-white">2</span>{ar ? 'بياناتك' : 'Your details'}</h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="co-name" error={fieldErr.name} label={ar ? 'الاسم' : 'Name'}><Input autoComplete="name" value={form.name} onChange={set('name')} required minLength={2} /></Field>
          <div className="min-w-0"><Field id="co-phone" error={fieldErr.phone} label={ar ? 'رقم الموبايل' : 'Mobile number'}><Input dir="ltr" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} required placeholder="01xxxxxxxxx" /></Field>{returning && <span role="status" className="mt-1.5 block text-xs font-medium text-success">{returning.verified ? (ar ? `أهلاً بعودتك ${returning.firstName}! رجّعنا بياناتك من آخر طلب، راجعها وعدّلها لو اتغيّرت.` : `Welcome back ${returning.firstName}! We filled your details from your last order; review and edit if changed.`) : (ar ? `أهلاً ${returning.firstName}! كمّل عنوانك وهيوصلك طلبك.` : `Hi ${returning.firstName}! Add your address and your order is on its way.`)}</span>}</div>
        </div></section>
        <GiftBox ar={ar} value={gift} onChange={(g) => { setGift(g); clearErr('giftTo'); clearErr('giftPhone'); setError(''); }} errors={fieldErr} />
        <details className="group"><summary className="cursor-pointer list-none rounded-2xl border border-dashed border-line px-4 py-3 text-sm font-medium text-muted">+ {ar ? 'ملاحظات على الطلب (اختياري)' : 'Order notes (optional)'}</summary><div className="mt-3">
        <OrderComments ar={ar} general={form.notes} onGeneral={(v) => { setError(''); setForm((f) => ({ ...f, notes: v })); }}
          stores={groups.map((g) => ({ slug: g.slug, name: g.name?.[lang] || g.name?.ar || g.slug, value: storeNotes[g.slug] || '' }))}
          onStore={(slug, v) => setStoreNotes((m) => ({ ...m, [slug]: v }))} />
        </div></details>
        <section className="rounded-3xl border-2 border-fg bg-elevated p-4">
          <div className="flex items-center gap-4">
            <Banknote className="h-6 w-6 shrink-0" />
            <span>
              <strong className="block">{ar ? 'الدفع عند الاستلام' : 'Cash on delivery'}</strong>
              <span className="text-sm text-muted">{feePending ? (ar ? 'بتدفع لما تستلم. هنكلمك بسعر الشحن الأول، ولو مش مناسب نلغي من غير مصاريف.' : 'The Twist team will tell you the shipping cost before the courier moves.') : (ar ? 'بتدفع إجمالي الطلب مرة واحدة لمندوب Twist.' : 'Pay the order total once to the Twist courier.')}</span>
            </span>
          </div>
          {tryOn !== 'no' && <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            <span>✨ {tryOn === 'yes' ? (ar ? 'قيس وعاين مع المندوب عند الاستلام، وتقدر تبدل المقاس فوراً.' : 'Try on with the courier before paying, and swap the size right away.') : tryOnText(tryOn, ar)}</span>
          </div>}
        </section>
        {tryOn === 'yes' && <TrySizes items={cart.items} phone={phoneForQuote} pick={tryPick} onPick={setTryPick} version={tryVersion} />}
        <FinalSaleNote items={cart.items} />
        {mixedInfo && <ShipmentChoice mixed={mixedInfo} mode={shipMode} onMode={setShipMode} lang={lang} stores={Object.fromEntries(groups.map((g) => [g.slug, g.name?.[lang] || g.name?.ar || g.slug]))} />}
        {maxDays > 1 && !mixedInfo && <p className="rounded-xl bg-secondary px-3 py-2.5 text-center text-[13px] font-semibold text-on-secondary" role="status">{groups.length > 1 ? groups.map((g) => { const p = promiseOf(g.slug); return `${g.name?.[lang] || g.name?.ar || g.slug}: ${p.max > p.min ? (ar ? `من ${p.min} لـ ${p.max} أيام` : `${p.min}–${p.max} days`) : p.min === 1 ? (ar ? 'يوم' : '1 day') : (ar ? `${p.min} أيام` : `${p.min} days`)}`; }).join(' · ') : daysText(minDaysAll, ar, maxDays)}</p>}
        {error && <p role="alert" className="rounded-xl bg-sale/10 p-3 text-sm text-sale">{error}</p>}
        <Button type="submit" size="lg" full loading={busy} disabled={!canSubmit}>{feePending ? (ar ? `إرسال الطلب · ${formatMoney(subtotal, lang)} منتجات` : `Place order · ${formatMoney(subtotal, lang)} items`) : groups.length > 1 ? (ar ? `تأكيد الطلب من ${shopsText} · ${payable}` : `Confirm ${groups.length} orders · ${formatMoney(total, lang)}`) : (ar ? `تأكيد الطلب · ${payable}` : `Place order · ${payable}`)}</Button>
        {!hasErrors && (!quotes || !deliveryQuote) && <p role="status" className="text-center text-xs font-medium text-brand">{form.city.trim().length < 2 ? (ar ? (byPhone ? 'اكتب منطقتك فوق وأكّد طلبك.' : 'اكتب منطقتك فوق وهيظهرلك سعر التوصيل والإجمالي.') : 'Enter your area above to see the delivery fee and the total.') : (ar ? 'بنحسب رسوم التوصيل…' : 'Working out the delivery fee…')}{form.city.trim().length >= 2 && slow && <button type="button" onClick={() => { setError(''); setQuoteVersion((v) => v + 1); }} className="ms-2 inline-flex h-9 items-center rounded-lg border border-brand/40 px-3 font-bold">{ar ? 'احسب تاني' : 'Try again'}</button>}</p>}
        <p className="flex items-center justify-center gap-2 text-xs text-muted"><Lock className="h-3.5 w-3.5" />{ar ? 'بياناتك بتتستخدم لتوصيل طلبك والتواصل معاك عليه.' : 'We use your details to deliver this order and contact you about it.'}</p>
      </form>
      <aside className="h-fit min-w-0 rounded-3xl border border-line bg-elevated p-5 sm:p-6 lg:sticky lg:top-24 lg:col-span-5"><h2 className="mb-5 flex items-center gap-2 font-semibold"><ShoppingBag className="h-5 w-5" />{ar ? 'ملخص الطلبات' : 'Order summary'}</h2>
        <div className="space-y-5">{quoteRows.map(({ group, quote }) => <section key={group.slug} className="border-b border-line pb-4 last:border-0"><h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Store className="h-4 w-4" />{group.name?.[lang] || group.name?.ar || group.slug}</h3><div className="flex justify-between text-sm"><span className="text-muted">{ar ? 'المنتجات' : 'Items'}</span><span>{quote ? formatMoney(quote.subtotal, lang) : '…'}</span></div>{quote?.shipping === 0 && <p className="mt-1 text-xs font-medium text-success">{ar ? 'التوصيل مجاني من المحل ده' : 'Free delivery from this store'}</p>}{group.items.slice(0, 3).map((line) => { const current = quote?.lines?.find((item) => item.productId === line.productId && (item.variantId || null) === (line.variantId || null)); return <div key={line.key} className="mt-3 flex items-center gap-3"><SmartImage media={line.image} ratio="4 / 5" sizes="40px" className="w-10 rounded-lg" /><span className="min-w-0 flex-1 text-xs"><span className="block truncate">{line.name?.[lang] || line.name?.ar || line.name} × {line.qty}</span>{(line.colorName || line.size) && <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">{line.color && <i className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-line-strong" style={{ background: line.color }} />}{[line.colorName?.[lang] || line.colorName?.ar, sizeWithWord(line, lang)].filter(Boolean).join(' · ')}</span>}</span><span className="text-xs">{current?.promoDiscount ? <><s className="me-1 text-muted">{formatMoney((current.price) * line.qty, lang)}</s><span className="font-semibold text-success">{formatMoney(current.price * line.qty - current.promoDiscount, lang)}</span></> : formatMoney((current?.price ?? line.price) * line.qty, lang)}</span></div>;})}{quote && <div className="mt-3 space-y-2"><GiftRows quote={quote} /><AppliedOffers quote={quote} /></div>}{quote?.hasErrors && <p className="mt-2 text-xs font-medium text-sale">{ar ? 'في منتج غير متاح أو كميته أكبر من المخزون.' : 'An item is unavailable or exceeds stock.'}</p>}</section>)}</div>
        <div className="mt-4 border-t border-line pt-4">
          {appliedCode && codeSaved > 0 ? (
            <div className="flex items-center justify-between rounded-xl bg-success/10 px-3 py-2.5 text-sm text-success">
              <span className="inline-flex items-center gap-2 font-semibold"><Tag className="h-4 w-4" />{ar ? `كود ${appliedCode} اتطبّق، كمّل طلبك وخد الخصم 🎁` : `Code ${appliedCode} applied. Place your order to get the discount 🎁`}</span>
              <button type="button" onClick={removeCode} aria-label={ar ? 'شيل الكود' : 'Remove code'} className="grid h-8 w-8 place-items-center rounded-full hover:bg-success/10"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <form onSubmit={applyCode} className="flex gap-2">
              <Input dir="ltr" value={codeInput} onChange={(e) => setCodeInput(e.target.value.toUpperCase())} placeholder={ar ? 'عندك كود خصم؟' : 'Discount code'} aria-label={ar ? 'كود الخصم' : 'Discount code'} className="flex-1 uppercase" autoCapitalize="characters" spellCheck={false} />
              <Button type="submit" variant="outline" loading={applying} disabled={!codeInput.trim()}>{ar ? 'تطبيق' : 'Apply'}</Button>
            </form>
          )}
          {couponMsg && <p role="alert" className="mt-2 text-[13px] font-medium text-sale">{couponMsg}</p>}
        </div>
        <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm"><div className="flex justify-between"><span className="text-muted">{ar ? 'المنتجات' : 'Items'}</span><span>{quotes ? formatMoney(subtotal, lang) : '…'}</span></div>{campSaved > 0 && <div className="flex justify-between text-success"><span>{ar ? 'خصم الحملة' : 'Sale discount'}</span><span>- {formatMoney(campSaved, lang)}</span></div>}{promoSaved > 0 && <div className="flex justify-between text-success"><span>{ar ? 'خصم العروض' : 'Offers discount'}</span><span>- {formatMoney(promoSaved, lang)}</span></div>}{codeSaved > 0 && <div className="flex justify-between text-success"><span>{ar ? 'خصم الكود' : 'Code discount'}</span><span>- {formatMoney(codeSaved, lang)}</span></div>}<div className="flex justify-between"><span className="text-muted">{ar ? `توصيل Twist إلى ${form.city || 'منطقتك'}` : `Twist delivery to ${form.city || 'your area'}`}</span><span className={feePending ? 'text-right text-xs font-semibold text-muted' : ''}>{quotes && deliveryQuote ? (feePending ? (ar ? 'هنكلمك بالسعر' : 'We call you with the price') : shipping ? formatMoney(shipping, lang) : (ar ? 'مجاني' : 'Free')) : '…'}</span></div><div className="flex justify-between text-lg font-bold"><span>{ar ? (feePending ? 'الإجمالي (بدون الشحن)' : 'الإجمالي') : (feePending ? 'Total (excl. shipping)' : 'Total')}</span><span>{quotes && deliveryQuote ? formatMoney(total, lang) : '…'}</span></div></div>
        {deliveryQuote?.breakdown && !feePending && <details className="mt-4"><summary className="cursor-pointer list-none text-xs font-medium text-muted">{ar ? 'تفاصيل مسار التوصيل' : 'Delivery route details'}</summary><div className="mt-3"><DeliveryBreakdown breakdown={deliveryQuote.breakdown} dest={coords} lang={lang} /></div></details>}
      </aside>
    </div>
  </main>
    <StickyBuyBar label={knowShipping ? (ar ? 'الإجمالي بالتوصيل' : 'Total with delivery') : (ar ? 'المنتجات' : 'Items')} total={payable} note={knowShipping ? null : feePending || byPhone ? (ar ? 'مش هتدفع حاجة دلوقتي' : 'Nothing to pay now') : (ar ? '+ التوصيل' : '+ delivery')}>
      <Button type="submit" form="co-form" size="lg" full loading={busy} disabled={!canSubmit}>{ar ? 'تأكيد الطلب' : 'Place order'}</Button>
    </StickyBuyBar>
  </div>;
}
