// Wraps the car in its own photographs: one sheet with every picture cropped to the car, evenly bright, nothing of the background left.
import { inflate } from './inflate.js';
import { matrix, eye, bounds } from './geo.js';
import { draw } from './align.js';

const canvas = (w, h) => new OffscreenCanvas(w, h);

/** Where each picture lands on the sheet, and the numbers the shader needs to find a point of the car in it. */
export function plan(body, views, asp, max = 4096) {
  const p = body.p, B = views.map((v) => { const M = matrix(v.cam); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let k = 0; k < p.length; k += 9) { const w = M[8] * p[k] + M[9] * p[k + 1] + M[10] * p[k + 2] + M[11], x = (M[0] * p[k] + M[1] * p[k + 1] + M[2] * p[k + 2] + M[3]) / w, y = (M[4] * p[k] + M[5] * p[k + 1] + M[6] * p[k + 2] + M[7]) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } const px = (x1 - x0) * .03, py = (y1 - y0) * .04; return { M, r: [Math.max(0, x0 - px), Math.max(0, y0 - py), Math.min(1, x1 + px), Math.min(asp, y1 + py)] }; });
  const n = views.length, cols = n <= 8 ? 4 : n <= 15 ? 5 : 6, rows = Math.ceil(n / cols), wide = Math.max(...B.map((b) => b.r[2] - b.r[0])), tall = Math.max(...B.map((b) => b.r[3] - b.r[1])), cw = Math.min(800, Math.floor(max / cols)) & ~3, ch = Math.min(Math.floor(max / rows), Math.round(cw * tall / wide)) & ~3;
  return { cols, rows, cw, ch, cells: B.map((b, i) => { const [x0, y0, x1, y1] = b.r, e = 1.5, ox = (i % cols) * cw, oy = Math.floor(i / cols) * ch, sx = (cw - 2 * e) / (x1 - x0) / (cols * cw), sy = (ch - 2 * e) / (y1 - y0) / (rows * ch), tx = (ox + e) / (cols * cw) - x0 * sx, ty = (oy + e) / (rows * ch) - y0 * sy, M = b.M, m = []; for (let k = 0; k < 4; k++) m.push(M[k] * sx + M[8 + k] * tx); for (let k = 0; k < 4; k++) m.push(M[4 + k] * sy + M[8 + k] * ty); for (let k = 0; k < 4; k++) m.push(M[8 + k]); return { m, t: views[i].twin !== undefined, c: eye(views[i].cam), src: b.r, x: ox, y: oy, b: [ox / (cols * cw), oy / (rows * ch), (ox + cw) / (cols * cw), (oy + ch) / (rows * ch)] }; }) };
}

/** Spreads the car's edge colours over everything that is not car, so no street shows at the outline. */
function bleed(d, w, h) {
  const L = []; let a = new Float32Array(w * h * 4); for (let i = 0; i < w * h; i++) { const k = d[i * 4 + 3] / 255; a[i * 4] = d[i * 4] * k; a[i * 4 + 1] = d[i * 4 + 1] * k; a[i * 4 + 2] = d[i * 4 + 2] * k; a[i * 4 + 3] = k; } L.push([a, w, h]);
  while (w > 1 || h > 1) { const [q, W, H] = L[L.length - 1], nw = (W + 1) >> 1, nh = (H + 1) >> 1, o = new Float32Array(nw * nh * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, j = ((y >> 1) * nw + (x >> 1)) * 4; for (let c = 0; c < 4; c++) o[j + c] += q[i + c]; } for (let i = 0; i < nw * nh; i++) { const s = o[i * 4 + 3]; if (s > 1) for (let c = 0; c < 4; c++) o[i * 4 + c] /= s; } L.push([o, nw, nh]); w = nw; h = nh; }
  for (let l = L.length - 2; l >= 0; l--) { const [q, W, H] = L[l], [o, nw, nh] = L[l + 1]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, k = 1 - Math.min(1, q[i + 3]); if (k <= 0) continue; const X = x >> 1, Y = y >> 1, X2 = Math.max(0, Math.min(nw - 1, X + (x & 1 ? 1 : -1))), Y2 = Math.max(0, Math.min(nh - 1, Y + (y & 1 ? 1 : -1))), a = (Y * nw + X) * 4, b = (Y * nw + X2) * 4, e = (Y2 * nw + X) * 4, f = (Y2 * nw + X2) * 4; for (let c = 0; c < 4; c++) q[i + c] += k * (o[a + c] * .5625 + (o[b + c] + o[e + c]) * .1875 + o[f + c] * .0625); } }
  const q = L[0][0]; for (let i = 0; i < d.length; i += 4) { const s = q[i + 3] || 1; d[i] = q[i] / s; d[i + 1] = q[i + 1] / s; d[i + 2] = q[i + 2] / s; d[i + 3] = 255; } return d;
}

