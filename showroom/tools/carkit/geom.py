"""Geometry kit: smooth implicit surfaces, panel cutting, primitives, marching cubes.

Model space: X forward, Y left, Z up, metres, ground at z=0.
Everything is plain numpy so a car is rebuilt from code in seconds.
"""
import numpy as np
from numba import njit, prange
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from skimage import measure

EPS = 1e-9


# ---------------------------------------------------------------- scalars
def clamp01(x):
    return np.clip(x, 0.0, 1.0)


def sstep(a, b, x):
    t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    """C2 smooth minimum, so reflections stay continuous over blends."""
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * h * k / 6.0


def smax(a, b, k):
    return -smin(-a, -b, k)


def bell(x, c, w):
    return np.exp(-(((x - c) / w) ** 2))


class Prof:
    """1D profile: polyline control points rounded by a gaussian. No overshoot."""

    def __init__(self, pts, sig=0.06, lo=-4.0, hi=4.0, n=2001):
        p = np.array(sorted(pts), float)
        xs = np.linspace(lo, hi, n)
        ys = np.interp(xs, p[:, 0], p[:, 1])
        if sig > 0:
            ys = gaussian_filter1d(ys, sig / (xs[1] - xs[0]), mode="nearest")
        self.lo, self.hi = lo, hi
        self.s = CubicSpline(xs, ys)

    def __call__(self, x):
        return self.s(np.clip(x, self.lo, self.hi))


# ---------------------------------------------------------------- 2D outlines
def round_poly(pts, r=0.03, n=360):
    """Closed polygon resampled evenly with gaussian-rounded corners."""
    p = np.array(pts, float)
    q = np.vstack([p, p[:1]])
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    t = np.linspace(0, d[-1], n, endpoint=False)
    o = np.c_[np.interp(t, d, q[:, 0]), np.interp(t, d, q[:, 1])]
    if r > 0:
        o = gaussian_filter1d(o, r / (d[-1] / n) * 0.55, axis=0, mode="wrap")
    return o


@njit(parallel=True, fastmath=True, cache=True)
def _poly_sdf(P, x, y):
    n, k = len(x), len(P)
    out = np.empty(n)
    for i in prange(n):
        px, py = x[i], y[i]
        best = 1e18
        wn = 0
        for a in range(k):
            b = a + 1 if a + 1 < k else 0
            ax, ay = P[a, 0], P[a, 1]
            ex, ey = P[b, 0] - ax, P[b, 1] - ay
            wx, wy = px - ax, py - ay
            t = (wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-18)
            t = 0.0 if t < 0 else (1.0 if t > 1 else t)
            dx, dy = wx - t * ex, wy - t * ey
            d = dx * dx + dy * dy
            if d < best:
                best = d
            c = ex * wy - ey * wx
            if ay <= py:
                if P[b, 1] > py and c > 0:
                    wn += 1
            elif P[b, 1] <= py and c < 0:
                wn -= 1
        d = best ** 0.5
        out[i] = -d if wn != 0 else d
    return out


def poly_sdf(poly, px, py):
    """Signed distance to a closed polygon, negative inside."""
    return _poly_sdf(np.ascontiguousarray(poly, dtype=np.float64), np.ascontiguousarray(px, dtype=np.float64).ravel(),
                     np.ascontiguousarray(py, dtype=np.float64).ravel())


