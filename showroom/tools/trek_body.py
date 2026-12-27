"""VELORA TREK exterior: cab, doors, bonnet, cargo bed, tailgate."""
import numpy as np
from carkit.geom import *
from carkit.skin import *
import trek_shape as S

GAP = .0046
belt = lambda x: S.BELT + 0 * x

DLO = side_poly([(.875, 1.247), (.63, 1.440), (.43, 1.605), (.28, 1.690), (0, 1.728), (-.60, 1.735), (-.90, 1.712), (-.965, 1.62), (-.985, 1.262), (-.4, 1.247)], .026)
DOOR_F = side_poly([(1.03, 2.0), (1.03, 1.24), (1.055, 1.02), (1.05, .72), (1.0, .525), (-.03, .52), (-.045, 1.24), (-.095, 2.0)], .03)
DOOR_R = side_poly([(-.095, 2.0), (-.045, 1.24), (-.03, .52), (-.84, .525), (-.935, .62), (-.975, .85), (-1.0, 1.24), (-1.005, 2.0)], .03)
HOOD = top_poly([(1.155, 0), (1.14, .35), (1.10, .62), (1.075, .775), (1.35, .800), (1.85, .800), (2.18, .775), (2.33, .70), (2.40, .50), (2.415, .25), (2.42, 0)], .035, .97)
WSHIELD = top_poly([(1.045, 0), (1.025, .35), (.965, .66), (.93, .735), (.70, .712), (.46, .655), (.36, .625), (.375, .3), (.38, 0)], .03, 1.22)
RWIN = lambda p: np.maximum(poly_sdf(_rw, np.abs(p[:, 1]) * np.sign(p[:, 1]), p[:, 2]), p[:, 0] + .85)
_rw = round_poly([(-.60, 1.30), (.60, 1.30), (.555, 1.66), (.50, 1.705), (-.50, 1.705), (-.555, 1.66)], .03)
FLAP = side_poly(rrect(.185, .185, .035) + [-1.315, 1.03], .01, 1)
ARCH = .452

HEAD = fan_poly([(24.5, .940), (24.5, 1.045), (34, 1.052), (43, 1.050), (50, 1.032), (53, .985), (49, .945), (38, .925), (30, .925)], 1.30, .012)
GRILL = fan_poly([(-1, 1.060), (22.5, 1.055), (23.6, 1.0), (22.6, .80), (19.5, .755), (-1, .75)], 1.30, .014)
LOWG = fan_poly([(-1, .655), (18, .655), (21, .625), (19, .56), (-1, .555)], 1.30, .010)
FOG = fan_poly([(29, .735), (38, .745), (43, .72), (41, .655), (31, .640), (28, .67)], 1.30, .010)


def arch(p, r=ARCH):
    d = np.minimum(np.hypot(p[:, 0] - S.XF, p[:, 2] - S.WR - .015), np.hypot(p[:, 0] - S.XR, p[:, 2] - S.WR - .015)) - r
    return np.maximum(d, .52 - np.abs(p[:, 1]))


def doorf(poly):
    return lambda p: np.maximum(poly(p), np.minimum(DLO(p) - .030, p[:, 2] - belt(p[:, 0])))


def doorj(poly):
    """Door outline for the jambs: same as doorf, without the seam between window and panel."""
    def fn(p):
        b = belt(p[:, 0])
        hi = np.c_[p[:, 0], p[:, 1], b + .10]
        up = np.minimum(np.minimum(DLO(p) - .030, p[:, 2] - b), np.maximum(DLO(hi) - .030, p[:, 2] - b - .10))
        return np.maximum(poly(p), up)
    return fn


def tailg(p):
    return np.maximum(np.maximum(np.abs(p[:, 1]) - .748, .655 - p[:, 2]), p[:, 0] + 2.715)


def tail(p):
    y = np.abs(p[:, 1])
    return np.maximum(np.maximum(np.abs(p[:, 2] - 1.055) - .150, .765 - y), p[:, 0] + 2.655)


