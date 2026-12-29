// Geometry for turning phone pictures of a car into a 3D shape. Plain numbers only, so it runs in a worker and in Node.
// Car space is the lot's: x to the front, y up, z to the car's right, metres, wheels on y = 0.
// Picture space: u and v counted in picture widths from the top left corner.
export const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Camera walking around the car. a: bearing (0 = in front, clockwise from above), d: metres from the centre, h: metres up, yaw/pitch/roll: where it points compared with straight at the car, f: focal length in picture widths, asp: height / width. */
export function matrix(c) {
  const ca = Math.cos(c.a), sa = Math.sin(c.a), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cr = Math.cos(c.roll || 0), sr = Math.sin(c.roll || 0);
  const ox = ca * c.d + (c.x || 0), oy = c.h, oz = sa * c.d + (c.z || 0);
  const F0 = [-ca, 0, -sa], R0 = [sa, 0, -ca], F1 = [F0[0] * cy + R0[0] * sy, 0, F0[2] * cy + R0[2] * sy], R1 = [R0[0] * cy - F0[0] * sy, 0, R0[2] * cy - F0[2] * sy];
  const F = [F1[0] * cp, -sp, F1[2] * cp], U1 = [F1[0] * sp, cp, F1[2] * sp], R = [0, 1, 2].map((i) => R1[i] * cr + U1[i] * sr), U = [0, 1, 2].map((i) => U1[i] * cr - R1[i] * sr);
  const M = new Float64Array(12), T = (v) => -(v[0] * ox + v[1] * oy + v[2] * oz), tr = T(R), tu = T(U), tf = T(F), v0 = c.asp / 2;
  for (let i = 0; i < 3; i++) { M[i] = c.f * R[i] + .5 * F[i]; M[4 + i] = -c.f * U[i] + v0 * F[i]; M[8 + i] = F[i]; } M[3] = c.f * tr + .5 * tf; M[7] = -c.f * tu + v0 * tf; M[11] = tf; return M;
}
/** Metres from the middle of a car this long to somebody who sees all of it from the side. The camera's outline asks for it, the scanner starts its search there. */
export const stance = (length, f) => clamp(length * f / .74 + .9, 4.2, 9);
export const eye = (c) => [Math.cos(c.a) * c.d + (c.x || 0), c.h, Math.sin(c.a) * c.d + (c.z || 0)];

/** Fills the outline of a mesh seen by M into out (W x H, one value per pixel). s stretches the mesh first. */
let buf = new Float32Array(0);
export function raster(M, mesh, W, H, out, val = 1, s = [1, 1, 1]) {
  const { p, i: I } = mesh, n = p.length / 3; if (buf.length < n * 2) buf = new Float32Array(n * 2); const q = buf;
  for (let k = 0; k < n; k++) { const x = p[k * 3] * s[0], y = p[k * 3 + 1] * s[1], z = p[k * 3 + 2] * s[2], w = M[8] * x + M[9] * y + M[10] * z + M[11]; if (w < .05) { q[k * 2] = NaN; continue; } q[k * 2] = (M[0] * x + M[1] * y + M[2] * z + M[3]) / w * W; q[k * 2 + 1] = (M[4] * x + M[5] * y + M[6] * z + M[7]) / w * W; }
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 2, b = I[t + 1] * 2, c = I[t + 2] * 2, ax = q[a], ay = q[a + 1], bx = q[b], by = q[b + 1], cx = q[c], cy = q[c + 1]; if (!(ax + bx + cx === ax + bx + cx)) continue;
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - .5));
    for (let y = y0; y <= y1; y++) {
      const Y = y + .5; let l = 1e9, r = -1e9, x;
      if ((ay <= Y) !== (by <= Y)) { x = ax + (Y - ay) / (by - ay) * (bx - ax); if (x < l) l = x; if (x > r) r = x; }
      if ((by <= Y) !== (cy <= Y)) { x = bx + (Y - by) / (cy - by) * (cx - bx); if (x < l) l = x; if (x > r) r = x; }
      if ((cy <= Y) !== (ay <= Y)) { x = cx + (Y - cy) / (ay - cy) * (ax - cx); if (x < l) l = x; if (x > r) r = x; }
      const x0 = Math.max(0, Math.ceil(l - .5)), x1 = Math.min(W - 1, Math.floor(r - .5)); if (x1 >= x0) out.fill(val, y * W + x0, y * W + x1 + 1);
    }
  }
  return out;
}

