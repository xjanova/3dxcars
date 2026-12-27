"""NEXARA S7 exterior: shut lines, glass, lights, closures."""
import numpy as np
from carkit.geom import *
from carkit.skin import *
import s7_shape as S

GAP = .0042


def belt(x):
    return np.interp(x, [-2.0, -1.5, -.8, 0, .6, 1.0], [1.075, 1.03, .995, .972, .966, .966])


DLO = side_poly([(.93, .968), (.60, 1.135), (.28, 1.272), (0, 1.338), (-.40, 1.358), (-.80, 1.335), (-1.20, 1.255), (-1.55, 1.150), (-1.80, 1.062),
                 (-1.45, 1.028), (-.8, .995), (0, .972), (.6, .966)], .022)
DOOR_F = side_poly([(.985, 1.5), (.955, .97), (.985, .78), (.965, .50), (.90, .285), (-.17, .272), (-.185, .60), (-.235, .97), (-.30, 1.5)], .03)
DOOR_R = side_poly([(-.30, 1.5), (-.235, .97), (-.185, .60), (-.17, .272), (-.80, .272), (-.955, .36), (-1.03, .52), (-1.12, .70), (-1.235, .86), (-1.30, 1.0), (-1.36, 1.5)], .03)
HOOD = top_poly([(1.235, 0), (1.215, .30), (1.15, .55), (1.075, .70), (1.30, .735), (1.65, .74), (1.95, .705), (2.12, .60), (2.205, .40), (2.24, .18), (2.25, 0)], .035, .6)
WSHIELD = top_poly([(1.075, 0), (1.055, .30), (.98, .57), (.915, .70), (.60, .665), (.34, .615), (.20, .575), (.255, .40), (.285, .2), (.29, 0)], .03, .9)
ROOFGL = top_poly([(.17, 0), (.165, .25), (.125, .50), (-.30, .515), (-.85, .485), (-.90, .25), (-.905, 0)], .035, 1.2)
HATCH_T = top_poly([(-1.03, 0), (-1.02, .25), (-1.0, .505), (-1.30, .535), (-1.70, .57), (-2.05, .66), (-2.35, .76), (-2.8, .80), (-3.2, .80), (-3.2, 0)], .04)
RGLASS = top_poly([(-1.075, 0), (-1.065, .25), (-1.05, .455), (-1.40, .485), (-1.75, .505), (-2.02, .50), (-2.10, .25), (-2.12, 0)], .035, .9)
FLAP = side_poly(rrect(.17, .13, .035) + [-1.93, .80], .01, 1)

ARCH = .385


def arch(p):
    d = np.minimum(np.hypot(p[:, 0] - S.XF, p[:, 2] - S.WR - .008), np.hypot(p[:, 0] - S.XR, p[:, 2] - S.WR - .008)) - ARCH
    return np.maximum(d, .55 - np.abs(p[:, 1]))


def doorf(poly):
    def fn(p):
        up = np.minimum(DLO(p) - .001, p[:, 2] - belt(p[:, 0]))
        return np.maximum(poly(p), up)
    return fn


def doorj(poly):
    """Door outline for the jambs: same as doorf, without the seam between window and panel."""
    def fn(p):
        b = belt(p[:, 0])
        hi = np.c_[p[:, 0], p[:, 1], b + .07]
        up = np.minimum(np.minimum(DLO(p) - .001, p[:, 2] - b), np.maximum(DLO(hi) - .001, p[:, 2] - b - .07))
        return np.maximum(poly(p), up)
    return fn


def hatch(p):
    return smax(HATCH_T(p), .705 - p[:, 2], .06)


# lamps are drawn around the nose / tail as (angle, height)
HEAD = fan_poly([(23, .628), (32, .655), (41, .690), (49, .725), (53.5, .752), (50, .722), (44, .668), (36, .628), (28, .606), (22, .607)], 1.30, .010)
BAR_F = fan_poly([(-1, .622), (24, .622), (24, .606), (-1, .606)], 1.30, .002)
GRILL = fan_poly([(-1, .425), (18, .425), (30, .418), (36, .37), (33, .30), (20, .275), (-1, .272)], 1.30, .012)
VENT = fan_poly([(44.6, .545), (46.4, .555), (48.8, .44), (46.6, .335), (44.0, .335), (44.8, .44)], 1.30, .008)
TAIL = lambda p: np.maximum(np.abs(p[:, 2] - .868 - .018 * sstep(.4, .95, np.abs(p[:, 1]))) - .030 + .012 * sstep(.75, 1.0, np.abs(p[:, 1])), p[:, 0] + 2.16)
DIFF = fan_poly([(-1, .46), (28, .455), (40, .42), (47, .34), (47, .0), (-1, .0)], -1.35, .02, front=False)
PLATE_R = lambda p: np.maximum(np.maximum(np.abs(p[:, 1]) - .27, np.abs(p[:, 2] - .60) - .075), p[:, 0] + 2.2)