# ---------------------------------------------------------------- mesh
class Mesh:
    __slots__ = ("v", "n", "f")

    def __init__(self, v, n, f):
        self.v = np.asarray(v, float).reshape(-1, 3)
        self.n = np.asarray(n, float).reshape(-1, 3)
        self.f = np.asarray(f, np.int64).reshape(-1, 3)

    @staticmethod
    def empty():
        return Mesh(np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3), int))

    def copy(self):
        return Mesh(self.v.copy(), self.n.copy(), self.f.copy())

    def compact(self):
        used = np.zeros(len(self.v), bool)
        used[self.f.ravel()] = True
        idx = np.cumsum(used) - 1
        return Mesh(self.v[used], self.n[used], idx[self.f])

    def move(self, x=0, y=0, z=0):
        return Mesh(self.v + np.array([x, y, z], float), self.n, self.f)

    def scale(self, sx, sy=None, sz=None):
        sy = sx if sy is None else sy
        sz = sx if sz is None else sz
        s = np.array([sx, sy, sz], float)
        n = norm(self.n / s)
        f = self.f if sx * sy * sz > 0 else self.f[:, ::-1]
        return Mesh(self.v * s, n, f)

    def rot(self, axis, deg, origin=(0, 0, 0)):
        R = rotm(axis, deg)
        o = np.array(origin, float)
        return Mesh((self.v - o) @ R.T + o, self.n @ R.T, self.f)

    def mirror(self):
        """Mirror to the other side of the car (y -> -y)."""
        return self.scale(1, -1, 1)

    def flip(self):
        return Mesh(self.v, -self.n, self.f[:, ::-1])

    def both(self):
        return join([self, self.mirror()])

    @property
    def tris(self):
        return len(self.f)


def join(ms):
    ms = [m for m in ms if m is not None and len(m.f)]
    if not ms:
        return Mesh.empty()
    o = np.cumsum([0] + [len(m.v) for m in ms[:-1]])
    return Mesh(np.vstack([m.v for m in ms]), np.vstack([m.n for m in ms]),
                np.vstack([m.f + k for m, k in zip(ms, o)]))


def norm(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), EPS)


def rotm(axis, deg):
    a = {"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}.get(axis, axis) if isinstance(axis, str) else axis
    a = norm(np.array(a, float))
    t = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def recompute_normals(m):
    """Area weighted smooth normals."""
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    fn = np.cross(b - a, c - a)
    n = np.zeros_like(m.v)
    for i in range(3):
        np.add.at(n, m.f[:, i], fn)
    return Mesh(m.v, norm(n), m.f)


def clip(m, fn, level=0.0, refine=3):
    """Split mesh by fn(points)<=level. Returns (inside, outside)."""
    if not len(m.f):
        return m, m
    s = fn(m.v) - level
    s = np.where(np.abs(s) < 1e-7, 1e-7, s)
    ins = s < 0
    k = ins[m.f].sum(1)
    if (k == 3).all():
        return m.compact(), Mesh.empty()
    if (k == 0).all():
        return Mesh.empty(), m.compact()
    mix = m.f[(k == 1) | (k == 2)]
    e = np.vstack([mix[:, [0, 1]], mix[:, [1, 2]], mix[:, [2, 0]]])
    e = e[ins[e[:, 0]] != ins[e[:, 1]]]
    key = np.unique(np.sort(e, axis=1), axis=0)
    a, b = key[:, 0], key[:, 1]
    lo, hi = np.zeros(len(a)), np.ones(len(a))
    slo, shi = s[a], s[b]
    va, vb = m.v[a], m.v[b]
    t = slo / (slo - shi)
    for _ in range(refine):
        st = fn(va + (vb - va) * t[:, None]) - level
        same = (st < 0) == (slo < 0)
        lo, slo = np.where(same, t, lo), np.where(same, st, slo)
        hi, shi = np.where(same, hi, t), np.where(same, shi, st)
        t = np.clip(lo + (hi - lo) * slo / np.where(np.abs(slo - shi) < 1e-12, 1e-12, slo - shi), lo, hi)
    nv = va + (vb - va) * t[:, None]
    nn = norm(m.n[a] + (m.n[b] - m.n[a]) * t[:, None])
    base = len(m.v)
    V, N = np.vstack([m.v, nv]), np.vstack([m.n, nn])
    big = len(m.v)
    codes = key[:, 0] * big + key[:, 1]

    def cutv(p, q):
        lo_, hi_ = np.minimum(p, q), np.maximum(p, q)
        return base + np.searchsorted(codes, lo_ * big + hi_)

    def side(want):
        kk = k if want else 3 - k
        inside = ins if want else ~ins
        out = [m.f[kk == 3]]
        t1 = m.f[kk == 1]
        if len(t1):
            i = inside[t1].argmax(1)
            r = np.arange(len(t1))
            A, B, C = t1[r, i], t1[r, (i + 1) % 3], t1[r, (i + 2) % 3]
            out.append(np.c_[A, cutv(A, B), cutv(A, C)])
        t2 = m.f[kk == 2]
        if len(t2):
            i = (~inside[t2]).argmax(1)
            r = np.arange(len(t2))
            A, B, C = t2[r, i], t2[r, (i + 1) % 3], t2[r, (i + 2) % 3]
            ab, ac = cutv(A, B), cutv(A, C)
            out.append(np.c_[ab, B, C])
            out.append(np.c_[ab, C, ac])
        return Mesh(V, N, np.vstack(out)).compact()

    return side(True), side(False)


def metric(fn, m_normals_fn=None, h=0.002, near=0.06):
    """Wrap a field so its value near zero is a distance measured along the surface."""

    def g(p):
        f0 = fn(p)
        k = np.abs(f0) < near
        if not k.any():
            return f0
        q = p[k]
        gr = np.stack([(fn(q + d) - fn(q - d)) / (2 * h) for d in np.eye(3) * h], 1)
        if m_normals_fn is not None:
            n = m_normals_fn(q)
            gr = gr - (gr * n).sum(1, keepdims=True) * n
        out = f0.copy()
        out[k] = f0[k] / np.maximum(np.linalg.norm(gr, axis=1), 0.15)
        return out

    return g


def split(m, fn, gap=0.004):
    """Cut a shut line of the given width. Returns (inside, outside)."""
    inside, rest = clip(m, fn, -gap / 2)
    _, outside = clip(rest, fn, gap / 2)
    return inside, outside


def boundary(m):
    """Boundary half-edges in winding order (index pairs), after welding."""
    w = weld_index(m.v)
    f = w[m.f]
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    e0 = np.vstack([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]])
    good = e[:, 0] != e[:, 1]
    e, e0 = e[good], e0[good]
    big = e.max() + 1
    c = e[:, 0] * big + e[:, 1]
    r = e[:, 1] * big + e[:, 0]
    return e0[~np.isin(c, r)]


