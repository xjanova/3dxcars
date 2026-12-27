// The lot: orbit-station dome, honeycomb floor with reflections, hexagon platforms with kanok ornament.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = (h) => new THREE.Color(h);
export const DECK = .12;             // platform height, also the mirror plane
export const HEX = 3.95;             // platform radius
const TAU = Math.PI * 2;

const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}`;
export const SUN = new THREE.Vector3(.36, .135, -.92).normalize();

/** Space, nebula, Earth limb and sunrise, drawn once into a cube map. */
export function makeSky(renderer, size) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun;${NOISE}
    void main(){
      vec3 n=normalize(d);float up=n.y;
      vec3 c=mix(vec3(.030,.018,.085),vec3(.010,.008,.040),smoothstep(0.,.8,up));
      float f=fbm(n*2.3+3.),g=fbm(n*4.6+vec3(f*2.2,1.,f));
      float bd=dot(n,normalize(vec3(.75,.62,.35)))*2.1,band=exp(-bd*bd);
      c+=(vec3(.42,.07,.55)*pow(g,2.8)*.95+vec3(.10,.09,.55)*pow(f,2.)*.55)*(.26+band*1.1);
      c+=vec3(.85,.30,.62)*pow(max(0.,g*f*3.0-.62),2.)*band*.8;
      vec3 e=normalize(vec3(.03,-1.,-.56));float R=1.225,a=acos(clamp(dot(n,e),-1.,1.)),k=(R-a);
      vec3 sd=normalize(sun);float near=max(0.,dot(n,sd));
      vec3 c0=c;float rim=smoothstep(-.0016,.0016,k);
      if(k>-.0016){
        vec3 q=n*7.;float land=smoothstep(.50,.58,fbm(q*1.1+7.)),cl=smoothstep(.48,.78,fbm(q*2.3+vec3(0.,4.,0.)+fbm(q*5.)*.6));
        float lit=smoothstep(.30,.0,k)*.9+.10;
        vec3 g2=mix(vec3(.010,.032,.12),vec3(.030,.050,.075),land)+vec3(.20,.26,.42)*cl*.75;
        vec3 cc=g2*(lit*1.3)+vec3(.10,.22,.70)*exp(-k*12.)*.80;
        float city=land*pow(n3(n*230.),9.)*smoothstep(.04,.22,k)*(1.-cl)*smoothstep(.45,.7,fbm(q*3.+2.));cc+=vec3(1.,.62,.22)*city*3.;
        cc+=vec3(1.,.45,.16)*pow(near,14.)*exp(-k*9.)*1.1;c=cc;
      }
      if(k<.0016){
        float r=max(0.,-k);vec3 ca=c0;ca+=vec3(.16,.42,1.15)*exp(-r*50.)*1.15+vec3(.20,.22,.75)*exp(-r*13.)*.30;
        ca+=vec3(1.25,.52,.18)*pow(near,60.)*exp(-r*9.)*.75;c=mix(ca,c,rim);
      }
      float sdist=acos(clamp(dot(n,sd),-1.,1.));
      c+=vec3(1.,.60,.30)*exp(-sdist*9.)*.26+vec3(1.,.78,.50)*exp(-sdist*42.)*1.1+vec3(7.,5.6,3.8)*smoothstep(.022,.014,sdist);
      gl_FragColor=vec4(c,1.);}`,
  })));
  new THREE.CubeCamera(.1, 50, rt).update(renderer, s);
  s.children[0].geometry.dispose(); s.children[0].material.dispose();
  return rt.texture;
}

