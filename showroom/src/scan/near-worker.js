// Compares two pictures: is one a closer look at a part of the other?
import { grey, points, place } from './near.js';
import { invert } from '../photo/place.js';

const SIDE = 1280, seen = new Map();
async function look(url) {
  const old = seen.get(url); if (old) return old; const r = await fetch(url); if (!r.ok) throw new Error('picture'); const b = await createImageBitmap(await r.blob()), k = Math.min(1, SIDE / Math.max(b.width, b.height)), W = Math.round(b.width * k), H = Math.round(b.height * k), c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, W, H); b.close();
  const o = { p: points(grey(g.getImageData(0, 0, W, H).data, W, H), W, H), W, H }; seen.set(url, o); return o;
}
onmessage = async ({ data: { a, b } }) => {
  try { const A = await look(a), B = await look(b), x = place(A, B, { min: 18 }), y = place(B, A, { min: 18 }); if (!x && !y) return postMessage({}); const r = y && (!x || y.n > x.n) ? { h: invert(y.h), back: y.h, gain: 1 / y.gain, n: y.n } : { h: x.h, back: invert(x.h), gain: x.gain, n: x.n }; postMessage(r); } catch (e) { postMessage({ fail: String(e?.message || e).slice(0, 80) }); }
};
