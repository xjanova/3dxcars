// Saleswoman: skinned body with procedural motion (walk with planted feet, arm poses by IK, blink, lip movement).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** model space (forward, left, up) -> three space */
const M = (x, y, z) => new THREE.Vector3(x, z, -y);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ face
const FW = 768, FH = 960;
const fx = (y) => (.5 - y / .2) * FW, fy = (z) => (1 - (z - 1.47) / .25) * FH, mm = FW / 200;

function paintFace(g, s) {
  const k = mm;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const sk = g.createLinearGradient(0, 0, 0, FH);
  sk.addColorStop(0, '#f3cdb2'); sk.addColorStop(.55, '#f4ccb1'); sk.addColorStop(1, '#eec0a3');
  g.fillStyle = sk; g.fillRect(0, 0, FW, FH);
  const blob = (x, y, r, c, sx = 1) => {
    g.save(); g.translate(x, y); g.scale(sx, 1);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, c); q.addColorStop(1, c.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore();
  };
  for (const e of [-1, 1]) {
    blob(fx(e * .045), fy(1.561), 23 * k, 'rgba(236,120,112,.30)', 1.1);
    blob(fx(e * .034), fy(1.604), 20 * k, 'rgba(160,92,78,.26)', 1.25);
    blob(fx(e * .0085), fy(1.560), 4 * k, 'rgba(150,70,60,.45)', 1.2);
  }
  blob(fx(0), fy(1.549), 9 * k, 'rgba(206,120,104,.28)', .8);
  blob(fx(0), fy(1.525), 14 * k, 'rgba(190,110,96,.22)', 1.4);
  for (const e of [-1, 1]) eye(g, fx(e * .0330), fy(1.5955), -e, k, s);
  mouth(g, fx(0), fy(1.5372), k, s);
}

