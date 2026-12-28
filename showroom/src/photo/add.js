// Add page: turns phone and 360 camera files into a car the lot can show. Everything is processed on this computer.
import { SEATS, SHOTS, MAX_CARS, frameName, trackAt } from './schema.js';
import { openVideo, scan, pick } from './film.js';

const $ = (s) => document.querySelector(s), N = 48, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const k in o) { if (k === 'class') e.className = o[k]; else if (k.startsWith('on')) e[k] = o[k]; else if (o[k] === true) e.setAttribute(k, ''); else if (o[k] !== false && o[k] != null) e.setAttribute(k, o[k]); } e.append(...kids.filter((x) => x != null)); return e; };
const KIND = ['เก๋ง', 'กระบะ', 'เอสยูวี', 'แฮตช์แบ็ก', 'คูเป้', 'รถตู้', 'อื่นๆ'], SPIN = { closed: 'ปิดประตูทุกบาน', open: 'เปิดประตูและฝากระโปรง' };
const FIELDS = [['brand', 'ยี่ห้อ', 40, 'เช่น TOYOTA'], ['model', 'รุ่น', 40, 'เช่น YARIS 1.2 G'], ['year', 'ปีรถ', 4, 'เช่น 2021'], ['km', 'เลขไมล์ (กม.)', 9, 'เช่น 48,000'], ['price', 'ราคาขาย (บาท)', 12, 'เช่น 459,000'], ['was', 'ราคาก่อนลด ถ้ามี', 12, ''], ['color', 'สีรถ', 40, 'เช่น ขาว'], ['specs', 'จุดเด่น คั่นด้วยเครื่องหมาย ,', 160, 'เช่น มือเดียว, เข้าศูนย์ตลอด']];
const fresh = () => ({ id: '', sample: false, at: '', cover: null, info: { kind: KIND[0], isNew: '' }, spin: { closed: null, open: null }, inside: {}, shots: { bay: [], marks: [], under: [] } });
let S = fresh(), cur = null, frame = 0, tool = 'spot', sel = null, job = null, saving = false, dirty = false, online = false, drag = null, note = {};

const API = async (path, o = {}) => { const r = await fetch('/__cars' + path, { ...o, headers: { 'x-3dx': '1' } }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'http'), { code: r.status }); return j; };
const status = (t, bad, link) => { const e = $('#st'); e.className = bad ? 'e' : ''; e.replaceChildren(t); if (link) e.append(el('br'), link); };
const num = (v) => Number(String(v || '').replace(/[^\d.]/g, '')) || 0;
const change = () => { dirty = true; };

// ---- pictures
// Pictures that get encoded are drawn on a CPU canvas, which skips a read back from the graphics card.
const CPU = { willReadFrequently: true }, canvas = (w, h) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
async function shrink(src, max) { let b; try { b = await createImageBitmap(src); } catch { throw new Error('picture'); } const k = Math.min(1, max / Math.max(b.width, b.height)); if (k === 1) return b; const c = canvas(b.width * k, b.height * k), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); b.close(); return createImageBitmap(c); }
const tiny = canvas(7, 4), tg = tiny.getContext('2d'); tg.imageSmoothingQuality = 'high';
/** cannot be undone from the saved picture: only 7 x 4 colours survive inside the box */
function fog(g, [cx, cy, w, h]) { const W = g.canvas.width, H = g.canvas.height, x = clamp(cx - w / 2, 0, 1) * W, y = clamp(cy - h / 2, 0, 1) * H, r = clamp(cx + w / 2, 0, 1) * W, b = clamp(cy + h / 2, 0, 1) * H; if (r - x < 1 || b - y < 1) return; tg.clearRect(0, 0, 7, 4); tg.drawImage(g.canvas, x, y, r - x, b - y, 0, 0, 7, 4); g.imageSmoothingEnabled = true; g.drawImage(tiny, 0, 0, 7, 4, x, y, r - x, b - y); }
/** angles between two marked ones are a guess, so the box there is wider */
const guess = (b, f, n) => { const p = trackAt(b.keys, f, n); return !p || b.keys.some((k) => k[0] === f) ? p : [p[0], p[1], p[2] * 1.35, p[3] * 1.35]; };
const fogs = (a, f) => (a.frames ? a.blur.map((b) => guess(b, f, a.n)).filter(Boolean) : a.blur.map((b) => b.box));
function paint(a, f, w, h) { const c = canvas(w, h), g = c.getContext('2d', CPU); g.imageSmoothingQuality = 'high'; g.drawImage(a.frames ? a.frames[f] : a.img, 0, 0, c.width, c.height); for (const b of fogs(a, f)) fog(g, b); return c; }
const drop = (a) => { if (!a) return; for (const b of a.frames || [a.img]) b.close?.(); };

