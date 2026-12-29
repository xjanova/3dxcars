// The car somebody should see on the phone's screen while walking around it: a line drawing of a real 3D shape, as large and as high as the scanner expects.
import { matrix, bounds, stance } from './geo.js';
import { draw } from './align.js';

const D2R = Math.PI / 180, F = .8; // a phone's normal lens, in picture widths

/**
 * Where to stand for one picture. Close to the circle the scanner starts its search from, so the car fills the picture but never touches its edges, and a little closer at the nose and tail where a car is narrow.
 * @returns { cam, away: metres to the nearest part of the car, d: metres to its middle }
 */
export function stand(b, deg, asp = .75) {
  const a = deg * D2R, s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a)), d = stance(b[3] - b[0], F) * (.80 + .08 * s), h = 1.45;
  return { d, away: d - Math.min((b[3] - b[0]) / 2 / Math.max(c, .01), (b[5] - b[2]) / 2 / Math.max(s, .01)), cam: { a, d, h, x: (b[0] + b[3]) / 2, yaw: 0, pitch: Math.atan2(h - b[4] * .54, d), roll: 0, f: F, asp } };
}

/** Without the fins and pipes under the floor: they only hide where the wheels meet the ground. */
function tidy(m) {
  m.clean = true; m.c ??= new Float32Array(m.p.length); if (!m.wheels) return m.i; const o = [], P = (k, c) => m.p[k * 3 + c];
  for (let t = 0; t < m.i.length; t += 3) { const l = [m.i[t], m.i[t + 1], m.i[t + 2]]; if (!l.some((k) => m.w[k])) { const top = Math.max(...l.map((k) => P(k, 1))), z = l.map((k) => P(k, 2)); if (top < .2 || (top < .5 && Math.max(...z.map(Math.abs)) < .66 && Math.max(...z) - Math.min(...z) < .012)) continue; } o.push(...l); } return new Uint32Array(o);
}
/** drops inner lines too short to mean anything */
function crumbs(L, W, H, least) { const seen = new Uint8Array(L.length), q = []; for (let i = 0; i < L.length; i++) { if (L[i] !== 1 || seen[i]) continue; q.length = 0; q.push(i); seen[i] = 1; for (let k = 0; k < q.length; k++) { const c = q[k]; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const j = c + v * W + u; if (j >= 0 && j < L.length && L[j] === 1 && !seen[j]) { seen[j] = 1; q.push(j); } } } if (q.length < least) for (const j of q) L[j] = 0; } }

/** Lines of a shape seen by cam. 2 = where the car ends, 1 = glass, lamps, wheels and gaps inside it, 0 = nothing. */
export function lines(m, cam, W, H) {
  const { Z, T } = draw(matrix({ ...cam, asp: H / W }), m.p, m.i = m.clean ? m.i : tidy(m), W, H), L = new Uint8Array(W * H), n = m.i.length / 3, N = new Float32Array(n * 3), C = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) { const [a, b, c] = [m.i[t * 3] * 3, m.i[t * 3 + 1] * 3, m.i[t * 3 + 2] * 3], u = [0, 1, 2].map((k) => m.p[b + k] - m.p[a + k]), v = [0, 1, 2].map((k) => m.p[c + k] - m.p[a + k]), q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...q) || 1; for (let k = 0; k < 3; k++) { N[t * 3 + k] = q[k] / l; C[t * 3 + k] = (m.c[a + k] + m.c[b + k] + m.c[c + k]) / 3; } }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, t = T[i]; if (t < 0) continue; let k = 0; for (const j of [i + 1, i + W, i - 1, i - W]) { const o = T[j]; if (o < 0) { k = 2; break; } if (o === t || k) continue; const dz = Z[j] - Z[i]; if (dz > .1 && dz > Z[i] * .02) { k = 1; continue; } const d = Math.abs(C[t] - C[o]) + Math.abs(C[t + 1] - C[o + 1]) + Math.abs(C[t + 2] - C[o + 2]); if (j > i && d > .55) k = 1; else if (j > i && N[t] * N[o] + N[t + 1] * N[o + 1] + N[t + 2] * N[o + 2] < .35) k = 1; } L[i] = k;
  } crumbs(L, W, H, W / 24); return L;
}

/** Draws it: gold on a dark rim, so it shows on a white car in the sun and on a black one in the shade. */
export function ghost(canvas, m, deg) {
  const W = canvas.width, H = canvas.height, L = lines(m, stand(m.b ??= bounds(m), deg, H / W).cam, W, H), g = canvas.getContext('2d'), out = new ImageData(W, H), a = out.data, R = Math.max(1, Math.round(W / 420)), put = (x, y, r, rgb, al) => { for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { if (u * u + v * v > r * r + 1) continue; const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = (Y * W + X) * 4; if (a[i + 3] >= al && !(rgb[0] > a[i])) continue; a[i] = rgb[0]; a[i + 1] = rgb[1]; a[i + 2] = rgb[2]; a[i + 3] = al; } };
  for (const [want, r, rgb, al] of [[1, R, [16, 9, 40], 90], [2, R * 2 + 1, [16, 9, 40], 150], [1, R >> 1, [255, 226, 160], 185], [2, R, [255, 206, 92], 255]]) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (L[y * W + x] === want) put(x, y, r, rgb, al); g.putImageData(out, 0, 0);
}

