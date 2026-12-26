/** The clothes a customer can draw his design on («تصميم خاص»). Everything is drawn on a 400×440 box, so the same code gives the live picture and the saved one. */
export const BOX = { w: 400, h: 440 };

const TEE = 'M140 40 C162 50 238 50 260 40 L302 55 C332 66 352 92 374 142 L320 168 L304 138 C300 220 302 320 306 398 Q200 412 94 398 C98 320 100 220 96 138 L80 168 L26 142 C48 92 68 66 98 55 Z';
const LONG = 'M140 44 C162 54 238 54 260 44 L300 58 C330 70 346 104 356 160 L376 356 L332 362 L306 190 C302 260 303 330 306 396 Q200 410 94 396 C97 330 98 260 94 190 L68 362 L24 356 L44 160 C54 104 70 70 100 58 Z';
const NECK = 'M140 40 C162 50 238 50 260 40 C246 86 154 86 140 40 Z';
const LNECK = 'M140 44 C162 54 238 54 260 44 C246 88 154 88 140 44 Z';
const LONG_LINES = ['M306 190 C304 160 302 140 296 118', 'M94 190 C96 160 98 140 104 118', 'M334 342 L374 336', 'M66 342 L26 336'];
const HEM = 'M95 376 Q200 390 305 376';

/** print = where a print can really go: [x, y, width, height] for the front and the back. */
export const GARMENTS = {
  tshirt: { label: 'تيشيرت', body: TEE, neck: NECK, collar: 'M140 40 C154 90 246 90 260 40', lines: ['M304 138 C303 120 300 104 294 92', 'M96 138 C97 120 100 104 106 92', 'M362 134 L312 158', 'M38 134 L88 158'], spot: { x: 246, y: 146, w: 48 }, print: { front: [118, 104, 164, 236], back: [114, 74, 172, 280] } },
  polo: { label: 'بولو', body: TEE, neck: 'M148 40 C166 48 234 48 252 40 C240 66 214 80 200 92 C186 80 160 66 148 40 Z', flaps: ['M146 34 C150 58 176 82 200 94 L180 112 C156 94 134 66 134 42 Z', 'M254 34 C250 58 224 82 200 94 L220 112 C244 94 266 66 266 42 Z'], lines: ['M304 138 C303 120 300 104 294 92', 'M96 138 C97 120 100 104 106 92', 'M362 134 L312 158', 'M38 134 L88 158', 'M191 104 L191 164 L209 164 L209 104'], dots: [[200, 122], [200, 146]], print: { front: [118, 172, 164, 178], back: [114, 84, 172, 270] }, spot: { x: 246, y: 142, w: 46 } },
  hoodie: { label: 'هودي', body: LONG, hood: 'M200 8 C146 8 122 34 128 62 C142 92 176 104 200 118 C224 104 258 92 272 62 C278 34 254 8 200 8 Z', hoodIn: 'M200 26 C164 26 148 42 150 60 C162 80 184 90 200 102 C216 90 238 80 250 60 C252 42 236 26 200 26 Z', hoodBack: 'M200 6 C146 6 118 34 126 66 C150 96 250 96 274 66 C282 34 254 6 200 6 Z', cords: ['M184 100 C180 126 182 142 180 158', 'M216 100 C220 126 218 142 220 158'], lines: [...LONG_LINES, HEM], pocket: 'M144 296 L256 296 L280 360 L120 360 Z', spot: { x: 246, y: 170, w: 48 }, print: { front: [122, 128, 156, 160], back: [114, 104, 172, 252] } },
  sweatshirt: { label: 'سويت شيرت', body: LONG, neck: LNECK, collar: 'M140 44 C154 94 246 94 260 44', lines: [...LONG_LINES, HEM], spot: { x: 246, y: 152, w: 48 }, print: { front: [118, 108, 164, 240], back: [114, 78, 172, 270] } },
  cap: { label: 'كاب', body: 'M74 262 C70 150 122 92 200 92 C278 92 330 150 326 262 C290 246 110 246 74 262 Z', over: 'M74 262 C110 246 290 246 326 262 C354 286 360 306 350 318 C300 290 100 290 50 318 C40 306 46 286 74 262 Z', lines: ['M200 92 L200 250', 'M138 108 C124 150 120 200 122 252', 'M262 108 C276 150 280 200 278 252'], dots: [[200, 91]], print: { front: [128, 128, 144, 106] }, sides: ['front'] },
  tote: { label: 'شنطة قماش', body: 'M88 144 L312 144 L322 410 Q200 420 78 410 Z', straps: ['M142 148 C142 20 258 20 258 148'], lines: ['M87 162 L313 162'], print: { front: [112, 180, 176, 206], back: [112, 180, 176, 206] } },
  apron: { label: 'مريلة', body: 'M146 74 L254 74 C254 130 276 166 318 184 L318 404 Q200 414 82 404 L82 184 C124 166 146 130 146 74 Z', straps: ['M150 78 C146 12 254 12 250 78', 'M84 196 C60 200 44 212 30 232', 'M316 196 C340 200 356 212 370 232'], lines: ['M148 88 L252 88'], pocket: 'M138 268 L262 268 L262 344 Q200 354 138 344 Z', print: { front: [138, 98, 124, 160] }, sides: ['front'] },
};
export const GARMENT_KEYS = Object.keys(GARMENTS);
export const sidesOf = (g) => GARMENTS[g].sides || ['front', 'back'];
export const SIDE_AR = { front: 'قدّام', back: 'ضهر' };