// ---- what is on the stage
const asset = (c = cur) => (!c ? null : c.type === 'spin' ? S.spin[c.k] : c.type === 'in' ? S.inside[c.k] : S.shots[c.k][c.i]) || null;
function targets() { const l = []; for (const k in SPIN) if (S.spin[k]) l.push([{ type: 'spin', k }, k === 'closed' ? 'รอบคัน ปิดประตู' : 'รอบคัน เปิดประตู']); for (const k in SEATS) if (S.inside[k]) l.push([{ type: 'in', k }, SEATS[k]]); for (const k in SHOTS) S.shots[k].forEach((_, i) => l.push([{ type: 'shot', k, i }, SHOTS[k] + (S.shots[k].length > 1 ? ' ' + (i + 1) : '')])); return l; }
const same = (a, b) => a && b && a.type === b.type && a.k === b.k && a.i === b.i;
function show(c) { cur = c; sel = null; if (tool === 'front' && c?.type !== 'in') tool = 'spot'; const a = asset(); if (a?.frames) frame = Math.min(frame, a.n - 1); stage(); }
const cv = $('#cv'), g = cv.getContext('2d');
function draw() {
  const a = asset(); $('#empty').hidden = !!a; cv.style.visibility = a ? '' : 'hidden'; if (!a) return; const k = Math.min(1120 / a.w, 760 / a.h), W = Math.round(a.w * k), H = Math.round(a.h * k); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } g.imageSmoothingQuality = 'high'; g.drawImage(a.frames ? a.frames[frame] : a.img, 0, 0, W, H);
  for (const b of fogs(a, frame)) fog(g, b);
  const box = (b, on) => { g.strokeStyle = on ? '#ffc75e' : 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.setLineDash(on ? [] : [6, 5]); g.strokeRect((b[0] - b[2] / 2) * W, (b[1] - b[3] / 2) * H, b[2] * W, b[3] * H); g.setLineDash([]); };
  if (tool === 'blur') for (const b of a.blur) { const p = a.frames ? guess(b, frame, a.n) : b.box; if (p) box(p, b === sel); } if (drag?.box) box(drag.box, true);
  if (tool === 'front' && a.yaw !== undefined) { const x = (a.yaw / 360 + .5) * W; g.strokeStyle = '#ffc75e'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  if (tool === 'spot') for (const h of a.hot) { const p = a.frames ? trackAt(h.keys, frame, a.n) : h.at; if (!p) continue; g.beginPath(); g.arc(p[0] * W, p[1] * H, 9, 0, 7); g.fillStyle = h === sel ? '#ffb13d' : '#22d3ff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); if (h.t) { g.font = '500 17px Kanit, sans-serif'; const w = g.measureText(h.t).width; g.fillStyle = 'rgba(24,17,54,.86)'; g.fillRect(p[0] * W + 14, p[1] * H - 15, w + 16, 29); g.fillStyle = '#fff'; g.fillText(h.t, p[0] * W + 22, p[1] * H + 6); } }
}
function side(f, n) { const q = Math.round(f / n * 8) % 8; return ['หน้ารถ', 'มุมหน้าฝั่งคนขับ', 'ข้างรถฝั่งคนขับ', 'มุมท้ายฝั่งคนขับ', 'ท้ายรถ', 'มุมท้ายฝั่งซ้าย', 'ข้างรถฝั่งซ้าย', 'มุมหน้าฝั่งซ้าย'][q]; }
function stage() {
  const a = asset(), l = targets(); $('#which').replaceChildren(...l.map(([c, n]) => el('button', { class: 'mini', type: 'button', 'aria-pressed': String(!!same(c, cur)), onclick: () => show(c) }, n)));
  const bar = $('#bar'), t = $('#tool'); bar.replaceChildren(); t.replaceChildren(); if (!a) { $('#items').replaceChildren(); draw(); return; }
  if (a.frames) {
    const lab = el('label', { for: 'fr' }), up = () => { lab.textContent = `มุมที่ ${frame + 1} จาก ${a.n} · ตรงนี้ควรเห็น${side(frame, a.n)}`; }, r = el('input', { type: 'range', id: 'fr', min: 0, max: a.n - 1, value: frame }); r.oninput = () => { frame = +r.value; up(); draw(); }; up();
    bar.append(lab, r, el('div', { class: 'r' }, el('button', { class: 'mini', type: 'button', onclick: () => { turn(a, frame); frame = 0; stage(); } }, 'มุมนี้คือหน้ารถ'), el('button', { class: 'mini', type: 'button', onclick: () => { flip(a); frame = (a.n - frame) % a.n; stage(); } }, 'สลับทิศหมุน'), cur.k === 'closed' ? el('button', { class: 'mini', type: 'button', 'aria-pressed': String(cover() === frame), onclick: () => { S.cover = frame; change(); stage(); } }, 'ใช้มุมนี้เป็นภาพปก') : null));
  }
  const T = [['spot', 'จุดข้อมูล'], ['blur', 'เบลอป้ายหรือใบหน้า']]; if (cur.type === 'in') T.push(['front', 'ตั้งด้านหน้ารถ']);
  t.append(el('div', { class: 'r' }, ...T.map(([k, n]) => el('button', { class: 'mini', type: 'button', 'aria-pressed': String(tool === k), onclick: () => { tool = k; sel = null; stage(); } }, n))), el('div', { class: 'say' }, say(a))); items(a); draw();
}
function say(a) {
  if (tool === 'front') return 'แตะกลางกระจกหน้ารถในภาพ เส้นสีทองคือทิศที่คนดูจะหันไปตอนเข้ามานั่ง'; const more = a.frames && sel;
  if (tool === 'blur') return more ? 'เลื่อนไปมุมถัดไป แล้วลากกรอบคลุมของชิ้นเดิม ทำทุก 3 ถึง 4 มุมจนมองไม่เห็น ระบบเบลอมุมที่อยู่ระหว่างกลางให้เอง' : 'ลากกรอบคลุมป้ายทะเบียน ใบหน้าคน หรือของส่วนตัว ภาพที่บันทึกแล้วย้อนกลับไม่ได้';
  return more ? 'เลื่อนไปมุมอื่นแล้วแตะจุดเดิมอีกครั้ง ทำทุก 3 ถึง 4 มุมจนมองไม่เห็น จุดจะเกาะไปกับรถเอง' : 'แตะบนภาพเพื่อเพิ่มจุดข้อมูล เช่น ล้อ ไฟหน้า หรือรอยที่ผู้ซื้อควรรู้';
}
function items(a) {
  const box = $('#items'), spin = !!a.frames, l = tool === 'blur' ? a.blur : tool === 'spot' ? a.hot : []; const kill = (h) => { (tool === 'blur' ? a.blur : a.hot).splice(l.indexOf(h), 1); if (sel === h) sel = null; change(); stage(); };
  const pickIt = (h) => { sel = h; if (spin && !trackAt(h.keys, frame, a.n)) frame = h.keys[0][0]; stage(); };
  box.replaceChildren(...l.map((h, i) => {
    const seen = spin ? `ทำไว้ ${h.keys.length} มุม` : '', head = el('div', { class: 'r' }, el('span', {}, `${tool === 'blur' ? 'กรอบเบลอ' : 'จุด'} ${i + 1}${seen ? ' · ' + seen : ''}`), spin ? el('button', { class: 'mini', type: 'button', 'aria-pressed': String(h === sel), onclick: () => pickIt(h) }, h === sel ? 'กำลังทำชิ้นนี้' : 'ทำต่อ') : null, el('button', { class: 'mini del', type: 'button', onclick: () => kill(h) }, 'ลบ'));
    if (tool === 'blur') return el('div', { class: 'it' + (h === sel ? ' on' : '') }, head);
    const f = (k, n, m) => { const q = el('input', { type: 'text', maxlength: m, placeholder: n, 'aria-label': n }); q.value = h[k]; q.oninput = () => { h[k] = q.value; change(); draw(); }; return q; }, w = el('input', { type: 'checkbox' }); w.checked = h.warn; w.onchange = () => { h.warn = w.checked; change(); };
    return el('div', { class: 'it' + (h === sel ? ' on' : '') }, head, f('t', 'ชื่อจุด เช่น ล้อหน้าขวา', 60), f('s', 'รายละเอียด เช่น ดอกยางเหลือ 5 มม.', 160), el('label', { class: 'ck' }, w, el('span', {}, 'เป็นตำหนิที่ผู้ซื้อควรรู้')));
  }), ...(sel && spin ? [el('button', { class: 'mini', type: 'button', onclick: () => { sel = null; stage(); } }, tool === 'blur' ? 'เริ่มกรอบเบลอชิ้นใหม่' : 'เริ่มจุดใหม่')] : []));
}
const remap = (a, f) => { for (const l of [a.hot, a.blur]) for (const h of l) for (const k of h.keys) k[0] = f(k[0]); if (a === S.spin.closed && S.cover != null) S.cover = f(S.cover); change(); };
function turn(a, s) { a.frames = [...a.frames.slice(s), ...a.frames.slice(0, s)]; remap(a, (f) => (f - s + a.n) % a.n); }
function flip(a) { a.frames = [a.frames[0], ...a.frames.slice(1).reverse()]; remap(a, (f) => (a.n - f) % a.n); }
const cover = () => { const a = S.spin.closed; return S.cover != null && S.cover < a.n ? S.cover : Math.round(a.n * .1) % a.n; };

const at = (e) => { const r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };
const key = (h, k) => { const i = h.keys.findIndex((q) => q[0] === k[0]); if (i >= 0) h.keys[i] = k; else h.keys.push(k); };
cv.onpointerdown = (e) => { const a = asset(); if (!a || saving) return; e.preventDefault(); document.activeElement?.blur?.(); try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } drag = { p: at(e) }; };
cv.onpointermove = (e) => { if (!drag) return; const p = at(e), o = drag.p; if (tool === 'front') { asset().yaw = (p[0] - .5) * 360; draw(); } if (tool === 'blur') { drag.box = [(p[0] + o[0]) / 2, (p[1] + o[1]) / 2, Math.abs(p[0] - o[0]), Math.abs(p[1] - o[1])]; draw(); } };
cv.onpointercancel = () => { drag = null; draw(); };
cv.onpointerup = (e) => {
  const a = asset(), d = drag; drag = null; if (!a || !d) return; const p = at(e);
  if (tool === 'front') { a.yaw = (p[0] - .5) * 360; change(); stage(); return; }
  if (tool === 'blur') { const b = d.box; if (!b || b[2] < .008 || b[3] < .008) { draw(); return; } if (a.frames) { if (!sel) a.blur.push(sel = { keys: [] }); key(sel, [frame, ...b]); } else a.blur.push(sel = { box: b }); change(); stage(); return; }
  const near = a.hot.find((h) => { const q = a.frames ? trackAt(h.keys, frame, a.n) : h.at; return q && h !== sel && Math.hypot((q[0] - p[0]) * a.w / a.h, q[1] - p[1]) < .02; }); if (near) { sel = near; stage(); return; }
  if (sel && a.frames) key(sel, [frame, ...p]); else if (sel) sel.at = p; else a.hot.push(sel = { t: '', s: '', warn: false, keys: [[frame, ...p]], at: p }); change(); stage(); if (!sel.t) $('#items .it.on input')?.focus();
};

