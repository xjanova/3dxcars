// Lays a smooth model of the car over the photographs: its outline, windows, lamps and wheels are pulled onto the same lines in every picture. The pictures only bend the model softly, so the panels stay as smooth as they were drawn.
import { matrix, clamp, bounds } from './geo.js';

export const KEYS = ['a', 'd', 'h', 'yaw', 'pitch', 'roll', 'f'];
const K = KEYS.length, STEP = [1e-3, 1e-3, 1e-3, 1e-4, 1e-4, 1e-3, 1e-3], NX = 9, NY = 5, NZ = 5, DEG = Math.PI / 180, med = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; };

/** @returns depth and triangle number of every pixel */
export function draw(M, p, I, W, H) {
  const n = p.length / 3, q = new Float32Array(n * 3), Z = new Float32Array(W * H).fill(1e9), T = new Int32Array(W * H).fill(-1);
  for (let k = 0; k < n * 3; k += 3) { const x = p[k], y = p[k + 1], z = p[k + 2], w = M[8] * x + M[9] * y + M[10] * z + M[11]; q[k] = (M[0] * x + M[1] * y + M[2] * z + M[3]) / w * W; q[k + 1] = (M[4] * x + M[5] * y + M[6] * z + M[7]) / w * W; q[k + 2] = w; }
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, za = q[a + 2], zb = q[b + 2], zc = q[c + 2]; if (za < .1 || zb < .1 || zc < .1) continue; const ax = q[a], ay = q[a + 1], bx = q[b], by = q[b + 1], cx = q[c], cy = q[c + 1], A = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(A) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - .5)); if (x1 < x0 || y1 < y0) continue; const ia = 1 / za, ib = 1 / zb, ic = 1 / zc, k = 1 / A;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + .5, Y = y + .5, u = ((bx - X) * (cy - Y) - (by - Y) * (cx - X)) * k, v = ((cx - X) * (ay - Y) - (cy - Y) * (ax - X)) * k, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue; const z = 1 / (u * ia + v * ib + w * ic), i = y * W + x; if (z < Z[i]) { Z[i] = z; T[i] = t; } }
  } return { Z, T };
}

/** Square root of the colours, averaged down to w x h. */
export function small(px, W, H, w, h) { const o = new Float32Array(w * h * 3), kx = W / w, ky = H / h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, n = 0; const u0 = (x * kx) | 0, v0 = (y * ky) | 0, u1 = Math.min(W, Math.max(u0 + 1, ((x + 1) * kx) | 0)), v1 = Math.min(H, Math.max(v0 + 1, ((y + 1) * ky) | 0)); for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) { const i = (v * W + u) * 4; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; } const i = (y * w + x) * 3; o[i] = Math.sqrt(r / n / 255); o[i + 1] = Math.sqrt(g / n / 255); o[i + 2] = Math.sqrt(b / n / 255); } return o; }
function blur(g, W, H, s) { const r = Math.ceil(s * 2.5), k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / 2 / s / s); k.push(v); t += v; } const a = new Float32Array(g.length), b = new Float32Array(g.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let q = 0; for (let i = -r; i <= r; i++) q += k[i + r] * g[y * W + clamp(x + i, 0, W - 1)]; a[y * W + x] = q / t; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let q = 0; for (let i = -r; i <= r; i++) q += k[i + r] * a[clamp(y + i, 0, H - 1) * W + x]; b[y * W + x] = q / t; } return b; }
/** Where the picture has lines, and which way they run. Weak lines count almost as much as strong ones: a white car against a white wall still has an edge. */
export function slope(rgb, W, H, s) {
  const x = new Float32Array(W * H), y = new Float32Array(W * H), m = new Float32Array(W * H), g = new Float32Array(W * H); for (let c = 0; c < 3; c++) { for (let i = 0; i < g.length; i++) g[i] = rgb[i * 3 + c]; const b = blur(g, W, H, s); for (let v = 1; v < H - 1; v++) for (let u = 1; u < W - 1; u++) { const i = v * W + u, gx = b[i + 1] - b[i - 1], gy = b[i + W] - b[i - W], q = gx * gx + gy * gy; if (q > m[i]) { m[i] = q; x[i] = gx; y[i] = gy; } } }
  for (let i = 0; i < m.length; i++) m[i] = Math.sqrt(m[i]); const t = Float32Array.from(m).sort()[(m.length * .92) | 0] + 1e-6; for (let i = 0; i < m.length; i++) { const k = 1 / (m[i] * .35 + t * .65); x[i] *= k; y[i] *= k; } return { x, y };
}

