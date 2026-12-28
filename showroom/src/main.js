import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeLibrary, makeEnv } from './materials.js';
import { makeWorld, contactShadow, DECK, HEX } from './world.js';
import { Car } from './car.js';
import { Npc } from './npc.js';
import { Guide } from './guide.js';
import { UI } from './ui.js';
import { CARS, SLOTS } from './data.js';
import { loadLot, best } from './lot.js';
import { ScannedCar } from './scanned.js';
import { FilmedCar, PhotoView, VIEW } from './photo/filmed.js';
import { sfx, voice } from './sfx.js';

const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), D2R = Math.PI / 180, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const Q = new URLSearchParams(location.search), touch = matchMedia('(pointer:coarse)').matches || Q.has('touch'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

class App {
  constructor() {
    this.touch = touch; this.tier = Q.has('tier') ? +Q.get('tier') : touch ? 1 : 2; this.mode = 'walk'; this.tab = 'ext'; this.seat = 'driver'; this.paused = false; this.thumbs = {}; this.cars = []; this.keys = new Set(); this.active = performance.now() + 6000; this.follow = false; this.near = null; this.cur = null; this.time = 0;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance', stencil: false }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.04; r.shadowMap.enabled = this.tier > 1; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.camera = new THREE.PerspectiveCamera(55, 1, .15, 400); this.camera.layers.enable(1); this.scene = new THREE.Scene(); this.lib = makeLibrary({ tier: this.tier }); this.scene.environment = makeEnv(r);
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); this.ray = new THREE.Raycaster(); this.ray.layers.enableAll();
    this.player = { x: 0, z: 4.2, y: 0, yaw: Math.PI / 2, pitch: -.03, vx: 0, vz: 0, speed: 0, to: null, v3: new THREE.Vector3(0, 1.6, 4.2), bob: 0 };
    this.orb = { az: 30, el: 12, d: 7, t: new THREE.Vector3(0, .7, 0), taz: 30, tel: 12, td: 7, tt: new THREE.Vector3(0, .7, 0), min: 3.4, max: 9.5 }; this.head = { yaw: 0, pitch: 0, ty: 0, tp: 0, fov: 62 }; this.view = { p: new THREE.Vector3(), t: new THREE.Vector3(), fov: 55 }; this.fly = null;
    this.level = 0; this.ft = []; this.dprMax = this.tier > 1 ? 1.75 : this.tier ? 1.6 : 1.25; this.msaa = Math.min(devicePixelRatio, this.dprMax) >= 1.75 ? 0 : this.tier > 1 ? 4 : 2; this.bloomOn = true;
    this.raf = this.raf.bind(this);
  }
  gltf(n) { return this.loader.loadAsync(`./models/${n}.glb`); }
  wake(s = 3.5) { this.active = Math.max(this.active, performance.now() + s * 1000); }

  async load() {
    this.source = await loadLot(); const lot = CARS.filter((c) => c.at !== null), spare = CARS.length > lot.length ? SLOTS.find((a) => !lot.some((c) => c.at === a)) : undefined, steps = 4 + lot.length; let k = 0; const step = (t) => { k++; $('#lp').style.width = k / steps * 100 + '%'; if (t) $('#ls').textContent = t; }; const pause = () => new Promise((r) => setTimeout(r, 0));
    await Promise.race([document.fonts?.load('600 40px Kanit', '3Dกข') ?? 0, new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
    step('กำลังสร้างสถานีอวกาศ'); await pause();
    const spots = this.spotList = [...lot.map((c) => c.at), ...(spare === undefined ? [] : [spare])].map((at) => { const a = at * D2R, R = 14.4, x = Math.sin(a) * R, z = -Math.cos(a) * R, dx = -Math.sin(a), dz = Math.cos(a); return { at, x, z, yaw: Math.atan2(-dz, dx) + (at < 0 ? 1 : -1) * 36 * D2R, hexYaw: -a }; });
    const w = this.world = makeWorld(this.renderer, { tier: this.tier, spots }); this.scene.add(w.group); this.scene.background = w.sky; step('กำลังนำรถเข้าลาน'); await pause();
    let bad = null; const got = await Promise.all(lot.map(async (d, i) => { try { return await this.make(d, spots[i]); } catch (e) { console.warn('car not shown', d.id, e); bad = e; d.at = null; } finally { step(); } })); this.cars = got.filter(Boolean); if (bad && !this.cars.length) throw bad; // one broken car never closes the lot
    for (const c of this.cars) { this.scene.add(c.root); this.shade(c); } this.block();
    step('ผู้ช่วยขายกำลังมา'); const npc = new Npc(await this.gltf('npc'), { tier: this.tier }); this.scene.add(npc.root); this.ui = new UI(this); this.pv = new PhotoView(this); this.guide = new Guide(this, npc);
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.msaa })); this.composer.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .26, .5, 1.05); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.takeThumbs(); this.resize(); this.placeCam(0, true); this.composer.render(); this.draw(); step('พร้อมแล้ว'); this.input(); voice.init();
    $('#lf').textContent = CARS.every((c) => c.sample) ? $('#lf').textContent : CARS.some((c) => c.sample) ? 'คันที่ติดป้ายตัวอย่างไม่ใช่รถขายจริง' : ''; const go = $('#go'); go.hidden = false; $('.bar').hidden = true; go.onclick = () => { sfx.unlock(); this.start(); }; if (Q.has('auto')) this.start(); else go.focus();
    // hero models load behind the title screen so the first visit to the car is instant
    if (this.tier > 1) for (const c of this.cars) if (c.d.hero) c.detail().catch(() => {});
  }

  async make(d, spot) { const c = new (d.scan ? ScannedCar : d.flat ? FilmedCar : Car)(this, d, spot); await c.load(); return c; }
  /** soft shadow under a body; a slow scan calls this itself once it is there */
  shade(c) { if (!c.base || c.shadow) return; c.shadow = contactShadow(this.renderer, c.base, 3.6, 6.8); c.lift.add(c.base); c.root.add(c.shadow); }
  /** the footprints people walk around */
  block() { this.obs = this.cars.map((c) => ({ x: c.root.position.x + Math.cos(c.spot.yaw) * c.cx, z: c.root.position.z - Math.sin(c.spot.yaw) * c.cx, c: Math.cos(c.spot.yaw), s: Math.sin(c.spot.yaw), hx: c.half.x + .05, hz: c.half.z + .05 })); }
  /** A car without a platform of its own comes up on the spare one, or in place of the least interesting car. */
  async summon(d) {
    if (this.busy) return null; this.busy = true; this.ui.hint('กำลังนำรถขึ้นแท่น', 60000); this.wake(20);
    try {
      const spot = this.guest ||= this.spotList.find((s) => !this.cars.some((c) => c.spot === s)) || this.cars.find((c) => c.d === best(this.cars.map((x) => x.d)).at(-1))?.spot; if (!spot) return null; const c = await this.make(d, spot), old = this.cars.findIndex((x) => x.spot === spot);
      if (old >= 0) { const o = this.cars[old]; if (this.cur === o) this.leave(true); this.cars.splice(old, 1); this.scene.remove(o.root); o.d.at = null; o.root.traverse((m) => { m.geometry?.dispose(); m.material?.uniforms?.map?.value?.dispose?.(); }); if (this.near === o) { this.near = null; this.ui.card(null); this.ui.enter(null); } }
      d.at = spot.at; this.cars.push(c); this.scene.add(c.root); this.shade(c); this.block(); return c;
    } catch (e) { console.warn('car not shown', d.id, e); return null; } finally { this.busy = false; this.ui.hint(''); }
  }

  takeThumbs() {
    const r = this.renderer, s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(15, 16 / 9, .1, 60); s.environment = this.scene.environment; s.background = new THREE.Color('#4a3c86'); s.fog = new THREE.Fog('#4a3c86', 13, 24); const l = new THREE.DirectionalLight('#fff0dc', 1.6); l.position.set(5, 8, 5); s.add(l);
    const fl = new THREE.Mesh(new THREE.CircleGeometry(30, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3a3166', roughness: .4, metalness: .3 })); s.add(fl); r.setPixelRatio(1); r.setSize(640, 360, false); const sh = r.shadowMap.enabled; r.shadowMap.enabled = false;
    for (const c of this.cars) { if (c.d.thumb) continue; const g = c.root, p = g.position.clone(), y = g.rotation.y; g.position.set(0, .01, 0); g.rotation.y = -.62; s.add(g); cam.position.set(1.2, 2.1, 12.6); cam.lookAt(0, c.half.y * .92, 0); cam.layers.enable(1); r.render(s, cam); this.thumbs[c.d.id] = r.domElement.toDataURL('image/webp', .86); g.position.copy(p); g.rotation.y = y; this.scene.add(g); }
    r.shadowMap.enabled = sh; fl.geometry.dispose(); fl.material.dispose(); for (const d of CARS) this.thumbs[d.id] ??= d.thumb || `./img/shape-${d.shape || 'city'}.svg`;
  }

  start() {
    if (this.started) return; this.started = true; $('#load').classList.add('out'); setTimeout(() => $('#load').remove(), 900); $('#hud').classList.remove('hidden'); $('#joy').hidden = !touch; this.last = performance.now(); requestAnimationFrame(this.raf); this.guide.goal.copy(this.guide.pos).set(.95, 0, 1.2);
    const id = Q.get('car'), go = this.top(3).map((d) => [`พาไปดู ${d.name}`, () => this.goto(d.id)]); if (id && CARS.some((c) => c.id === id)) { setTimeout(() => this.goto(id), 700); return; }
    if (id) { setTimeout(() => this.guide.say('คันที่เปิดมาไม่อยู่ในลานแล้วค่ะ อาจขายไปแล้ว ลองดูคันอื่นก่อนได้นะคะ', { choices: go }), 700); return; }
    setTimeout(() => { if (this.guide.spoke) return; this.guide.say('สวัสดีค่ะ ยินดีต้อนรับสู่ 3DxCars เดินชมได้ตามสบายเลยนะคะ หรือให้พาไปดูก็ได้ค่ะ', { gesture: 'wai', choices: [...go, ['ขอเดินดูเอง', () => this.ui.hint(touch ? 'แตะพื้นเพื่อเดิน ลากเพื่อหันมอง' : 'กด W A S D เพื่อเดิน ลากเมาส์เพื่อหันมอง หรือคลิกพื้น', 8000)]] }); }, 700);
  }

  /** the cars worth showing first */
  top(n, but) { return best().filter((d) => d !== but && this.cars.some((c) => c.d === d)).slice(0, n); }

  resize() {
    const w = this.w = innerWidth, h = this.h = innerHeight, d = Math.min(devicePixelRatio, this.dprMax) * [1, .85, .72, .6][this.level]; this.renderer.setPixelRatio(d); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(d); this.composer.setSize(w, h); this.bloom.setSize(w * d * .5, h * d * .5); this.world.mirror.size(w * d, h * d); this.camera.aspect = w / h; this.oy = null; this.rect = null; if (this.pv) this.pv.dirty = true; if (this.ui) for (const b of this.ui.bb) b.w = 0; this.wake();
  }

  // ---- world queries
  groundY(x, z) { for (const s of this.spotList) if (Math.hypot(x - s.x, z - s.z) < HEX * .93) return DECK; return 0; }
  pushOut(p, r) {
    for (const o of this.obs) { const dx = p.x - o.x, dz = p.z - o.z, u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c, ax = o.hx + r - Math.abs(u), az = o.hz + r - Math.abs(v); if (ax > 0 && az > 0) { if (ax < az) { const k = Math.sign(u || 1) * ax; p.x += k * o.c; p.z -= k * o.s; } else { const k = Math.sign(v || 1) * az; p.x += k * o.s; p.z += k * o.c; } } }
    const R = Math.hypot(p.x, p.z); if (R > 26) { p.x *= 26 / R; p.z *= 26 / R; }
  }
  avoid(p, dir, r) {
    for (const o of this.obs) { const L = Math.hypot(o.x - p.x, o.z - p.z), rad = Math.hypot(o.hx, o.hz) + r; if (L > rad + 1.4) continue; const g = this.guide.goal, dg = Math.hypot(g.x - p.x, g.z - p.z); const a = Math.atan2(o.z - p.z, o.x - p.x), off = wrap(dir - a), need = Math.asin(clamp(rad / Math.max(L, rad), 0, 1)); if (Math.abs(off) < need && dg > L - o.hz * .6) { // would cut through: follow the tangent
      const s = off >= 0 ? 1 : -1; if (Math.hypot(p.x + Math.cos(dir) * .6 - o.x, p.z + Math.sin(dir) * .6 - o.z) < L) return a + s * Math.max(need, L < rad ? Math.PI / 2 : 0); } } return dir;
  }
  spotFront(c, r) { const p = c.root.position, l = Math.hypot(p.x, p.z), dir = new THREE.Vector3(-p.x / l, 0, -p.z / l); return { dir, pos: new THREE.Vector3(p.x + dir.x * r, 0, p.z + dir.z * r) }; }
  lookAt(v) { const P = this.player; this.turnTo = Math.atan2(-(v.z - P.z), v.x - P.x); this.pitchTo = -.06; }

  // ---- navigation
  async goto(id) {
    let c = this.cars.find((x) => x.d.id === id); if (!c) { const d = CARS.find((x) => x.id === id); if (!d) return; if (!d.scan && !d.flat && !d.shape) return this.ui.facts(d); this.ui.catalog(false); c = await this.summon(d); if (!c) return this.guide.say('นำคันนี้ขึ้นแท่นไม่สำเร็จค่ะ ลองกดอีกครั้งนะคะ', { choices: [['ลองอีกครั้ง', () => this.goto(id)], ['ดูรายละเอียด', () => this.ui.facts(d)]] }); }
    this.ui.catalog(false); if (this.mode === 'inspect') { if (this.cur === c) return; this.leave(true); } c.detail().catch(() => {}); this.player.to = null; this.guide.lead(c); this.wake(20);
  }
  home() { if (this.mode === 'inspect') this.leave(true); this.ui.catalog(false); this.player.to = { x: 0, z: 4 }; this.guide.stay(); this.wake(10); }

  async inspect(c) {
    if (this.mode === 'inspect' || this.opening) return; this.opening = true; this.follow = false; this.player.to = null; this.ui.enter(null); this.wake(8);
    if (c.d.hero && !c.full) { this.ui.hint('กำลังโหลดรายละเอียดรถ', 60000); try { await c.detail(); } catch { this.ui.hint(''); this.opening = false; this.guide.say('โหลดรายละเอียดรถไม่สำเร็จค่ะ ตรวจอินเทอร์เน็ตแล้วลองกดอีกครั้งนะคะ', { choices: [['ลองอีกครั้ง', () => this.inspect(c)]] }); return; } this.ui.hint(''); }
    this.opening = false; this.mode = 'inspect'; document.body.classList.add('ins'); this.cur = c; this.near = null; this.ui.card(null); this.tab = 'ext'; c.want(true); const o = this.orb, q = this.camera.position.clone().sub(c.root.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), -c.spot.yaw); o.az = o.taz = Math.atan2(q.z, q.x) / D2R; o.el = o.tel = 10; $('#joy').hidden = true; $('.mode').hidden = true;
    if (!c.d.hero) { this.setTab('ext', true); this.ui.hint(touch ? 'ลากเพื่อหมุนรถ ถ่างนิ้วเพื่อซูม' : 'ลากเพื่อหมุนรถ เลื่อนล้อเพื่อซูม', 6500); this.guide.film(c); return; }
    this.setTab('ext', true); this.ui.hint(touch ? 'ลากเพื่อหมุนรถ แตะประตูหรือฝากระโปรงเพื่อเปิด' : 'ลากเพื่อหมุนรถ เลื่อนล้อเพื่อซูม คลิกประตูหรือฝากระโปรงเพื่อเปิด', 6500);
    this.guide.say('หมุนดูรอบคันได้เลยค่ะ กดที่ประตู ฝากระโปรง หรือฝาท้ายเพื่อเปิดได้จริง หรือจะเข้าไปนั่งข้างในก็ได้นะคะ', { gesture: 'present', at: c.root.position, choices: [['เข้าไปนั่ง', () => this.setTab('int')], ['ดูห้องเครื่อง', () => this.setTab('bay')], ['ดูใต้ท้องรถ', () => this.setTab('under')]] });
  }
  leave(quiet) {
    const c = this.cur; if (!c) return; this.auto = false; for (const q of this.cars) q.root.visible = true; this.ui.detail(c, null); if (this.pv.on) { this.pv.close(); this.ui.hint(''); } c.closeAll(); this.mode = 'walk'; document.body.classList.remove('ins'); this.cur = null; this.ui.spots([]); this.ui.tabs(false); this.ui.dock(); this.world.lamp.intensity = 0; const s = this.spotFront(c, 5.4 * this.back()), P = this.player; P.x = s.pos.x; P.z = s.pos.z; P.yaw = Math.atan2(s.dir.z, -s.dir.x); P.pitch = -.05; P.vx = P.vz = 0; this.turnTo = null; this.flyFrom(1.3); this.guide.mode = 'follow'; this.guide.goal.copy(this.guide.pos); $('#joy').hidden = !touch; $('.mode').hidden = false; if (!quiet) this.guide.say('อยากดูคันไหนต่อบอกได้เลยค่ะ'); this.wake(5);
  }
  back() { return 1 + (this.fit() - 1) * .22; }
  fit() { const a = this.w / this.h; return a > 1.45 ? 1 : clamp(1.45 / a, 1, 2.3); }

  /** photographs fill the screen on these tabs; everywhere else you see the car itself in 3D */
  flatTab(c, t) { return !!c.d.flat || (!!c.d.photo && (VIEW[t] ? !!c.d.photo.shots[t]?.length : t === 'int' && !c.d.hero)); }
  setTab(t, quiet) {
    const c = this.cur; if (!c) return; if (!c.d.tabs.includes(t)) t = 'ext'; this.auto = false; if (this.flatTab(c, t)) return this.film(t, quiet); if (this.pv.on) this.pv.close(); const was = this.tab; this.tab = t; if (!quiet) this.ui.hint(''); this.world.topMat.roughness = t === 'under' ? .62 : .20; const o = this.orb, H = c.d, k = this.fit(); this.ui.detail(c, null); this.ui.tabs(true, t, H.tabs); this.ui.spots((H.hot || []).filter((h) => h.tab === t)); this.wake(6); sfx.tap();
    if (t !== 'under' && c.liftTo) { c.liftTo = 0; sfx.lift(); } if (was === 'int' && t !== 'int') { c.set('steer', 0); }
    const go = (az, el, d, T, min, max) => { o.taz = o.az + wrap((az - o.az) * D2R) / D2R; o.tel = el; o.td = d * k; o.tt.set(...T); o.min = min; o.max = max * k; };
    this.world.lamp.intensity = 0;
    if (t === 'ext') { go(34, 10, 6.6, [c.cx || 0, c.half.y * .88, 0], 3.3, 9.5); if (was === 'bay') c.set('hood', 0); }
    if (t === 'bay') { c.set('hood', 1); go(H.bay.az, H.bay.el, H.bay.d, H.bay.t, .7, 4.2); this.world.lamp.intensity = 1.5; if (!quiet) this.guide.say(H.shape === 's7' ? 'นี่คือห้องเครื่องของรถไฟฟ้าค่ะ เห็นมอเตอร์ ชุดควบคุมไฟ และน้ำหล่อเย็น กดที่จุดสีฟ้าดูทีละชิ้นได้เลย' : `${H.engine ? `เครื่อง${H.fuel || ''} ${H.engine}` : 'นี่คือห้องเครื่อง'}ค่ะ กดที่จุดสีฟ้าดูทีละชิ้นได้เลย`, { gesture: 'present', at: c.root.position }); }
    if (t === 'under') { c.liftTo = 1.55; sfx.lift(); if (was === 'bay') c.set('hood', 0); c.doors(0); go(52, -17, 4.7, [0, 1.80, 0], 1.6, 6); this.world.lamp.intensity = 8; if (!quiet) this.guide.say('ยกรถให้ดูใต้ท้องแล้วค่ะ ลากหมุนดูได้ทุกด้าน', { gesture: 'present', at: c.root.position }); }
    if (t === 'int') { if (was === 'bay') c.set('hood', 0); this.sit('driver', true); if (!quiet) this.guide.say(`เชิญนั่งค่ะ ${H.hot.find((h) => h.id === 'seat')?.s || 'ฝั่งคนขับอยู่ขวา'} ลากเพื่อหันมองรอบห้องโดยสารได้เลย`); this.world.lamp.intensity = .55; }
    if (t !== 'int') this.flyFrom(1.35); this.ui.dock();
  }
  /** tabs that show photographs */
  film(t, quiet) { const c = this.cur; if (!this.pv.on) { if (this.tab === 'bay') c.set('hood', 0); c.liftTo = 0; this.world.lamp.intensity = 0; this.fly = null; this.pv.open(c); } this.tab = t; this.ui.hint(''); this.ui.detail(c, null); this.ui.tabs(true, t, c.d.tabs); this.pv.tab(t); this.ui.spots(this.pv.spots()); this.ui.dock(); this.wake(6); sfx.tap(); if (!quiet) this.guide.film(c, t); }
  sit(seat, enter) { const c = this.cur; this.seat = seat; const h = this.head; h.ty = 0; h.tp = seat === 'rear' ? -.10 : -.17; h.fov = this.w < this.h ? 78 : 64; if (enter) { h.yaw = 0; h.pitch = h.tp; c.set('doorFR', 1); this.flyFrom(2.3, c.d.door); clearTimeout(this.dt); this.dt = setTimeout(() => { if (this.cur === c && this.tab === 'int') { c.set('doorFR', 0); this.ui.dock(); } }, 2500); } else this.flyFrom(1.0); this.wake(5); }

  state(k, c = this.cur) { if (!c.d.hero) return false; return !!{ doors: () => c.anyDoor, hood: () => c.get('hood'), rear: () => c.get(c.d.rear), flap: () => c.get('flap'), windows: () => c.get('winFR'), lights: () => c.lights, xray: () => c.x, start: () => c.power, lift: () => c.liftTo > 0, steer: () => c.get('steer') !== 0, seat: () => c.get('seatR') > 0 }[k]?.(); }
  act(k, c = this.cur, tap) {
    if (!c) return; if (k === 'facts') { sfx.tap(); return this.ui.facts(c.d); } if (this.pv.on) return this.pv.act(k); this.wake(5); if (k === 'auto') { this.auto = !this.auto; sfx.tap(); return this.ui.dock(); } const on = !this.state(k, c); if (tap) sfx.tap();
    if (k === 'leave') return this.leave(); if (k === 'seatswap') { const l = ['driver', 'passenger', 'rear']; return this.sit(l[(l.indexOf(this.seat) + 1) % 3]); }
    if (k === 'doors') c.doors(on ? 1 : 0); if (k === 'hood') { c.set('hood', +on); if (on && this.tab === 'ext') this.orbitTo({ az: 34, el: 24 }); } if (k === 'rear') { c.set(c.d.rear, +on); if (on && this.tab === 'ext') this.orbitTo({ az: 155, el: 18 }); } if (k === 'flap') { c.set('flap', +on); if (on) this.orbitTo({ az: -128, el: 12, d: 4.4 }); }
    if (k === 'windows') ['winFL', 'winFR', 'winRL', 'winRR'].forEach((w) => c.set(w, +on)); if (k === 'lights') c.setLights(on); if (k === 'xray') { c.setXray(on); if (on) this.guide.say(c.d.shape === 's7' ? 'มองทะลุตัวถังเห็นมอเตอร์กับแบตเตอรี่ใต้พื้นรถค่ะ' : 'มองทะลุตัวถังเห็นเครื่องยนต์ เกียร์ และแชสซีส์ค่ะ'); } if (k === 'start') c.setPower(on);
    if (k === 'lift') { if (on) return this.setTab('under'); return this.setTab('ext', true); } if (k === 'steer') { c.set('steer', on ? 1 : 0); } if (k === 'seat') { c.set('seatR', +on); c.set('seatL', +on); } this.ui.dock();
  }
  orbitTo({ az, el, d, t }) { const o = this.orb; if (az !== undefined) o.taz = o.az + wrap((az - o.az) * D2R) / D2R; if (el !== undefined) o.tel = el; if (d) o.td = d * Math.sqrt(this.fit()); if (t) o.tt.copy(t); this.slow = 1.2; this.wake(3); }

  focus(h) {
    const c = this.cur; if (h.near !== undefined) return this.pv.focus(h); this.ui.detail(c, h); this.guide.say(h.say); if (this.pv.on) return this.pv.focus(h); if (this.tab !== 'int') { const o = this.orb; if (h.n) { const a = Math.atan2(h.n[2], h.n[0]) / D2R; if (Math.abs(wrap((a - o.az) * D2R)) > .9) this.orbitTo({ az: a + (a > 0 ? -18 : 18) }); } if (this.tab === 'bay') { o.tt.lerp(new THREE.Vector3(...h.p), .6); this.slow = 1; } } else { const e = new THREE.Vector3(...c.d.eye[this.seat]), v = new THREE.Vector3(...h.p).sub(e); this.head.ty = clamp(Math.atan2(-v.z, v.x), -2.4, 2.4); this.head.tp = Math.atan2(v.y, Math.hypot(v.x, v.z)); } this.wake(4);
  }
  /** the close picture behind a pin on the 3D car */
  openShot(tab, i) { this.setTab(tab, true); if (this.pv.on) this.pv.photo(i); this.ui.dock(); }
  unfocus() { const c = this.cur; if (!c) return; this.ui.detail(c, null); if (this.pv.on) { this.pv.unzoom(); this.wake(); return; } this.head.fov = this.w < this.h ? 78 : 64; if (this.tab === 'bay') { this.orb.tt.set(...c.d.bay.t); this.orb.td = c.d.bay.d * this.fit(); } if (this.tab === 'ext' && this.zoomed) { this.orb.tt.set(c.cx || 0, c.half.y * .88, 0); this.orb.td = 6.6 * this.fit(); this.orb.min = 3.3; } if (this.tab === 'under' && this.zoomed) { this.orb.tt.set(0, 1.8, 0); this.orb.td = 4.7 * this.fit(); } this.zoomed = false; this.wake(); }
  zoom(h) { if (this.pv.on) return this.pv.zoom(h); const c = this.cur, o = this.orb; this.zoomed = true; if (this.tab === 'int') { this.head.fov = 34; this.wake(); return; } const p = c.lift.worldToLocal(c.point(h.p, h.node)); o.tt.copy(p); o.tt.y += this.tab === 'under' ? 1.55 : 0; o.min = .5; o.td = (this.tab === 'ext' ? 2.1 : this.tab === 'under' ? 1.9 : h.zoom || .9) * Math.sqrt(this.fit()); if (h.n) { const a = Math.atan2(h.n[2], h.n[0]) / D2R; o.taz = o.az + wrap((a + 14 - o.az) * D2R) / D2R; o.tel = 14; } this.slow = 1.2; this.wake(3); }

  // ---- input
  input() {
    const el = this.renderer.domElement, pts = new Map(); let moved = 0, pinch = 0, t0 = 0; const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
    el.addEventListener('pointerdown', (e) => { sfx.unlock(); try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; t0 = performance.now(); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } this.wake(); document.activeElement?.blur?.(); });
    el.addEventListener('pointermove', (e) => {
      const o = pts.get(e.pointerId); if (!o) { if (!touch) this.hover = [e.clientX, e.clientY]; return; } const dx = e.clientX - o[0], dy = e.clientY - o[1]; o[0] = e.clientX; o[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); this.wake();
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && this.mode === 'inspect') this.dolly(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; } if (moved < 5) return; const k = touch ? 1.5 : 1, s = k * .0032;
      if (this.mode === 'walk') { this.player.yaw += dx * s; this.player.pitch = clamp(this.player.pitch + dy * s, -.75, .6); this.turnTo = null; } else if (this.pv.on) this.pv.drag(dx, dy, k); else if (this.tab === 'int') { this.head.ty = clamp(this.head.ty + dx * s, -2.7, 2.7); this.head.tp = clamp(this.head.tp + dy * s, -1.15, .9); } else { this.slow = 0; if (this.auto) { this.auto = false; this.ui.dock(); } this.orb.taz += dx * .30 * k; this.orb.tel = clamp(this.orb.tel + dy * .22 * k, this.tab === 'under' ? -26 : this.tab === 'bay' ? 12 : 1.5, this.tab === 'under' ? 24 : 78); }
    });
    const up = (e) => { if (!pts.delete(e.pointerId)) return; pinch = 0; if (e.type === 'pointerup' && moved < 8 && performance.now() - t0 < 500 && !pts.size) this.tap(e.clientX, e.clientY); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => { this.hover = null; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.mode === 'inspect') this.dolly(Math.exp(clamp(e.deltaY, -120, 120) * .0012), e.clientX, e.clientY); this.wake(); }, { passive: false });
    const K = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'tl', KeyD: 'r', ArrowRight: 'tr', ShiftLeft: 'run', ShiftRight: 'run' };
    addEventListener('keydown', (e) => { if (e.code === 'Escape') { if (!$('#modal').hidden) this.ui.closeModal(); else if (!$('#cat').hidden) this.ui.catalog(false); else if (this.ui.panelOpen) this.unfocus(); else if (this.mode === 'inspect') this.leave(); return; } if (typing() || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyE' && this.near && this.mode === 'walk') this.inspect(this.near); const k = K[e.code]; if (k) { this.keys.add(k); this.wake(); if (e.code.startsWith('Arrow')) e.preventDefault(); } });
    addEventListener('keyup', (e) => { const k = K[e.code]; if (k) this.keys.delete(k); }); addEventListener('blur', () => this.keys.clear());
    const j = $('#joy'), kn = j.firstElementChild; this.joy = [0, 0]; const jm = (e) => { const r = j.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46, l = Math.max(1, Math.hypot(x, y)); this.joy = [x / l, y / l]; kn.style.transform = `translate(${x / l * 34}px,${y / l * 34}px)`; this.wake(); }; let jd = false; j.onpointerdown = (e) => { jd = true; sfx.unlock(); try { j.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } jm(e); }; j.onpointermove = (e) => jd && jm(e); j.onpointerup = j.onpointercancel = () => { jd = false; this.joy = [0, 0]; kn.style.transform = ''; };
    addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { this.last = performance.now(); this.keys.clear(); if (document.hidden) voice.stop(); });
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.ui.modal('<h2>ภาพสามมิติหยุดทำงาน</h2><p>การ์ดจอรีเซ็ตตัวเองค่ะ กดโหลดหน้าใหม่เพื่อดูต่อ</p><button class="gold" style="margin-top:14px" onclick="location.reload()">โหลดหน้าใหม่</button>'); });
  }
  dolly(k, x, y) { if (this.pv.on) return this.pv.dolly(k, x, y); if (this.tab === 'int') { this.head.fov = clamp(this.head.fov * k, 28, 82); return; } const o = this.orb; o.td = clamp(o.td * k, o.min, o.max); }
  rayAt(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.camera); return this.ray; }
  hitCar(ray) { let best = null, bd = 1e9; const v = new THREE.Vector3(); for (const c of this.cars) { c.inv ??= new THREE.Matrix4(); c.inv.copy(c.root.matrixWorld).invert(); const r = ray.ray.clone().applyMatrix4(c.inv); if (r.intersectBox(c.box, v)) { const d = v.distanceTo(r.origin); if (d < bd) { bd = d; best = c; } } } return best && { c: best, d: bd }; }
  tap(x, y) {
    const r = this.rayAt(x, y);
    if (this.pv.on) { if (this.ui.panelOpen) this.unfocus(); return; }
    if (this.mode === 'inspect') {
      const c = this.cur, h = c.pick(r); if (!h) { if (this.ui.panelOpen) this.unfocus(); return; } const p = h.part || ''; this.wake(4);
      if (/^(door|win)/.test(p)) { const n = 'door' + p.slice(-2); c.toggle(n); } else if (p === 'hood' || p === 'hatch' || p === 'tailgate' || p === 'flap') c.toggle(p); else if (p === 'steer') this.act('steer'); else if (/^seat/.test(p)) c.toggle(p); else if (/^screen/.test(p)) this.act('start'); else if (/^(wheel|hub)/.test(p) && this.tab === 'ext') { const w = c.d.hot.find((q) => q.id === 'wheel'); if (w) this.focus(w); } this.ui.dock(); return;
    }
    const car = this.hitCar(r), o = r.ray.origin, d = r.ray.direction, t = d.y < -.01 ? -o.y / d.y : 1e9; this.player.to = null; this.follow = false; if (this.guide.mode === 'lead') this.guide.stay();
    if (car && car.d < t) { if (this.near === car.c) return this.inspect(car.c); const s = this.spotFront(car.c, 5.0 * this.back()); this.player.to = { x: s.pos.x, z: s.pos.z, look: car.c.root.position }; car.c.detail().catch(() => {}); sfx.tap(); return; }
    if (t < 40) { const p = new THREE.Vector3(o.x + d.x * t, 0, o.z + d.z * t); this.pushOut(p, .5); this.player.to = { x: p.x, z: p.z }; this.mark(p); sfx.tap(); }
  }
  mark(p) { if (!this.mk) { this.mk = new THREE.Mesh(new THREE.RingGeometry(.22, .30, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc97a').multiplyScalar(2), transparent: true, depthWrite: false })); this.mk.layers.set(1); this.scene.add(this.mk); } this.mk.position.set(p.x, this.groundY(p.x, p.z) + .015, p.z); this.mk.userData.t = 0; this.mk.visible = true; }

  // ---- per frame
  walk(dt) {
    const P = this.player, K = this.keys, j = this.joy || [0, 0]; let f = (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0) - j[1], s = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0) + j[0]; const tr = (K.has('tl') ? 1 : 0) - (K.has('tr') ? 1 : 0); if (tr) { P.yaw += tr * dt * 1.9; this.turnTo = null; } const man = Math.hypot(f, s) > .12;
    if (man) { P.to = null; if (this.follow) { this.follow = false; } this.turnTo = null; this.pitchTo = null; }
    let mx = 0, mz = 0, max = K.has('run') ? 4.4 : 2.7; const c = Math.cos(P.yaw), n = Math.sin(P.yaw);
    if (man) { const l = Math.max(1, Math.hypot(f, s)); f /= l; s /= l; mx = (c * f + n * s) * max; mz = (-n * f + c * s) * max; }
    else if (this.follow) { // walk behind the guide, eyes on her and then on the car
      const g = this.guide.pos, dx = g.x - P.x, dz = g.z - P.z, d = Math.hypot(dx, dz), v = clamp((d - 2.7) * 1.6, 0, 2.6); mx = dx / d * v; mz = dz / d * v; this.turnTo = Math.atan2(-dz, dx) + (d > 3 ? .16 : .1); this.pitchTo = -.05; this.wake(1); }
    else if (P.to) { const dx = P.to.x - P.x, dz = P.to.z - P.z, d = Math.hypot(dx, dz); this.wake(1); if (d < .15 || (P.stuck = P.speed < .12 ? (P.stuck || 0) + dt : 0) > 1.2) { if (P.to.look) this.lookAt(P.to.look); P.to = null; P.stuck = 0; } else { const v = Math.min(3.1, d * 2.2 + .2), keep = this.guide.goal; let a = Math.atan2(dz, dx); this.guide.goal = P.to; a = this.avoid(P, a, .5); this.guide.goal = keep; mx = Math.cos(a) * v; mz = Math.sin(a) * v; if (P.to.look) this.turnTo = Math.atan2(-(P.to.look.z - P.z), P.to.look.x - P.x); } }
    const k = 1 - Math.exp(-dt * 9); P.vx += (mx - P.vx) * k; P.vz += (mz - P.vz) * k; const ox = P.x, oz = P.z; P.x += P.vx * dt; P.z += P.vz * dt; this.pushOut(P, .42); P.speed += (Math.hypot(P.x - ox, P.z - oz) / Math.max(dt, .001) - P.speed) * .3;
    if (this.turnTo != null) { const d = wrap(this.turnTo - P.yaw); P.yaw += d * (1 - Math.exp(-dt * 3.2)); if (Math.abs(d) < .01 && !this.follow) this.turnTo = null; } if (this.pitchTo != null) { P.pitch += (this.pitchTo - P.pitch) * (1 - Math.exp(-dt * 3)); if (Math.abs(this.pitchTo - P.pitch) < .005) this.pitchTo = null; }
    P.y += (this.groundY(P.x, P.z) - P.y) * (1 - Math.exp(-dt * 10)); P.bob += P.speed * dt * 4.4; const b = calm ? 0 : Math.sin(P.bob) * .012 * Math.min(1, P.speed / 2); P.v3.set(P.x, P.y + 1.6, P.z);
    const cp = Math.cos(P.pitch); this.view.p.set(P.x, P.y + 1.60 + b, P.z); this.view.t.set(P.x + Math.cos(P.yaw) * cp, P.y + 1.60 + b + Math.sin(P.pitch), P.z - Math.sin(P.yaw) * cp); this.view.fov = this.w < this.h ? 66 : 54; this.view.near = .15;
    let near = null, nd = 1e9; const lim = 6.1 * this.back(); this.cars.forEach((q) => { const d = Math.hypot(q.root.position.x - P.x, q.root.position.z - P.z); q.dist = d; if (d < lim && d < nd) { nd = d; near = q; } if (q.d.hero) { if (d < 11 && !q.dp && !(performance.now() - q.failAt < 8000)) q.detail().catch(() => {}); q.want(d < 9.5); } }); if (near !== this.near) { this.near = near; this.ui.card(near); this.ui.enter(near); if (near) this.wake(4); }
  }
  orbit(dt) {
    const o = this.orb, c = this.cur, k = 1 - Math.exp(-dt * (this.slow > 0 ? 3.6 : 11)); if (this.slow > 0) this.slow -= dt; if (this.auto) { o.taz += dt * (calm ? 12 : 26); this.wake(.5); } o.az += (o.taz - o.az) * k; o.el += (o.tel - o.el) * k; o.d += (o.td - o.d) * k; o.t.lerp(o.tt, k); const V = this.view;
    if (this.tab === 'int') { const h = this.head, q = 1 - Math.exp(-dt * 9); h.yaw += (h.ty - h.yaw) * q; h.pitch += (h.tp - h.pitch) * q; const e = new THREE.Vector3(...c.d.eye[this.seat]); if (this.seat !== 'rear') e.x += c.parts[this.seat === 'driver' ? 'seatR' : 'seatL'].v * -.15; const cp = Math.cos(h.pitch); V.t.set(e.x + Math.cos(h.yaw) * cp, e.y + Math.sin(h.pitch), e.z - Math.sin(h.yaw) * cp); c.lift.updateWorldMatrix(true, false); c.lift.localToWorld(V.t); V.p.copy(c.lift.localToWorld(e)); V.fov += (h.fov - V.fov) * q; V.near = .03; this.world.lamp.position.copy(V.p).y += .15; return; }
    const a = o.az * D2R, e = o.el * D2R; V.t.copy(o.t); V.p.set(o.t.x + o.d * Math.cos(e) * Math.cos(a), o.t.y + o.d * Math.sin(e), o.t.z + o.d * Math.cos(e) * Math.sin(a)); c.root.updateWorldMatrix(true, false); c.root.localToWorld(V.t); c.root.localToWorld(V.p); V.p.y = Math.max(V.p.y, DECK + .22); this.clear(c, V.p); V.fov += (36 - V.fov) * k; V.near = .06; const L = this.world.lamp; if (this.tab === 'bay') { L.position.set(1.7, 2.3, .3); c.root.localToWorld(L.position); } else if (this.tab === 'under') { L.position.set(.2, .35, 0); c.root.localToWorld(L.position); }
  }
  /** a neighbour standing between the eye and the car steps aside; on a phone the eye is far back, so this happens often */
  clear(c, e) { const p = c.root.position, dx = p.x - e.x, dz = p.z - e.z, l = dx * dx + dz * dz || 1; for (const q of this.cars) { if (q === c) continue; const x = q.root.position.x - e.x, z = q.root.position.z - e.z, t = clamp((x * dx + z * dz) / l, 0, 1); q.root.visible = t > .8 || Math.hypot(x - dx * t, z - dz * t) > (q.root.visible ? 2.9 : 3.4); } }
  flyFrom(s, via) { if (calm) s *= .35; const C = this.camera, d = new THREE.Vector3(); C.getWorldDirection(d); this.fly = { t: 0, s, p: C.position.clone(), q: C.quaternion.clone(), fov: C.fov, via: via && this.cur.root.localToWorld(new THREE.Vector3(...via)) }; this.wake(s + 1); }
  placeCam(dt, init) {
    if (init) this.walk(0); const C = this.camera, V = this.view, m = new THREE.Matrix4(), q = new THREE.Quaternion(); m.lookAt(V.p, V.t, C.up); q.setFromRotationMatrix(m); let near = V.near || .1, fov = V.fov;
    if (this.fly) { const f = this.fly; f.t += dt / f.s; const e = sm(clamp(f.t, 0, 1)); if (f.via) { const a = f.p.clone().lerp(f.via, sm(clamp(f.t / .55, 0, 1))), b = clamp((f.t - .48) / .52, 0, 1); C.position.copy(a).lerp(V.p, sm(b)); const lk = new THREE.Quaternion().setFromRotationMatrix(m.lookAt(C.position, this.cur.root.localToWorld(new THREE.Vector3(.1, 1.0, 0)), C.up)); C.quaternion.copy(f.q).slerp(lk, sm(clamp(f.t / .45, 0, 1))).slerp(q, sm(clamp((f.t - .5) / .5, 0, 1))); near = .03; } else { C.position.copy(f.p).lerp(V.p, e); if (this.cur) { const c0 = this.cur.root.position, h = (v) => Math.hypot(v.x - c0.x, v.z - c0.z), want = h(f.p) * (1 - e) + h(V.p) * e, now = h(C.position); if (now > .3 && now < want && this.tab !== 'int' && h(f.p) > 1.6) { const s2 = Math.min(want / now, 3); C.position.x = c0.x + (C.position.x - c0.x) * s2; C.position.z = c0.z + (C.position.z - c0.z) * s2; } } C.quaternion.copy(f.q).slerp(q, e); } fov = f.fov + (V.fov - f.fov) * e; if (f.t >= 1) this.fly = null; } else { C.position.copy(V.p); C.quaternion.copy(q); }
    const up = this.mode === 'walk' ? .045 : this.tab === 'int' ? .06 : .095; this.up = this.up === undefined ? up : this.up + (up - this.up) * (1 - Math.exp(-dt * 4)); const oy = Math.round(this.h * this.up * (this.w < this.h ? .8 : 1));
    if (Math.abs(C.fov - fov) > .01 || C.near !== near || this.oy !== oy) { C.fov = fov; C.near = near; this.oy = oy; C.setViewOffset(this.w, this.h, 0, oy, this.w, this.h); } C.updateMatrixWorld();
  }

  bubbles() {
    if (this.pv.on) { const one = (this.w <= 760 || this.pv.cam.tz > 1.5) && this.ui.sel; this.ui.layout(this.ui.bb.map(({ h }) => { const p = this.pv.project(h); if (one && this.ui.sel !== h) p.on = false; return p; }), this.w, this.h); return; }
    const c = this.cur, C = this.camera, v = new THREE.Vector3(), d = new THREE.Vector3(), hide = this.fly || (this.tab === 'under' && Math.abs(c.liftY - c.liftTo) > .3); const few = this.w <= 760 && this.ui.sel;
    this.ui.layout(this.ui.bb.map(({ h }) => { c.point(h.p, h.node, v); let on = !hide && !(few && this.ui.sel !== h) && !(this.zoomed && this.ui.sel !== h); if (h.n && on) { c.dir(h.n, d); on = d.dot(C.position.clone().sub(v).normalize()) > .10; } if (on && this.tab !== 'int') on = !c.covered(C.position, v, h.node); v.project(C); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, on: on && v.z < 1 }; }), this.w, this.h);
  }

  raf(now) {
    requestAnimationFrame(this.raf); if (document.hidden || this.lost || this.paused || this.manual) { this.last = now; return; } const idle = now > this.active; if (now - this.last < (idle ? 32 : 6.5)) return; let dt = (now - this.last) / 1000; this.last = now; if (!idle) this.govern(dt); this.tick(Math.min(dt, .1));
  }
  tick(dt, dry) {
    this.time += dt; if (this.pv.on) this.pv.update(dt); else { if (this.mode === 'walk') this.walk(dt); else this.orbit(dt); this.placeCam(dt); } this.guide.update(dt); let live = false; for (const c of this.cars) live = c.update(dt) || live; if (live) this.wake(.6); this.world.update(this.time); const M = this.mk; if (M?.visible) { M.userData.t += dt; M.scale.setScalar(1 + M.userData.t * 1.3); M.material.opacity = 1 - M.userData.t / .8; if (M.userData.t > .8) M.visible = false; }
    const W = this.world, f = this.cur ? this.cur.root.position : this.near ? this.near.root.position : this.guide.pos; if (this.tier > 1) { W.sun.target.position.set(f.x, 0, f.z); W.sun.position.set(f.x + 6, 13, f.z + 5); }
    if (this.hover && this.mode === 'walk' && !this.touch) { const r = this.rayAt(...this.hover); this.renderer.domElement.classList.toggle('hot', !!this.hitCar(r)); }
    if (!dry) { this.draw(); if (this.mode === 'inspect' && this.ui.bb.length) this.bubbles(); }
  }
  draw() { if (this.pv.on) return this.pv.draw(); this.renderer.info.reset(); const s = this.renderer.shadowMap; s.autoUpdate = false; if ((this.fr = (this.fr || 0) + 1) % 2) s.needsUpdate = true; this.world.mirror.skip = this.mode === 'inspect' && this.tab === 'int' && !this.fly; this.world.mirror.render(this.renderer, this.scene, this.camera); this.composer.render(); }
  /** steps quality down when frames stay slow */
  govern(dt) {
    if (dt > .25 || this.fly || this.pv.on) return; const f = this.ft; f.push(dt); if (f.length < 90) return; f.sort((a, b) => a - b); const m = f[45]; f.length = 0; if (m > .024 && this.level < 3 && !Q.has('fix')) { this.level++; if (this.level === 1 && this.tier > 1) this.world.mirror.on = this.tier > 1; if (this.level === 2) { this.world.mirror.on = false; } if (this.level === 3) this.bloom.enabled = false; this.resize(); }
  }
}

const app = new App();
if (import.meta.env.DEV && Q.has('dev')) { window.app = app; window.THREE = THREE; import('./dev.js').then((m) => m.default(app)); }
app.load().catch((e) => { console.error(e); $('#ls').textContent = 'โหลดลานจอดไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองโหลดหน้าใหม่'; $('.bar').hidden = true; });