// ---- taking files in
const WHY = { decode: 'เปิดวิดีโอนี้ไม่ได้ค่ะ ถ้าถ่ายจาก iPhone ให้ตั้งกล้องเป็นแบบ "เข้ากันได้มากที่สุด" แล้วถ่ายใหม่ หรือแปลงเป็น MP4 (H.264) ก่อน', timeout: 'อ่านวิดีโอนานเกินไปค่ะ ลองตัดให้สั้นลง หรือแปลงเป็น MP4 (H.264) ก่อน', short: 'วิดีโอสั้นเกินไปค่ะ ต้องยาวอย่างน้อย 8 วินาที', few: 'ภาพน้อยเกินไปค่ะ ต้องมีอย่างน้อย 12 ภาพรอบคัน', sizes: 'ภาพรอบคันต้องมีขนาดเท่ากันทุกภาพค่ะ', picture: 'เปิดภาพนี้ไม่ได้ค่ะ ใช้ไฟล์ JPG หรือ PNG', pano: 'ภาพนี้ไม่ใช่ภาพ 360 องศาแบบเต็มค่ะ ความกว้างต้องเป็น 2 เท่าของความสูงพอดี' };
const why = (e) => WHY[e.message] || 'ทำไม่สำเร็จค่ะ ลองเลือกไฟล์ใหม่อีกครั้ง';
const isVideo = (f) => f.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
async function run(k, f) { if (job || saving) return; const me = job = { k, p: 0, t: '' }; note[k] = null; lists(); const tick = (p, t) => { if (me.cancel) throw new Error('cancel'); me.p = p; if (t) me.t = t; const i = document.getElementById('jp'), n = document.getElementById('jt'); if (i) i.style.width = p * 100 + '%'; if (n && t) n.textContent = t; }; try { await f(tick); change(); } catch (e) { if (e.message !== 'cancel') { console.warn(e); note[k] = ['e', why(e)]; } } job = null; lists(); stage(); }
const takeSpin = (k, list) => run('spin-' + k, async (tick) => {
  let r, warn = ''; if (list.length === 1 && isVideo(list[0])) {
    tick(0, 'กำลังเปิดวิดีโอ'); const v = await openVideo(list[0]); try { if (v.duration < 8) throw new Error('short'); const s = await scan(v, (p) => tick(p * .4, 'กำลังดูเส้นทางเดิน')); r = await pick(v, s, N, (p) => tick(.4 + p * .6, 'กำลังเลือกภาพที่คมที่สุด')); if (s.dir < 0) r.frames = [r.frames[0], ...r.frames.slice(1).reverse()]; warn = !s.closed ? 'ดูเหมือนยังเดินไม่ครบรอบ ภาพสุดท้ายไม่ตรงกับภาพแรก ลองหมุนดูว่ากระโดดไหม' : !s.even ? 'ฉากหลังเรียบจนวัดความเร็วเดินไม่ได้ จึงแบ่งภาพตามเวลาแทน' : ''; } finally { v.close(); }
  } else {
    const l = [...list].filter((f) => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); if (l.length < 12) throw new Error('few'); const n = Math.min(l.length, 96), fr = []; try { for (let i = 0; i < n; i++) { tick(i / n, 'กำลังอ่านภาพ'); fr.push(await shrink(l[Math.floor(i * l.length / n)], 1440)); if (fr[i].width !== fr[0].width || fr[i].height !== fr[0].height) throw new Error('sizes'); } } catch (e) { fr.forEach((b) => b.close()); throw e; } r = { frames: fr, w: fr[0].width, h: fr[0].height }; warn = 'ลองเลื่อนดูทีละมุม ถ้าด้านซ้ายขวาไม่ตรงกับข้อความ ให้กด "สลับทิศหมุน"';
  }
  drop(S.spin[k]); if (k === 'closed') S.cover = null; S.spin[k] = { n: r.frames.length, w: r.w, h: r.h, frames: r.frames, hot: [], blur: [] }; note['spin-' + k] = warn ? ['n', warn] : null; frame = 0; tool = 'spot'; sel = null; cur = { type: 'spin', k };
});
const takeSeat = (k, list) => run('in-' + k, async (tick) => {
  tick(.2, 'กำลังอ่านภาพ'); const b = await shrink(list[0], 6144); if (Math.abs(b.width / b.height - 2) > .02) { b.close(); throw new Error('pano'); } drop(S.inside[k]); S.inside[k] = { img: b, w: b.width, h: b.height, yaw: 0, hot: [], blur: [] }; note['in-' + k] = b.width < 5000 ? ['n', `ภาพกว้าง ${b.width} จุด ใช้ได้แต่จะไม่คมเวลาซูม แนะนำกล้องที่ถ่ายได้ 8K`] : null; cur = { type: 'in', k }; tool = 'front'; sel = null;
});
const takeShots = (k, list) => run('shot-' + k, async (tick) => {
  const l = [...list]; let bad = 0; for (let i = 0; i < l.length && S.shots[k].length < 20; i++) { tick(i / l.length, 'กำลังอ่านภาพ'); try { const b = await shrink(l[i], 2048); S.shots[k].push({ img: b, w: b.width, h: b.height, title: '', note: '', warn: k === 'marks', hot: [], blur: [] }); } catch { bad++; } } if (bad) note['shot-' + k] = ['e', `เปิดไม่ได้ ${bad} ภาพค่ะ ใช้ไฟล์ JPG หรือ PNG`]; if (S.shots[k].length) { cur = { type: 'shot', k, i: S.shots[k].length - 1 }; tool = 'spot'; sel = null; }
});

