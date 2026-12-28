// Finds the car in a picture. No download and no server: colours seen in the car and around it are learned from the picture itself,
// and what a car looks like from that side (or what the other pictures already agreed on) settles the doubtful parts.
import { signed } from './geo.js';

/** RGBA bytes -> five numbers per pixel: lightness, two colour axes, and the position */
export function features(px, W, H) {
  const n = W * H, o = new Float32Array(n * 5), lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; } const f = (t) => (t > .008856 ? Math.cbrt(t) : 7.787 * t + .13793);
  for (let i = 0; i < n; i++) { const r = lin[px[i * 4]], g = lin[px[i * 4 + 1]], b = lin[px[i * 4 + 2]], x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); o[i * 5] = (116 * y - 16) / 14; o[i * 5 + 1] = (x - y) * 500 / 7; o[i * 5 + 2] = (y - z) * 200 / 7; o[i * 5 + 3] = (i % W) / W * 7; o[i * 5 + 4] = ((i / W) | 0) / W * 7; }
  return o;
}

/** A handful of colour (and place) clouds that describe a set of pixels. D = 5 looks at colour and place, D = 3 at colour only. */
function clouds(X, pick, K, D = 5, seed = 1, laps = 6) {
  const n = pick.length, C = new Float64Array(K * D), V = new Float64Array(K * D).fill(1), A = new Float64Array(K).fill(1 / K), R = () => (seed = (seed * 16807) % 2147483647) / 2147483647; if (n < K * 4) return null;
  const d0 = new Float64Array(n).fill(1e9); let at = pick[(R() * n) | 0]; for (let k = 0; k < K; k++) { for (let c = 0; c < D; c++) C[k * D + c] = X[at * 5 + c]; let s = 0; for (let i = 0; i < n; i++) { let d = 0; for (let c = 0; c < D; c++) { const e = X[pick[i] * 5 + c] - C[k * D + c]; d += e * e; } if (d < d0[i]) d0[i] = d; s += d0[i]; } let q = R() * s, i = 0; while (i < n - 1 && (q -= d0[i]) > 0) i++; at = pick[i]; }
  const L = new Float64Array(K), S = new Float64Array(K), M = new Float64Array(K * D), Q = new Float64Array(K * D), lg = new Float64Array(K), I = new Float64Array(K * D), ready = () => { for (let k = 0; k < K; k++) { lg[k] = Math.log(A[k] + 1e-9); for (let c = 0; c < D; c++) { lg[k] -= .5 * Math.log(V[k * D + c]); I[k * D + c] = .5 / V[k * D + c]; } } };
  const at1 = (o) => { let top = -1e9; for (let k = 0, w = 0; k < K; k++) { let e = lg[k]; for (let c = 0; c < D; c++, w++) { const q = X[o + c] - C[w]; e -= q * q * I[w]; } L[k] = e; if (e > top) top = e; } return top; };
  for (let it = 0; it < laps; it++) {
    S.fill(0); M.fill(0); Q.fill(0); ready();
    for (let i = 0; i < n; i++) { const o = pick[i] * 5, top = at1(o); let s = 0; for (let k = 0; k < K; k++) s += L[k] = L[k] < top - 12 ? 0 : Math.exp(L[k] - top); for (let k = 0; k < K; k++) { const w = L[k] / s; if (w < 1e-4) continue; S[k] += w; for (let c = 0; c < D; c++) { const x = X[o + c]; M[k * D + c] += w * x; Q[k * D + c] += w * x * x; } } }
    for (let k = 0; k < K; k++) { A[k] = S[k] / n; if (S[k] < 2) continue; for (let c = 0; c < D; c++) { const m = M[k * D + c] / S[k]; C[k * D + c] = m; V[k * D + c] = Math.max(c < 3 ? .03 : .12, Q[k * D + c] / S[k] - m * m); } }
  }
  ready(); const same = D === 3 ? -1.77 : 0; // so that both kinds can be compared
  return { X, bind(Y) { this.X = X = Y; return this; }, at(o) { const top = at1(o); let s = 0; for (let k = 0; k < K; k++) if (L[k] > top - 12) s += Math.exp(L[k] - top); return top + Math.log(s) + same; } };
}
/** Colours of the car and of everything around it, learned from the safe parts of every picture together. */
export function paintOf(list, slack) {
  const take = (test, total) => { const Y = [], per = Math.ceil(total / list.length); for (const { X, prior } of list) { const l = []; for (let i = 0; i < prior.length; i++) if (test(prior[i])) l.push(i); const st = Math.max(1, l.length / per); for (let k = 0; k < l.length; k += st) { const o = l[k | 0] * 5; Y.push(X[o], X[o + 1], X[o + 2], 0, 0); } } const n = Y.length / 5; return n > 200 ? clouds(new Float32Array(Y), Array.from({ length: n }, (_, i) => i), 10, 3, 3, 7) : null; };
  return { car: take((d) => d > slack, 5200), rest: take((d) => d < -slack * 1.5 && d > -slack * 9, 6000) };
}

