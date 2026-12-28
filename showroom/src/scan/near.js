// Pictures of the same thing from several distances: finds where a close one sits inside a wider one, so zooming in can go on with real detail.
// Points that look the same at any size and turn (scale-space blobs with gradient histograms), then the one mapping (move, turn, stretch) that most of them agree on. An engine bay is deep, so this tells where the close picture belongs, not where every edge lands.
import { apply } from '../photo/place.js';

const K = 3, TAU = Math.PI * 2, S0 = 1.6;

export function grey(px, W, H) { const o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = (px[i * 4] * .299 + px[i * 4 + 1] * .587 + px[i * 4 + 2] * .114) / 255; return o; }
function blur(a, w, h, s) {
  const r = Math.max(1, Math.ceil(s * 3)), k = new Float32Array(r + 1); let t = 0; for (let i = 0; i <= r; i++) { k[i] = Math.exp(-i * i / (2 * s * s)); t += i ? 2 * k[i] : k[i]; } for (let i = 0; i <= r; i++) k[i] /= t; const b = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const q = y * w; for (let x = 0; x < w; x++) { let v = a[q + x] * k[0]; for (let i = 1; i <= r; i++) v += k[i] * (a[q + (x < i ? 0 : x - i)] + a[q + (x + i >= w ? w - 1 : x + i)]); b[q + x] = v; } }
  for (let y = 0; y < h; y++) for (let i = 0; i <= r; i++) { const u = (y < i ? 0 : y - i) * w, d = (y + i >= h ? h - 1 : y + i) * w, q = y * w, m = k[i]; if (i) for (let x = 0; x < w; x++) o[q + x] += m * (b[u + x] + b[d + x]); else for (let x = 0; x < w; x++) o[q + x] += m * b[q + x]; } return o;
}

