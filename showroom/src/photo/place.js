// Where a close picture sits in a wider one: six numbers that take a point of the close one (0..1, 0..1) to a point of the wide one.
export const apply = (h, x, y) => [h[0] * x + h[1] * y + h[2], h[3] * x + h[4] * y + h[5]];
export const invert = ([a, b, c, d, e, f]) => { const D = a * e - b * d; return [e / D, -b / D, (b * f - c * e) / D, -d / D, a / D, (c * d - a * f) / D]; };
export const share = (h) => h[0] * h[4] - h[1] * h[3];
/** Ties a list of pictures together: `up` = index of the wider one, `near` = indexes of the closer ones. */
export function link(list) { const by = new Map(list.map((s, i) => [s.file, i])); list.forEach((s) => { s.near = []; s.up = undefined; }); list.forEach((s, i) => { const u = s.in ? by.get(s.in) : undefined; if (u !== undefined && u !== i && Array.isArray(s.at) && s.at.length === 6 && share(s.at) > 0) { s.up = u; list[u].near.push(i); } }); return list; }