/** Distance to the outline in pixels: positive inside, negative outside. */
export function signed(mask, W, H) {
  const far = 1e12, line = (f, n, d, v, z) => { let k = 0; v[0] = 0; z[0] = -far; z[1] = far; for (let q = 1; q < n; q++) { let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } k++; v[k] = q; z[k] = s; z[k + 1] = far; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; } };
  const L = Math.max(W, H), f = new Float64Array(L), d = new Float64Array(L), v = new Int32Array(L), z = new Float64Array(L + 1), half = (inside) => { const g = new Float64Array(W * H); for (let i = 0; i < g.length; i++) g[i] = (mask[i] > 0) === inside ? 1e8 : 0; for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = g[y * W + x]; line(f, H, d, v, z); for (let y = 0; y < H; y++) g[y * W + x] = d[y]; } for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = g[y * W + x]; line(f, W, d, v, z); for (let x = 0; x < W; x++) g[y * W + x] = d[x]; } return g; };
  const a = half(true), b = half(false), o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = mask[i] > 0 ? Math.min(1e4, Math.sqrt(a[i])) - .5 : .5 - Math.min(1e4, Math.sqrt(b[i])); return o;
}

/**
 * Carves a block: a point stays only where the pictures agree it is car. Gives metres to the surface, positive inside.
 * miss: how many pictures may disagree (a wrong cut-out must not eat the car). Cars are the same left and right, so both halves share what was seen.
 */
export function carve(views, box, [nx, ny, nz], { miss = 0, mirror = true } = {}) {
  const F = new Float32Array(nx * ny * nz), sx = (box[3] - box[0]) / (nx - 1), sy = (box[4] - box[1]) / (ny - 1), sz = (box[5] - box[2]) / (nz - 1), K = miss + 1, low = new Float64Array(K), V = views.map((v) => ({ M: v.M, sd: v.sd, W: v.W, H: v.H, k: 1 / (v.f * v.W), x0: v.win ? v.win[0] * v.W + 1 : 0, y0: v.win ? v.win[1] * v.H + 1 : 0, x1: v.win ? v.win[2] * v.W - 2 : v.W - 1, y1: v.win ? v.win[3] * v.H - 2 : v.H - 1 }));
  for (let z = 0, o = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, o++) {
    const X = box[0] + x * sx, Y = box[1] + y * sy, Z = box[2] + z * sz; low.fill(.6);
    for (const { M, sd, W, k, x0, y0, x1, y1 } of V) {
      const w = M[8] * X + M[9] * Y + M[10] * Z + M[11]; if (w < .3) continue; const u = (M[0] * X + M[1] * Y + M[2] * Z + M[3]) / w * W - .5, v = (M[4] * X + M[5] * Y + M[6] * Z + M[7]) / w * W - .5; if (u < x0 || v < y0 || u >= x1 || v >= y1) continue; // the picture ends here, so it says nothing
      const i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * W + i, s = ((sd[q] * (1 - a) + sd[q + 1] * a) * (1 - b) + (sd[q + W] * (1 - a) + sd[q + W + 1] * a) * b) * w * k;
      if (s < low[K - 1]) { let m = K - 1; while (m > 0 && low[m - 1] > s) { low[m] = low[m - 1]; m--; } low[m] = s; }
    }
    F[o] = low[K - 1];
  }
  if (mirror) for (let z = 0; z < nz >> 1; z++) for (let i = 0; i < nx * ny; i++) { const a = z * nx * ny + i, b = (nz - 1 - z) * nx * ny + i, m = (F[a] + F[b]) / 2; F[a] = F[b] = m; }
  return F;
}