function zone(k, title, accept, multiple, has, take, remove, extra) {
  const inp = el('input', { type: 'file', accept, multiple, 'aria-label': 'เลือกไฟล์ ' + title, 'data-k': k }); inp.onchange = () => { if (inp.files.length) take(inp.files); inp.value = ''; };
  const working = job?.k === k, z = el('div', { class: 'z' + (has ? ' has' : '') }, el('div', { class: 'h' }, el('b', {}, title), has ? el('span', { class: 'fine' }, has) : null, working ? el('button', { class: 'mini', type: 'button', onclick: () => { job.cancel = true; } }, 'หยุด') : el('label', { class: 'pickf' }, has && !multiple ? 'เปลี่ยนไฟล์' : has && k.startsWith('shot') ? 'เพิ่มภาพ' : has ? 'เปลี่ยนไฟล์' : 'เลือกไฟล์', inp), has && remove && !working ? el('button', { class: 'mini del', type: 'button', onclick: remove }, 'เอาออก') : null));
  if (working) z.append(el('div', { class: 'fine', id: 'jt' }, job.t || 'กำลังเตรียมไฟล์'), el('div', { class: 'pr' }, el('i', { id: 'jp', style: `width:${job.p * 100}%` }))); if (note[k]) z.append(el('div', { class: note[k][0], role: 'status' }, note[k][1])); if (extra) z.append(...extra);
  z.ondragover = (e) => { e.preventDefault(); z.classList.add('over'); }; z.ondragleave = () => z.classList.remove('over'); z.ondrop = (e) => { e.preventDefault(); z.classList.remove('over'); if (e.dataTransfer.files.length) take(e.dataTransfer.files); }; return z;
}
const off = (c) => { const a = asset(c); if (!a || !confirm('เอาภาพชุดนี้ออกไหม จุดข้อมูลกับกรอบเบลอที่ทำไว้จะหายไปด้วย')) return; drop(a); if (c.type === 'spin') S.spin[c.k] = null; else if (c.type === 'in') delete S.inside[c.k]; else S.shots[c.k].splice(c.i, 1); if (!asset()) cur = targets()[0]?.[0] || null; else if (cur.type === 'shot' && c.type === 'shot' && cur.k === c.k && cur.i >= c.i) cur = targets()[0]?.[0] || null; sel = null; change(); lists(); stage(); };
function lists() {
  $('#zSpin').replaceChildren(...Object.entries(SPIN).map(([k, n]) => { const a = S.spin[k]; return zone('spin-' + k, n + (k === 'open' ? ' (มีก็ได้ ไม่มีก็ได้)' : ''), 'video/*,image/*', true, a && `${a.n} มุม`, (f) => takeSpin(k, f), () => off({ type: 'spin', k })); }));
  $('#zIn').replaceChildren(...Object.entries(SEATS).map(([k, n]) => { const a = S.inside[k]; return zone('in-' + k, n, 'image/*', false, a && 'พร้อมแล้ว', (f) => takeSeat(k, f), () => off({ type: 'in', k })); }));
  $('#zShots').replaceChildren(...Object.entries(SHOTS).map(([k, n]) => zone('shot-' + k, n, 'image/*', true, S.shots[k].length && `${S.shots[k].length} ภาพ`, (f) => takeShots(k, f), null, S.shots[k].map((p, i) => {
    const c = el('canvas', { width: 208, height: 132, onclick: () => show({ type: 'shot', k, i }), title: 'แสดงทางขวา' }), q = c.getContext('2d'), s = Math.max(208 / p.w, 132 / p.h); q.drawImage(p.img, (208 - p.w * s) / 2, (132 - p.h * s) / 2, p.w * s, p.h * s);
    const f = (x, m, t) => { const e = el('input', { type: 'text', maxlength: m, placeholder: t, 'aria-label': t }); e.value = p[x]; e.oninput = () => { p[x] = e.value; change(); }; return e; }, w = el('input', { type: 'checkbox' }); w.checked = p.warn; w.onchange = () => { p.warn = w.checked; change(); };
    return el('div', { class: 'ph' }, c, el('div', { class: 'g' }, f('title', 60, 'ชื่อภาพ เช่น กันชนหลัง'), f('note', 200, 'รายละเอียด เช่น รอยขูดยาว 6 ซม.'), el('div', { class: 'r' }, el('label', { class: 'ck' }, w, el('span', {}, 'เป็นตำหนิ')), el('button', { class: 'mini del', type: 'button', onclick: () => off({ type: 'shot', k, i }) }, 'เอาออก'))));
  }))));
}

