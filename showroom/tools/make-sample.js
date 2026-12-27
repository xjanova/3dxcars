// Dev only. Films the TREK model outdoors as if with a phone and a 360 camera, to have test files for add.html.
// In the console of http://localhost:5273/?auto&dev&fix :  (await import('/tools/make-sample.js')).default(app)
// Pictures land in .shots/sample-*.jpg ; README.md part "รถตัวอย่าง" says how to turn them into a car.
import * as THREE from 'three';

// A hidden tab makes every encode wait about a second, so many run side by side.
const busy = new Set();
const save = async (cv, n, q = .92) => { const o = new OffscreenCanvas(cv.width, cv.height); o.getContext('2d', { willReadFrequently: true }).drawImage(cv, 0, 0); const job = o.convertToBlob({ type: 'image/jpeg', quality: q }).then((b) => fetch('/__shot?n=' + n, { method: 'POST', body: b, headers: { 'x-3dx': '1' } })).then((r) => { if (!r.ok) throw new Error('shot ' + r.status); }).finally(() => busy.delete(job)); busy.add(job); if (busy.size >= 24) await Promise.race(busy); };
function rand(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function outdoors(r) {
  const s = new THREE.Scene(), R = rand(7), sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){float y=normalize(d).y;vec3 c=mix(vec3(.93,.95,.98),vec3(.42,.62,.92),smoothstep(0.,.7,y));gl_FragColor=vec4(y<0.?vec3(.42,.42,.41):c*1.15,1.);}' })); s.add(sky);
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#7c7d80'; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 26000; i++) { const v = 95 + R() * 70 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},.5)`; g.fillRect(R() * 1024, R() * 1024, 1 + R() * 2.5, 1 + R() * 2.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 22); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const fl = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: .95 })); fl.receiveShadow = true; s.add(fl);
  const box = (x, y, z, w, h, d, k, rough = .85) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: k, roughness: rough })); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; s.add(m); return m; };
  for (let i = -5; i <= 5; i++) { box(i * 3.1, .002, -9, .12, .006, 5, '#f1f1ec'); box(i * 3.1, .002, 9, .12, .006, 5, '#f1f1ec'); }
  box(0, 0, -17, 46, 2.1, .3, '#d9d4c8'); box(-23, 0, 0, .3, 2.1, 34, '#cfd3d6'); box(23, 0, 3, .3, 1.5, 28, '#c9b9a2'); box(-8, 0, -27, 15, 8, 10, '#e4ddcf'); box(12, 0, -29, 12, 12, 10, '#b7c4cf'); box(-34, 0, 6, 10, 10, 16, '#d8c3ae'); box(34, 0, -4, 10, 7, 18, '#c5cdbd'); box(4, 0, 31, 22, 6, 9, '#dcd6da'); box(-16, 0, 29, 9, 10, 8, '#a9b7c6');
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { box(-14 + i * 3, 1.2 + j * 2.4, -21.95, 1.5, 1.3, .1, '#51626f', .2); box(-5 + i * 4.2, 1.2 + j * 1.5, 26.45, 1.8, 1, .1, '#5a6a76', .2); }
  for (const [x, z] of [[-18, -14], [-7, -14.5], [6, -14.5], [17, -13], [20, 8], [13, 16], [-3, 17], [-14, 15], [-20, 5], [-20, -5]]) { box(x, 0, z, .22, 1.9, .22, '#6d5644'); for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.8 + R() * .55, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(.27 + R() * .06, .38, .24 + R() * .12), roughness: .9, flatShading: true })); m.position.set(x + (R() - .5) * 1.5, 2.2 + R() * 1.4, z + (R() - .5) * 1.5); m.castShadow = true; s.add(m); } }
  const day = new THREE.HemisphereLight('#dfeaff', '#8b857c', 2.2); s.add(day); const p = new THREE.PMREMGenerator(r); s.environment = p.fromScene(s, .02, .1, 400).texture; p.dispose(); s.environmentIntensity = 1.05; day.intensity = .35;
  const sun = new THREE.DirectionalLight('#fff1dd', 2.5); sun.position.set(7, 12, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .015; s.add(sun); return s;
}

