// Turns a phone video of one lap around a car into evenly spaced pictures.
// People never walk at a steady speed, so the background's sideways motion sets the spacing, not the clock.
const GW = 192, wait = (t, ev, ms) => new Promise((ok, no) => { const end = (f, v) => { clearTimeout(k); t.removeEventListener(ev, a); t.removeEventListener('error', b); f(v); }, a = () => end(ok), b = () => end(no, new Error('decode')), k = setTimeout(() => end(no, new Error('timeout')), ms); t.addEventListener(ev, a); t.addEventListener('error', b); });

export async function openVideo(file) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file); v.close = () => { URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); };
  try {
    await wait(v, 'loadeddata', 20000); if (!v.videoWidth) throw new Error('decode');
    if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; await wait(v, 'seeked', 20000); await seek(v, 0); } // recorded in a browser: length is missing until the end is read
    if (!Number.isFinite(v.duration)) throw new Error('decode'); return v;
  } catch (e) { v.close(); throw e; }
}
async function seek(v, t) { t = Math.min(Math.max(0, t), Math.max(0, v.duration - .04)); if (Math.abs(v.currentTime - t) < 1e-3 && v.readyState >= 2) return; const p = wait(v, 'seeked', 12000); v.currentTime = t; await p; }

const blurred = (g, w, h) => { const o = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; o[i] = (g[i] * 4 + (g[i - 1] + g[i + 1] + g[i - w] + g[i + w]) * 2 + g[i - w - 1] + g[i - w + 1] + g[i + w - 1] + g[i + w + 1]) / 16; } return o; };
/** how far picture a slid sideways to become b, looking only at the band above the car */
function slide(a, b, w, rows, S = 26) {
  let best = 1e9, at = 0, sum = 0; const e = []; for (let s = -S; s <= S; s++) { let d = 0, n = 0; for (let y = 2; y < rows; y += 1) for (let x = S + 2; x < w - S - 2; x += 2) { const i = y * w + x; d += Math.abs((a[i + 1] - a[i - 1]) - (b[i + s + 1] - b[i + s - 1])); n++; } d /= n; e.push(d); sum += d; if (d < best) { best = d; at = s; } }
  const i = at + S, l = e[i - 1], r = e[i + 1], sub = l !== undefined && r !== undefined && l + r - 2 * best > 1e-6 ? (l - r) / (2 * (l + r - 2 * best)) : 0; return { s: at + sub, sure: 1 - best / (sum / e.length || 1) };
}
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1] || 0; };

/** first pass: direction, walking speed and the moment the lap closes */
export async function scan(v, tick = () => {}) {
  const M = Math.min(260, Math.max(60, Math.round(v.duration * 7))), h = Math.round(GW * v.videoHeight / v.videoWidth), c = new OffscreenCanvas(GW, h), g = c.getContext('2d', { willReadFrequently: true }), rows = Math.round(h * .32), time = [], G = [];
  for (let i = 0; i < M; i++) { const t = i / (M - 1) * (v.duration - .05); await seek(v, t); g.drawImage(v, 0, 0, GW, h); const p = g.getImageData(0, 0, GW, h).data, o = new Float32Array(GW * h); for (let k = 0; k < o.length; k++) o[k] = p[k * 4] * .3 + p[k * 4 + 1] * .59 + p[k * 4 + 2] * .11; G.push(blurred(o, GW, h)); time.push(t); tick(i / M); }
  const raw = []; for (let i = 1; i < M; i++) raw.push(slide(G[i - 1], G[i], GW, rows)); const sum = raw.reduce((s, r) => s + r.s, 0), dir = sum <= 0 ? 1 : -1, total = Math.abs(sum), even = total > 420 && median(raw.map((r) => r.sure)) > .12;
  let sp = raw.map((r) => (even ? Math.max(0, -r.s * dir) : 1)); const m3 = sp.map((_, i) => median(sp.slice(Math.max(0, i - 2), i + 3))); sp = m3.map((_, i) => { const w = m3.slice(Math.max(0, i - 1), i + 2); return w.reduce((a, b) => a + b, 0) / w.length; });
  const cum = [0]; for (const s of sp) cum.push(cum[cum.length - 1] + s); const T = cum[M - 1] || 1; for (let i = 0; i < M; i++) cum[i] /= T;
  // the lap closes where the picture looks like the first one again
  const far = (a, b) => { let best = 1e9; for (const s of [-8, -4, 0, 4, 8]) { let d = 0, n = 0; for (let y = 3; y < h - 3; y += 3) for (let x = 12; x < GW - 12; x += 3) { d += Math.abs(a[y * GW + x] - b[y * GW + x + s]); n++; } best = Math.min(best, d / n); } return best; };
  const D = G.map((x) => far(G[0], x)), typical = median(D); let end = M - 1, best = 1e9; for (let i = 0; i < M; i++) if (cum[i] > .72 && D[i] < best) { best = D[i]; end = i; } const closed = best < typical * .72; if (!closed) end = M - 1;
  return { time, cum, dir, even, closed, start: 0, end: cum[end] };
}
/** time at which a share (0..1) of the lap has been walked */
export function timeAt(s, q) { const c = s.cum; let i = 1; while (i < c.length - 1 && c[i] < q) i++; const a = c[i - 1], b = c[i], k = b > a ? (q - a) / (b - a) : 0; return s.time[i - 1] + (s.time[i] - s.time[i - 1]) * Math.min(1, Math.max(0, k)); }

/** second pass: n sharp pictures at equal steps between start and end */
export async function pick(v, s, n, tick = () => {}) {
  const k = Math.min(1, 1440 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k / 2) * 2, h = Math.round(v.videoHeight * k / 2) * 2, c = new OffscreenCanvas(w, h), g = c.getContext('2d'), sw = 360, sh = Math.round(360 * h / w), sc = new OffscreenCanvas(sw, sh), q = sc.getContext('2d', { willReadFrequently: true }), out = []; g.imageSmoothingQuality = 'high';
  const sharp = () => { q.drawImage(v, 0, 0, sw, sh); const p = q.getImageData(0, 0, sw, sh).data; let e = 0; for (let y = 1; y < sh - 1; y += 2) for (let x = 1; x < sw - 1; x += 2) { const i = (y * sw + x) * 4 + 1, l = 4 * p[i] - p[i - 4] - p[i + 4] - p[i - sw * 4] - p[i + sw * 4]; e += l * l; } return e; };
  const step = v.duration / n; for (let i = 0; i < n; i++) {
    const t = timeAt(s, s.start + (s.end - s.start) * i / n), d = Math.min(.05, step * .12); let top = -1, bt = t; for (const x of [t - d, t + d, t]) { if (x < 0 || x > v.duration) continue; await seek(v, x); const e = sharp(); if (e > top * 1.04) { top = e; bt = x; } }
    await seek(v, bt); g.drawImage(v, 0, 0, w, h); out.push(await createImageBitmap(c)); tick(i / n);
  }
  return { frames: out, w, h };
}