/** every dot that has only car within `r` around it */
function inner(a, w, h, r) {
  const m = new Uint8Array(w * h), o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0, n = 0; x < w; x++) { n = a[y * w + x] ? n + 1 : 0; if (n > 2 * r) m[y * w + x - r] = 1; } for (let x = 0; x < w; x++) for (let y = 0, n = 0; y < h; y++) { n = m[y * w + x] ? n + 1 : 0; if (n > 2 * r) o[(y - r) * w + x] = 1; } return o;
}
/** The car as this picture sees it: `on` = 255 where the picture shows car and nothing else, a few dots inside the outline, and how far away it is. Something as thin as an aerial is never hit exactly and would get the colour of the trees behind it, so it is left out. */
function seenBy(body, m, sw, sh, c, cw, ch, keep, W, H, turn) {
  const M = new Float64Array(12); for (let k = 0; k < 4; k++) { M[k] = (m[k] * sw - m[8 + k] * c.x) / cw; M[4 + k] = (m[4 + k] * sh - m[8 + k] * c.y) / cw; M[8 + k] = m[8 + k]; } const { Z, T } = draw(M, body.p, body.i, cw, ch), R = Math.max(2, Math.round(cw * .008)), F = R * 3, a = new Uint8Array(cw * ch), [x0, y0, x1, y1] = c.src, at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : keep[y * W + x]);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { if (T[y * cw + x] < 0) continue; const u = x0 + (x - 1) / (cw - 3) * (x1 - x0), X = (turn ? 1 - u : u) * W - .5, Y = (y0 + (y - 1) / (ch - 3) * (y1 - y0)) * W - .5, i = Math.floor(X), j = Math.floor(Y), s = X - i, t = Y - j; if ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t > .5) a[y * cw + x] = 1; }
  const on = inner(a, cw, ch, R), thick = inner(inner(a, cw, ch, F).map((x) => 1 - x), cw, ch, F);
  for (let k = 0; k < on.length; k++) on[k] = on[k] && !thick[k] ? 255 : 0;
  // car on the model, but further from anything this picture is sure of: nothing to be had here, another picture or the plain paint takes over
  const none = inner(on.map((x) => (x ? 0 : 1)), cw, ch, R * 3); return { on, Z, none };
}
const DEEP = 4; // the depth of a picture is kept at a quarter of its size

/** How bright the road is around the car, log. */
function ground(im, mask, W, H) { const c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), l = []; g.drawImage(im, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data; for (let y = (H * .72) | 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const i = y * W + x; if (!mask[i]) l.push(d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11); } l.sort((a, b) => a - b); return l.length > 40 ? Math.log(8 + l[(l.length * .6) | 0]) : 4.5; }

/**
 * @param shots pictures (anything drawImage takes), same order as the views
 * @returns { sheet: OffscreenCanvas, cols, rows, cells, colors }
 */
