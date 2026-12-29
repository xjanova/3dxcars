// Runs the scanner for one car and keeps its worker, so blurring a plate later only means wrapping the car again.
import ScanWorker from '../scan/worker.js?worker';
import { api, S, Fail } from './api.js';
import { shapeOf } from './advice.js';

export const STEPS = { get: 'กำลังเปิดรูป', look: 'กำลังดูรูปทีละใบ', kind: 'กำลังดูว่าเป็นรถทรงไหน', cut: 'กำลังแยกรถออกจากพื้นหลัง', shape: 'กำลังทาบโครงรถกับทุกรูป', skin: 'กำลังห่อรถด้วยรูปจริง', send: 'กำลังบันทึก' };
const SPAN = { get: [0, .06], look: [.06, .12], kind: [.10, .12], cut: [.12, .26], shape: [.26, .88], skin: [.88, .95], send: [.95, 1] };
export const WHY = { few: 'รูปรอบคันยังไม่พอ ต้องมีอย่างน้อย 6 มุม', size: 'รูปแต่ละใบขนาดไม่เท่ากัน ลองสร้างใหม่อีกครั้ง', shape: 'ยังแยกตัวรถจากพื้นหลังไม่ได้ ลองถ่ายใหม่ให้เห็นรถทั้งคัน ไม่มีรถคันอื่นชิด และแสงไม่ย้อน', kind: 'เลือกทรงรถก่อน แล้วกดสร้างอีกครั้ง', block: 'เปิดโครงรถไม่ได้ ลองใหม่ หรือลบโครงนี้แล้วเพิ่มใหม่', mould: 'โหลดโครงรถไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่', picture: 'เปิดรูปบางใบไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่' };

/** `deg` = the bearing the phone measured; `said` = the side somebody pointed at; `at` = where the scanner thinks a loose picture was taken. A guess is never fed back in as a fact. */
export const lapOf = (car) => car.photos.map((p, i) => ({ ...p, id: car.photo_ids[i], at: car.scan_views?.find((v) => v.photo === car.photo_ids[i])?.deg, deg: /^a\d+$/.test(p.role || '') ? +p.role.slice(1) : null, n: /^f\d+/.test(p.role || '') ? parseInt(p.role.slice(1), 10) : null, said: /^f\d+-\d+$/.test(p.role || '') ? +p.role.split('-')[1] : null })).filter((p) => p.section === 'around').sort((a, b) => (a.deg ?? 1e4 + (a.n ?? 0)) - (b.deg ?? 1e4 + (b.n ?? 0)));