/** Best outline for the given evidence (positive = car): the shortest border that follows real edges in the picture. Solved as a smooth problem, always reaches the best answer. */
function border(U, X, W, H, len, rounds) {
  const n = W * H, gx = new Float32Array(n), gy = new Float32Array(n); let mean = 0; const diff = (i, j) => { let d = 0; for (let c = 0; c < 3; c++) { const e = X[i * 5 + c] - X[j * 5 + c]; d += e * e; } return d; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; gx[i] = x < W - 1 ? diff(i, i + 1) : 0; gy[i] = y < H - 1 ? diff(i, i + W) : 0; mean += gx[i] + gy[i]; } mean = mean / (2 * n) + 1e-6; for (let i = 0; i < n; i++) { gx[i] = len * (.08 + .92 * Math.exp(-gx[i] / (2 * mean))); gy[i] = len * (.08 + .92 * Math.exp(-gy[i] / (2 * mean))); }
  const x = new Float32Array(n), q = new Float32Array(n), px = new Float32Array(n), py = new Float32Array(n), T = .35; for (let i = 0; i < n; i++) q[i] = x[i] = U[i] > 0 ? 1 : 0;
  for (let r = 0; r < rounds; r++) {
    for (let y = 0, i = 0; y < H; y++) for (let u = 0; u < W; u++, i++) { if (u < W - 1) { const a = px[i] + T * (q[i + 1] - q[i]), g = gx[i]; px[i] = a > g ? g : a < -g ? -g : a; } if (y < H - 1) { const b = py[i] + T * (q[i + W] - q[i]), h = gy[i]; py[i] = b > h ? h : b < -h ? -h : b; } }
    for (let y = 0, i = 0; y < H; y++) for (let u = 0; u < W; u++, i++) { const d = px[i] - (u ? px[i - 1] : 0) + py[i] - (y ? py[i - W] : 0); let v = x[i] + T * (d + U[i]); v = v < 0 ? 0 : v > 1 ? 1 : v; q[i] = 2 * v - x[i]; x[i] = v; }
  }
  return x;
}