def weld_index(v, tol=1e-5):
    q = np.round(v / tol).astype(np.int64)
    _, inv = np.unique(q, axis=0, return_inverse=True)
    return inv.ravel()


def weld(m, tol=1e-5):
    q = np.round(np.c_[m.v / tol, m.n * 50]).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    f = inv.ravel()[m.f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return Mesh(m.v[first], m.n[first], f)


def rim(m, depth=0.016, r=0.0025, steps=2):
    """Rolled edge plus inward return along every open edge of a panel."""
    e = boundary(m)
    if not len(e):
        return Mesh.empty()
    ids, inv = np.unique(e.ravel(), return_inverse=True)
    e = inv.reshape(-1, 2)
    P, N = m.v[ids], m.n[ids]
    dep = np.maximum(depth(P), r * 1.5)[:, None] if callable(depth) else depth
    d = norm(P[e[:, 1]] - P[e[:, 0]])
    tn = norm(np.cross(d, N[e[:, 0]] + N[e[:, 1]]))
    T = np.zeros_like(P)
    np.add.at(T, e[:, 0], tn)
    np.add.at(T, e[:, 1], tn)
    # same position shared by two ids: weld the tangents
    w = weld_index(P)
    S = np.zeros((w.max() + 1, 3))
    np.add.at(S, w, T)
    T = norm(S[w])
    T = norm(T - (T * N).sum(1, keepdims=True) * N)
    rings = []
    for i in range(steps + 1):
        a = np.pi / 2 * i / steps
        rings.append((P + T * r * np.sin(a) - N * r * (1 - np.cos(a)), N * np.cos(a) + T * np.sin(a)))
    rings.append((rings[-1][0] - N * (dep - r), T))
    k = len(P)
    V = np.vstack([a for a, _ in rings])
    NN = np.vstack([b for _, b in rings])
    F = []
    for i in range(len(rings) - 1):
        a, b = e[:, 0] + i * k, e[:, 1] + i * k
        c, d2 = b + k, a + k
        F += [np.c_[a, d2, c], np.c_[a, c, b]]
    return Mesh(V, norm(NN), np.vstack(F))


def offset(m, t):
    """Copy moved along -normal by t (scalar or per-vertex) and flipped."""
    t = np.broadcast_to(np.asarray(t, float), (len(m.v),))
    return Mesh(m.v - m.n * t[:, None], -m.n, m.f[:, ::-1])


def panel(m, depth=0.016, r=0.0025):
    return join([m, rim(m, depth, r)])


def paint_panel(sc, node, m, depth=0.016, r=0.0022, mat="paint"):
    """Painted panel whose return edge is dark, so shut lines read as crisp gaps."""
    sc.add(node, mat, m, rim(m, r * 1.9, r))
    e = rim(m, depth, r)
    k = len(e.v) // 4                      # rings: 0..2 rolled edge, 3 deep end
    e.v[2 * k:3 * k] -= 0
    f = e.f[(e.f >= 2 * k).all(1)]
    sc.add(node, "seal", Mesh(e.v - 1e-4 * e.n, e.n, f).compact())


# ---------------------------------------------------------------- implicit skin
def gradient(f, p, h=0.003):
    g = np.stack([f(p + d) - f(p - d) for d in np.eye(3) * h], 1)
    return norm(g)


def capsule_skin(f, x0, x1, z0, res=0.013, rmax=2.2, around=5.6, cap=1.0):
    """Mesh a star-shaped implicit body by shooting rays from a central axis.

    x0/x1: axis ends (front, rear). z0: Prof for the axis height.
    """
    nc = int(np.pi / 2 * cap / res)
    ns = int((x0 - x1) / res)
    al = np.r_[np.linspace(0, np.pi / 2, nc, endpoint=False), np.full(ns, np.pi / 2),
               np.linspace(np.pi / 2, np.pi, nc + 1)]
    ox = np.r_[np.full(nc, x0), np.linspace(x0, x1, ns), np.full(nc + 1, x1)]
    nb = int(around / res)
    be = np.linspace(0, 2 * np.pi, nb, endpoint=False)
    A, B = np.meshgrid(al, be, indexing="ij")
    O = np.stack([np.repeat(ox[:, None], nb, 1), np.zeros_like(A), np.repeat(z0(ox)[:, None], nb, 1)], -1)
    D = np.stack([np.cos(A), np.sin(A) * np.cos(B), np.sin(A) * np.sin(B)], -1)
    O, D = O.reshape(-1, 3), D.reshape(-1, 3)
    lo, hi = np.zeros(len(O)), np.full(len(O), rmax)
    for _ in range(24):
        mid = (lo + hi) / 2
        neg = f(O + D * mid[:, None]) < 0
        lo, hi = np.where(neg, mid, lo), np.where(neg, hi, mid)
    P = O + D * ((lo + hi) / 2)[:, None]
    na = len(al)
    i, j = np.meshgrid(np.arange(na - 1), np.arange(nb), indexing="ij")
    j2 = (j + 1) % nb
    a, b, c, d = i * nb + j, i * nb + j2, (i + 1) * nb + j2, (i + 1) * nb + j
    F = np.vstack([np.c_[a.ravel(), d.ravel(), c.ravel()], np.c_[a.ravel(), c.ravel(), b.ravel()]])
    # collapse the poles
    first, last = np.arange(nb), np.arange((na - 1) * nb, na * nb)
    P[first], P[last] = P[0], P[last[0]]
    F = np.where(F < nb, 0, F)
    F = np.where(F >= (na - 1) * nb, (na - 1) * nb, F)
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    N = gradient(f, P)
    m = Mesh(P, N, F).compact()
    fa = m.v[m.f]
    fn = np.cross(fa[:, 1] - fa[:, 0], fa[:, 2] - fa[:, 0])
    if (fn * m.n[m.f[:, 0]]).sum() < 0:
        m.f = m.f[:, ::-1]
    return m


def blob(f, lo, hi, res=0.012, h=0.002):
    """Marching cubes of an implicit solid with analytic normals."""
    lo, hi = np.array(lo, float) - res * 2, np.array(hi, float) + res * 2
    n = np.maximum(((hi - lo) / res).astype(int), 4)
    ax = [lo[i] + np.arange(n[i]) * res for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
    d = np.concatenate([f(G[s:s + 400000]) for s in range(0, len(G), 400000)]).reshape(n)
    if d.min() > 0 or d.max() < 0:
        return Mesh.empty()
    v, fa, _, _ = measure.marching_cubes(d, 0.0)
    v = lo + v * res
    for _ in range(2):  # pull vertices onto the true surface
        g = np.stack([f(v + e) - f(v - e) for e in np.eye(3) * h], 1) / (2 * h)
        v = v - g * (f(v) / np.maximum((g * g).sum(1), 0.05))[:, None]
    N = gradient(f, v, h)
    a = v[fa]
    fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])
    if (fn * N[fa[:, 0]]).sum() < 0:
        fa = fa[:, ::-1]
    return Mesh(v, N, fa)


