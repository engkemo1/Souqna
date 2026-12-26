const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
async function fit(file, max) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = canvasOf(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
  c.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}
/** A phone photo → a light jpeg, so five of them go up quickly on a weak network. A file the browser cannot read goes as it is. */
export async function shrinkPhoto(file, max = 1400) {
  try { const c = await fit(file, max); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)); return b ? new File([b], 'photo.jpg', { type: 'image/jpeg' }) : file; } catch { return file; }
}

/** Removes a plain background: everything of the corner colour that touches the edge. White inside the logo itself stays. → false when there is nothing plain to remove. */
export function clearBackground(c, tolerance = 34) {
  const { width: w, height: h } = c; const ctx = c.getContext('2d', { willReadFrequently: true }); const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  const at = (x, y) => (y * w + x) * 4; const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
  if (corners.some((i) => d[i + 3] < 250)) return false; // already transparent
  const [r, g, b] = [d[corners[0]], d[corners[0] + 1], d[corners[0] + 2]];
  const near = (i, t = tolerance) => Math.abs(d[i] - r) < t && Math.abs(d[i + 1] - g) < t && Math.abs(d[i + 2] - b) < t;
  if (!corners.every((i) => near(i, 24))) return false; // a real photo, not a logo on a plain page
  const seen = new Uint8Array(w * h); const stack = [];
  const push = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const p = y * w + x; if (seen[p]) return; seen[p] = 1; if (near(p * 4)) stack.push(p); };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); } for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) { const p = stack.pop(); d[p * 4 + 3] = 0; const x = p % w; const y = (p - x) / w; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  ctx.putImageData(img, 0, 0); return true;
}

/** Cuts the empty space around a logo, so its size and place on the shirt are what the eye sees. */
function trim(c) {
  const { width: w, height: h } = c; const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return c;
  const out = canvasOf(x1 - x0 + 1, y1 - y0 + 1); out.getContext('2d').drawImage(c, -x0, -y0); return out;
}

/** The chosen logo → { image (canvas), plain (canvas with its background), cleared }. Throws when the browser cannot read it. */
export async function readLogo(file) {
  const plain = await fit(file, 800); const cut = canvasOf(plain.width, plain.height); cut.getContext('2d', { willReadFrequently: true }).drawImage(plain, 0, 0);
  const cleared = clearBackground(cut); return { plain: trim(plain), cut: cleared ? trim(cut) : null, cleared };
}
export const canvasFile = async (c, name) => { const b = await new Promise((r) => c.toBlob(r, 'image/png')); return b ? new File([b], name, { type: 'image/png' }) : null; };
