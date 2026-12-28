// Names for the sides of a car. 0 = front, 90 = the car's right, clockwise from above.
export const SIDES = { 0: 'หน้ารถตรงๆ', 45: 'หน้าเฉียงขวา', 90: 'ข้างขวา', 135: 'ท้ายเฉียงขวา', 180: 'ท้ายรถตรงๆ', 225: 'ท้ายเฉียงซ้าย', 270: 'ข้างซ้าย', 315: 'หน้าเฉียงซ้าย' };
export const near45 = (deg) => (Math.round((((deg % 360) + 360) % 360) / 45) % 8) * 45;
/** Side of the car seen at a bearing. */
export const sideOf = (deg) => SIDES[near45(deg)];
/** "ข้างซ้าย และ หน้าเฉียงซ้าย" for a list of bearings */
export const sidesOf = (l) => { const n = [...new Set((l || []).map(near45))].sort((a, b) => a - b).map((d) => SIDES[d]); return n.length > 1 ? n.slice(0, -1).join(' ') + ' และ' + n[n.length - 1] : n[0] || ''; };

/** What people call this part of a car. p = place in metres (x front, y up, z right), n = the way it faces, size = [length, height, width]. */
export function spotName([x, y, z], [nx, ny], [L, H]) {
  const s = z > 0 ? 'ขวา' : 'ซ้าย', u = x / L, v = y / H; if (ny > .62) return u > .2 ? 'ฝากระโปรงหน้า' : v > .82 ? 'หลังคา' : u < -.3 ? 'ฝาท้าย' : u > .02 ? 'กระจกหน้า' : 'กระจกหลัง';
  if (nx > .62 && u > .2) return v < .5 ? 'กันชนหน้า' : u > .3 ? 'หน้ารถ' : 'กระจกหน้า'; if (nx < -.62 && u < -.2) return v < .42 ? 'กันชนหลัง' : v > .66 ? 'กระจกหลัง' : 'ฝาท้าย';
  if (v < .44 && Math.abs(Math.abs(u) - .29) < .075) return (u > 0 ? 'ล้อหน้า' : 'ล้อหลัง') + s; if (v < .17) return 'ชายล่าง' + s; if (v > .64) return 'กระจกข้าง' + s; if (u > .4) return 'มุมกันชนหน้า' + s; if (u < -.4) return 'มุมกันชนหลัง' + s; return (u > .19 ? 'แก้มหน้า' : u > 0 ? 'ประตูหน้า' : u > -.2 ? 'ประตูหลัง' : 'แก้มหลัง') + s;
}