export function wrapCar(body, all, shots, W, H, { max, tick = () => {} } = {}) {
  const views = all.filter((v) => !v.skip), asp = H / W, L = plan(body, views, asp, max), { cw, ch } = L, sheet = canvas(L.cols * cw, L.rows * ch), g = sheet.getContext('2d'), one = canvas(cw, ch), q = one.getContext('2d', { willReadFrequently: true }), dw = cw / DEEP, dh = Math.ceil(ch / DEEP), deep = { w: L.cols * dw, h: L.rows * dh, d: new Uint8Array(L.cols * dw * L.rows * dh).fill(255), z: [] }, n = body.p.length / 3, seen = views.map(() => new Float32Array(n)), P = body.p, N = body.n, lum = views.map(() => new Float32Array(n)), sum = new Float32Array(n * 4), rgb = [], floor = [];
  views.forEach((v, i) => {
    tick(i / views.length); const c = L.cells[i], [x0, y0, x1, y1] = c.src, turn = v.twin !== undefined, im = shots[v.shot], iw = im.width || im.videoWidth, { on, Z, none } = seenBy(body, c.m, sheet.width, sheet.height, c, cw, ch, all[v.shot].keep || all[v.shot].mask, W, H, turn); let near = 1e9, far = 0; for (const z of Z) if (z < 1e8) { if (z < near) near = z; if (z > far) far = z; } deep.z.push([near, far]);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) { const k = Math.min(ch - 1, y * DEEP + DEEP / 2) * cw + x * DEEP + DEEP / 2, z = Z[k]; deep.d[(c.y / ch * dh + y) * deep.w + c.x / DEEP + x] = z > 1e8 ? 255 : none[k] ? 0 : Math.round((z - near) / (far - near || 1) * 254); }
    q.globalCompositeOperation = 'copy'; q.imageSmoothingQuality = 'high'; const s = iw, put = (img, k) => q.drawImage(img, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, 1.5, 1.5, cw - 3, ch - 3); if (turn) { q.save(); q.translate(cw, 0); q.scale(-1, 1); q.drawImage(im, (1 - x1) * s, y0 * s, (x1 - x0) * s, (y1 - y0) * s, 1.5, 1.5, cw - 3, ch - 3); q.restore(); } else put(im, s); floor.push(ground(im, all[v.shot].mask, W, H)); const d = q.getImageData(0, 0, cw, ch), D = d.data; for (let k = 3; k < D.length; k += 4) D[k] = on[k >> 2]; bleed(D, cw, ch); rgb.push(d);
    // what this picture knows about every corner of the car
    const M = c.m, sw = sheet.width, sh = sheet.height; for (let k = 0; k < n; k++) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], ex = c.c[0] - x, ey = c.c[1] - y, ez = c.c[2] - z, f = (N[k * 3] * ex + N[k * 3 + 1] * ey + N[k * 3 + 2] * ez) / Math.hypot(ex, ey, ez); if (f < .05) continue; const w = M[8] * x + M[9] * y + M[10] * z + M[11], u = Math.round((M[0] * x + M[1] * y + M[2] * z + M[3]) / w * sw - c.x), t = Math.round((M[4] * x + M[5] * y + M[6] * z + M[7]) / w * sh - c.y); if (u < 0 || t < 0 || u >= cw || t >= ch || !on[t * cw + u] || w > Z[t * cw + u] + .05) continue; const o = (t * cw + u) * 4; seen[i][k] = f; lum[i][k] = Math.log(8 + D[o] * .3 + D[o + 1] * .59 + D[o + 2] * .11); }
  });
  // phones change their exposure while walking. Shiny paint also changes as you walk, so only what both the car and the road agree on is corrected.
  const V = views.length, round = views.map((v, i) => [Math.atan2(Math.sin(v.cam.a), Math.cos(v.cam.a)), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), lap = (f) => { const st = round.map((i, k) => f(i, round[(k + 1) % V])), off = st.reduce((a, b) => a + b, 0) / V, G = [0]; for (let k = 1; k < V; k++) G.push(G[k - 1] + st[k - 1] - off); const mid = G.reduce((a, b) => a + b, 0) / V, o = []; round.forEach((i, k) => { o[i] = G[k] - mid; }); return o; };
  const car = lap((i, j) => { const r = []; for (let k = 0; k < n; k += 2) if (seen[i][k] > .35 && seen[j][k] > .35) r.push(lum[j][k] - lum[i][k]); r.sort((a, b) => a - b); return r.length > 60 ? Math.max(-.5, Math.min(.5, r[r.length >> 1])) : 0; }), fm = [...floor].sort((a, b) => a - b)[V >> 1], gain = car.map((x, i) => { const y = floor[i] - fm; return x * y <= 0 ? 1 : Math.exp(-Math.sign(x) * Math.min(Math.abs(x), Math.abs(y), .45) * .9); });
  views.forEach((v, i) => { const D = rgb[i].data, c = L.cells[i], k0 = gain[i], M = c.m; if (Math.abs(k0 - 1) > .01) for (let k = 0; k < D.length; k++) if ((k & 3) !== 3) D[k] = D[k] * k0; g.putImageData(rgb[i], c.x, c.y); for (let k = 0; k < n; k++) { const f = seen[i][k] ** 2; if (!f) continue; const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], w = M[8] * x + M[9] * y + M[10] * z + M[11], u = Math.round((M[0] * x + M[1] * y + M[2] * z + M[3]) / w * sheet.width - c.x), t = Math.round((M[4] * x + M[5] * y + M[6] * z + M[7]) / w * sheet.height - c.y), o = (t * cw + u) * 4; if (u < 0 || t < 0 || u >= cw || t >= ch) continue; sum[k * 4] += D[o] * f; sum[k * 4 + 1] += D[o + 1] * f; sum[k * 4 + 2] += D[o + 2] * f; sum[k * 4 + 3] += f; } });
  // a person cannot see the roof from the ground: it gets the paint of the panels that lean the same way, and what is black on the model stays black
  const colors = new Uint8Array(n * 3), top = bounds(body)[4], side = []; for (let k = 0; k < n; k++) { const s = sum[k * 4 + 3], y = P[k * 3 + 1] / top; if (s > .1 && y > .36 && y < .62) side.push([sum[k * 4] / s, sum[k * 4 + 1] / s, sum[k * 4 + 2] / s]); } side.sort((a, b) => a[0] + a[1] * 2 + a[2] - b[0] - b[1] * 2 - b[2]); const mid = side.slice((side.length * .5) | 0, Math.ceil(side.length * .8)), paint = [0, 1, 2].map((c) => mid.length ? mid.reduce((a, x) => a + x[c], 0) / mid.length : 128);
  const C = body.c, dark = (k) => (C && Math.max(C[k * 3], C[k * 3 + 1], C[k * 3 + 2]) < .22) || P[k * 3 + 1] < top * .2 || (N[k * 3 + 1] < -.5 && P[k * 3 + 1] < top * .45);
  for (let k = 0; k < n; k++) { const s = sum[k * 4 + 3], w = Math.min(1, s / .12) * (N[k * 3 + 1] > .75 && P[k * 3 + 1] > top * .85 ? 0 : 1); for (let c = 0; c < 3; c++) colors[k * 3 + c] = (s > 1e-4 ? sum[k * 4 + c] / s : 0) * w + (dark(k) ? 22 : paint[c]) * (1 - w); }
  return { sheet, cols: L.cols, rows: L.rows, cells: L.cells.map((c, i) => ({ ...c, z: deep.z[i] })), deep, colors, gain, paint: paint.map(Math.round) };
}

