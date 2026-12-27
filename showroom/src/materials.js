import * as THREE from 'three';

const C = (h) => new THREE.Color(h);

/** Tiny tiling normal map made in code (leather grain, carpet, tyre sidewall). */
function grain(size, fn, strength = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const im = g.createImageData(size, size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = fn(x / size, y / size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    im.data[i] = (dx / l * .5 + .5) * 255; im.data[i + 1] = (dy / l * .5 + .5) * 255; im.data[i + 2] = (1 / l * .5 + .5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Tiling cell noise: distance to the nearest of n jittered points. */
function cells(n, seed) {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const p = Array.from({ length: n }, () => [r(), r()]);
  return (x, y) => {
    let a = 9, b = 9;
    for (const [px, py] of p) {
      let dx = Math.abs(x - px), dy = Math.abs(y - py);
      if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy;
      const d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * Math.sqrt(n) * 1.6);
  };
}

let shared = null;
function textures() {
  if (shared) return shared;
  const leather = grain(128, cells(110, 7), 1.1);
  const carpet = grain(64, () => Math.random(), 1.6);
  leather.repeat.set(15, 15); carpet.repeat.set(16, 16);
  shared = { leather, carpet };
  return shared;
}

export const PAINT = {
  silver: { color: '#a9b4c9', metal: .82, rough: .30 },
  bronze: { color: '#7d5c3c', metal: .75, rough: .34 },
  white: { color: '#e9ecf2', metal: .10, rough: .32 },
  sky: { color: '#6fb0dc', metal: .45, rough: .32 },
  red: { color: '#a80f1c', metal: .55, rough: .28 },
  navy: { color: '#1c2f66', metal: .7, rough: .30 },
  black: { color: '#0c0e14', metal: .5, rough: .25 },
  gold: { color: '#c79a4b', metal: .85, rough: .30 },
};

/** Paint with a fresnel x-ray mode controlled by one uniform. */
export function makePaint(spec, tier = 2) {
  const m = tier > 0
    ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .025, vertexColors: true })
    : new THREE.MeshStandardMaterial({ vertexColors: true });
  m.color = C(spec.color); m.metalness = spec.metal; m.roughness = spec.rough;
  m.envMapIntensity = 1.15; m.side = THREE.DoubleSide;
  return m;
}

/** All shared materials, keyed by the names used in the GLB files. */
export function makeLibrary({ tier = 2 } = {}) {
  const T = textures();
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o, color: C(o.color ?? '#fff') });
  const L = {
    black: std({ color: '#07080b', roughness: .12, metalness: .2, side: THREE.DoubleSide }),
    plastic: std({ color: '#14161b', roughness: .62 }),
    dark: std({ color: '#0b0c0f', roughness: .85 }),
    under: std({ color: '#1b1e24', roughness: .75 }),
    rubber: std({ color: '#0d0e10', roughness: .82 }),
    seal: std({ color: '#0a0b0d', roughness: .7, side: THREE.DoubleSide }),
    chrome: std({ color: '#e8ecf4', roughness: .08, metalness: 1 }),
    alu: std({ color: '#c3c9d4', roughness: .30, metalness: 1 }),
    machined: std({ color: '#d9dde6', roughness: .20, metalness: 1 }),
    cast: std({ color: '#9aa1ad', roughness: .52, metalness: .85 }),
    steel: std({ color: '#6e747e', roughness: .45, metalness: .9 }),
    iron: std({ color: '#3c3f45', roughness: .6, metalness: .8 }),
    gunmetal: std({ color: '#2a2e36', roughness: .32, metalness: .9 }),
    disc: std({ color: '#8d939c', roughness: .28, metalness: 1 }),
    gold: std({ color: '#e0b25c', roughness: .22, metalness: 1 }),
    caliper: std({ color: '#c8923a', roughness: .35, metalness: .5 }),
    copper: std({ color: '#c8794a', roughness: .3, metalness: 1 }),
    orange: std({ color: '#ff5a08', roughness: .42 }),
    red: std({ color: '#b3121c', roughness: .4 }),
    yellow: std({ color: '#e9b21c', roughness: .45 }),
    label: std({ color: '#e9ecf2', roughness: .6 }),
    leather: std({ color: '#c9c2b8', roughness: .52, normalMap: T.leather }),
    leather2: std({ color: '#2b2d35', roughness: .55, normalMap: T.leather }),
    tan: std({ color: '#7c5234', roughness: .55, normalMap: T.leather }),
    stitch: std({ color: '#d9b26a', roughness: .6 }),
    trim: std({ color: '#1d1f26', roughness: .68, normalMap: T.leather, side: THREE.DoubleSide }),
    trimLight: std({ color: '#8f8b86', roughness: .7, normalMap: T.leather }),
    liner2: std({ color: '#26282d', roughness: .95, side: THREE.DoubleSide }),
    liner: std({ color: '#b9b7b4', roughness: .95 }),
    carpet: std({ color: '#17181c', roughness: 1, normalMap: T.carpet }),
    wood: std({ color: '#4a2f1d', roughness: .35 }),
    bedliner: std({ color: '#111215', roughness: .92, normalMap: T.carpet }),
    coolant: new THREE.MeshStandardMaterial({ color: C('#38b6ff'), roughness: .15, transparent: true, opacity: .78, emissive: C('#0b5f9a'), emissiveIntensity: .35 }),
    tank: new THREE.MeshStandardMaterial({ color: C('#e8eef6'), roughness: .3, transparent: true, opacity: .42, depthWrite: false }),
    glass: new THREE.MeshPhysicalMaterial({ color: C('#0e1620'), roughness: .02, metalness: 0, transparent: true, opacity: .34, side: THREE.DoubleSide, envMapIntensity: 1.4, depthWrite: false }),
    glassDark: new THREE.MeshStandardMaterial({ color: C('#05070b'), roughness: .03, metalness: .1, transparent: true, opacity: .86, envMapIntensity: 1.3 }),
    lens: new THREE.MeshPhysicalMaterial({ color: C('#dfeaff'), roughness: .02, transparent: true, opacity: .16, envMapIntensity: 1.6, depthWrite: false }),
    tailLens: new THREE.MeshPhysicalMaterial({ color: C('#7a0410'), roughness: .04, transparent: true, opacity: .55, envMapIntensity: 1.3, depthWrite: false }),
    led: new THREE.MeshStandardMaterial({ color: C('#dfe9ff'), emissive: C('#cfe3ff'), emissiveIntensity: 2.4, roughness: .3 }),
    beam: new THREE.MeshStandardMaterial({ color: C('#c9d6ee'), emissive: C('#e9f1ff'), emissiveIntensity: .0, roughness: .08, metalness: .6 }),
    tail: new THREE.MeshStandardMaterial({ color: C('#ff2030'), emissive: C('#ff1424'), emissiveIntensity: 1.6, roughness: .3 }),
    amber: new THREE.MeshStandardMaterial({ color: C('#ff9a1c'), emissive: C('#ff8a10'), emissiveIntensity: .35, roughness: .3 }),
    ambient: new THREE.MeshStandardMaterial({ color: C('#000'), emissive: C('#35c8ff'), emissiveIntensity: 1.6 }),
    cell: new THREE.MeshStandardMaterial({ color: C('#0b2a48'), emissive: C('#0aa8ff'), emissiveIntensity: .55, roughness: .35, metalness: .4 }),
    mirror: new THREE.MeshStandardMaterial({ color: C('#ccd4e2'), roughness: .02, metalness: 1 }),
    screen: new THREE.MeshStandardMaterial({ color: C('#02040a'), roughness: .12 }),
    plate: std({ color: '#f1f3f7', roughness: .5 }),
  };
  for (const k in L) L[k].name = k;
  for (const k of ['leather', 'leather2', 'tan', 'trim', 'trimLight']) L[k].normalScale.set(.22, .22);
  return L;
}