/** largest piece only, holes filled */
export function tidy(m, W, H) {
  const n = W * H, id = new Int32Array(n), st = new Int32Array(n), walk = (on, rim) => { id.fill(0); let c = 0, best = 0, bs = 0; const keep = new Uint8Array(n + 1); for (let i = 0; i < n; i++) { if (id[i] || (m[i] > 0) !== on) continue; c++; let k = 0, s = 0, edge = false; st[k++] = i; id[i] = c; while (k) { const a = st[--k], x = a % W; s++; if (x === 0 || x === W - 1 || a < W || a >= n - W) edge = true; if (x > 0 && !id[a - 1] && (m[a - 1] > 0) === on) { id[a - 1] = c; st[k++] = a - 1; } if (x < W - 1 && !id[a + 1] && (m[a + 1] > 0) === on) { id[a + 1] = c; st[k++] = a + 1; } if (a >= W && !id[a - W] && (m[a - W] > 0) === on) { id[a - W] = c; st[k++] = a - W; } if (a < n - W && !id[a + W] && (m[a + W] > 0) === on) { id[a + W] = c; st[k++] = a + W; } } if (s > bs) { bs = s; best = c; } if (rim && edge) keep[c] = 1; } return { best, keep }; };
  const a = walk(true); for (let i = 0; i < n; i++) if (m[i] > 0 && id[i] !== a.best) m[i] = 0; const b = walk(false, true); for (let i = 0; i < n; i++) if (!(m[i] > 0) && !b.keep[id[i]]) m[i] = 1; return m;
}

/**
 * @param prior signed distance in pixels to the expected outline (positive inside)
 * @param slack how far the expected outline may be wrong, in pixels
 * @param paint colours of the car from all pictures (paintOf)
 * @param marks what a person painted by hand: 1 = car, -1 = not
 */
export function cut(X, W, H, { prior, slack = W * .05, len = 2.2, paint, marks, laps = 110 } = {}) {
  const n = W * H, U = new Float32Array(n), m = new Uint8Array(n), a = [], b = [], q = slack * 1.5, far = slack * 3; let na = 0, nb = 0; for (let i = 0; i < n; i++) if (prior[i] > slack) na++; else if (prior[i] < -q) nb++;
  // learn only from what is safely inside or outside, so a loose first guess cannot teach the ground to be car
  const sa = Math.max(1, na / 2600), sb = Math.max(1, nb / 3600); let ka = 0, kb = 0; for (let i = 0; i < n; i++) { if (prior[i] > slack) { if (ka >= a.length * sa) a.push(i); ka++; } else if (prior[i] < -q) { if (kb >= b.length * sb) b.push(i); kb++; } }
  const f = clouds(X, a, 6, 5, 11), g = clouds(X, b, 9, 5, 5), p = paint?.car?.bind(X), r = paint?.rest?.bind(X); if (!g || (!f && !p)) { for (let i = 0; i < n; i++) m[i] = prior[i] > 0 ? 1 : 0; return m; }
  for (let i = 0; i < n; i++) { if (marks?.[i]) { U[i] = marks[i] * 40; continue; } const d = prior[i]; if (d < -far) { U[i] = -40; continue; } if (d > far) { U[i] = 6; continue; } const in5 = f ? f.at(i * 5) : -50, in3 = p ? p.at(i * 5) : -50, c = (Math.max(in5, in3) - Math.max(g.at(i * 5), r ? r.at(i * 5) : -50)) * .5; U[i] = Math.max(-4.5, Math.min(4.5, c)) + Math.max(-5, Math.min(5, d / slack * 2.4)); }
  const x = border(U, X, W, H, len, laps); for (let i = 0; i < n; i++) m[i] = x[i] > .5 ? 1 : 0; return tidy(m, W, H);
}
/**
 * The strip of floor right under a car is in shade and looks more like car than like floor, so the cut-out hangs a little too low.
 * From the lowest dot of every column up: as long as the colour only fades it is floor, the first hard step is the tyre or the sill. No hard step near by: nothing is changed.
 */
