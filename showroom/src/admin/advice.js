// What the back office knows about selling cars: choices, warnings, suggestions. No prices are guessed; every number comes from what was typed.
import { baht } from '../data.js';

export const KINDS = [['เก๋ง 4 ประตู', 's7', ['เก๋ง', 'ซีดาน']], ['แฮตช์แบ็ก 5 ประตู', 'city', ['แฮตช์แบ็ก', 'รถเล็ก', 'รถในเมือง']], ['เอสยูวี', 'x5', ['เอสยูวี', 'suv', 'ครอบครัว']], ['กระบะ', 'trek', ['กระบะ', 'ขนของ']], ['รถตู้ / MPV', 'van', ['รถตู้', 'mpv', 'ครอบครัว', '7 ที่นั่ง']], ['คูเป้ / สปอร์ต', 'gt', ['สปอร์ต', 'คูเป้']]];
export const shapeOf = (kind) => KINDS.find((k) => k[0] === kind)?.[1] || '';
export const FUEL = ['เบนซิน', 'ดีเซล', 'ไฮบริด', 'ปลั๊กอินไฮบริด', 'ไฟฟ้า', 'เบนซิน + LPG', 'เบนซิน + CNG'], GEAR = ['อัตโนมัติ', 'ธรรมดา', 'CVT'], DRIVE = ['ขับหน้า', 'ขับหลัง', 'ขับสี่'];
export const COLORS = [['ขาว', '#f2f2f2', 'white'], ['เงิน', '#b9bec6', 'silver'], ['เทา', '#6d737c', 'silver'], ['ดำ', '#17181b', 'black'], ['แดง', '#b01822', 'red'], ['น้ำเงิน', '#1c3468', 'navy'], ['ฟ้า', '#6fa9d8', 'sky'], ['น้ำตาล', '#6b4a33', 'bronze'], ['ทอง', '#c2a366', 'gold'], ['เขียว', '#2f5d46', ''], ['เหลือง', '#e4b62a', ''], ['ส้ม', '#d2691e', '']];
/** What to park in front of: one plain colour far from that of the car, so the outline is easy to find. Shiny paint mirrors what is around it, so a light car is better off with grey than with a green that shows in its doors. */
export function backdrop(color) {
  const c = color || '', is = (...l) => l.some((x) => c.includes(x)); if (!c) return ['ฉากสีเดียว เช่น ขาวหรือเขียว', 'เลือกสีที่ต่างจากสีรถ รถสีอ่อนใช้เขียวหรือเทา รถสีเข้มใช้ขาว'];
  if (is('ขาว', 'เงิน', 'ครีม', 'บรอนซ์', 'ทอง')) return ['ฉากเขียวหรือเทา', `รถสี${c}บนฉากขาวจะแยกขอบยาก`]; if (is('เขียว')) return ['ฉากขาว', 'รถสีเขียวอย่าใช้ฉากเขียว']; return ['ฉากขาวหรือเขียว', `ต่างจากรถสี${c} ชัดทั้งสองแบบ`];
}
export const paintOf = (color) => COLORS.find((c) => (color || '').includes(c[0]))?.[2] || '';
export const BRANDS = {
  TOYOTA: 'Yaris,Yaris Ativ,Yaris Cross,Vios,Corolla Altis,Corolla Cross,Camry,C-HR,Fortuner,Hilux Revo,Hilux Vigo,Innova,Veloz,Sienta,Alphard,Commuter', HONDA: 'City,City Hatchback,Jazz,Civic,Accord,HR-V,CR-V,BR-V,WR-V,Mobilio', ISUZU: 'D-Max,MU-X,MU-7', MITSUBISHI: 'Triton,Pajero Sport,Xpander,Xpander Cross,Mirage,Attrage', NISSAN: 'Almera,March,Note,Kicks,Navara,Terra,X-Trail,Sylphy,Leaf', MAZDA: 'Mazda2,Mazda3,CX-3,CX-30,CX-5,CX-8,BT-50', FORD: 'Ranger,Ranger Raptor,Everest,Fiesta,Focus', SUZUKI: 'Swift,Ciaz,Celerio,Ertiga,XL7,Carry', MG: 'MG3,MG4,MG5,ZS,ZS EV,HS,EP,Extender,Maxus 9', BYD: 'Atto 3,Dolphin,Seal,Sealion 6,Sealion 7,M6', GWM: 'Haval H6,Haval Jolion,Ora Good Cat,Tank 300,Tank 500', NETA: 'V,V-II,X', GAC: 'Aion Y Plus,Aion ES,Hyptec HT', CHANGAN: 'Deepal S07,Deepal L07,Lumin', CHEVROLET: 'Colorado,Trailblazer,Captiva,Cruze,Sonic', HYUNDAI: 'H-1,Staria,Creta,Stargazer,Ioniq 5', KIA: 'Carnival,Sorento,EV9', SUBARU: 'XV,Forester,Outback,BRZ', 'MERCEDES-BENZ': 'A-Class,C-Class,E-Class,S-Class,CLA,GLA,GLC,GLE', BMW: 'Series 1,Series 3,Series 5,X1,X3,X5,iX3', AUDI: 'A3,A4,A5,Q3,Q5,TT', VOLVO: 'XC40,XC60,XC90,S60,EX30', LEXUS: 'ES,IS,NX,RX,UX', MINI: 'Cooper,Countryman,Clubman', PORSCHE: '911,Cayenne,Macan,Panamera,Taycan', TESLA: 'Model 3,Model Y', PEUGEOT: '2008,3008,5008',
};
const BODY = {
  'เอสยูวี': 'yaris cross|corolla cross|c-hr|fortuner|hr-v|cr-v|br-v|wr-v|mu-x|mu-7|pajero sport|kicks|terra|x-trail|cx-3|cx-30|cx-5|cx-8|everest|zs|zs ev|hs|atto 3|sealion 6|sealion 7|haval h6|haval jolion|tank 300|tank 500|x|aion y plus|hyptec ht|deepal s07|trailblazer|captiva|creta|ioniq 5|sorento|ev9|xv|forester|gla|glc|gle|x1|x3|x5|ix3|q3|q5|xc40|xc60|xc90|ex30|nx|rx|ux|countryman|cayenne|macan|model y|2008|3008|5008',
  'กระบะ': 'hilux revo|hilux vigo|d-max|triton|navara|bt-50|ranger|ranger raptor|extender|colorado', 'รถตู้ / MPV': 'innova|veloz|sienta|alphard|commuter|mobilio|xpander|xpander cross|ertiga|xl7|maxus 9|m6|h-1|staria|stargazer|carnival',
  'แฮตช์แบ็ก 5 ประตู': 'yaris|city hatchback|jazz|mirage|march|note|leaf|swift|celerio|mg3|mg4|dolphin|ora good cat|v|v-ii|lumin|cooper|clubman|series 1', 'เก๋ง 4 ประตู': 'yaris ativ|vios|corolla altis|camry|city|accord|attrage|almera|sylphy|ciaz|mg5|seal|deepal l07|aion es|cruze|c-class|e-class|s-class|cla|series 3|series 5|a4|s60|es|is|panamera|taycan|model 3', 'คูเป้ / สปอร์ต': 'brz|911|tt|a5',
}, words = (s) => (s || '').toLowerCase().replace(/[^a-z0-9ก-๙]+/g, ' ').trim(), flat = (s) => (s || '').toLowerCase().replace(/[^a-z0-9ก-๙]+/g, ''), MODEL = new Map(Object.entries(BODY).flatMap(([k, l]) => l.split('|').map((m) => [flat(m), k])));
/** Body of a model we know, else of the word somebody typed. Models sold in more than one body (Civic, Mazda2) are left out: then somebody taps a picture once. */
export function kindOf(c) {
  const typed = flat(c.kind), word = () => (typed && KINDS.find((k) => flat(k[0]) === typed || k[2].some((t) => t !== 'ครอบครัว' && flat(t) === typed))?.[0]) || '', b = words(c.brand), m = words(c.model).replace(new RegExp(`^${b.replace(/[^a-z0-9ก-๙ ]/g, '')} `), ''); if (!m) return word();
  const own = Object.keys(BRANDS).find((x) => words(x) === b), mine = own ? BRANDS[own].split(',') : [], hit = mine.map(words).filter((x) => flat(x) === flat(m) || m.startsWith(x + ' ')).sort((x, y) => y.length - x.length)[0]; return (hit && MODEL.get(flat(hit))) || word();
}
const PLATE = { cc: /(\d[.,]\d)\s*(?:ลิตร|l|L|เทอร์โบ|vtec|VTEC)?/ };

