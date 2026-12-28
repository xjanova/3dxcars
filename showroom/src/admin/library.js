// Which shape in our own library belongs to this car? One shape serves every car of that model, so a wrong hit would spoil many: when in doubt there is none, and a person picks it by hand.
const plain = (s) => (s || '').toLowerCase().replace(/[^a-z0-9ก-๙]+/g, ''), words = (s) => (s || '').toLowerCase().split(/[^a-z0-9ก-๙.]+/).filter(Boolean);
// words behind the name that say nothing about the body: engine, gearbox, trim. "City Hatchback", "Yaris Cross" or "2 Sports" are other cars.
const TRIM = /^([a-z]|\d(\.\d)?[a-z]{0,4}|\d{3,4}cc|[24]x[24]|awd|fwd|cvt|dct|at|mt|auto|manual|turbo|diesel|hybrid|hev|phev|ehev|ev|rs|el|es|ex|sv|sx|xl|xlt|gls|glx|premium|luxury|standard|std|limited|elegance|exclusive|plus|top|edition|minorchange|mc|เทอร์โบ|ไฮบริด|ดีเซล|เบนซิน|ออโต้|ตัวท็อป|ไมเนอร์เชนจ์)$/;
const named = (car, shape) => { const m = plain(shape), w = words(car); if (!m) return false; if (plain(car) === m) return true; for (let k = 1; k < w.length; k++) if (plain(w.slice(0, k).join('')) === m) return w.slice(k).every((x) => TRIM.test(x)); return false; };
/** "2019-2023", "2019-" (still made), or one year of which nobody wrote down how long it was made: then a few years around it */
const made = (years, y) => { const l = (years || '').match(/\d{4}/g)?.map(Number); if (!l || !y) return true; const [a, b] = l; return b ? y >= a && y <= b : /[-–]\s*$/.test(years) ? y >= a : y >= a - 2 && y <= a + 6; };

/** @returns the library entry to use without asking, or null */
export function inLibrary(car, shapes) {
  const b = plain(car.brand); if (!b || !plain(car.model)) return null;
  return shapes.filter((s) => plain(s.brand) === b && named(car.model, s.model) && made(s.years, car.year)).sort((p, q) => plain(q.model).length - plain(p.model).length || (made(q.years, car.year) && q.years ? 1 : 0) - (p.years ? 1 : 0))[0] || null;
}