/** The lines one should see from here: outline, steps in depth, borders between colours. [x, y, z, across-x, across-y, weight] each */
export function lines(cam, mesh, W, H, most = 900) {
  const M = matrix(cam), { p, i: I, c: C } = mesh, { Z, T } = draw(M, p, I, W, H), n = W * H, L = new Float32Array(n), S = new Float32Array(n), GX = new Float32Array(n), GY = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = T[i]; if (t < 0) continue; const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; let s = 0; for (let k = 0; k < 3; k++) s += Math.sqrt((C[a + k] + C[b + k] + C[c + k]) / 3); L[i] = s / 3; }
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x; if (T[i] < 0) continue; const z = Z[i], lim = z + .10 + z * .02; let gx = 0, gy = 0, s = 0;
    if (Z[i - 1] > lim || Z[i + 1] > lim || Z[i - W] > lim || Z[i + W] > lim) { const o = (j) => (Z[j] > lim ? 1 : 0); gx = o(i + 1) - o(i - 1) + .5 * (o(i + 1 + W) + o(i + 1 - W) - o(i - 1 + W) - o(i - 1 - W)); gy = o(i + W) - o(i - W) + .5 * (o(i + W + 1) + o(i + W - 1) - o(i - W + 1) - o(i - W - 1)); s = T[i + 1] < 0 || T[i - 1] < 0 || T[i + W] < 0 || T[i - W] < 0 ? 1.2 : .7; }
    else { const f = (j) => (T[j] < 0 ? L[i] : L[j]); gx = f(i + 1) - f(i - 1) + .5 * (f(i + 1 + W) - f(i - 1 + W) + f(i + 1 - W) - f(i - 1 - W)); gy = f(i + W) - f(i - W) + .5 * (f(i + W + 1) - f(i - W + 1) + f(i + W - 1) - f(i - W - 1)); const m = Math.hypot(gx, gy) / 2; if (m > .10) s = Math.min(1, m * 2.5); }
    const l = Math.hypot(gx, gy); if (s && l > 1e-6) { S[i] = s; GX[i] = gx / l; GY[i] = gy / l; }
  }
  const P = []; for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const i = y * W + x; if (!S[i]) continue; const o = Math.round(GX[i]) + Math.round(GY[i]) * W; if (S[i] >= S[i + o] && S[i] >= S[i - o]) P.push(i); }
  const D = inverse(M), out = [], st = Math.max(1, P.length / most); for (let k = 0; k < P.length; k += st) { const i = P[k | 0], z = Z[i], a = (i % W + .5) / W * z - M[3], b = (((i / W) | 0) + .5) / W * z - M[7], c = z - M[11]; out.push([D[0] * a + D[1] * b + D[2] * c, D[3] * a + D[4] * b + D[5] * c, D[6] * a + D[7] * b + D[8] * c, GX[i], GY[i], S[i]]); } return out;
}
const inverse = (M) => { const [a, b, c, , d, e, f, , g, h, i] = M, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = 1 / (a * A + b * B + c * C); return [A * D, (c * h - b * i) * D, (b * f - c * e) * D, B * D, (a * i - c * g) * D, (c * d - a * f) * D, C * D, (b * g - a * h) * D, (a * e - b * d) * D]; };
const outside = (v, x, y, W, H) => v.win && (x < v.win[0] * W + 2 || x > v.win[2] * W - 2 || y < v.win[1] * H + 2 || y > v.win[3] * H - 2);