export function lift(m, X, W, H) {
  const max = Math.round(W * .06), up = new Int16Array(W), low = new Int16Array(W).fill(-1), step = (a, b) => { let d = 0; for (let c = 0; c < 3; c++) { const e = X[a * 5 + c] - X[b * 5 + c]; d += e * e; } return Math.sqrt(d); };
  for (let x = 0; x < W; x++) { let y = H - 1; while (y >= 0 && !m[y * W + x]) y--; low[x] = y; if (y < H * .3 || y > H - 4) continue; let best = 1, at = 0; for (let k = 0; k <= max && y - k > 2; k++) { const i = (y - k) * W + x, d = step(i + W, i - W), falls = X[(i + W) * 5] - X[(i - W) * 5]; if (falls > .6 && d > best) { best = d; at = k; } else if (at && k > at + 3) break; } up[x] = at; }
  // one column alone may be wrong, its neighbours say so
  for (let x = 0; x < W; x++) { if (low[x] < 0) continue; const l = []; for (let u = Math.max(0, x - 3); u <= Math.min(W - 1, x + 3); u++) if (low[u] >= 0) l.push(low[u] - up[u]); l.sort((a, b) => a - b); const to = Math.max(low[x] - max, l[l.length >> 1]); if (up[x]) for (let y = low[x]; y > to; y--) m[y * W + x] = 0; } return m;
}

/**
 * First look at pictures nobody knows anything about yet. People put the car in the middle, so what the middle is made of is car and what the rim is made of is not;
 * both are learned again from the answer a few times. Then all pictures put together what they took for car: the car is in every one of them, the house behind it only in some.
 * Finds the car in a full carport, where its edges are weaker than those of the roof behind it.
 * @param list [{ X, hand? }], all W x H. Gives one outline per picture.
 */
export function spot(list, W, H) {
  const Q = { alone: 2, together: 5, mix: .8 };
  const n = W * H, tall = H > W ? .7 : 1, mid = H > W ? .5 : .53, P = new Float32Array(n), rule = new Int8Array(n), egg = new Uint8Array(n); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const u = (x + .5) / W - .5, v = (y + .5) / H - mid, d = Math.hypot(u / .42, v / (.27 * tall)); egg[i] = d < 1 ? 1 : 0; P[i] = Math.max(-2, Math.min(1, (1 - d) * 2)) * 2; rule[i] = Math.hypot(u / .2, v / (.12 * tall)) < 1 ? 1 : y < H * .12 || y > H * .95 || (Math.abs(u) > .47 && Math.abs(v) > .12) ? -1 : 0; }
  const S = list.map(({ X, hand }) => ({ X, m: egg.slice(), hard: hand ? rule.map((r, i) => hand[i] || r) : rule }));
  const lap = (s, r, all) => {
    const { X, m, hard } = s, a = [], b = []; for (let i = 0; i < n; i++) (hard[i] ? hard[i] > 0 : m[i]) ? a.push(i) : b.push(i); if (a.length < n * .03 || b.length < n * .08) return; const f = clouds(X, a, 5, 3, 11 + r, 5), g = clouds(X, b, 10, 3, 5 + r, 5); if (!f || !g) return; all?.bind(X);
    const U = new Float32Array(n); for (let i = 0; i < n; i++) { const own = f.at(i * 5); U[i] = hard[i] ? hard[i] * 30 : Math.max(-6, Math.min(6, ((all ? own * (1 - Q.mix) + all.at(i * 5) * Q.mix : own) - g.at(i * 5)) * .7)) + P[i]; } const x = border(U, X, W, H, 4, 90); for (let i = 0; i < n; i++) m[i] = x[i] > .5 ? 1 : 0; tidy(m, W, H);
  };
  for (let r = 0; r < Q.alone; r++) S.forEach((s) => lap(s, r));
  for (let r = 0; r < Q.together && S.length > 2; r++) {
    const Y = [], per = 6000 / S.length; for (const { X, m } of S) { const l = []; for (let i = 0; i < n; i++) if (m[i]) l.push(i); const st = Math.max(1, l.length / per); for (let k = 0; k < l.length; k += st) { const o = l[k | 0] * 5; Y.push(X[o], X[o + 1], X[o + 2], 0, 0); } } const N = Y.length / 5, all = N > 200 ? clouds(new Float32Array(Y), Array.from({ length: N }, (_, i) => i), 8, 3, 3, 7) : null; if (!all) break; S.forEach((s) => lap(s, 3 + r, all));
  }
  return S.map((s) => s.m);
}
export { signed };