/** Things worth a second look. Never blocks saving. */
export function doubts(c, now = new Date().getFullYear()) {
  const w = {}, age = c.year ? Math.max(1, now - c.year) : 0;
  if (c.price && c.price < 30000) w.price = `ราคา ${baht(c.price)} บาท ต่ำผิดปกติ พิมพ์ครบทุกหลักหรือยัง`; if (c.price && c.was && c.was <= c.price) w.was = 'ราคาก่อนลดต้องสูงกว่าราคาขาย'; else if (c.price && c.was && c.was > c.price * 1.7) w.was = `ลดถึง ${Math.round((1 - c.price / c.was) * 100)}% ตรวจตัวเลขอีกครั้ง`;
  if (!c.isNew && c.km != null && age) { const y = c.km / age; if (y > 60000) w.km = `เฉลี่ยปีละ ${baht(y)} กม. สูงมาก พิมพ์เกินหลักหรือเปล่า`; else if (c.km < 1000 && age > 1) w.km = 'ไมล์น้อยมากสำหรับอายุรถ ถ่ายหน้าปัดยืนยันไว้ด้วย'; else if (y < 6000 && age > 3) w.km = `เฉลี่ยปีละ ${baht(y)} กม. น้อยกว่าทั่วไป ลูกค้ามักถาม เตรียมสมุดเข้าศูนย์ไว้`; }
  if (c.isNew && c.km > 500) w.km = 'รถใหม่แต่ไมล์เกิน 500 กม. ถ้าเป็นรถทดลองขับให้บอกในคำแนะนำรถ'; if (c.year && c.year > now + 1) w.year = 'ปีรถเกินปีหน้า'; if (c.year > 2400) w.year = 'ใส่เป็นปี ค.ศ. เช่น 2021'; return w;
}