export const FABRICS = [['#FFFFFF', 'أبيض'], ['#16181D', 'أسود'], ['#8B9099', 'رمادي'], ['#03244D', 'كحلي'], ['#1D5FBF', 'أزرق'], ['#8CC4EA', 'لبني'], ['#C62828', 'أحمر'], ['#7A1730', 'نبيتي'], ['#F8620A', 'برتقالي'], ['#F3C22B', 'أصفر'], ['#1E7A46', 'أخضر'], ['#55602F', 'زيتي'], ['#D9C7A5', 'بيج'], ['#6B4630', 'بني'], ['#F2A9BE', 'بينك'], ['#6A3FA0', 'موف']];
export const fabricName = (hex) => FABRICS.find(([h]) => h.toLowerCase() === String(hex).toLowerCase())?.[1] || hex;
export const INKS = ['#FFFFFF', '#16181D', '#C62828', '#F8620A', '#F3C22B', '#1D5FBF', '#1E7A46', '#C9A24B'];

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
export const isDark = (hex) => lum(hex) < 0.5;
/** An ink that can be read on this fabric. */
export const inkFor = (hex) => (isDark(hex) ? '#FFFFFF' : '#16181D');
export const clashes = (a, b) => Math.abs(lum(a) - lum(b)) < 0.16;

const FONT = '"IBM Plex Sans Arabic", system-ui, sans-serif';
const font = (size) => `700 ${size}px ${FONT}`;

/** The middle of the print area; where a new logo or text starts. */
export function centerOf(garment, side) { const [x, y, w, h] = GARMENTS[garment].print[side] || GARMENTS[garment].print.front; return { x: x + w / 2, y: y + h / 2, w, h }; }

/** What the finger can grab: the boxes of the logo and the text, in box units. */
export function hitBoxes(ctx, side, logoImg) {
  const out = [];
  if (side?.logo && logoImg) { const { x, y, w } = side.logo; const h = w * (logoImg.height / logoImg.width); out.push({ key: 'logo', x: x - w / 2, y: y - h / 2, w, h }); }
  if (side?.text?.value) { ctx.save(); ctx.font = font(side.text.size); const w = ctx.measureText(side.text.value).width; ctx.restore(); const h = side.text.size * 1.25; out.push({ key: 'text', x: side.text.x - w / 2, y: side.text.y - h / 2, w, h }); }
  return out;
}

