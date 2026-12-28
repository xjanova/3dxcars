// Small helpers shared by the back office screens.
export const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ic = {
  plus: I('<path d="M12 5v14M5 12h14"/>'), back: I('<path d="M14.500 5.500L8 12l6.500 6.500"/>'), next: I('<path d="M9.500 5.500L16 12l-6.500 6.500"/>'), cam: I('<path d="M4 8h3.500l1.500-2.500h6L16.500 8H20v11H4zM12 16.500a3.300 3.300 0 100-6.600 3.300 3.300 0 000 6.600"/>'), pics: I('<path d="M7 4h13v13H7zM4 8v12h12M7 14l4-4 3 3 2-2 4 4"/>'), film: I('<path d="M4 6h11v12H4zM15 10l5-3v10l-5-3"/>'), cube: I('<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>'), blur: I('<path d="M4 7h16v10H4zM8 10.500v.01M12 10.500v.01M16 10.500v.01M8 13.500v.01M12 13.500v.01M16 13.500v.01"/>'), bin: I('<path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7M10.500 10.500v6M13.500 10.500v6"/>'), find: I('<circle cx="11" cy="11" r="6"/><path d="M15.500 15.500L20 20"/>'), star: I('<path d="M12 4l2.500 5.200 5.500.8-4 4 1 5.700L12 17l-5 2.700 1-5.700-4-4 5.500-.8z"/>'), ok: I('<path d="M5 12.500l4.500 4.500L19 7.500"/>'), warn: I('<path d="M12 4l9 16H3zM12 10v4.500M12 17.200v.01"/>'), tip: I('<path d="M9 17h6M10 20h4M8 14c-1.500-1.200-2.500-2.800-2.500-4.700a6.500 6.500 0 0113 0c0 1.900-1 3.500-2.500 4.700z"/>'), clock: I('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'), again: I('<path d="M20 12a8 8 0 11-2.500-5.800M20 3.500v4h-4"/>'), lot: I('<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/><path d="M8.500 13.500h7l-1.200-3h-4.600z"/>'),
};
let tt; export function toast(text, { bad, act } = {}) { const e = $('#toast'); clearTimeout(tt); e.className = bad ? 'bad' : ''; e.textContent = text; if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { e.hidden = true; act[1](); }; e.append(b); } e.hidden = false; tt = setTimeout(() => (e.hidden = true), bad ? 7000 : act ? 8000 : 2600); }

/** A sheet over the page. Resolves with what close() was given. */
export function sheet(html, ready, { wide, lock } = {}) {
  return new Promise((ok) => {
    const back = document.createElement('div'), was = document.activeElement; back.className = 'sheet' + (wide ? ' wide' : ''); back.innerHTML = `<div class="panel" role="dialog" aria-modal="true" tabindex="-1">${lock ? '' : '<button class="x" aria-label="ปิด" data-close>×</button>'}${html}</div>`; const box = back.firstChild; let gone = false;
    const close = (v) => { if (gone) return; gone = true; removeEventListener('keydown', key, true); back.remove(); was?.focus?.(); ok(v); }, key = (e) => { if (e.key === 'Escape' && !lock && back === $('#over').lastElementChild) { e.stopPropagation(); close(); } }; addEventListener('keydown', key, true);
    back.addEventListener('click', (e) => { if (!lock && (e.target === back || e.target.closest('[data-close]'))) close(); }); $('#over').append(back); box.focus({ preventScroll: true }); ready?.(box, close);
  });
}
export const ask = (title, text, yes, { no = 'ยกเลิก', bad } = {}) => sheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="ghost" data-close>${esc(no)}</button><button class="${bad ? 'red' : 'gold'}" data-y>${esc(yes)}</button></div>`, (b, close) => { $('[data-y]', b).onclick = () => close(true); });
/** Phone camera or gallery through the phone's own app: works on every phone, with or without https. */
export const pick = ({ accept = 'image/*', camera, many } = {}) => new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; if (camera) i.capture = 'environment'; i.multiple = !!many; i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click(); });

const jpeg = (c, q = .88) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/jpeg', q));
/** Any photo from a phone, upright and no larger than needed. ratio = width/height to cut to, from the middle. */
export async function ready(file, { side = 2048, ratio } = {}) {
  let b; try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น'); }
  let w = b.width, h = b.height; if (ratio) { if (w / h > ratio) w = h * ratio; else h = w / ratio; } const k = Math.min(1, side / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, (b.width - w) / 2, (b.height - h) / 2, w, h, 0, 0, c.width, c.height); b.close(); return { blob: await jpeg(c), w: c.width, h: c.height };
}
export { jpeg };
