// A gallery hands over its pictures in any order. The scanner needs them the way somebody walked around the car.
const HEAD = 1 << 18;

/** When the shutter went, as a number that sorts, or 0. Reads the EXIF block of a JPEG or HEIC, nothing else of it. */
export async function taken(file) {
  let b; try { b = new DataView(await file.slice(0, HEAD).arrayBuffer()); } catch { return 0; } const n = b.byteLength;
  for (let i = 0; i < n - 20; i++) {
    if (b.getUint32(i) !== 0x45786966 || b.getUint16(i + 4) !== 0) continue; const o = i + 6, le = b.getUint16(o) === 0x4949; if (!le && b.getUint16(o) !== 0x4d4d) continue;
    try {
      const u16 = (p) => b.getUint16(o + p, le), u32 = (p) => b.getUint32(o + p, le), find = (dir, tag) => { for (let k = 0, c = Math.min(u16(dir), 200); k < c; k++) if (u16(dir + 2 + k * 12) === tag) return dir + 2 + k * 12; return 0; }, text = (e) => { if (!e) return ''; const c = Math.min(u32(e + 4), 32), at = c > 4 ? u32(e + 8) : e + 8; let s = ''; for (let k = 0; k < c; k++) { const v = b.getUint8(o + at + k); if (!v) break; s += String.fromCharCode(v); } return s; };
      const sub = find(u32(4), 0x8769); if (!sub) return 0; const dir = u32(sub + 8), m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text(find(dir, 0x9003))); if (!m || +m[1] < 1990) return 0;
      return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) + Math.round(+('0.' + (text(find(dir, 0x9291)).match(/^\d+/)?.[0] || 0)) * 1000);
    } catch { return 0; } // a broken block tells nothing
  }
  return 0;
}

/**
 * Pictures in the order they were taken. The camera's own clock knows best; then running numbers in the names (IMG_0012, LINE_ALBUM_…_3);
 * the date of the file comes last, because sending or saving a picture changes it.
 */
export async function walk(files) {
  const l = await Promise.all([...files].map(async (f, i) => ({ f, i, t: await taken(f), name: f.name || '' }))), num = (x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }), kind = (s) => s.replace(/\d+/g, '#').toLowerCase();
  const clock = l.every((x) => x.t) && new Set(l.map((x) => x.t)).size > l.length / 2, named = new Set(l.map((x) => x.name)).size === l.length && l.every((x) => /\d/.test(x.name) && kind(x.name) === kind(l[0].name));
  return l.sort((x, y) => (clock && x.t - y.t) || (named || clock ? num(x, y) : x.f.lastModified - y.f.lastModified || num(x, y)) || x.i - y.i).map((x) => x.f);
}