// ---- car facts
function form() {
  const F = $('#info'); const wrap = (n, e, w) => el('label', { class: w ? 'w' : '' }, n, e), pickList = (k, l) => { const s = el('select', { name: k }, ...l.map(([v, t]) => el('option', { value: v }, t))); s.value = S.info[k] ?? l[0][0]; s.onchange = () => { S.info[k] = s.value; change(); }; return s; };
  F.replaceChildren(wrap('ประเภทการขาย', pickList('isNew', [['', 'มือสอง'], ['1', 'รถใหม่']])), wrap('ทรงรถ', pickList('kind', KIND.map((k) => [k, k]))), ...FIELDS.map(([k, n, m, ph]) => { const e = el('input', { type: 'text', name: k, maxlength: m, placeholder: ph, inputmode: /year|km|price|was/.test(k) ? 'numeric' : null }); e.value = S.info[k] ?? ''; e.oninput = () => { S.info[k] = e.value; e.classList.remove('bad'); change(); }; if (/km|price|was/.test(k)) e.onblur = () => { const v = num(e.value); e.value = S.info[k] = v ? v.toLocaleString('en-US') : ''; }; return wrap(n, e, k === 'specs'); }), (() => { const e = el('textarea', { name: 'pitch', maxlength: 240, rows: 2, placeholder: 'เช่น รถบ้านมือเดียว ขับในเมือง ดูแลตามระยะ' }); e.value = S.info.pitch ?? ''; e.oninput = () => { S.info.pitch = e.value; change(); }; return wrap('ประโยคที่น้องออร่าใช้แนะนำรถ', e, true); })()); F.onsubmit = (e) => e.preventDefault();
}

