// Raw GLB -> small GLB: simplify with normals kept, quantize, meshopt-compress.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { reorder, quantize, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import fs from 'node:fs';
import path from 'node:path';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true;
const dir = path.join(import.meta.dirname, '../public/models'), raw = path.join(import.meta.dirname, 'raw'); // raw files stay out of the web build
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

/** Error budget in metres per material: glossy surfaces stay tight, fabric can move more. */
const LOOSE = /carpet|bedliner|dark|under|rubber|seal|cast|iron/;
const TIGHT = /paint|chrome|glass|lens|led|tail|black/;

export async function optimize(src, dst, k = 1, drop = null) {
  const doc = await io.read(path.join(raw, src));
  doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
  let before = 0, after = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const mat = p.getMaterial().getName();
    if (drop && drop.test(mat)) { mesh.removePrimitive(p); continue; }
    const pos = p.getAttribute('POSITION').getArray(), nor = p.getAttribute('NORMAL').getArray(), col = p.getAttribute('COLOR_0')?.getArray();
    const idx = new Uint32Array(p.getIndices().getArray()), n = pos.length / 3;
    before += idx.length / 3;
    if (idx.length < 90) { after += idx.length / 3; continue; }
    const at = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { at[i * 4] = nor[i * 3]; at[i * 4 + 1] = nor[i * 3 + 1]; at[i * 4 + 2] = nor[i * 3 + 2]; at[i * 4 + 3] = col ? col[i * 4] / 255 : 1; }
    const tol = (TIGHT.test(mat) ? .0007 : LOOSE.test(mat) ? .0022 : .0012) * k;
    const w = TIGHT.test(mat) ? .22 : .12;
    const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at, 4, [w * 1, w * 1, w * 1, .10], null, 0, tol, ['ErrorAbsolute']);
    after += out.length / 3;
    const map = new Int32Array(n).fill(-1); let m = 0;
    for (const v of out) if (map[v] < 0) map[v] = m++;
    for (const s of p.listSemantics()) {
      const a = p.getAttribute(s), e = a.getElementSize(), A = a.getArray(), B = new A.constructor(m * e);
      for (let v = 0; v < n; v++) if (map[v] >= 0) for (let q = 0; q < e; q++) B[map[v] * e + q] = A[v * e + q];
      p.setAttribute(s, doc.createAccessor().setType(a.getType()).setNormalized(a.getNormalized()).setArray(B).setBuffer(a.getBuffer()));
    }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(out, (v) => map[v])).setBuffer(p.getIndices().getBuffer()));
  }
  // quantize() folds its scale and offset into the node that owns the mesh, which would move the hinge:
  // keep every named node as a clean pivot and hang the mesh below it
  for (const nd of doc.getRoot().listNodes()) if (nd.getMesh()) {
    nd.addChild(doc.createNode(nd.getName() + '_m').setMesh(nd.getMesh()));
    nd.setMesh(null);
  }
  await doc.transform(prune({ keepExtras: true, keepLeaves: true, keepAttributes: true }), dedup({ propertyTypes: ['Accessor', 'Mesh'] }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(path.join(dir, dst), doc);
  console.log(dst, Math.round(before / 1000) + 'k ->', Math.round(after / 1000) + 'k tris', (fs.statSync(path.join(dir, dst)).size / 1e6).toFixed(2) + ' MB');
}

/** Skinned model: joints and weights follow the kept vertices, positions stay in metres (no quantized mesh node). */
async function optimizeSkin(n) {
  const doc = await io.read(path.join(raw, n + '_raw.glb'));
  let before = 0, after = 0;
  for (const p of doc.getRoot().listMeshes()[0].listPrimitives()) {
    const mat = p.getMaterial().getName(), pos = p.getAttribute('POSITION').getArray(), nor = p.getAttribute('NORMAL').getArray(), idx = new Uint32Array(p.getIndices().getArray()), N = pos.length / 3;
    before += idx.length / 3;
    const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nor, 3, [.10, .10, .10], null, 0, mat === 'face' ? .00025 : mat === 'hair' ? .0011 : .0008, ['ErrorAbsolute']);
    after += out.length / 3;
    const map = new Int32Array(N).fill(-1); let m = 0;
    for (const v of out) if (map[v] < 0) map[v] = m++;
    for (const s of p.listSemantics()) {
      const a = p.getAttribute(s), e = a.getElementSize(), A = a.getArray(), B = new A.constructor(m * e);
      for (let v = 0; v < N; v++) if (map[v] >= 0) for (let q = 0; q < e; q++) B[map[v] * e + q] = A[v * e + q];
      p.setAttribute(s, doc.createAccessor().setType(a.getType()).setNormalized(a.getNormalized()).setArray(B).setBuffer(a.getBuffer()));
    }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(out, (v) => map[v])).setBuffer(p.getIndices().getBuffer()));
  }
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD|COLOR|WEIGHTS)/, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8, quantizeWeight: 8 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(path.join(dir, n + '.glb'), doc);
  console.log(n + '.glb', Math.round(before / 1000) + 'k ->', Math.round(after / 1000) + 'k tris', (fs.statSync(path.join(dir, n + '.glb')).size / 1e6).toFixed(2) + ' MB');
}

const [, , ...names] = process.argv;
for (const n of names.length ? names : fs.readdirSync(raw).filter((f) => f.endsWith('_raw.glb')).map((f) => f.slice(0, -8))) {
  if (n.startsWith('_')) continue;
  if (n === 'npc') { await optimizeSkin(n); continue; }
  const hero = /^(s7|trek)$/.test(n);
  await optimize(n + '_raw.glb', n + '.glb', hero ? 1 : 2);
  // far version for the lot: shell only, no cabin or running gear
  if (hero) await optimize(n + '_raw.glb', n + '_lod.glb', 2.6, /leather|tan|stitch|trim|liner|carpet|wood|screen|ambient|cell|coolant|tank|label|orange|copper|cast|iron|steel|yellow|red$|under|seal|gold|disc/);
}