/** The best line of the picture across this one, at most R pixels away. */
function hit(G, W, H, x, y, nx, ny, R) { let best = 0, at = 0; for (let r = -R; r <= R; r += .5) { const i = (x + nx * r) | 0, j = (y + ny * r) | 0; if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue; const k = j * W + i, s = Math.abs(G.x[k] * nx + G.y[k] * ny) * Math.exp(-r * r / (R * R * .7)); if (s > best) { best = s; at = r; } } return best > .25 ? [at, Math.min(1, best)] : null; }

// The soft bend: a coarse net around the car, smooth in between, the same left and right.
const basis = (u, n) => { const x = clamp(u, 0, .99999) * (n - 2), i = x | 0, t = x - i; return [i, .5 * (1 - t) * (1 - t), .5 + t - t * t, .5 * t * t]; };
const cell = (b, x, y, z) => [basis((x - b[0]) / (b[3] - b[0]), NX), basis((y - b[1]) / (b[4] - b[1]), NY), basis((z - b[2]) / (b[5] - b[2]), NZ)], HALF = (NZ + 1) >> 1, NODES = NX * NY * HALF;
/** calls f(node, weight, side) for the 27 corners of the net around a point; side is -1 where the other half of the car moves the opposite way */
function around(b, x, y, z, f) { const [X, Y, Z] = cell(b, x, y, z); for (let k = 0; k < 3; k++) { const q = Z[0] + k, far = q >= HALF, kz = far ? NZ - 1 - q : q; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) f((kz * NY + Y[0] + j) * NX + X[0] + i, X[1 + i] * Y[1 + j] * Z[1 + k], q * 2 === NZ - 1 ? 0 : far ? -1 : 1); } }
/** Moves the corners of the model. Wheels move and grow as a whole, so they stay round. */
export function bend(mesh, net, b) {
  const p = Float32Array.from(mesh.p), move = (x, y, z) => { let dx = 0, dy = 0, dz = 0; around(b, x, y, z, (n, w, s) => { dx += net[n * 3] * w; dy += net[n * 3 + 1] * w; dz += net[n * 3 + 2] * w * s; }); return [dx, dy, dz]; }, wheel = (mesh.wheels || []).map(([x, y, z, r]) => { const o = move(x, y, z), k = (move(x + r, y, z)[0] - move(x - r, y, z)[0]) / 2 / r, g = clamp(1 + (k + o[1] / y) / 2, .85, 1.15); return { x, y, z, o: [o[0], y * (g - 1), o[2]], g }; });
  for (let k = 0; k < p.length; k += 3) { const w = mesh.w?.[k / 3]; if (w) { const q = wheel[w - 1]; p[k] = q.x + (p[k] - q.x) * q.g + q.o[0]; p[k + 1] = q.y + (p[k + 1] - q.y) * q.g + q.o[1]; p[k + 2] += q.o[2]; continue; } const d = move(p[k], p[k + 1], p[k + 2]); p[k] += d[0]; p[k + 1] += d[1]; p[k + 2] += d[2]; } return { ...mesh, p };
}
/** Height and width at once, each by its own factor; wheels grow by the height so that they stay round. */
function stretch(m, sy, sz) { const p = Float32Array.from(m.p); for (let k = 0; k < p.length; k += 3) { const w = m.w?.[k / 3]; if (w) p[k] = m.wheels[w - 1][0] + (p[k] - m.wheels[w - 1][0]) * sy; p[k + 1] *= sy; p[k + 2] *= sz; } return { ...m, p, wheels: m.wheels?.map(([x, y, z, r]) => [x, y * sy, z * sz, r * sy]) }; }
export const flat = () => new Float64Array(NODES * 3);
const netBox = (b) => [b[0] - .05, -.05, b[2] - .05, b[3] + .05, b[4] + .05, b[5] + .05];