// ---- cars already saved
async function garage() {
  const box = $('#cars'); let l; try { l = (await API('')).cars; online = true; } catch { online = false; box.hidden = false; box.replaceChildren(el('h2', {}, 'ยังบันทึกไม่ได้'), el('p', { class: 'fine' }, 'หน้านี้บันทึกรถได้เฉพาะตอนเปิดจากเครื่องที่รันลานจอดอยู่ (npm run dev) แล้วเข้าผ่าน localhost')); return; }
  box.hidden = !l.length; const real = l.filter((c) => !c.sample).length;
  box.replaceChildren(el('h2', {}, `ชุดภาพที่เตรียมไว้ ${real} จาก ${MAX_CARS} ชุด`), ...l.map((c) => el('div', { class: 'cl' }, el('img', { src: `./cars/${c.id}/${c.thumb}`, alt: '' }), el('div', {}, el('b', {}, `${c.brand} ${c.model}`), el('div', { class: 'fine' }, c.sample ? 'ตัวอย่างจากภาพจำลอง' : `${c.price.toLocaleString('en-US')} บาท`)), el('div', { class: 'r' }, el('button', { class: 'mini', type: 'button', onclick: () => edit(c) }, 'แก้ไข'), el('button', { class: 'mini del', type: 'button', onclick: () => remove(c) }, 'เอาชุดภาพออก')))));
}
async function remove(c) { if (job || saving || !confirm(`เอาชุดภาพ ${c.brand} ${c.model} ออกไหม ถ้านำเข้าหลังบ้านแล้ว รูปของรถคันนั้นจะหายจากลานด้วย ไฟล์จะย้ายไปเก็บที่โฟลเดอร์ .removed-cars`)) return; try { await API('/' + c.id, { method: 'DELETE' }); if (S.id === c.id) S.id = ''; status(`เอา ${c.brand} ${c.model} ออกแล้ว`); } catch { status('เอาออกไม่สำเร็จค่ะ ลองอีกครั้ง', true); } garage(); }
async function edit(c) {
  if (job || saving || (dirty && !confirm('งานที่ทำค้างไว้ยังไม่ได้บันทึก จะเปิดคันนี้แทนไหม'))) return; const me = job = { k: 'edit' }, base = `./cars/${c.id}/`; status('กำลังเปิดรถคันนี้'); lists();
  const T = fresh(), img = async (f) => { const r = await fetch(base + f, { cache: 'no-store' }); if (!r.ok) throw new Error('picture'); return createImageBitmap(await r.blob()); };
  try {
    T.id = c.id; T.sample = c.sample; T.at = c.at; T.info = { ...c, isNew: c.isNew ? '1' : '', year: c.year || '', km: c.km ? c.km.toLocaleString('en-US') : '', price: c.price.toLocaleString('en-US'), was: c.was ? c.was.toLocaleString('en-US') : '', specs: c.specs.join(', ') };
    for (const k in SPIN) { const s = c.spin[k]; if (s) T.spin[k] = { n: s.n, w: s.w, h: s.h, blur: [], hot: s.hot.map((h) => ({ ...h, keys: h.keys.map((q) => [...q]) })), frames: await Promise.all(Array.from({ length: s.n }, (_, i) => img(frameName(s, i)))) }; }
    for (const p of c.inside) { const b = await img(p.file); T.inside[p.seat] = { img: b, w: b.width, h: b.height, yaw: p.yaw, blur: [], hot: p.hot.map((h) => ({ ...h, at: [h.u, h.v] })) }; }
    for (const k in SHOTS) for (const p of c.shots[k]) T.shots[k].push({ ...p, img: await img(p.file), blur: [], hot: p.hot.map((h) => ({ ...h, at: [h.x, h.y] })) });
    for (const [q] of targets()) drop(asset(q)); S = T; cur = targets()[0]?.[0]; frame = 0; sel = null; note = {}; dirty = false; form(); status(`เปิด ${c.brand} ${c.model} แล้ว แก้เสร็จกดบันทึก จะทับของเดิม`);
  } catch { status('เปิดรถคันนี้ไม่สำเร็จค่ะ ไฟล์ภาพอาจหายไป', true); } if (job === me) job = null; lists(); stage(); $('#info').scrollIntoView({ block: 'center' });
}