/** @returns { n, at: x y size turn per point, in pixels of this picture, d: 128 numbers per point } */
export function points(g, W, H, max = 2200) {
  const found = []; let base = blur(g, W, H, Math.sqrt(S0 * S0 - .25)), w = W, h = H;
  for (let o = 0; o < 6 && Math.min(w, h) >= 28; o++) {
    const G = [base], D = [], k = 2 ** (1 / K); for (let i = 1; i < K + 3; i++) G.push(blur(G[i - 1], w, h, S0 * k ** (i - 1) * Math.sqrt(k * k - 1))); for (let i = 0; i < K + 2; i++) { const d = new Float32Array(w * h), a = G[i], b = G[i + 1]; for (let j = 0; j < d.length; j++) d[j] = b[j] - a[j]; D.push(d); }
    const near = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
    for (let s = 1; s <= K; s++) { const d = D[s], a = D[s - 1], b = D[s + 1]; for (let y = 6; y < h - 6; y++) for (let x = 6; x < w - 6; x++) {
      const i = y * w + x, v = d[i]; if (v < .005 && v > -.005) continue; let ok = true; if (v > 0) { if (v <= a[i] || v <= b[i]) continue; for (const q of near) if (v <= d[i + q] || v <= a[i + q] || v <= b[i + q]) { ok = false; break; } } else { if (v >= a[i] || v >= b[i]) continue; for (const q of near) if (v >= d[i + q] || v >= a[i + q] || v >= b[i + q]) { ok = false; break; } } if (!ok) continue;
      const dx = (d[i + 1] - d[i - 1]) / 2, dy = (d[i + w] - d[i - w]) / 2, xx = d[i + 1] + d[i - 1] - 2 * v, yy = d[i + w] + d[i - w] - 2 * v, xy = (d[i + w + 1] - d[i + w - 1] - d[i - w + 1] + d[i - w - 1]) / 4, det = xx * yy - xy * xy, tr = xx + yy; if (det <= 0 || tr * tr * 10 >= 121 * det) continue; // on a line, not a corner
      const ox = -(yy * dx - xy * dy) / det, oy = -(xx * dy - xy * dx) / det; if (Math.abs(ox) > .8 || Math.abs(oy) > .8) continue; const ds = (b[i] - a[i]) / 2, ss = b[i] + a[i] - 2 * v, os = ss ? Math.max(-.5, Math.min(.5, -ds / ss)) : 0, c = Math.abs(v + (dx * ox + dy * oy + ds * os) / 2); if (c < .009) continue;
      found.push({ o, G: G[s], w, h, x: x + ox, y: y + oy, s: S0 * k ** (s + os), c });
    } }
    const a = G[K], nw = w >> 1, nh = h >> 1, b = new Float32Array(nw * nh); for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) b[y * nw + x] = a[y * 2 * w + x * 2]; base = b; w = nw; h = nh;
  }
  // spread over the picture: the strongest of every tile first, so one busy corner does not take all places
  const T = 8, tile = new Map(); found.sort((a, b) => b.c - a.c); for (const p of found) { const q = 2 ** p.o, t = Math.floor(p.x * q / W * T) * T + Math.floor(p.y * q / H * T), l = tile.get(t) || tile.set(t, []).get(t); l.push(p); } const pick = []; for (let i = 0; pick.length < max && i < found.length; i++) { let any = false; for (const l of tile.values()) if (l[i]) { pick.push(l[i]); any = true; } if (!any) break; }
  const at = [], d = []; for (const p of pick.slice(0, max)) for (const t of turns(p)) { const q = 2 ** p.o; at.push(p.x * q, p.y * q, p.s * q, t); d.push(describe(p, t)); } const D = new Uint8Array(d.length * 128); d.forEach((v, i) => D.set(v, i * 128)); return { n: d.length, at: Float32Array.from(at), d: D };
}
function turns(p) {
  const { G, w, h } = p, n = 36, H = new Float32Array(n), s = 1.5 * p.s, r = Math.round(3 * s), X = Math.round(p.x), Y = Math.round(p.y); for (let j = -r; j <= r; j++) { const y = Y + j; if (y < 1 || y >= h - 1) continue; for (let i = -r; i <= r; i++) { const x = X + i; if (x < 1 || x >= w - 1) continue; const q = y * w + x, gx = G[q + 1] - G[q - 1], gy = G[q + w] - G[q - w]; H[Math.floor((Math.atan2(gy, gx) / TAU + 1) * n) % n] += Math.hypot(gx, gy) * Math.exp(-(i * i + j * j) / (2 * s * s)); } }
  for (let k = 0; k < 2; k++) { const c = H.slice(); for (let i = 0; i < n; i++) H[i] = (c[(i + n - 1) % n] + 2 * c[i] + c[(i + 1) % n]) / 4; } const m = Math.max(...H), o = []; for (let i = 0; i < n; i++) { const a = H[(i + n - 1) % n], b = H[i], c = H[(i + 1) % n]; if (b > a && b >= c && b > .8 * m) o.push((i + .5 + .5 * (a - c) / (a - 2 * b + c)) / n * TAU); } return o.slice(0, 2);
}
function describe(p, t) {
  const { G, w, h } = p, B = new Float32Array(6 * 6 * 8), m = 3 * p.s, r = Math.min(Math.round(m * 3.54), Math.hypot(w, h) | 0), c = Math.cos(t) / m, s = Math.sin(t) / m, X = Math.round(p.x), Y = Math.round(p.y);
  for (let j = -r; j <= r; j++) { const y = Y + j; if (y < 1 || y >= h - 1) continue; for (let i = -r; i <= r; i++) { const x = X + i; if (x < 1 || x >= w - 1) continue; const u = i * c + j * s, v = -i * s + j * c, a = u + 1.5, b = v + 1.5; if (a <= -1 || a >= 4 || b <= -1 || b >= 4) continue; const q = y * w + x, gx = G[q + 1] - G[q - 1], gy = G[q + w] - G[q - w], g = Math.hypot(gx, gy) * Math.exp(-(u * u + v * v) / 8), e = (((Math.atan2(gy, gx) - t) / TAU + 2) % 1) * 8, a0 = Math.floor(a), b0 = Math.floor(b), e0 = Math.floor(e), fa = a - a0, fb = b - b0, fe = e - e0; for (let I = 0; I < 2; I++) for (let J = 0; J < 2; J++) for (let L = 0; L < 2; L++) B[((b0 + 1 + J) * 6 + a0 + 1 + I) * 8 + (e0 + L) % 8] += g * (I ? fa : 1 - fa) * (J ? fb : 1 - fb) * (L ? fe : 1 - fe); } }
  const o = new Float32Array(128); for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) for (let e = 0; e < 8; e++) o[(b * 4 + a) * 8 + e] = B[((b + 1) * 6 + a + 1) * 8 + e]; for (let k = 0; k < 2; k++) { let n = 0; for (const v of o) n += v * v; n = Math.sqrt(n) || 1; for (let i = 0; i < 128; i++) o[i] = k ? o[i] / n : Math.min(.2, o[i] / n); } return Uint8Array.from(o, (v) => Math.min(255, v * 512));
}

