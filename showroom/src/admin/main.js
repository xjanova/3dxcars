// The back office: list of cars, search, bin, model library. One car opens in car.js.
import { $, esc, ic, toast, sheet } from './dom.js';
import { api, S } from './api.js';
import { baht } from '../data.js';
import { score, todo, shapeOf } from './advice.js';
import { Editor, STATUS } from './car.js';
import { library } from './online.js';

const root = $('#app'), F = { q: '', s: 'all', sort: 'new' }; let ed = null;
const go = (h) => { if (location.hash === h) route(); else location.hash = h; };
const nameOf = (c) => [c.brand, c.model].filter(Boolean).join(' ') || 'รถยังไม่ตั้งชื่อ';
const nice = (c) => { const v = (c.scan_views || []).filter((x) => c.photo_ids.includes(x.photo)).sort((a, b) => Math.abs(a.deg - 38) - Math.abs(b.deg - 38))[0]; return v && Math.abs(v.deg - 38) < 30 ? c.photos[c.photo_ids.indexOf(v.photo)] : null; };
const cover = (c) => { const role = (...l) => c.photos.find((x) => l.includes(x.role)), p = c.photos.find((x) => x.cover) || role('a45', 'a30') || role('a315', 'a330') || nice(c) || c.photos.find((x) => x.section === 'around') || (c.shape || c.spin?.closed ? null : c.photos[0]); return p ? './' + p.file : c.spin?.closed ? './' + c.spin.closed.base + c.spin.closed.files[Math.round(c.spin.closed.n / 8)] : ''; };
const ago = (t) => { const m = (Date.now() - new Date(t)) / 6e4; return m < 2 ? 'เมื่อครู่' : m < 60 ? `${Math.round(m)} นาทีที่แล้ว` : m < 1440 ? `${Math.round(m / 60)} ชั่วโมงที่แล้ว` : m < 43200 ? `${Math.round(m / 1440)} วันที่แล้ว` : new Date(t).toLocaleDateString('th-TH', { dateStyle: 'medium' }); };

