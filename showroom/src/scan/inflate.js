// Unpacks a gzip file, but never more than a shape can need: a small file can unpack to gigabytes and take the visitor's phone down.
export async function inflate(bytes, max = 24 * 1048576) {
  const r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(), l = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { r.cancel().catch(() => {}); throw new Error('shape file'); } l.push(value); } const o = new Uint8Array(n); n = 0; for (const x of l) { o.set(x, n); n += x.length; } return o.buffer;
}
