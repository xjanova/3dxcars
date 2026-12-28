// Says why a picture around the car should be taken again: blurred, car not whole, or too dark. Compared with the other pictures of the same car, because every phone and every yard is different.
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

/** @param views from solve(), each with .mask (W x H)  @param pics { px, W, H } at full size  @param wins where each picture sits in its frame, or null */
export function flaws(views, pics, W, H, wins) {
  const m = views.map((v, i) => measure(v.mask, pics[i], W, H, wins?.[i])), sharp = mid(m.map((x) => x.sharp)), light = mid(m.map((x) => x.light));
  return m.map((x) => (x.cut ? 'cut' : x.light < 26 || (x.light < 62 && x.light < light * .45) ? 'dark' : x.sharp < sharp * .3 ? 'soft' : ''));
}
export function measure(mask, { px, W: w, H: h }, W, H, win) {
  const [x0, y0, x1, y1] = win || [0, 0, 1, 1], X0 = Math.round(x0 * W), X1 = Math.min(W, Math.round(x1 * W)) - 1, Y0 = Math.round(y0 * H), Y1 = Math.min(H, Math.round(y1 * H)) - 1, edge = (n, f) => { let c = 0; for (let i = 0; i < n; i++) if (f(i)) c++; return c / n; }, col = (x) => edge(Y1 - Y0 + 1, (i) => mask[(Y0 + i) * W + x]), row = (y) => edge(X1 - X0 + 1, (i) => mask[y * W + X0 + i]);
  const cut = Math.min(col(X0), col(X0 + 1)) > .10 || Math.min(col(X1), col(X1 - 1)) > .10 || Math.min(row(Y0), row(Y0 + 1)) > .14;
  // fine detail against the contrast that is there anyway, so a plain white door does not count as blurred
  const s = Math.max(1, Math.round(w / 720)), L = (x, y) => { const i = (y * w + x) * 4; return px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11; }; let n = 0, a = 0, a2 = 0, e = 0;
  for (let y = s; y < h - s; y += s) for (let x = s; x < w - s; x += s) { if (!mask[Math.min(H - 1, (y * H / h) | 0) * W + Math.min(W - 1, (x * W / w) | 0)]) continue; const c = L(x, y), l = 4 * c - L(x - s, y) - L(x + s, y) - L(x, y - s) - L(x, y + s); n++; a += c; a2 += c * c; e += l * l; }
  if (!n) return { cut, light: 255, sharp: 1 }; a /= n; return { cut, light: a, sharp: e / n / (a2 / n - a * a + 30) };
}
