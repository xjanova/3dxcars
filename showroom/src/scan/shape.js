// Turns any 3D model of a car into a light, smooth skin the scanner can lay over photographs, and packs it into a small file.
import { inflate } from './inflate.js';
import { matrix, bounds } from './geo.js';
import { draw } from './align.js';

const TAU = Math.PI * 2;
let simp; const simplifier = async () => { simp ??= (await import('meshoptimizer')).MeshoptSimplifier; await simp.ready; return simp; };

/** corners that share a place become one, whatever their seams were for */
function weld({ p, i, c, w }) { const at = new Map(), n = p.length / 3, re = new Uint32Array(n), P = [], C = [], N = [], Q = []; for (let k = 0; k < n; k++) { const key = (Math.round(p[k * 3] * 5000) + 40000) * 6.8e9 + (Math.round(p[k * 3 + 1] * 5000) + 40000) * 82000 + Math.round(p[k * 3 + 2] * 5000) + 40000; let j = at.get(key); if (j === undefined) { j = N.length; at.set(key, j); P.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]); C.push(0, 0, 0); N.push(0); Q.push(w ? w[k] : 0); } for (let d = 0; d < 3; d++) C[j * 3 + d] += c[k * 3 + d]; N[j]++; re[k] = j; } for (let k = 0; k < C.length; k++) C[k] /= N[(k / 3) | 0]; const I = []; for (let k = 0; k < i.length; k += 3) { const a = re[i[k]], b = re[i[k + 1]], d = re[i[k + 2]]; if (a !== b && b !== d && a !== d) I.push(a, b, d); } return { p: new Float32Array(P), c: new Float32Array(C), w: Uint8Array.from(Q), i: new Uint32Array(I) }; }
/** only what can be seen from outside: seats, engines and the insides of panels go. A sliver seen through a gap between two doors does not count. */
function outer(m, tick) { const see = new Uint32Array(m.i.length / 3), area = new Float32Array(see.length), W = 1100, H = 700, L = Math.max(4.2, bounds(m)[3] - bounds(m)[0]), all = []; for (const h of [-30, 4, 45]) for (let k = 0; k < 16; k++) all.push([k / 16 * TAU, h]); all.push([.01, 250], [.01, -250]); all.forEach(([a, h], k) => { tick(k / all.length); const d = Math.abs(h) > 200 ? 1 : 100, M = matrix({ a, d, h, yaw: 0, pitch: Math.atan2(h - .7, d), f: Math.hypot(d, h) * .86 / L, asp: H / W }), { T } = draw(M, m.p, m.i, W, H), at = (j) => { const x = m.p[j * 3], y = m.p[j * 3 + 1], z = m.p[j * 3 + 2], w = M[8] * x + M[9] * y + M[10] * z + M[11]; return [(M[0] * x + M[1] * y + M[2] * z + M[3]) / w * W, (M[4] * x + M[5] * y + M[6] * z + M[7]) / w * W]; }; for (const t of T) if (t >= 0) see[t / 3]++; for (let t = 0; t < see.length; t++) { const a = at(m.i[t * 3]), b = at(m.i[t * 3 + 1]), c = at(m.i[t * 3 + 2]); area[t] += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; } }); const I = []; for (let t = 0; t < see.length; t++) if (see[t] > area[t] * .05) I.push(m.i[t * 3], m.i[t * 3 + 1], m.i[t * 3 + 2]); return { ...m, i: new Uint32Array(I) }; }
const compact = (S, m, ...lists) => { const I = m.i, [re, n] = S.compactMesh(I), take = (a, k, T) => { const o = new T(n * k); for (let q = 0; q < re.length; q++) if (re[q] !== 0xffffffff) for (let d = 0; d < k; d++) o[re[q] * k + d] = a[q * k + d]; return o; }; return { p: take(m.p, 3, Float32Array), c: take(m.c, 3, Float32Array), w: take(m.w, 1, Uint8Array), i: I }; };

/**
 * @param mesh { p, i, c: colours 0..1 per corner, w?: number of the wheel a corner belongs to, wheels? } standing on its wheels, nose to +x, metres
 * @returns { p, i, c, lod, w?, wheels? }: about `most` triangles that keep their borders between colours, and `lod`, a much lighter list for the first search
 */
export async function toSkin(mesh, { most = 42000, tick = () => {} } = {}) {
  const S = await simplifier(), cut = (m, n, e, flags) => { if (m.i.length <= n * 3) return m; const [i] = S.simplifyWithAttributes(m.i, m.p, 3, m.c, 3, [.12, .12, .12], null, n * 3, e, flags); return compact(S, { ...m, i }); };
  let m = weld({ ...mesh, c: mesh.c || new Float32Array(mesh.p.length).fill(.6) }); if (m.i.length < 300) throw new Error('empty'); tick(.1); m = cut(m, 160000, .01, ['Prune']); tick(.35); m = outer(m, (t) => tick(.35 + t * .5)); m = compact(S, m); m = cut(m, most, .012, ['Prune']);
  let lod = S.simplify(m.i, m.p, 3, 9000, .03, ['Prune'])[0]; if (lod.length > 15000) lod = S.simplifySloppy(m.i, m.p, 3, null, 9000, .05)[0]; tick(1); return { ...m, lod: new Uint32Array(lod), ...(mesh.wheels ? { wheels: mesh.wheels } : { w: undefined }) };
}