function solveSPD(A, b, n) { const L = new Float64Array(n * n), y = new Float64Array(n), x = new Float64Array(n); for (let i = 0; i < n; i++) A[i * n + i] += 1e-6 * A[i * n + i] + 1e-9; for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i * n + j]; const I = i * n, J = j * n; for (let k = 0; k < j; k++) s -= L[I + k] * L[J + k]; L[I + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[J + j]; } for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i]; } for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k]; x[i] = s / L[i * n + i]; } return x; }

/** How far this place is inside the car as it was cut out, in pixels of the picture at hand (outside: below zero), and which way is out. */
function rim(v, W, x, y) { const { D, w, h } = v.S, k = w / W, u = clamp(x * k - .5, 1, w - 3), t = clamp(y * k - .5, 1, h - 3), i = u | 0, j = t | 0, a = u - i, b = t - j, o = j * w + i, at = (o) => (D[o] * (1 - a) + D[o + 1] * a) * (1 - b) + (D[o + w] * (1 - a) + D[o + w + 1] * a) * b, gx = at(o + 1) - at(o - 1), gy = at(o + w) - at(o - w), l = Math.hypot(gx, gy); return l > .5 ? [at(o) / k, -gx / l, -gy / l] : null; }
/**
 * One step for all pictures together: every camera, and the shape if `net` is given.
 * @param V [{ cam, G, win }]  @param R how far a line may be from its place, pixels
 * @param o.size height and width may change as a whole
 * @param o.net the bend so far (changed in place), o.box its room, o.base the model before bending, o.soft how easily it bends
 */
