// The whole way from loose phone pictures to a car: put in order, cut out roughly, lay a smooth model over them, bend it softly. Runs in a worker; also in Node for the tests.
import { features, cut, paintOf, spot, lift } from './cut.js';
import { edges, land, worth, refine, template, matrix, raster, signed, overlap, clamp, TAU } from './fit.js';
import { align, shadow } from './align.js';
import { normals, bounds } from './geo.js';

export const NAMES = ['trek', 's7', 'x5', 'city', 'gt', 'van'], MIN = 6;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), med = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; }, mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1);

const shrink = (px, W, H, w, h) => { const o = new Uint8ClampedArray(w * h * 4), kx = W / w, ky = H / h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const x0 = (x * kx) | 0, x1 = Math.max(x0 + 1, Math.min(W, Math.round((x + 1) * kx))), y0 = (y * ky) | 0, y1 = Math.max(y0 + 1, Math.min(H, Math.round((y + 1) * ky))); let r = 0, g = 0, b = 0, n = 0; for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const i = (v * W + u) * 4; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; } const i = (y * w + x) * 4; o[i] = r / n; o[i + 1] = g / n; o[i + 2] = b / n; o[i + 3] = 255; } return o; };
const grow = (m, w, h, W, H) => { const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = m[Math.min(h - 1, (y * h / H) | 0) * w + Math.min(w - 1, (x * w / W) | 0)]; return o; };

/**
 * @param pics [{ px: RGBA bytes, W, H, win?: [x0, y0, x1, y1] the part of the frame that is really picture, 0..1, a?: bearing in radians if known, sure?: how far that may be off }] in walking order, about 512 wide
 * @param skin the smooth model to start from ({ p, i, c, lod, w?, wheels? }): the very same model of car, or one of our own that is alike
 * @param o.exact it is the very same model, so it hardly needs to bend
 * @param o.first  which picture shows the front, if a person said so
 * @param o.marks  corrections by hand, one array per picture (o.mw wide): 1 = car, -1 = not
 */