function stars(n) {
  const p = [], c = [];
  while (p.length < n * 3) {
    const v = new THREE.Vector3().randomDirection(); if (v.y < .12) continue;
    v.multiplyScalar(150); p.push(v.x, v.y, v.z); const k = Math.random() ** 4 * 2.4 + .25, w = Math.random(); c.push(k * (.8 + .3 * w), k * .9, k * (1.15 - .3 * w));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
}

/** One Thai flame curl; unit size, grows towards -y. */
function flame(g, x, y, s, rot, flip = 1) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s * flip, s);
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(.42, -.06, .62, -.34, .50, -.60); g.bezierCurveTo(.44, -.75, .24, -.74, .22, -.59); g.bezierCurveTo(.21, -.49, .33, -.46, .36, -.54);
  g.bezierCurveTo(.30, -.40, .10, -.46, .13, -.64); g.bezierCurveTo(.16, -.88, .48, -.92, .60, -.72);
  g.bezierCurveTo(.66, -.92, .52, -1.08, .74, -1.38); g.bezierCurveTo(.74, -1.10, .98, -.92, .84, -.60); g.bezierCurveTo(.70, -.26, .40, .04, 0, 0);
  g.fill(); g.stroke();
  g.restore();
}
function kanok(g, x, y, s, rot, flip = 1) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(flip, 1);
  for (const [a, b, k, r] of [[0, 0, 1, 0], [.62, .10, .74, .42], [1.12, .34, .55, .80], [-.42, .06, .62, -.46], [.30, -.86, .60, -.25], [1.50, .66, .38, 1.15]]) flame(g, a * s, b * s, s * k, r);
  g.lineWidth = s * .05; g.beginPath(); g.moveTo(-.55 * s, .16 * s); g.bezierCurveTo(.2 * s, .20 * s, 1.0 * s, .30 * s, 1.75 * s, 1.0 * s); g.stroke();
  g.restore();
}

function deckTexture() {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  const cx = N / 2, R = N / 2 * .985;
  const ring = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * TAU; g.lineTo(cx + Math.cos(a) * r, cx + Math.sin(a) * r); } g.closePath(); g.stroke(); };
  ring(R * .965, 3, '#c98f3e'); ring(R * .925, 1.4, '#7a5a34'); ring(R * .66, 1.2, '#2b3a66');
  g.shadowColor = '#ffb545'; g.shadowBlur = 14; g.fillStyle = 'rgba(255,196,96,.62)'; g.strokeStyle = '#ffd98c'; g.lineWidth = .035;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU;
    for (const f of [1, -1]) { g.save(); g.translate(cx + Math.cos(a) * R * .855, cx + Math.sin(a) * R * .855); g.rotate(a + Math.PI / 2); g.scale(f, 1); g.lineWidth = .04; kanok(g, 18, 14, 54, .38); g.restore(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Mirror pass: half-size picture of layer 0 seen from below the plane, blurred through its mip chain. */
export class Mirror {
  constructor(y) {
    this.y = y; this.on = false; this.cam = new THREE.PerspectiveCamera(); this.m = new THREE.Matrix4();
    this.rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.u = { uRefl: { value: this.rt.texture }, uReflM: { value: this.m }, uReflK: { value: 0 } };
  }
  size(w, h) { this.rt.setSize(Math.max(16, w >> 1), Math.max(16, h >> 1)); }
  render(r, scene, camera) {
    this.u.uReflK.value = this.on && !this.skip && camera.position.y > this.y + .05 ? 1 : 0; if (!this.u.uReflK.value) return;
    const v = this.cam, y = this.y, d = new THREE.Vector3(); camera.updateMatrixWorld(); camera.getWorldDirection(d);
    const p = camera.position, t = p.clone().add(d), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    v.position.set(p.x, 2 * y - p.y, p.z); v.up.set(up.x, -up.y, up.z).negate(); v.up.set(-up.x, up.y, -up.z).negate(); v.up.set(up.x, -up.y, up.z);
    v.lookAt(t.x, 2 * y - t.y, t.z); v.projectionMatrix.copy(camera.projectionMatrix); v.updateMatrixWorld();
    this.m.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // clip everything under the plane with an oblique near plane
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y).applyMatrix4(v.matrixWorldInverse), q = new THREE.Vector4(), e = v.projectionMatrix.elements, c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1 - .003; e[14] = c.w;
    const o = r.getRenderTarget(), sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, v); r.setRenderTarget(o); r.shadowMap.needsUpdate = sh;
  }
  /** adds the reflection to a standard material */
  patch(mat, k, lod, extra = '') {
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;\n#else\nvW=(modelMatrix*vec4(position,1.)).xyz;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform sampler2D uRefl;uniform mat4 uReflM;uniform float uReflK;float gGlow=0.;float gRough=1.;
        float hexd(vec2 p){p=abs(p);return max(dot(p,vec2(.8660254,.5)),p.y);}
        vec4 hexg(vec2 p){vec2 r=vec2(1.7320508,1.),h=r*.5;vec2 a=mod(p,r)-h,b=mod(p-h,r)-h;vec2 g=dot(a,a)<dot(b,b)?a:b;return vec4(g,p-g);}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${extra}`)
        .replace('#include <opaque_fragment>', `
        if(uReflK>.5){vec4 rc=uReflM*vec4(vW,1.);vec2 ru=rc.xy/rc.w;float nv=saturate(dot(normal,normalize(vViewPosition)));float fr=.05+.60*pow(1.-nv,3.6);
          float L=${lod.toFixed(2)}*gRough;vec2 px=1./vec2(textureSize(uRefl,0));vec3 rr=vec3(0.);
          for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.)*exp2(L)*.55*px;rr+=min(textureLod(uRefl,ru+o,L).rgb,vec3(6.));}
          outgoingLight+=rr*.25*fr*${k.toFixed(2)};}
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'mirror' + k + lod + extra.length;
    return mat;
  }
}

