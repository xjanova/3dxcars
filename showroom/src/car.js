// One car on the lot: materials, moving parts, lamps, screens, x-ray, lift.
import * as THREE from 'three';
import { makePaint, PAINT } from './materials.js';
import { DECK } from './world.js';
import { sfx } from './sfx.js';

const ease = (t) => t * t * (3 - 2 * t), V = (a) => new THREE.Vector3(...a);
const SHELL = /^(body|hood|hatch|tailgate|flap|doorF[LR]|doorR[LR]|winF[LR]|winR[LR])$/;
const SECS = { hood: 1.15, hatch: 1.7, tailgate: 1.0, flap: .55, steer: .9, seatL: 1.1, seatR: 1.1 };
const OWN = ['led', 'beam', 'tail', 'amber', 'ambient', 'screen', 'cell'];
let xray = null;
const xrayMat = () => xray || (xray = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
  fragmentShader: 'varying vec3 n,v;void main(){float f=pow(max(0.,1.-abs(dot(normalize(n),normalize(v)))),2.6);gl_FragColor=vec4(mix(vec3(.05,.16,.42),vec3(.42,.82,1.5),f)*(.10+f*.95),1.);}',
}));

/** Far models have no moving parts, so every mesh with the same material becomes one draw call. */
function weld(root) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), sets = new Map(), out = new THREE.Group();
  root.traverse((o) => { if (!o.isMesh) return; const uv = !!o.geometry.attributes.uv, k = o.material.uuid + uv; (sets.get(k) || sets.set(k, []).get(k)).push(o); });
  const v = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix3();
  for (const l of sets.values()) {
    let n = 0, m = 0; for (const o of l) { n += o.geometry.attributes.position.count; m += o.geometry.index.count; }
    const P = new Float32Array(n * 3), Q = new Int8Array(n * 4), C = new Uint8Array(n * 3).fill(255), uv = l[0].geometry.attributes.uv && new Float32Array(n * 2), I = new (n > 65535 ? Uint32Array : Uint16Array)(m); let a = 0, b = 0;
    for (const o of l) {
      const g = o.geometry, p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color, u = g.attributes.uv; M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(P, (a + i) * 3); v.fromBufferAttribute(q, i).applyMatrix3(N).normalize(); Q.set([v.x * 127, v.y * 127, v.z * 127], (a + i) * 4);
        if (c) C.set([c.getX(i) * 255, c.getY(i) * 255, c.getZ(i) * 255], (a + i) * 3); if (uv) uv.set([u.getX(i), u.getY(i)], (a + i) * 2);
      }
      for (let i = 0; i < g.index.count; i++) I[b + i] = g.index.getX(i) + a; a += p.count; b += g.index.count; g.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3, true)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const o = l[0], w = new THREE.Mesh(g, o.material); w.userData.mat = o.userData.mat; w.castShadow = o.castShadow; w.receiveShadow = o.receiveShadow; w.renderOrder = o.renderOrder; out.add(w);
  }
  return out;
}

export class Car {
  constructor(app, data, spot) {
    this.app = app; this.d = data; this.spot = spot; this.root = new THREE.Group(); this.root.name = 'car_' + data.id;
    this.root.position.set(spot.x, DECK, spot.z); this.root.rotation.y = spot.yaw; this.lift = new THREE.Group(); this.root.add(this.lift);
    this.paint = makePaint(PAINT[data.paint] || PAINT.silver, app.tier); this.color = data.paint; this.parts = {}; this.liftY = 0; this.liftTo = 0; this.x = false; this.lights = false; this.power = false; this.busy = false; this.lib = { ...app.lib };
    if (data.hero) for (const k of OWN) this.lib[k] = app.lib[k].clone();
    this.half = new THREE.Vector3(2.4, 1, .98); this.fade = 1; this.shake = 0;
  }

  dress(g) {
    g.traverse((o) => {
      if (!o.isMesh) return; const n = o.material.name; o.material = n === 'paint' ? this.paint : this.lib[n] || this.lib.plastic; o.userData.mat = n;
      o.castShadow = !/glass|lens|led|beam|tail|coolant|tank|mirror/i.test(n); o.receiveShadow = !/glass|lens/i.test(n); if (/glass|lens/i.test(n)) o.renderOrder = 2;
      if (n === 'plate') this.plate(o);
    });
  }