export function solve(pics, shapes, skin, { exact, first, length, marks = [], mw = 256, tick = () => {} } = {}) {
  const N = pics.length, big = pics[0]; if (N < MIN) throw new Error('few'); if (pics.some((p) => p.W !== big.W || p.H !== big.H)) throw new Error('size'); if (length) skin = sized(skin, length);
  // small pictures find the way, larger ones line it up
  const asp = big.H / big.W, W = 160 * (asp > 1 ? .8 : 1), H = Math.round(W * asp), f = asp < 1 ? .80 : .80 * 4 / 3, one = [1, 1, 1], V = pics.map((p, i) => { tick('look', i / N); const X = features(shrink(p.px, p.W, p.H, W, H), W, H); return { px: p.px, W: p.W, H: p.H, X, E: edges(X, W, H), a: p.a, sure: p.sure, hand: marks[i] && grow(marks[i], mw, Math.round(mw * asp), W, H), win: p.win }; }); spot(V, W, H).forEach((m, i) => { V[i].spot = m; });
  const T = { skin: { p: skin.p, i: skin.lod } }; for (const n of ['trek', 's7', 'x5', 'van']) T[n] = template(shapes, n); for (const n in T) T[n].b = bounds(T[n]); const mesh = T.skin, known = V.every((v) => v.a !== undefined), base = (n, a) => ({ a, d: startAt(T[n], f), h: 1.5, yaw: 0, pitch: .12, roll: 0, f });

  // 1. which way round is every picture?
  let order = V.map((v) => v.a);
  if (!known) {
    // one lap, starting anywhere and going either way, in steps that need not be even: people skip a side that stands against a wall. One table of picture x side answers all of them.
    const B = 24, use = ['skin', 'trek', 's7', 'x5', 'van'], tail = lamps(V), all = V.map(() => new Float64Array(B)); use.forEach((n, q) => V.forEach((v, i) => { tick('kind', (q + i / N) / use.length); for (let b = 0; b < B; b++) all[i][b] += (land(v, T[n], W, H, base(n, b / B * TAU), one, { step: .032, span: [.76, .88, 1, 1.15] }).s - Math.cos(b / B * TAU) * tail[i]) * (n === 'skin' ? 2 : 1); }));
    // what one rough shape mistakes, the others do not: only the true walk looks right to all of them
    order = walk(all.map((t) => [...t].map((x) => x / (use.length + 1))), first).order;
  }
  V.forEach((v, i) => { v.at = order[i]; v.turn = v.sure ?? (known ? .14 : .28); }); const stiff = known ? 3 : 1.2;

  // 2. a rough cut-out of every picture
  const outlineOf = (v) => raster(matrix(v.cam), mesh, W, H, new Uint8Array(W * H)); V.forEach((v, i) => { tick('cut', i / N * .6); const t = v.turn; v.cam = land(v, mesh, W, H, base('skin', v.at), one, { turn: [-t, -t / 2, 0, t / 2, t], hold: .06 / t }).cam; });
  const D = med(V.map((v) => v.cam.d)), P = med(V.map((v) => v.cam.pitch)); // people keep their distance, so one picture far off from the rest was matched to something else
  V.forEach((v) => { if (Math.abs(Math.log(v.cam.d / D)) > .16 || Math.abs(v.cam.pitch - P) > .10) { const c = land(v, mesh, W, H, { ...base('skin', v.at), d: D, pitch: P }, one, { span: [.92, 1, 1.08], turn: [-.12, 0, .12], hold: .5 }), was = worth(v, mesh, v.cam, one, W, H); if (c.s > was - .08) v.cam = c.cam; } v.prior = signed(outlineOf(v), W, H); });
  const paint = paintOf(V, W * .04); V.forEach((v) => { v.m = cut(v.X, W, H, { prior: v.prior, slack: W * .032, paint, marks: v.hand }); v.mw = W; v.mh = H; v.cam = refine(v.cam, mesh, v.m, W, H, { turn: v.turn, a0: v.at, prior: stiff, D, rounds: 3 }).cam; }); aim(V, mesh, one, W, H);

  // 3. the lines of the model onto the lines of the pictures. A model that is only alike has its lamps and windows elsewhere: there the outline of the car, cut out of the picture, leads
  const oW = 256 * (asp > 1 ? .75 : 1), oH = Math.round(oW * asp), outline = (V, mesh, slack) => { for (const v of V) { v.X2 ??= features(shrink(v.px, v.W, v.H, oW, oH), oW, oH); v.p2 = signed(shadow(v.cam, mesh, oW, oH, v.win), oW, oH); } const P = paintOf(V.map((v) => ({ X: v.X2, prior: v.p2 })), oW * .04); V.forEach((v, i) => { v.S = { D: signed(lift(cut(v.X2, oW, oH, { prior: v.p2, slack: oW * slack, paint: P, marks: marks[i] }), v.X2, oW, oH), oW, oH), w: oW, h: oH }; }); };
  V.forEach((v) => { v.turn = Math.max(.2, v.turn); }); const r = align(V, skin, { asp, soft: exact ? .25 : 4, outline: exact ? null : outline, tick: (t) => tick('shape', t) }), body = { p: r.mesh.p, i: skin.i, c: skin.c }, size = bounds(body), w = 256 * (asp > 1 ? .75 : 1), h = Math.round(w * asp); body.n = soften(body, normals(body));
  // a picture whose lines do not meet those of the car would paint it wrong: it is named, and left out while enough others remain
  const m = med(r.rates), bad = V.map((v) => v.rate < Math.max(.36, m * .84));
  // with a general shape the outline decides, and among trees and houses it is hard to find. Two looks that know nothing of each other, the first one without any model, then have to agree
  if (!exact) V.forEach((v, i) => { const m = shadow(v.cam, r.mesh, W, H, v.win), see = same(m, v.spot); v.busy = see < .8 && clutter(v.X, m, W, H) > .22; if (v.busy && see < .66) bad[i] = true; }); V.forEach((v, i) => { v.m = shadow(v.cam, r.mesh, w, h, v.win); v.off = bad[i]; v.q = clamp((v.rate - .34) / .20, 0, 1); }); const use = V.filter((v) => !v.off).length >= 5 ? V.filter((v) => !v.off) : V;
  // the model never meets the real outline to the dot: near the edge the picture itself says where the car ends, so no tree gets onto the roof
  const P2 = paintOf(use.map((v) => { v.X2 = features(shrink(v.px, v.W, v.H, w, h), w, h); return { X: v.X2, m: v.m, prior: signed(v.m, w, h) }; }), w * .03); V.forEach((v, i) => { if (!v.X2) return; const c = cut(v.X2, w, h, { prior: signed(v.m, w, h), slack: w * .014, paint: P2, marks: marks[i] }); if (!exact) lift(c, v.X2, w, h); let a = 0, b = 0; for (let k = 0; k < c.length; k++) if (v.m[k]) { a++; if (c[k]) b++; else c[k] = 0; } else c[k] = 0; v.keep = b > a * .88 ? c : v.m; v.X2 = null; });
  // the pictures come first and in the order given; borrowed sides follow and carry `twin`
  const views = V.map((v, i) => ({ shot: i, cam: v.cam, mask: v.m, keep: v.keep || v.m, q: v.q, rate: v.rate, off: v.off, busy: !!v.busy, skip: !use.includes(v) })), lent = twins(use, w, h).map((t) => { const i = V.indexOf(use[t.twin]); return { ...t, twin: i, shot: i }; });
  return { body, views: [...views, ...lent], quality: mean(V.map((v) => (v.off ? 0 : 1))), size: size.map((x) => +x.toFixed(3)), W: w, H: h };
}
const same = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return i / (u || 1); };
/** How much is going on right around the car: the share of dots there with an edge. A plain wall and floor give .04, a carport full of things .5 */
const clutter = (X, m, W, H) => { const D = signed(m, W, H); let n = 0, k = 0; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (D[i] > -W * .02 || D[i] < -W * .15) continue; let d = 0; for (let c = 0; c < 3; c++) d += (X[(i + 1) * 5 + c] - X[(i - 1) * 5 + c]) ** 2 + (X[(i + W) * 5 + c] - X[(i - W) * 5 + c]) ** 2; n++; if (d > .5) k++; } return n ? k / n : 0; };
const sized = (s, l) => { const b = bounds(s), k = l / (b[3] - b[0]); return Math.abs(k - 1) < .002 ? s : { ...s, p: s.p.map((x) => x * k), wheels: s.wheels?.map((q) => q.map((x) => x * k)) }; };
/** Which way a panel faces decides which picture it is painted from. Ribs of a grille must not each pick another one. */
function soften({ p, i }, n, rounds = 5) { let a = Float32Array.from(n); for (let r = 0; r < rounds; r++) { const o = Float32Array.from(a); for (let k = 0; k < i.length; k += 3) for (let c = 0; c < 3; c++) { const s = a[i[k] * 3 + c] + a[i[k + 1] * 3 + c] + a[i[k + 2] * 3 + c]; o[i[k] * 3 + c] += s; o[i[k + 1] * 3 + c] += s; o[i[k + 2] * 3 + c] += s; } for (let k = 0; k < o.length; k += 3) { const l = Math.hypot(o[k], o[k + 1], o[k + 2]) || 1; o[k] /= l; o[k + 1] /= l; o[k + 2] /= l; } a = o; } return a; }