# implicit primitives (points p: (n,3))
def sd_box(p, c, h, r=0.02):
    q = np.abs(p - np.array(c, float)) - (np.array(h, float) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r


def sd_ell(p, c, r):
    r = np.array(r, float)
    q = (p - np.array(c, float)) / r
    k = np.linalg.norm(q, axis=1)
    return (k - 1) * r.min() * 0.5 + (k - 1) * 0.5 * r.mean()


def sd_cap(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = clamp01(((p - a) @ ab) / (ab @ ab))
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)


# ---------------------------------------------------------------- primitives
def box(cx, cy, cz, sx, sy, sz, r=0.006, seg=2):
    """Bevelled box from full sizes."""
    h = np.array([sx, sy, sz], float) / 2
    r = min(r, h.min() * 0.98)
    seg = max(1, seg)
    ang = np.linspace(-np.pi / 4, np.pi / 4, seg + 1)
    verts, nors, faces = [], [], []
    base = 0
    # cube-sphere style: each face grid with rounded border
    t = np.tan(ang)
    for ax in range(3):
        for sg in (-1, 1):
            u, v = (ax + 1) % 3, (ax + 2) % 3
            g = np.r_[-1 + 0 * t[:0], np.linspace(-1, 0, seg + 1), np.linspace(0, 1, seg + 1)]
            U, V = np.meshgrid(g, g, indexing="ij")
            d = np.zeros(U.shape + (3,))
            d[..., ax] = sg
            d[..., u] = np.tan(np.pi / 4 * U)
            d[..., v] = np.tan(np.pi / 4 * V)
            n = norm(d)
            c = np.zeros_like(d)
            c[..., ax] = sg * (h[ax] - r)
            half = seg + 1
            su = np.ones(2 * half)
            su[:half] = -1
            c[..., u] = (h[u] - r) * su[:, None]
            c[..., v] = (h[v] - r) * su[None, :]
            p = c + n * r
            k = 2 * half
            i, j = np.meshgrid(np.arange(k - 1), np.arange(k - 1), indexing="ij")
            a = (i * k + j).ravel() + base
            f = np.vstack([np.c_[a, a + k, a + k + 1], np.c_[a, a + k + 1, a + 1]])
            if sg < 0:
                f = f[:, ::-1]
            verts.append(p.reshape(-1, 3))
            nors.append(n.reshape(-1, 3))
            faces.append(f)
            base += k * k
    m = Mesh(np.vstack(verts), np.vstack(nors), np.vstack(faces))
    return m.move(cx, cy, cz)


def lathe(prof, seg=48, axis="x", crease=35, arc=(0, 360)):
    """Revolve (radius, along) points around an axis. Sharp corners split."""
    p = np.array(prof, float)
    keep = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-7]
    p = p[keep]
    d = norm(np.diff(p, axis=0))
    nn = np.c_[d[:, 1], -d[:, 0]]
    L = np.linalg.norm(np.diff(p, axis=0), axis=1)
    mid = (p[1:] + p[:-1]) / 2
    if np.linalg.norm(p[0] - p[-1]) < 1e-6:      # closed ring section
        o = 0.5 * np.sum(p[:-1, 0] * p[1:, 1] - p[1:, 0] * p[:-1, 1])
    else:                                        # open: face away from the axis, or towards +axis when flat
        o = (nn * (mid - [0, p[:, 1].mean()])).sum(1) @ (L * np.maximum(mid[:, 0], 1e-4))
        if abs(o) < 1e-9:
            o = nn[:, 1].sum()
    if o < 0:
        nn = -nn
    pos, nor, seams = [], [], []
    for i in range(len(p)):
        if i == 0:
            pos.append(p[i]); nor.append(nn[0])
        elif i == len(p) - 1:
            pos.append(p[i]); nor.append(nn[-1])
        elif (d[i - 1] @ d[i]) > np.cos(np.radians(crease)):
            pos.append(p[i]); nor.append(norm(nn[i - 1] + nn[i]))
        else:
            pos.append(p[i]); nor.append(nn[i - 1]); seams.append(len(pos) - 1)
            pos.append(p[i]); nor.append(nn[i])
    pos, nor = np.array(pos), np.array(nor)
    full = abs(arc[1] - arc[0]) >= 360
    a = np.radians(np.linspace(arc[0], arc[1], seg + 1))
    c, s = np.cos(a)[:, None], np.sin(a)[:, None]
    X = np.repeat(pos[None, :, 1], seg + 1, 0)
    V = np.stack([X, c * pos[None, :, 0], s * pos[None, :, 0]], -1)
    N = np.stack([np.repeat(nor[None, :, 1], seg + 1, 0), c * nor[None, :, 0], s * nor[None, :, 0]], -1)
    k = len(pos)
    i, j = np.meshgrid(np.arange(seg), np.array([q for q in range(k - 1) if q not in seams]), indexing="ij")
    A = (i * k + j).ravel()
    f = np.vstack([np.c_[A, A + 1, A + k + 1], np.c_[A, A + k + 1, A + k]])
    V, N = V.reshape(-1, 3), N.reshape(-1, 3)
    if full:
        f = np.where(f >= seg * k, f - seg * k, f)
    m = Mesh(V, norm(N), f)
    f = m.f
    f = f[np.linalg.norm(np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]), axis=1) > 1e-12]
    fn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    flip = (fn * m.n[f[:, 0]]).sum(1) < 0
    f[flip] = f[flip][:, ::-1]
    m = Mesh(V, norm(N), f).compact()
    if axis == "y":
        m = m.rot("z", 90)
    elif axis == "z":
        m = m.rot("y", -90)
    return m


