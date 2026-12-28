// What stands on the lot. The database answers first; if it cannot, the last good copy does; if there is none, the built-in sample cars.
import { CARS, SLOTS, RATE, finance } from './data.js';
import { entry, loadFilmed, VIEW } from './photo/filmed.js';

const BODY = ['s7', 'trek', 'x5', 'city', 'gt', 'van'], obj = (v) => v && typeof v === 'object';
const read = async (u, ms) => { const r = await fetch(u, { cache: 'no-cache', signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(u + ' ' + r.status); const j = await r.json(); if (j?.v !== 1 || !Array.isArray(j.cars)) throw new Error(u); return j.cars; };

/** One car from the database in the words the lot uses. */
export function carOf(c) {
  if (!obj(c) || !c.id || !(c.brand || c.model)) throw new Error('car'); const shape = BODY.includes(c.shape) ? c.shape : '', hero = !!c.interactive && !c.scan && (shape === 's7' || shape === 'trek'), pics = Array.isArray(c.photos) ? c.photos : [], of = (...s) => pics.filter((p) => s.includes(p.section)), path = (s) => s && { ...s, base: '', pre: '', atlas: s.base + s.atlas, files: s.files.map((f) => s.base + f) };
  const spin = { closed: path(c.spin?.closed), open: path(c.spin?.open) }, scan = c.scan || null, flat = !scan && !hero && !!spin.closed, inside = hero ? [] : c.inside || [];
  const shots = hero ? { bay: [], under: [], cabin: [], marks: of('marks'), pics: pics.filter((p) => p.section !== 'marks') } : { bay: of('bay'), under: of('under'), marks: of('marks'), cabin: of('cabin'), pics: flat ? of('other') : of('around', 'other') };
  const any = flat || inside.length || Object.keys(VIEW).some((k) => shots[k].length), cover = pics.find((p) => p.cover) || of('around')[1] || of('around')[0] || pics[0];
  const p = any ? { id: c.id, sample: c.sample, brand: c.brand, model: c.model, year: c.year, km: c.km || 0, kind: c.kind, isNew: c.isNew, price: c.price || 0, was: c.was || 0, color: c.color || '', specs: c.specs, pitch: c.pitch, thumb: cover?.file || (flat ? spin.closed.files[Math.round(spin.closed.n / 8)] : ''), spin: flat ? spin : {}, inside, shots } : null;
  const at = c.slot ? SLOTS[c.slot - 1] ?? null : null, d = p ? entry(p, at, './') : { tabs: ['ext'], hot: [], id: c.id, brand: c.brand, model: c.model, name: `${c.brand} ${c.model}`.trim(), isNew: c.isNew, year: c.year, km: c.km || 0, kind: c.kind || 'รถยนต์', price: c.price || 0, was: c.was > c.price ? c.was : 0, at, specs: c.specs, pitch: c.pitch, fin: finance(c.price || 0, .2, 60, c.isNew ? RATE.new : RATE.used), cond: (c.isNew ? 'รถใหม่' : 'มือสอง') + (c.year ? ' ปี ' + c.year : '') };
  if (hero) { d.tabs = ['ext', 'int', 'bay', 'under', ...d.tabs.filter((t) => t === 'marks' || t === 'pics')]; d.hot = [...c.spots, ...d.hot]; }
  if (scan) d.hot.unshift(...shots.marks.flatMap((m, i) => (Array.isArray(m.pin) && m.pin.length === 6 ? [pinned(m, i)] : [])));
  if (!flat) d.specs = c.specs; d.pitch ||= `${d.name} ${d.cond}${d.km ? ` วิ่งมา ${d.km.toLocaleString('en-US')} กิโลเมตร` : ''}ค่ะ`;
  const plain = (s) => String(s || '').toLowerCase().trim(); return Object.assign(d, SHAPE[shape] && hero ? SHAPE[shape] : {}, { hero, flat, scan, shape, paint: c.paint || 'silver', colors: hero || (!scan && !flat) ? c.colors || [] : [], tags: [...new Set([...(c.tags || []), c.kind, c.fuel].map(plain))].filter((t) => t.length > 1 && t !== 'อื่นๆ'), sample: !!c.sample, held: c.status === 'reserved', color: c.color || '', fuel: c.fuel, gear: c.gear, drive: c.drive, seats: c.seats, engine: c.engine, checks: c.checks || [], pics, thumb: cover ? './' + cover.file : flat ? './' + p.thumb : '' });
}
/** a flaw somebody pointed at on the 3D car: its place, its words, its close picture */
const pinned = (m, i) => { const t = m.title || 'รอยตำหนิ', s = m.note || ''; return { id: 'pin' + i, tab: 'ext', p: m.pin.slice(0, 3), n: m.pin.slice(3), t, s: s.length > 26 ? s.slice(0, 25).trim() + '…' : s || 'แตะดูรูปใกล้', say: `ตรงนี้มี${t} ${s}`.trim() + ' ค่ะ กดดูรูปใกล้ได้เลย', rows: [...(s ? [['รายละเอียด', s]] : []), ['ที่มา', 'พนักงานถ่ายจากคันจริง']], warn: true, shot: ['marks', i], pic: './' + m.file }; };
/** where people sit and what opens belongs to the 3D model, not to the car for sale */
const SHAPE = Object.fromEntries(CARS.filter((c) => c.hero).map((c) => [c.id, { eye: c.eye, door: c.door, bay: c.bay, flapName: c.flapName, rearName: c.rearName, rear: c.rear, seat: c.seat }]));

/** Fills CARS. Never blocks the lot. @returns 'live', 'copy' or 'sample' */
export async function loadLot() {
  for (const [name, url, ms] of [['live', './api/lot', 7000], ['copy', './media/lot.json', 7000]]) try {
    const l = (await read(url, ms)).map((c) => { try { return carOf(c); } catch (e) { console.warn('car skipped', c?.id, e); return null; } }).filter(Boolean); CARS.splice(0, CARS.length, ...l); return name;
  } catch (e) { console.warn('lot', e.message); }
  for (const c of CARS) Object.assign(c, { shape: c.id, sample: true, checks: [], pics: [], tabs: c.hero ? ['ext', 'int', 'bay', 'under'] : ['ext'] }); await loadFilmed(); return 'sample';
}
/** Everything worth opening first: cars with doors that open, then real ones, then show models. */
export const best = (l = CARS) => l.filter((c) => c.at !== null).sort((a, b) => rank(b) - rank(a)); const rank = (c) => (c.held ? -4 : 0) + (c.scan ? 3 : c.flat ? 2.5 : c.hero ? 2 : 0) + (c.sample ? 0 : 1);