/** Studio-in-space light rig baked into one environment map. */
export function makeEnv(renderer) {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fragmentShader: `varying vec3 d; void main(){ vec3 n=normalize(d); float h=n.y;
      vec3 c=mix(vec3(.42,.44,.62),vec3(.10,.10,.20),smoothstep(0.,.7,h));
      c=mix(c,vec3(.20,.19,.27),smoothstep(.0,-.18,h));
      c+=vec3(.55,.60,.95)*exp(-(h-.10)*(h-.10)*100.)*.5;
      float a=max(0.,dot(n,normalize(vec3(.55,.12,-.8)))); c+=vec3(1.6,.75,.35)*pow(a,24.)*1.6+vec3(.8,.35,.5)*pow(a,5.)*.35;
      gl_FragColor=vec4(c,1.);}`,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  }));
  s.add(dome);
  const card = (w, h, x, y, z, col, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  card(14, 3.2, 0, 13, 0, '#eef3ff', 9);
  card(12, 1.1, 0, 11, 7, '#dfe8ff', 7); card(12, 1.1, 0, 11, -7, '#dfe8ff', 7);
  card(2, 9, 18, 6, 6, '#ffe2b8', 5); card(2, 9, -18, 6, -8, '#b9c9ff', 5);
  card(16, 1.6, 0, 3.4, 20, '#cfdcff', 2.6); card(16, 1.6, 0, 3.4, -20, '#ffd9c0', 2.4);
  const p = new THREE.PMREMGenerator(renderer);
  const t = p.fromScene(s, .012).texture;
  p.dispose();
  return t;
}