def build(sc, res=.013):
    sk, sb = Skin(S.cab, 1.75, -.55, S.AXC, res=res), Skin(S.bed, -1.55, -2.35, lambda x: .92 + 0 * x, res=res)
    m, b = sk.mesh, sb.mesh
    _, m = clip(m, lambda p: np.maximum(np.maximum(p[:, 2] - .52 - .02 * sstep(2.2, 2.5, p[:, 0]), np.abs(p[:, 1]) - .80), p[:, 0] - 2.36))
    _, m = clip(m, metric(arch, sk.nrm))
    _, b = clip(b, metric(arch, sb.nrm))
    _, b = clip(b, lambda p: np.maximum(p[:, 2] - .60, np.abs(p[:, 1]) - .84))
    _, b = clip(b, lambda p: np.maximum(np.maximum(np.maximum(np.abs(p[:, 1]) - .800, 1.24 - p[:, 2]), p[:, 0] + 1.185), -2.735 - p[:, 0]))
    out = {}

    def take(m, name, fn, sk=sk, gap=GAP):
        a, m = sk.cut(m, fn, gap)
        out[name] = sk.fix(a)
        return m
    m = take(m, "hood", HOOD)
    for nm, poly in (("doorF", DOOR_F), ("doorR", DOOR_R)):
        for s, sd in (("L", 1), ("R", -1)):
            fn = doorf(poly)
            m = take(m, nm + s, lambda p, fn=fn, sd=sd: np.maximum(fn(p), .3 - sd * p[:, 1]))
    m = take(m, "bumpF", lambda p: np.maximum(1.98 + .55 * np.maximum(p[:, 2] - .60, 0) - p[:, 0], p[:, 2] - .905), gap=.004)
    out["body"] = sk.fix(m)
    b = take(b, "tailgate", tailg, sb)
    b = take(b, "flap", FLAP, sb)
    out["bed"] = sb.fix(b)

    def strip(m, regions, sk=sk):
        for mat, fn, gap in regions:
            a, m = sk.cut(m, fn, gap)
            if len(a.f):
                yield mat, sk.fix(a)
        yield "paint", sk.fix(m)

    def add(node, mat, a, depth=.018, r=.0024):
        if mat == "paint":
            paint_panel(sc, node, a, depth, r)
        elif mat in ("glass", "glassDark", "lens", "tailLens"):
            sc.add(node, mat, a)
            sc.add(node, "black", rim(a, .008, .001, 1))
        else:
            sc.add(node, mat, panel(a, .012, .0014))

    side = lambda f: (lambda p: np.maximum(f(p), .3 - np.abs(p[:, 1])))
    cowl = top_poly([(1.20, 0), (1.17, .6), (1.10, .79), (.90, .80), (.96, .66), (1.02, .35), (1.04, 0)], .01, 1.17)
    flare = lambda p: arch(p, ARCH + .052)
    for mat, a in strip(out["body"], [("glass", WSHIELD, .003), ("plastic", cowl, .002), ("glass", RWIN, .003), ("black", shift(RWIN, -.022), .001),
                                      ("black", side(lambda p: DLO(p) - .012), .001), ("plastic", flare, .003), ("lens", HEAD, .003), ("black", GRILL, .003),
                                      ("plastic", lambda p: p[:, 2] - .505, .003)]):
        if mat == "black" and (np.abs(a.v[:, 1]).min() < .1) and a.v[:, 0].max() > 2:
            sc.add("body", "black", rim(a, .05, .003))
            out["grill"] = a
        else:
            add("body", mat, a)
    for mat, a in strip(out["bumpF"], [("black", GRILL, .003), ("mesh", LOWG, .003), ("fog", FOG, .003), ("plastic", flare, .003), ("alu", lambda p: np.maximum(p[:, 2] - .545, np.abs(p[:, 1]) - .40), .003), ("plastic", lambda p: p[:, 2] - .535, .003)]):
        if mat == "black":
            sc.add("body", "black", rim(a, .05, .003))
            out["grill2"] = a
        elif mat in ("mesh", "fog"):
            sc.add("body", "black", rim(a, .045, .003))
            sc.add("body", "dark", offset(a, .045).flip())
        else:
            add("body", mat, a, .022, .003)

    sc.node("hood", (1.12, 0, 1.205), axis=[0, 0, 1], open=52)
    sc.node("tailgate", (-2.745, 0, .650), axis=[0, 0, 1], open=88)
    sc.node("flap", (-1.225, .91, 1.03), axis=[0, 1, 0], open=-100)
    for s, sd in (("L", 1), ("R", -1)):
        sc.node("doorF" + s, (1.02, sd * .870, .90), axis=[0, 1, 0], open=-sd * 66)
        sc.node("doorR" + s, (-.028, sd * .872, .90), axis=[0, 1, 0], open=-sd * 68)
    add("hood", "paint", out["hood"], .024)
    for k in ("doorFL", "doorFR", "doorRL", "doorRR"):
        fr = k[4] == "F"
        lean = lambda p: .06 * (p[:, 2] - 1.24)
        wx = (lambda p: .005 - p[:, 0] - lean(p)) if fr else (lambda p: p[:, 0] + .095 + lean(p))
        win = lambda p, wx=wx: np.maximum(DLO(p) + .008, wx(p))
        for mat, a in strip(out[k], [("glass", win, .003), ("black", lambda p: np.maximum(DLO(p) - .012, .3 - np.abs(p[:, 1])), .001)]):
            if mat == "glass":
                g = sc.node("win" + k[4:], (0, 0, 0), parent=k, slide=[0, -.42, .0])
                g.pivot = sc.nodes[k].pivot.copy()
                sc.add("win" + k[4:], "glass", a)
            else:
                add(k, mat, a, .024)
                if mat == "paint":
                    lo, _ = clip(a, lambda p: p[:, 2] - S.BELT - .012)
                    out[k + "_p"] = lo
    for mat, a in strip(out["bed"], [("tailLens", tail, .003), ("plastic", flare, .003), ("plastic", lambda p: 1.2555 - p[:, 2], .002)], sb):
        add("body", mat, a, .020)
    for mat, a in strip(out["tailgate"], [("plastic", lambda p: 1.2555 - p[:, 2], .002)], sb):
        add("tailgate", mat, a, .024)
        if mat == "paint":
            out["gate_p"] = a
    paint_panel(sc, "flap", out["flap"], .012)
    return sk, sb, out
