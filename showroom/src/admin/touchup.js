// Two jobs done with a finger on a photo: hiding number plates and faces, and correcting what counts as the car.
import { $, esc, ic, jpeg, sheet, toast } from './dom.js';
import { api } from './api.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const open = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('เปิดรูปไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่')); i.src = src; });
/** Squeezes the area to a handful of colours: nothing can be read back from it. */
function smear(g, x, y, w, h) { const t = document.createElement('canvas'), n = w > h ? [5, 2] : [2, 4]; [t.width, t.height] = n; const q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(g.canvas, x, y, w, h, 0, 0, ...n); g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(t, x, y, w, h); g.restore(); }

/**
 * Shows every photo once. Boxes are suggested where a plate is expected; people add, move or drop them.
 * @param list [{ id, file, w, h, name, boxes }]
 * @returns { seen: true when every photo was looked at, changed: ids that were blurred }
 */
export function review(list) {
  const changed = new Set(); return sheet(`<div class="rev"><header><b data-n></b><span class="fine" data-name></span></header><div class="pic"><img alt=""><div class="bx"></div></div><p class="tipl"><span data-tip></span></p><div class="row"><button class="ghost" data-prev>${ic.back}<span>ก่อนหน้า</span></button><button class="gold" data-next></button></div></div>`, async (box, close) => {
    const img = $('img', box), layer = $('.bx', box), nb = $('[data-next]', box), pb = $('[data-prev]', box), pic = $('.pic', box), seen = new Set(); let i = 0, B = [], busy = false; const all = list.map((p) => p.boxes.map((b) => [...b]));
    const label = () => { nb.textContent = busy ? 'กำลังบันทึก' : B.length ? `เบลอ ${B.length} จุด แล้ว${i < list.length - 1 ? 'ไปต่อ' : 'จบ'}` : i < list.length - 1 ? 'ไม่มีอะไรต้องปิด' : 'ไม่มีอะไรต้องปิด จบ'; nb.disabled = busy; pb.disabled = busy || !i; $('[data-tip]', box).textContent = B.length ? 'กรอบคือจุดที่จะเบลอ ลากย้ายได้ กดกากบาทถ้าไม่ใช่' : 'เห็นป้ายทะเบียนหรือหน้าคน ให้ลากนิ้วคลุมตรงนั้น'; };
    const paint = () => { layer.innerHTML = B.map(([x, y, w, h], k) => `<i data-k="${k}" style="left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%"><button aria-label="เอากรอบนี้ออก" data-d="${k}">×</button></i>`).join(''); label(); };
    const show = async () => { const p = list[i]; B = all[i]; $('[data-n]', box).textContent = `รูปที่ ${i + 1} จาก ${list.length}`; $('[data-name]', box).textContent = p.name; pic.style.aspectRatio = `${p.w}/${p.h}`; pic.style.setProperty('--r', p.w / p.h); busy = true; label(); layer.innerHTML = ''; img.removeAttribute('src'); try { const im = await open('./' + p.file); img.src = im.src; busy = false; paint(); } catch (e) { busy = false; label(); toast(e.message, { bad: true }); } };
    let d = null; const at = (e) => { const r = layer.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]; };
    layer.onpointerdown = (e) => { if (busy) return; const x = e.target.closest('[data-d]'); if (x) { B.splice(+x.dataset.d, 1); paint(); return; } const k = e.target.closest('i')?.dataset.k, p = at(e); layer.setPointerCapture(e.pointerId); if (k !== undefined) d = { k: +k, p, b: [...B[k]] }; else { B.push([...p, 0, 0]); d = { k: B.length - 1, p, fresh: true }; } e.preventDefault(); };
    layer.onpointermove = (e) => { if (!d) return; const p = at(e); if (d.fresh) B[d.k] = [Math.min(p[0], d.p[0]), Math.min(p[1], d.p[1]), Math.abs(p[0] - d.p[0]), Math.abs(p[1] - d.p[1])]; else B[d.k] = [clamp(d.b[0] + p[0] - d.p[0], 0, 1 - d.b[2]), clamp(d.b[1] + p[1] - d.p[1], 0, 1 - d.b[3]), d.b[2], d.b[3]]; paint(); };
    layer.onpointerup = layer.onpointercancel = () => { if (!d) return; const b = B[d.k]; if (d.fresh && (b[2] < .012 || b[3] < .012)) B.splice(d.k, 1); d = null; paint(); };
    pb.onclick = () => { if (i && !busy) { i--; show(); } };
    nb.onclick = async () => {
      if (busy || !img.src) return; const p = list[i]; if (B.length) { busy = true; label(); try { const im = await open('./' + p.file), c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); for (const [x, y, w, h] of B) smear(g, Math.floor(x * c.width), Math.floor(y * c.height), Math.max(2, Math.ceil(w * c.width)), Math.max(2, Math.ceil(h * c.height))); const car = await api.editPhoto(p.id, { was: p.file }, await jpeg(c, .92)); p.file = car.photos[car.photo_ids.indexOf(p.id)].file; changed.add(p.id); all[i] = []; } catch (e) { busy = false; label(); toast(e.message, { bad: true }); return; } busy = false; }
      seen.add(i); if (i < list.length - 1) { i++; show(); } else close({ seen: seen.size === list.length, changed });
    }; box.addEventListener('close-now', () => close({ seen: false, changed })); show();
  }, { wide: true }).then((r) => r || { seen: false, changed });
}