function list() {
  const all = [...S.cars.values()].filter((c) => !c.deleted), live = all.filter((c) => c.status === 'available' || c.status === 'reserved'), bin = [...S.cars.values()].filter((c) => c.deleted), n = (s) => all.filter((c) => c.status === s).length, words = F.q.toLowerCase().split(/\s+/).filter(Boolean);
  const l = all.filter((c) => (F.s === 'all' || c.status === F.s) && words.every((w) => [c.brand, c.model, c.year, c.kind, c.color, c.fuel, ...c.tags].join(' ').toLowerCase().includes(w))).sort((a, b) => (F.sort === 'low' ? (a.price || 1e12) - (b.price || 1e12) : F.sort === 'high' ? (b.price || 0) - (a.price || 0) : new Date(b.updated) - new Date(a.updated)));
  root.innerHTML = `<header class="top"><a class="logo" href="./">3DxCars</a><b class="tag2">หลังบ้าน</b><a class="ghost" href="./">${ic.lot}<span>ดูลาน</span></a></header>
  <main class="list"><p class="open">${ic.warn}<span>ตอนนี้ยังไม่ใช้รหัสผ่าน ใครเปิดหน้านี้ได้ก็แก้ข้อมูลรถได้</span></p>
    <div class="stats"><div><b>${live.length}</b><span>คันบนเว็บ</span></div><div><b>${all.filter((c) => c.slot).length}<small>/9</small></b><span>แท่นที่ใช้</span></div><div><b>${baht(live.reduce((a, c) => a + (c.price || 0), 0) / 1e6 * 100) / 100}<small> ล้าน</small></b><span>มูลค่ารวม</span></div><div><b>${all.filter((c) => c.status !== 'sold' && !c.sample && (score(c) < 80 || (c.photos.length && !c.faces_checked))).length}</b><span>คันที่ต้องทำต่อ</span></div></div>
    <button class="gold big full" data-new>${ic.plus}<span>เพิ่มรถ</span></button>
    <div class="find"><input type="search" placeholder="ค้นยี่ห้อ รุ่น ปี สี" aria-label="ค้นรถ" value="${esc(F.q)}"><select aria-label="เรียงตาม"><option value="new">แก้ล่าสุด</option><option value="low">ราคาต่ำก่อน</option><option value="high">ราคาสูงก่อน</option></select></div>
    <div class="ch2">${[['all', `ทั้งหมด ${all.length}`], ...Object.entries(STATUS).map(([k, t]) => [k, `${t} ${n(k)}`])].map(([k, t]) => `<button data-s="${k}" aria-pressed="${F.s === k}">${t}</button>`).join('')}</div>
    <div class="cars">${l.map((c) => { const img = cover(c), next = todo(c).find((t) => !t.ok), p = score(c); return `<a class="ccard" href="#/car/${c.key}">${img ? `<img loading="lazy" alt="" src="${esc(img)}">` : `<div class="noimg"><img alt="" src="./img/shape-${shapeOf(c.kind) || c.shape || 's7'}.svg"></div>`}<div><h3>${esc(nameOf(c))}</h3><small>${c.isNew ? 'รถใหม่' : 'มือสอง'}${c.year ? ' ปี ' + c.year : ''}${c.slot ? ` · แท่น ${c.slot}` : ''}${c.sample ? ' · ข้อมูลตัวอย่าง' : ''}</small><b class="price">${c.price ? baht(c.price) + ' <small>บาท</small>' : '<small>ยังไม่ใส่ราคา</small>'}</b><span class="st ${c.status}">${STATUS[c.status]}</span><em>${c.photos.length && !c.faces_checked && !c.sample ? 'รอตรวจป้ายทะเบียนในรูป' : p >= 100 || c.status === 'sold' || !next ? `แก้${ago(c.updated)}` : `ครบ ${p}% · ${next.t}`}</em></div></a>`; }).join('') || `<p class="none">${all.length ? 'ไม่พบรถที่ค้น' : 'ยังไม่มีรถ กดเพิ่มรถ แล้วเริ่มถ่ายจากมือถือได้เลย'}</p>`}</div>
    <div class="row more"><button class="ghost" data-lib>${ic.cube}<span>คลังโครงรถตรงรุ่น</span></button><button class="ghost" data-packs>${ic.film}<span>นำเข้าชุดภาพ 360</span></button><button class="ghost" data-bin>${ic.bin}<span>ถังขยะ ${bin.length}</span></button></div>
    <p class="fine">พื้นที่เก็บรูปใช้ไป ${(S.disk.used / 1048576).toFixed(0)} จาก ${(S.disk.max / 1048576).toFixed(0)} MB · เวอร์ชัน ${__VERSION__}</p></main>`;
  $('select', root).value = F.sort; $('select', root).onchange = (e) => { F.sort = e.target.value; list(); }; const q = $('input[type=search]', root); q.oninput = () => { F.q = q.value; clearTimeout(q.t); q.t = setTimeout(() => { list(); const e = $('input[type=search]', root); e.focus(); e.setSelectionRange(F.q.length, F.q.length); }, 250); };
  $('[data-new]', root).onclick = () => go('#/car/new/photo'); root.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { F.s = b.dataset.s; list(); })); $('[data-lib]', root).onclick = library; $('[data-bin]', root).onclick = () => trash(bin); $('[data-packs]', root).onclick = packs;
}
function trash(l) { sheet(`<h2>ถังขยะ</h2><div class="sl">${l.map((c) => `<div class="srow"><span><b>${esc(nameOf(c))}${c.year ? ' ' + c.year : ''}</b><small>${c.price ? baht(c.price) + ' บาท' : ''}</small></span><button class="ghost" data-r="${c.key}">นำกลับมา</button></div>`).join('') || '<p>ถังขยะว่าง</p>'}</div>`, (b, close) => { b.addEventListener('click', async (e) => { const r = e.target.closest('[data-r]'); if (!r) return; r.disabled = true; try { await api.restore(+r.dataset.r); close(); go(`#/car/${r.dataset.r}/lot`); toast('นำกลับมาเป็นร่างแล้ว'); } catch (x) { r.disabled = false; toast(x.message, { bad: true }); } }); }); }
async function packs() {
  let l; try { l = await api.packs(); } catch (e) { toast(e.message, { bad: true }); return; }
  sheet(`<h2>นำเข้าชุดภาพ 360</h2><p class="fine">สำหรับรถที่ถ่ายด้วยกล้อง 360 และเตรียมไฟล์ด้วยหน้า add.html บนคอมพิวเตอร์</p><div class="sl">${l.map((p) => `<div class="srow"><span><b>${esc(p.name.trim() || 'ไม่มีชื่อ')}</b><small>${esc(p.id)}</small></span><button class="gold" data-i="${esc(p.id)}">นำเข้า</button></div>`).join('') || '<p>ไม่มีชุดภาพรอนำเข้า</p>'}</div>`, (b, close) => { b.addEventListener('click', async (e) => { const i = e.target.closest('[data-i]'); if (!i) return; i.disabled = true; try { const c = await api.importPack(i.dataset.i); close(); go(`#/car/${c.key}/info`); } catch (x) { i.disabled = false; toast(x.message, { bad: true }); } }); });
}

async function route() {
  const [, a, key, step] = location.hash.split('/'); ed?.leave(); ed = null; $('#over').replaceChildren(); scrollTo(0, 0);
  if (a === 'car') { const id = key === 'new' ? null : +key; if (id && !S.cars.has(id)) try { await api.one(id); } catch { go('#/'); return; } if (id && S.cars.get(id).deleted) { toast('รถคันนี้อยู่ในถังขยะ', { bad: true }); go('#/'); return; } ed = new Editor(root, id, step, go); return; }
  list(); api.list().then(() => { if (!ed && !$('#over').childElementCount && document.activeElement?.type !== 'search') list(); }).catch((e) => toast(e.message, { bad: true }));
}
async function boot() {
  try { await api.list(); } catch (e) { root.innerHTML = `<div class="down"><h1>หลังบ้านยังไม่พร้อม</h1><p>${esc(e.message)}</p><button class="gold">ลองอีกครั้ง</button><a class="ghost" href="./">กลับไปที่ลาน</a></div>`; $('button', root).onclick = () => { root.innerHTML = '<p class="wait">กำลังเปิดหลังบ้าน</p>'; boot(); }; return; }
  addEventListener('hashchange', route); route();
}
boot();