def cyl(c, r, h, axis="z", bev=0.003, seg=32, r2=None):
    """Closed cylinder or cone centred at c."""
    r2 = r if r2 is None else r2
    b = min(bev, h * 0.45, r * 0.6, r2 * 0.6)
    p = [(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)]
    return lathe(p, seg, axis, crease=50).move(*c)


def path(pts, n=40, closed=False):
    """Smooth 3D curve through points."""
    p = np.array(pts, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) + 1e-9)]
    if len(p) == 2:
        t = np.linspace(0, 1, n)[:, None]
        return p[0] + (p[1] - p[0]) * t
    return CubicSpline(d, p)(np.linspace(0, d[-1], n))


def tube(pts, r, seg=12, n=40, smooth=True, caps=True, ribs=0):
    """Hose or cable along a curve. r may be a list for a taper."""
    c = path(pts, n) if smooth else np.array(pts, float)
    n = len(c)
    rr = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, np.size(r)), np.atleast_1d(r).astype(float))
    if ribs:
        rr = rr * (1 + 0.10 * np.sign(np.sin(np.linspace(0, ribs * 2 * np.pi, n))))
    t = norm(np.gradient(c, axis=0))
    up = np.array([0.0, 0, 1]) if abs(t[0][2]) < 0.9 else np.array([1.0, 0, 0])
    u = norm(np.cross(t[0], up))
    U = [u]
    for i in range(1, n):
        u = norm(u - (u @ t[i]) * t[i])
        U.append(u)
    U = np.array(U)
    W = np.cross(t, U)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    N = U[:, None] * np.cos(a)[None, :, None] + W[:, None] * np.sin(a)[None, :, None]
    V = c[:, None] + N * rr[:, None, None]
    i, j = np.meshgrid(np.arange(n - 1), np.arange(seg), indexing="ij")
    j2 = (j + 1) % seg
    A, B, C, D = i * seg + j, i * seg + j2, (i + 1) * seg + j2, (i + 1) * seg + j
    F = np.vstack([np.c_[A.ravel(), B.ravel(), C.ravel()], np.c_[A.ravel(), C.ravel(), D.ravel()]])
    m = Mesh(V.reshape(-1, 3), N.reshape(-1, 3), F)
    out = [m]
    if caps:
        for k, sg in ((0, -1), (n - 1, 1)):
            ring = V[k]
            vv = np.vstack([ring, c[k][None]])
            nn = np.repeat((t[k] * sg)[None], seg + 1, 0)
            q = np.arange(seg)
            ff = np.c_[q, (q + 1) % seg, np.full(seg, seg)]
            out.append(Mesh(vv, nn, ff if sg > 0 else ff[:, ::-1]))
    return join(out)