def build(sc, res=.013):
    """Adds every exterior node. Returns the skin and the bare door/hood/hatch skins."""
    sk = Skin(S.body, 1.55, -1.65, S.AX, res=res)
    m = sk.mesh
    # floor opening: the real underbody is modelled separately
    _, m = clip(m, lambda p: np.maximum(np.maximum(p[:, 2] - .20 - .12 * sstep(-1.9, -2.5, p[:, 0]), np.abs(p[:, 1]) - .84), -p[:, 2]))
    _, m = clip(m, metric(arch, sk.nrm))
    out = {}

    def take(name, fn, gap=GAP):
        nonlocal m
        a, m = sk.cut(m, fn, gap)
        out[name] = sk.fix(a)

    take("hood", HOOD)
    take("hatch", hatch)
    for nm, poly in (("doorF", DOOR_F), ("doorR", DOOR_R)):
        for s, sd in (("L", 1), ("R", -1)):
            fn = doorf(poly)
            take(nm + s, lambda p, fn=fn, sd=sd: np.maximum(fn(p), .3 - sd * p[:, 1]))
    take("flap", FLAP)
    bumper = lambda p: np.maximum(1.86 + .22 * (p[:, 2] - .5) - p[:, 0], p[:, 2] - .735)
    rbump = lambda p: np.maximum(p[:, 0] + 1.90, p[:, 2] - .70)
    take("bumpF", bumper, .003)
    take("bumpR", rbump, .003)
    out["body"] = sk.fix(m)

    def strip(node, m, regions, depth=.016, r=.0022):
        """Peel material regions off a panel; the rest is paint."""
        for mat, fn, gap in regions:
            a, m = sk.cut(m, fn, gap)
            if len(a.f):
                a = sk.fix(a)
                yield mat, a
        yield "paint", sk.fix(m)

    def add(node, mat, a, depth=.016, r=.0022):
        if mat == "paint":
            paint_panel(sc, node, a, depth, r)
        elif mat in ("glass", "glassDark", "lens", "tailLens"):
            sc.add(node, mat, a)
            sc.add(node, "black", rim(a, .008, .001, 1))
        else:
            sc.add(node, mat, panel(a, .010, .0012))

    # --- body shell
    dlo_band = shift(DLO, -.0)
    side = lambda f: (lambda p: np.maximum(f(p), .3 - np.abs(p[:, 1])))
    cowl = top_poly([(1.30, 0), (1.25, .55), (1.1, .74), (.92, .74), (1.0, .57), (1.06, .3), (1.08, 0)], .01, .85)
    for mat, a in strip("body", out["body"], [
            ("glass", WSHIELD, .003), ("plastic", cowl, .002), ("glassDark", ROOFGL, .003),
            ("glass", side(lambda p: np.maximum(DLO(p) + .012, p[:, 0] + 1.37)), .003),
            ("black", side(lambda p: DLO(p) - .004), .001),
            ("tailLens", TAIL, .003), ("lens", HEAD, .003), ("black", shift(HEAD, -.0), .001)]):
        add("body", mat, a)
    for mat, a in strip("bumpF", out["bumpF"], [("lens", HEAD, .003), ("led", BAR_F, .002), ("mesh", GRILL, .003), ("plastic", VENT, .002),
                                               ("plastic", lambda p: p[:, 2] - .245, .003)]):
        if mat == "mesh":
            sc.add("body", "black", rim(a, .05, .003))
            sc.add("body", "dark", offset(a, .05).flip())
            out["grill"] = a
        else:
            add("body", mat, a, .02, .003)
    for mat, a in strip("bumpR", out["bumpR"], [("plastic", DIFF, .003), ("tailLens", TAIL, .003)]):
        add("body", mat, a, .02, .003)

    # --- closures
    piv = {"hood": (1.13, 0, .90), "hatch": (-1.03, 0, 1.385), "flap": (-1.845, .95, .80)}
    sc.node("hood", piv["hood"], axis=[0, 0, 1], open=62)
    sc.node("hatch", piv["hatch"], axis=[0, 0, 1], open=-68)
    sc.node("flap", piv["flap"], axis=[0, 1, 0], open=95)
    for s, sd in (("L", 1), ("R", -1)):
        sc.node("doorF" + s, (.945, sd * .885, .62), axis=[0, 1, 0], open=-sd * 66)
        sc.node("doorR" + s, (-.215, sd * .905, .62), axis=[0, 1, 0], open=-sd * 64)
    for mat, a in strip("hood", out["hood"], []):
        add("hood", mat, a, .022)
        out["hood_p"] = a
    for mat, a in strip("hatch", out["hatch"], [("glass", RGLASS, .003), ("tailLens", TAIL, .003), ("black", lambda p: shift(RGLASS, -.02)(p), .001)]):
        add("hatch", mat, a, .022)
        if mat == "paint":
            out["hatch_p"] = a
    paint_panel(sc, "flap", out["flap"], .012)
    for k in ("doorFL", "doorFR", "doorRL", "doorRR"):
        nm = k
        fr = k[4] == "F"
        wx = (lambda p: -.195 - p[:, 0] - .10 * (p[:, 2] - .97)) if fr else (lambda p: np.maximum(p[:, 0] + .275 + .10 * (p[:, 2] - .97), -1.315 - p[:, 0]))
        win = lambda p, wx=wx: np.maximum(DLO(p) + .012, wx(p))
        for mat, a in strip(nm, out[k], [("glass", win, .003), ("black", lambda p: np.maximum(DLO(p) - .004, .3 - np.abs(p[:, 1])), .001)]):
            if mat == "glass":
                g = sc.node("win" + k[4:], (0, 0, 0), parent=nm, slide=[-.01, -.40, .0])
                g.pivot = sc.nodes[nm].pivot.copy()
                sc.add("win" + k[4:], "glass", a)
            else:
                add(nm, mat, a, .022)
                if mat == "paint":
                    out[k + "_p"] = a
    return sk, out