/** Draws one side. `scale` = canvas pixels per box unit. `edit` shows the print area and the selected piece. */
export function drawGarment(ctx, { garment, color, side = 'front', art, logoImg, scale = 1, edit = false, selected = null, bg = null }) {
  const g = GARMENTS[garment]; const back = side === 'back';
  const P = (d) => new Path2D(d);
  const dark = isDark(color); const line = dark ? 'rgba(255,255,255,.26)' : 'rgba(20,30,50,.24)'; const soft = dark ? 'rgba(255,255,255,.14)' : 'rgba(20,30,50,.13)';
  ctx.save(); ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.clearRect(0, 0, BOX.w, BOX.h);
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, BOX.w, BOX.h); }
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const shade = (path) => {
    const l = ctx.createLinearGradient(40, 0, 360, 0); l.addColorStop(0, 'rgba(0,0,0,.16)'); l.addColorStop(0.22, 'rgba(0,0,0,0)'); l.addColorStop(0.45, 'rgba(255,255,255,.08)'); l.addColorStop(0.78, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,0,0,.18)');
    ctx.fillStyle = l; ctx.fill(path);
  };
  const cloth = (d, tint) => { const p = P(d); ctx.fillStyle = color; ctx.fill(p); if (tint) { ctx.fillStyle = tint; ctx.fill(p); } else shade(p); ctx.strokeStyle = line; ctx.lineWidth = 1.4; ctx.stroke(p); };
  const inside = dark ? 'rgba(0,0,0,.42)' : 'rgba(20,30,50,.2)';

  for (const d of g.straps || []) { ctx.strokeStyle = line; ctx.lineWidth = 12; ctx.stroke(P(d)); ctx.strokeStyle = color; ctx.lineWidth = 9.5; ctx.stroke(P(d)); }
  ctx.save(); ctx.shadowColor = 'rgba(3,36,77,.22)'; ctx.shadowBlur = 16 * scale; ctx.shadowOffsetY = 7 * scale; ctx.fillStyle = color; ctx.fill(P(g.body)); ctx.restore();
  cloth(g.body);
  const body = P(g.body);
  ctx.save(); ctx.clip(body);
  const folds = dark ? 'rgba(255,255,255,.05)' : 'rgba(20,30,50,.05)';
  ctx.strokeStyle = folds; ctx.lineWidth = 9;
  if (!['cap', 'tote', 'apron'].includes(garment)) for (const d of ['M112 178 C128 220 120 300 132 372', 'M288 178 C272 220 280 300 268 372', 'M150 384 C170 340 160 300 176 262']) ctx.stroke(P(d));
  ctx.restore();
  ctx.strokeStyle = soft; ctx.lineWidth = 1.5; for (const d of (back ? g.lines.filter((x) => x !== 'M191 104 L191 164 L209 164 L209 104') : g.lines)) ctx.stroke(P(d));
  if (g.neck && !back) { cloth(g.neck, inside); if (g.collar) { ctx.strokeStyle = color; ctx.lineWidth = 9; ctx.stroke(P(g.collar)); ctx.strokeStyle = line; ctx.lineWidth = 1.2; ctx.stroke(P(g.collar)); } }
  if (back && g.neck) { ctx.strokeStyle = soft; ctx.lineWidth = 1.5; ctx.stroke(P(garment === 'polo' ? 'M136 52 C160 66 240 66 264 52' : 'M136 50 C160 62 240 62 264 50')); }
  if (g.pocket && !back) { const p = P(g.pocket); ctx.fillStyle = dark ? 'rgba(255,255,255,.05)' : 'rgba(20,30,50,.05)'; ctx.fill(p); ctx.strokeStyle = line; ctx.lineWidth = 1.4; ctx.stroke(p); }

  // the print sits on the cloth and is cut by it, the way it would be made
  ctx.save(); ctx.clip(body);
  if (art?.logo && logoImg) { const { x, y, w } = art.logo; const h = w * (logoImg.height / logoImg.width); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(logoImg, x - w / 2, y - h / 2, w, h); }
  if (art?.text?.value) { ctx.font = font(art.text.size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl'; ctx.fillStyle = art.text.color; ctx.fillText(art.text.value, art.text.x, art.text.y); }
  ctx.restore();

  if (g.hood) { if (back) cloth(g.hoodBack); else { cloth(g.hood); cloth(g.hoodIn, inside); for (const d of g.cords) { ctx.strokeStyle = line; ctx.lineWidth = 4.6; ctx.stroke(P(d)); ctx.strokeStyle = dark ? '#E9ECF1' : '#FFFFFF'; ctx.lineWidth = 3; ctx.stroke(P(d)); } } }
  if (g.flaps && !back) for (const d of g.flaps) cloth(d);
  if (g.over) cloth(g.over);
  if (g.dots && !back) for (const [x, y] of g.dots) { ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fillStyle = dark ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.95)'; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.stroke(); }

  if (edit) {
    const [x, y, w, h] = g.print[side];
    ctx.setLineDash([5, 5]); ctx.lineWidth = 1.2; ctx.strokeStyle = dark ? 'rgba(255,255,255,.5)' : 'rgba(3,36,77,.35)'; ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
    const box = hitBoxes(ctx, art, logoImg).find((b) => b.key === selected);
    if (box) { ctx.strokeStyle = '#F8620A'; ctx.lineWidth = 2; ctx.strokeRect(box.x - 5, box.y - 5, box.w + 10, box.h + 10); }
  }
  ctx.restore();
}

export const hasArt = (a, logo) => !!((a?.logo && logo) || a?.text?.value);

/** The finished picture of one side, to send with the request. */
export async function renderSide({ garment, color, side, art, logoImg }) {
  try { await document.fonts?.load(font(30), art?.text?.value || 'ا'); } catch { /* the system font will do */ }
  const c = document.createElement('canvas'); c.width = 1000; c.height = 1100;
  drawGarment(c.getContext('2d'), { garment, color, side, art, logoImg, scale: 2.5, bg: '#F1F4F9' });
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.88));
  return blob ? new File([blob], `${side}.jpg`, { type: 'image/jpeg' }) : null;
}