export default async function make(app, { secs = 24, fps = 15, only } = {}) {
  app.manual = true; const c = app.cars.find((x) => x.d.id === 'trek'); await c.detail(); c.want(true); c.quiet = true; c.setPaint('silver'); const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .92; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; const s = outdoors(r), car = c.lift; s.add(car); car.position.set(0, 0, 0); car.rotation.set(0, 0, 0); c.lift.updateMatrixWorld(true);
  // a scratch on the rear bumper, so there is something honest to report
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 128; const q = sc.getContext('2d'), R = rand(3); for (let i = 0; i < 26; i++) { q.strokeStyle = `rgba(${200 + R() * 50 | 0},${200 + R() * 45 | 0},${196 + R() * 40 | 0},${.35 + R() * .5})`; q.lineWidth = .8 + R() * 2.4; q.beginPath(); const y = 25 + R() * 78; q.moveTo(20 + R() * 130, y); q.quadraticCurveTo(230, y + (R() - .5) * 30, 300 + R() * 190, y + (R() - .5) * 26); q.stroke(); }
  r.shadowMap.autoUpdate = false; const fresh = () => { r.shadowMap.needsUpdate = true; }, steps = (n) => { for (let i = 0; i < n; i++) c.update(1 / 30); fresh(); }, cam = new THREE.PerspectiveCamera(50, 16 / 9, .03, 400), film = async (name, dir) => {
    r.setPixelRatio(1); r.setSize(1920, 1080, false); cam.aspect = 16 / 9; cam.fov = 39; cam.updateProjectionMatrix(); const n = secs * fps, w = []; let sum = 0; for (let i = 0; i < n; i++) { const v = 1 + .42 * Math.sin(i / n * 17) + .25 * Math.sin(i / n * 41 + 1); w.push(sum); sum += v; }
    for (let i = 0; i < n; i++) { const a = dir * w[i] / sum * Math.PI * 2 * 1.03, t = i / fps, d = 6.15 + .18 * Math.sin(t * .7); cam.position.set(Math.cos(a) * d, 1.52 + .025 * Math.sin(t * 7.4), Math.sin(a) * d); cam.lookAt(.02 * Math.sin(t * 1.9), .80 + .03 * Math.sin(t * 2.3), .05 * Math.sin(t * 1.3)); cam.rotateZ(.006 * Math.sin(t * 1.1)); r.render(s, cam); await save(r.domElement, `sample-${name}-${String(i).padStart(4, '0')}`, .9); }
  };
  const still = async (name, p, t, fov = 45, w = 2016, h = 1512) => { r.setSize(w, h, false); cam.aspect = w / h; cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(...p); cam.lookAt(...t); r.render(s, cam); await save(r.domElement, 'sample-' + name); };
  const lamp = new THREE.PointLight('#fff4e4', 0, 6, 1.5); s.add(lamp);
  if (only === 'time') { r.setSize(1920, 1080, false); cam.position.set(6, 1.5, 0); cam.lookAt(0, .8, 0); const gl = r.getContext(), b = new Uint8Array(4), o = {}; for (const k of ['first', 'shadow', 'plain', 'plain2']) { if (k === 'shadow') fresh(); const t = performance.now(); r.render(s, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); o[k] = Math.round(performance.now() - t); } o.calls = r.info.render.calls; o.tris = r.info.render.triangles; return o; }
  const tx = new THREE.CanvasTexture(sc); tx.colorSpace = THREE.SRGBColorSpace; const bx = -2.924, by = .585; const m = new THREE.Mesh(new THREE.PlaneGeometry(.34, .075), new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.set(bx - .003, by, .42); m.rotation.y = -Math.PI / 2; s.add(m);
  steps(90); const want = (k) => !only || only.includes(k);
  if (want('closed')) await film('closed', -1);
  m.visible = false; for (const d of ['doorFL', 'doorFR', 'doorRL', 'doorRR', 'hood', 'tailgate']) c.set(d, 1); steps(60); if (want('open')) await film('open', 1);
  if (want('stills')) { lamp.intensity = 2.5; lamp.position.set(1.7, 2.4, .3); await still('bay-1', [2.9, 1.95, .55], [1.5, .85, 0]); await still('bay-2', [2.35, 1.75, -.55], [1.55, .82, .15], 42); lamp.intensity = 0; }
  m.visible = true; for (const d in c.parts) c.set(d, 0); steps(60);
  if (want('stills')) {
    await still('mark-1', [bx - .80, by + .34, .88], [bx, by + .03, .40], 38); const wh = [-1.63, .36, .95]; await still('mark-2', [-1.95, .72, 2.15], wh, 38);
    m.visible = false; car.position.y = 1.55; car.updateMatrixWorld(true); fresh(); lamp.intensity = 9; lamp.position.set(.3, .35, 0); await still('under-1', [2.6, .55, 1.5], [.2, 1.85, 0], 58); lamp.position.set(-1.4, .35, 0); await still('under-2', [-3.1, .6, -1.2], [-1.2, 1.85, 0], 56); lamp.intensity = 0; car.position.y = 0; car.updateMatrixWorld(true); fresh();
  }
  if (want('seats')) {
    c.setPower(true); for (let i = 0; i < 40; i++) c.update(.05); const rt = new THREE.WebGLCubeRenderTarget(3072, { type: THREE.HalfFloatType, generateMipmaps: false }), cc = new THREE.CubeCamera(.03, 300, rt); s.add(cc);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, depthTest: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform samplerCube t;void main(){float a=(u.x-.5)*6.2831853,e=(u.y-.5)*3.14159265;vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));gl_FragColor=vec4(textureCube(t,d).rgb,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })), qs = new THREE.Scene(); qs.add(quad); lamp.intensity = .5;
    for (const [k, p] of Object.entries(c.d.eye)) { cc.position.set(...p); lamp.position.set(p[0] + .2, p[1] + .12, 0); cc.update(r, s); r.setSize(6144, 3072, false); r.render(qs, new THREE.Camera()); await save(r.domElement, 'sample-seat-' + k, .9); }
  }
  await Promise.all(busy); r.dispose(); return 'done';
}