def extrude(poly, h, bev=0.003, axis="z", hole=None):
    """Extrude a simple 2D polygon (n,2) with a small bevel; centred on axis."""
    p = np.array(poly, float)
    area = 0.5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    if area < 0:
        p = p[::-1]
    d0 = norm(p - np.roll(p, 1, 0))
    d1 = norm(np.roll(p, -1, 0) - p)
    n0, n1 = np.c_[d0[:, 1], -d0[:, 0]], np.c_[d1[:, 1], -d1[:, 0]]
    mit = norm(n0 + n1)
    k = 1 / np.maximum((mit * n1).sum(1), 0.4)
    ins = p - mit * (bev * k)[:, None]
    n = len(p)
    out = []
    H = h / 2
    smooth = (d0 * d1).sum(1) > 0.8
    for (za, pa), (zb, pb), nz in (((-H, ins), (-H + bev, p), -0.7), ((-H + bev, p), (H - bev, p), 0.0), ((H - bev, p), (H, ins), 0.7)):
        i = np.arange(n)
        j = (i + 1) % n
        na = np.where(smooth[i][:, None], mit[i], n1[i])
        nb = np.where(smooth[j][:, None], mit[j], n1[i])
        q = np.sqrt(1 - nz * nz)
        V = np.vstack([np.c_[pa[i], np.full(n, za)], np.c_[pa[j], np.full(n, za)], np.c_[pb[j], np.full(n, zb)], np.c_[pb[i], np.full(n, zb)]])
        N = np.vstack([np.c_[na * q, np.full(n, nz)], np.c_[nb * q, np.full(n, nz)], np.c_[nb * q, np.full(n, nz)], np.c_[na * q, np.full(n, nz)]])
        out.append(Mesh(V, N, np.vstack([np.c_[i, i + n, i + 2 * n], np.c_[i, i + 2 * n, i + 3 * n]])))
    tri = earclip(ins)
    for z, sg in ((H, 1), (-H, -1)):
        V = np.c_[ins, np.full(n, z)]
        N = np.repeat([[0, 0, sg]], n, 0)
        out.append(Mesh(V, N, tri if sg > 0 else tri[:, ::-1]))
    m = join(out)
    if axis == "y":      # polygon given as (x, z)
        m = Mesh(m.v[:, [0, 2, 1]] * [1, -1, 1], m.n[:, [0, 2, 1]] * [1, -1, 1], m.f)
    elif axis == "x":    # polygon given as (y, z)
        m = Mesh(m.v[:, [2, 0, 1]], m.n[:, [2, 0, 1]], m.f)
    return m