/**
 * Models from the internet come in any size, lying any way. Puts one on its wheels, nose towards +x, in metres.
 * @param parts [{ p, i, c? }] one per mesh, already in world space with y up
 * @returns { p, i, c, size: [length, height, width] }
 */
export function settle(parts, { flip = false, length = 0 } = {}) {
  let list = parts.filter((m) => m.p.length > 8 && m.i.length > 2); if (!list.length) throw new Error('empty'); const all = (l) => l.map(bounds).reduce((a, b) => [0, 1, 2, 3, 4, 5].map((k) => (k < 3 ? Math.min(a[k], b[k]) : Math.max(a[k], b[k]))));
  // a floor or a backdrop under the car: very flat and wider than everything else
  if (list.length > 1) { const span = (b) => Math.max(b[3] - b[0], b[5] - b[2]), t = all(list), keep = list.filter((m) => { const b = bounds(m); return !(b[4] - b[1] < span(b) * .012 && span(b) > span(t) * .6); }); if (keep.length) list = keep; }
  const b = all(list), along = b[5] - b[2] > b[3] - b[0], L = along ? b[5] - b[2] : b[3] - b[0], real = L > 2.6 && L < 7 ? L : 0, k = (length || real || 4.6) / L, s = flip ? -1 : 1, cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, n = list.reduce((a, m) => a + m.p.length, 0), p = new Float32Array(n), c = new Float32Array(n).fill(.6), i = new Uint32Array(list.reduce((a, m) => a + m.i.length, 0)); let o = 0, q = 0;
  for (const m of list) { for (let j = 0; j < m.i.length; j++) i[q++] = m.i[j] + o / 3; if (m.c) c.set(m.c, o); for (let j = 0; j < m.p.length; j += 3) { const x = (m.p[j] - cx) * k, z = (m.p[j + 2] - cz) * k; p[o] = (along ? z : x) * s; p[o + 1] = (m.p[j + 1] - b[1]) * k; p[o + 2] = (along ? -x : z) * s; o += 3; } }
  const e = bounds({ p }), size = [e[3] - e[0], e[4] - e[1], e[5] - e[2]]; return { p, i, c, size: size.map((v) => +v.toFixed(3)), known: !!real };
}
/** Is this even a car? Length, height and width of real ones, with room to spare. */
export const looksLikeCar = ([l, h, w]) => h / l > .2 && h / l < .62 && w / l > .28 && w / l < .62;

const MAGIC = '3DXS';
export async function packSkin({ p, i, c, lod, w, wheels }) {
  const b = bounds({ p }), n = p.length / 3, wide = n > 65535, T = wide ? Uint32Array : Uint16Array, head = new TextEncoder().encode(JSON.stringify({ v: 1, n, t: i.length, l: lod.length, box: b.map((x) => +x.toFixed(4)), ...(wheels && { wheels: wheels.map((q) => q.map((x) => +x.toFixed(4))) }) })), pos = new Uint16Array(n * 3), col = new Uint8Array(n * 3); for (let k = 0; k < n * 3; k++) { const d = k % 3; pos[k] = Math.round((p[k] - b[d]) / (b[d + 3] - b[d] || 1) * 65535); col[k] = Math.round(Math.max(0, Math.min(1, c[k])) * 255); }
  const z = new Response(new Blob([new Uint32Array([head.length]), head, pos, col, ...(wheels ? [w] : []), new T(i), new T(lod)]).stream().pipeThrough(new CompressionStream('gzip'))); return new Blob([MAGIC, await z.arrayBuffer()], { type: 'application/octet-stream' });
}
export async function unpackSkin(buffer) {
  const no = () => { throw new Error('block'); }; if (new TextDecoder().decode(buffer.slice(0, 4)) !== MAGIC || buffer.byteLength > 4e6) no(); const r = await inflate(buffer.slice(4), 2e7), hl = new Uint32Array(r.slice(0, 4))[0]; if (hl > 4000) no(); const { n, t, l, box: b, wheels } = JSON.parse(new TextDecoder().decode(r.slice(4, 4 + hl))), wide = n > 65535, T = wide ? Uint32Array : Uint16Array; if (!(n > 50 && n < 2e5 && t > 200 && t < 6e5 && l > 30 && l < 6e4) || b?.length !== 6 || !b.every(Number.isFinite) || (wheels && !(wheels.length <= 6 && wheels.every((q) => q.length === 4 && q.every(Number.isFinite)))) || r.byteLength !== 4 + hl + n * 9 + (wheels ? n : 0) + (t + l) * T.BYTES_PER_ELEMENT) no();
  let o = 4 + hl; const cut = (A, len) => { const a = new A(r.slice(o, o + len * A.BYTES_PER_ELEMENT)); o += len * A.BYTES_PER_ELEMENT; return a; }, pos = cut(Uint16Array, n * 3), col = cut(Uint8Array, n * 3), w = wheels ? cut(Uint8Array, n) : undefined, i = Uint32Array.from(cut(T, t)), lod = Uint32Array.from(cut(T, l)); if (i.some((x) => x >= n) || lod.some((x) => x >= n) || w?.some((x) => x > wheels.length)) no();
  return { p: Float32Array.from(pos, (v, k) => b[k % 3] + v / 65535 * (b[k % 3 + 3] - b[k % 3])), c: Float32Array.from(col, (v) => v / 255), i, lod, w, wheels };
}
