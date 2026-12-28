// The phone as a scanner: walk once around the car, the page takes a picture at every mark by itself.
// Needs https (or localhost) for the live camera. Without it the same pictures come in through the phone's own camera or gallery.
import { $, jpeg, toast } from './dom.js';
import { sideOf } from '../scan/side.js';
import { template, matrix, raster } from '../scan/fit.js';
import shapes from '../scan/shapes.json';

const RATIO = 4 / 3, D2R = Math.PI / 180, turn = (a) => ((a % 360) + 360) % 360, gap = (a, b) => ((a - b + 540) % 360) - 180;
export { sideOf };
export const canFilm = () => !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia);

/** Which way the back of the phone points, clockwise from north. Works held upright or sideways. */
export function heading({ alpha, beta, gamma }) {
  if (alpha == null || beta == null) return null; const a = alpha * D2R, b = beta * D2R, g = gamma * D2R, x = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g), y = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g); return Math.hypot(x, y) < .25 ? null : turn(Math.atan2(x, y) / D2R);
}
/** Edges left in a small grey copy: higher = sharper. */
export function sharpness(px, w, h) { let s = 0, n = 0; const L = (i) => px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4, v = 4 * L(i) - L(i - 4) - L(i + 4) - L(i - w * 4) - L(i + w * 4); s += v * v; n++; } return s / n; }

/** Outline of this kind of car from one side, so people know how large and how high to hold it. */
function ghost(kind, deg, W = 240, H = 180) {
  const m = template(shapes, kind || 's7'), a = deg * D2R, L = kind === 'trek' ? 5.6 : 4.9, near = Math.abs(Math.sin(a)), d = 3.6 + near * 2.4 + L * .1, c = { a, d, h: 1.45, yaw: 0, pitch: Math.atan2(.72, d), roll: 0, f: .8, asp: H / W }, mask = raster(matrix(c), m, W, H, new Uint8Array(W * H)), out = new ImageData(W, H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!mask[i]) continue; const e = mask[i - 1] + mask[i + 1] + mask[i - W] + mask[i + W] < 4; out.data.set(e ? [255, 214, 130, 255] : [255, 214, 130, 14], i * 4); } return out;
}

/**
 * Full-screen camera for one lap.
 * @param o.count   8, 12 or 24 pictures
 * @param o.have    bearings that are already taken
 * @param o.only    just these bearings (taking a few again)
 * @param o.onShot  (blob, deg) => Promise, called for each picture; uploads run on while the person walks
 * @returns bearings taken, or null when the camera could not be opened
 */