/** Outlines hardly tell a nose from a tail, but only the tail carries red lamps. How much more red than the other pictures, -1..1 times what that is worth. On a red car all pictures are alike and nothing is said. */
function lamps(V) {
  const r = V.map((v) => { let n = 0, k = 0; const X = v.X; for (let i = 0; i < v.spot.length; i++) if (v.spot[i]) { n++; if (X[i * 5 + 1] > 2.4 && X[i * 5 + 1] > X[i * 5 + 2] * .9) k++; } return n ? k / n : 0; }), m = mean(r); const far = Math.max(.004, (Math.max(...r) - m) * .8); return r.map((x) => clamp((x - m) / far, -1, 1) * (m > .12 ? 0 : .10));
}

/**
 * The likeliest walk around the car: every picture further along than the one before, back at the start after exactly one lap.
 * tab[picture][side] says how well each side fits. Uneven steps cost a little, so even ones win when the pictures do not say otherwise.
 */
export function walk(tab, first) {
  const N = tab.length, B = tab[0].length, K = 3, L = B * K, fine = tab.map((t) => [...Array(L)].map((_, k) => { const x = k / K, u = x | 0, c = x - u; return t[u] * (1 - c) + t[(u + 1) % B] * c; })), even = L / N, top = Math.min(L - N + 1, Math.round(L * .56)), cost = [...Array(top + 1)].map((_, d) => .10 * Math.log(Math.max(d, .5) / even) ** 2), at = (first || 0) % N; let best = null;
  for (const way of [1, -1]) for (let o = 0; o < L; o++) {
    if (first !== undefined && o > 1.4 * K && o < L - 1.4 * K) continue; let now = new Float64Array(L + 1).fill(-1e9); now[0] = fine[at][o]; const from = [];
    for (let i = 1; i < N; i++) { const next = new Float64Array(L + 1).fill(-1e9), f = new Int16Array(L + 1), t = fine[(at + i) % N]; for (let c = i; c < L; c++) { let m = -1e9, w = 0; for (let d = 1; d <= top && d <= c; d++) { const v = now[c - d] - cost[d]; if (v > m) { m = v; w = c - d; } } next[c] = m + t[(((o + way * c) % L) + L) % L]; f[c] = w; } from.push(f); now = next; }
    let e = -1e9, c = 0; for (let k = N - 1; k < L; k++) { const d = L - k; if (d > top) continue; const v = now[k] - cost[d]; if (v > e) { e = v; c = k; } } if (best && e <= best.s) continue;
    const order = new Array(N); for (let i = N - 1; i > 0; i--) { order[(at + i) % N] = (o + way * c) / L * TAU; c = from[i - 1][c]; } order[at] = o / L * TAU; best = { s: e, order };
  }
  return { s: best.s / N, order: best.order };
}

