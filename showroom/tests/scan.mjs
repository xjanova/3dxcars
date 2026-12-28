// npm test                         everything
// node tests/scan.mjs exact        one case: exact | alike | busy
// Photographs one of our own cars with a shaky phone, then lets the scanner find it again. Here the true answer is known, so the result can be measured. No browser, a minute or two each.
import fs from 'node:fs';
import { solve } from '../src/scan/build.js';
import { unpackSkin } from '../src/scan/shape.js';
import { draw, shadow } from '../src/scan/align.js';
import { matrix, bounds, normals } from '../src/scan/geo.js';

const at = (f) => new URL(f, import.meta.url), W = 512, H = 384, S = 2, shapes = JSON.parse(fs.readFileSync(at('../src/scan/shapes.json')));
const mould = async (n) => { const f = fs.readFileSync(at(`../public/moulds/${n}.3dx`)); return unpackSkin(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)); };
const rand = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647 - .5;

/** a walk around the car in eight steps, nothing about it exact */
const walk = (R, asp) => [...Array(8)].map((_, i) => ({ a: i * Math.PI / 4 + R() * .24, d: 5 + R() * .7, h: 1.5 + R() * .2, yaw: R() * .08, pitch: .16 + R() * .05, roll: R() * .05, f: .76, asp }));

/** what the phone sees: the car in its colours, shaded, its shade on the floor, and either a plain backdrop or a street full of things */
function photo(car, n, cam, R, busy) {
  const w = W * S, h = H * S, { T } = draw(matrix(cam), car.p, car.i, w, h), big = new Float32Array(w * h * 3), hor = h * (.5 - Math.tan(cam.pitch) * cam.f * w / h * .7), sun = [.35, .85, .4], junk = busy && [...Array(70)].map(() => ({ x: (R() + .5) * w, y: hor + (R() - .3) * h * .5, w: (.02 + (R() + .5) * .13) * w, h: (.03 + (R() + .5) * .25) * h, c: [0, 1, 2].map(() => 128 + R() * 230) }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, t = T[k], o = k * 3; if (t >= 0) { const I = [0, 1, 2].map((q) => car.i[t + q] * 3), l = Math.abs(sun.reduce((s, v, c) => s + v * (n[I[0] + c] + n[I[1] + c] + n[I[2] + c]) / 3, 0)); for (let c = 0; c < 3; c++) big[o + c] = (car.c[I[0] + c] + car.c[I[1] + c] + car.c[I[2] + c]) / 3 * 255 * (.45 + .6 * l); continue; }
    let c = y < hor ? [64, 168, 100] : [188, 189, 192]; if (busy) { c = y < hor ? [150, 170, 190] : (x + y * 3) % 90 < 45 ? [150, 146, 140] : [104, 100, 96]; for (const j of junk) if (x > j.x && x < j.x + j.w && y > j.y && y < j.y + j.h) c = j.c; }
    let up = 0; for (let q = 4; q <= 32 && !up; q += 4) if (y >= q && T[k - q * w] >= 0) up = q; const s = up && y > hor ? .45 + up / 32 * .5 : 1; for (let q = 0; q < 3; q++) big[o + q] = c[q] * s;
  }
  const px = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { for (let c = 0; c < 3; c++) { let s = 0; for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) s += big[((y * S + v) * w + x * S + u) * 3 + c]; px[(y * W + x) * 4 + c] = s / S / S + R() * 5; } px[(y * W + x) * 4 + 3] = 255; } return px;
}
const same = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return i / u; };

async function run(name, { real, start, exact, busy, look }) {
  const t = Date.now(), R = rand(11), car = await real(), skin = await start(), n = normals(car), cams = walk(R, H / W), r = solve(cams.map((c) => ({ px: photo(car, n, c, R, busy), W, H })), shapes, skin, { exact, first: 0 }), v = r.views.filter((x) => x.twin === undefined);
  const fit = v.map((x, i) => same(shadow(x.cam, r.body, 256, 192), shadow(cams[i], car, 256, 192))), b = bounds(car), z = [r.size[4] / (r.size[3] - r.size[0]) / (b[4] / (b[3] - b[0])), (r.size[5] - r.size[2]) / (r.size[3] - r.size[0]) / ((b[5] - b[2]) / (b[3] - b[0]))], bad = look({ fit, v, z });
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${name}  ${((Date.now() - t) / 1000).toFixed(0)} s  car on car ${fit.map((x) => x.toFixed(2)).join(' ')}  height x${z[0].toFixed(3)}  width x${z[1].toFixed(3)}  left out ${v.filter((x) => x.off).length}  busy ${v.filter((x) => x.busy).length}`); bad.forEach((x) => console.log('       ' + x)); return !bad.length;
}

const all = {
  // the very same model from the net
  exact: () => run('exact', { real: () => mould('s7'), start: () => mould('s7'), exact: true, look: ({ fit, v }) => [Math.min(...fit) < .93 && 'a picture is not in its place', v.some((x) => x.off) && 'a good picture was left out'].filter(Boolean) }),
  // no such model: our SUV is bent into one that is lower, narrower and has another roof
  alike: () => run('alike', { real: async () => { const m = await mould('x5'), top = bounds(m)[4], p = m.p.slice(); for (let k = 0; k < p.length; k += 3) { const y = p[k + 1] / top; p[k + 1] *= 1 - .07 * y; p[k + 2] *= .95; p[k] += y > .6 ? -.12 * (y - .6) / .4 : 0; } return { ...m, p }; }, start: () => mould('x5'), look: ({ fit, v, z }) => [Math.min(...fit) < .90 && 'a picture is not in its place', v.some((x) => x.off) && 'a good picture was left out', z.some((x) => Math.abs(x - 1) > .05) && 'the shape is off by more than 5 %'].filter(Boolean) }),
  // the same in a street full of things: it may fail, but it must say so
  busy: () => run('busy ', { real: async () => { const m = await mould('x5'), p = m.p.slice(); for (let k = 0; k < p.length; k += 3) { p[k + 1] *= .94; p[k + 2] *= .95; } return { ...m, p }; }, start: () => mould('x5'), busy: true, look: ({ fit, v }) => fit.map((x, i) => x < .72 && !v[i].off && !v[i].busy && `picture ${i} is wrong and nobody says so`).filter(Boolean) }),
};
const want = process.argv.slice(2), odd = want.filter((x) => !all[x]); if (odd.length) { console.log('unknown: ' + odd.join(' ')); process.exit(2); }
let good = true; for (const n of want.length ? want : Object.keys(all)) good = await all[n]() && good; process.exit(good ? 0 : 1);
