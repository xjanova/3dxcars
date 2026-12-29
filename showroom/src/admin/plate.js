// What covers a number plate: a blur nothing can be read from, or a sign with a logo that leans the way the plate leans.
import { $, pick, sheet, toast } from './dom.js';
import { api, S } from './api.js';

export const MODES = [['blur', 'เบลอ'], ['logo', 'ใส่โลโก้'], ['show', 'ไม่ปิด']];
export const SAY = { blur: 'เบลอป้ายจนอ่านไม่ออก', logo: 'ปิดป้ายด้วยโลโก้ เอียงตามมุมของรถ', show: 'ลูกค้าเห็นเลขทะเบียนจริง' };
export const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('เปิดรูปไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่')); i.src = src; });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Squeezes the area to a handful of colours: nothing can be read back from it. */
export function smear(g, x, y, w, h) { const n = w > h ? [5, 2] : [2, 4], t = canvas(...n), q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(g.canvas, x, y, w, h, 0, 0, ...n); g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(t, x, y, w, h); g.restore(); }

const CW = 850, CH = 375; // the proportions of a Thai plate
let made = null; export const logoKey = () => S.logo?.file || '';
/** The sign itself: the shop's own picture, or 3DxCars when there is none. */
export async function sign() {
  const key = logoKey(); if (made?.key === key) return made.c; const c = canvas(CW, CH), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.beginPath(); g.roundRect(0, 0, CW, CH, 30); g.clip();
  if (key) {
    const im = await load('./' + key), r = im.width / im.height, t = canvas(48, 48), q = t.getContext('2d', { willReadFrequently: true }); q.drawImage(im, 0, 0, 48, 48); const px = q.getImageData(0, 0, 48, 48).data; let clear = 0, sum = 0, n = 0; const rim = [0, 0, 0, 0];
    for (let i = 0; i < px.length; i += 4) { const a = px[i + 3], x = (i / 4) % 48, y = (i / 4 / 48) | 0; if (a < 128) { clear++; continue; } sum += px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11; n++; if (!x || !y || x === 47 || y === 47) { for (let k = 0; k < 3; k++) rim[k] += px[i + k]; rim[3]++; } }
    const see = clear > 40; g.fillStyle = see || !rim[3] ? (n && sum / n > 175 ? '#1b1440' : '#fff') : `rgb(${rim.slice(0, 3).map((v) => Math.round(v / rim[3]))})`; g.fillRect(0, 0, CW, CH);
    const full = !see && r > 1.7 && r < 3, k = full ? Math.max(CW / im.width, CH / im.height) : Math.min(CW * .88 / im.width, CH * .84 / im.height), w = im.width * k, h = im.height * k; g.drawImage(im, (CW - w) / 2, (CH - h) / 2, w, h);
  } else {
    await document.fonts.load('italic 600 190px Kanit', '3DxCars').catch(() => {}); const b = g.createLinearGradient(0, 0, CW, CH); b.addColorStop(0, '#2b1f63'); b.addColorStop(1, '#130d33'); g.fillStyle = b; g.fillRect(0, 0, CW, CH); g.strokeStyle = '#ffcf6b'; g.lineWidth = 12; g.beginPath(); g.roundRect(16, 16, CW - 32, CH - 32, 20); g.stroke();
    const f = g.createLinearGradient(0, 90, 0, 290); f.addColorStop(0, '#fff0c4'); f.addColorStop(.55, '#ffcf6b'); f.addColorStop(1, '#e79a2f'); g.fillStyle = f; g.font = 'italic 600 190px Kanit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('3DxCars', CW / 2 - 6, CH / 2 + 10, CW - 90);
  } made = { key, c }; return c;
}

/** top left, top right, bottom right, bottom left of a box, in parts of the picture */
export const corners = (b) => (b.length > 4 ? [0, 1, 2, 3].map((k) => [b[4 + k * 2], b[5 + k * 2]]) : [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0] + b[2], b[1] + b[3]], [b[0], b[1] + b[3]]]);
/** the box around four corners, together with them */
export const boxed = (q) => { const x = q.map((p) => p[0]), y = q.map((p) => p[1]), a = Math.min(...x), b = Math.min(...y); return [a, b, Math.max(...x) - a, Math.max(...y) - b, ...q.flat()]; };

