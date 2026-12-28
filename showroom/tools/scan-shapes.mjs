// Writes src/scan/shapes.json: rough blocks of our six car models, used as the first guess of what a car looks like from each side.
// Run again after changing the models:  node tools/scan-shapes.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';
import { matrix, raster, signed, carve, surface, bounds, overlap } from '../src/scan/geo.js';

const root = path.resolve(import.meta.dirname, '..'); await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
export async function model(name) {
  const doc = await io.read(path.join(root, 'public/models', name + '.glb')), P = [], I = []; for (const node of doc.getRoot().listNodes()) { const mesh = node.getMesh(); if (!mesh) continue; const m = node.getWorldMatrix(); for (const pr of mesh.listPrimitives()) { const a = pr.getAttribute('POSITION'), ix = pr.getIndices(), at = P.length / 3, v = []; for (let k = 0; k < a.getCount(); k++) { a.getElement(k, v); P.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]); } for (let k = 0; k < ix.getCount(); k++) I.push(at + ix.getScalar(k)); } } return { p: new Float32Array(P), i: new Uint32Array(I) };
}
/** Photographs the model from 48 sides and carves the block, so holes, loose parts and interiors do not matter. */
function toBlock(mesh, res, pad = .12) {
  const b = bounds(mesh), box = [b[0] - pad, -.09, b[2] - pad, b[3] + pad, b[4] + pad, b[5] + pad], W = 320, H = 200, views = []; for (const h of [1.2, 40]) for (let k = 0; k < 24; k++) { const c = { a: k / 24 * Math.PI * 2, d: 100, h, yaw: 0, pitch: Math.atan2(h - .7, 100), f: 15, asp: H / W }, M = matrix(c); views.push({ M, sd: signed(raster(M, mesh, W, H, new Uint8Array(W * H)), W, H), W, H, f: c.f }); }
  return { box: box.map((v) => +v.toFixed(3)), res, F: carve(views, box, res) };
}
export const RES = [48, 18, 20];
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const out = {}; for (const name of ['s7', 'trek', 'x5', 'city', 'gt', 'van']) {
    const mesh = await model(fs.existsSync(path.join(root, 'public/models', name + '_lod.glb')) ? name + '_lod' : name), b = bounds(mesh), { box, F } = toBlock(mesh, RES), bits = new Uint8Array(F.length); let top = 0; for (let k = 0; k < F.length; k++) bits[k] = Math.max(0, Math.min(255, Math.round(128 + F[k] * 400))); for (const v of bits) top = Math.max(top, v);
    const s = surface(F, box, RES), c = { a: .7, d: 5.4, h: 1.5, yaw: 0, pitch: .12, f: .75, asp: .75 }; out[name] = { box, f: Buffer.from(bits).toString('base64') };
    console.log(name, 'length', (b[3] - b[0]).toFixed(2), 'height', b[4].toFixed(2), 'width', (b[5] - b[2]).toFixed(2), 'triangles', s.i.length / 3, 'agreement', overlap(raster(matrix(c), mesh, 256, 192, new Uint8Array(256 * 192)), raster(matrix(c), s, 256, 192, new Uint8Array(256 * 192))).toFixed(3));
  }
  fs.writeFileSync(path.join(root, 'src/scan/shapes.json'), JSON.stringify({ res: RES, ...out })); console.log(fs.statSync(path.join(root, 'src/scan/shapes.json')).size, 'bytes');
}