export function step(V, mesh, W, H, R, { lam = 1, f0 = .75, size, net, box, base, soft = 1, h0 = 1.5 } = {}) {
  const nv = V.length, nc = nv * K, n = nc + (net ? NODES * 3 : size ? 2 : 0), A = new Float64Array(n * n), b = new Float64Array(n), idx = new Int32Array(K + 81), J = new Float64Array(K + 81); let sum = 0, all = 0;
  V.forEach((v, q) => {
    const M = matrix(v.cam), MM = KEYS.map((k, i) => matrix({ ...v.cam, [k]: v.cam[k] + STEP[i] })); let e = 0, c = 0, u = 0;
    for (let [x, y, z, nx, ny, s] of lines(v.cam, mesh, W, H)) {
      const w = M[8] * x + M[9] * y + M[10] * z + M[11], px = (M[0] * x + M[1] * y + M[2] * z + M[3]) / w * W, py = (M[4] * x + M[5] * y + M[6] * z + M[7]) / w * W; if (outside(v, px, py, W, H)) continue; c++; let d, g; if (v.S && s > 1) { const o = rim(v, W, px, py); if (!o) continue; [d, nx, ny] = o; g = 1.6 / (1 + (d / (W * .03)) ** 2) * (y < .12 ? .3 : 1); } else { const o = hit(v.G, W, H, px, py, nx, ny, R); if (!o) continue; d = o[0]; g = s * o[1] / (1 + (d / (R * .35)) ** 2) * (y < .12 ? .4 : 1) * (v.S ? .45 : 1); } u++; e += g * Math.abs(d); let m = K;
      for (let k = 0; k < K; k++) { const N = MM[k], t = N[8] * x + N[9] * y + N[10] * z + N[11]; idx[k] = q * K + k; J[k] = (((N[0] * x + N[1] * y + N[2] * z + N[3]) / t * W - px) * nx + ((N[4] * x + N[5] * y + N[6] * z + N[7]) / t * W - py) * ny) / STEP[k]; }
      const ax = (net || size) && [0, 1, 2].map((i) => ((M[i] * W - px * M[8 + i]) * nx + (M[4 + i] * W - py * M[8 + i]) * ny) / w); if (size && !net) { idx[m] = nc; J[m++] = ax[1] * y; idx[m] = nc + 1; J[m++] = ax[2] * z; }
      if (net) { around(box, x, y, z, (k, t, side) => { for (let i = 0; i < 3; i++) { idx[m] = nc + k * 3 + i; J[m++] = ax[i] * t * (i === 2 ? side : 1); } }); }
      for (let i = 0; i < m; i++) { const r = g * J[i], I = idx[i] * n; if (!r) continue; b[idx[i]] += r * d; for (let j = 0; j < m; j++) A[I + idx[j]] += r * J[j]; }
    } v.hits = u / Math.max(1, c); v.err = e / Math.max(1, u); sum += v.err; all += v.hits;
    // people hold the phone level at chest height, and all pictures come from one phone
    const hold = lam * (v.S ? 8 : 1), // a shape that is only alike must not twist the cameras instead of itself
       p = (k, r, sig) => { const i = q * K + k, w = (k === 5 || k === 2 || k === 6 ? hold : lam) / sig ** 2; A[i * n + i] += w; b[i] += w * r; }; p(5, -v.cam.roll, .04 / 6); p(2, h0 - v.cam.h, .25 / 6); p(6, (v.f0 || f0) - v.cam.f, .05 / 8); p(0, 0, .2); p(1, 0, .5); p(3, 0, .1); p(4, 0, .1);
  });
  if (net) {
    const pull = (l, w) => { let r = 0; for (const [i, k] of l) r -= net[i] * k; for (const [i, k] of l) { b[nc + i] += w * k * r; for (const [j, t] of l) A[(nc + i) * n + nc + j] += w * k * t; } }, at = (x, y, z, c) => (z * NY + y) * NX * 3 + x * 3 + c, stiff = 6e4 / soft, keep = 1.2e3 / soft, k = nv / 7;
    for (let z = 0; z < HALF; z++) for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) for (let c = 0; c < 3; c++) { const i = at(x, y, z, c); pull([[i, 1]], (c === 1 && y === 0 ? 2e5 : keep) * k); if (x > 0 && x < NX - 1) pull([[at(x - 1, y, z, c), 1], [i, -2], [at(x + 1, y, z, c), 1]], stiff * k); if (y > 0 && y < NY - 1) pull([[at(x, y - 1, z, c), 1], [i, -2], [at(x, y + 1, z, c), 1]], stiff * k); if (z < HALF - 1) pull([[i, 1], [at(x, y, z + 1, c), -1]], stiff * .3 * k); }
  }
  if (size && !net) for (const i of [nc, nc + 1]) A[i * n + i] += 200 * lam;
  const x = solveSPD(A, b, n); V.forEach((v, q) => { KEYS.forEach((k, j) => { v.cam[k] += clamp(x[q * K + j], -1, 1); }); }); if (net) for (let i = 0; i < net.length; i++) net[i] = clamp(net[i] + clamp(x[nc + i], -.06, .06), -.4, .4);
  return { err: sum / nv, hits: all / nv, mesh: net ? bend(base, net, box) : size ? stretch(mesh, Math.exp(clamp(x[nc], -.08, .08)), Math.exp(clamp(x[nc + 1], -.08, .08))) : mesh };
}

/** How well the lines of the model sit on lines of the picture, 0..1. A picture in its place gets about .6, one that slipped less than .5. */
export function rate(v, mesh, W, H, tight = 2.2) { let e = 0, k = 0; const M = matrix(v.cam), L = lines(v.cam, mesh, W, H, 700); let s = 0, n = 0; for (const [x, y, z, nx, ny, q] of L) { const w = M[8] * x + M[9] * y + M[10] * z + M[11], px = (M[0] * x + M[1] * y + M[2] * z + M[3]) / w * W, py = (M[4] * x + M[5] * y + M[6] * z + M[7]) / w * W; if (outside(v, px, py, W, H)) continue; if (v.S && q > 1) { const o = rim(v, W, px, py), t = W * .011; k++; if (o) e += Math.exp(-o[0] * o[0] / 2 / t / t); } n += q; const h = hit(v.G, W, H, px, py, nx, ny, 7); if (h) s += q * h[1] * Math.exp(-h[0] * h[0] / 2 / tight / tight); } const r = n ? s / n * (L.length > 150 ? 1 : .5) : 0; return v.S && k ? r * .4 + .6 * .75 * e / k : r; }

