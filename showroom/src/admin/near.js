// Finds which close picture belongs where in a wider one, in the background, on this phone or computer.
import NearWorker from '../scan/near-worker.js?worker';

const STEP = 1.25, MAX = 16; // a picture has to come at least this much closer to be worth going into
/** already inside the other one, however many pictures on? */
export const within = (list, id, up) => { const by = new Map(list.map((p) => [p.file, p])), me = list.find((p) => p.id === id); for (let p = list.find((x) => x.id === up), n = 0; p && n < 20; p = p.in ? by.get(p.in) : null, n++) if (p === me) return true; return false; };
const here = (f) => new URL('./' + f, document.baseURI).href; // the worker lives in another folder, so it gets the whole address
export class Linker {
  stop() { this.w?.terminate(); this.w = null; this.no?.(); }
  ask(data) { this.w ??= new NearWorker(); return new Promise((ok, no) => { this.no = no; this.w.onmessage = (e) => (e.data.fail ? no(new Error(e.data.fail)) : ok(e.data)); this.w.onerror = (e) => { e.preventDefault(); this.w?.terminate(); this.w = null; no(new Error('worker')); }; this.w.postMessage(data); }); }
  /** @param list pictures of one section {id, file, in, at}  @param fresh ids that have just arrived  @returns places to save */
  async find(list, fresh) {
    const l = [...list.filter((p) => fresh.has(p.id)), ...list.filter((p) => !fresh.has(p.id))].slice(0, MAX), free = (p) => !p.in && !(Array.isArray(p.at) && !p.at.length), can = new Map(), put = (kid, up, h, gain, n) => { if (!free(kid)) return; (can.get(kid.id) || can.set(kid.id, []).get(kid.id)).push({ photo: kid.id, parent: up.id, at: h, gain, n }); };
    for (const a of l) { if (!fresh.has(a.id)) break; for (const b of l) { if (a === b || (fresh.has(b.id) && b.id < a.id)) continue; const r = await this.ask({ a: here(a.file), b: here(b.file) }); if (!r.h) continue; if (r.gain >= STEP) put(b, a, r.h, r.gain, r.n); else if (r.gain <= 1 / STEP) put(a, b, r.back, 1 / r.gain, r.n); } }
    const out = [], now = list.map((p) => ({ ...p })), file = new Map(now.map((p) => [p.id, p])); for (const c of can.values()) { const top = Math.max(...c.map((x) => x.n)), good = c.filter((x) => x.n >= top * .5).sort((x, y) => x.gain - y.gain).find((x) => !within(now, x.photo, x.parent)); if (!good) continue; file.get(good.photo).in = file.get(good.parent).file; out.push({ photo: good.photo, parent: good.parent, at: good.at }); } return out;
  }
}
/** a box around the tapped point, when nobody can tell more than that */
export const around = (wide, near, x = .5, y = .5, size = .4) => { const W = near.w >= near.h ? size : size * near.w / near.h, H = W * (wide.w / near.w) * (near.h / wide.h), k = Math.min(1, .8 / H), w = W * k, h = H * k, cx = Math.min(1 - w / 2, Math.max(w / 2, x)), cy = Math.min(1 - h / 2, Math.max(h / 2, y)); return [w, 0, cx - w / 2, 0, h, cy - h / 2].map((v) => +v.toFixed(5)); };