export function specIdeas(c) {
  const l = [], cc = c.engine?.match(PLATE.cc)?.[1]; if (c.km != null && !c.isNew) l.push(`ไมล์ ${baht(c.km)} กม.`); if (c.gear) l.push(c.gear === 'CVT' ? 'เกียร์ CVT' : 'เกียร์' + c.gear); if (cc) l.push(`เครื่อง ${cc.replace(',', '.')} ลิตร`); if (c.fuel) l.push(c.fuel === 'ไฟฟ้า' ? 'รถไฟฟ้า' : 'เครื่อง' + c.fuel); if (c.drive === 'ขับสี่') l.push('ขับเคลื่อนสี่ล้อ'); if (c.seats) l.push(`${c.seats} ที่นั่ง`); if (c.color) l.push('สี' + c.color.replace(/^สี/, '')); if (c.isNew) l.push('รถใหม่ป้ายแดง'); return [...new Set(l)].filter((x) => !(c.specs || []).includes(x));
}
/** Common selling points. A person has to tap one: the page never claims anything by itself. */
export const CLAIMS = ['มือเดียว', 'เข้าศูนย์ตลอด', 'มีกุญแจสำรอง', 'กล้องถอยหลัง', 'เบาะหนัง', 'ล้อแม็กเดิม', 'จอสัมผัส', 'หลังคาซันรูฟ', 'ครูซคอนโทรล', 'ฟรีดาวน์'];
export const CHECKS = [['เล่มทะเบียน', 'ตัวจริง พร้อมโอน'], ['ประวัติชนหนัก', 'ไม่พบ'], ['ประวัติน้ำท่วม', 'ไม่พบ'], ['เครื่องยนต์', 'ปกติ'], ['เกียร์', 'ปกติ'], ['แอร์', 'เย็นปกติ'], ['ยาง', 'เหลือประมาณ 70%'], ['สีตัวถัง', 'สีเดิมรอบคัน'], ['แบตเตอรี่', 'ปกติ'], ['ช่วงล่าง', 'ปกติ']];