export async function lap({ count = 12, have = [], only, kind, onShot }) {
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } }); } catch (e) { toast(e.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตให้ใช้กล้อง กดรูปแม่กุญแจข้างที่อยู่เว็บแล้วเปิดกล้อง หรือใช้ปุ่มเลือกรูปแทน' : e.name === 'NotReadableError' ? 'กล้องถูกแอปอื่นใช้อยู่ ปิดแอปนั้นแล้วลองใหม่' : 'เปิดกล้องไม่ได้ ใช้ปุ่มเลือกรูปแทนได้', { bad: true }); return null; }
  const step = 360 / count, goals = only || [...Array(count)].map((_, i) => i * step), done = new Map(have.filter((d) => !only || !only.includes(d)).map((d) => [d, 'old'])), el = document.createElement('div'), got = []; el.className = 'cam';
  el.innerHTML = `<video playsinline muted autoplay></video><div class="frame"><canvas class="ghost" width="240" height="180"></canvas></div><i class="flash"></i>
    <div class="ctop"><button class="ib" data-x aria-label="ปิดกล้อง">×</button><b class="say"></b><button class="ghost2" data-auto aria-pressed="true" hidden></button></div>
    <svg class="ring" viewBox="-60 -60 120 120" aria-hidden="true"></svg><div class="cbot"><p class="hintl"></p><button class="shot" aria-label="ถ่ายรูป"><i></i></button><button class="ghost2" data-done hidden>เสร็จแล้ว</button></div>`;
  $('#over').append(el); const v = $('video', el), say = $('.say', el), hint = $('.hintl', el), ring = $('.ring', el), gc = $('.ghost', el), auto = $('[data-auto]', el); v.srcObject = stream;
  const probe = document.createElement('canvas'); probe.width = 160; probe.height = 120; const pg = probe.getContext('2d', { willReadFrequently: true }); let zero = null, dir = null, rate = 0, last = null, busy = false, over = false, best = 0, on = false, target = null, wake = null, sensor = false, blind = false, warned = 0, end;
  const over2 = new Promise((ok) => (end = ok)), left = () => goals.filter((g) => !done.has(g)), at = () => (zero === null || dir === null ? null : turn(dir - zero));
  navigator.wakeLock?.request('screen').then((w) => (over ? w.release() : (wake = w))).catch(() => {});

  const cut = () => { const w = v.videoWidth, h = v.videoHeight; return w / h > RATIO ? [(w - h * RATIO) / 2, 0, h * RATIO, h] : [0, (h - w / RATIO) / 2, w, w / RATIO]; };
  const look = () => { pg.drawImage(v, ...cut(), 0, 0, 160, 120); return sharpness(pg.getImageData(0, 0, 160, 120).data, 160, 120); };
  const next = () => { const l = left(); if (!l.length) return null; const p = at(); if (p === null) { const lastDeg = got.length ? got[got.length - 1] : -1; return l.find((g) => g > lastDeg) ?? l[0]; } return l.reduce((a, b) => (Math.abs(gap(b, p)) < Math.abs(gap(a, p)) ? b : a)); };
  const draw = () => {
    const p = at(), n = goals.length, xy = (d, r) => [Math.sin(d * D2R) * r, -Math.cos(d * D2R) * r], l = left(); ring.innerHTML = `<g class="car"><path d="M-8 -17q8 -6 16 0l1 34q-9 4 -18 0zM-6 -8q6 -3 12 0l-1 5h-10zM-6 11h12l-1 -3h-10z"/></g>${goals.map((g) => { const [x, y] = xy(g, 47), k = done.has(g); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${n > 12 ? 3.6 : 5.4}" class="${k ? 'ok' : g === target ? 'go' : ''}"/>`; }).join('')}${p === null ? '' : `<path class="me" d="M0 -31l6 10h-12z" transform="rotate(${p.toFixed(1)})"/>`}`;
    $('[data-done]', el).hidden = !got.length; hint.textContent = !l.length ? 'ครบทุกมุมแล้ว' : zero === null && !got.length && !only ? 'ยืนหน้ารถ ถือมือถือแนวนอน ให้เห็นรถทั้งคันอยู่ในเส้น แล้วกดปุ่มถ่าย' : blind && zero === null ? `เดินไปทีละมุมตามวงกลมแล้วกดถ่าย เหลือ ${l.length} มุม` : `เหลืออีก ${l.length} มุม`;
  };
  const aim = () => { const t = next(); if (t !== target) { target = t; if (t !== null) gc.getContext('2d').putImageData(ghost(kind, t), 0, 0); } gc.hidden = t === null; draw(); };
  const guide = () => {
    if (target === null) return; const p = at(); if (p === null) { say.textContent = zero === null && !only ? 'เริ่มที่หน้ารถ' : `มุมต่อไป: ${sideOf(target)}`; return; } const g = gap(target, p), a = Math.abs(g); say.textContent = a < 4.5 ? (rate > 14 ? 'ถือนิ่งๆ' : 'พอดีแล้ว นิ่งไว้') : `เดินไปทาง${g > 0 ? 'ซ้ายมือของคุณ' : 'ขวามือของคุณ'} อีกราว ${Math.max(1, Math.round(a * D2R * 5.2 / .7))} ก้าว`;
  };

  const shoot = async () => {
    if (busy || over || !v.videoWidth) return; const deg = zero === null && !only ? goals.find((g) => !done.has(g)) : target; if (deg === null || deg === undefined) return; busy = true;
    // of a few frames in a row the sharpest one is kept
    const [x, y, w, h] = cut(), W = Math.min(1440, Math.round(w)), H = Math.round(W / RATIO), keep = document.createElement('canvas'); keep.width = W; keep.height = H; const kg = keep.getContext('2d'); let top = -1; for (let k = 0; k < 4; k++) { const s = look(); if (s > top) { top = s; kg.drawImage(v, x, y, w, h, 0, 0, W, H); } await new Promise((r) => setTimeout(r, 55)); } if (over) return;
    if (zero === null && sensor && dir !== null) zero = turn(dir - deg); best = Math.max(best, top); const soft = best > 0 && top < best * .16; el.classList.add('snap'); setTimeout(() => el.classList.remove('snap'), 180); navigator.vibrate?.(soft ? [40, 60, 40] : 35);
    if (soft && performance.now() - warned > 2500) { warned = performance.now(); toast('รูปเมื่อกี้เบลอ ถือนิ่งๆ แล้วถ่ายใหม่'); busy = false; return; }
    try { const b = await jpeg(keep, .9); done.set(deg, 'new'); got.push(deg); Promise.resolve(onShot(b, deg)).catch(() => { done.delete(deg); if (!over) aim(); }); } catch { toast('ถ่ายไม่สำเร็จ ลองอีกครั้ง', { bad: true }); } busy = false; if (!over) { aim(); guide(); if (!left().length) { say.textContent = 'ครบแล้ว เก่งมาก'; setTimeout(() => close(), 900); } }
  };
  let hold = 0; const feel = (e) => { const h = heading(e); if (h === null) return; const now = performance.now(); if (last) { const dt = Math.max(8, now - last.t) / 1000; rate = rate * .8 + Math.abs(gap(h, last.h)) / dt * .2; } last = { h, t: now }; dir = h; if (!sensor) { sensor = on = true; auto.hidden = false; auto.textContent = 'ถ่ายอัตโนมัติ: เปิด'; } };
  const timer = setInterval(() => { if (over) return; if (!el.isConnected) return close(); /* the phone's Back button took the page away */ if (document.hidden) return; aim(); guide(); if (!on || zero === null || target === null || busy) { hold = 0; return; } const p = at(); if (p !== null && Math.abs(gap(target, p)) < 4.5 && rate < 14) { if (++hold >= 3) { hold = 0; shoot(); } } else hold = 0; }, 120);
  const close = () => { if (over) return; over = true; clearInterval(timer); removeEventListener('deviceorientation', feel); removeEventListener('keydown', key, true); stream.getTracks().forEach((t) => t.stop()); wake?.release?.().catch(() => {}); el.remove(); end(got); };
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shoot(); } }; addEventListener('keydown', key, true);
  $('.shot', el).onclick = shoot; $('[data-x]', el).onclick = close; $('[data-done]', el).onclick = close; stream.getVideoTracks()[0].onended = () => { if (!over) { toast('กล้องหยุดทำงาน เปิดใหม่ได้เลย รูปที่ถ่ายแล้วยังอยู่', { bad: true }); close(); } };
  auto.onclick = () => { on = !on; auto.setAttribute('aria-pressed', on); auto.textContent = on ? 'ถ่ายอัตโนมัติ: เปิด' : 'ถ่ายอัตโนมัติ: ปิด'; };
  // iPhones ask before they share the motion sensor; the question has to follow a tap, and opening this camera was one
  let ok = 'DeviceOrientationEvent' in window; if (ok && DeviceOrientationEvent.requestPermission) ok = await DeviceOrientationEvent.requestPermission().then((r) => r === 'granted').catch(() => false); if (ok) addEventListener('deviceorientation', feel);
  setTimeout(() => { if (over) return; blind = !sensor; draw(); }, 1600);
  if (only) zero = null; aim(); guide(); return over2;
}

/** Even pictures out of a video of one lap. */
export async function frames(file, n = 16, tick = () => {}) {
  const url = URL.createObjectURL(file), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; const when = (ev, ms = 15000) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('เปิดวิดีโอนี้ไม่ได้ ลองถ่ายใหม่หรือใช้รูปแทน')), ms); v.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(new Error('เปิดวิดีโอนี้ไม่ได้ ลองใช้รูปแทน')); }, { once: true }); });
  try {
    const p = when('loadeddata'); v.src = url; await p; let D = v.duration; if (!Number.isFinite(D)) { const q = when('durationchange'); v.currentTime = 1e6; await q; D = v.duration; } if (!(D > 6)) throw new Error('วิดีโอสั้นไป เดินรอบรถให้ครบหนึ่งรอบ ใช้เวลาราว 30 วินาทีขึ้นไป'); if (D > 300) throw new Error('วิดีโอยาวเกิน 5 นาที ตัดให้เหลือรอบเดียวก่อน');
    const w0 = v.videoWidth, h0 = v.videoHeight, w = w0 / h0 > RATIO ? h0 * RATIO : w0, h = w / RATIO, W = Math.min(1440, Math.round(w)), H = Math.round(W / RATIO), c = document.createElement('canvas'), t = document.createElement('canvas'), out = []; t.width = 160; t.height = 120; const tg = t.getContext('2d', { willReadFrequently: true }); c.width = W; c.height = H; const g = c.getContext('2d');
    for (let i = 0; i < n; i++) { let top = -1; for (const o of [-.12, 0, .12]) { const q = when('seeked'); v.currentTime = Math.min(D - .05, Math.max(0, (i + .15) / n * D + o)); await q; tg.drawImage(v, (w0 - w) / 2, (h0 - h) / 2, w, h, 0, 0, 160, 120); const s = sharpness(tg.getImageData(0, 0, 160, 120).data, 160, 120); if (s > top) { top = s; g.drawImage(v, (w0 - w) / 2, (h0 - h) / 2, w, h, 0, 0, W, H); } } out.push(await jpeg(c, .9)); tick((i + 1) / n); } return out;
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}

