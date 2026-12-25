import { useCallback } from 'react';
import { useCart } from '../../lib/cart.jsx';
import { useI18n } from '../../lib/i18n.jsx';
import { useToast } from '../ui/Toast.jsx';
import { pickSrc } from '../../lib/image.js';
import { useNavigate } from 'react-router-dom';
import { px } from '../../lib/pixel.js';
import { trackSiteEvent } from '../../lib/siteTracker.js';
import { journeyLog } from '../../lib/journey.js';
import { displaySize } from '../../lib/childSize.js';
import { rememberSize } from '../../lib/mySize.js';

/** Fly a thumbnail from `fromEl` to the cart icon — a subtle, fast confirmation. */
function flyToCart(fromEl, src) {
  if (!fromEl || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const target = [...document.querySelectorAll('[data-cart-target]')].find((el) => el.offsetParent !== null);
  if (!target) return;
  const a = fromEl.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const img = document.createElement('img');
  img.src = src;
  const size = Math.min(a.width, 160);
  Object.assign(img.style, {
    position: 'fixed', zIndex: 120, left: `${a.left + a.width / 2 - size / 2}px`, top: `${a.top + a.height / 2 - size * 0.625}px`,
    width: `${size}px`, height: `${size * 1.25}px`, objectFit: 'cover', borderRadius: '16px', pointerEvents: 'none', boxShadow: '0 12px 30px -10px rgba(0,0,0,.35)',
  });
  document.body.appendChild(img);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  img.animate(
    [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * 0.6}px, ${dy * 0.35 - 40}px) scale(.55)`, opacity: 0.95, offset: 0.55 }, { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: 0.2 }],
    { duration: 700, easing: 'cubic-bezier(.5,0,.2,1)' },
  ).onfinish = () => img.remove();
}

export function useAddToCart(slug) {
  const cart = useCart(slug);
  const { t, tr, lang } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();

  return useCallback(({ product, variant, color, size, qty = 1, fromEl }) => {
    const c = product.colors?.find((x) => x.hex === color);
    const image = (color && product.media?.find((m) => m.colorHex && m.colorHex.toLowerCase() === String(color).toLowerCase())) || product.media?.[0] || product.image; // the photo of the colour the shopper picked
    cart.add({
      productId: product.id,
      variantId: variant?.id ?? null,
      slug: product.slug,
      name: product.name,
      price: product.price,
      compareAt: product.compareAt,
      image,
      color: color || null,
      colorName: c ? { ar: c.name_ar, en: c.name_en } : null,
      size: size && size !== 'One size' ? size : null,
      sizeLabel: size && size !== 'One size' ? displaySize(product, size, lang) : null, // what the shopper sees (never the generic word "أطفال"); `size` stays the real variant value
      qty,
    });
    rememberSize(product, size);
    trackSiteEvent('add_to_cart');
    journeyLog('cart', tr(product.name), { n: Math.round((Number(product.price) || 0) * qty), p: `/s/${product.store?.slug || product.storeSlug || slug}/p/${product.slug}` });
    px('AddToCart', { content_ids: [String(product.id)], content_type: 'product', content_name: tr(product.name), value: (Number(product.price) || 0) * qty, currency: 'EGP' });
    flyToCart(fromEl, pickSrc(image, 400));
    // One basket for all of Twist: confirm in place and let the shopper keep browsing.
    toast({ title: t('product.added'), description: tr(product.name), image: pickSrc(image, 160), action: { label: t('cart.viewCart'), onClick: () => navigate('/market-cart') } });
  }, [cart, toast, t, tr, lang, navigate]);
}
