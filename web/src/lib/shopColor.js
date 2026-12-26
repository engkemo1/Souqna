/**
 * The deep colour behind a shop's front: the shop's own hue (from its logo palette, logo or cover) at one fixed depth, so every shop
 * looks like itself and white text on it is always readable. A black / white / grey brand gets a neutral charcoal.
 */
const parse = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min; const l = (max + min) / 2;
  if (d < 0.12) return null; // no real colour in it
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d / (1 - Math.abs(2 * l - 1)) };
};

export function shopColor(store) {
  const swatches = [...(store?.customization?.brand?.swatches || [])].map((x) => x?.hex);
  const c = [...swatches, store?.logo?.color, store?.cover?.color].map(parse).find(Boolean);
  if (!c) return 'hsl(220 9% 13%)';
  // yellows and greens look muddy when they are this dark and this strong: a little less colour
  const muddy = c.h > 40 && c.h < 170;
  return `hsl(${Math.round(c.h)} ${Math.round(Math.min(c.s, muddy ? 0.38 : 0.56) * 100)}% ${muddy ? 14 : 17}%)`;
}
