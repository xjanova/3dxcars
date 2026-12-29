// The phone as a scanner: walk once around the car, the page takes a picture at every mark by itself.
// Needs https (or localhost) for the live camera. Without it the same pictures come in through the phone's own camera or gallery.
import { $, $$, esc, jpeg, toast } from './dom.js';
import { KINDS } from './advice.js';
import { sideOf } from '../scan/side.js';
import { template } from '../scan/fit.js';
import { unpackSkin } from '../scan/shape.js';
import { bounds } from '../scan/geo.js';
import { ghost, stand } from '../scan/ghost.js';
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

const skins = new Map();
/** The 3D shape behind the lines: our own car of that type, or the very model from the library. Without a connection the rough shape in this page has to do. */
const shapeFor = (type, exact) => { const url = type === 'exact' ? './' + exact.file : `./moulds/${type}.3dx`; if (!skins.has(url)) skins.set(url, fetch(url).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(unpackSkin).catch(() => { skins.delete(url); return template(shapes, type === 'exact' ? 's7' : type); })); return skins.get(url); };

/**
 * Full-screen camera for one lap.
 * @param o.count   8, 12 or 24 pictures
 * @param o.have    bearings that are already taken
 * @param o.only    just these bearings (taking a few again)
 * @param o.kind    key of the body type whose lines are shown, '' = ask first
 * @param o.exact   { file, name } a 3D model of this very car, shown instead
 * @param o.onKind  (label of the type, '' = not sure), when somebody picks one
 * @param o.onShot  (blob, deg) => Promise, called for each picture; uploads run on while the person walks
 * @returns bearings taken, or null when the camera could not be opened
 */
