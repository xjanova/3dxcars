// Lines a rough car shape up with the pictures: where did the phone stand, and how far does the outline reach?
import { matrix, raster, signed, overlap, carve, surface, bounds, TAU } from './geo.js';

const BINS = 8, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** For each of 8 edge directions: how well does an edge of that direction fit here? Works on strong and weak edges alike. */
export function edges(X, W, H) {
  const n = W * H, mag = new Float32Array(n), dir = new Uint8Array(n); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; let best = 0; for (let c = 0; c < 3; c++) { const g = (k) => X[(i + k) * 5 + c], gx = g(1) - g(-1) + .5 * (g(1 - W) - g(-1 - W) + g(1 + W) - g(-1 + W)), gy = g(W) - g(-W) + .5 * (g(W - 1) - g(-W - 1) + g(W + 1) - g(-W + 1)), m = gx * gx + gy * gy; if (m > best) { best = m; dir[i] = Math.round(((Math.atan2(gy, gx) + Math.PI) % Math.PI) / Math.PI * BINS) % BINS; } } mag[i] = Math.sqrt(best); }
  const s = Float32Array.from(mag).sort(), lo = s[(n * .60) | 0], hi = s[(n * .93) | 0] + 1e-6, out = []; for (let b = 0; b < BINS; b++) { const r = new Float32Array(n); for (let i = 0; i < n; i++) if (mag[i] > lo) r[i] = Math.min(1, (mag[i] - lo) / (hi - lo)) * Math.max(0, Math.cos((dir[i] - b) * Math.PI / BINS) ** 2 * 1.35 - .35); out.push(spread(r, W, H)); } return out;
}
/** the best value within two pixels, so a rough shape still meets the real edge */
function spread(r, W, H) { const t = new Float32Array(r.length), o = new Float32Array(r.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = 0; for (let k = -2; k <= 2; k++) { const u = x + k; if (u >= 0 && u < W) { const v = r[y * W + u] * (1 - Math.abs(k) * .12); if (v > m) m = v; } } t[y * W + x] = m; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = 0; for (let k = -2; k <= 2; k++) { const u = y + k; if (u >= 0 && u < H) { const v = t[u * W + x] * (1 - Math.abs(k) * .12); if (v > m) m = v; } } o[y * W + x] = m; } return o; }

/** Outline of a shape from one side as points with a direction. */
export function outline(mesh, cam, s, W = 160, H = 120) {
  const m = raster(matrix(cam), mesh, W, H, new Uint8Array(W * H), 1, s), d = signed(m, W, H), P = []; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!m[i] || (m[i - 1] && m[i + 1] && m[i - W] && m[i + W])) continue; const gx = d[i + 1] - d[i - 1] + .5 * (d[i + 1 + W] - d[i - 1 + W] + d[i + 1 - W] - d[i - 1 - W]), gy = d[i + W] - d[i - W] + .5 * (d[i + W + 1] - d[i - W + 1] + d[i + W - 1] - d[i - W - 1]); P.push((x + .5) / W - .5, (y + .5) / W - cam.asp / 2, Math.round(((Math.atan2(gy, gx) + Math.PI) % Math.PI) / Math.PI * BINS) % BINS); }
  const keep = Math.max(1, Math.round(P.length / 3 / 170)), o = []; for (let k = 0; k < P.length / 3; k += keep) o.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); return new Float32Array(o);
}
/** slides and scales the outline over the picture; returns the best few places */
function search(E, pts, W, H, asp, { k0 = 1, span = [.72, .8, .88, .96, 1.05, 1.15, 1.26], u0 = 0, v0 = 0, du = .15, dv = .14, step = .016 } = {}) {
  let best = { s: -1 }; const n = pts.length / 3; for (const q of span) { const k = k0 * q; for (let v = v0 - dv; v <= v0 + dv; v += step) for (let u = u0 - du; u <= u0 + du; u += step) { let s = 0, c = 0; for (let i = 0; i < n; i++) { const x = ((pts[i * 3] * k + u + .5) * W) | 0, y = ((pts[i * 3 + 1] * k + v + asp / 2) * W) | 0; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; c++; s += E[pts[i * 3 + 2]][y * W + x]; } s = s / n - Math.max(0, .8 - c / n); if (s > best.s) best = { s, k, u, v }; } } return best;
}

/** First guess for one picture taken from bearing a. */
export function place(E, mesh, W, H, base, s, opt = {}) {
  const asp = H / W; let best = null; for (const da of opt.turn || [0]) { const c = { ...base, a: base.a + da, asp }, r = search(E, outline(mesh, c, s), W, H, asp, opt); r.s -= Math.abs(da) * (opt.hold || .05); if (!best || r.s > best.s) best = { ...r, cam: { ...c, d: c.d / r.k, yaw: c.yaw - r.u / c.f, pitch: c.pitch - r.v / c.f } }; } return best;
}