/** Smooth surface where the field crosses zero (surface nets). The block's own border always counts as outside. */
export function surface(F, box, [nx, ny, nz]) {
  const P = [], I = [], id = new Int32Array(nx * ny * nz).fill(-1), sx = (box[3] - box[0]) / (nx - 1), sy = (box[4] - box[1]) / (ny - 1), sz = (box[5] - box[2]) / (nz - 1), at = (x, y, z) => (x <= 0 || y <= 0 || z <= 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1 ? Math.min(-1e-3, F[z * nx * ny + y * nx + x]) : F[z * nx * ny + y * nx + x]), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], g = new Float64Array(8);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let m = 0; for (let c = 0; c < 8; c++) { g[c] = at(x + (c & 1), y + (c >> 1 & 1), z + (c >> 2)); if (g[c] > 0) m |= 1 << c; } if (m === 0 || m === 255) continue; let px = 0, py = 0, pz = 0, n = 0;
    for (const [a, b] of E) { if ((g[a] > 0) === (g[b] > 0)) continue; const t = g[a] / (g[a] - g[b]); px += (a & 1) + t * ((b & 1) - (a & 1)); py += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); pz += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++; }
    id[z * nx * ny + y * nx + x] = P.length / 3; P.push(box[0] + (x + px / n) * sx, box[1] + (y + py / n) * sy, box[2] + (z + pz / n) * sz);
  }
  const Q = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); }, J = (x, y, z) => id[z * nx * ny + y * nx + x];
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = at(x, y, z) > 0; if (a !== at(x + 1, y, z) > 0) Q(J(x, y - 1, z - 1), J(x, y, z - 1), J(x, y, z), J(x, y - 1, z), a); if (a !== at(x, y + 1, z) > 0) Q(J(x - 1, y, z - 1), J(x - 1, y, z), J(x, y, z), J(x, y, z - 1), a); if (a !== at(x, y, z + 1) > 0) Q(J(x - 1, y - 1, z), J(x, y - 1, z), J(x, y, z), J(x - 1, y, z), a);
  }
  // the first layer (x, y or z = 0) sits outside, so its faces need the crossing at the border too
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) if (at(1, y, z) > 0) Q(J(0, y - 1, z - 1), J(0, y, z - 1), J(0, y, z), J(0, y - 1, z), false);
  for (let z = 1; z < nz - 1; z++) for (let x = 1; x < nx - 1; x++) if (at(x, 1, z) > 0) Q(J(x - 1, 0, z - 1), J(x - 1, 0, z), J(x, 0, z), J(x, 0, z - 1), false);
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) if (at(x, y, 1) > 0) Q(J(x - 1, y - 1, 0), J(x, y - 1, 0), J(x, y, 0), J(x - 1, y, 0), false);
  return biggest({ p: new Float32Array(P), i: new Uint32Array(I) });
}

/** Keeps the largest connected piece; crumbs in the air come from cut-out mistakes. */
export function biggest({ p, i }) {
  const n = p.length / 3, up = new Int32Array(n).map((_, k) => k), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }; for (let t = 0; t < i.length; t += 3) { const a = find(i[t]), b = find(i[t + 1]), c = find(i[t + 2]); up[b] = a; up[find(c)] = a; }
  const size = new Int32Array(n); let best = 0; for (let k = 0; k < n; k++) { const r = find(k); if (++size[r] > size[best]) best = r; } const to = new Int32Array(n).fill(-1), P = []; let m = 0; for (let k = 0; k < n; k++) if (find(k) === best) { to[k] = m++; P.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]); } const I = []; for (let t = 0; t < i.length; t += 3) if (to[i[t]] >= 0) I.push(to[i[t]], to[i[t + 1]], to[i[t + 2]]); return { p: new Float32Array(P), i: new Uint32Array(I) };
}

/** Rubs out the steps of the block without shrinking the car (Taubin). */
export function smooth({ p, i }, rounds = 6) {
  const n = p.length / 3, sum = new Float32Array(p.length), cnt = new Float32Array(n), go = (k) => { sum.fill(0); cnt.fill(0); for (let t = 0; t < i.length; t += 3) for (let e = 0; e < 3; e++) { const a = i[t + e], b = i[t + (e + 1) % 3]; for (let c = 0; c < 3; c++) { sum[a * 3 + c] += p[b * 3 + c]; sum[b * 3 + c] += p[a * 3 + c]; } cnt[a]++; cnt[b]++; } for (let a = 0; a < n; a++) if (cnt[a]) for (let c = 0; c < 3; c++) p[a * 3 + c] += k * (sum[a * 3 + c] / cnt[a] - p[a * 3 + c]); };
  for (let r = 0; r < rounds; r++) { go(.55); go(-.57); } for (let a = 0; a < n; a++) if (p[a * 3 + 1] < 0) p[a * 3 + 1] = 0; return { p, i };
}

export function normals({ p, i }) {
  const n = new Float32Array(p.length); for (let t = 0; t < i.length; t += 3) { const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; } }
  for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; } return n;
}

/** share of agreement between two outlines, 0..1 */
export function overlap(a, b) { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { const x = a[k] > 0, y = b[k] > 0; if (x || y) { u++; if (x && y) i++; } } return u ? i / u : 0; }
export function bounds({ p }) { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let k = 0; k < p.length; k += 3) for (let c = 0; c < 3; c++) { if (p[k + c] < b[c]) b[c] = p[k + c]; if (p[k + c] > b[c + 3]) b[c + 3] = p[k + c]; } return b; }
