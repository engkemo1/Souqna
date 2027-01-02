/**
 * Twist's own 3D pictures (public/brand/art, one navy and orange family, ~440px, transparent): the same set as the app's.
 * They fill the empty pages and the page headers, so no page is a grey icon on white.
 */
export const ART = ['search', 'cart', 'shop', 'location', 'favorites', 'orders', 'bell', 'wardrobe', 'notfound', 'error', 'offline', 'track', 'login', 'coupon', 'bride', 'friends', 'expired', 'request', 'design', 'visual', 'compare', 'reviews'];

export default function Art({ name, className = '', eager = false }) {
  return <img src={`/brand/art/${name}.webp`} alt="" width="440" height="360" decoding="async" loading={eager ? 'eager' : 'lazy'} draggable={false} className={`object-contain ${className}`} />;
}