def earclip(p):
    idx = list(range(len(p)))
    out = []

    def cr(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    guard = 0
    while len(idx) > 3 and guard < 20000:
        guard += 1
        done = False
        best, bi = None, None
        for i in range(len(idx)):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            A, B, C = p[a], p[b], p[c]
            if cr(A, B, C) <= 1e-14:
                continue
            o = p[[q for q in idx if q not in (a, b, c)]]
            s1 = (B[0] - A[0]) * (o[:, 1] - A[1]) - (B[1] - A[1]) * (o[:, 0] - A[0])
            s2 = (C[0] - B[0]) * (o[:, 1] - B[1]) - (C[1] - B[1]) * (o[:, 0] - B[0])
            s3 = (A[0] - C[0]) * (o[:, 1] - C[1]) - (A[1] - C[1]) * (o[:, 0] - C[0])
            if ((s1 >= 0) & (s2 >= 0) & (s3 >= 0)).any():
                continue
            L = np.linalg.norm(C - A)
            if best is None or L < best:
                best, bi = L, i
            if len(idx) > 80:
                break
        if bi is not None:
            i = bi
            out.append((idx[i - 1], idx[i], idx[(i + 1) % len(idx)]))
            idx.pop(i)
            done = True
        if not done:
            idx.pop(0)
    out.append(tuple(idx[:3]))
    return np.array(out, int)


def ngon(n, r, rot=0, sy=1.0):
    a = np.radians(rot) + np.arange(n) * 2 * np.pi / n
    return np.c_[np.cos(a) * r, np.sin(a) * r * sy]


def rrect(w, h, r, seg=5):
    """Rounded rectangle outline, centred."""
    out = []
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        a = np.radians(a0 + np.linspace(0, 90, seg + 1))
        out.append(np.c_[cx + np.cos(a) * r, cy + np.sin(a) * r])
    return np.vstack(out)


def grid(x0, x1, y0, y1, zf, nx=20, ny=20, up=1):
    """Height-field sheet z = zf(x, y)."""
    X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny), indexing="ij")
    Z = np.broadcast_to(zf(X, Y), X.shape)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), indexing="ij")
    a = (i * ny + j).ravel()
    f = np.vstack([np.c_[a, a + ny, a + ny + 1], np.c_[a, a + ny + 1, a + 1]])
    m = recompute_normals(Mesh(V, V * 0, f))
    if (m.n[:, 2].mean() < 0) != (up < 0):
        m = m.flip()
    return m