export function shadow(cam, m, W, H, win) { const { T } = draw(matrix(cam), m.p, m.i, W, H), o = new Uint8Array(W * H); for (let i = 0; i < o.length; i++) o[i] = T[i] >= 0 ? 1 : 0; if (win) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < win[0] * W || x > win[2] * W || y < win[1] * H || y > win[3] * H) o[y * W + x] = 0; return o; }
const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { const x = a[k] > 0, y = b[k] > 0; if (x && y) i++; if (x || y) u++; } return i / Math.max(1, u); };
const reach = (m, W, H) => { const c = new Float64Array(W), r = new Float64Array(H); let n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x] > 0) { c[x]++; r[y]++; n++; } const q = (a, p) => { let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (s >= n * p) return i / W; } return (a.length - 1) / W; }; return { l: q(c, .03), r: q(c, .97), t: q(r, .03), n }; };
const resize = (m, W, H, w, h) => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = m[((y * H / h) | 0) * W + ((x * W / w) | 0)] > 0 ? 1 : 0; return o; };

/** Tries one picture from many sides. The rough cut-out says about where the car is, the lines decide. @returns the best places first */
export function place(v, lod, mesh, W, H, bearings, { f = .75, h = 1.45, sizes = [1, .92, 1.09], keep = 6 } = {}) {
  const asp = H / W, w2 = 128, h2 = Math.round(w2 * asp), lo = resize(v.m, v.mw, v.mh, w2, h2), E = reach(lo, w2, h2), res = [], out = [];
  for (const a of bearings) { let cam = { a, d: 4.3, h, yaw: 0, pitch: .15, roll: 0, f, asp }; for (let k = 0; k < 6; k++) { const s = reach(shadow(cam, lod, w2, h2, v.win), w2, h2); if (s.n < 20) break; const z = clamp(((s.r - s.l) / (E.r - E.l)), .8, 1.3); cam = { ...cam, d: clamp(cam.d + (z - 1) * cam.d * .8, 2.4, 10), yaw: cam.yaw - ((E.l + E.r) - (s.l + s.r)) / 2 / f, pitch: cam.pitch - (E.t - s.t) / f }; } for (const z of sizes) { const c = { ...cam, d: cam.d * z }; res.push({ cam: c, s: iou(shadow(c, lod, w2, h2, v.win), lo) }); } }
  res.sort((x, y) => y.s - x.s); for (const t of res.slice(0, keep)) { const cam = settle(v, t.cam, mesh, W, H, [[14, 6], [8, 5], [5, 3]], { lam: 3, f0: f }), e = rate({ ...v, cam }, mesh, W, H); out.push({ cam, e, s: e + iou(shadow(cam, lod, w2, h2, v.win), lo) * .6 }); } return out.sort((x, y) => y.s - x.s);
}
/** Tries one picture from where the same person stood for the others: same height, about as far, phone held alike. Needs no cut-out, so a bad one cannot mislead it. @returns starting places, best first */
function alike(v, mesh, asp, { a, d, h, f, pitch }) {
  const w = asp <= 1 ? 256 : 192, H = Math.round(w * asp), one = { G: slope(v.A, w, H, 2), win: v.win }, l = [];
  for (let i = -2; i <= 2; i++) for (let y = -4; y <= 4; y++) for (const p of [-.09, -.045, 0, .045, .09]) for (const z of [.86, 1, 1.16]) { const cam = { a: a + i * 8 * DEG, d: d * z, h, yaw: y * .045, pitch: pitch + p, roll: 0, f, asp }; l.push({ cam, e: rate({ ...one, cam }, mesh, w, H, 3.5) }); }
  // the right place is among the better ones but seldom first: each gets a short go before it is judged
  l.sort((x, y) => y.e - x.e); const o = []; for (const x of l) { if (o.every((q) => Math.abs(q.cam.a - x.cam.a) + Math.abs(q.cam.yaw - x.cam.yaw) + Math.abs(q.cam.pitch - x.cam.pitch) + Math.abs(q.cam.d / x.cam.d - 1) > .06)) o.push(x); if (o.length > 35) break; }
  one.G = slope(v.A, w, H, 1.6); for (const x of o) { x.cam = settle(one, { ...x.cam }, mesh, w, H, [[14, 6], [7, 4]], { lam: .3, f0: f, h0: h }); x.e = rate({ ...one, cam: x.cam }, mesh, w, H); } return o.sort((x, y) => y.e - x.e).slice(0, 5);
}
const settle = (v, cam, mesh, W, H, plan, o) => { const one = { G: v.G, win: v.win, cam: { ...cam } }; for (const [R, n] of plan) for (let k = 0; k < n; k++) step([one], mesh, W, H, R, o); return one.cam; };

