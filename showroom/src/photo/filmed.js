// A really photographed car in the lot: a hologram on its platform that turns with the visitor,
// and a full-screen viewer (walkaround, 360 seats, close-up photos) once they step up to it.
import * as THREE from 'three';
import { DECK } from '../world.js';
import { CARS, RATE, finance } from '../data.js';
import { sfx } from '../sfx.js';
import { apply, invert, link, share } from './place.js';
import { clean, frameName, trackAt, SEATS, SHOTS, MAX_CARS } from './schema.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), D2R = Math.PI / 180;
const MISS = { ok: false, bad: true }, SPOT = [180, 140, -140];
/** tabs that page through single photographs */
export const VIEW = { ...SHOTS, cabin: 'รูปในรถ', pics: 'รูปถ่าย' };

/** Reads public/cars and adds what is there to the lot. Never blocks the lot: no cars, or a broken one, just means fewer platforms. */
export async function loadFilmed() {
  let ids = []; try { const r = await fetch('./cars/index.json', { cache: 'no-cache', signal: AbortSignal.timeout(8000) }); if (r.ok && /json/.test(r.headers.get('content-type') || '')) ids = (await r.json()).cars; } catch { return; } if (!Array.isArray(ids)) return;
  const got = await Promise.all(ids.slice(0, MAX_CARS).map(async (id) => { try { const r = await fetch(`./cars/${encodeURIComponent(id)}/car.json`, { cache: 'no-cache', signal: AbortSignal.timeout(8000) }); return clean({ ...await r.json(), id }); } catch (e) { console.warn('filmed car skipped', id, e); return null; } }));
  got.filter(Boolean).forEach((p, i) => { if (!CARS.some((c) => c.id === p.id)) CARS.push(entry(p, SPOT[i])); });
}
const row = (h) => [...(h.s ? [['รายละเอียด', h.s]] : []), ['ที่มา', 'จากภาพของรถคันนี้']], cut = (s) => (s.length > 26 ? s.slice(0, 25).trim() + '…' : s);
/** A car shown by its own photographs. */
export function entry(p, at, base = `./cars/${p.id}/`) {
  const hot = [], add = (tab, h, pos) => hot.push({ id: tab + hot.length, tab, t: h.t, s: cut(h.s), say: `${h.t} ${h.s}`.trim() + (h.warn ? ' จุดนี้อยากให้ดูให้ชัดก่อนตัดสินใจค่ะ' : ' ค่ะ'), rows: row(h), warn: h.warn, ...pos });
  for (const k of ['closed', 'open']) for (const h of p.spin[k]?.hot || []) add('ext', h, { on: k, keys: h.keys });
  for (const s of p.inside) for (const h of s.hot) add('int', h, { on: s.seat, u: h.u, v: h.v }); for (const k in VIEW) link(p.shots[k] || []).forEach((s, i, l) => { s.hot.forEach((h) => add(k, h, { on: i, x: h.x, y: h.y })); s.near.forEach((j) => { const [x, y] = apply(l[j].at, .5, .5); hot.push({ id: k + hot.length, tab: k, t: cut(l[j].title || 'ดูใกล้ๆ'), s: 'ซูมเข้าไปดูชัดขึ้น', on: i, x: clamp(x, .05, .95), y: clamp(y, .05, .95), near: j }); }); });
  const tabs = ['ext', p.inside.length && 'int', ...['cabin', 'bay', 'marks', 'under', 'pics'].filter((k) => p.shots[k]?.length)].filter(Boolean), name = `${p.brand} ${p.model}`.trim();
  return { id: p.id, brand: p.brand, model: p.model, name, hero: false, flat: true, thumb: base + p.thumb, sample: p.sample, color: p.color, checks: [], pics: [], photo: p, base, tabs, isNew: p.isNew, year: p.year, km: p.km, kind: p.kind || 'รถยนต์', tags: p.kind && p.kind !== 'อื่นๆ' ? [p.kind.toLowerCase()] : [], price: p.price, was: p.was, at, colors: [], hot,
    specs: [p.sample ? 'ตัวอย่างจากภาพจำลอง' : 'ภาพถ่ายจากคันจริง', ...(p.color ? ['สี' + p.color.replace(/^สี/, '')] : []), ...p.specs].slice(0, 6), fin: finance(p.price, .2, 60, p.isNew ? RATE.new : RATE.used), cond: (p.isNew ? 'รถใหม่' : 'มือสอง') + (p.year ? ' ปี ' + p.year : ''),
    pitch: (p.sample ? 'ช่องนี้ไว้ใส่รถที่ถ่ายจริงค่ะ ตอนนี้ใส่ภาพจำลองไว้ให้ลองดูก่อน ' : '') + (p.pitch || (p.sample ? '' : `${name} คันนี้เป็นภาพถ่ายจากรถจริงทุกมุมค่ะ`)) };
}