/** pairs [i in b, j in a] that are clearly each other's best */
function pairs(a, b, ratio = .8) {
  const o = [], R = ratio * ratio, best = new Int32Array(a.n).fill(1 << 30), who = new Int32Array(a.n).fill(-1); for (let i = 0; i < b.n; i++) { let m = 1 << 30, s = 1 << 30, j = -1; const q = i * 128; for (let k = 0; k < a.n; k++) { const p = k * 128; let d = 0; for (let e = 0; e < 128; e += 16) { for (let f = e; f < e + 16; f++) { const v = a.d[p + f] - b.d[q + f]; d += v * v; } if (d >= s) break; } if (d < m) { s = m; m = d; j = k; } else if (d < s) s = d; } if (m < R * s && m < best[j]) { best[j] = m; who[j] = i; } } for (let j = 0; j < a.n; j++) if (who[j] >= 0) o.push([who[j], j]); return o;
}
function solve(M, n) { for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-12) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; } } return M.map((r, i) => r[n] / r[i]); }
function fit(P) { const M = [...Array(3)].map(() => new Float64Array(4)), N = [...Array(3)].map(() => new Float64Array(4)); for (const [x, y, u, v] of P) { const r = [x, y, 1]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { M[i][j] += r[i] * r[j]; N[i][j] += r[i] * r[j]; } M[i][3] += r[i] * u; N[i][3] += r[i] * v; } } const p = solve(M, 3), q = solve(N, 3); return p && q && [...p, ...q]; }

/**
 * Where b sits in a. Both: { p: points(), W, H }. Mapping runs in parts of the pictures: b (0..1, 0..1) -> a (0..1, 0..1).
 * @returns { h: 6 numbers, n: points that agree, area: how much of a it covers, gain: how many times closer } or null
 */
export function place(a, b, { min = 16 } = {}) {
  const l = pairs(a.p, b.p); if (l.length < min) return null; const A = a.p.at, B = b.p.at, asp = a.H / a.W, P = l.map(([i, j]) => [B[i * 4] / b.W, B[i * 4 + 1] / b.H, A[j * 4] / a.W, A[j * 4 + 1] / a.H * asp]), err = (h, p) => { const [u, v] = apply(h, p[0], p[1]); return Math.hypot(u - p[2], v - p[3]); };
  // one pair already tells place, size and turn: try each of them, count who agrees. Pictures of a car are taken upright, so a big turn is a false hit.
  let best = null, top = 0; l.forEach(([i, j], k) => { const s = A[j * 4 + 2] / B[i * 4 + 2] / a.W, t = A[j * 4 + 3] - B[i * 4 + 3], c = Math.cos(t) * s, q = Math.sin(t) * s, h = [c * b.W, -q * b.H, 0, q * b.W, c * b.H, 0]; if (Math.cos(t) < .6) return; const [x, y] = apply(h, P[k][0], P[k][1]); h[2] = P[k][2] - x; h[5] = P[k][3] - y; const lim = .035 + .05 * s * b.W; let n = 0; for (const p of P) { const e = err(h, p); if (e < lim) n += 1 - e / lim * .5; } if (n > top) { top = n; best = { h, lim }; } });
  if (!best) return null; let { h, lim } = best, inn = P.filter((p) => err(h, p) < lim); for (const e of [.05, .04, .035, .032, .03]) { if (inn.length < min * .8) return null; const q = fit(inn); if (!q) return null; h = q; inn = P.filter((p) => err(h, p) < e); } if (inn.length < min) return null;
  h = [h[0], h[1], h[2], h[3] / asp, h[4] / asp, h[5] / asp]; const area = h[0] * h[4] - h[1] * h[3], ax = h[0] * a.W / b.W, bx = h[1] * a.W / b.H, ay = h[3] * a.H / b.W, by = h[4] * a.H / b.H, S = Math.hypot(ax, bx, ay, by) ** 2, D = Math.abs(ax * by - bx * ay); if (area < .002 || S > 3.4 * D) return null; // squashed flat = nonsense
  const gain = Math.sqrt(1 / D), xs = inn.map((p) => p[0]), ys = inn.map((p) => p[1]), wide = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); if (wide < .06) return null; // all in one spot says nothing about the rest
  return { h: h.map((v) => +v.toFixed(5)), n: inn.length, of: l.length, area, gain };
}