/** How unlike a person with a phone: tilted, from another height, with another lens than the other pictures. Counts against a place that fits about as well as another. */
const odd = (c, h, f) => 6 * c.roll ** 2 + .02 * ((c.h - h) / .3) ** 2 + .02 * (Math.log(c.f / f) / .25) ** 2;

/**
 * @param V [{ px, W, H, m, mw, mh, at, turn, win, f0? }] pictures with a rough cut-out `m` and about where they were taken from (radians, and how far that may be off)
 * @param base { p, i, c, lod, wheels?, w? } the smooth model, nose to +x, in metres
 * @param o.soft how much the pictures may bend it: 1 for the very same model, more for one that is only alike
 */
export function align(V, first, { asp, soft = 1, outline, tick = () => {} }) {
  const wide = asp <= 1 ? 256 : 192, W = wide, H = Math.round(W * asp), W2 = W * 2, H2 = H * 2, f0 = asp <= 1 ? .75 : 1, lod = (m) => ({ p: m.p, i: first.lod || first.i }), net = flat(); let mesh = first;
  V.forEach((v) => { v.A = small(v.px, v.W, v.H, W, H); v.B = small(v.px, v.W, v.H, W2, H2); }); const look = (big, s) => V.forEach((v) => { v.G = big ? slope(v.B, W2, H2, s) : slope(v.A, W, H, s); });
  const round = (big, R, n, o) => { for (let k = 0; k < n; k++) mesh = step(V, mesh, big ? W2 : W, big ? H2 : H, R, { f0, ...o }).mesh; };
  look(false, 1.6); V.forEach((v, i) => { tick(i / V.length * .5); const n = Math.max(1, Math.round(v.turn / (6 * DEG))); v.cam = place(v, lod(mesh), mesh, W, H, [...Array(2 * n + 1)].map((_, k) => v.at + (k - n) * 6 * DEG), { f: f0 })[0].cam; });
  round(false, 14, 8, { lam: .5, size: true }); look(true, 1.5); round(true, 14, 7, { lam: .3, size: true }); round(true, 8, 4, { lam: .3, size: true }); if (outline) { outline(V, mesh, .06); round(true, 12, 8, { lam: .3, size: true }); outline(V, mesh, .04); round(true, 10, 5, { lam: .3, size: true }); } tick(.6);
  // the proportions are known now. A picture whose lines sit clearly worse than the others has slipped: look for it again, further around
  look(true, 1.3); let r = V.map((v) => rate(v, mesh, W2, H2)); const m = med(r), h = med(V.map((v) => v.cam.h)), F = med(V.map((v) => v.cam.f));
  V.forEach((v, i) => {
    if (r[i] > m * .9) return; let best = { e: r[i] - odd(v.cam, h, F) + .01 }; const try1 = (cam, plan) => { const c = settle(v, cam, mesh, W2, H2, plan, { lam: .3, f0: cam.f }), e = rate({ ...v, cam: c }, mesh, W2, H2) - odd(c, h, F); if (e > best.e) best = { e, cam: c }; }, far = [[24, 5], [14, 5], [8, 4]], say = (t) => tick(.6 + .25 * (i + t) / V.length);
    // first close by, in case only the corner is off; then all over again with the size and the lens that are known by now. A frame out of a film is cut tighter than a photograph
    for (const a of [-14, -7, 0, 7]) { say((a + 14) / 40); for (const f of [F, F * .86]) try1({ ...v.cam, a: v.cam.a + a * DEG, f, h, d: v.cam.d * (1 + f / v.cam.f) / 2 }, far); if (best.e > m * .97) break; }
    if (best.e < m * .93) { const ok = V.filter((_, k) => r[k] > m * .9), o = { h: med(ok.map((q) => q.cam.h)), d: med(ok.map((q) => q.cam.d)), pitch: med(ok.map((q) => q.cam.pitch)) }; for (const f of v.win ? [F * 1.16, F] : [F]) { say(f > F ? .5 : .75); for (const x of alike(v, mesh, asp, { ...o, a: v.at, f })) { try1(x.cam, far.slice(1)); if (best.e > m * .97) break; } if (best.e > m * .93) break; } }
    if (best.cam) { v.cam = best.cam; if (v.win) v.f0 = best.cam.f; }
  });
  tick(.85); if (outline) outline(V, mesh, .035); round(true, 12, 5, { lam: .3, size: true }); look(true, 1.2); round(true, 7, 5, { lam: .2, size: true });
  const base = mesh, box = netBox(bounds(base)); round(true, 9, 4, { lam: .2, net, box, base, soft }); round(true, 6, 5, { lam: .2, net, box, base, soft }); tick(.92);
  // last look at each picture that still sits worse than most: a little nearer or further around, a little longer or shorter a lens
  r = V.map((v) => rate(v, mesh, W2, H2)); const m2 = med(r), h2 = med(V.map((v) => v.cam.h)), F2 = med(V.map((v) => v.cam.f)); let moved = false; V.forEach((v, i) => { const strange = odd(v.cam, h2, F2); if (r[i] - strange > m2 * .96) return; let best = r[i] - strange + .004; const was = strange > .02 ? { ...v.cam, h: h2, roll: v.cam.roll * .3, f: Math.sqrt(v.cam.f * F2) } : v.cam; for (const a of [-5, -2.5, 0, 2.5, 5]) for (const z of [.9, 1, 1.1]) { const f = was.f * z, c = settle(v, { ...was, a: was.a + a * DEG, f, d: was.d * (1 + z) / 2 }, mesh, W2, H2, [[14, 4], [8, 4], [5, 3]], { lam: .08, f0: f }), e = rate({ ...v, cam: c }, mesh, W2, H2) - odd(c, h2, F2); if (e > best) { best = e; v.cam = c; moved = true; v.f0 = c.f; } } if (best < m2 * .94) for (const x of alike(v, mesh, asp, { a: v.at, h: h2, d: med(V.map((q) => q.cam.d)), pitch: med(V.map((q) => q.cam.pitch)), f: v.win ? v.cam.f : F2 }).slice(0, 3)) { const c = settle(v, x.cam, mesh, W2, H2, [[14, 5], [8, 4], [5, 3]], { lam: .1, f0: x.cam.f }), e = rate({ ...v, cam: c }, mesh, W2, H2) - odd(c, h2, F2); if (e > best) { best = e; v.cam = c; moved = true; v.f0 = c.f; } } });
  if (moved) round(true, 6, 5, { lam: .1, net, box, base, soft }); r = V.map((v) => rate(v, mesh, W2, H2)); tick(1); V.forEach((v, i) => { v.rate = r[i]; delete v.A; delete v.B; delete v.G; }); return { mesh, rates: r };
}
