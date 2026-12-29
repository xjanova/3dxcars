// Talks to the back office. Every change goes out one at a time, so two saves never trip over each other's version number.
const BASE = './api/admin/';
export class Fail extends Error { constructor(message, more = {}) { super(message); Object.assign(this, { status: 0, errors: {}, code: '' }, more); } }

async function call(method, path, body, { timeout = 30000 } = {}) {
  const form = body instanceof FormData, headers = { 'X-3DX': '1', Accept: 'application/json', ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }; let r;
  try { r = await fetch(BASE + path, { method, headers, body: form ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(timeout), cache: 'no-store' }); } catch (e) { throw new Fail(navigator.onLine === false ? 'ไม่มีอินเทอร์เน็ต ข้อมูลยังไม่ได้บันทึก' : e.name === 'TimeoutError' ? 'เซิร์ฟเวอร์ตอบช้าเกินไป ลองใหม่อีกครั้ง' : 'ต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง', { code: 'offline' }); }
  let j = null; if (/json/.test(r.headers.get('content-type') || '')) j = await r.json().catch(() => null); if (!r.ok || !j) throw new Fail(r.status === 422 && j?.errors ? Object.values(j.errors)[0][0] : j?.message && r.status !== 500 ? j.message : r.status === 413 ? 'ไฟล์ใหญ่เกินไป' : 'หลังบ้านยังไม่พร้อม ลองใหม่อีกครั้ง', { status: r.status, errors: Object.fromEntries(Object.entries(j?.errors || {}).map(([k, v]) => [k, v[0]])), code: j?.code || '' }); return j;
}

export const S = { cars: new Map(), disk: { used: 0, max: 1 }, shapes: null, logo: null };
let line = Promise.resolve(); const queue = (f) => { const p = line.then(f, f); line = p.catch(() => {}); return p; };
const fill = (f, facts) => { for (const k in facts) { const v = facts[k]; if (v === undefined) continue; if (Array.isArray(v)) v.forEach((x) => f.append(k + '[]', x)); else f.append(k, v === true ? '1' : v === false ? '0' : v ?? ''); } return f; };
const keep = (j) => { if (j.car) S.cars.set(j.car.key, j.car); return j.car; };
/** weak signal in a car park: try again twice before giving up */
async function stubborn(f) { for (let k = 0; ; k++) try { return await f(); } catch (e) { if (k > 1 || !(e.code === 'offline' || e.status === 429 || e.status >= 502)) throw e; await new Promise((r) => setTimeout(r, 1500 * (k + 1) ** 2)); } }

export const api = {
  async list() { const j = await call('GET', 'cars'); S.cars = new Map(j.cars.map((c) => [c.key, c])); S.disk = j.disk; S.logo = j.logo || null; return j.cars; },
  one: async (key) => keep(await call('GET', 'cars/' + key)),
  create: (facts) => queue(async () => keep(await call('POST', 'cars', facts))),
  save: (key, facts) => queue(async () => keep(await call('PUT', 'cars/' + key, { ...facts, version: S.cars.get(key).version }))),
  remove: (key) => queue(async () => keep(await call('DELETE', 'cars/' + key))),
  restore: (key) => queue(async () => keep(await call('POST', `cars/${key}/restore`))),
  history: async (key) => (await call('GET', `cars/${key}/history`)).history,
  back: (id) => queue(async () => keep(await call('POST', `revisions/${id}/restore`))),
  photo: (key, blob, facts) => queue(() => stubborn(async () => { const f = new FormData(); f.append('file', blob, 'photo.jpg'); fill(f, facts); return keep(await call('POST', `cars/${key}/photos`, f, { timeout: 90000 })); })),
  /** a new picture goes together with the file it was made from, so an edit of an older one is refused */
  editPhoto: (id, facts, blob) => queue(async () => { const f = fill(new FormData(), facts); if (blob) f.append('file', blob, 'photo.jpg'); return keep(await call('POST', 'photos/' + id, f, { timeout: 90000 })); }),
  dropPhoto: (id) => queue(async () => keep(await call('DELETE', 'photos/' + id))),
  undropPhoto: (id) => queue(async () => keep(await call('POST', `photos/${id}/restore`))),
  scan: (key, form) => queue(async () => keep(await call('POST', `cars/${key}/scan`, form, { timeout: 120000 }))),
  order: (key, ids, sides) => queue(async () => keep(await call('POST', `cars/${key}/order`, { ids, ...(sides && { sides }) }))),
  places: (key, places) => queue(async () => keep(await call('POST', `cars/${key}/places`, { places }))),
  dropScan: (id) => queue(async () => keep(await call('DELETE', 'scans/' + id))),
  packs: async () => (await call('GET', 'packs')).packs,
  importPack: (id) => queue(async () => keep(await call('POST', 'packs/' + encodeURIComponent(id)))),
  setLogo: async (blob) => { const f = new FormData(); f.append('file', blob, 'logo.png'); S.logo = (await call('POST', 'logo', f, { timeout: 60000 })).logo; },
  dropLogo: async () => { S.logo = (await call('DELETE', 'logo')).logo; },
  shapes: async (again) => (S.shapes && !again ? S.shapes : (S.shapes = (await call('GET', 'shapes')).shapes)),
  addShape: async (form) => { const { shape } = await call('POST', 'shapes', form, { timeout: 60000 }); S.shapes = null; return shape; },
  dropShape: async (id) => (S.shapes = (await call('DELETE', 'shapes/' + id)).shapes),
  undropShape: async (id) => (S.shapes = (await call('POST', `shapes/${id}/restore`)).shapes),
};