def shade(v, f, crease=38):
    """Vertex normals that stay sharp across edges steeper than the crease."""
    v, f = np.asarray(v, float), np.asarray(f, np.int64)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    fn = np.cross(b - a, c - a)
    ok = np.linalg.norm(fn, axis=1) > 1e-13
    f, fn = f[ok], fn[ok]
    un = norm(fn)
    w = weld_index(v)[f]
    corner = w.ravel()
    face = np.repeat(np.arange(len(f)), 3)
    o = np.argsort(corner, kind="stable")
    cs = corner[o]
    st = np.r_[0, np.flatnonzero(np.diff(cs)) + 1, len(cs)]
    N = np.zeros((len(corner), 3))
    cosc = np.cos(np.radians(crease))
    cnt = np.diff(st)
    for k in np.unique(cnt):
        s = st[:-1][cnt == k]
        ids = o[s[:, None] + np.arange(k)]
        F = face[ids]
        U, A = un[F], fn[F]
        W = (np.einsum("gik,gjk->gij", U, U) > cosc)
        N[ids] = np.einsum("gij,gjk->gik", W.astype(float), A)
    V = v[f.ravel()]
    return weld(Mesh(V, norm(N), np.arange(len(V)).reshape(-1, 3)))


def loft(rings, closed=True, caps=True, crease=38):
    """Skin a list of section rings (k, m, 3)."""
    R = np.array(rings, float)
    k, m = R.shape[:2]
    V = R.reshape(-1, 3)
    i, j = np.meshgrid(np.arange(k - 1), np.arange(m if closed else m - 1), indexing="ij")
    j2 = (j + 1) % m
    a, b, c, d = (i * m + j).ravel(), (i * m + j2).ravel(), ((i + 1) * m + j2).ravel(), ((i + 1) * m + j).ravel()
    F = [np.c_[a, b, c], np.c_[a, c, d]]
    if caps and closed:
        V = np.vstack([V, R[0].mean(0), R[-1].mean(0)])
        q = np.arange(m)
        F += [np.c_[(q + 1) % m, q, np.full(m, k * m)], np.c_[(k - 1) * m + q, (k - 1) * m + (q + 1) % m, np.full(m, k * m + 1)]]
    F = np.vstack(F)
    vol = np.einsum("ij,ij->i", V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])).sum() if closed else 1
    if vol < 0:
        F = F[:, ::-1]
    return shade(V, F, crease)
