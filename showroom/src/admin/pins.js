// Flaws at their real place on the car, and close pictures at their real place in a wide one.
import { $, $$, esc, ic, sheet, pick, ready, toast } from './dom.js';
import { spotName } from '../scan/side.js';
import { apply } from '../photo/place.js';
import { around } from './near.js';

export const FLAWS = ['รอยขูด', 'รอยบุบ', 'สีถลอก', 'สีไม่เท่ากัน', 'สนิม', 'รอยร้าว', 'ล้อครูด', 'แตกหัก'];
/** Name it, then photograph it. @returns { title, note, blobs } or undefined */
export function flawSheet(pin, size) {
  const where = spotName(pin.slice(0, 3), pin.slice(3), size), wheel = where.startsWith('ล้อ'); let kind = '', typed = false, blobs = []; return sheet(`<h2>ตำหนิที่${where}</h2><p>เลือกว่าเป็นอะไร แล้วถ่ายใกล้ๆ ถ่ายได้ถึง 3 ระยะ ลูกค้าซูมแล้วจะเห็นรูปใกล้ต่อทันที</p><div class="ch2" data-kinds>${FLAWS.filter((f) => wheel || f !== 'ล้อครูด').map((f) => `<button data-f1="${f}" aria-pressed="false">${f}</button>`).join('')}</div>
    <label class="f"><span>ชื่อที่ลูกค้าเห็น</span><input data-t maxlength="60" placeholder="เช่น รอยขูด${where}"></label><label class="f"><span>ขนาดหรือรายละเอียด</span><input data-n maxlength="200" placeholder="เช่น ยาว 5 ซม. ขัดออกได้"></label><div class="shots" data-shots></div>
    <div class="row"><button class="gold" data-cam>${ic.cam}<span>ถ่ายรูปใกล้</span></button><button class="ghost" data-pics>${ic.pics}<span>เลือกรูป</span></button></div><button class="gold big" data-ok hidden>บันทึกตำหนิ</button>`, (b, close) => {
    const t = $('[data-t]', b), urls = [], show = () => { $('[data-shots]', b).innerHTML = urls.map((u, i) => `<button data-del="${i}" aria-label="เอารูปนี้ออก"><img alt="" src="${u}"><i>×</i></button>`).join(''); $('[data-ok]', b).hidden = !blobs.length; $('[data-cam] span', b).textContent = blobs.length ? 'ถ่ายใกล้ขึ้นอีก' : 'ถ่ายรูปใกล้'; $('[data-cam]', b).className = blobs.length ? 'ghost' : 'gold'; $('[data-cam]', b).hidden = $('[data-pics]', b).hidden = blobs.length > 2; };
    t.oninput = () => (typed = !!t.value.trim()); const add = async (camera) => { for (const f of (await pick({ camera, many: !camera })).slice(0, 3 - blobs.length)) try { const r = await ready(f); blobs.push(r.blob); urls.push(URL.createObjectURL(r.blob)); } catch (e) { toast(e.message, { bad: true }); } show(); };
    b.addEventListener('click', (e) => { const f = e.target.closest('[data-f1]'); if (f) { kind = f.dataset.f1; $$('[data-f1]', b).forEach((x) => x.setAttribute('aria-pressed', x === f)); if (!typed) t.value = (kind === 'ล้อครูด' ? where + 'ครูด' : kind + where); } if (e.target.closest('[data-cam]')) add(true); if (e.target.closest('[data-pics]')) add(false); const d = e.target.closest('[data-del]'); if (d) { const i = +d.dataset.del; URL.revokeObjectURL(urls[i]); urls.splice(i, 1); blobs.splice(i, 1); show(); } if (e.target.closest('[data-ok]')) { urls.forEach((u) => URL.revokeObjectURL(u)); close({ title: t.value.trim() || 'รอยตำหนิ' + where, note: $('[data-n]', b).value.trim(), blobs }); } });
  });
}

/** outline of the pictures that sit in this one */
export const outlines = (list, p) => { const l = list.filter((x) => x.in === p.file && x.at?.length === 6); return l.length ? `<svg class="inl" viewBox="0 0 1 1" preserveAspectRatio="none">${l.map((x) => `<polygon data-in="${x.id}" points="${[[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => apply(x.at, u, v).map((q) => q.toFixed(4)).join(',')).join(' ')}"/>`).join('')}</svg>` : ''; };
/** Where in a wider picture is this one? Tap it. @returns { parent, at }, { parent: null } or undefined */
export function placeSheet(p, wides) {
  let k = Math.max(0, wides.findIndex((w) => w.file === p.in)), at = wides[k].file === p.in ? p.at : null; return sheet(`<h2>รูปใกล้นี้อยู่ตรงไหน</h2><div class="near2"><img alt="รูปใกล้" src="./${esc(p.file)}"><p>แตะตรงจุดเดียวกันในรูปกว้าง ลูกค้าซูมรูปกว้างตรงนั้นแล้วจะเห็นรูปใกล้นี้ต่อ</p></div><div class="pic one" data-w><img alt="รูปกว้าง"><svg class="inl" viewBox="0 0 1 1" preserveAspectRatio="none"></svg></div><div class="row end">${wides.length > 1 ? '<button class="ghost" data-other>รูปกว้างอื่น</button>' : ''}<button class="ghost" data-none>ไม่อยู่ในรูปไหน</button><button class="gold" data-ok>ใช้ตรงนี้</button></div>`, (b, close) => {
    const box = $('[data-w]', b), show = () => { const w = wides[k]; $('img', box).src = './' + w.file; box.style.cssText = `aspect-ratio:${w.w}/${w.h};--r:${w.w / w.h};cursor:crosshair`; $('svg', box).innerHTML = at ? `<polygon points="${[[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => apply(at, u, v).map((q) => q.toFixed(4)).join(',')).join(' ')}"/>` : ''; $('[data-ok]', b).disabled = !at; }; show();
    box.onclick = (e) => { const r = box.getBoundingClientRect(); at = around(wides[k], p, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); show(); }; b.addEventListener('click', (e) => { if (e.target.closest('[data-other]')) { k = (k + 1) % wides.length; at = wides[k].file === p.in ? p.at : null; show(); } if (e.target.closest('[data-none]')) close({ parent: null }); if (e.target.closest('[data-ok]')) close({ parent: wides[k].id, at }); });
  }, { wide: true });
}