const hexPrism = (r0, r1, h, y) => { const g = new THREE.CylinderGeometry(r1, r0, h, 6, 1, true); g.rotateY(Math.PI / 6); g.translate(0, y + h / 2, 0); return g.toNonIndexed(); };

export function makeWorld(renderer, { tier, spots }) {
  const g = new THREE.Group(), mirror = new Mirror(DECK), anim = [];
  mirror.on = tier > 1;
  const sky = makeSky(renderer, tier > 0 ? 1024 : 512);
  g.add(stars(tier > 0 ? 1500 : 700));

  // ---- floor
  const path = spots.map((s) => `rgd=min(rgd,abs(length(p-vec2(${s.x.toFixed(2)},${s.z.toFixed(2)}))-5.25));`).join('');
  const floor = new THREE.MeshStandardMaterial({ color: '#2a2740', roughness: .34, metalness: .55, envMapIntensity: tier > 1 ? .30 : .75 });
  mirror.patch(floor, .72, 2.1, `
    {vec2 p=vW.xz;vec4 h=hexg(p/2.6);float e=(.5-hexd(h.xy))*2.6,w=fwidth(p.x)+fwidth(p.y);float id=fract(sin(dot(h.zw,vec2(12.98,78.23)))*43758.5);
     float line=1.-smoothstep(.012,.012+w*1.1,e);float fade=exp(-length(vW-cameraPosition)*.030);
     diffuseColor.rgb*=.86+.26*id;roughnessFactor*=.80+.42*id;gRough=.75+.5*id;diffuseColor.rgb*=1.-.75*line*fade;roughnessFactor=mix(roughnessFactor,.7,line*fade);
     float rgd=99.;${path}float R=length(p);float dash=step(.35,fract(atan(p.y,p.x)*14.));
     float arc=1.-smoothstep(.018,.018+w,rgd);float mid=(1.-smoothstep(.022,.022+w,abs(R-6.4)))*dash;gGlow=arc*.55+mid*.8;
     float edge=1.-smoothstep(.05,.05+w,abs(R-23.6));totalEmissiveRadiance+=vec3(1.,.62,.24)*(arc*.75+edge*2.)+vec3(.35,.75,1.2)*mid*1.0;}`);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(34, 96).rotateX(-Math.PI / 2), floor); fl.receiveShadow = true; fl.layers.set(1); fl.name = 'floor'; g.add(fl);

  // ---- platforms
  const deck = deckTexture(), topMat = new THREE.MeshStandardMaterial({ color: '#24233a', roughness: .20, metalness: .5, emissive: '#fff', emissiveMap: deck, emissiveIntensity: 1.25, envMapIntensity: tier > 1 ? .30 : .8 });
  mirror.patch(topMat, 1.0, 1.0);
  const pearl = new THREE.MeshPhysicalMaterial({ color: '#a9a4c0', roughness: .26, metalness: .35, clearcoat: tier > 0 ? 1 : 0, clearcoatRoughness: .1 });
  const glowMat = new THREE.MeshBasicMaterial({ color: C('#ffd9a0').multiplyScalar(2.6) }), glow2 = new THREE.MeshBasicMaterial({ color: C('#8fa8ff').multiplyScalar(1.9) });
  const topG = new THREE.CircleGeometry(HEX - .16, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6);
  const side = mergeGeometries([hexPrism(HEX + .10, HEX - .02, .075, 0), hexPrism(HEX - .05, HEX - .16, .035, DECK - .035)]), rim = hexPrism(HEX - .015, HEX - .035, .012, .0745), rim2 = hexPrism(HEX + .16, HEX + .11, .010, .002);
  side.rotateY(-Math.PI / 6 + 0); rim.rotateY(-Math.PI / 6); rim2.rotateY(-Math.PI / 6);
  const n = spots.length, iTop = new THREE.InstancedMesh(topG, topMat, n), iSide = new THREE.InstancedMesh(side, pearl, n), iRim = new THREE.InstancedMesh(rim, glowMat, n), iRim2 = new THREE.InstancedMesh(rim2, glow2, n);
  const o = new THREE.Object3D();
  spots.forEach((s, i) => { o.position.set(s.x, 0, s.z); o.rotation.set(0, s.hexYaw, 0); o.updateMatrix(); iSide.setMatrixAt(i, o.matrix); iRim.setMatrixAt(i, o.matrix); iRim2.setMatrixAt(i, o.matrix); o.position.y = DECK; o.updateMatrix(); iTop.setMatrixAt(i, o.matrix); });
  iTop.layers.set(1); iSide.layers.set(1); iTop.receiveShadow = iSide.receiveShadow = true; iTop.name = 'deck'; g.add(iTop, iSide, iRim, iRim2);

  // ---- dome: dual of an icosphere gives hexagons with a few pentagons
  const ico = new THREE.IcosahedronGeometry(1, 2), P = ico.attributes.position, tri = [], key = (v) => v.toArray().map((q) => Math.round(q * 1e3)).join(), edges = new Map(), R = 33;
  for (let i = 0; i < P.count; i += 3) { const a = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(P, i + k)), m = a[0].clone().add(a[1]).add(a[2]).normalize(); tri.push(m); for (let k = 0; k < 3; k++) { const e = [key(a[k]), key(a[(k + 1) % 3])].sort().join('|'); (edges.get(e) || edges.set(e, []).get(e)).push(m); } }
  const beams = []; const turn = new THREE.Matrix4().makeRotationY(.31);
  for (const [a, b] of edges.values()) { if (!b) continue; const p = a.clone().applyMatrix4(turn).multiplyScalar(R), q = b.clone().applyMatrix4(turn).multiplyScalar(R); if (Math.max(p.y, q.y) < 1) continue; if (p.y < 0) p.lerp(q, -p.y / (q.y - p.y)); if (q.y < 0) q.lerp(p, -q.y / (p.y - q.y)); beams.push([p, q]); }
  const bar = new THREE.CylinderGeometry(.30, .30, 1, 6).rotateX(Math.PI / 2), strip = new THREE.BoxGeometry(.10, .10, 1), node = new THREE.IcosahedronGeometry(.52, 1);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#b9b2cf', roughness: .28, metalness: .75 }), goldLine = new THREE.MeshBasicMaterial({ color: C('#ffc27a').multiplyScalar(1.5) });
  const iB = new THREE.InstancedMesh(bar, frameMat, beams.length), iG = new THREE.InstancedMesh(strip, goldLine, beams.length), iN = new THREE.InstancedMesh(node, frameMat, beams.length);
  beams.forEach(([p, q], i) => {
    const m = p.clone().add(q).multiplyScalar(.5); o.scale.set(1, 1, p.distanceTo(q)); o.position.copy(m); o.up.copy(m).normalize(); o.lookAt(q); o.updateMatrix(); iB.setMatrixAt(i, o.matrix);
    o.position.addScaledVector(m.clone().normalize(), -.30); o.updateMatrix(); iG.setMatrixAt(i, o.matrix); o.scale.setScalar(1); o.position.copy(p); o.updateMatrix(); iN.setMatrixAt(i, o.matrix);
  });
  o.up.set(0, 1, 0); g.add(iB, iG, iN);

  // ---- parapet with light line, gold flames on the dome feet
  const wall = new THREE.LatheGeometry([[31.6, 0], [31.6, .75], [31.75, .95], [32.4, .95], [32.6, .6], [32.6, 0]].map((v) => new THREE.Vector2(...v)), 96);
  const wm = new THREE.Mesh(wall, new THREE.MeshStandardMaterial({ color: '#4c4668', roughness: .3, metalness: .6, side: THREE.DoubleSide })); g.add(wm);
  const lineG = new THREE.TorusGeometry(31.57, .035, 6, 128).rotateX(Math.PI / 2); for (const [y, m] of [[.70, goldLine], [.12, glow2]]) { const t = new THREE.Mesh(lineG, m); t.position.y = y; g.add(t); }
  const fc = document.createElement('canvas'); fc.width = 256; fc.height = 512; const fg = fc.getContext('2d'); fg.fillStyle = 'rgba(255,190,84,.80)'; fg.strokeStyle = '#ffe2a2'; fg.lineWidth = .05; fg.shadowColor = '#ff9a2a'; fg.shadowBlur = 16;
  for (let i = 0; i < 4; i++) { flame(fg, 70 + i * 14, 480 - i * 104, 120 - i * 17, .10 - i * .05); flame(fg, 74 + i * 12, 470 - i * 104, 74 - i * 9, -.25, -.7); }
  const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; const fm = new THREE.MeshBasicMaterial({ map: ft, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: C('#fff').multiplyScalar(1.5) });
  for (const [a, f] of [[-.62, 1], [.62, -1], [-1.9, 1], [1.9, -1], [3.14, 1]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(3.4 * f, 6.8), fm); q.position.set(Math.sin(a) * 30.6, 4.4, -Math.cos(a) * 30.6); q.lookAt(0, 3.4, 0); if (f < 0) q.scale.x = 1; g.add(q); }

  // ---- planters
  const leaf = new THREE.PlaneGeometry(.17, 1.15, 1, 5); { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + .575) / 1.15; p.setXYZ(i, p.getX(i) * Math.sin(Math.min(1, v * 1.15 + .1) * Math.PI) * 1.2, v * 1.0 - v * v * .28, v * v * .62); } leaf.computeVertexNormals(); }
  const pots = []; for (const a of [-.40, .40, -.86, .86, -1.35, 1.35, -2.2, 2.2, -2.75, 2.75]) pots.push([Math.sin(a) * 27.6, -Math.cos(a) * 27.6]);
  const nl = tier > 0 ? 46 : 22, iL = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ color: '#3f8a4c', roughness: .55, side: THREE.DoubleSide }), pots.length * nl), col = new THREE.Color();
  pots.forEach(([x, z], j) => { for (let i = 0; i < nl; i++) { const a = i * 2.4, r = Math.sqrt(i / nl) * .62; o.position.set(x + Math.cos(a) * r, .62, z + Math.sin(a) * r); o.rotation.set(0, -a + Math.PI / 2 + Math.sin(i * 5), 0); o.scale.setScalar(.75 + .55 * ((i * 37 % 17) / 17)); o.updateMatrix(); iL.setMatrixAt(j * nl + i, o.matrix); iL.setColorAt(j * nl + i, col.setHSL(.33 + .06 * ((i * 13 % 7) / 7), .48, .40 + .25 * ((i * 11 % 5) / 5))); } });
  const pg = mergeGeometries([hexPrism(.72, .92, .60, 0), new THREE.CircleGeometry(.90, 6).rotateX(-Math.PI / 2).translate(0, .595, 0).toNonIndexed()]), iP = new THREE.InstancedMesh(pg, pearl, pots.length), iR = new THREE.InstancedMesh(hexPrism(.76, .765, .02, .05), glowMat, pots.length);
  o.scale.setScalar(1); o.rotation.set(0, 0, 0); pots.forEach(([x, z], j) => { o.position.set(x, 0, z); o.updateMatrix(); iP.setMatrixAt(j, o.matrix); iR.setMatrixAt(j, o.matrix); }); g.add(iL, iP, iR);

  // ---- docking tower outside, left of the sunrise
  const tw = new THREE.Group(), tl = (pts, m) => { const q = new THREE.Mesh(new THREE.LatheGeometry(pts.map((v) => new THREE.Vector2(...v)), 40), m); tw.add(q); return q; };
  const hull = new THREE.MeshStandardMaterial({ color: '#8d86ad', roughness: .4, metalness: .6, side: THREE.DoubleSide }); tl([[2.2, -30], [2.2, 2], [7, 4], [7.4, 4.8], [7, 5.4], [2.6, 5.8], [2.4, 9], [11, 10.6], [11.6, 11.6], [11, 12.4], [3, 13], [2.6, 16], [5, 17], [5, 18], [1, 18.6], [.4, 24], [.1, 30]], hull);
  for (const [r, y] of [[7.42, 4.8], [11.62, 11.6], [5.05, 17.5]]) { const q = new THREE.Mesh(new THREE.TorusGeometry(r, .10, 5, 72).rotateX(Math.PI / 2), goldLine); q.position.y = y; tw.add(q); }
  tw.position.set(-46, -4, -58); g.add(tw);

  // ---- slow dust in the light
  if (tier > 0) { const q = []; for (let i = 0; i < 260; i++) q.push((Math.random() - .5) * 44, Math.random() * 9, (Math.random() - .5) * 44); const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dx = dc.getContext('2d'), gr = dx.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); dx.fillStyle = gr; dx.fillRect(0, 0, 32, 32); const d = new THREE.Points(dg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dc), color: '#ffd9a8', size: .034, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })); d.name = 'dust'; d.layers.set(1); g.add(d); anim.push((t) => { d.position.set(Math.sin(t * .05) * 1.4, Math.sin(t * .08) * .5, Math.cos(t * .04) * 1.4); d.rotation.y = t * .006; }); }

  // ---- light
  const sun = new THREE.DirectionalLight('#ffe9cf', 1.7); sun.position.set(6, 12, 5); sun.target = new THREE.Object3D(); g.add(sun, sun.target);
  if (tier > 1) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 34 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .012; sun.shadow.radius = 3; }
  const lamp = new THREE.PointLight('#eaf1ff', 0, 7, 1.6); lamp.position.set(0, 2, 0); g.add(lamp);
  return { group: g, sky, mirror, sun, lamp, floor: fl, deck: iTop, topMat, update: (t) => anim.forEach((f) => f(t)) };
}