export function pitch(c) {
  const a = [`${c.brand || ''} ${c.model || ''}`.trim() + (c.year ? ` ปี ${c.year}` : '')], b = []; if (c.isNew) b.push('รถใหม่'); else if (c.km != null) b.push(`วิ่งมา ${baht(c.km)} กิโลเมตร`); if (c.gear) b.push(c.gear === 'CVT' ? 'เกียร์ CVT' : 'เกียร์' + c.gear); if (c.fuel) b.push(c.fuel === 'ไฟฟ้า' ? 'ไฟฟ้าล้วน' : 'เครื่อง' + c.fuel); a.push(b.join(' ')); const s = (c.specs || []).filter((x) => !/ไมล์|เกียร์|เครื่อง|^สี/.test(x)).slice(0, 2); if (s.length) a.push('จุดเด่นคือ' + s.join('และ')); if (c.was > c.price) a.push(`ตอนนี้ลดอยู่ ${baht(c.was - c.price)} บาท`); return a.filter(Boolean).join(' ') + 'ค่ะ';
}
export const tagIdeas = (c) => [...new Set([...(KINDS.find((k) => k[0] === c.kind)?.[2] || []), ...(c.fuel ? [c.fuel] : []), ...(c.seats >= 7 ? ['7 ที่นั่ง', 'ครอบครัว'] : [])])].slice(0, 10);

const lap = (c) => c.photos.filter((p) => p.section === 'around').length, has = (c, s) => c.photos.filter((p) => p.section === s).length;
/** What is still missing, most useful first: [points, done, what to do, step] */
export function todo(c) {
  return [
    [10, c.brand && c.model, 'ใส่ยี่ห้อและรุ่น', 'info'], [12, c.price, 'ใส่ราคาขาย', 'info'], [18, lap(c) >= 8 || (c.scan && !c.scan.borrowed?.length) || (c.spin.closed && !lap(c)), 'ถ่ายรอบคันอย่างน้อย 8 มุม', 'photo'], [14, c.scan || c.interactive, 'สร้างรถ 3 มิติจากรูป', 'photo'], [6, c.isNew || c.year, 'ใส่ปีรถ', 'info'], [6, c.isNew || c.km != null, 'ใส่เลขไมล์', 'info'],
    [8, has(c, 'cabin') >= 3 || c.interactive || c.inside.length, 'ถ่ายภายใน 3 รูป', 'photo'], [5, c.gear && c.fuel, 'เลือกเกียร์และเชื้อเพลิง', 'info'], [4, c.color, 'เลือกสีรถ', 'info'], [5, c.specs.length >= 3, 'เลือกจุดเด่น 3 ข้อ', 'sell'], [5, c.pitch, 'เขียนคำแนะนำรถ', 'sell'], [7, c.isNew || c.checks.length >= 3 || has(c, 'marks') || c.interactive, 'บอกผลตรวจหรือตำหนิ', 'sell'],
  ].map(([p, ok, t, step]) => ({ p, ok: !!ok, t, step }));
}
export const score = (c) => todo(c).reduce((a, x) => a + (x.ok ? x.p : 0), 0);
