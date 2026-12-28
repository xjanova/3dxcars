// The heavy work, off the page so buttons keep answering. One job per worker; closing the worker cancels it.
import { solve } from './build.js';
import { wrapCar, pack } from './wrap.js';
import { plates } from './plates.js';
import { toSkin, packSkin, unpackSkin } from './shape.js';
import { flaws } from './flaw.js';
import shapes from './shapes.json';

const LOOK = 512; // width the scanner looks at
let last = 0; const tick = (step, t) => { const now = performance.now(); if (now - last > 90 || t === 1) { last = now; postMessage({ step, t }); } };

let mem = null; const pixels = (s) => { const c = new OffscreenCanvas(s.width, s.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(s, 0, 0); return { px: g.getImageData(0, 0, s.width, s.height).data, W: s.width, H: s.height }; };
async function wrap(shots) {
  const { r, W, H } = mem, w = wrapCar(r.body, r.views, shots, W, H, { tick: (t) => tick('skin', t) }), skin = await w.sheet.convertToBlob({ type: 'image/webp', quality: .9 }).then((b) => (b.type === 'image/webp' ? b : w.sheet.convertToBlob({ type: 'image/jpeg', quality: .92 })));
  return { mesh: await pack(r.body, w.colors, w.cells, w.deep), skin, paint: '#' + w.paint.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('') };
}

const jobs = {
  /** shots: ImageBitmap[] of one size, turns: degrees or null for each, skin: the smooth model to start from, exact: it is this very model */
  async scan({ shots, turns, loose, wins, skin, exact, first, length, marks }) {
    const [a] = shots, W = a.width >= a.height ? LOOK : Math.round(LOOK * .75), H = Math.round(W * a.height / a.width), c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    const known = turns.every((t) => t !== null), pics = shots.map((s, i) => { g.drawImage(s, 0, 0, W, H); return { px: g.getImageData(0, 0, W, H).data, W, H, a: known ? turns[i] / 180 * Math.PI : undefined, sure: known ? loose?.[i] ?? .2 : undefined, win: wins?.[i] || undefined }; });
    const r = solve(pics, shapes, await unpackSkin(skin), { exact, first: known ? undefined : first, length, marks, mw: W / 2, tick }); mem = { r, W: r.W, H: r.H }; const real = r.views.filter((v) => v.twin === undefined), deg = (v) => ((Math.round(v.cam.a / Math.PI * 180) % 360) + 360) % 360, big = shots.map(pixels), flaw = flaws(real, big, r.W, r.H, wins);
    return { ...await wrap(shots), quality: Math.round(r.quality * 100), size: [r.size[3] - r.size[0], r.size[4], r.size[5] - r.size[2]].map((v) => +v.toFixed(2)), W: r.W, H: r.H, plates: plates(real, r.body, big, r.W, r.H), borrowed: r.views.filter((v) => v.twin !== undefined).map(deg), views: real.map((v, i) => ({ deg: deg(v), fit: Math.round(v.q * 100), rate: v.rate, cam: v.cam, odd: v.off, flaw: flaw[i] || (v.busy ? 'busy' : ''), mask: v.mask })) };
  },
  /** same car, same viewpoints, new pictures: after number plates were blurred */
  async wrap({ shots }) { if (!mem || shots.length !== mem.r.views.filter((v) => v.twin === undefined).length) throw new Error('memory'); return wrap(shots); },
  /** any model of a car -> the light skin that goes into the library */
  async skin({ mesh }) { return { file: await packSkin(await toSkin(mesh, { tick: (t) => tick('skin', t) })) }; },
};
onmessage = async ({ data }) => { try { postMessage({ done: await jobs[data.job](data) }); } catch (e) { console.error(e); postMessage({ fail: String(e?.message || e).slice(0, 80) }); } };
