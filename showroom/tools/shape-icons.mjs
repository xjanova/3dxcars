// Side outlines of the six body types as small drawings for the back office: node tools/shape-icons.mjs
import fs from 'node:fs'; import path from 'node:path';
import { template, matrix, raster } from '../src/scan/fit.js';
const root = path.resolve(import.meta.dirname, '..'), shapes = JSON.parse(fs.readFileSync(path.join(root, 'src/scan/shapes.json'))), W = 240, H = 100;
for (const n of ['s7', 'trek', 'x5', 'city', 'gt', 'van']) {
  const m = raster(matrix({ a: Math.PI / 2, d: 100, h: .8, yaw: 0, pitch: 0, f: 17, asp: H / W }), template(shapes, n), W, H, new Uint8Array(W * H)), top = [], low = [];
  for (let x = 0; x < W; x += 2) { let a = -1, b = -1; for (let y = 0; y < H; y++) if (m[y * W + x]) { if (a < 0) a = y; b = y + 1; } if (a >= 0) { top.push([x, a]); low.push([x, b]); } }
  const soft = (l) => l.map((p, i) => [p[0], +((l[Math.max(0, i - 1)][1] + p[1] * 2 + l[Math.min(l.length - 1, i + 1)][1]) / 4).toFixed(1)]), d = 'M' + [...soft(top), ...soft(low).reverse()].map((p) => p.join(' ')).join('L') + 'Z';
  fs.writeFileSync(path.join(root, `public/img/shape-${n}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><path d="${d}" fill="#cfc5f5" fill-opacity=".28" stroke="#f1e9ff" stroke-width="2.5" stroke-linejoin="round"/></svg>`);
}