/** Finger over what was cut off or left on. @returns Int8Array W x H (1 = car, -1 = not), or undefined when closed */
export function brush(photo, view, before) {
  const { W, H } = view, M = before ? Int8Array.from(before) : new Int8Array(W * H); return sheet(`<div class="rev"><header><b>แก้ขอบรถ</b><span class="fine">${esc(photo.name)}</span></header><div class="pic" style="aspect-ratio:${photo.w}/${photo.h};--r:${photo.w / photo.h}"><img alt="" src="./${esc(photo.file)}"><canvas width="${W}" height="${H}"></canvas></div><p class="tipl">สีฟ้าคือส่วนที่ระบบคิดว่าเป็นรถ ระบายเฉพาะตรงที่ผิดก็พอ</p><div class="row"><button class="ghost" data-m="1" aria-pressed="true">เป็นรถ</button><button class="ghost" data-m="-1" aria-pressed="false">ไม่ใช่รถ</button><button class="gold" data-ok>ใช้ตามนี้</button></div></div>`, (box, close) => {
    const c = $('canvas', box), g = c.getContext('2d'); let mode = 1, on = false, used = !!before; const paint = () => { const o = new ImageData(W, H); for (let i = 0; i < W * H; i++) { const v = M[i] || (view.mask[i] ? 2 : 0); if (v) o.data.set(v === 2 ? [90, 210, 255, 70] : v > 0 ? [90, 255, 170, 150] : [255, 90, 100, 150], i * 4); } g.putImageData(o, 0, 0); }; paint();
    const dab = (e) => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H, R = W * .018; for (let v = Math.max(0, Math.floor(y - R)); v <= Math.min(H - 1, y + R); v++) for (let u = Math.max(0, Math.floor(x - R)); u <= Math.min(W - 1, x + R); u++) if ((u - x) ** 2 + (v - y) ** 2 <= R * R) M[v * W + u] = mode; used = true; paint(); };
    c.onpointerdown = (e) => { on = true; c.setPointerCapture(e.pointerId); dab(e); e.preventDefault(); }; c.onpointermove = (e) => on && dab(e); c.onpointerup = c.onpointercancel = () => (on = false);
    box.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { mode = +b.dataset.m; box.querySelectorAll('[data-m]').forEach((q) => q.setAttribute('aria-pressed', q === b)); })); $('[data-ok]', box).onclick = () => close(used ? M : undefined);
  }, { wide: true });
}
