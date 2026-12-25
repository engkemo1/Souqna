import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';
import SmartImage from '../ui/SmartImage.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import { Price } from '../ui/Commerce.jsx';
import { ErrorState } from '../ui/States.jsx';
import VariantPicker, { resolveVariant, sizeForColor } from './VariantPicker.jsx';
import { useAddToCart } from './useAddToCart.js';
import { useApi } from '../../lib/hooks.js';
import { useI18n } from '../../lib/i18n.jsx';
import { sp } from '../../lib/store.jsx';
import { useMarketCart } from '../../lib/cart.jsx';
import { useToast } from '../ui/Toast.jsx';
import { useNavigate } from 'react-router-dom';
import { displaySize, ageLabel } from '../../lib/childSize.js';
import { rememberSize, rememberedSize } from '../../lib/mySize.js';

export default function QuickAddSheet({ slug, product, onClose, onAdded, step, marketplace = false }) {
  const { t, tr, lang } = useI18n();
  const { data, error, loading, reload } = useApi(product ? `/stores/${slug}/products/${product.slug}` : null);
  const p = data?.product;
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [auto, setAuto] = useState(null); // the size picked for them from last time
  const [sizeError, setSizeError] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const imgRef = useRef(null);
  const add = useAddToCart(slug);
  const marketCart = useMarketCart();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (!p) return;
    const firstInStock = p.colors.find((c) => p.variants.some((v) => v.color === c.hex && (p.trackStock === false || v.stock > 0))) || p.colors[0];
    setColor(firstInStock?.hex || null);
    const last = sizeForColor(p, firstInStock?.hex, rememberedSize(p));
    setSize(last);
    setAuto(p.sizes.length > 1 ? last : null);
    setSizeError(false);
  }, [p]);

  const { variant, available, needsSize } = resolveVariant(p, color, size);
  const onAdd = () => {
    if (needsSize) { setSizeError(true); setShakeKey((k) => k + 1); return; }
    if (marketplace) {
      const selectedColor = p.colors?.find((c) => c.hex === color);
      marketCart.add({ productId: p.id, variantId: variant?.id ?? null, slug: p.slug, name: p.name, price: p.price, compareAt: p.compareAt,
        image: p.media?.[0] || product.image, color: color || null, colorName: selectedColor ? { ar: selectedColor.name_ar, en: selectedColor.name_en } : null,
        size: size && size !== 'One size' ? size : null, sizeLabel: size && size !== 'One size' ? displaySize(p, size, lang) : null }, product.store || { slug });
      rememberSize(p, size);
      toast({ title: lang === 'ar' ? 'اتضاف لسلة Twist' : 'Added to Twist basket', tone: 'info', action: { label: lang === 'ar' ? 'افتح السلة' : 'Open basket', onClick: () => navigate('/market-cart') } });
    } else add({ product: p, variant, color, size, fromEl: imgRef.current });
    if (onAdded) onAdded(); else onClose();
  };

  return (
    <Sheet open={!!product} onClose={onClose} title={product ? `${step ? `${step} · ` : ''}${tr(product.name)}` : ''} side="auto" desktop="center" size="lg"
      footer={p && (
        <Button full size="lg" disabled={available <= 0 && !needsSize} onClick={onAdd}>
          {available <= 0 && !needsSize ? t('product.outOfStock') : marketplace ? (lang === 'ar' ? 'أضف لسلة Twist' : 'Add to Twist basket') : t('product.addToCart')}
        </Button>
      )}>
      {error ? <ErrorState error={error} onRetry={reload} compact /> : (
        <div className="grid gap-5 pb-5 sm:grid-cols-[200px_1fr] sm:gap-6">
          <div ref={imgRef} className="hidden sm:block">
            {product && <SmartImage media={p?.media?.[0] || product.image} ratio="4 / 5" sizes="200px" className="rounded-2xl" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-start gap-3 sm:block">
              {product && <SmartImage media={product.image} ratio="4 / 5" sizes="80px" className="w-20 shrink-0 rounded-xl sm:hidden" />}
              <div>
                <Price value={product?.price} compareAt={product?.compareAt} size="lg" showSave />
                {p && <Link to={sp(slug, `p/${p.slug}`)} onClick={onClose} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline">{t('common.viewAll')} <ArrowUpRight className="h-4 w-4 flip-rtl" /></Link>}
              </div>
            </div>
            <div className="mt-5">
              {loading || !p ? (
                <div className="space-y-4"><Skeleton className="h-4 w-24" /><div className="flex gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} circle className="h-10 w-10" />)}</div><Skeleton className="h-4 w-20" /><div className="flex gap-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11 w-14 rounded-xl" />)}</div></div>
              ) : (
                <VariantPicker product={p} color={color} size={size} onColor={(c) => { setColor(c); setSize((z) => sizeForColor(p, c, z)); }} onSize={(s) => { setSize(s); setSizeError(false); }} sizeError={sizeError} shakeKey={shakeKey}
                  suggested={auto} sizeNote={auto && size === auto ? (lang === 'ar' ? `اخترنالك ${ageLabel(auto, lang)} زي آخر مرة. لو لحد تاني غيّره.` : `We picked ${auto}, like last time. Buying for someone else? Change it.`) : null} />
              )}
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}