function eye(g, x, y, e, k, s) {
  g.save(); g.translate(x, y); g.scale(e * k * 1.18, k * 1.24);        // +x = outer corner, millimetres
  const o = 1 - s.blink, up = -6.1 * o + 2.6 * (1 - o), lo = 4.2 - .7 * s.smile;
  const lidU = (h) => { g.moveTo(-14.2, 2.0); g.bezierCurveTo(-8.5, h - 1.2, 4.5, h - 3.2, 15.2, -1.6); };
  const almond = () => { g.beginPath(); lidU(up); g.bezierCurveTo(9.5, lo + .4, -4, lo + 1.8, -14.2, 2.0); g.closePath(); };
  if (o > .08) {
    g.save(); almond(); g.fillStyle = '#f7f1f0'; g.fill(); g.clip();
    const gx = s.gx * 3.4 * e + .5, gy = -.9 - s.gy * 2.2;
    const ir = g.createRadialGradient(gx, gy + 1.6, .6, gx, gy, 6.7);
    ir.addColorStop(0, '#8a5632'); ir.addColorStop(.55, '#5a331d'); ir.addColorStop(.86, '#2f1a10'); ir.addColorStop(1, '#1a0e09');
    g.fillStyle = ir; g.beginPath(); g.arc(gx, gy, 6.6, 0, TAU); g.fill();
    g.fillStyle = '#0b0604'; g.beginPath(); g.arc(gx, gy, 2.9, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(gx - 2.1 * e, gy - 2.5, 1.55, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(gx + 2.3 * e, gy + 2.3, .8, 0, TAU); g.fill();
    const sh = g.createLinearGradient(0, up - 3, 0, up + 5); sh.addColorStop(0, 'rgba(50,20,20,.65)'); sh.addColorStop(1, 'rgba(50,20,20,0)');
    g.fillStyle = sh; g.fillRect(-16, -14, 33, 24);
    g.restore();
  }
  g.lineCap = 'round';
  g.strokeStyle = '#1d100c'; g.lineWidth = 2.1; g.beginPath(); lidU(up); g.lineTo(18.4, -4.6); g.stroke();
  g.lineWidth = .85;
  g.lineWidth = .6; for (let i = 0; i < 5; i++) { const t = .60 + i * .085, X = -14 + 30 * t, Y = up + 2.2 - 5.0 * Math.sin(t * Math.PI) * o * .9 + .4 + 2 * (t - .5) ** 2; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + 1.0, Y - 1.3, X + 2.0 + i * .3, Y - 2.1 * (o * 1.2 - .25)); g.stroke(); }
  g.strokeStyle = 'rgba(120,62,50,.55)'; g.lineWidth = .8; g.beginPath(); g.moveTo(-11, -4.6); g.bezierCurveTo(-5, -10.4, 6, -11.6, 15, -6.2); g.stroke();
  g.strokeStyle = 'rgba(150,84,72,.5)'; g.lineWidth = .7; g.beginPath(); g.moveTo(-10, lo); g.bezierCurveTo(-3, lo + 2.3, 7, lo + 1.7, 13.5, .8); g.stroke();
  // brow
  g.fillStyle = 'rgba(70,42,30,.86)'; g.beginPath(); const b = -1.2 * s.brow;
  g.moveTo(-14, -14.5 + b); g.bezierCurveTo(-5, -19.4 + b, 6, -21.4 + b, 19, -15.6 + b); g.bezierCurveTo(7, -18.0 + b, -4, -15.8 + b, -13.6, -11.6 + b); g.closePath(); g.fill();
  g.restore();
}

function mouth(g, x, y, k, s) {
  g.save(); g.translate(x, y); g.scale(k, k);
  const w = 20.5 + 4.2 * s.smile - 3.5 * s.round, up = 3.6 * s.smile, o = 10.5 * s.open, t = Math.max(o, 3.4 * s.smile);
  const c = -up;                                   // corner height
  // inside
  g.fillStyle = '#5a1518'; g.beginPath(); g.moveTo(-w + 2, c); g.quadraticCurveTo(0, .8 + up * .1, w - 2, c); g.quadraticCurveTo(0, t * 1.7 + 1.6 + up * .8, -w + 2, c); g.fill();
  if (t > .8) {
    g.save(); g.clip(); g.fillStyle = '#fbf7f4'; g.beginPath(); g.moveTo(-w + 3, c - 1); g.quadraticCurveTo(0, -.6, w - 3, c - 1); g.lineTo(w - 4, c + 2); g.quadraticCurveTo(0, 5.4 + up * .4, -w + 4, c + 2); g.fill();
    g.fillStyle = 'rgba(214,98,98,.9)'; g.beginPath(); g.ellipse(0, t * .95 + 4.6, w * .5, 2.6, 0, 0, TAU); g.fill(); g.restore();
  }
  const lip = g.createLinearGradient(0, -7, 0, 12 + o); lip.addColorStop(0, '#c9545a'); lip.addColorStop(.5, '#de6d70'); lip.addColorStop(1, '#cf5c62');
  g.fillStyle = lip;
  g.beginPath(); g.moveTo(-w, c); g.bezierCurveTo(-w * .55, -4.2, -4.8, -7.0, 0, -4.7); g.bezierCurveTo(4.8, -7.0, w * .55, -4.2, w, c);
  g.quadraticCurveTo(0, 1.0 + up * .1, -w, c); g.fill();
  g.beginPath(); g.moveTo(-w, c); g.quadraticCurveTo(0, t * 1.7 + 1.6 + up * .8, w, c); g.bezierCurveTo(w * .5, 8.2 + t * 1.25 + up * .4, -w * .5, 8.2 + t * 1.25 + up * .4, -w, c); g.fill();
  g.fillStyle = 'rgba(255,214,210,.42)'; g.beginPath(); g.ellipse(0, 5.4 + t * 1.22 + up * .3, w * .34, 1.15, 0, 0, TAU); g.fill();
  g.restore();
}

function sashTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#a8742a'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#1b1c3a'; g.fillRect(17, 0, 94, 256);
  g.strokeStyle = '#f3d083'; g.lineWidth = 2.5; for (const x of [6, 13, 115, 122]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  const dia = (x, y, w, h, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + w, y); g.lineTo(x, y + h); g.lineTo(x - w, y); g.closePath(); g.fill(); };
  for (const y of [0, 64, 128, 192, 256]) {
    dia(64, y, 44, 30, '#e3b45a'); dia(64, y, 34, 22, '#2a2450'); dia(64, y, 26, 16, '#f0cb7a'); dia(64, y, 13, 8, '#7a1f3c');
    for (const s of [-1, 1]) { dia(64 + s * 44, y + 32, 16, 20, '#d9a548'); dia(64 + s * 44, y + 32, 8, 10, '#2a2450'); }
    dia(64, y + 32, 9, 11, '#f3d083');
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.fillStyle = '#fbe2a4'; g.beginPath(); g.arc(64 + Math.cos(a) * 30, y + Math.sin(a) * 19, 1.8, 0, TAU); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// ------------------------------------------------------------------ arms
const frame = (u, n, out = new THREE.Matrix4()) => {
  const a = u.clone().normalize(), c = a.clone().cross(n).normalize(), b = c.clone().cross(a);
  return out.makeBasis(a, b, c);
};
const quatFrom = (rest, u, n) => new THREE.Quaternion().setFromRotationMatrix(frame(u, n).multiply(rest));

class Arm {
  constructor(b, side) {
    this.side = side; const k = side > 0 ? 'L' : 'R';
    this.b = [b['arm' + k], b['fore' + k], b['hand' + k]];
    const s = side;
    this.S = M(-.012, s * .148, 1.392); const E = M(-.020, s * .245, 1.150), W = M(.010, s * .318, .925);
    const ua = E.clone().sub(this.S), uf = W.clone().sub(E); this.la = ua.length(); this.lf = uf.length();
    const pole = M(-1, 0, 0);                                   // elbow points back at rest
    this.ra = frame(ua, pole).invert(); this.rf = frame(uf, pole).invert();
    const ax = M(.012, s * .040, -.11), th = M(1, s * .05, .05);
    this.rh = frame(ax, th).invert();
    this.cur = { w: W.clone(), p: M(-1, s * .2, 0), f: ax.clone().normalize(), t: M(1, 0, 0) };
  }
  /** pose: wrist, elbow pole, finger direction, thumb direction, all in chest space */
  update(pose, k) {
    const c = this.cur;
    c.w.lerp(pose.w, k); c.p.lerp(pose.p, k); c.f.lerp(pose.f, k).normalize(); c.t.lerp(pose.t, k).normalize();
    const d = c.w.clone().sub(this.S), D = clamp(d.length(), .16, this.la + this.lf - .002); d.normalize();
    const cosA = clamp((this.la ** 2 + D * D - this.lf ** 2) / (2 * this.la * D), -1, 1), A = Math.acos(cosA);
    const n = c.p.clone().addScaledVector(d, -c.p.dot(d)).normalize();
    const ua = d.clone().multiplyScalar(Math.cos(A)).addScaledVector(n, Math.sin(A));
    const uf = d.clone().multiplyScalar(D).addScaledVector(ua, -this.la).normalize();
    const qa = quatFrom(this.ra, ua, n), qf = quatFrom(this.rf, uf, n), qh = quatFrom(this.rh, c.f, c.t);
    this.b[0].quaternion.copy(qa);
    this.b[1].quaternion.copy(qa.invert().multiply(qf));
    this.b[2].quaternion.copy(qf.clone().invert().multiply(qh));
  }
}

const pose = (s, w, p, f, t) => ({ w: M(w[0], s * w[1], w[2]), p: M(p[0], s * p[1], p[2]), f: M(f[0], s * f[1], f[2]).normalize(), t: M(t[0], s * t[1], t[2]).normalize() });

// ------------------------------------------------------------------ body
export class Npc {
  constructor(gltf, { tier = 2 } = {}) {
    this.root = new THREE.Group(); this.root.name = 'npc';
    this.model = gltf.scene; this.root.add(this.model);
    this.b = {}; this.meshes = [];
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
    const cloth = (color, sheen, rough = .78) => (tier > 0 ? new THREE.MeshPhysicalMaterial({ vertexColors: true, color, roughness: rough, sheen: .7, sheenRoughness: .45, sheenColor: new THREE.Color(sheen) }) : std({ color, roughness: rough }));
    this.faceCanvas = document.createElement('canvas'); this.faceCanvas.width = FW; this.faceCanvas.height = FH;
    this.faceCtx = this.faceCanvas.getContext('2d');
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas); this.faceTex.colorSpace = THREE.SRGBColorSpace; this.faceTex.anisotropy = 8; this.faceTex.generateMipmaps = true;
    const mats = {
      face: std({ map: this.faceTex, roughness: .52 }), skin: std({ color: '#f1c7ab', roughness: .52 }), hair: std({ color: '#3a2219', roughness: .40, metalness: .05, envMapIntensity: 1.2 }),
      suit: cloth('#151b3c', '#4a5a9c'), trouser: cloth('#131938', '#445292'), lapel: cloth('#10152f', '#6f80c8', .5), blouse: std({ color: '#0f1530', roughness: .55 }),
      sash: std({ map: sashTexture(), roughness: .42, metalness: .45 }), belt: std({ color: '#10152c', roughness: .35 }), gold: std({ color: '#e6b85e', roughness: .22, metalness: 1 }), shoe: std({ color: '#0c1024', roughness: .18 }),
    };
    this.model.traverse((o) => {
      if (o.isBone) this.b[o.name] = o;
      if (o.isMesh) { o.material = mats[o.material.name] || mats.suit; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; this.meshes.push(o); }
    });
    this.b.head.scale.setScalar(1.07); this.rest = {}; for (const k in this.b) this.rest[k] = this.b[k].position.clone();
    this.arms = { L: new Arm(this.b, 1), R: new Arm(this.b, -1) };
    this.t = Math.random() * 9; this.phase = 0; this.walk = 0; this.speed = 0; this.turn = 0; this.yaw = 0;
    this.gesture = 'idle'; this.until = 0; this.point = null; this.look = null; this.lookYaw = 0; this.lookPitch = 0;
    this.face = { blink: 0, open: 0, smile: .75, round: 0, gx: 0, gy: 0, brow: 0 }; this.key = ''; this.nextBlink = 1.5; this.blinkT = 9; this.talking = 0; this.faceClock = 0;
    this.update(0);
  }

  get pos() { return this.root.position; }
  /** play a gesture for a while: idle, wai, wave, present, talk, think */
  play(g, sec = 3, target = null) { this.gesture = g; this.until = this.t + sec; this.point = target; }
  talk(sec) { this.talking = Math.max(this.talking, sec); }
  hush() { this.talking = 0; }

  /** speed in m/s along the heading, turn in rad/s */
  update(dt) {
    dt = Math.min(dt, .05); this.t += dt;
    const t = this.t, b = this.b, R = this.rest;
    this.root.rotation.y = this.yaw;
    const moving = Math.abs(this.speed) > .05, turning = Math.abs(this.turn) > .5;
    this.walk += ((moving ? 1 : turning ? .45 : 0) - this.walk) * damp(7, dt);
    const w = this.walk, stride = clamp(.62 + .42 * Math.abs(this.speed), .75, 1.55);
    this.phase = (this.phase + dt * (moving ? this.speed / stride : turning ? 1.1 : 0)) % 1; if (this.phase < 0) this.phase += 1;
    if (this.until && t > this.until) { this.gesture = 'idle'; this.until = 0; }

    // pelvis and spine
    const ph = this.phase * TAU, bob = Math.cos(ph * 2 + .5) * .011 * w, sway = Math.sin(ph) * .018 * w, idle = 1 - w;
    const br = Math.sin(t * 1.55), shift = Math.sin(t * .37) * idle;
    b.hips.position.set(R.hips.x, R.hips.y - .026 * w + bob - .004 * idle, R.hips.z + sway - shift * .018);
    b.hips.rotation.set(-Math.sin(ph) * .050 * w - shift * .030, Math.cos(ph) * .10 * w, 0);
    b.spine.rotation.set(Math.sin(ph) * .030 * w + shift * .018, -Math.cos(ph) * .07 * w, -.012 * w - .004 * br);
    const bow = this.gesture === 'wai' ? .16 : 0; this.bow = (this.bow || 0) + (bow - (this.bow || 0)) * damp(5, dt);
    b.chest.rotation.set(Math.sin(ph) * .022 * w + shift * .016, -Math.cos(ph) * .11 * w + (this.aimYaw || 0) * .25, .010 * br - this.bow);

    // legs: planted feet, two-bone IK in the side plane
    const hipDrop = R.hips.y - b.hips.position.y;
    for (const [k, off, s] of [['L', 0, 1], ['R', .5, -1]]) {
      let p = (this.phase + off) % 1, x, y = 0, pitch = 0; const S = .60 * stride * (moving ? 1 : 0), c0 = -.040;
      if (p < .60) {
        const q = p / .60; x = c0 + S * (.5 - q);
        const push = clamp((q - .60) / .40, 0, 1); pitch = -.62 * push ** 1.5 + .20 * clamp(1 - q / .14, 0, 1); y = .080 * push ** 1.7 + .010 * clamp(1 - q / .14, 0, 1);
      } else {
        const q = (p - .60) / .40, e = q * q * (3 - 2 * q); x = c0 + S * (e - .5);
        pitch = -.62 * (1 - q) ** 1.6 + .20 * q ** 2; y = .080 * (1 - q) ** 1.4 + .030 * Math.sin(q * Math.PI) + .010 * q;
      }
      x *= w; y *= w; pitch *= w;
      const ay = .125 + y, ax = -.022 + x, hx = 0, hy = .925 - hipDrop;
      const dx = ax - hx, dy = hy - ay, L1 = .4102, L2 = .3915, D = clamp(Math.hypot(dx, dy), .3, L1 + L2 - .0008), th = Math.atan2(dx, dy);
      const A = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), B = Math.acos(clamp((L2 * L2 + D * D - L1 * L1) / (2 * L2 * D), -1, 1));
      const g1 = th + A - .0293, g2 = th - B + .087;
      b['leg' + k].rotation.set(-b.hips.rotation.x + (sway - shift * .018) * 1.1 + s * -.012 * w, -b.hips.rotation.y * .8, g1);
      b['shin' + k].rotation.z = g2 - g1; b['foot' + k].rotation.z = pitch - g2;
    }

    // arms
    const g = moving && this.gesture === 'idle' ? 'walk' : this.gesture, P = this.poses(g, ph, t, w), k = damp(g === 'walk' ? 12 : 6.5, dt || 1);
    this.arms.L.update(P.L, k); this.arms.R.update(P.R, k);

    // head
    let ty = 0, tp = 0;
    if (this.look) {
      const h = V(0, 1.6, 0).add(this.root.position), d = this.look.clone().sub(h), a = wrap(Math.atan2(-d.z, d.x) - this.yaw);
      ty = clamp(a, -1.15, 1.15); tp = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -.5, .4);
      if (Math.abs(a) > 2.3) ty *= .3;
    }
    this.lookYaw += (ty - this.lookYaw) * damp(5, dt || 1); this.lookPitch += (tp - this.lookPitch) * damp(5, dt || 1);
    const nod = this.talking > 0 ? Math.sin(t * 3.1) * .035 + Math.sin(t * 1.7) * .03 : 0;
    b.neck.rotation.set(Math.sin(t * .8) * .012, this.lookYaw * .4 - b.chest.rotation.y * .5, this.lookPitch * .35 - this.bow * .7);
    b.head.rotation.set(Math.sin(t * .53) * .025 + (this.talking > 0 ? Math.sin(t * 1.3) * .04 : 0), this.lookYaw * .55 - b.chest.rotation.y * .5, this.lookPitch * .6 + nod - this.bow * .9);

    this.updateFace(dt, ty);
  }

  poses(g, ph, t, w) {
    const o = {};
    for (const s of [1, -1]) {
      const K = s > 0 ? 'L' : 'R', br = Math.sin(t * 1.55) * .004;
      if (g === 'walk') {
        const a = -Math.cos(ph) * s * .42 * clamp(.55 + this.speed * .4, .6, 1.25), r = .462;
        o[K] = pose(s, [Math.sin(a + .10) * r, .225, 1.392 - Math.cos(a) * r + .012], [-1, .25, -.1], [Math.sin(a + .35), -.04, -Math.cos(a + .35)], [.95, -.25, .2]);
      } else if (g === 'wai') {
        o[K] = pose(s, [.205, .024, 1.262], [-.25, 1, -.55], [.30, -.10, .95], [-.95, -.1, .30]);
      } else if (g === 'wave' && s < 0) {
        const q = Math.sin(t * 9) * .30; o[K] = pose(s, [.17, .30 + q * .12, 1.50], [-.3, .6, -1], [.10, q, 1], [.1, -1, q]);
      } else if (g === 'present' && s === this.pside) {
        const a = clamp(this.aimYaw || 0, -.9, 1.5), c = Math.cos(a), sn = Math.sin(a), n = Math.sin(t * 2.1) * .015;
        o[K] = pose(s, [-.01 + c * .42, .15 + sn * .42, 1.20 + n], [-.5, .3, -1], [c, sn, .10], [-sn * .8, c * .8, .45]);
      } else if (g === 'talk' && (s < 0) === (Math.sin(t * .9) > -.4)) {
        const q = Math.sin(t * 2.7), r = Math.sin(t * 1.9 + 1); o[K] = pose(s, [.27 + .03 * r, .19 + .05 * q, 1.135 + .035 * r], [-.5, .7, -.8], [.86, .15 + .2 * q, .42], [-.1, .8, .55]);
      } else if (g === 'think' && s < 0) {
        o[K] = pose(s, [.175, .055, 1.375], [-.1, .5, -1], [.15, -.45, .9], [.2, .4, .5]);
      } else {
        // hands folded in front, right over left
        o[K] = pose(s, [.158 + (s < 0 ? .020 : 0), .052, 1.030 + (s < 0 ? .010 : 0) + br], [-.35, 1, -.25], [.22, -1, -.42], [.55, .3, .75]);
      }
    }
    return o;
  }

  updateFace(dt, lookYaw) {
    const f = this.face;
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.nextBlink = 1.8 + Math.random() * 3.4; this.blinkT = 0; }
    this.blinkT += dt; f.blink = this.blinkT < .17 ? Math.sin(this.blinkT / .17 * Math.PI) : 0;
    if (this.talking > 0) {
      this.talking -= dt; const t = this.t * 1.0;
      const e = Math.max(0, .5 + .5 * Math.sin(t * 21) * Math.sin(t * 7.3 + 1)) * (.55 + .45 * Math.sin(t * 2.3)); f.open = clamp(e, .05, .85); f.round = clamp(.5 + .7 * Math.sin(t * 5.1), 0, .8); f.smile = .45;
    } else { f.open += (0 - f.open) * damp(14, dt); f.round *= 1 - damp(10, dt); f.smile += (.8 - f.smile) * damp(6, dt); }
    f.gx = clamp(lookYaw - this.lookYaw, -.6, .6); f.brow = this.talking > 0 ? .5 + .5 * Math.sin(this.t * 1.1) : .15;
    this.faceClock += dt;
    const q = (v, n) => Math.round(v * n), key = [q(f.blink, 4), q(f.open, 6), q(f.round, 3), q(f.smile, 5), q(f.gx, 5), q(f.brow, 2)].join();
    if (key !== this.key && (this.faceClock > .07 || !this.key)) { this.key = key; this.faceClock = 0; paintFace(this.faceCtx, f); this.faceTex.needsUpdate = true; }
  }

  /** aim the presenting arm at a world point; picks the hand on that side */
  aim(p) {
    if (!p) { this.aimYaw = 0; return; }
    const a = wrap(Math.atan2(-(p.z - this.pos.z), p.x - this.pos.x) - this.yaw);
    this.pside = a >= 0 ? 1 : -1; this.aimYaw = Math.abs(a);
    if (this.pside < 0) this.aimYaw = Math.abs(a);
  }

  dispose() { this.faceTex.dispose(); for (const m of this.meshes) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }
}