/** Everything about the shape in one small file: a line of JSON, then the corners. Positions to a tenth of a millimetre. */
export async function pack(body, colors, cells, deep, extra = {}) {
  const b = bounds(body), n = body.p.length / 3, wide = n > 65535, head = new TextEncoder().encode(JSON.stringify({ v: 2, n, t: body.i.length, wide, deep: [deep.w, deep.h], box: b.map((x) => +x.toFixed(4)), views: cells?.map((c) => ({ m: c.m.map((x) => +x.toFixed(6)), c: c.c.map((x) => +x.toFixed(3)), b: c.b.map((x) => +x.toFixed(5)), z: c.z.map((x) => +x.toFixed(3)), ...(c.t && { t: 1 }) })), ...extra }));
  const pos = new Uint16Array(n * 3), nor = new Int8Array(n * 3), ix = wide ? new Uint32Array(body.i) : new Uint16Array(body.i); for (let k = 0; k < n * 3; k++) { const c = k % 3; pos[k] = Math.round((body.p[k] - b[c]) / (b[c + 3] - b[c] || 1) * 65535); nor[k] = Math.round((body.n?.[k] || 0) * 127); }
  const raw = new Blob([new Uint32Array([head.length]), head, pos, nor, colors || new Uint8Array(n * 3).fill(200), ix, deep.d]), z = new Response(raw.stream().pipeThrough(new CompressionStream('gzip'))); return new Blob(['3DX1', await z.arrayBuffer()], { type: 'application/octet-stream' });
}
export async function unpack(buffer) {
  if (new TextDecoder().decode(buffer.slice(0, 4)) !== '3DX1' || buffer.byteLength > 6e6) throw new Error('shape file'); const r = await inflate(buffer.slice(4)), hl = new Uint32Array(r.slice(0, 4))[0]; if (hl > 2e5) throw new Error('shape file'); const h = JSON.parse(new TextDecoder().decode(r.slice(4, 4 + hl))), { n, t, wide, box, deep: [dw, dh] = [] } = h;
  if (h.v !== 2 || !(n > 2 && n < 4e5) || !(t > 2 && t < 2e6) || !(dw > 0 && dw <= 2048 && dh > 0 && dh <= 2048) || r.byteLength !== 4 + hl + n * 12 + t * (wide ? 4 : 2) + dw * dh) throw new Error('shape file'); let o = 4 + hl; const cut = (T, len) => { const a = new T(r.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; return a; }, pos = cut(Uint16Array, n * 3), nor = cut(Int8Array, n * 3), col = cut(Uint8Array, n * 3), i = cut(wide ? Uint32Array : Uint16Array, t), d = cut(Uint8Array, dw * dh), p = new Float32Array(n * 3); for (let k = 0; k < n * 3; k++) { const c = k % 3; p[k] = box[c] + pos[k] / 65535 * (box[c + 3] - box[c]); } for (let k = 0; k < t; k++) if (i[k] >= n) throw new Error('shape file'); return { ...h, p, nor, col, i, deep: { w: dw, h: dh, d } };
}