/**
 * Sides nobody photographed borrow the picture of the other side, turned round like in a mirror: cars are the same left and right. Marked as such, so that nobody takes it for a picture of that side.
 */
export function twins(V, W, H, { gap = 58, near = 28 } = {}) {
  const deg = (a) => ((a * 360 / TAU) % 360 + 360) % 360, off = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180), have = V.map((v) => deg(v.cam.a)), out = [];
  while (out.length < 8) {
    let best = null; V.forEach((v, i) => { const m = deg(-v.cam.a), l = Math.min(...have.map((h) => off(h, m))); if (l < near || (best && l <= best.l)) return; const up = Math.min(...have.map((h) => (h - m + 360) % 360)), dn = Math.min(...have.map((h) => (m - h + 360) % 360)); if (up + dn >= gap) best = { l, i, m }; }); if (!best) break; have.push(best.m);
    const v = V[best.i], mask = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = v.m[y * W + W - 1 - x]; out.push({ cam: { ...v.cam, a: -v.cam.a, yaw: -v.cam.yaw, roll: -(v.cam.roll || 0), z: -(v.cam.z || 0) }, mask, q: v.q, same: null, twin: best.i });
  }
  return out;
}

/** Where a person stands so that the whole car fits the picture. */
function startAt(t, f) { return clamp((t.b[3] - t.b[0]) * f / .74 + .9, 4.2, 9); }

/** Whoever started the walk pointed at the front by eye. The rough shape knows better where straight ahead is, so all bearings turn together. */
function aim(V, mesh, s, W, H) {
  for (let r = 0; r < 2; r++) { const D = med(V.map((v) => v.cam.d)), l = V.map((v) => refine(v.cam, mesh, v.m, W, H, { turn: .12, prior: .2, s, D, rounds: 3 }).cam), t = med(l.map((c, i) => wrap(c.a - V[i].at))); if (Math.abs(t) > .4) return; V.forEach((v, i) => { v.at += t; v.cam = l[i]; }); if (Math.abs(t) < .02) return; }
}
