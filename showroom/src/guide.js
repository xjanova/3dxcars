// The saleswoman's behaviour: walks along, leads the way, stands beside the car, talks.
import * as THREE from 'three';
import { DECK, HEX } from './world.js';
import { GUIDE, CARS, baht, COLOR_TH } from './data.js';
import { sfx, voice } from './sfx.js';
import { sidesOf } from './scan/side.js';
import { SEATS } from './photo/schema.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (x, z) => Math.atan2(-z, x);
/** the sample cars answer to spoken Thai names too */
const NICK = { s7: 'เอสเจ็ด|เอส 7|เอส7|nexara s', trek: 'เทรค|เทร็ค', x5: 'เอ็กซ์ห้า|เอ็กซ์ 5', city: 'ซิตี้', gt: 'จีที', van: 'แวน' };
/** is this car called by name? Latin names need a gap around them, Thai is written without any */
const called = (x, t) => { const m = String(x.model || '').toLowerCase().trim(); if (m.length < 2) return false; if (/[^\x00-\x7f]/.test(m)) return t.includes(m); return new RegExp(`(^|[^a-z0-9])${m.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')}($|[^a-z0-9])${x.sample && NICK[x.id] ? '|' + NICK[x.id] : ''}`).test(t); };
const bare = (s) => String(s || '').replace(/^สี/, ''), ev = (d) => /ไฟฟ้า/.test(`${d.fuel || ''} ${d.kind || ''}`) && !/ไฮบริด/.test(d.fuel || '');
/** everything about a car a buyer should hear before paying */
const flaws = (d) => [...new Set([...(d.checks || []).filter((k) => k[2] === 'warn').map((k) => `${k[0]} ${k[1]}`.trim()), ...(d.photo?.shots?.marks || []).filter((p) => !p.in).map((p) => [p.title, p.note].filter(Boolean).join(' ')), ...(d.hot || []).filter((h) => h.warn && !h.shot).map((h) => `${h.t} ${h.s}`)].filter(Boolean))];

export class Guide {
  constructor(app, npc) { this.app = app; this.n = npc; this.mode = 'follow'; this.goal = new THREE.Vector3(); this.face = null; this.wait = 0; this.v = 0; this.stepP = 0; this.greeted = new Set(); this.hintT = 0; npc.root.position.set(1.0, 0, -.6); npc.yaw = yawTo(-1, 3.6); }
  get pos() { return this.n.pos; }

  /** say a line: text on screen, voice when available, lips and hands moving */
  say(text, { choices = [], gesture = 'talk', at = null, keep = false } = {}) { this.spoke = true;
    const sec = clamp(text.length * .066, 1.4, 14); this.n.hush();
    this.app.ui.dialog(GUIDE.name, text, choices, sec, keep); this.n.talk(sec); if (at) this.n.aim(at); this.n.play(gesture, gesture === 'wai' ? 2.4 : sec + .4, at);
    voice.say(text, () => this.n.hush()); this.app.wake(sec + 2);
  }

  lead(car) {
    this.mode = 'lead'; this.car = car; this.hintT = 0; const d = this.app.spotFront(car, 4.2), L = new THREE.Vector3(-d.dir.z, 0, d.dir.x), s = car.d.at < 0 ? 1 : -1; this.goal.copy(d.pos).addScaledVector(L, 2.5 * s); this.view = this.app.spotFront(car, 5.7 * this.app.back()).pos.addScaledVector(L, -.5 * s); this.arrived = false;
    this.say(`เชิญทางนี้ค่ะ จะพาไปดู ${car.d.name}`, { gesture: 'present', at: car.root.position });
    this.app.follow = true;
  }
  stay() { this.mode = 'follow'; this.app.follow = false; }