export async function lap({ count = 12, have = [], only, kind = '', exact, onKind = () => {}, onShot }) {
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } }); } catch (e) { toast(e.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตให้ใช้กล้อง กดรูปแม่กุญแจข้างที่อยู่เว็บแล้วเปิดกล้อง หรือใช้ปุ่มเลือกรูปแทน' : e.name === 'NotReadableError' ? 'กล้องถูกแอปอื่นใช้อยู่ ปิดแอปนั้นแล้วลองใหม่' : 'เปิดกล้องไม่ได้ ใช้ปุ่มเลือกรูปแทนได้', { bad: true }); return null; }
  const step = 360 / count, goals = only || [...Array(count)].map((_, i) => i * step), done = new Map(have.filter((d) => !only || !only.includes(d)).map((d) => [d, 'old'])), el = document.createElement('div'), got = []; el.className = 'cam';
  el.innerHTML = `<video playsinline muted autoplay></video><div class="frame"><canvas class="ghost" width="880" height="660"></canvas></div><i class="flash"></i>
    <div class="ctop"><button class="ib" data-x aria-label="ปิดกล้อง">×</button><b class="say"></b><button class="ghost2" data-auto aria-pressed="true" hidden></button></div><button class="ghost2 ktype" aria-label="เปลี่ยนทรงรถ"></button>
    <svg class="ring" viewBox="-60 -60 120 120" aria-hidden="true"></svg><div class="cbot"><p class="hintl"></p><button class="shot" aria-label="ถ่ายรูป"><i></i></button><button class="ghost2" data-done hidden>เสร็จแล้ว</button></div>
    <div class="kpick" role="dialog" aria-label="เลือกทรงรถ" hidden><div><h2>รถคันนี้ทรงไหน</h2><p>เส้นโครงบนจอจะเป็นทรงนั้น ขยับจนรถจริงพอดีกับเส้น ก็ได้ระยะที่ระบบต้องการ</p><div class="kinds">${exact ? `<button class="ghost" data-t="exact"><img alt="" src="./img/shape-${kind || 's7'}.svg"><span>ตรงรุ่น ${esc(exact.name)}</span></button>` : ''}${KINDS.map(([n, k]) => `<button class="ghost" data-t="${k}"><img alt="" src="./img/shape-${k}.svg"><span>${n}</span></button>`).join('')}</div><button class="ghost full" data-t="">ไม่แน่ใจ ใช้โครงเก๋งไปก่อน</button></div></div>`;
  $('#over').append(el); const v = $('video', el), say = $('.say', el), hint = $('.hintl', el), ring = $('.ring', el), gc = $('.ghost', el), auto = $('[data-auto]', el), kb = $('.ktype', el), kp = $('.kpick', el); v.srcObject = stream; let type = exact ? 'exact' : kind || 's7', skin = null, shown = '';
  const probe = document.createElement('canvas'); probe.width = 160; probe.height = 120; const pg = probe.getContext('2d', { willReadFrequently: true }); let zero = null, dir = null, rate = 0, last = null, busy = false, over = false, best = 0, on = false, target = null, wake = null, sensor = false, blind = false, warned = 0, end;
  const over2 = new Promise((ok) => (end = ok)), left = () => goals.filter((g) => !done.has(g)), at = () => (zero === null || dir === null ? null : turn(dir - zero));
  navigator.wakeLock?.request('screen').then((w) => (over ? w.release() : (wake = w))).catch(() => {});

  const cut = () => { const w = v.videoWidth, h = v.videoHeight; return w / h > RATIO ? [(w - h * RATIO) / 2, 0, h * RATIO, h] : [0, (h - w / RATIO) / 2, w, w / RATIO]; };
  const look = () => { pg.drawImage(v, ...cut(), 0, 0, 160, 120); return sharpness(pg.getImageData(0, 0, 160, 120).data, 160, 120); };
  const next = () => { const l = left(); if (!l.length) return null; const p = at(); if (p === null) { const lastDeg = got.length ? got[got.length - 1] : -1; return l.find((g) => g > lastDeg) ?? l[0]; } return l.reduce((a, b) => (Math.abs(gap(b, p)) < Math.abs(gap(a, p)) ? b : a)); };
  const draw = () => {
    const p = at(), n = goals.length, xy = (d, r) => [Math.sin(d * D2R) * r, -Math.cos(d * D2R) * r], l = left(); ring.innerHTML = `<g class="car"><path d="M-8 -17q8 -6 16 0l1 34q-9 4 -18 0zM-6 -8q6 -3 12 0l-1 5h-10zM-6 11h12l-1 -3h-10z"/></g>${goals.map((g) => { const [x, y] = xy(g, 47), k = done.has(g); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${n > 12 ? 3.6 : 5.4}" class="${k ? 'ok' : g === target ? 'go' : ''}"/>`; }).join('')}${p === null ? '' : `<path class="me" d="M0 -31l6 10h-12z" transform="rotate(${p.toFixed(1)})"/>`}`;
    $('[data-done]', el).hidden = !got.length; hint.textContent = !l.length ? 'ครบทุกมุมแล้ว' : zero === null && !got.length && !only ? `${target ? `ยืนที่${sideOf(target)}` : 'ยืนหน้ารถ'} ${far()} ถือมือถือแนวนอน ขยับจนรถพอดีกับเส้น แล้วกดปุ่มถ่าย` : blind && zero === null ? `เดินไปทีละมุมตามวงกลมแล้วกดถ่าย ${far()} เหลือ ${l.length} มุม` : `ให้รถพอดีกับเส้น ${far()} เหลืออีก ${l.length} มุม`;
  };
  const aim = () => { target = next(); const k = type + target; if (target !== null && skin && shown !== k) { shown = k; ghost(gc, skin, target); } gc.hidden = target === null || !skin; draw(); };
  const wear = async (t) => { type = t; const n = KINDS.find((k) => k[1] === t)?.[0]; kb.innerHTML = `<img alt="" src="./img/shape-${t === 'exact' ? kind || 's7' : t}.svg"><span>${t === 'exact' ? 'ตรงรุ่น' : n}</span>`; $$('[data-t]', kp).forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === t)); const m = await shapeFor(t, exact); if (type !== t || over) return; m.b ??= bounds(m); skin = m; shown = ''; aim(); };
  const far = () => { if (!skin || target === null) return ''; const m = Math.round(stand(skin.b, target).away * 2) / 2; return `ห่างรถราว ${m} เมตร`; };
  const guide = () => {
    if (target === null) return; const p = at(); if (p === null) { say.textContent = !target && !got.length && !only ? 'เริ่มที่หน้ารถ' : `มุมต่อไป: ${sideOf(target)}`; return; } const g = gap(target, p), a = Math.abs(g); say.textContent = a < 4.5 ? (rate > 14 ? 'ถือนิ่งๆ' : 'พอดีแล้ว นิ่งไว้') : `เดินไปทาง${g > 0 ? 'ซ้ายมือของคุณ' : 'ขวามือของคุณ'} อีกราว ${Math.max(1, Math.round(a * D2R * (skin ? stand(skin.b, target).d : 5.2) / .7))} ก้าว`;
  };

  const shoot = async () => {
    if (busy || over || !v.videoWidth || !kp.hidden) return; const deg = zero === null && !only ? goals.find((g) => !done.has(g)) : target; if (deg === null || deg === undefined) return; busy = true;
    // of a few frames in a row the sharpest one is kept
    const [x, y, w, h] = cut(), W = Math.min(1440, Math.round(w)), H = Math.round(W / RATIO), keep = document.createElement('canvas'); keep.width = W; keep.height = H; const kg = keep.getContext('2d'); let top = -1; for (let k = 0; k < 4; k++) { const s = look(); if (s > top) { top = s; kg.drawImage(v, x, y, w, h, 0, 0, W, H); } await new Promise((r) => setTimeout(r, 55)); } if (over) return;
    if (zero === null && sensor && dir !== null) zero = turn(dir - deg); best = Math.max(best, top); const soft = best > 0 && top < best * .16; el.classList.add('snap'); setTimeout(() => el.classList.remove('snap'), 180); navigator.vibrate?.(soft ? [40, 60, 40] : 35);
    if (soft && performance.now() - warned > 2500) { warned = performance.now(); toast('รูปเมื่อกี้เบลอ ถือนิ่งๆ แล้วถ่ายใหม่'); busy = false; return; }
    try { const b = await jpeg(keep, .9); done.set(deg, 'new'); got.push(deg); Promise.resolve(onShot(b, deg)).catch(() => { done.delete(deg); if (!over) aim(); }); } catch { toast('ถ่ายไม่สำเร็จ ลองอีกครั้ง', { bad: true }); } busy = false; if (!over) { aim(); guide(); if (!left().length) { say.textContent = 'ครบแล้ว เก่งมาก'; setTimeout(() => close(), 900); } }
  };
  let hold = 0; const feel = (e) => { const h = heading(e); if (h === null) return; const now = performance.now(); if (last) { const dt = Math.max(8, now - last.t) / 1000; rate = rate * .8 + Math.abs(gap(h, last.h)) / dt * .2; } last = { h, t: now }; dir = h; if (!sensor) { sensor = on = true; auto.hidden = false; auto.textContent = 'ถ่ายอัตโนมัติ: เปิด'; } };
  const timer = setInterval(() => { if (over) return; if (!el.isConnected) return close(); /* the phone's Back button took the page away */ if (document.hidden) return; aim(); guide(); if (!on || zero === null || target === null || busy || !kp.hidden) { hold = 0; return; } const p = at(); if (p !== null && Math.abs(gap(target, p)) < 4.5 && rate < 14) { if (++hold >= 3) { hold = 0; shoot(); } } else hold = 0; }, 120);
  const close = () => { if (over) return; over = true; clearInterval(timer); removeEventListener('deviceorientation', feel); removeEventListener('keydown', key, true); stream.getTracks().forEach((t) => t.stop()); wake?.release?.().catch(() => {}); el.remove(); end(got); };
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); if (kp.hidden) close(); else kp.hidden = true; } else if (!kp.hidden || e.target.closest?.('button:not(.shot)')) return; else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shoot(); } }; addEventListener('keydown', key, true);
  $('.shot', el).onclick = () => { if (!sensor) feelOn(); shoot(); }; kb.onclick = () => { kp.hidden = false; }; kp.onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) { if (e.target === kp) kp.hidden = true; return; } kp.hidden = true; if (!sensor) feelOn(); const t = b.dataset.t; if (t !== 'exact') onKind(KINDS.find((k) => k[1] === t)?.[0] || ''); wear(t || 's7'); }; $('[data-x]', el).onclick = close; $('[data-done]', el).onclick = close; stream.getVideoTracks()[0].onended = () => { if (!over) { toast('กล้องหยุดทำงาน เปิดใหม่ได้เลย รูปที่ถ่ายแล้วยังอยู่', { bad: true }); close(); } };
  auto.onclick = () => { on = !on; auto.setAttribute('aria-pressed', on); auto.textContent = on ? 'ถ่ายอัตโนมัติ: เปิด' : 'ถ่ายอัตโนมัติ: ปิด'; };
  // iPhones ask before they share the motion sensor; the question has to follow a tap, and opening this camera was one
  let feels = false; const feelOn = async () => { if (feels || over || !('DeviceOrientationEvent' in window)) return; const ask = DeviceOrientationEvent.requestPermission; if (ask && (await ask.call(DeviceOrientationEvent).catch(() => '')) !== 'granted') return; if (feels || over) return; feels = true; addEventListener('deviceorientation', feel); }; feelOn();
  setTimeout(() => { if (over) return; blind = !sensor; draw(); }, 1600);
  kp.hidden = !!(exact || kind || only); wear(type); aim(); guide(); return over2;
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