/** Soft contact shadow for one car, rendered once from below. */
export function contactShadow(renderer, object, w, l) {
  const S = 256, mk = () => new THREE.WebGLRenderTarget(S, S, { generateMipmaps: false }), a = mk(), b = mk();
  const cam = new THREE.OrthographicCamera(-l / 2, l / 2, w / 2, -w / 2, 0, .85); cam.position.set(0, -.01, 0); cam.up.set(0, 0, 1); cam.lookAt(0, 1, 0);
  const sc = new THREE.Scene(), parent = object.parent, keep = [object.position.clone(), object.quaternion.clone()], m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float d;void main(){vec4 p=modelViewMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float d;void main(){gl_FragColor=vec4(vec3(1.),1.-smoothstep(.0,.62,d)*.62);}' });
  object.position.set(0, 0, 0); object.quaternion.identity(); sc.add(object); object.updateMatrixWorld(true); sc.overrideMaterial = m;
  const o = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()).clone(), ca = renderer.getClearAlpha(), sh = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false;
  renderer.setClearColor(0, 0); renderer.setRenderTarget(a); renderer.clear(); renderer.render(sc, cam);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec2 d;void main(){float s=0.,w=0.;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)/14.);s+=texture2D(t,u+d*float(i)).a*k;w+=k;}gl_FragColor=vec4(0.,0.,0.,s/w);}', depthTest: false, blending: THREE.NoBlending })), qs = new THREE.Scene(), qc = new THREE.Camera(); qs.add(quad);
  for (const k of [1.0, 1.9, .7]) { for (const [src, dst, x, y] of [[a, b, k / S, 0], [b, a, 0, k / S]]) { quad.material.uniforms.t.value = src.texture; quad.material.uniforms.d.value.set(x, y); renderer.setRenderTarget(dst); renderer.clear(); renderer.render(qs, qc); } }
  renderer.setRenderTarget(o); renderer.setClearColor(cc, ca); renderer.shadowMap.enabled = sh; b.dispose(); m.dispose(); quad.geometry.dispose(); quad.material.dispose();
  object.position.copy(keep[0]); object.quaternion.copy(keep[1]); if (parent) parent.add(object); else sc.remove(object);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(l, w), new THREE.MeshBasicMaterial({ map: a.texture, transparent: true, opacity: .92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  pl.rotation.x = -Math.PI / 2; pl.position.y = .004; pl.layers.set(1); pl.renderOrder = 1; return pl;
}