/** Lays c into four corners given in pixels, the way a flat sign looks from the side. */
function lay(g, c, [A, B, C, D]) {
  const sx = A[0] - B[0] + C[0] - D[0], sy = A[1] - B[1] + C[1] - D[1], dx1 = B[0] - C[0], dx2 = D[0] - C[0], dy1 = B[1] - C[1], dy2 = D[1] - C[1], den = dx1 * dy2 - dx2 * dy1; if (Math.abs(den) < 1e-6) return;
  const p = (sx * dy2 - dx2 * sy) / den, q = (dx1 * sy - sx * dy1) / den, a = B[0] - A[0] + p * B[0], b = D[0] - A[0] + q * D[0], d = B[1] - A[1] + p * B[1], e = D[1] - A[1] + q * D[1], x0 = A[0], y0 = A[1], I = [e - y0 * q, x0 * q - b, b * y0 - x0 * e, y0 * p - d, a - x0 * p, x0 * d - a * y0, d * q - e * p, b * p - a * q, a * e - b * d];
  const wide = Math.max(Math.hypot(B[0] - A[0], B[1] - A[1]), Math.hypot(C[0] - D[0], C[1] - D[1])), tw = Math.max(24, Math.min(c.width, Math.round(wide * 1.2))); let s = c; while (s.width > tw * 2) { const n = canvas(s.width >> 1, s.height >> 1), k = n.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(s, 0, 0, n.width, n.height); s = n; } const w = tw, h = Math.max(8, Math.round(tw * c.height / c.width)), t = canvas(w, h), tg = t.getContext('2d', { willReadFrequently: true }); tg.imageSmoothingQuality = 'high'; tg.drawImage(s, 0, 0, w, h); const S1 = tg.getImageData(0, 0, w, h).data;
  const X0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0], D[0]))), Y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1], D[1]))), X1 = Math.min(g.canvas.width, Math.ceil(Math.max(A[0], B[0], C[0], D[0]))), Y1 = Math.min(g.canvas.height, Math.ceil(Math.max(A[1], B[1], C[1], D[1]))); if (X1 <= X0 || Y1 <= Y0) return;
  const im = g.getImageData(X0, Y0, X1 - X0, Y1 - Y0), o = im.data; for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    let R = 0, G = 0, Bl = 0, Al = 0; for (const [ox, oy] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) { const px = x + ox, py = y + oy, z = I[6] * px + I[7] * py + I[8], u = (I[0] * px + I[1] * py + I[2]) / z, v = (I[3] * px + I[4] * py + I[5]) / z; if (!(u >= 0 && v >= 0 && u <= 1 && v <= 1)) continue; const fx = Math.max(0, Math.min(w - 1.001, u * w - .5)), fy = Math.max(0, Math.min(h - 1.001, v * h - .5)), i = fx | 0, j = fy | 0, m = fx - i, n = fy - j; for (const [k, W] of [[0, (1 - m) * (1 - n)], [4, m * (1 - n)], [w * 4, (1 - m) * n], [w * 4 + 4, m * n]]) { const r = (j * w + i) * 4 + k, al = S1[r + 3] / 255 * W; R += S1[r] * al; G += S1[r + 1] * al; Bl += S1[r + 2] * al; Al += al; } }
    if (!Al) continue; const f = Al / 4, i = ((y - Y0) * (X1 - X0) + x - X0) * 4; o[i] = o[i] * (1 - f) + R / 4; o[i + 1] = o[i + 1] * (1 - f) + G / 4; o[i + 2] = o[i + 2] * (1 - f) + Bl / 4;
  } g.putImageData(im, X0, Y0);
}
/** Covers one box of the picture in g. The blur always goes under the sign, so a sign that sits a little off still hides everything. */
export function hide(g, b, logo) {
  const W = g.canvas.width, H = g.canvas.height, x = Math.max(0, Math.floor(b[0] * W)), y = Math.max(0, Math.floor(b[1] * H)), w = Math.min(W - x, Math.ceil(b[2] * W) + 1), h = Math.min(H - y, Math.ceil(b[3] * H) + 1); if (w < 2 || h < 2) return; smear(g, x, y, w, h); if (logo) lay(g, logo, corners(b).map(([u, v]) => [u * W, v * H]));
}

/** @returns true when the shop's logo was changed */
export const logoSheet = () => sheet(`<h2>โลโก้ที่ใช้ปิดป้าย</h2><canvas class="sign" width="${CW}" height="${CH}"></canvas><p>ใช้รูปเดียวกันทุกคันของร้าน รูปแนวนอนหรือโลโก้พื้นใสจะสวยที่สุด</p><div class="row"><button class="gold" data-p>เลือกรูปจากเครื่อง</button><button class="ghost" data-o>ใช้โลโก้ 3DxCars</button></div>`, async (b, close) => {
  const show = async () => { const c = $('.sign', b), g = c.getContext('2d'); g.clearRect(0, 0, CW, CH); g.drawImage(await sign(), 0, 0); $('[data-o]', b).hidden = !logoKey(); }; let busy = false; const go = async (f) => { if (busy) return; busy = true; try { if (await f() !== false) { made = null; await sign(); close(true); } } catch (e) { toast(e.message, { bad: true }); } busy = false; }; show().catch((e) => toast(e.message, { bad: true }));
  $('[data-p]', b).onclick = () => go(async () => { const [f] = await pick(); if (!f) return false; let m; try { m = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw new Error('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น'); } const k = Math.min(1, 1024 / Math.max(m.width, m.height)), c = canvas(Math.max(64, Math.round(m.width * k)), Math.max(64, Math.round(m.height * k))), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, c.width, c.height); m.close(); await api.setLogo(await new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น'))), 'image/png'))); });
  $('[data-o]', b).onclick = () => go(() => api.dropLogo());
});