/** Pictures of different formats share one frame: each one whole, its edges drawn out over the rest. `win` = where the picture really is, in parts of the frame. */
const frameOf = (list) => { const r = list.map((p) => p.w / p.h), a = r.map((x) => r.filter((y) => Math.abs(y / x - 1) < .012).length), top = a.indexOf(Math.max(...a)); return r[top]; };
const winOf = (p, asp) => { const r = p.w / p.h; if (Math.abs(r / asp - 1) < .012) return null; const w = Math.min(1, r / asp), h = Math.min(1, asp / r); return [(1 - w) / 2, (1 - h) / 2, (1 + w) / 2, (1 + h) / 2]; };
function fill(b, win, W, H) {
  const c = new OffscreenCanvas(W, H), g = c.getContext('2d'), x = Math.round(win[0] * W), y = Math.round(win[1] * H), w = W - 2 * x, h = H - 2 * y; g.imageSmoothingQuality = 'high';
  if (y) { g.drawImage(b, 0, 0, b.width, 2, 0, 0, W, y + 1); g.drawImage(b, 0, b.height - 2, b.width, 2, 0, H - y - 1, W, y + 1); } if (x) { g.drawImage(b, 0, 0, 2, b.height, 0, 0, x + 1, H); g.drawImage(b, b.width - 2, 0, 2, b.height, W - x - 1, 0, x + 1, H); } g.drawImage(b, x, y, w, h); b.close(); return c.transferToImageBitmap();
}
/** an outline of the frame -> of the picture alone, and back */
const crop = (m, W, H, [x0, y0, x1, y1]) => { const w = Math.round((x1 - x0) * W), h = Math.round((y1 - y0) * H), X = Math.round(x0 * W), Y = Math.round(y0 * H), o = new m.constructor(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = m[Math.min(H - 1, y + Y) * W + Math.min(W - 1, x + X)]; return { mask: o, W: w, H: h }; };
const uncrop = (m, W, H, win) => { const c = crop(new Uint8Array(W * H), W, H, win), X = Math.round(win[0] * W), Y = Math.round(win[1] * H), o = new m.constructor(W * H); for (let y = 0; y < c.H && y + Y < H; y++) for (let x = 0; x < c.W && x + X < W; x++) o[(y + Y) * W + x + X] = m[y * c.W + x]; return o; };

const running = new Map(), tries = new Map(), GUESS = [1, .93, 1.1]; // how loosely the sides are taken: each guess lands on a slightly different shape
export const makerOf = (key) => running.get(key);
export class Maker {
  constructor(key) { running.get(key)?.stop(); this.key = key; this.done = null; this.ids = []; running.set(key, this); for (const [k, m] of running) if (k !== key && !m.busy) m.stop(); }
  stop() { this.off = true; this.w?.terminate(); this.w = null; this.no?.(new Fail('ยกเลิกแล้ว', { code: 'stop' })); if (running.get(this.key) === this) running.delete(this.key); }
  /** Cancel also counts while pictures are still loading or the result is on its way */
  live() { if (this.off) throw new Fail('ยกเลิกแล้ว', { code: 'stop' }); }
  ask(data, move, tick) {
    this.live(); this.w ??= new ScanWorker(); return new Promise((ok, no) => { this.no = no; const fin = (f, v) => { this.no = null; f(v); }; this.w.onmessage = ({ data: d }) => { if (d.step) tick(d.step, d.t); else if (d.done) fin(ok, d.done); else fin(no, new Fail(WHY[d.fail] || 'สร้าง 3 มิติไม่สำเร็จ ลองใหม่อีกครั้ง หรือถ่ายรูปชุดใหม่', { code: d.fail })); }; this.w.onerror = (e) => { e.preventDefault(); fin(no, new Fail('เครื่องนี้หน่วยความจำไม่พอ ปิดแท็บอื่นแล้วลองใหม่ หรือเปิดหน้านี้จากคอมพิวเตอร์', { code: 'worker' })); this.w?.terminate(); this.w = null; }; this.w.postMessage(data, move); });
  }
  async bitmaps(list, tick) { let n = 0; const side = list.length > 12 ? 1024 : 1440, asp = frameOf(list), big = Math.min(side, Math.max(...list.filter((p) => !winOf(p, asp)).map((p) => p.w))), W = big, H = Math.round(big / asp); return Promise.all(list.map(async (p) => { try { const r = await fetch('./' + p.file); if (!r.ok) throw 0; const win = winOf(p, asp), blob = await r.blob(); let b = await createImageBitmap(blob, { resizeWidth: win ? Math.round((win[2] - win[0]) * W) : W, resizeHeight: win ? Math.round((win[3] - win[1]) * H) : H, resizeQuality: 'high' }); if (win) b = fill(b, win, W, H); tick('get', ++n / list.length); return b; } catch { throw new Fail(WHY.picture, { code: 'picture' }); } })); }
  /** @param o.shape a library entry, o.first index of the picture that shows the front, o.marks corrections by hand */
  async run({ shape, kind, first, marks, keep, tick = () => {} } = {}) {
    const say = (s, t) => tick(STEPS[s] || '', SPAN[s] ? SPAN[s][0] + (SPAN[s][1] - SPAN[s][0]) * Math.min(1, t) : 0, s); this.busy = true;
    try {
      const car = S.cars.get(this.key), list = lapOf(car); if (list.length < 6) throw new Fail(WHY.few, { code: 'few' }); const version = car.version, asp = frameOf(list), wins = list.map((p) => winOf(p, asp));
      const shots = await this.bitmaps(list, say); if (shots.some((s) => s.width !== shots[0].width || s.height !== shots[0].height)) throw new Fail(WHY.size, { code: 'size' }); const type = shapeOf(kind || car.kind); let skin = null; if (shape) { const r = await fetch('./' + shape.file); if (r.ok) skin = await r.arrayBuffer(); else shape = null; }
      // no model of this very car: our own smooth one of the same type is bent to fit
      if (!skin) { if (!type) throw new Fail(WHY.kind, { code: 'kind' }); const r = await fetch(`./moulds/${type}.3dx`).catch(() => null); if (!r?.ok) throw new Fail(WHY.mould, { code: 'mould' }); skin = await r.arrayBuffer(); } this.live();
      // pressed again on the very same pictures: somebody was not happy with the result, so do not hand them the same one
      const old = new Set((car.scan_views || []).map((v) => v.photo)), same = car.scan && old.size === list.length && list.every((p) => old.has(p.id)); if (!keep && !marks) tries.set(this.key, same ? (tries.get(this.key) || 0) + 1 : 0); const guess = GUESS[(tries.get(this.key) || 0) % GUESS.length];
      const told = first === undefined && list.every((p) => p.deg !== null || p.said !== null), turns = list.map((p) => (told ? p.deg ?? p.said : null)), loose = list.map((p) => (p.deg !== null ? .2 : .42) * guess), hand = marks?.map((m, i) => (m && wins[i] && this.done ? uncrop(m, this.done.W, this.done.H, wins[i]) : m)), out = await this.ask({ job: 'scan', shots, turns, loose, wins, skin, exact: !!shape, first, length: shape ? shape.size[0] : undefined, marks: hand }, [...shots, skin], say);
      this.done = { ...out, kind: shape ? 'exact' : type }; this.wins = wins; this.ids = list.map((p) => p.id); this.shape = shape || null; this.live(); say('send', .1); return await this.send(version);
    } finally { this.busy = false; }
  }
  /** Wraps the same shape in the pictures as they are now. After a reload nothing is in memory: then `shape` says what it was made from. */
  async again({ shape, kind, tick = () => {} } = {}) {
    const car = S.cars.get(this.key), list = lapOf(car), by = new Map(list.map((p) => [p.id, p])); if (!this.done || !this.w || list.length !== this.ids.length || this.ids.some((i) => !by.has(i))) return this.run({ shape: this.shape === undefined ? shape : this.shape, kind, keep: true, tick }); this.busy = true; const say = (s, t) => tick(STEPS[s], s === 'get' ? t * .4 : s === 'skin' ? .4 + t * .4 : .8, s);
    try { const version = car.version, shots = await this.bitmaps(this.ids.map((i) => by.get(i)), say); Object.assign(this.done, await this.ask({ job: 'wrap', shots }, shots, say)); this.live(); say('send', 1); return await this.send(version); } finally { this.busy = false; }
  }
  async send(version) {
    const d = this.done, f = new FormData(); f.append('mesh', d.mesh, 'car.3dx'); f.append('skin', d.skin, d.skin.type === 'image/webp' ? 'skin.webp' : 'skin.jpg'); f.append('kind', d.kind); if (this.shape) f.append('shape_id', this.shape.id); d.size.forEach((v, i) => f.append(`size[${i}]`, v)); f.append('quality', Math.max(0, Math.min(100, d.quality))); f.append('paint', d.paint); f.append('version', version); f.append('plates', JSON.stringify(this.ids.map((id) => this.platesFor(id))));
    d.views.forEach((v, i) => { f.append(`views[${i}][photo]`, this.ids[i]); f.append(`views[${i}][deg]`, v.deg); f.append(`views[${i}][fit]`, Math.max(0, Math.min(100, v.fit))); if (v.odd) f.append(`views[${i}][odd]`, '1'); if (v.flaw) f.append(`views[${i}][flaw]`, v.flaw); }); d.borrowed.forEach((v, i) => f.append(`borrowed[${i}]`, v)); return api.scan(this.key, f);
  }
  platesFor(id) { const i = this.ids.indexOf(id); const w = this.wins?.[i], in1 = (v) => Math.max(0, Math.min(1, v)), out = (v, k) => +((v - w[k % 2]) / (w[2 + k % 2] - w[k % 2])).toFixed(4); return (this.done?.plates?.[i] || []).map((b) => { if (!w) return b; const x = in1((b[0] - w[0]) / (w[2] - w[0])), y = in1((b[1] - w[1]) / (w[3] - w[1])); return [x, y, in1((b[0] + b[2] - w[0]) / (w[2] - w[0])) - x, in1((b[1] + b[3] - w[1]) / (w[3] - w[1])) - y, ...b.slice(4).map(out)]; }).filter((b) => b[2] > .002 && b[3] > .002); }
  viewOf(id) { const i = this.ids.indexOf(id); if (i < 0 || !this.done) return null; const v = this.done.views[i], { W, H } = this.done; return this.wins?.[i] ? { ...v, ...crop(v.mask, W, H, this.wins[i]) } : { ...v, W, H }; }
}