const HOLO = {
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D map;uniform vec2 grid;uniform vec4 cell;uniform float mixf,time,gain;
  vec4 at(vec2 c){vec2 p=clamp(u,vec2(.004),vec2(.996));vec2 q=(c+vec2(p.x,1.-p.y))/grid;return texture2D(map,vec2(q.x,1.-q.y));}
  void main(){vec4 c=mix(at(cell.xy),at(cell.zw),mixf);vec2 e=abs(u-.5)*2.;
    float edge=(1.-smoothstep(.70,1.,e.x))*(1.-smoothstep(.62,1.,u.y*2.-1.))*smoothstep(.12,.27,u.y);
    float line=.965+.035*sin(u.y*520.+time*2.);vec3 k=pow(max(c.rgb,0.),vec3(2.2))*gain*line;k+=vec3(.10,.20,.42)*(1.-edge)*.35;gl_FragColor=vec4(k,edge*c.a);}`,
};

/** Same surface as Car, so walking, collisions, the guide and the catalogue need not know the difference. */
export class FilmedCar {
  constructor(app, d, spot) {
    Object.assign(this, { app, d, spot, parts: {}, base: null, full: null, power: false, x: false, lights: false, liftY: 0, liftTo: 0, color: '', cx: 0, failAt: 0, half: new THREE.Vector3(1.55, .95, 1.55), box: new THREE.Box3(new THREE.Vector3(-2.2, 0, -2.2), new THREE.Vector3(2.2, 2.3, 2.2)) });
    this.root = new THREE.Group(); this.root.position.set(spot.x, DECK, spot.z); this.root.rotation.y = spot.yaw; this.lift = new THREE.Group(); this.root.add(this.lift);
  }
  async load() {
    const p = this.d.photo, s = p.spin.closed, asp = s.w / s.h, w = Math.min(6.1, 3.7 * asp), h = w / asp, glow = new THREE.Color('#ffcf8c'), cyan = new THREE.Color('#7fd8ff');
    const u = this.u = { map: { value: null }, grid: { value: new THREE.Vector2(s.cols, s.rows) }, cell: { value: new THREE.Vector4() }, mixf: { value: 0 }, time: { value: 0 }, gain: { value: 1 } };
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h * .38 + .03, 0), new THREE.ShaderMaterial({ ...HOLO, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.panel.visible = false; this.panel.renderOrder = 3; this.panel.name = 'filmed'; this.lift.add(this.panel);
    const ring = (r, t, c, k, y) => { const m = new THREE.Mesh(new THREE.RingGeometry(r, r + t, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), transparent: true, opacity: .9, depthWrite: false })); m.position.y = y; m.layers.set(1); this.lift.add(m); return m; }; ring(2.62, .035, glow, 2.0, .012); this.spinRing = ring(2.36, .018, cyan, 1.6, .014);
    // clamp: multisampling pushes y a hair past 1, pow of a negative is NaN, and bloom spreads that over the whole screen
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.55, .75, 64, 1, true).translate(0, .38, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;void main(){gl_FragColor=vec4(vec3(.34,.50,1.)*pow(clamp(1.-y,0.,1.),2.4)*.42,1.);}' })); beam.renderOrder = 4; this.lift.add(beam);
    // the lot opens without waiting for this picture
    this.dp = new THREE.TextureLoader().loadAsync(this.d.base + s.atlas).then((t) => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; u.map.value = t; this.app.renderer.initTexture(t); this.panel.visible = true; this.app.wake(3); }).catch(() => { this.dp = null; });
  }
  detail() { return Promise.resolve(); } want() {} closeAll() {} get() { return 0; } set() {} toggle() { return false; } doors() {} get anyDoor() { return false; } setLights() {} setPower() {} setPaint() {} setXray() {} covered() { return false; } pick() { return null; }
  point(p, _n, out = new THREE.Vector3()) { return this.lift.localToWorld(out.set(...(p || [0, 1, 0]))); }
  dir(n, out = new THREE.Vector3()) { return out.set(...n).normalize().applyQuaternion(this.root.quaternion); }
  /** direction the visitor looks from, 0 = front of the car, growing clockwise seen from above */
  bearing(v) { return Math.atan2(v.z - this.root.position.z, v.x - this.root.position.x) + this.spot.yaw; }
  update(dt) {
    const c = this.app.camera.position, s = this.d.photo.spin.closed, a = this.bearing(c), f = ((a / TAU * s.n) % s.n + s.n) % s.n, i = Math.floor(f), j = (i + 1) % s.n, u = this.u; if (!this.panel.visible) return false;
    this.panel.rotation.y = Math.atan2(c.x - this.root.position.x, c.z - this.root.position.z) - this.spot.yaw; u.cell.value.set(i % s.cols, Math.floor(i / s.cols), j % s.cols, Math.floor(j / s.cols)); const k = clamp((f - i - .3) / .4, 0, 1); u.mixf.value = k * k * (3 - 2 * k); u.time.value += dt; return false;
  }
}

/** Full-screen viewer. Flat pictures go on a 2D canvas; the seats use the lot's own WebGL canvas. */
export class PhotoView {
  constructor(app) { this.app = app; this.on = false; this.cv = document.createElement('canvas'); this.cv.id = 'pv'; this.cv.hidden = true; document.getElementById('vig').after(this.cv); this.g = this.cv.getContext('2d'); this.v = new THREE.Vector3(); }

  open(c) { this.c = c; this.p = c.d.photo; this.on = true; this.imgs = new Map(); this.fail = new Map(); this.lost = -1e4; this.kind = 'closed'; this.f = this.tf = this.nearest(c.bearing?.(this.app.camera.position) ?? 0); this.auto = 0; this.seat = this.p.inside[0]?.seat; this.i = {}; this.dirty = true; this.cam = { z: 1, x: 0, y: 0, tz: 1, tx: 0, ty: 0 }; this.gen = (this.gen || 0) + 1; }
  close() { if (!this.on) return; this.on = false; clearTimeout(this.again); this.again = 0; this.cv.hidden = true; this.gen++; for (const e of this.imgs.values()) e.im.src = ''; this.imgs = new Map(); this.freePano(); this.hud(false); }
  freePano() { if (this.pano) { this.pano.mat.map?.dispose(); this.pano.mat.map = null; this.pano.file = null; } }
  nearest(a) { const n = this.p.spin.closed?.n || 1; return ((a / TAU * n) % n + n) % n; }
  get spin() { return this.p.spin[this.kind]; }
  get shot() { return this.p.shots[this.app.tab]?.[this.i[this.app.tab] || 0]; }
  get list() { return this.p.shots[this.t] || []; }
  /** size on screen of a single picture that is not zoomed */
  fitOf(s) { const W = this.app.w, H = this.app.h, b = Math.min(W / s.w, H / s.h, (W < H ? .62 : .68) * H / s.h); return { w: s.w * b, h: s.h * b }; }
  /** zoom of a close picture : zoom of the wide one, when both show things equally large */
  ratio(wide, near) { const R = this.fitOf(wide), r = this.fitOf(near); return Math.sqrt(share(near.at) * R.w * R.h / (r.w * r.h)); }
  /** Goes on in the close picture, or back in the wide one, at the same spot and size. A bay is deep, so the two never line up everywhere: they fade over each other. */
  hop(j) {
    const l = this.list, i = this.i[this.t] || 0, A = l[i], B = l[j], down = B.up === i, k = down ? this.ratio(A, B) : 1 / this.ratio(B, A), a = this.fitOf(A), b = this.fitOf(B), c = this.cam, q = apply(down ? invert(B.at) : A.at, .5 - c.x / a.w, .5 - c.y / a.h); c.x = c.tx = (.5 - q[0]) * b.w; c.y = c.ty = (.5 - q[1]) * b.h; c.z *= k; c.tz = Math.max(1, c.tz * k);
    this.fade = { i, down, t: 0 }; this.i[this.t] = j; this.rect = { ...this.rect, ...b }; this.hold(); this.peek(B); this.caption(); this.dirty = true; const u = this.app.ui; u.detail(this.c, null); u.spots(this.spots()); u.dock(); this.app.wake(1);
  }
  /** close pictures of this one load before somebody zooms in */
  peek(s) { for (const j of s.near.slice(0, 4)) this.img(this.list[j].file); }
  /** zoomed in over a close picture: carry on in that one */
  ladder() {
    const s = this.shot, c = this.cam; if (!this.zin || this.fade || !s?.near.length) return; const r = this.fitOf(s), x = .5 - c.x / r.w, y = .5 - c.y / r.h; let best = null, d = .4;
    for (const j of s.near) { const B = this.list[j], k = this.ratio(s, B); if (c.z * k < .8 || c.tz * k < .8) continue; const [u, v] = apply(invert(B.at), x, y), e = Math.max(Math.abs(u - .5), Math.abs(v - .5)); if (e < d && this.img(B.file, true).ok) { d = e; best = j; } } if (best !== null) this.hop(best);
  }
  /** flies to a close picture somebody tapped */
  enter(j) { const s = this.shot, B = this.list[j]; if (!s || B?.up !== (this.i[this.t] || 0)) return; const c = this.cam, r = this.fitOf(s), [x, y] = apply(B.at, .5, .5); this.img(B.file, true); this.zin = true; c.tz = clamp(1 / this.ratio(s, B), 1.01, 40); c.tx = (.5 - x) * r.w; c.ty = (.5 - y) * r.h; this.dirty = true; this.app.wake(3); sfx.tap(); }
  caption() { const l = this.list, p = this.shot; this.app.ui.hint([p.title || VIEW[this.t], p.note].filter(Boolean).join(' · ') + (l.length > 1 ? ` (${l.indexOf(p) + 1}/${l.length})` : ''), 60000); }

  tab(t) {
    this.t = t; this.dirty = true; Object.assign(this.cam, { z: 1, x: 0, y: 0, tz: 1, tx: 0, ty: 0 }); this.cv.hidden = t === 'int'; this.auto = 0; if (t === 'ext') this.fill(); if (t === 'int') { this.sit(this.seat); } else this.freePano(); if (VIEW[t]) this.photo(this.i[t] || 0); this.hud(true);
  }
  hud() { document.body.classList.toggle('pv', this.on); }

  // ---- pictures
  img(file, first) {
    let e = this.imgs.get(file); if (e) return e; const gen = this.gen; if (performance.now() - this.fail.get(file) < 4000) return MISS; const im = new Image(); e = { im, ok: false, bad: false }; this.imgs.set(file, e); im.decoding = 'async'; if (first) im.fetchPriority = 'high'; im.onload = () => { if (gen !== this.gen) return; e.ok = true; this.dirty = true; this.app.wake(.6); this.next?.(); }; im.onerror = () => { if (gen !== this.gen) return; e.bad = true; this.imgs.delete(file); this.fail.set(file, this.lost = performance.now()); this.later(); if (first) { this.dirty = true; this.app.ui.hint('โหลดภาพไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง', 5000); } }; im.src = this.c.d.base + file; return e;
  }
  /** a picture failed: try again in four seconds, not on every drawn frame */
  later() { if (this.again) return; const gen = this.gen; this.again = setTimeout(() => { this.again = 0; if (gen !== this.gen) return; this.dirty = true; this.next?.(); this.app.wake(1); }, 4100); }
  /** sharp frames arrive from the current angle outwards, four at a time; the small sheet covers until then */
  fill() {
    const s = this.spin, gen = this.gen, k = this.kind; this.img(s.atlas, true); const go = () => { if (gen !== this.gen || this.t !== 'ext' || this.kind !== k) return; let busy = 0; for (const e of this.imgs.values()) if (!e.ok && !e.bad) busy++; const at = Math.round(this.f); if (performance.now() - this.lost < 4000) return this.later(); if (!this.imgs.has(s.atlas)) this.img(s.atlas); for (let r = 0; r <= s.n / 2 && busy < 4; r++) for (const d of r ? [r, -r] : [0]) { const f = frameName(s, ((at + d) % s.n + s.n) % s.n); if (!this.imgs.has(f)) { this.img(f); busy++; } } }; this.next = go; go();
  }
  photo(i) { const t = this.app.tab, l = this.p.shots[t]; if (!l?.length) return; i = (i + l.length) % l.length; this.i[t] = i; this.next = null; this.fade = null; this.zin = false; Object.assign(this.cam, { tz: 1, tx: 0, ty: 0, z: 1, x: 0, y: 0 }); this.img(l[i].file, true); if (l.length > 1) this.img(l[(i + 1) % l.length].file); this.dirty = true; this.peek(l[i]); this.caption(); this.app.ui.spots(this.spots()); }

  sit(seat) {
    const a = this.app, s = this.p.inside.find((x) => x.seat === seat) || this.p.inside[0]; if (!s) return; this.seat = a.seat = s.seat; const P = this.pano ||= this.sphere(), h = a.head; h.yaw = h.ty = 0; h.pitch = h.tp = a.w < a.h ? -.12 : -.24; h.fov = a.w < a.h ? 78 : 68; P.cam.fov = h.fov; P.mesh.rotation.y = s.yaw * D2R - Math.PI / 2; P.s = s; const full = a.tier > 1 && a.renderer.capabilities.maxTextureSize >= 6144, big = s.file, gen = this.gen, L = new THREE.TextureLoader(), put = (t, f) => { if (gen !== this.gen || this.t !== 'int' || P.s !== s || (P.file === big && f !== big)) { t.dispose(); return; } t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; P.mat.map?.dispose(); const had = !!P.mat.map; P.mat.map = t; P.mat.color.set('#fff'); if (!had) P.mat.needsUpdate = true; P.file = f; this.dirty = true; a.wake(1); };
    this.freePano(); P.mat.color.set('#17112f'); P.mat.needsUpdate = true; this.dirty = true; L.loadAsync(this.c.d.base + s.small).then((t) => { put(t, s.small); return (full ? L.loadAsync(this.c.d.base + big) : this.fit4k(this.c.d.base + big)).then((q) => put(q, big), () => {}); }).catch(() => { if (gen === this.gen && this.t === 'int' && !P.file) a.ui.hint('โหลดภาพในรถไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง', 6000); }); a.ui.spots(this.spots()); a.wake(4);
  }
  /** phones: the full picture brought down to 4096 wide, which costs 32 MB of graphics memory instead of 75 */
  async fit4k(url) { const r = await fetch(url); if (!r.ok) throw new Error('picture'); const b = await createImageBitmap(await r.blob(), { resizeWidth: 4096, resizeHeight: 2048, resizeQuality: 'high', imageOrientation: 'flipY' }), t = new THREE.Texture(b); t.flipY = false; t.needsUpdate = true; t.addEventListener('dispose', () => b.close()); return t; }
  sphere() { const mat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false }), mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 96, 48), mat), scene = new THREE.Scene(); mesh.geometry.scale(-1, 1, 1); mat.side = THREE.FrontSide; scene.add(mesh); const cam = new THREE.PerspectiveCamera(68, 1, .1, 30); return { mat, mesh, scene, cam }; }
  /** direction in the seat's picture; u .5 with yaw 0 is straight ahead (-z) */
  ray(u, v, out) { const a = (u - .5) * TAU - this.pano.s.yaw * D2R, e = (.5 - v) * Math.PI; return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }

  spots() { const t = this.t, on = t === 'ext' ? this.kind : t === 'int' ? this.seat : this.i[t] || 0; return this.c.d.hot.filter((h) => h.tab === t && h.on === on); }

  // ---- input
  drag(dx, dy, k) {
    const a = this.app, c = this.cam; this.dirty = true; if (this.t === 'int') { const s = k * .0021 * a.head.fov / 60; a.head.ty += dx * s; a.head.tp = clamp(a.head.tp + dy * s, -1.35, 1.35); return; }
    if (this.t === 'ext' && c.tz < 1.02) { this.auto = 0; this.tf += dx * k * this.spin.n / Math.min(a.w, 1300) * 1.15; return; } c.tx += dx / c.tz; c.ty += dy / c.tz; this.hold();
  }
  dolly(k, x, y) { const c = this.cam, a = this.app; this.dirty = true; if (this.t === 'int') { a.head.fov = clamp(a.head.fov * k, 24, 84); return; } const flat = VIEW[this.t] && this.shot; this.zin = k < 1; if (flat && k > 1 && c.tz <= 1.001 && !this.fade && flat.up !== undefined) this.hop(flat.up); const was = c.tz; c.tz = clamp(c.tz / k, 1, flat ? Math.max(6, ...flat.near.map((j) => 1.1 / this.ratio(flat, this.list[j]))) : 6); if (x !== undefined) { const r = this.rect, ox = x - r.cx, oy = y - r.cy; c.tx += ox / c.tz - ox / was; c.ty += oy / c.tz - oy / was; } this.auto = 0; this.hold(); }
  hold() { const c = this.cam, r = this.rect; if (!r) return; const a = this.app, mx = Math.max(0, (r.w * c.tz - a.w) / 2 / c.tz) + (c.tz > 1 ? r.w * .08 : 0), my = Math.max(0, (r.h * c.tz - a.h) / 2 / c.tz) + (c.tz > 1 ? r.h * .16 : 0); if (c.tz <= 1.001 && this.t === 'ext') { c.tx = c.ty = 0; return; } c.tx = clamp(c.tx, -mx, mx); c.ty = clamp(c.ty, -my, my); }

  act(k) {
    const a = this.app, c = this.c; if (k === 'leave') return a.leave(); if (k === 'open') { if (!this.p.spin.open) return; const n0 = this.spin.n; this.kind = this.kind === 'open' ? 'closed' : 'open'; this.f = this.tf = this.f / n0 * this.spin.n; this.kind === 'open' ? sfx.open() : sfx.shut(); this.img(this.spin.atlas, true); this.fill(); a.ui.detail(c, null); a.ui.spots(this.spots()); }
    if (k === 'auto') { this.auto = this.auto ? 0 : 1; sfx.tap(); } if (k === 'seatswap') { const l = this.p.inside; sfx.tap(); a.ui.detail(c, null); this.sit(l[(l.findIndex((s) => s.seat === this.seat) + 1) % l.length].seat); a.ui.hint(SEATS[this.seat], 2500); } if (k === 'prev' || k === 'next') { sfx.tap(); a.ui.detail(c, null); this.photo((this.i[this.t] || 0) + (k === 'next' ? 1 : -1)); } if (k === 'wide' && this.shot?.up !== undefined && !this.fade) { sfx.tap(); this.zin = false; this.hop(this.shot.up); Object.assign(this.cam, { tz: 1, tx: 0, ty: 0 }); } if (k === 'fit') { this.zin = false; Object.assign(this.cam, { tz: 1, tx: 0, ty: 0 }); a.head.fov = a.w < a.h ? 78 : 68; } this.dirty = true; a.wake(4); a.ui.dock();
  }
  buttons() {
    const t = this.t, B = []; if (t === 'ext') { if (this.p.spin.open) B.push(['open', 'door', this.kind === 'open' ? 'ดูแบบปิด' : 'เปิดประตู', this.kind === 'open']); B.push(['auto', 'spin', 'หมุนเอง', !!this.auto]); } if (t === 'int' && this.p.inside.length > 1) B.push(['seatswap', 'swap', 'ย้ายที่นั่ง']); if (VIEW[t] && this.p.shots[t].length > 1) B.push(['prev', 'prev', 'ภาพก่อน'], ['next', 'next', 'ภาพถัดไป']); if (VIEW[t] && this.shot?.up !== undefined) B.push(['wide', 'fit', 'ถอยดูกว้าง']); else B.push(['fit', 'fit', 'พอดีจอ']); return B;
  }

  focus(h) {
    const a = this.app; this.dirty = true; if (h.near !== undefined) return this.enter(h.near); if (h.keys) { const n = this.spin.n, now = ((this.f % n) + n) % n; this.auto = 0; const best = [...h.keys].sort((p, q) => Math.hypot(p[1] - .5, p[2] - .5) - Math.hypot(q[1] - .5, q[2] - .5))[0]; if (!trackAt(h.keys, now, n)) { let d = best[0] - now; d -= Math.round(d / n) * n; this.tf = this.f + d; } }
    else if (h.u !== undefined) { const v = this.ray(h.u, h.v, this.v); a.head.ty = a.head.yaw + wrap(Math.atan2(-v.x, -v.z) - a.head.yaw); a.head.tp = Math.asin(clamp(v.y, -1, 1)); } a.wake(3);
  }
  zoom(h) { const c = this.cam, r = this.rect; this.dirty = true; this.app.wake(3); if (this.t === 'int') { this.app.head.fov = 34; return; } const n = this.spin?.n, q = h.keys ? trackAt(h.keys, this.tf, n) || h.keys[0].slice(1) : [h.x, h.y]; c.tz = 2.6; c.tx = (.5 - q[0]) * r.w; c.ty = (.5 - q[1]) * r.h; if (h.keys) this.tf = Math.round(this.tf); this.hold(); }
  unzoom() { this.zin = false; Object.assign(this.cam, { tz: 1, tx: 0, ty: 0 }); if (this.t === 'int') this.app.head.fov = this.app.w < this.app.h ? 78 : 68; this.dirty = true; }

  // ---- per frame
  update(dt) {
    const a = this.app, h = a.head, c = this.cam, k = 1 - Math.exp(-dt * 11), K = a.keys, key = (K.has('tr') || K.has('r') ? 1 : 0) - (K.has('tl') || K.has('l') ? 1 : 0); let live = !!key; if (key) a.wake(.3);
    if (this.t === 'int') { const q = 1 - Math.exp(-dt * 10), P = this.pano, o = [h.yaw, h.pitch, P.cam.fov]; h.ty -= key * dt * 1.3; h.yaw += (h.ty - h.yaw) * q; h.pitch += (h.tp - h.pitch) * q; P.cam.fov += (h.fov - P.cam.fov) * q; live = Math.abs(h.yaw - o[0]) + Math.abs(h.pitch - o[1]) > 1e-5 || Math.abs(P.cam.fov - o[2]) > .002; P.cam.aspect = a.w / a.h; P.cam.rotation.set(h.pitch, h.yaw, 0, 'YXZ'); P.cam.updateProjectionMatrix(); P.cam.updateMatrixWorld(); if (live) { this.dirty = true; a.wake(.3); } return; }
    if (this.t === 'ext') { if (key) this.auto = 0; this.tf += dt * this.spin.n * (this.auto ? 1 / 14 : key / 7); const o = this.f; this.f += (this.tf - this.f) * k; if (Math.abs(this.f - o) > 1e-4) live = true; }
    for (const [v, t] of [['z', 'tz'], ['x', 'tx'], ['y', 'ty']]) { const d = c[t] - c[v]; if (Math.abs(d) > 1e-4) { c[v] += d * k; live = true; } } if (this.fade) { this.fade.t += dt / .42; live = true; if (this.fade.t >= 1) this.fade = null; } if (VIEW[this.t]) this.ladder(); if (live) { this.dirty = true; a.wake(.3); }
  }
  draw() {
    const a = this.app; if (!this.dirty) return; this.dirty = false; if (this.t === 'int') { const r = a.renderer; r.setRenderTarget(null); r.setClearColor('#17112f', 1); r.clear(); r.render(this.pano.scene, this.pano.cam); return; }
    const W = a.w, H = a.h, d = Math.min(devicePixelRatio, 2), cv = this.cv, g = this.g; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); } g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#17112f'; g.fillRect(0, 0, W, H); const e = g.createRadialGradient(W / 2, H * .5, 0, W / 2, H * .5, Math.max(W, H) * .7); e.addColorStop(0, '#3a2a6e'); e.addColorStop(1, '#130d28'); g.fillStyle = e; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
    const ext = this.t === 'ext', s = ext ? this.spin : this.shot; if (!s) return; const tall = W < H, fitK = Math.min(W / s.w, H / s.h), cov = Math.max(W / s.w, H / s.h), b = ext ? Math.min(cov, fitK * (tall ? 1.3 : 1.12)) : this.fitOf(s).w / s.w, w = s.w * b, h = s.h * b, c = this.cam, cx = W / 2, cy = H * (tall ? .47 : ext ? .44 : .47); this.rect = { cx, cy, w, h }; const z = c.z, x = cx + c.x * z - w * z / 2, y = cy + c.y * z - h * z / 2, ww = w * z, hh = h * z;
    let drawn = false; if (ext) { const n = s.n, i = ((Math.round(this.f) % n) + n) % n, im = this.imgs.get(frameName(s, i)), at = this.imgs.get(s.atlas); if (im?.ok) { g.drawImage(im.im, x, y, ww, hh); drawn = true; } else { if (!im && at?.ok) this.next?.(); if (at?.ok) { const cw = at.im.width / s.cols, ch = at.im.height / s.rows; g.drawImage(at.im, (i % s.cols) * cw + 1, Math.floor(i / s.cols) * ch + 1, cw - 2, ch - 2, x, y, ww, hh); drawn = true; } } } else { const im = this.img(s.file, true), f = this.fade, o = f && this.list[f.i], u = o && this.img(o.file); if (u?.ok && im.ok) { // both in the frame of the one we are going to, the close one on top
      const v = this.fitOf(o), k = f.down ? 1 / this.ratio(o, s) : this.ratio(s, o), q = apply(f.down ? s.at : invert(o.at), .5 - c.x / w, .5 - c.y / h), W2 = v.w * z * k, H2 = v.h * z * k, e = f.t * f.t * (3 - 2 * f.t), put = [[o, () => g.drawImage(u.im, cx - q[0] * W2, cy - q[1] * H2, W2, H2)], [s, () => g.drawImage(im.im, x, y, ww, hh)]]; if (!f.down) put.reverse(); put[0][1](); g.globalAlpha = f.down ? e : 1 - e; put[1][1](); g.globalAlpha = 1; drawn = true;
    } else if (im.ok) { g.drawImage(im.im, x, y, ww, hh); drawn = true; } }
    if (!drawn) { g.fillStyle = 'rgba(255,255,255,.72)'; g.font = '500 18px Kanit, sans-serif'; g.textAlign = 'center'; g.fillText('กำลังโหลดภาพ', cx, cy); return; }
    // soft edges where the picture does not reach the screen edge
    const m = ext ? .10 : .02, soft = (x0, y0, x1, y1, rx, ry, rw, rh) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(30,21,60,1)'); q.addColorStop(1, 'rgba(30,21,60,0)'); g.fillStyle = q; g.fillRect(rx, ry, rw, rh); }; if (ext) { if (y > 1) soft(0, y, 0, y + hh * m, x - 1, y - 1, ww + 2, hh * m + 1); if (y + hh < H - 1) soft(0, y + hh, 0, y + hh * (1 - m), x - 1, y + hh * (1 - m), ww + 2, hh * m + 1); if (x > 1) soft(x, 0, x + ww * m * .6, 0, x - 1, y - 1, ww * m * .6 + 1, hh + 2); if (x + ww < W - 1) soft(x + ww, 0, x + ww * (1 - m * .6), 0, x + ww * (1 - m * .6), y - 1, ww * m * .6 + 1, hh + 2); } else { g.strokeStyle = 'rgba(219,208,255,.5)'; g.lineWidth = 1.5; g.strokeRect(x, y, ww, hh); }
  }
  /** where a hotspot sits on screen */
  project(h) {
    const a = this.app, r = this.rect; if (this.t === 'int') { const v = this.ray(h.u, h.v, this.v); v.applyMatrix4(this.pano.cam.matrixWorldInverse); const ok = v.z < -.05; v.applyMatrix4(this.pano.cam.projectionMatrix); return { x: (v.x + 1) / 2 * a.w, y: (1 - v.y) / 2 * a.h, on: ok && !!this.pano.file }; } if (!r) return { x: 0, y: 0, on: false };
    const q = h.keys ? trackAt(h.keys, this.f, this.spin.n) : [h.x, h.y]; if (!q) return { x: 0, y: 0, on: false }; const c = this.cam; const x = r.cx + (c.x + (q[0] - .5) * r.w) * c.z, y = r.cy + (c.y + (q[1] - .5) * r.h) * c.z; return { x, y, on: a.w <= 760 || x > 176 }; // not behind the tabs
  }
}