const weigh = (m, W, H) => { let n = 0, x = 0, y = 0; for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) if (m[i]) { n++; x += k; y += j; } return n ? [n, x / n + .5, y / n + .5] : null; };
/**
 * Like place, for a picture where the edges behind the car are stronger than its own: the shape also has to cover what the first look took for the car.
 * v: { E: edges, spot: first look }. The score adds both, so neither can win alone.
 */
export function land(v, mesh, W, H, base, s, opt = {}) {
  const asp = H / W, t = new Uint8Array(W * H), G = v.spot && (v.heap ??= weigh(v.spot, W, H)), rate = (c) => lean(v, mesh, c, W, H, s, t); if (!G) return place(v.E, mesh, W, H, base, s, opt); let best = null;
  for (const da of opt.turn || [0]) {
    const b = { ...base, a: base.a + da, asp }, hold = Math.abs(da) * (opt.hold || .05), far = place(v.E, mesh, W, H, b, s, { ...opt, turn: undefined }), l = [[far.cam, far.s]]; let c = b;
    { for (let r = 0; r < 3; r++) { t.fill(0); const g = weigh(raster(matrix(c), mesh, W, H, t, 1, s), W, H); if (!g) break; const k = clamp(Math.sqrt(g[0] / G[0]), .8, 1.25); c = { ...c, d: clamp(c.d * k, base.d * .66, base.d * 1.45), yaw: c.yaw - (G[1] - g[1]) / W / c.f, pitch: c.pitch - (G[2] - g[2]) / W / c.f }; } const near = place(v.E, mesh, W, H, c, s, { span: [.84, .92, 1, 1.09, 1.18], du: .06, dv: .06, step: .015 }); l.push([near.cam, near.s]); }
    for (const [cam, e] of l) { const q = e + rate(cam) - hold; if (!best || q > best.s) best = { s: q, cam }; }
  } return best;
}
/** How well a place agrees with the first look, and with where people put a car: in the middle, a little low. */
function lean(v, mesh, c, W, H, s, t = new Uint8Array(W * H)) { t.fill(0); const o = LEAN * overlap(raster(matrix(c), mesh, W, H, t, 1, s), v.spot), g = weigh(t, W, H); return g ? o - .15 * (((g[1] / W - .5) / .2) ** 2 + ((g[2] / H - .54) / .15) ** 2) : -1; }
const LEAN = .7;
/** The same sum as land gives, for a place we already have. */
export const worth = (v, mesh, cam, s, W, H) => grip(v.E, mesh, cam, s, W, H) + (v.spot ? lean(v, mesh, cam, W, H, s) : 0);

/** How much of the outline lies on real edges of the picture, 0..1. */
export const grip = (E, mesh, cam, s, W, H) => search(E, outline(mesh, { ...cam, asp: H / W }, s), W, H, H / W, { span: [1], du: 0, dv: 0 }).s;

/** Fine tuning against a cut-out: small steps in every direction while the two outlines agree better. */
export function refine(cam, mesh, mask, W, H, { turn = .10, s = [1, 1, 1], prior = 1.2, rounds = 4, roll = true, a0 = cam.a, D } = {}) {
  const t = new Uint8Array(W * H), score = (c) => { t.fill(0); return overlap(raster(matrix(c), mesh, W, H, t, 1, s), mask) - prior * (c.a - a0) ** 2 - .6 * (c.roll || 0) ** 2 - (D ? .35 * Math.log(c.d / D) ** 2 : 0); }; let best = { ...cam }, top = score(best), k = 1;
  const steps = [['d', .05], ['yaw', .016], ['pitch', .016], ['a', turn / 2], ...(roll ? [['roll', .012]] : [])]; for (let r = 0; r < rounds; r++, k *= .5) for (let again = 0; again < 3; again++) { let moved = false; for (const [n, d] of steps) for (const g of [1, -1]) { let c = { ...best, [n]: n === 'd' ? best.d * (1 + g * d * k) : (best[n] || 0) + g * d * k }; let v = score(c), any = false; while (v > top + 1e-5) { best = c; top = v; any = moved = true; c = { ...c, [n]: n === 'd' ? c.d * (1 + g * d * k) : c[n] + g * d * k }; v = score(c); } if (any) break; } if (!moved) break; } return { cam: best, s: top };
}

/** Bytes of shapes.json -> a mesh and its size */
export function template(shapes, name) { const t = shapes[name], b = typeof t.f === 'string' ? Uint8Array.from(atob(t.f), (c) => c.charCodeAt(0)) : t.f, F = new Float32Array(b.length); for (let i = 0; i < b.length; i++) F[i] = (b[i] - 128) / 400; const m = surface(F, t.box, shapes.res); return { ...m, b: bounds(m), F, box: t.box, res: shapes.res }; }
export { matrix, raster, signed, overlap, carve, surface, clamp, TAU };
