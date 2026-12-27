"""Shared interior and structure builders used by both hero cars."""
import numpy as np
from .geom import *
from .parts import *


def ring_band(sk, m, fn, width, depth, gap=.0):
    """Jamb: the part of an aperture skin within `width` of its edge, pushed inwards."""
    g = metric(fn, sk.nrm)
    _, band = clip(m, g, -width)
    return offset(sk.fix(band), depth).flip()


def door_card(sk, skin, fn, edge, x0, x1, z_belt, sc, node, sd, arm=(.60, .66), t_edge=.036, deep=.092, style="ev", zlo=.30, top_mat="leather2", ins="leather", low="trim", accent="ambient"):
    """Moulded inner trim made from the door skin itself, so it always fits.

    skin: painted part of the door. fn: door outline field. x0/x1: rear and front limits.
    """
    g = metric(edge, sk.nrm, near=.2)      # outline without the window side
    L = x1 - x0

    def u(p):
        return (p[:, 0] - x0) / L

    def depth(p):
        z, x = p[:, 2], u(p)
        e = -g(p)
        zb = z_belt(p[:, 0])
        inn = sstep(.040, .078, e)
        d = t_edge + (deep - t_edge) * inn
        a = (arm[0] + arm[1]) / 2
        front = sstep(.98, .80, x) * sstep(.04, .14, x)
        d = d + inn * .062 * front * sstep(arm[0] - .055, arm[0] + .010, z) * sstep(arm[1] + .012, arm[1] - .004, z)
        d = d - inn * .016 * sstep(arm[1] + .01, arm[1] + .045, z) * sstep(zb - .085, zb - .115, z)
        d = d + inn * .040 * sstep(zlo + .02, zlo + .055, z) * sstep(zlo + .175, zlo + .150, z) * sstep(.08, .16, x) * sstep(.86, .74, x)
        d = d + inn * .012 * sstep(zb - .10, zb - .05, z)
        return d

    a = skin
    d = depth(a.v)
    m = recompute_normals(offset(a, d))
    # material zones use the outer position, stored through a lookup on the same index
    src = a.v

    def zone(mesh, idx_pos, f, lev=0.0):
        s = f(idx_pos) - lev
        return s

    # clip by zones in the undeformed space: keep a parallel mesh whose vertices are the outer skin
    par = Mesh(a.v, m.n, m.f)     # positions = outer skin, normals = final
    fd = lambda p: offset_pos(sk, p, depth)
    zones = [("paint", lambda p: g(p) + .050),]
    outm = []
    edge_in, rest = None, par
    core, edge = clip(par, g, -.050)
    outm.append(("paint", edge))
    up = lambda p: (z_belt(p[:, 0]) - .098) - p[:, 2]
    top, core = clip(core, up)
    outm.append((top_mat, top))
    band = lambda p: np.abs(p[:, 2] - (z_belt(p[:, 0]) - .104)) - .0035
    s, core = clip(core, band)
    outm.append((accent, s))
    mid, lowm = clip(core, lambda p: (arm[1] + .006) - p[:, 2])
    outm.append((ins, mid))
    armt, lowm = clip(lowm, lambda p: (arm[0] - .012) - p[:, 2])
    outm.append((top_mat, armt))
    outm.append((low, lowm))
    for mat, q in outm:
        if not len(q.f):
            continue
        nn = q.n
        dd = depth(q.v)
        base_n = sk.nrm(q.v)
        w = Mesh(q.v - base_n * dd[:, None], nn, q.f)
        sc.add(node, mat, w)
    # close the gap between outer skin and inner trim at the window slot
    sc.add(node, "seal", rim(m, lambda p: -sk.f(p) - .009, .002, 1))

    def at(x, z, off=0.0):
        """Point on the trim surface at (x, z), plus an offset towards the cabin."""
        lo, hi = np.array([[x, .3 * sd, z]]), np.array([[x, 1.2 * sd, z]])
        for _ in range(30):
            mid_ = (lo + hi) / 2
            neg = sk.f(mid_)[0] < 0
            lo, hi = (mid_, hi) if neg else (lo, mid_)
        p = (lo + hi) / 2
        n = sk.nrm(p)
        q = p - n * (depth(p)[0] + off)
        return q[0]
    return at


def offset_pos(sk, p, depth):
    return p - sk.nrm(p) * depth(p)[:, None]


def door_hardware(sc, node, at, sd, x0, x1, z_belt, arm, front=True, handle_mat="chrome", speaker=True, zsp=.40, switches=4):
    L = x1 - x0
    zb = z_belt((x0 + x1) / 2)
    hx = x1 - .24 * L
    p = at(hx, zb - .150, .006)
    sc.add(node, handle_mat, extrude(rrect(.105, .024, .010), .010, .003, "y").move(*p))
    sc.add(node, "dark", extrude(rrect(.125, .044, .018), .004, .001, "y").move(p[0], p[1] + sd * .010, p[2]))
    if speaker:
        c = at(x1 - .20 * L, zsp, .002)
        sc.add(node, "alu", lathe([(.078, -.003), (.084, .001), (.088, -.004)], 40, "y").scale(1, -sd, 1).move(*c))
        sc.add(node, "dark", lathe([(0, .0), (.078, .0)], 32, "y").scale(1, -sd, 1).move(*c))
        for r in (.02, .036, .052, .067):
            n = int(r * 420)
            sc.add(node, "steel", *[cyl((c[0] + np.cos(a) * r, c[1] - sd * .0008, c[2] + np.sin(a) * r), .0032, .0016, "y", .0004, 6) for a in np.linspace(0, 2 * np.pi, n, endpoint=False)])
    q = at(x1 - .36 * L, arm[1] - .012, .0)
    n = switches if front else 1
    top = arm[1] + .006
    sc.add(node, "black", box(q[0], q[1] - sd * .020, top, .035 + .028 * n, .050, .008, .003))
    for i in range(n):
        sc.add(node, "plastic", box(q[0] + (i - (n - 1) / 2) * .028, q[1] - sd * .020, top + .006, .018, .034, .008, .003))


def tub_floor(sc, node, x0, x1, w, z, tunnel=0.0, tw=.13, mat="carpet"):
    """Carpeted floor with a transmission tunnel and turned-up edges."""
    f = lambda X, Y: z + tunnel * sstep(tw + .05, tw - .02, np.abs(Y)) + .05 * sstep(w - .07, w, np.abs(Y))
    sc.add(node, mat, grid(x0, x1, -w, w, f, 30, 60))


def mats(sc, node, z, xs, w=.42, d=.50, mat="carpet", edge="trim"):
    for x, y in xs:
        sc.add(node, edge, extrude(rrect(d, w, .05), .010, .003).move(x, y, z + .006))
        sc.add(node, mat, extrude(rrect(d - .02, w - .02, .045), .006, .002).move(x, y, z + .011))


def sill(sc, node, x0, x1, y, z0, z1, w=.10, plate=True, mat="paint"):
    for s in (-1, 1):
        sc.add(node, mat, box((x0 + x1) / 2, s * y, (z0 + z1) / 2, x1 - x0, w, z1 - z0, .022, 3))
        if plate:
            sc.add(node, "alu", box((x0 + x1) / 2 + .42, s * y, z1 + .001, .52, w * .52, .005, .002))
            sc.add(node, "ambient", box((x0 + x1) / 2 + .42, s * y, z1 + .004, .20, .010, .002, .0005))