  async load() {
    let g = (await this.app.gltf(this.d.shape + (this.d.hero ? '_lod' : ''))).scene; this.dress(g);
    if (this.d.hero) g.traverse((o) => { if (o.isMesh && o.userData.mat === 'glass') o.material = this.lib.glassDark; });
    g = weld(g); this.base = g; this.lift.add(g);
    const b = new THREE.Box3().setFromObject(g), s = b.getSize(new THREE.Vector3()); if (this.root.rotation.y) { this.root.updateMatrixWorld(true); }
    const inv = new THREE.Box3(); g.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); inv.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(this.lift.matrixWorld.clone().invert(), o.matrixWorld))); } });
    this.box = inv; this.half.set((inv.max.x - inv.min.x) / 2, (inv.max.y - inv.min.y) / 2, Math.min(1.02, (inv.max.z - inv.min.z) / 2)); this.cx = (inv.max.x + inv.min.x) / 2; void s;
  }

  /** full model with cabin, engine bay and running gear; loaded on approach */
  detail() {
    if (!this.d.hero) return Promise.resolve(); if (this.dp) return this.dp;
    this.dp = this.app.gltf(this.d.shape).then(async ({ scene: g }) => {
      this.dress(g); this.nodes = {};
      g.traverse((o) => {
        if (!o.name || /_m$|_\d+$/.test(o.name)) return; this.nodes[o.name] = o; const u = o.userData;
        if (u.axis || u.slide) this.parts[o.name] = { o, p: o.position.clone(), q: o.quaternion.clone(), axis: u.axis && V(u.axis).normalize(), open: (u.open || 0) * Math.PI / 180, slide: u.slide && V(u.slide), v: 0, to: 0, s: SECS[o.name] || (o.name.startsWith('win') ? 1.5 : .95) };
      });
      this.screens(); this.full = g; g.visible = false; this.lift.add(g);
      await this.app.renderer.compileAsync(g, this.app.camera, this.app.scene).catch(() => {});
      this.want(this.near);
      return this;
    }).catch((e) => { this.dp = null; this.failAt = performance.now(); throw e; });
    return this.dp;
  }

  /** choose the near or the far model */
  want(near) { this.near = near; if (!this.full) return; this.full.visible = !!near; this.base.visible = !near; }

  get(n) { return this.parts[n]?.to || 0; }
  set(n, v, wait = 0) {
    const p = this.parts[n]; if (!p || p.to === v) return; const was = p.to; p.to = v; p.wait = wait; if (this.quiet) return;
    if (/^door|flap/.test(n)) { if (v > was) setTimeout(() => sfx.open(), wait * 1000); else setTimeout(() => sfx.shut(), (wait + p.s) * 880); } else if (n === 'hood' || n === 'tailgate') { sfx.open(); if (v < was) setTimeout(() => sfx.shut(), p.s * 900); } else if (n !== 'steer') { sfx.servo(); if (n === 'hatch' && v < was) setTimeout(() => sfx.shut(), p.s * 930); }
  }
  toggle(n) { this.set(n, this.get(n) > .5 ? 0 : 1); return this.get(n) > .5; }
  doors(v) { ['doorFL', 'doorFR', 'doorRL', 'doorRR'].forEach((n, i) => this.set(n, v, i * .11)); }
  get anyDoor() { return ['doorFL', 'doorFR', 'doorRL', 'doorRR'].some((n) => this.get(n) > .5); }
  closeAll() { this.quiet = true; for (const n in this.parts) this.set(n, 0); this.quiet = false; sfx.shut(); this.setXray(false); this.setLights(false); this.setPower(false); this.liftTo = 0; }

  setLights(on) { this.lights = on; const L = this.lib; if (!this.d.hero) return; L.beam.emissiveIntensity = on ? 9 : 0; L.led.emissiveIntensity = on ? 5.2 : 2.4; L.tail.emissiveIntensity = on ? 4.4 : 1.6; L.amber.emissiveIntensity = on ? 1.4 : .35; }
  setPower(on) { if (this.power === on) return; this.power = on; this.boot = 0; sfx.engine(on, this.d.shape === 'trek'); this.lib.ambient && (this.lib.ambient.emissiveIntensity = on ? 3.4 : 1.6); this.app.wake(6); }
  setPaint(k) { const s = PAINT[k]; if (!s) return; this.color = k; this.tint = { c: new THREE.Color(s.color), m: s.metal, r: s.rough }; }
  setXray(on) {
    if (this.x === on || !this.full) { this.x = on && !!this.full; return; } this.x = on;
    for (const n in this.nodes) if (SHELL.test(n)) this.nodes[n].traverse((o) => { if (!o.isMesh || this.owner(o) !== n) return; const m = o.userData.mat; if (/^(paint|glass|black|dark|liner|liner2|plastic|trim|trimLight|seal|chrome)$/.test(m)) { o.userData.keep ??= o.material; o.material = on ? xrayMat() : o.userData.keep; o.castShadow = !on && !/glass/.test(m); } });
    if (this.lib.cell) this.lib.cell.emissiveIntensity = on ? 2.6 : .55; if (this.nodes.cells) this.nodes.cells.renderOrder = 1; if (on) sfx.chime();
  }
  owner(o) { while (o && !(this.nodes && this.nodes[o.name])) o = o.parent; return o?.name; }

  screens() {
    for (const n of ['screenC', 'screenD']) {
      const node = this.nodes[n]; if (!node) continue; const meshes = []; node.traverse((o) => o.isMesh && meshes.push(o));
      for (const m of meshes) {
        m.updateWorldMatrix(true, false); const g = m.geometry, p = g.attributes.position, uv = new Float32Array(p.count * 2), b = new THREE.Box3().setFromBufferAttribute(p), v = new THREE.Vector3(), w = b.max.z - b.min.z, h = b.max.y - b.min.y;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); uv[i * 2] = (v.z - b.min.z) / w; uv[i * 2 + 1] = (v.y - b.min.y) / h; }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        const c = document.createElement('canvas'), W = n === 'screenC' ? 1024 : 768; const s = m.getWorldScale(new THREE.Vector3()); c.width = W; c.height = Math.round(W * h * s.y / (w * s.z)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        m.material = new THREE.MeshStandardMaterial({ color: '#020307', roughness: .14, emissive: '#fff', emissiveMap: t, emissiveIntensity: 1.15 }); m.userData.mat = 'screen';
        (this.scr ??= []).push({ n, c, g: c.getContext('2d'), t }); }
    }
    this.boot = 1; this.drawScreens(0);
  }
  drawScreens(k) {
    const ev = this.d.shape === 's7', F = (g, s, w = 500) => { g.font = `${w} ${s}px Kanit, sans-serif`; };
    for (const { n, c, g, t } of this.scr || []) {
      const W = c.width, H = c.height; g.globalAlpha = 1; g.fillStyle = '#03050d'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
      if (k <= .02) { g.fillStyle = 'rgba(150,170,230,.16)'; g.textAlign = 'center'; F(g, H * .10, 600); g.fillText(this.d.brand, W / 2, H / 2); t.needsUpdate = true; continue; }
      g.globalAlpha = Math.min(1, k * 1.6); const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#0b1533'); gr.addColorStop(1, '#25134a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      if (n === 'screenC') {
        g.strokeStyle = 'rgba(120,170,255,.22)'; g.lineWidth = 2; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(W * .36 + i * 52 - 200, 0); g.lineTo(W * .36 + i * 52 + 100, H); g.stroke(); g.beginPath(); g.moveTo(W * .34, i * 60); g.lineTo(W, i * 60 - 60); g.stroke(); }
        g.strokeStyle = '#ffc765'; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); g.moveTo(W * .52, H * .95); g.lineTo(W * .58, H * .62); g.lineTo(W * .74, H * .50); g.lineTo(W * .72, H * .30); g.lineTo(W * .90, H * .18); g.stroke(); g.fillStyle = '#7fe3ff'; g.beginPath(); g.arc(W * .58, H * .62, 14, 0, 7); g.fill();
        g.fillStyle = 'rgba(6,10,28,.86)'; g.fillRect(0, 0, W * .37, H); g.textAlign = 'left'; g.fillStyle = '#fff'; F(g, H * .062); g.fillText(ev ? 'พลังงาน' : 'น้ำมัน', 34, H * .10); F(g, H * .15, 600); g.fillStyle = '#ffd98c'; g.fillText(ev ? '86%' : '72%', 34, H * .24);
        g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(34, H * .345, W * .30, 14); g.fillStyle = '#5fe0a8'; g.fillRect(34, H * .345, W * .30 * (ev ? .86 : .72), 14); g.fillStyle = '#cdd8ff'; F(g, H * .056, 400); g.fillText(ev ? 'ไปได้อีก 533 กม.' : 'ไปได้อีก 610 กม.', 34, H * .44);
        g.fillStyle = '#fff'; F(g, H * .056, 400); g.fillText('แอร์  25°', 34, H * .62); g.fillText(ev ? 'ล็อกรถอัตโนมัติ เปิด' : `เลขไมล์ ${(this.d.km || 0).toLocaleString('en-US')} กม.`, 34, H * .73); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(24, H * .83, W * .32, H * .12); g.fillStyle = '#fff'; F(g, H * .05, 500); g.fillText('นำทางไปโชว์รูม', 44, H * .89);
      } else {
        g.textAlign = 'center'; g.fillStyle = '#fff'; F(g, H * .46, 600); g.fillText('0', W / 2, H * .42); F(g, H * .12, 400); g.fillStyle = '#b9c8ff'; g.fillText('กม./ชม.', W / 2, H * .74); g.textAlign = 'left'; F(g, H * .15, 600); g.fillStyle = '#ffd98c'; g.fillText('P', 40, H * .24); g.fillStyle = '#5fe0a8'; F(g, H * .12, 500); g.fillText(ev ? '533 กม.' : '610 กม.', 40, H * .80); g.textAlign = 'right'; g.fillText(ev ? '86%' : '72%', W - 40, H * .80); g.fillStyle = '#fff'; F(g, H * .11, 400); g.fillText(ev ? 'พร้อมออกรถ' : '850 รอบ', W - 40, H * .24);
      }
      g.globalAlpha = 1; t.needsUpdate = true;
    }
  }
  plate(m) {
    const g = m.geometry, p = g.attributes.position, b = new THREE.Box3().setFromBufferAttribute(p), uv = new Float32Array(p.count * 2), front = /plateF/.test(m.name + m.parent?.name + m.parent?.parent?.name);
    for (let i = 0; i < p.count; i++) { const u = (p.getZ(i) - b.min.z) / (b.max.z - b.min.z); uv[i * 2] = front ? 1 - u : u; uv[i * 2 + 1] = (p.getY(i) - b.min.y) / (b.max.y - b.min.y); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!this.pt) { const c = document.createElement('canvas'); c.width = 512; c.height = 164; const x = c.getContext('2d'); x.fillStyle = '#f4f5f8'; x.fillRect(0, 0, 512, 164); x.strokeStyle = '#1a1c24'; x.lineWidth = 5; x.strokeRect(9, 9, 494, 146); x.fillStyle = '#14161e'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 82px Kanit, sans-serif'; x.fillText(this.d.model, 256, 74); x.font = '500 26px Kanit, sans-serif'; x.fillText('3DxCars', 256, 132); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.pt = new THREE.MeshStandardMaterial({ map: t, roughness: .5 }); }
    m.material = this.pt;
  }

  /** world position of a point given in car space, following an opening part if named */
  point(p, node, out = new THREE.Vector3()) {
    out.set(...p); const q = node && this.parts[node];
    if (q) { const o = q.o; out.sub(q.p); out.applyQuaternion(q.q.clone().invert()); return o.localToWorld(out); }
    return this.lift.localToWorld(out);
  }
  dir(n, out = new THREE.Vector3()) { return out.set(...n).normalize().applyQuaternion(this.root.quaternion); }

  /** true when an open door, hood or tailgate stands between the eye and a point (box test, cheap enough for every frame) */
  covered(eye, pt, own) {
    const R = this.cr ||= new THREE.Ray(), I = this.ci ||= new THREE.Matrix4(), A = this.ca ||= new THREE.Vector3(), B = this.cb ||= new THREE.Vector3(), H = this.ch ||= new THREE.Vector3();
    for (const n in this.parts) {
      const p = this.parts[n]; if (n === own || p.v < .15 || !/^(door|hood|hatch|tailgate)/.test(n)) continue;
      if (!p.box) { p.box = new THREE.Box3(); const inv = p.o.matrixWorld.clone().invert(), m = new THREE.Matrix4(), b = new THREE.Box3(); p.o.traverse((o) => { if (!o.isMesh) return; o.geometry.boundingBox || o.geometry.computeBoundingBox(); p.box.union(b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); }); }
      I.copy(p.o.matrixWorld).invert(); A.copy(eye).applyMatrix4(I); B.copy(pt).applyMatrix4(I); const d = A.distanceTo(B); R.origin.copy(A); R.direction.subVectors(B, A).normalize();
      if (R.intersectBox(p.box, H) && H.distanceTo(A) < d - .12) return true;
    }
    return false;
  }

  pick(ray) {
    if (!this.full?.visible) return null; const h = ray.intersectObject(this.full, true).find((q) => q.object.visible && !(this.x && /paint|glass/.test(q.object.userData.mat)) && !/^(glass|lens|tailLens)$/.test(q.object.userData.mat) || /^(win)/.test(this.owner(q.object)));
    return h ? { part: this.owner(h.object), point: h.point, d: h.distance } : null;
  }

  update(dt) {
    let live = false; const Q = Car.Q, E = Car.E;
    for (const n in this.parts) {
      const p = this.parts[n]; if (p.v === p.to && p.done) continue; live = true; if (p.wait > 0) { p.wait -= dt; continue; }
      const k = dt / p.s; p.v = p.v < p.to ? Math.min(p.to, p.v + k) : Math.max(p.to, p.v - k); p.done = p.v === p.to;
      const e = p.v < 0 ? -ease(-p.v) : ease(p.v); p.o.quaternion.copy(p.q); p.o.position.copy(p.p);
      if (p.axis) p.o.quaternion.premultiply(Q.setFromAxisAngle(p.axis, p.open * e)); if (p.slide) p.o.position.addScaledVector(p.slide, e);
      if (n === 'steer') for (const w of ['wheelFL', 'wheelFR', 'hubFL', 'hubFR']) if (this.nodes[w]) this.nodes[w].rotation.y = -e * .42;
    }
    if (Math.abs(this.liftY - this.liftTo) > .0005) { live = true; const d = this.liftTo - this.liftY; this.liftY += Math.sign(d) * Math.min(Math.abs(d), dt * Math.min(1.1, .10 + Math.abs(d) * 1.9)); }
    this.lift.position.y = this.liftY;
    if (this.power && this.d.shape === 'trek') { this.lift.rotation.x = Math.sin(performance.now() * .09) * .0006; live = true; }
    if (this.shadow) this.shadow.material.opacity = .92 * Math.max(.18, 1 - this.liftY * .55);
    if (this.tint) { const k = 1 - Math.exp(-dt * 6), P = this.paint, T = this.tint; P.color.lerp(T.c, k); P.metalness += (T.m - P.metalness) * k; P.roughness += (T.r - P.roughness) * k; live = true; if (Math.abs(P.color.r - T.c.r) + Math.abs(P.color.g - T.c.g) + Math.abs(P.color.b - T.c.b) < .004) { P.color.copy(T.c); this.tint = null; } }
    if (this.scr) { const to = this.power ? 1 : 0; this.sk ??= 0; if (this.sk !== to) { const o = this.sk; this.sk = to > o ? Math.min(1, o + dt * 1.4) : Math.max(0, o - dt * 3); this.st = (this.st || 0) + dt; if (this.st > .06 || this.sk === to) { this.st = 0; this.drawScreens(this.sk); } live = true; } }
    void E; return live;
  }
}
Car.Q = new THREE.Quaternion(); Car.E = new THREE.Euler();