  update(dt) {
    const { app, n } = this, P = app.player, p = n.pos; let max = 1.6, face = null;
    n.look = app.camera.position;
    if (app.mode === 'inspect') {
      const c = app.cur; if (this.mode !== 'inspect') { this.mode = 'inspect'; this.ang = Math.atan2(p.z - c.root.position.z, p.x - c.root.position.x); this.side = this.ang; }
      const cam = app.camera.position, ca = Math.atan2(cam.z - c.root.position.z, cam.x - c.root.position.x), portrait = app.w < app.h; let want, r = 3.2;
      if (app.tab === 'int') { const q = c.lift.localToWorld(new THREE.Vector3(app.seat === 'passenger' ? .9 : .75, 0, app.seat === 'passenger' ? -2.35 : 2.35)); want = Math.atan2(q.z - c.root.position.z, q.x - c.root.position.x); r = 2.55; } else want = ca - (portrait ? .62 : .68);
      if (Math.abs(wrap(want - this.ang)) > (app.tab === 'int' ? .1 : .80)) { this.wait += dt; if (this.wait > .5) { this.ang = want; this.wait = 0; } } else this.wait = 0;
      const now = Math.atan2(p.z - c.root.position.z, p.x - c.root.position.x), d = wrap(this.ang - now), st = now + clamp(d, -.5, .5); if (Math.abs(d) > .5) r = 3.55;
      this.goal.set(c.root.position.x + Math.cos(st) * r, 0, c.root.position.z + Math.sin(st) * r); max = 2.3; face = app.tab === 'int' ? app.camera.position : cam;
      if (n.gesture === 'idle' && Math.abs(d) < .2 && Math.random() < dt * .06) { n.aim(c.root.position); n.play('present', 2.6); }
    } else {
      if (this.mode === 'inspect') this.mode = 'follow';
      const f = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)), r = new THREE.Vector3(-f.z, 0, f.x), hf = Math.atan(Math.tan(app.camera.fov * Math.PI / 360) * app.camera.aspect), a = Math.min(.50, hf * .60), D = clamp(1.35 / Math.tan(Math.min(.5, a)) * .62, 1.95, 3.1);
      const gap = Math.hypot(p.x - P.x, p.z - P.z);
      if (this.mode === 'lead') {
        const left = Math.hypot(p.x - this.goal.x, p.z - this.goal.z); max = 2.15;
        if (left < .35 && !this.arrived) { this.arrived = true; this.arrive(); }
        if (this.arrived) face = P.v3; else if (gap > 6.5) { this.hold = true; face = P.v3; if ((this.hintT += dt) > 5) { this.hintT = 0; this.say('ทางนี้ค่ะ รออยู่ตรงนี้นะคะ', { gesture: 'wave' }); } } else if (gap < 4) this.hold = false;
        if (this.arrived && gap > 7) this.stay();
      } else {
        this.hold = false; const near = app.near, moving = P.speed > .25; face = P.v3;
        const g = new THREE.Vector3(P.x, 0, P.z).addScaledVector(f, Math.cos(a) * D).addScaledVector(r, Math.sin(a) * D), off = this.goal.distanceTo(g);
        if (moving) { this.goal.lerp(g, 1 - Math.exp(-dt * 5)); this.wait = 0; max = P.speed * 1.25 + .8; } else if (off > 1.1 || gap > 3.8 || gap < 1.1) { this.wait += dt; if (this.wait > .75) { this.goal.copy(g); this.wait = 0; } } else this.wait = 0;
        app.pushOut(this.goal, .55); if (gap > 5) max = 3.4;
        if (gap > 15) { p.set(P.x - f.x * 3 + r.x, 0, P.z - f.z * 3 + r.z); this.goal.copy(g); }
        if (near && !moving && !this.greeted.has(near.d.id) && gap < 4.2) { this.greeted.add(near.d.id); this.intro(near); }
      }
    }
    this.walk(dt, max, face); n.update(dt);
    const s = Math.floor(n.phase * 2); if (s !== this.stepP) { this.stepP = s; if (n.walk > .5 && Math.abs(n.speed) > .2) sfx.step(clamp(1 - p.distanceTo(app.camera.position) / 14, 0, 1) * .8); }
  }

  walk(dt, max, face) {
    const { app, n } = this, p = n.pos, dx = this.goal.x - p.x, dz = this.goal.z - p.z, d = Math.hypot(dx, dz);
    let go = this.hold ? 0 : d > (this.v > .1 ? .10 : .38) ? Math.min(max, d * 2.0 + .25) : 0, dir = Math.atan2(dz, dx);
    if (go) { // steer around parked cars by sliding along the nearer side
      const av = app.avoid(p, dir, .42); dir = av; }
    const want = go ? yawTo(Math.cos(dir), Math.sin(dir)) : face ? yawTo(face.x - p.x, face.z - p.z) : n.yaw, dy = wrap(want - n.yaw), rate = clamp(dy * 7, -4.6, 4.6);
    if (go || Math.abs(dy) > .30 || this.turning) { this.turning = Math.abs(dy) > .04; n.yaw = wrap(n.yaw + rate * dt); n.turn = go ? 0 : rate; } else n.turn = 0;
    if (go) go *= clamp(1.25 - Math.abs(dy) * .9, .12, 1);
    this.v += clamp(go - this.v, -dt * 5, dt * 3.4); if (this.v < .02 && !go) this.v = 0;
    p.x += Math.cos(n.yaw) * this.v * dt; p.z -= Math.sin(n.yaw) * this.v * dt; if (app.mode !== 'inspect') app.pushOut(p, .38);
    const P = app.player; if (app.mode === 'walk') { const ex = p.x - P.x, ez = p.z - P.z, e = Math.hypot(ex, ez); if (e < .85 && e > .001) { p.x += ex / e * (.85 - e) * .25; p.z += ez / e * (.85 - e) * .25; } }
    n.speed = this.v; const y = app.groundY(p.x, p.z); p.y += (y - p.y) * (1 - Math.exp(-dt * 12));
  }

  intro(c) {
    this.say(c.d.pitch + (c.d.held ? ' คันนี้มีคนจองไว้แล้วนะคะ' : ''), { gesture: 'present', at: c.root.position, choices: [[c.d.hero ? 'เข้าไปดูรถคันนี้' : c.d.flat ? 'ดูภาพรถคันนี้' : 'ดูรอบคัน', () => this.app.inspect(c)], ...(c.d.price ? [['ผ่อนเดือนละเท่าไร', () => this.money(c)]] : []), ['ดูคันอื่น', () => this.others(c)]] });
  }
  arrive() { this.app.follow = false; this.app.player.to = { x: this.view.x, z: this.view.z, look: this.car.root.position }; this.greeted.add(this.car.d.id); this.intro(this.car); }
  others(c) { const l = this.app.top(4, c?.d); this.say(l.length ? 'อยากดูคันไหนต่อคะ' : 'ตอนนี้ในลานยังไม่มีคันอื่นค่ะ', { choices: l.map((x) => [x.name, () => this.app.goto(x.id)]) }); }
  money(c) {
    const d = c.d, f = d.fin; if (!d.price) return this.say(`${d.name} ยังไม่ได้ลงราคาไว้ค่ะ รบกวนสอบถามพนักงานนะคะ`); this.say(`${d.name} ราคา ${baht(d.price)} บาท ดาวน์ 20% เป็นเงิน ${baht(f.down)} บาท ผ่อน 60 เดือน เดือนละประมาณ ${baht(f.pay)} บาทค่ะ เป็นตัวเลขตัวอย่าง ธนาคารจะเป็นผู้อนุมัติจริงนะคะ`, { choices: [['ลองปรับเงินดาวน์', () => this.app.ui.finance(c)], ['ดูรถต่อ', () => this.app.mode === 'inspect' ? this.say('ได้ค่ะ อยากดูส่วนไหนบอกได้เลย') : this.app.inspect(c)]] });
  }

  /** what she says about a car without moving parts, only from what was photographed and written down */
  film(c, t = 'ext') {
    const d = c.d, p = d.photo, T = { int: 'เข้ามานั่งดูได้เลยค่ะ ลากเพื่อหันมองรอบห้องโดยสาร', cabin: 'รูปภายในของคันนี้ค่ะ กดภาพถัดไปเพื่อดูต่อได้เลย', bay: 'ภาพห้องเครื่องของคันนี้ค่ะ เลื่อนล้อหรือถ่างนิ้วเพื่อซูมดูใกล้ๆ', under: 'ภาพใต้ท้องของคันนี้ค่ะ ซูมดูใกล้ๆ ได้เลย', marks: `ผู้ขายแจ้งตำหนิไว้ ${p?.shots.marks.length || 0} จุดค่ะ ซูมดูใกล้ๆ ได้เลย`, pics: 'รูปถ่ายของคันนี้ค่ะ กดภาพถัดไปเพื่อดูต่อได้เลย' };
    if (T[t]) return this.say(T[t]); const go = { int: 'เข้าไปนั่ง', cabin: 'ดูรูปในรถ', bay: 'ดูห้องเครื่อง', marks: 'ดูรอยตำหนิ', under: 'ดูใต้ท้องรถ', pics: 'ดูรูปถ่าย' }, l = d.tabs.filter((k) => go[k]).slice(0, 4).map((k) => [go[k], () => this.app.setTab(k)]);
    if (d.flat) return this.say(`คันนี้เป็น${d.sample ? 'ภาพจำลอง' : 'ภาพถ่ายจากคันจริง'}ค่ะ ลากหมุนดูรอบคันได้เลย${p.spin.open ? ' กดเปิดประตูเพื่อดูแบบเปิดครบทุกบาน' : ''}`, { choices: l });
    if (d.scan) return this.say(d.sample ? 'คันนี้เป็นตัวอย่างรถสแกนค่ะ หมุนดูรอบคันได้เลย' : `คันนี้สแกนจากรถคันจริงค่ะ สีและรอยที่เห็นมาจากรูปถ่าย หมุนดูรอบคันได้เลย${d.scan.borrowed?.length ? ` ยกเว้น${sidesOf(d.scan.borrowed)}ที่ยังไม่มีรูปจริง ใช้รูปฝั่งตรงข้ามแทนไว้ก่อนนะคะ` : ''}`, { gesture: 'present', at: c.root.position, choices: l });
    const h = this.heroes(c); this.say(d.sample ? `คันนี้เป็นโมเดลโชว์ หมุนดูรอบคันได้ค่ะ${h.length ? ' ถ้าอยากเปิดประตูดูข้างใน ลองคันนี้นะคะ' : ''}` : `ตัวรถที่เห็นเป็นโมเดลแทนรูปทรงค่ะ${d.tabs.includes('pics') ? ' ดูคันจริงได้จากรูปถ่ายนะคะ' : ''}`, { gesture: 'present', at: c.root.position, choices: d.sample ? h : l });
  }
  /** buttons to the cars whose doors and hood really open */
  heroes(c) { return this.app.top(9, c?.d).filter((d) => d.hero).slice(0, 3).map((d) => [`ไปดู ${d.name}`, () => this.app.goto(d.id)]); }
  real(c, off, has) {
    const app = this.app, d = c.d, p = d.photo, open = () => (app.mode === 'inspect' && app.cur === c ? Promise.resolve() : app.inspect(c)), no = (w) => { this.say(`คันนี้ไม่มีภาพ${w}ค่ะ ขอให้พนักงานถ่ายเพิ่มได้`); return true; }, tab = (k, w) => { if (!d.tabs.includes(k)) return no(w); open().then(() => app.setTab(k)); return true; };
    const doors = (v) => { if (!d.flat || !p.spin.open) return no('แบบเปิดประตู'); open().then(() => { if (app.tab !== 'ext') app.setTab('ext', true); if ((app.pv.kind === 'open') !== v) app.pv.act('open'); this.say(v ? 'นี่คือภาพตอนเปิดประตูและฝากระโปรงค่ะ' : 'กลับมาดูแบบปิดประตูแล้วค่ะ'); }); return true; };
    if (has(/สตาร์ท|ติดเครื่อง|ดับเครื่อง|เอกซเรย์|เอ็กซเรย์|x-?ray|โปร่ง|ไฟหน้า|เปิดไฟ|ปิดไฟ|กระจก|เปลี่ยน.*สี|สีอื่น|มีสี/) && !d.colors.length) { const h = this.heroes(c); this.say(`คันนี้ดูได้ตามที่ถ่ายมาค่ะ เปิดไฟ สตาร์ท หรือเปลี่ยนสีไม่ได้${h.length ? ' ถ้าอยากลอง เชิญคันนี้นะคะ' : ''}`, { choices: h }); return true; }
    if (has(/ใต้ท้อง|ช่วงล่าง|ยกรถ|ใต้รถ|แชสซี/)) return tab('under', 'ใต้ท้องรถ'); if (has(/ห้องเครื่อง|เครื่องยนต์|มอเตอร์/)) return tab('bay', 'ห้องเครื่อง'); if (has(/กระโปรง|ประตู|ฝาท้าย|ท้ายรถ|กระบะท้าย|ที่เก็บของ/)) return doors(!off);
    if (has(/ข้างใน|ภายใน|เข้าไป|นั่ง|เบาะ|พวงมาลัย|คอนโซล/)) {
      const seat = has(/เบาะหลัง|นั่งหลัง|ข้างหลัง|ด้านหลัง/) ? 'rear' : has(/ข้างคนขับ/) ? 'passenger' : has(/คนขับ|พวงมาลัย/) ? 'driver' : ''; if (!d.tabs.includes('int')) return tab('cabin', 'ในรถ'); if (!seat) return tab('int', 'ในรถ'); if (!p.inside.some((x) => x.seat === seat)) return no(SEATS[seat]);
      open().then(() => { if (app.tab !== 'int') { app.pv.seat = seat; app.setTab('int'); } else { app.pv.sit(seat); this.say(`ย้ายมาที่${SEATS[seat]}แล้วค่ะ`); } }); return true;
    }
    if (has(/รูป|ภาพถ่าย/) && d.tabs.includes('pics')) return tab('pics'); return false;
  }

  /** typed or spoken request -> action. Rule based on the lot's own data, not a language model. */
  hear(raw) {
    const t = raw.trim().toLowerCase(), app = this.app, c = app.cur || app.near, has = (r) => r.test(t); if (!t) return; app.wake(6);
    const names = CARS.filter((x) => called(x, t)), long = Math.max(0, ...names.map((x) => x.model.length)), same = names.filter((x) => x.model.length === long), named = same.find((x) => x === c?.d) || same[0], pair = names.filter((x) => !names.some((y) => y.model.length > x.model.length && y.model.toLowerCase().includes(x.model.toLowerCase()))).filter((x, i, l) => l.findIndex((y) => y.model.toLowerCase() === x.model.toLowerCase()) === i), list = (l) => l.slice(0, 4).map((x) => [x.name, () => app.goto(x.id)]);
    const kind = CARS.find((x) => x.tags.some((k) => t.includes(k))), need = (f) => { const k = c?.d.hero ? c : null; if (k) { if (app.mode !== 'inspect') app.inspect(k).then(() => f(k)); else f(k); } else { const h = this.heroes(); this.say(h.length ? 'ส่วนนี้เปิดดูได้กับคันที่ขยับได้จริงค่ะ อยากดูคันไหนคะ' : 'ตอนนี้ในลานไม่มีคันที่เปิดดูส่วนนี้ได้ค่ะ', { choices: h }); } };
    const shut = t.replace(/เปิด/g, 'open'), off = /ปิด|ดับ|เลิก/.test(shut); // the word for open contains the word for close
    const priced = CARS.filter((x) => x.price), low = [...priced].sort((a, b) => a.price - b.price)[0], bud = t.match(/(?:ไม่เกิน|งบ|ต่ำกว่า|ราว|ประมาณ)\s*(?:เดือนละ|ผ่อน|ราคา)?\s*([\d,.]+)\s*(ล้าน|แสน|หมื่น)?/);
    if (has(/เปิดเสียง/)) { app.ui.sound(true); return this.say('เปิดเสียงแล้วค่ะ'); }
    if (/เงียบ|ปิดเสียง|หยุดพูด/.test(shut)) { app.ui.sound(false); return this.say('ปิดเสียงให้แล้วค่ะ'); }
    if (!CARS.length) return this.say('ตอนนี้ยังไม่มีรถในลานค่ะ แวะมาใหม่อีกครั้งนะคะ');
    if (bud && low && !has(/เดือน/)) { const v = parseFloat(bud[1].replace(/,/g, '')) * ({ 'ล้าน': 1e6, 'แสน': 1e5, 'หมื่น': 1e4 }[bud[2]] || 1), l = priced.filter((x) => x.price <= v).sort((a, b) => b.price - a.price); return this.say(l.length ? `งบ ${baht(v)} บาท มี ${l.length} คันค่ะ อยากไปดูคันไหนคะ` : `ในลานยังไม่มีคันที่ราคาไม่เกิน ${baht(v)} บาทค่ะ คันที่ถูกที่สุดคือ ${low.name} ราคา ${baht(low.price)} บาท`, { choices: list(l.length ? l : [low]) }); }
    if (bud && low) { const v = parseFloat(bud[1].replace(/,/g, '')) * ({ 'แสน': 1e5, 'หมื่น': 1e4 }[bud[2]] || 1), l = priced.filter((x) => x.fin.pay <= v).sort((a, b) => b.price - a.price); return this.say(l.length ? `ผ่อนไม่เกินเดือนละ ${baht(v)} บาท มี ${l.length} คันค่ะ คิดที่ดาวน์ 20% ผ่อน 60 เดือน` : `ยังไม่มีคันที่ผ่อนไม่เกินเดือนละ ${baht(v)} บาทค่ะ ถ้าเพิ่มเงินดาวน์หรือผ่อนนานขึ้น ค่างวดจะลดลง`, { choices: list(l.length ? l : [low]) }); }
    if (named && named !== c?.d && !has(/เทียบ/)) return same.length > 1 ? this.say(`${named.model} มี ${same.length} คันค่ะ อยากดูคันไหนคะ`, { choices: same.slice(0, 4).map((x) => [`${x.name} ${x.cond}`, () => app.goto(x.id)]) }) : app.goto(named.id);
    if (has(/แคตตาล็อก|แคตาล็อก|รายการรถ|ทั้งหมด/)) { app.ui.catalog(true); return this.say('เปิดรายการรถทั้งหมดให้แล้วค่ะ กดคันที่สนใจ เดี๋ยวพาไปดู'); }
    if (has(/กลับ|ออก|เดินต่อ|คันอื่น|คันต่อไป/) && app.mode === 'inspect' && !has(/ออกรถ/)) { const k = c; app.leave(); return this.others(k); }
    if (has(/ตำหนิ|รอย|ชน|สภาพ|ตรวจ|น้ำท่วม/) && c) { const l = flaws(c.d), ok = (c.d.checks || []).filter((k) => k[2] !== 'warn').length, m = c.d.tabs.includes('marks'), go = [...(m ? [['ดูภาพตำหนิ', () => (app.cur === c ? Promise.resolve() : app.inspect(c)).then(() => app.setTab('marks'))]] : []), ...(ok || l.length ? [['ดูผลตรวจทั้งหมด', () => app.ui.facts(c.d)]] : [])]; return this.say(l.length ? `บอกตรงๆ นะคะ มี ${l.length} จุดที่ควรรู้ ${l.slice(0, 3).join(' ')}${l.length > 3 ? ' และอื่นๆ' : ''} ก่อนตัดสินใจควรมาดูคันจริงอีกครั้งนะคะ` : c.d.isNew ? 'คันนี้เป็นรถใหม่ค่ะ' : ok ? `ตรวจแล้ว ${ok} รายการ ไม่มีจุดที่ต้องระวังค่ะ ก่อนตัดสินใจควรมาดูคันจริงอีกครั้งนะคะ` : 'คันนี้ยังไม่ได้แจ้งตำหนิไว้ค่ะ ก่อนตัดสินใจควรมาตรวจคันจริงนะคะ', { choices: go }); }
    if (has(/ถ่ายจริง|ภาพจริง|คันจริง|รถจริง|สแกน/)) { if (c && !c.d.sample) return this.say(c.d.scan ? 'ใช่ค่ะ สีและรอยที่เห็นมาจากรูปถ่ายของรถคันนี้ ก่อนตัดสินใจนัดมาดูคันจริงอีกครั้งนะคะ' : c.d.flat ? 'ใช่ค่ะ ทุกภาพถ่ายจากรถคันนี้ ก่อนตัดสินใจนัดมาดูคันจริงอีกครั้งนะคะ' : 'คันนี้มีขายจริงค่ะ แต่ตัวรถในลานเป็นโมเดลแทนรูปทรง ดูคันจริงจากรูปถ่ายได้นะคะ'); const l = app.top(9).filter((x) => !x.sample); return this.say(l.length ? `${c ? 'คันนี้เป็นรถตัวอย่างค่ะ ' : ''}รถจริงในลานมี ${l.length} คัน อยากดูคันไหนคะ` : 'ตอนนี้ในลานยังมีแต่รถตัวอย่างค่ะ', { choices: list(l) }); }
    if (c && has(/สีอะไร/)) return this.say(c.d.isNew && c.d.colors.length ? `คันนี้มีสี${c.d.colors.map((k) => COLOR_TH[k]).join(' ')}ค่ะ` : c.d.color ? `คันนี้สี${bare(c.d.color)}ค่ะ` : 'ยังไม่ได้ระบุสีไว้ค่ะ ดูจากตัวรถได้เลย');
    if (c && !c.d.hero && this.real(c, off, has)) return;
    if (has(/กระโปรง|ห้องเครื่อง|เครื่องยนต์|มอเตอร์/) && !has(/สตาร์ท|ติดเครื่อง/)) return need((k) => { if (off && has(/กระโปรง/)) { k.set('hood', 0); this.say('ปิดฝากระโปรงให้แล้วค่ะ'); } else app.setTab('bay'); });
    if (has(/ใต้ท้อง|ช่วงล่าง|ยกรถ|ใต้รถ|แชสซี/)) return need(() => app.setTab('under'));
    if (has(/ฝาท้าย|ท้ายรถ|กระบะท้าย|ที่เก็บของ/)) return need((k) => { if (app.tab !== 'ext') app.setTab('ext', true); k.set(k.d.rear, off ? 0 : 1); if (!off) app.orbitTo({ az: 158, el: 20 }); this.say(off ? 'ปิดฝาท้ายแล้วค่ะ' : k.d.hot.find((h) => h.act === 'rear')?.say || 'เปิดฝาท้ายให้ดูแล้วค่ะ'); });
    if (has(/ประตู/)) return need((k) => { k.doors(off ? 0 : 1); this.say(off ? 'ปิดประตูให้แล้วค่ะ' : 'เปิดประตูให้ครบทั้ง 4 บานแล้วค่ะ'); });
    if (has(/ข้างใน|ภายใน|เข้าไป|นั่ง|เบาะ|พวงมาลัย|คอนโซล/)) return need(() => app.setTab('int'));
    if (has(/เอกซเรย์|เอ็กซเรย์|x-?ray|โปร่ง/)) return need((k) => app.act('xray', k));
    if (has(/ไฟหน้า|เปิดไฟ|ปิดไฟ/)) return need((k) => { k.setLights(!off); this.say(off ? 'ปิดไฟแล้วค่ะ' : 'เปิดไฟหน้าให้ดูแล้วค่ะ'); });
    if (has(/สตาร์ท|ติดเครื่อง|ดับเครื่อง/)) return need((k) => { k.setPower(!off); this.say(off ? 'ดับเครื่องแล้วค่ะ' : k.d.shape === 's7' ? 'รถไฟฟ้าสตาร์ทเงียบมากค่ะ ดูที่จอได้เลย' : 'ติดเครื่องแล้วค่ะ ลองฟังเสียงเดินเบาดูนะคะ'); });
    if (has(/กระจก/)) return need((k) => { ['winFL', 'winFR', 'winRL', 'winRR'].forEach((w) => k.set(w, off ? 0 : 1)); this.say(off ? 'ปิดกระจกแล้วค่ะ' : 'ลดกระจกให้ครบทุกบานแล้วค่ะ'); });
    const col = Object.entries(COLOR_TH).find(([, v]) => t.includes('สี' + v)); if (col && c) { if (c.d.colors?.includes(col[0])) { c.setPaint(col[0]); app.ui.dock(); return this.say(`เปลี่ยนเป็นสี${col[1]}ให้ดูแล้วค่ะ`); } return this.say(c.d.colors.length ? `คันนี้ยังไม่มีสี${col[1]}ค่ะ มีสี${c.d.colors.map((k) => COLOR_TH[k]).join(' ')}` : 'คันนี้มีสีเดียวตามคันจริงค่ะ'); }
    if (c && has(/เปลี่ยน.*สี|มีสี|สีอื่น/)) return this.say(c.d.colors.length ? `คันนี้มีสี${c.d.colors.map((k) => COLOR_TH[k]).join(' ')}ค่ะ` : 'คันนี้มีสีเดียวตามคันจริงค่ะ');
    if (has(/ผ่อน|ดาวน์|ไฟแนนซ์|ดอกเบี้ย|เดือนละ|ธนาคาร/)) return c ? this.money(c) : this.others();
    if (has(/ลด|ต่อรอง|ส่วนลด|โปร/)) { if (c?.d.was) return this.say(`คันนี้ลดจาก ${baht(c.d.was)} เหลือ ${baht(c.d.price)} บาทแล้วค่ะ ลดไป ${baht(c.d.was - c.d.price)} บาท ถ้าต้องการต่อรองเพิ่ม ต้องให้ผู้จัดการอนุมัตินะคะ`); const l = priced.filter((x) => x.was > x.price).sort((a, b) => b.was - b.price - a.was + a.price); return this.say(l.length ? `คันที่ลดมากที่สุดตอนนี้คือ ${l[0].name} ค่ะ ลด ${baht(l[0].was - l[0].price)} บาท` : 'ตอนนี้ยังไม่มีคันที่ลดราคาค่ะ', { choices: list(l) }); }
    if (has(/ราคา|เท่าไร|เท่าไหร่|กี่บาท/)) return c ? this.money(c) : this.others();
    if (has(/ตำหนิ|รอย|ชน|สภาพ|ตรวจ|น้ำท่วม/)) return this.say('เดินไปใกล้คันที่สนใจแล้วถามได้เลยค่ะ จะบอกผลตรวจของคันนั้นให้');
    if (has(/รับประกัน|ประกัน/)) { const w = c && [...(c.d.checks || []).map((k) => `${k[0]} ${k[1]}`), ...(c.d.specs || []), ...(c.d.hot || []).flatMap((h) => h.rows || []).map((r) => r.join(' '))].find((x) => /ประกัน/.test(x)); return this.say(w ? `${c.d.name} ${w}ค่ะ` : c ? 'คันนี้ยังไม่ได้ลงเรื่องรับประกันไว้ค่ะ รบกวนสอบถามพนักงานนะคะ' : 'เงื่อนไขรับประกันแต่ละคันไม่เหมือนกันค่ะ เดินไปใกล้คันที่สนใจแล้วถามได้เลย'); }
    if (c && !has(/วิ่งไกล|วิ่งได้|ชาร์จ/) && has(/เลขไมล์|ไมล์|กี่กิโล|กี่โล|วิ่งมา|ปีอะไร|ปีไหน|ปีเท่าไร|กี่ปี/)) return this.say(`${c.d.name} ${[(c.d.isNew ? 'เป็นรถใหม่' : 'เป็นรถมือสอง') + (c.d.year ? ` ปี ${c.d.year}` : ''), c.d.km ? `เลขไมล์ ${baht(c.d.km)} กิโลเมตร` : ''].filter(Boolean).join(' ')}ค่ะ`);
    if (has(/วิ่งไกล|วิ่งได้|ระยะ|ชาร์จ|แบต/)) { const far = (x) => x.specs.find((v) => /(วิ่ง|ระยะ|ชาร์จ).*(กม|กิโล)/.test(v)), l = CARS.filter((x) => ev(x)), x = c && ev(c.d) ? c.d : l.find(far) || l[0]; return this.say(!x ? 'ตอนนี้ในลานยังไม่มีรถไฟฟ้าค่ะ' : far(x) ? `${x.name} ${far(x)} ต่อชาร์จค่ะ` : `${x.name} เป็นรถไฟฟ้าค่ะ แต่ยังไม่ได้ลงระยะวิ่งไว้`, { choices: x && x !== c?.d ? list([x]) : [] }); }
    if (has(/เทียบ/)) { const two = pair.length > 1, a = two ? pair[0] : c?.d || app.top(1)[0], b = two ? pair[1] : named && named !== a ? named : app.top(1, a)[0], w = (x) => `${x.name} ${[x.kind, x.cond, x.km ? `เลขไมล์ ${baht(x.km)} กิโลเมตร` : '', x.price ? `ราคา ${baht(x.price)} บาท` : ''].filter(Boolean).join(' ')}`; return a && b ? this.say(`${w(a)} ส่วน ${w(b)}ค่ะ${a.price && b.price && a.price !== b.price ? ` ต่างกัน ${baht(Math.abs(a.price - b.price))} บาท` : ''}`, { choices: list([a, b].filter((x) => x !== c?.d)) }) : this.say('ตอนนี้ในลานมีคันเดียว ยังเทียบไม่ได้ค่ะ'); }
    if (has(/ทดลองขับ|นัด|จอง|เบอร์|ติดต่อ|พนักงาน/)) return this.say('ตัวอย่างนี้ยังไม่ได้ต่อระบบนัดหมายค่ะ เว็บจริงจะนัดทดลองขับ แล้วส่งข้อความเตือนทาง LINE และ SMS ได้');
    if (named || kind) return app.goto((named || kind).id);
    if (has(/สวัสดี|หวัดดี|hello|hi\b/)) return this.say('สวัสดีค่ะ ยินดีต้อนรับสู่ 3DxCars ค่ะ', { gesture: 'wai' });
    if (has(/ขอบคุณ|ขอบใจ/)) return this.say('ยินดีค่ะ มีอะไรถามได้ตลอดนะคะ', { gesture: 'wai' });
    if (has(/ชื่อ|เป็นใคร|ai|เอไอ|หุ่น/)) return this.say(`ชื่อ${GUIDE.name}ค่ะ เป็นผู้ช่วยขายในลานนี้ ตอนนี้ตอบจากข้อมูลรถที่เตรียมไว้ เว็บจริงจะคุยได้อิสระกว่านี้ค่ะ`);
    this.say('เรื่องนี้ยังตอบไม่ได้ค่ะ ลองถามเรื่องราคา ค่าผ่อน หรือสั่งเปิดส่วนของรถได้เลย', { gesture: 'think', choices: c ? [['ผ่อนเดือนละเท่าไร', () => this.money(c)], ['มีตำหนิไหม', () => this.hear('ตำหนิ')], ['ดูคันอื่น', () => this.others(c)]] : [...app.top(2).map((x) => [`พาไปดู ${x.name}`, () => app.goto(x.id)]), ['งบไม่เกิน 6 แสน', () => this.hear('งบไม่เกิน 6 แสน')]] });
  }
}
void HEX; void DECK;
