// DOM layer: cards, hotspot bubbles, dock, dialogue, catalogue, instalment form.
import { CARS, TABS, COLOR_TH, RATE, finance, baht } from './data.js';
import { PAINT } from './materials.js';
import { sfx, voice } from './sfx.js';
import { sidesOf } from './scan/side.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const I = (d, w = 24, h = 24) => `<svg viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ic = {
  snd: I('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 010 6M18 6.500a8 8 0 010 11"/>'), mut: I('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.500l5 5M21 9.500l-5 5"/>'), help: I('<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 114 2c-.9.7-1.500 1.200-1.500 2.300M12 17v.01"/>'),
  chat: I('<path d="M12 4.500c5 0 9 3 9 7s-4 7-9 7c-1 0-2-.1-3-.4L4.500 20l1.100-3.200C4 15.500 3 13.600 3 11.500c0-4 4-7 9-7zM8 11.500v.01M12 11.500v.01M16 11.500v.01"/>'), mic: I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3"/>'), send: I('<path d="M4 12l16-7-6 16-3-7z"/>'),
  door: I('<path d="M6 20V11l5-7h8v16zM6 11h13M15 14h2"/>'), hood: I('<path d="M3 17h18M4 14c2-1.500 5-2 9-2h7M5 12.500L15 5"/>'), rear: I('<path d="M3 17h18M20 14c-2-1.500-5-2-9-2H4M19 12.500L9 5"/>'), flap: I('<path d="M5 20V5h9v15M5 10h9M14 12h2.500v4a1.700 1.700 0 003.400 0V9l-3-3"/>'), win: I('<path d="M4 17V12l6-7h10v12zM8 13h12"/>'), light: I('<path d="M10 6c5 0 8 2.500 8 6s-3 6-8 6zM7 8H3M7 12H3M7 16H3"/>'), xray: I('<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 13l2-3h6l2 3v3H7z"/>'), start: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5M8.700 9.300a4.500 4.500 0 106.600 0"/>'), out: I('<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>'), steer: I('<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2"/><path d="M3.500 11h6.500M14 11h6.500M12 14v6.500"/>'), seat: I('<path d="M7 4l2 10h7l1 5H8L5 5zM9 14l-1 5"/>'), swap: I('<path d="M4 8h15l-3-3M20 16H5l3 3"/>'), lift: I('<path d="M4 20h16M12 16V5M8 9l4-4 4 4"/>'),
  doc: I('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>'), spin: I('<path d="M20 12a8 8 0 11-2.500-5.800M20 3.500v4h-4"/>'), prev: I('<path d="M14.500 5.500L8 12l6.500 6.500"/>'), next: I('<path d="M9.500 5.500L16 12l-6.500 6.500"/>'), fit: I('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
};
const tabIc = {
  ext: I('<path d="M4 20h4a5 5 0 0110 0h16a5 5 0 0110 0h4v-6l-10-3-9-6H18L10 12l-6 2z"/>', 52, 28), int: I('<path d="M12 4l3 13h10l1 6H12L8 5zM30 6l3 11h9l1 6H31L27 7z"/>', 52, 28), bay: I('<path d="M12 9h6V5h12v4h6l5 5v8H12zM8 12v8M41 16h4M20 13v5M26 13v5M32 13v5"/>', 52, 28), under: I('<path d="M6 8h40v12H6zM13 8v12M39 8v12M13 14h26M9 5v3M43 5v3M9 20v3M43 20v3"/>', 52, 28), marks: I('<path d="M10 21l9-15 5 9 3-5 6 11zM38 6v8M38 18v.01"/>', 52, 28), cabin: I('<circle cx="17" cy="15" r="9"/><circle cx="17" cy="15" r="2.5"/><path d="M8 14h6.500M20 14h6M17 17.500V24M31 9h15v9H31z"/>', 52, 28), pics: I('<path d="M10 8h7l3-4h12l3 4h7v15H10z"/><circle cx="26" cy="15" r="5"/>', 52, 28),
};
/** what a visitor is really looking at */
const kindOf = (d) => (d.hero ? 'เปิดดูได้ทุกส่วน' : d.scan ? (d.sample ? 'ตัวอย่างรถสแกน' : 'สแกนจากคันจริง') : d.flat ? (d.sample ? 'ตัวอย่างภาพจำลอง' : 'ภาพถ่ายจริง') : d.shape ? (d.sample ? 'โมเดลโชว์' : 'โมเดลแทนคันจริง') : 'มีรูปถ่าย'), price = (d) => (d.price ? `${baht(d.price)} <small>บาท</small>` : 'สอบถามราคา'), was = (d) => d.price && d.was > d.price, sub = (d) => `${esc(d.cond)}${d.km ? ' · ' + baht(d.km) + ' กม.' : ''}${d.sample ? ' · ตัวอย่าง' : ''}${d.held ? ' · <b class="wn">จองแล้ว</b>' : ''}`;
/** a model someone else made may be used only with their name beside it */
const lent = (d) => (d.scan?.borrowed?.length ? `ยังไม่มีรูปจริงของ${sidesOf(d.scan.borrowed)} ภาพด้านนั้นใช้รูปฝั่งตรงข้ามกลับด้าน` : '');
const BY = { 'cc-by': 'CC BY 4.0', cc0: 'CC0' }, credit = (d) => { const c = d.scan?.credit; if (!c || !BY[c.licence]) return ''; const t = esc(c.title); return `โครงรถปรับจากโมเดล ${/^https:\/\//.test(c.url) ? `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t}${c.author ? ' โดย ' + esc(c.author) : ''} (${BY[c.licence]})`; };

export class UI {
  constructor(app) {
    this.app = app; this.bb = []; this.layer = $('#bubbles'); this.svg = $('#lines');
    $('#snd').innerHTML = ic.snd; $('#help').innerHTML = ic.help; $('.ci').innerHTML = ic.chat; $('#mic').innerHTML = ic.mic; $('#send').innerHTML = ic.send;
    $('#snd').onclick = () => this.sound(!sfx.on); $('#help').onclick = () => this.helpBox(); $('#home').onclick = () => app.home();
    $('#mWalk').onclick = () => this.catalog(false); $('#mCat').onclick = () => this.catalog(true);
    document.querySelectorAll('nav button').forEach((b) => b.onclick = () => { const k = b.dataset.nav; if (k === 'new' || k === 'used') this.catalog(true, k); else app.guide.say(`หน้า${b.textContent}ยังไม่เปิดในตัวอย่างนี้ค่ะ ตอนนี้ลองเดินชมรถกับเปิดดูทุกส่วนได้ก่อนนะคะ`); });
    $('#dx').onclick = () => this.closeDialog(); $('#modal').onclick = (e) => { if (e.target.id === 'modal') this.closeModal(); };
    $('#say').onclick = () => { if (this.full) { $('#say').textContent = this.full; clearInterval(this.tw); } };
    $('#chat').onsubmit = (e) => { e.preventDefault(); const q = $('#q'), v = q.value; q.value = ''; q.blur(); app.guide.hear(v); };
    this.mic(); $('#tabs').innerHTML = TABS.map(([k, n]) => `<button role="tab" data-t="${k}">${tabIc[k]}<span>${n}</span></button>`).join(''); $('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) app.setTab(b.dataset.t); };
  }

  sound(on) { sfx.mute(!on); voice.on = on; if (!on) voice.stop(); $('#snd').innerHTML = on ? ic.snd : ic.mut; $('#snd').setAttribute('aria-pressed', on); }
  mic() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition, b = $('#mic'); let r = null;
    b.onclick = () => {
      if (!R) return this.app.guide.say('เครื่องนี้ยังไม่รองรับการพูดค่ะ พิมพ์คุยกันได้เลยนะคะ'); if (r) { r.stop(); return; }
      voice.stop(); r = new R(); r.lang = 'th-TH'; r.interimResults = true; let last = ''; b.classList.add('on'); $('#q').placeholder = 'กำลังฟังอยู่ค่ะ';
      r.onresult = (e) => { last = [...e.results].map((x) => x[0].transcript).join(''); $('#q').value = last; };
      r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') this.app.guide.say('ยังไม่ได้อนุญาตให้ใช้ไมโครโฟนค่ะ พิมพ์คุยกันได้เลย'); };
      r.onend = () => { r = null; b.classList.remove('on'); $('#q').placeholder = 'พิมพ์หรือพูดกับเรา'; $('#q').value = ''; if (last) this.app.guide.hear(last); }; try { r.start(); } catch { r = null; b.classList.remove('on'); }
    };
  }

  dialog(who, text, choices, sec, keep) {
    const d = $('#dlg'); d.hidden = false; $('#who').textContent = who; this.full = text; const p = $('#say'); clearInterval(this.tw); clearTimeout(this.dt); let i = 0; p.textContent = '';
    this.tw = setInterval(() => { i += 2; p.textContent = text.slice(0, i); if (i >= text.length) clearInterval(this.tw); }, 34);
    const c = $('#chs'); c.replaceChildren(...choices.map(([t, f]) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { sfx.tap(); this.closeDialog(); f(); }; return b; }));
    if (!keep && (!choices.length || this.app.mode === 'inspect')) this.dt = setTimeout(() => this.closeDialog(), sec * 1000 + (choices.length ? 9000 : 3500));
  }
  closeDialog() { $('#dlg').hidden = true; clearInterval(this.tw); clearTimeout(this.dt); voice.stop(); this.app.guide?.n.hush(); }
  hint(t, ms = 5000) { const h = $('#hint'); h.textContent = t; h.hidden = !t; clearTimeout(this.ht); if (t) this.ht = setTimeout(() => (h.hidden = true), ms); }

  card(c) {
    const el = $('#card'); if (!c) { el.hidden = true; return; } const d = c.d, f = d.fin; el.hidden = false;
    el.innerHTML = `<div><h1>${esc(d.name)}</h1><div class="sub">${sub(d)}</div><hr>${was(d) ? `<span class="was">${baht(d.was)}</span>` : ''}<div class="price">${price(d)}</div>${was(d) ? `<span class="off">ลด ${baht(d.was - d.price)} บาท</span>` : ''}<div class="chips">${d.specs.map((s) => `<span>${esc(s)}</span>`).join('')}</div></div>
      <div class="m">${d.price ? `<hr><div class="sub">ผ่อนเดือนละ</div><div class="price">${baht(f.pay)} <small>บาท</small></div><div class="fine">ดาวน์ 20% นาน 60 เดือน<br>ดอกเบี้ยคงที่ ${f.flat}% ต่อปี<br>เท่ากับลดต้นลดดอก ${f.eir.toFixed(2)}% ต่อปี</div><button class="ghost" data-k="fin">คำนวณผ่อน</button>` : ''}<button class="ghost" data-k="facts">ข้อมูลรถ</button></div>`;
    el.onclick = (v) => { const k = v.target.closest('button')?.dataset.k; if (k === 'fin') this.finance(c); if (k === 'facts') this.facts(d); };
  }
  enter(c) { const b = $('#enter'); b.hidden = !c; if (c) { b.textContent = `${c.d.hero ? 'เข้าไปดู' : c.d.flat ? (c.d.sample ? 'ดูตัวอย่างภาพ' : 'ดูภาพจริง') : 'ดูรอบคัน'} ${c.d.name}`; b.onclick = () => this.app.inspect(c); } }

  tabs(on, t, list = []) { const e = $('#tabs'); e.hidden = !on || list.length < 2; e.querySelectorAll('button').forEach((b) => { b.hidden = !list.includes(b.dataset.t); b.setAttribute('aria-selected', b.dataset.t === t); }); }

  dock() {
    const a = this.app, c = a.cur, e = $('#dock'); if (a.mode !== 'inspect' || !c) { e.hidden = true; return; } e.hidden = false; const B = [], add = (k, i, n, on) => B.push(`<button data-a="${k}" ${on === undefined ? '' : `aria-pressed="${!!on}"`}>${ic[i]}<span>${n}</span></button>`);
    if (a.pv.on) for (const b of a.pv.buttons()) add(...b);
    if (!c.d.hero && !a.pv.on) add('auto', 'spin', 'หมุนเอง', !!a.auto);
    if (c.d.hero && !a.pv.on) {
      const t = a.tab; if (t === 'int') { add('seatswap', 'swap', 'ย้ายที่นั่ง'); add('steer', 'steer', 'หมุนพวงมาลัย', c.get('steer') !== 0); add('seat', 'seat', 'เลื่อนเบาะ', c.get('seatR') > 0); }
      add('start', 'start', c.power ? 'ดับเครื่อง' : 'สตาร์ท', c.power); add('doors', 'door', 'ประตู', c.anyDoor); if (t !== 'int') { add('hood', 'hood', 'กระโปรงหน้า', c.get('hood')); add('rear', 'rear', c.d.rearName, c.get(c.d.rear)); add('flap', 'flap', c.d.flapName, c.get('flap')); } add('windows', 'win', 'กระจก', c.get('winFR')); add('lights', 'light', 'ไฟหน้า', c.lights); if (t !== 'int') { add('xray', 'xray', 'เอกซเรย์', c.x); add('lift', 'lift', 'ยกรถ', c.liftTo > 0); }
    }
    for (const k of c.d.colors || []) if (a.tab !== 'int' && !a.pv.on) B.push(`<button class="sw" data-c="${k}" aria-pressed="${c.color === k}" aria-label="สี${COLOR_TH[k]}" title="สี${COLOR_TH[k]}"><i style="background:${PAINT[k].color}"></i></button>`);
    add('facts', 'doc', 'ข้อมูลรถ'); B.push(`<button data-a="leave">${ic.out}<span>เดินต่อ</span></button>`); const x = e.scrollLeft; e.innerHTML = B.join(''); e.scrollLeft = x;
    e.onclick = (v) => { const b = v.target.closest('button'); if (!b) return; if (b.dataset.c) { c.setPaint(b.dataset.c); sfx.tap(); this.dock(); a.wake(3); } else a.act(b.dataset.a, c, true); };
  }

  // ---- hotspots
  spots(list) {
    for (const b of this.bb) { b.el.remove(); b.dot.remove(); b.line.remove(); } this.bb = [];
    for (const h of list) {
      const el = document.createElement('button'); el.className = 'bb' + (h.warn ? ' warn' : ''); el.innerHTML = `<span><b>${esc(h.t)}</b><small>${esc(h.s)}</small></span>`; const dot = document.createElement('button'); dot.className = 'dot'; dot.innerHTML = '<i></i>'; dot.setAttribute('aria-label', h.t); dot.tabIndex = -1;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'rgba(222,235,255,.9)'); line.setAttribute('stroke-width', '1.5');
      el.onclick = dot.onclick = () => this.app.focus(h); for (const e of [el, dot]) { e.style.opacity = 0; e.style.visibility = 'hidden'; } line.style.opacity = 0; this.svg.append(line); this.layer.append(dot, el); this.bb.push({ h, el, dot, line, o: 0, x: 0, y: 0, w: 0 });
    }
    this.sel = null;
  }
  select(h) { this.sel = h; for (const b of this.bb) { const on = b.h === h; b.el.classList.toggle('on', on); b.dot.classList.toggle('on', on); } }
  /** top edge of the dialogue and buttons, measured a few times a second */
  floorY() { if (!this.fy || (this.fn = (this.fn || 0) + 1) % 12 === 0) this.fy = $('#bottom').getBoundingClientRect().top - 8; return this.fy; }
  /** place bubbles: outside the car, left or right column, no overlaps */
  layout(points, W, H) {
    const vis = []; const sm = W <= 760, top = sm ? 168 : 122, bot = this.floorY(), L = sm ? 8 : 196, R = W - (sm ? 8 : this.panelOpen ? 330 : 24);
    this.bb.forEach((b, i) => { const p = points[i], on = p.on && p.x > 0 && p.x < W && p.y > top - 40 && p.y < bot + 50; b.on = on; if (!b.w) { b.w = b.el.offsetWidth; b.hh = b.el.offsetHeight; } b.px = p.x; b.py = p.y; if (on) vis.push(b); });
    const mid = vis.length ? vis.reduce((s, b) => s + b.px, 0) / vis.length : W / 2;
    for (const side of [-1, 1]) {
      const l = vis.filter((b) => (b.px < mid ? -1 : 1) === side).sort((a, b) => a.py - b.py), off = sm ? 22 : 62; let y = -1e9;
      for (const b of l) { b.tx = side < 0 ? Math.max(L, b.px - off - b.w) : Math.min(R - b.w, b.px + off); let ty = b.py - b.hh / 2 - (sm ? 30 : 46); ty = Math.max(ty, y + 8, top); b.ty = Math.min(ty, bot - b.hh); y = b.ty + b.hh; b.sd = side; }
    }
    for (const b of this.bb) {
      const k = b.fresh ? .22 : 1; if (b.on) { b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k; b.fresh = true; } else b.fresh = false; const o = b.on ? 1 : 0; if (b.o !== o) { b.o = o; for (const e of [b.el, b.dot]) { e.style.opacity = o; e.style.visibility = o ? 'visible' : 'hidden'; } b.line.style.opacity = o; } if (!o) continue;
      b.el.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px)`; b.dot.style.transform = `translate(${b.px.toFixed(1)}px,${b.py.toFixed(1)}px)`; const ex = b.sd < 0 ? b.x + b.w * .72 : b.x + b.w * .28, below = b.y + b.hh / 2 < b.py, ey = below ? b.y + b.hh : b.y, kx = ex + (b.px - ex) * .35; b.line.setAttribute('points', `${ex.toFixed(1)},${ey.toFixed(1)} ${kx.toFixed(1)},${(ey + (b.py - ey) * .55).toFixed(1)} ${b.px.toFixed(1)},${b.py.toFixed(1)}`); b.line.setAttribute('stroke', b.h === this.sel ? '#ffc75e' : 'rgba(222,235,255,.85)');
    }
  }

  detail(c, h) {
    const e = $('#detail'); this.panelOpen = !!h; document.body.classList.toggle('det', !!h); if (!h) { e.hidden = true; this.select(null); return; } this.select(h); e.hidden = false; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
    const lab = { lights: ['เปิดไฟหน้า', 'ปิดไฟหน้า'], flap: ['เปิดฝา', 'ปิดฝา'], rear: ['เปิด' + c.d.rearName, 'ปิด' + c.d.rearName], start: ['สตาร์ท', 'ดับเครื่อง'], steer: ['ลองหมุนพวงมาลัย', 'หมุนกลับ'], seat: ['เลื่อนเบาะถอย', 'เลื่อนเบาะกลับ'], xray: ['ดูแบบเอกซเรย์', 'ปิดเอกซเรย์'] }[h.act], st = h.act && this.app.state(h.act, c);
    e.innerHTML = `<button class="x" aria-label="ปิด">×</button><h2>${esc(h.t)}</h2>${h.pic ? `<button class="shotb" data-k="shot" aria-label="เปิดรูปใกล้"><img alt="" src="${esc(h.pic)}"></button>` : ''}<dl>${h.rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd class="${/^(ผ่าน|ไม่พบ|ปกติ)$/.test(b) ? 'ok' : h.warn && /ควร|ตัน|สึก|สนิม|เปลี่ยน/.test(b) ? 'wn' : ''}">${esc(b)}</dd></div>`).join('')}</dl><div class="row">${lab ? `<button class="gold" data-k="act">${lab[st ? 1 : 0]}</button>` : ''}${h.pic ? '<button class="gold" data-k="shot">ดูรูปใกล้</button>' : ''}<button class="${lab || h.pic ? 'ghost' : 'gold'}" data-k="zoom">ขยายดูใกล้ๆ</button></div>`;
    e.querySelector('.x').onclick = () => this.app.unfocus(); e.querySelector('[data-k=zoom]').onclick = () => this.app.zoom(h); e.querySelectorAll('[data-k=shot]').forEach((b) => (b.onclick = () => this.app.openShot(...h.shot))); const a = e.querySelector('[data-k=act]'); if (a) a.onclick = () => { this.app.act(h.act, c); a.textContent = lab[this.app.state(h.act, c) ? 1 : 0]; };
  }

  // ---- catalogue
  catalog(on, f = this.cf || 'all') {
    const e = $('#cat'); this.cf = f; e.hidden = !on; $('#mCat').setAttribute('aria-selected', on); $('#mWalk').setAttribute('aria-selected', !on); this.app.paused = on; if (!on) { this.app.wake(2); return; }
    const l = [...CARS].sort((a, b) => !!a.sample - !!b.sample).filter((c) => f === 'all' || (f === 'real' ? !c.sample : (f === 'new') === c.isNew));
    e.innerHTML = `<div class="ch"><h2>แคตตาล็อก</h2>${[['all', 'ทั้งหมด'], ['new', 'รถใหม่'], ['used', 'รถมือสอง'], ...(CARS.some((c) => !c.sample) && CARS.some((c) => c.sample) ? [['real', 'คันจริง']] : [])].map(([k, n]) => `<button class="ghost" data-f="${k}" aria-pressed="${k === f}">${n}</button>`).join('')}<button class="ghost" data-x>กลับไปเดินชมลาน</button></div><div class="cg">${l.length ? '' : '<p>ยังไม่มีรถในหมวดนี้</p>'}${l.map((c) => `<article class="panel cc"><img alt="${esc(c.name)}" loading="lazy" src="${esc(this.app.thumbs[c.id] || '')}"><div class="b"><h3>${esc(c.name)}<span class="tag ${c.hero || c.scan || c.flat ? 'h' : ''}">${kindOf(c)}</span></h3><div class="sub">${esc(c.kind)} · ${sub(c)}</div><div>${was(c) ? `<span class="was">${baht(c.was)}</span> ` : ''}<span class="price">${price(c)}</span></div>${c.price ? `<div>ผ่อนเดือนละ ${baht(c.fin.pay)} บาท</div><p class="fine">ดาวน์ 20% นาน 60 เดือน ดอกเบี้ยคงที่ ${c.fin.flat}% ต่อปี เท่ากับลดต้นลดดอก ${c.fin.eir.toFixed(2)}% ต่อปี</p>` : ''}<div class="two"><button class="ghost" data-i="${esc(c.id)}">ข้อมูลรถ</button>${c.scan || c.flat || c.shape ? `<button class="gold" data-g="${esc(c.id)}">พาไปดูคันนี้</button>` : ''}</div></div></article>`).join('')}</div>`;
    e.onclick = (v) => { const b = v.target.closest('button'); if (!b) return; if (b.dataset.f) this.catalog(true, b.dataset.f); else if (b.dataset.i) this.facts(CARS.find((c) => c.id === b.dataset.i)); else if (b.dataset.g) { this.catalog(false); this.app.goto(b.dataset.g); } else this.catalog(false); }; e.scrollTop = 0;
  }

  closeModal() { $('#modal').hidden = true; $('#modal').replaceChildren(); }
  modal(html) { const m = $('#modal'); m.innerHTML = `<div class="panel" role="dialog" aria-modal="true"><button class="x" aria-label="ปิด">×</button>${html}</div>`; m.hidden = false; m.querySelector('.x').onclick = () => this.closeModal(); return m; }
  /** everything known about one car, in one place: pictures, facts, inspection */
  facts(d) {
    if (!d) return; const n = (v) => v !== null && v !== undefined && v !== '' && v !== 0, P = d.pics || [], R = [['ปี', d.year], ['เลขไมล์', d.km ? baht(d.km) + ' กม.' : d.isNew ? 'รถใหม่' : ''], ['ประเภท', d.kind], ['สี', d.color], ['เชื้อเพลิง', d.fuel], ['เครื่องยนต์', d.engine], ['เกียร์', d.gear], ['ระบบขับเคลื่อน', d.drive], ['ที่นั่ง', d.seats ? d.seats + ' ที่นั่ง' : '']].filter((r) => n(r[1])), by = credit(d), show = this.app.mode !== 'inspect' && (d.scan || d.flat || d.shape), row = ([a, b, l]) => `<tr><td>${esc(a)}</td><td class="${l === 'warn' ? 'wn' : l === 'ok' ? 'ok' : ''}">${esc(b)}</td></tr>`;
    const m = this.modal(`<h2>${esc(d.name)}</h2><div class="sub">${sub(d)}</div>${P.length ? `<img class="big" id="fbig" src="./${esc(P[0].file)}" alt="${esc(P[0].title || d.name)}"><p class="fine" id="fcap"></p>${P.length > 1 ? `<div class="strip">${P.map((p, i) => `<button data-p="${i}" aria-label="รูปที่ ${i + 1}" aria-pressed="${!i}"><img loading="lazy" alt="" src="./${esc(p.file)}"></button>`).join('')}</div>` : ''}` : ''}<div class="price">${price(d)}</div><table>${R.map(row).join('')}</table>${d.checks?.length ? `<h3>ผลตรวจ</h3><table>${d.checks.map(row).join('')}</table>` : ''}<p class="fine">${[d.sample ? 'ข้อมูลตัวอย่าง ไม่ใช่รถขายจริง' : '', !d.scan && !d.flat && d.shape && !d.sample ? 'ตัวรถในลานเป็นโมเดลแทนรูปทรง ดูคันจริงจากรูปถ่าย' : '', lent(d), by].filter(Boolean).join('<br>')}</p><div class="two">${d.price ? '<button class="ghost" data-k="fin">คำนวณผ่อน</button>' : ''}${show ? '<button class="gold" data-k="go">พาไปดูคันนี้</button>' : ''}</div>`); m.firstElementChild.classList.add('wide');
    const pick = (i) => { const p = P[i]; if (!p) return; m.querySelector('#fbig').src = './' + p.file; m.querySelector('#fcap').textContent = [p.title, p.note].filter(Boolean).join(' · '); m.querySelectorAll('[data-p]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.p === i)); }; if (P.length) pick(0);
    m.firstElementChild.onclick = (v) => { const b = v.target.closest('button'); if (!b) return; if (b.dataset.p) pick(+b.dataset.p); if (b.dataset.k === 'fin') this.finance({ d }); if (b.dataset.k === 'go') { this.closeModal(); this.app.goto(d.id); } };
  }
  helpBox() {
    const t = this.app.touch; this.modal(`<h2>วิธีเดินชม</h2><ul>${(t ? ['แตะพื้นเพื่อเดินไปตรงนั้น หรือใช้วงกลมซ้ายล่าง', 'ลากนิ้วเพื่อหันมอง'] : ['กด W A S D หรือปุ่มลูกศรเพื่อเดิน กด Shift ค้างเพื่อเดินเร็ว', 'ลากเมาส์เพื่อหันมอง คลิกพื้นเพื่อเดินไปตรงนั้น', 'กด E เพื่อเข้าไปดูรถที่อยู่ใกล้ กด Esc เพื่อออก']).concat(['ในโหมดดูรถ ลากเพื่อหมุน เลื่อนล้อหรือถ่างนิ้วเพื่อซูม', 'กดที่ประตู ฝากระโปรง หรือฝาท้าย เพื่อเปิดปิดได้เลย', 'พิมพ์สั่งได้ เช่น เปิดประตู ดูใต้ท้องรถ งบไม่เกิน 6 แสน']).map((x) => `<li>${x}</li>`).join('')}</ul><p class="fine">${[...new Set(CARS.map(credit).filter(Boolean)), `เวอร์ชัน ${__VERSION__}`].join('<br>')}</p>`);
  }
  finance(c) {
    const d = c.d, r = d.isNew ? RATE.new : RATE.used, m = this.modal(`<h2>คำนวณผ่อน ${esc(d.name)}</h2><label>เงินดาวน์ <b id="fd"></b></label><input type="range" id="f1" min="0" max="50" step="5" value="20" aria-label="เงินดาวน์"><label>ผ่อนกี่เดือน <b id="fn"></b></label><input type="range" id="f2" min="12" max="84" step="12" value="60" aria-label="จำนวนเดือน"><div style="margin-top:12px">ผ่อนเดือนละ</div><div class="price" id="fp" style="font-size:36px"></div><table id="ft"></table><p class="fine">ตัวเลขตัวอย่าง ไม่ใช่ข้อเสนอสินเชื่อ ดอกเบี้ยจริงและการอนุมัติขึ้นกับธนาคาร</p>`);
    const up = () => { const p = +m.querySelector('#f1').value / 100, n = +m.querySelector('#f2').value, f = finance(d.price, p, n, r); m.querySelector('#fd').textContent = `${Math.round(p * 100)}% · ${baht(f.down)} บาท`; m.querySelector('#fn').textContent = n + ' เดือน'; m.querySelector('#fp').innerHTML = `${baht(f.pay)} <small>บาท</small>`; m.querySelector('#ft').innerHTML = [['ยอดจัด', baht(f.loan) + ' บาท'], ['ดอกเบี้ยคงที่', r + '% ต่อปี'], ['เท่ากับลดต้นลดดอก', f.eir.toFixed(2) + '% ต่อปี'], ['ดอกเบี้ยรวม', baht(f.interest) + ' บาท']].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join(''); };
    m.querySelector('#f1').oninput = m.querySelector('#f2').oninput = up; up();
  }
}
