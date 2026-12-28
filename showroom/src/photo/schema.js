// The one description of a filmed car on disk (public/cars/<id>/car.json).
// Used by the add page, by the dev server that writes the files, and by the lot that shows them.
export const ID = /^[a-z0-9][a-z0-9-]{0,39}$/, FILE = /^[a-z0-9][a-z0-9-]{0,59}\.(webp|jpg)$/;
export const SEATS = { driver: 'ที่นั่งคนขับ', passenger: 'ที่นั่งข้างคนขับ', rear: 'เบาะหลัง' };
export const SHOTS = { bay: 'ห้องเครื่อง', marks: 'รอยตำหนิ', under: 'ใต้ท้องรถ' };
export const MAX_CARS = 3; // hexagon spots kept free at the back of the lot

const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const num = (v, a, b, d = 0) => { const x = Number(v); return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const file = (v) => { if (!FILE.test(v)) throw new Error('bad file name'); return v; };
const spot = (h) => ({ t: str(h.t, 60), s: str(h.s, 160), warn: !!h.warn });

function spin(s) {
  if (!s) return null; const n = Math.round(num(s.n, 8, 96)), pre = str(s.pre, 40), ext = s.ext === 'jpg' ? 'jpg' : 'webp'; file(`${pre}-00.${ext}`);
  return { n, w: Math.round(num(s.w, 16, 4096)), h: Math.round(num(s.h, 16, 4096)), pre, ext, cols: Math.round(num(s.cols, 1, 16)), rows: Math.round(num(s.rows, 1, 16)), atlas: file(s.atlas),
    hot: list(s.hot, 24).map((h) => ({ ...spot(h), keys: list(h.keys, 24).map((k) => [num(k[0], 0, n - 1), num(k[1], 0, 1), num(k[2], 0, 1)]) })).filter((h) => h.t && h.keys.length) };
}
/** Returns a safe copy with known fields only; throws when a car cannot be shown at all. */
export function clean(j) {
  if (!j || !ID.test(j.id)) throw new Error('bad id'); const c = {
    v: 1, id: j.id, sample: !!j.sample, brand: str(j.brand, 40), model: str(j.model, 40), year: Math.round(num(j.year, 1950, 2100, 0)), km: Math.round(num(j.km, 0, 2e6)), kind: str(j.kind, 40), isNew: !!j.isNew,
    price: Math.round(num(j.price, 0, 1e9)), was: Math.round(num(j.was, 0, 1e9)), color: str(j.color, 40), specs: list(j.specs, 6).map((s) => str(s, 40)).filter(Boolean), pitch: str(j.pitch, 240), at: str(j.at, 10), thumb: file(j.thumb),
    spin: { closed: spin(j.spin?.closed), open: spin(j.spin?.open) },
    inside: list(j.inside, 3).map((p) => ({ seat: SEATS[p.seat] ? p.seat : 'driver', file: file(p.file), small: file(p.small), yaw: num(p.yaw, -180, 180), hot: list(p.hot, 24).map((h) => ({ ...spot(h), u: num(h.u, 0, 1), v: num(h.v, 0, 1) })).filter((h) => h.t) })), shots: {},
  };
  for (const k in SHOTS) c.shots[k] = list(j.shots?.[k], 20).map((p) => ({ file: file(p.file), w: Math.round(num(p.w, 16, 8192)), h: Math.round(num(p.h, 16, 8192)), title: str(p.title, 60), note: str(p.note, 200), warn: !!p.warn, hot: list(p.hot, 24).map((h) => ({ ...spot(h), x: num(h.x, 0, 1), y: num(h.y, 0, 1) })).filter((h) => h.t) }));
  if (!c.brand || !c.model || !c.price) throw new Error('missing name or price'); if (!c.spin.closed) throw new Error('missing walkaround');
  if (c.was <= c.price) c.was = 0; return c;
}
/** a car from the database lists its frames; one on disk names them by number */
export const frameName = (s, i) => s.files?.[i] ?? `${s.pre}-${String(i).padStart(2, '0')}.${s.ext}`;
/** every picture a car needs */
export function files(c) {
  const l = [c.thumb]; for (const s of [c.spin.closed, c.spin.open]) if (s) { l.push(s.atlas); for (let i = 0; i < s.n; i++) l.push(frameName(s, i)); }
  for (const p of c.inside) l.push(p.file, p.small); for (const k in SHOTS) for (const p of c.shots[k]) l.push(p.file); return l;
}

/** A point marked on a few frames of a walkaround, joined up for the frames in between.
 *  keys: [[frame, x, y, ...more]] in any order. Returns the interpolated values, or null when out of sight. */
export function trackAt(keys, f, n) {
  const K = [...keys].sort((a, b) => a[0] - b[0]), m = K.length, reach = Math.max(1, n / 48) + .01; if (!m) return null; f = ((f % n) + n) % n;
  if (m === 1) { const d = Math.abs(((f - K[0][0] + n * 1.5) % n) - n / 2); return d <= reach ? K[0].slice(1) : null; }
  // the longest stretch without a mark is the side where the point is hidden
  let gap = -1, at = 0; for (let i = 0; i < m; i++) { const g = i ? K[i][0] - K[i - 1][0] : K[0][0] + n - K[m - 1][0]; if (g > gap) { gap = g; at = i; } }
  const L = K.map((_, i) => { const k = [...K[(at + i) % m]]; if (at + i >= m) k[0] += n; return k; }), round = gap < n * .3 && m > 3; if (round) L.push([L[0][0] + n, ...L[0].slice(1)]);
  let x = f; while (x < L[0][0] - (round ? 0 : reach)) x += n; const end = L[L.length - 1]; if (x > end[0]) return x - end[0] <= reach ? end.slice(1) : null; if (x <= L[0][0]) return L[0].slice(1);
  let i = 0; while (L[i + 1][0] < x) i++; const a = L[i], b = L[i + 1], p = L[i - 1] || a, q = L[i + 2] || b, h = b[0] - a[0] || 1, t = (x - a[0]) / h, t2 = t * t, t3 = t2 * t;
  return a.slice(1).map((_, c) => { const y = c + 1, ma = p === a ? (b[y] - a[y]) / h : (b[y] - p[y]) / (b[0] - p[0] || 1), mb = q === b ? (b[y] - a[y]) / h : (q[y] - a[y]) / (q[0] - a[0] || 1); return (2 * t3 - 3 * t2 + 1) * a[y] + (t3 - 2 * t2 + t) * h * ma + (3 * t2 - 2 * t3) * b[y] + (t3 - t2) * h * mb; });
}