// ---- save
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24), rnd = () => Math.random().toString(36).slice(2, 6).padEnd(4, '0');
async function save() {
  if (saving || job) return; const I = S.info, bad = ['brand', 'model', 'price'].filter((k) => (k === 'price' ? !num(I.price) : !String(I[k] || '').trim()));
  document.querySelectorAll('#info .bad').forEach((e) => e.classList.remove('bad')); if (bad.length) { bad.forEach((k) => $(`#info [name=${k}]`).classList.add('bad')); $(`#info [name=${bad[0]}]`).focus(); return status('กรอกยี่ห้อ รุ่น และราคาขายก่อนค่ะ', true); }
  if (!S.spin.closed) return status('ยังไม่มีภาพรอบคันแบบปิดประตูค่ะ ใส่วิดีโอเดินรอบรถก่อน', true); if (!$('#ok').checked) return status('ตรวจว่าเบลอป้ายทะเบียนและใบหน้าครบแล้ว จากนั้นติ๊กช่องยืนยันค่ะ', true); if (!online) return status('บันทึกไม่ได้ เพราะหน้านี้ไม่ได้เปิดจากเครื่องที่รันลานจอดค่ะ', true);
  saving = true; dirty = false; $('#save').disabled = true; const id = S.id || [slug(`${I.brand} ${I.model}`) || 'rot', rnd()].join('-'), v = rnd(); let done = 0; const all = Object.values(S.spin).reduce((s, a) => s + (a ? a.n + 1 : 0), 1) + Object.keys(S.inside).length * 2 + Object.values(S.shots).flat().length;
  // a hidden tab makes each encode wait about a second, so several run side by side
  const busy = new Set(), send = async (name, c, q) => { const b = await c.convertToBlob({ type: 'image/webp', quality: q }); if (b.type !== 'image/webp') throw new Error('webp'); await API(`/${id}/${name}`, { method: 'PUT', body: b }); done++; status(`กำลังบันทึก ${Math.round(done / all * 100)}%`); };
  const put = async (name, c, q = .82) => { const j = send(name, c, q); busy.add(j); j.then(() => busy.delete(j), () => {}); if (busy.size >= 8) await Promise.race(busy); return name; };
  const tidy = (h) => ({ t: h.t.trim(), s: h.s.trim(), warn: h.warn });
  try {
    const j = { sample: S.sample, at: S.at || new Date().toLocaleDateString('sv-SE'), brand: I.brand, model: I.model, year: num(I.year), km: num(I.km), kind: I.kind, isNew: !!I.isNew, price: num(I.price), was: num(I.was), color: I.color, specs: String(I.specs || '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean), pitch: I.pitch, spin: {}, inside: [], shots: {} };
    for (const k in SPIN) {
      const a = S.spin[k]; if (!a) continue; const cols = 8, rows = Math.ceil(a.n / cols), cw = Math.floor(Math.min(512, 4096 / rows * a.w / a.h)), ch = Math.round(cw * a.h / a.w), at = canvas(cw * cols, ch * rows), ag = at.getContext('2d', CPU); ag.imageSmoothingQuality = 'high'; const s = { n: a.n, w: a.w, h: a.h, pre: `${k}-${v}`, ext: 'webp', cols, rows, atlas: `${k}-${v}-all.webp`, hot: a.hot.filter((h) => h.t.trim()).map((h) => ({ ...tidy(h), keys: h.keys })) };
      for (let i = 0; i < a.n; i++) { const c = paint(a, i, a.w, a.h); ag.drawImage(c, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); await put(frameName(s, i), c); } await put(s.atlas, at, .8); j.spin[k] = s;
    }
    { const a = S.spin.closed, f = cover(), c = canvas(640, 360), q = c.getContext('2d', CPU), k = Math.max(640 / a.w, 360 / a.h); q.imageSmoothingQuality = 'high'; q.drawImage(paint(a, f, a.w, a.h), (640 - a.w * k) / 2, (360 - a.h * k) / 2, a.w * k, a.h * k); j.thumb = await put(`thumb-${v}.webp`, c, .84); }
    for (const k in S.inside) { const a = S.inside[k]; j.inside.push({ seat: k, yaw: a.yaw, file: await put(`in-${k}-${v}.webp`, paint(a, 0, a.w, a.h)), small: await put(`in-${k}-${v}-s.webp`, paint(a, 0, 2048, 1024), .76), hot: a.hot.filter((h) => h.t.trim()).map((h) => ({ ...tidy(h), u: h.at[0], v: h.at[1] })) }); }
    for (const k in SHOTS) { j.shots[k] = []; for (let i = 0; i < S.shots[k].length; i++) { const a = S.shots[k][i]; j.shots[k].push({ file: await put(`${k}-${v}-${i}.webp`, paint(a, 0, a.w, a.h)), w: a.w, h: a.h, title: a.title, note: a.note, warn: a.warn, hot: a.hot.filter((h) => h.t.trim()).map((h) => ({ ...tidy(h), x: h.at[0], y: h.at[1] })) }); } }
    await Promise.all(busy); await API(`/${id}/car.json`, { method: 'PUT', body: JSON.stringify(j) }); S.id = id; S.at = j.at; const lost = [...Object.values(S.spin).filter(Boolean), ...Object.values(S.inside), ...Object.values(S.shots).flat()].reduce((n, a) => n + a.hot.filter((h) => !h.t.trim()).length, 0);
    status(`บันทึกชุดภาพ ${I.brand} ${I.model} แล้ว ขั้นสุดท้าย เปิดหลังบ้านแล้วกด นำเข้าชุดภาพ 360${lost ? ` ข้ามจุดที่ยังไม่มีชื่อ ${lost} จุด` : ''}`, false, el('a', { class: 'gold', href: './admin' }, 'ไปหลังบ้าน')); garage();
  } catch (e) { dirty = true; console.warn(e); status(e.code === 409 ? `เก็บชุดภาพได้ ${MAX_CARS} ชุดค่ะ ต้องเอาชุดที่ไม่ใช้แล้วออกก่อน` : 'บันทึกไม่สำเร็จค่ะ งานที่ทำไว้ยังอยู่ครบ กดบันทึกอีกครั้งได้เลย', true); }
  saving = false; $('#save').disabled = false;
}
$('#save').onclick = save; addEventListener('beforeunload', (e) => { if (dirty || saving) e.preventDefault(); }); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => e.preventDefault());
document.addEventListener('keydown', (e) => { const a = asset(); if (!a?.frames || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return; e.preventDefault(); frame = (frame + (e.key === 'ArrowRight' ? 1 : -1) + a.n) % a.n; stage(); });
form(); lists(); stage(); garage(); if (import.meta.env.DEV) window.add = { get S() { return S; }, get job() { return job; }, sample() { S.sample = true; } };
