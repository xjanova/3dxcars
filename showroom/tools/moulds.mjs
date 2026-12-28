// Writes public/moulds/<type>.3dx: the smooth outside of our six car models. Cars without a model of their own are bent out of these.
// Run again after changing the models:  node tools/moulds.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';
import { toSkin, packSkin } from '../src/scan/shape.js';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'public/moulds'), DARK = [.03, .03, .035], LIGHT = [.82, .82, .82], TONE = { paint: LIGHT, plate: LIGHT, led: LIGHT, chrome: [.7, .7, .7], alu: [.6, .6, .6], machined: [.65, .65, .65], disc: [.4, .4, .4], gunmetal: [.3, .3, .3], mirror: [.5, .5, .55], lens: [.45, .45, .48], beam: [.6, .6, .6], tail: [.5, .03, .03], tailLens: [.45, .03, .03], amber: [.7, .3, .03] };
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }); fs.mkdirSync(out, { recursive: true });
for (const name of ['s7', 'trek', 'x5', 'city', 'gt', 'van']) {
  const doc = await io.read(path.join(root, 'public/models', name + '.glb')), P = [], I = [], C = [], w = [], wheels = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue; const id = /^wheel/i.test(node.getName()) ? wheels.push([1e9, 1e9, 1e9, -1e9, -1e9, -1e9]) : 0, m = node.getWorldMatrix();
    for (const pr of mesh.listPrimitives()) { const a = pr.getAttribute('POSITION'), ix = pr.getIndices(), at = P.length / 3, v = [], c = TONE[pr.getMaterial()?.getName()] || DARK; for (let k = 0; k < a.getCount(); k++) { a.getElement(k, v); const q = [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]); P.push(...q); C.push(...c); w.push(id); if (id) q.forEach((x, r) => { const b = wheels[id - 1]; b[r] = Math.min(b[r], x); b[r + 3] = Math.max(b[r + 3], x); }); } for (let k = 0; k < ix.getCount(); k++) I.push(at + ix.getScalar(k)); }
  }
  const s = await toSkin({ p: new Float32Array(P), i: new Uint32Array(I), c: new Float32Array(C), w: Uint8Array.from(w), wheels: wheels.map((b) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, (b[3] - b[0]) / 2]) }, { most: 34000 }), f = Buffer.from(await (await packSkin(s)).arrayBuffer());
  fs.writeFileSync(path.join(out, name + '.3dx'), f); console.log(name, I.length / 3, '->', s.i.length / 3, 'triangles, light', s.lod.length / 3, 'wheels', wheels.length, Math.round(f.length / 1024), 'KB');
}
