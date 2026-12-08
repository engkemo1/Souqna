/**
 * Wheel sounds, made with the browser's own WebAudio (no audio files to download, nothing runs until the shopper taps «لفّ العجلة»).
 * Ticks are scheduled once on the audio clock (about 50 of them), so there is no per-frame JavaScript while the wheel spins.
 * Every call is wrapped: a browser without WebAudio, or one that blocks it, simply stays silent.
 */
const KEY = 'twist.wheel.sound';
export const soundPref = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const saveSoundPref = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ } };

let ctx = null;
export function unlock() { // call inside the tap handler: browsers only allow audio after a gesture
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function blip(c, at, { freq, dur, gain, type = 'triangle', slideTo }) {
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at); o.stop(at + dur + 0.02);
}

/** Same curve as the CSS transition (cubic-bezier(.12,.7,.1,1)): progress 0..1 at time 0..1, found once by sampling. */
const BEZ = (() => {
  const x1 = 0.12, y1 = 0.7, x2 = 0.1, y2 = 1; const pts = [];
  const at = (a, b, t) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  for (let i = 0; i <= 200; i += 1) { const t = i / 200; pts.push([at(x1, x2, t), at(y1, y2, t)]); }
  return pts;
})();
const timeAt = (p) => { for (let i = 1; i < BEZ.length; i += 1) if (BEZ[i][1] >= p) { const [xa, ya] = BEZ[i - 1]; const [xb, yb] = BEZ[i]; return xa + ((p - ya) / (yb - ya || 1)) * (xb - xa); } return 1; };

/** Click for every slice that passes the pointer while the wheel turns `totalDeg` over `seconds`. */
export function playTicks(totalDeg, stepDeg, seconds) {
  const c = unlock(); if (!c) return;
  try {
    const t0 = c.currentTime + 0.03; let last = -1;
    for (let k = 1; k * stepDeg < totalDeg; k += 1) {
      const t = timeAt((k * stepDeg) / totalDeg) * seconds;
      if (t - last < 0.045) continue; // the first turns are too fast to hear one by one
      last = t;
      blip(c, t0 + t, { freq: 1500 - Math.min(500, t * 110), dur: 0.035, gain: 0.07, type: 'square' });
    }
  } catch { /* silent */ }
}

export function playWin() {
  const c = unlock(); if (!c) return;
  try { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(c, c.currentTime + 0.05 + i * 0.11, { freq: f, dur: 0.32, gain: 0.11, type: 'sine' })); } catch { /* silent */ }
}

export function playNoPrize() {
  const c = unlock(); if (!c) return;
  try { blip(c, c.currentTime + 0.05, { freq: 392, dur: 0.28, gain: 0.09, type: 'sine', slideTo: 330 }); blip(c, c.currentTime + 0.3, { freq: 330, dur: 0.4, gain: 0.08, type: 'sine', slideTo: 262 }); } catch { /* silent */ }
}
