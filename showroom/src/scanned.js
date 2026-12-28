// A car scanned with a phone, standing on its platform as a real 3D body. Same surface as Car, so walking, shadows and the guide need not know.
import * as THREE from 'three';
import { DECK } from './world.js';
import { loadScan, snap } from './scan/view.js';

export class ScannedCar {
  constructor(app, d, spot) {
    Object.assign(this, { app, d, spot, parts: {}, base: null, full: null, power: false, x: false, lights: false, liftY: 0, liftTo: 0, color: '', failAt: 0, cx: 0 }); const [l, h, w] = d.scan.size; this.half = new THREE.Vector3(l / 2, h / 2, Math.min(1.02, w / 2)); this.box = new THREE.Box3(new THREE.Vector3(-l / 2, 0, -w / 2), new THREE.Vector3(l / 2, h, w / 2));
    this.root = new THREE.Group(); this.root.name = 'car_' + d.id; this.root.position.set(spot.x, DECK, spot.z); this.root.rotation.y = spot.yaw; this.lift = new THREE.Group(); this.root.add(this.lift);
  }
  /** The lot opens without waiting long for a slow picture; the car then appears when it is there. */
  load() {
    this.dp = loadScan('./' + this.d.scan.mesh, './' + this.d.scan.skin).then((m) => { const b = m.geometry.boundingBox; this.box = b.clone(); this.box.min.y = 0; this.half.set((b.max.x - b.min.x) / 2, (b.max.y - b.min.y) / 2, Math.min(1.02, (b.max.z - b.min.z) / 2)); this.cx = (b.max.x + b.min.x) / 2; m.material.uniforms.gain.value = 1.12; for (const h of this.d.hot) if (h.shot) h.p = snap(m, h.p, h.n); this.base = m; this.lift.add(m); if (this.late) { this.app.renderer.initTexture(m.material.uniforms.map.value); this.app.shade(this); this.app.wake(3); } });
    return Promise.race([this.dp, new Promise((r) => setTimeout(() => { this.late = true; r(); }, 9000))]).then(() => { this.dp.catch(() => {}); });
  }
  detail() { return Promise.resolve(); } want() {} closeAll() {} get() { return 0; } set() {} toggle() { return false; } doors() {} get anyDoor() { return false; } setLights() {} setPower() {} setPaint() {} setXray() {} covered() { return false; } pick() { return null; } update() { return false; }
  point(p, _n, out = new THREE.Vector3()) { return this.lift.localToWorld(out.set(...(p || [0, 1, 0]))); }
  dir(n, out = new THREE.Vector3()) { return out.set(...n).normalize().applyQuaternion(this.root.quaternion); }
}
