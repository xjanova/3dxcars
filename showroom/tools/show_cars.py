"""Four show cars built from one parametric body: closed panels, dark glass, light wheels."""
import sys, time
import numpy as np
from carkit.geom import *
from carkit.skin import *
from carkit.parts import *
from carkit.glb import Scene, write
from carkit import ao
from s7_inner import quad_x


def body_of(c):
    W0, Sec, Zt, Zb, Rf = (Prof(c[k], s) for k, s in (("W", .15), ("sec", .035), ("Zt", .10), ("Zb", .08), ("Rf", c.get("rs", .10))))
    XF, XR, WR = c["XF"], c["XR"], c["WR"]
    fx, fk, fp, fz, ft = c["front"]          # nose x, corner sweep, power, height of the tip, rake above it
    rx, rk, rp, rlo, rhi = c["rear"]
    g0, gk, belt = c["gw"]
    rl = c.get("rlean", (.0, 1.2))           # rear glass lean (dx per dz above z0)

    def f(p):
        x, y, z = p[:, 0], np.abs(p[:, 1]), p[:, 2]
        w = W0(x) + Sec(z)
        w = w - c.get("scoop", .015) * sstep(XR + .45, XR + .85, x) * sstep(XF - .45, XF - .85, x) * bell(z, c.get("sz", .5), .13)
        w = w + c.get("crease", .006) * bell(z, belt - .16, .045)
        for xw in (XF, XR):
            rr = np.hypot(x - xw, z - WR)
            w = w + c.get("flare", .02) * sstep(WR + .27, WR + .09, rr) * sstep(.28, .38, rr)
        top = Zt(x) - .03 * (y / .9) ** 2 * sstep(XF - .3, XF + .5, x) + c.get("bulge", .0) * bell(y, .62, .18) * sstep(XF - .6, XF, x) * sstep(fx, fx - .5, x)
        front = x - (fx - fk * (y / .9) ** fp - ft * np.maximum(z - fz, 0) ** 1.35 - .30 * np.maximum(.42 - z, 0) ** 1.3)
        rear = -(x - (rx + rk * (y / .9) ** rp + rlo * np.maximum(.72 - z, 0) + rhi * np.maximum(z - .95, 0)))
        low = smax(y - w, z - top, c.get("r1", .12))
        low = smax(low, front, .13)
        low = smax(low, rear, .09)
        low = smax(low, Zb(x) - z, .06)
        s = sstep(-1.0, .4, x)
        roof = z - (Rf(x + y * y * (.30 * s - .10 * (1 - s))) - .05 * y * y - .04 * y ** 4)
        gw = g0 - gk * (z - belt)
        gr = smax(roof, y - gw, c.get("r2", .10))
        gr = smax(gr, -(x - rx - .06 - rl[0] * np.maximum(z - rl[1], 0) - .10 * (y / .8) ** 3), .09)
        gr = smax(smax(gr, front + .05, .1), belt - .35 - z, .05)
        return smin(low, gr, c.get("blend", .06))
    return f


yz = lambda pts, r=.03: (lambda q: (lambda p: poly_sdf(q, p[:, 1], p[:, 2])))(round_poly(np.array([*pts, *[(-a, b) for a, b in pts[::-1]]], float), r))

CARS = {
    "x5": dict(paint="white", XF=1.45, XR=-1.45, WR=.375, TRACK=.815, rim=.262, tw=.245,
               W=[(2.5, .82), (2.1, .90), (1.45, .945), (.5, .925), (-.5, .928), (-1.45, .950), (-2.1, .915), (-2.6, .84)],
               sec=[(.1, -.08), (.28, -.055), (.42, -.03), (.60, -.01), (.82, .0), (.95, -.012), (1.06, -.055), (1.2, -.14)],
               Zt=[(2.6, .74), (2.35, .86), (2.0, .955), (1.5, 1.02), (1.0, 1.06), (0, 1.065), (-1.4, 1.075), (-2.6, 1.07)],
               Zb=[(2.6, .30), (2.2, .25), (1.5, .235), (-1.5, .235), (-2.2, .27), (-2.6, .36)],
               Rf=[(1.6, .74), (1.25, .97), (1.0, 1.115), (.65, 1.345), (.30, 1.545), (.05, 1.635), (-.4, 1.672), (-1.0, 1.655), (-1.6, 1.59), (-2.1, 1.50), (-2.6, 1.38)],
               front=(2.32, .36, 3.0, .68, .55), rear=(-2.42, .26, 3.4, .22, .10), gw=(.835, .36, 1.05), rlean=(.62, 1.06), sz=.55, r1=.11,
               dlo=[(.86, 1.075), (.55, 1.27), (.22, 1.445), (-.10, 1.525), (-.7, 1.545), (-1.35, 1.50), (-1.85, 1.40), (-1.95, 1.33), (-1.55, 1.13), (-1.0, 1.090)],
               doors=[[(1.0, 1.7), (.97, 1.06), (.99, .85), (.95, .36), (-.12, .34), (-.15, 1.06), (-.22, 1.7)],
                      [(-.22, 1.7), (-.15, 1.06), (-.12, .34), (-.78, .36), (-.95, .55), (-1.12, .86), (-1.18, 1.08), (-1.28, 1.7)]],
               pillars=[(-.165, .06)],
               hood=[(1.20, 0), (1.17, .4), (1.03, .74), (1.5, .79), (1.95, .74), (2.15, .5), (2.21, 0)], hz=.75,
               ws=[(1.05, 0), (1.02, .4), (.90, .735), (.55, .69), (.22, .615), (.16, .3), (.155, 0)], wz=1.05,
               rw=[(.60, 1.16), (.585, 1.30), (.52, 1.455), (0, 1.475)], rwx=-1.75, gate=(.70, .62),
               head=[(20, .735), (34, .765), (48, .815), (54, .835), (52, .785), (42, .735), (30, .700), (20, .695)], fx0=1.2,
               grill=[(-1, .50), (22, .50), (30, .46), (30, .36), (20, .32), (-1, .32)], bar=(.715, .022, 21), tail=("bar", .985, .026, .0)),
    "city": dict(paint="sky", XF=1.29, XR=-1.29, WR=.318, TRACK=.745, rim=.215, tw=.205,
                 W=[(2.3, .74), (1.9, .82), (1.29, .865), (.4, .850), (-.4, .853), (-1.29, .868), (-1.8, .835), (-2.2, .77)],
                 sec=[(.1, -.08), (.24, -.05), (.38, -.025), (.55, -.008), (.74, .0), (.86, -.012), (.97, -.05), (1.1, -.13)],
                 Zt=[(2.3, .62), (2.08, .76), (1.75, .87), (1.35, .945), (.95, .985), (0, .985), (-1.2, .995), (-2.3, .985)],
                 Zb=[(2.3, .26), (1.95, .21), (1.3, .19), (-1.3, .19), (-1.8, .24), (-2.2, .32)],
                 Rf=[(1.55, .66), (1.20, .90), (.98, 1.03), (.62, 1.27), (.32, 1.42), (.05, 1.49), (-.35, 1.515), (-.9, 1.50), (-1.4, 1.445), (-1.8, 1.36), (-2.2, 1.22)],
                 front=(2.06, .34, 2.7, .58, .62), rear=(-1.97, .25, 3.0, .20, .08), gw=(.765, .34, .98), rlean=(.42, 1.0), sz=.47, r1=.13, bulge=.02, r2=.12,
                 dlo=[(.80, 1.000), (.50, 1.185), (.22, 1.320), (-.05, 1.388), (-.55, 1.405), (-1.10, 1.375), (-1.48, 1.27), (-1.50, 1.20), (-1.2, 1.045), (-.8, 1.010)],
                 doors=[[(.90, 1.6), (.87, .98), (.89, .75), (.86, .30), (-.10, .28), (-.13, .98), (-.19, 1.6)],
                        [(-.19, 1.6), (-.13, .98), (-.10, .28), (-.70, .30), (-.86, .48), (-.99, .75), (-1.04, 1.0), (-1.12, 1.6)]],
                 pillars=[(-.14, .055)],
                 hood=[(1.13, 0), (1.10, .35), (.97, .66), (1.35, .72), (1.70, .69), (1.88, .48), (1.94, 0)], hz=.66,
                 ws=[(1.00, 0), (.97, .35), (.85, .665), (.5, .625), (.24, .565), (.19, .3), (.185, 0)], wz=.98,
                 rw=[(.55, 1.06), (.54, 1.20), (.47, 1.345), (0, 1.365)], rwx=-1.45, gate=(.60, .56),
                 head=[(25, .665), (35, .72), (47, .775), (53, .775), (51, .70), (43, .635), (33, .60), (25, .605)], fx0=1.05,
                 grill=[(-1, .42), (18, .42), (28, .39), (27, .30), (18, .265), (-1, .265)], bar=(.632, .016, 25), tail=("side", .90, .115, .56)),
    "van": dict(paint="white", XF=1.58, XR=-1.52, WR=.348, TRACK=.820, rim=.225, tw=.225,
                W=[(2.7, .84), (2.3, .905), (1.58, .945), (.5, .94), (-.5, .94), (-1.5, .945), (-2.2, .935), (-2.8, .90)],
                sec=[(.1, -.08), (.26, -.05), (.40, -.022), (.60, -.006), (.95, .0), (1.10, -.01), (1.25, -.05), (1.4, -.12)],
                Zt=[(2.7, .74), (2.45, .88), (2.2, .985), (1.9, 1.065), (1.6, 1.13), (0, 1.16), (-2.8, 1.16)],
                Zb=[(2.7, .30), (2.3, .23), (1.5, .205), (-1.6, .205), (-2.3, .25), (-2.7, .33)],
                Rf=[(2.2, .83), (1.95, 1.04), (1.72, 1.205), (1.35, 1.475), (1.0, 1.715), (.72, 1.86), (.40, 1.925), (-.2, 1.945), (-1.6, 1.935), (-2.3, 1.915), (-2.8, 1.88)],
                front=(2.46, .34, 3.0, .66, .52), rear=(-2.56, .16, 4.6, .16, .03), gw=(.90, .165, 1.14), rlean=(.10, 1.2), sz=.60, r1=.13, r2=.12, blend=.05,
                dlo=[(1.55, 1.165), (1.22, 1.405), (.92, 1.600), (.70, 1.695), (.40, 1.725), (-1.5, 1.735), (-2.25, 1.720), (-2.32, 1.62), (-2.32, 1.24), (-2.2, 1.185), (0, 1.165)],
                doors=[[(1.66, 2.1), (1.64, 1.15), (1.18, .80), (1.10, .36), (.62, .33), (.60, 1.15), (.58, 2.1)],
                       [(.56, 2.1), (.58, 1.15), (.60, .33), (-.72, .33), (-.76, 1.15), (-.78, 2.1)]],
                pillars=[(.585, .06), (-.76, .06)],
                hood=[(1.92, 0), (1.88, .4), (1.74, .76), (2.02, .80), (2.22, .72), (2.33, .5), (2.37, 0)], hz=.78,
                ws=[(1.78, 0), (1.75, .4), (1.63, .795), (1.2, .765), (.84, .705), (.76, .3), (.75, 0)], wz=1.13,
                rw=[(.70, 1.22), (.69, 1.45), (.655, 1.70), (0, 1.72)], rwx=-2.2, gate=(.79, .60),
                head=[(26, .765), (36, .79), (48, .845), (55, .90), (54, .82), (46, .755), (36, .715), (26, .705)], fx0=1.45,
                grill=[(-1, .56), (24, .56), (33, .52), (33, .38), (22, .33), (-1, .33)], bar=(.735, .020, 26), tail=("side", 1.12, .20, .80), rail=True),
    "gt": dict(paint="red", XF=1.325, XR=-1.325, WR=.345, TRACK=.815, rim=.255, tw=.265,
               W=[(2.5, .78), (2.0, .905), (1.325, .945), (.4, .905), (-.4, .915), (-1.325, .970), (-1.9, .935), (-2.4, .84)],
               sec=[(.08, -.08), (.18, -.05), (.32, -.03), (.50, -.012), (.66, .0), (.76, -.006), (.86, -.045), (.98, -.14)],
               Zt=[(2.5, .46), (2.25, .575), (1.9, .70), (1.45, .795), (1.0, .845), (.5, .865), (-.6, .885), (-1.4, .925), (-1.95, .925), (-2.4, .885)],
               Zb=[(2.5, .20), (2.1, .145), (1.4, .125), (-1.3, .125), (-1.9, .18), (-2.4, .30)],
               Rf=[(1.3, .60), (1.0, .765), (.75, .895), (.40, 1.085), (.05, 1.235), (-.25, 1.285), (-.6, 1.272), (-1.0, 1.19), (-1.5, 1.045), (-1.95, .915), (-2.4, .76)],
               front=(2.22, .42, 2.5, .48, .70), rear=(-2.27, .28, 3.0, .26, .14), gw=(.775, .46, .88), rlean=(.9, .95), sz=.42, r1=.13, bulge=.035, flare=.026, crease=.004,
               dlo=[(.60, .895), (.36, 1.030), (.08, 1.155), (-.22, 1.210), (-.55, 1.200), (-.90, 1.120), (-1.18, 1.010), (-1.22, .965), (-.8, .915)],
               doors=[[(.74, 1.5), (.72, .87), (.80, .68), (.80, .26), (-.55, .24), (-.66, .50), (-.66, .90), (-.70, 1.5)]],
               pillars=[(-.72, .05)],
               hood=[(.86, 0), (.84, .35), (.78, .66), (1.3, .69), (1.75, .66), (1.98, .45), (2.05, 0)], hz=.52,
               ws=[(.72, 0), (.70, .3), (.60, .640), (.30, .590), (.02, .515), (-.03, .25), (-.04, 0)], wz=.84,
               rwt=[(-.60, 0), (-.61, .25), (-.66, .47), (-1.1, .485), (-1.55, .47), (-1.66, .25), (-1.68, 0)], gate=(.62, .80),
               head=[(29, .565), (38, .605), (49, .665), (54, .685), (52, .645), (44, .585), (35, .545), (29, .54)], fx0=1.15,
               grill=[(-1, .40), (20, .40), (34, .37), (36, .28), (24, .21), (-1, .205)], bar=None, tail=("bar", .800, .027, .0), diff=True),
}


def build(name):
    c = CARS[name]
    XF, XR, WR = c["XF"], c["XR"], c["WR"]
    f = body_of(c)
    zc = c["gw"][2] - .28
    ax = Prof([(3, zc - .22), (XF - .1, zc - .12), (.5, zc), (XR + .3, zc), (-3, zc - .06)], .2)
    sk = Skin(f, c["front"][0] - .82, c["rear"][0] + .85, ax, res=.017)
    sc = Scene()
    sc.node("body")
    A = lambda m, *a: sc.add("body", m, *a)
    m = sk.mesh
    arch = lambda p: np.maximum(np.minimum(np.hypot(p[:, 0] - XF, p[:, 2] - WR - .008), np.hypot(p[:, 0] - XR, p[:, 2] - WR - .008)) - WR - .030, .5 - np.abs(p[:, 1]))
    _, m = clip(m, metric(arch, sk.nrm))
    low, _ = clip(m, lambda p: p[:, 2] - .17 - 9 * (np.abs(p[:, 1]) > .7))
    A("dark", offset(m, .014).flip())
    glass, black, regions = [], [], []
    DLO = side_poly(c["dlo"], .024)
    sidey = lambda g: (lambda p: np.maximum(g(p), .32 - np.abs(p[:, 1])))
    WS = top_poly(c["ws"], .03, c["wz"])
    if "rw" in c:
        q = yz(c["rw"], .035)
        RW = lambda p: np.maximum(q(p), p[:, 0] - c["rwx"])
    else:
        RW = top_poly(c["rwt"], .035, .86)

    def cutout(m, fn, mat, gap=.003, r=.0016, back=True):
        a, m = sk.cut(m, fn, gap)
        if len(a.f):
            A(mat, sk.fix(a), rim(sk.fix(a), .006, r, 1))
        return m
    HEAD = fan_poly(c["head"], c["fx0"], .012)
    m = cutout(m, WS, "glassDark")
    m = cutout(m, RW, "glassDark")
    g, m = sk.cut(m, sidey(DLO), .003)
    for px, w in c["pillars"]:
        b, g = clip(g, lambda p: np.abs(p[:, 0] - px + .05 * (p[:, 2] - c["gw"][2])) - w / 2)
        A("black", sk.fix(b))
    A("glassDark", sk.fix(g), rim(sk.fix(g), .006, .0016, 1))
    # lamps
    h, m = sk.cut(m, HEAD, .003)
    h = sk.fix(h)
    A("black", offset(h, .006).flip())
    A("lens", h)
    gH = metric(HEAD, sk.nrm)
    drl, rest = clip(h, lambda p: np.abs(gH(p) + .012) - .0045)
    A("led", offset(drl, .002).flip())
    for s in (-1, 1):
        a = np.array(c["head"])[:, 0]
        for k in (.42, .62):
            ang = np.radians(a.min() + (a.max() - a.min()) * k)
            i = np.argmin(np.abs(np.arctan2(np.abs(h.v[:, 1]), h.v[:, 0] - c["fx0"]) - ang) + 9 * (h.v[:, 1] * s < 0) + .6 * np.abs(h.v[:, 2] - np.interp(np.degrees(ang), [a.min(), a.max()], [np.array(c["head"])[:, 1].min() + .045, np.array(c["head"])[:, 1].max() - .035])))
            A("beam", lathe([(0, .006), (.012, .004), (.018, -.004)], 16, "x").rot("z", s * 24).move(*(h.v[i] - h.n[i] * .004)))
    if c["bar"]:
        z, w, ang = c["bar"]
        m = cutout(m, fan_poly([(-1, z + w / 2), (ang, z + w / 2), (ang, z - w / 2), (-1, z - w / 2)], c["fx0"], .002), "led", .002, .001)
    kind, tz, tw, ty = c["tail"]
    if kind == "bar":
        T = lambda p: np.maximum(np.abs(p[:, 2] - tz - .015 * sstep(.4, .9, np.abs(p[:, 1]))) - tw, p[:, 0] - c["rear"][0] - .42)
    else:
        T = lambda p: np.maximum(np.maximum(np.abs(p[:, 2] - tz) - tw, ty - np.abs(p[:, 1])), p[:, 0] - c["rear"][0] - .30)
    t, m = sk.cut(m, T, .003)
    t = sk.fix(t)
    A("tailLens", t)
    A("dark", offset(t, .010).flip())
    if kind == "bar":
        b, _ = clip(t, lambda p: np.abs(p[:, 2] - tz - .015 * sstep(.4, .9, np.abs(p[:, 1]))) - tw * .32)
    else:
        b, _ = clip(t, lambda p: np.abs(metric(T, sk.nrm)(p) + .018) - .006)
    A("tail", offset(b, .004).flip())
    # grille, sills, diffuser
    g_, m = sk.cut(m, fan_poly(c["grill"], c["fx0"], .014), .003)
    g_ = sk.fix(g_)
    A("black", rim(g_, .035, .003))
    A("dark", offset(g_, .035).flip())
    zs = np.array(c["grill"])[:, 1]
    for z in np.linspace(zs.min() + .03, zs.max() - .03, 4):
        ln, _ = clip(g_, lambda p: np.abs(p[:, 2] - z) - .004)
        A("plastic", offset(ln, .012).flip())
    zb = c["Zb"][2][1]
    m = cutout(m, lambda p: np.maximum(p[:, 2] - zb - .075 - .11 * sstep(XR - .55, XR - .8, p[:, 0]), -9 + 0 * p[:, 0]), "plastic", .003)
    # shut lines
    panels = [top_poly(c["hood"], .035, c["hz"])] + [sidey(side_poly(d, .03)) for d in c["doors"]]
    gy, gz = c["gate"]
    gx = c["rear"][0] + c.get("gx", .40)
    q2 = yz([(gy, gz), (gy + .02, 1.0 if "rw" in c else .9), (gy - .02, 2.4)], .05)
    panels.append(lambda p: np.maximum(q2(p), p[:, 0] - gx))
    for fn in panels:
        a, m = sk.cut(m, fn, .0045)
        a = sk.fix(a)
        paint_panel(sc, "body", a, .013, .002)
    paint_panel(sc, "body", sk.fix(m), .013, .002)
    A("under", box((XF + XR) / 2, 0, zb + .03, XF - XR + 1.0, 1.5, .05, .02))
    for x in (XF, XR):
        for s in (-1, 1):
            A("dark", lathe([(WR + .035, .52), (WR + .035, .90)], 28, "y", arc=(-15, 195)).move(x, 0, WR).scale(1, s, 1).flip())
            A("dark", lathe([(WR + .035, .52), (.10, .52)], 28, "y", arc=(-15, 195)).move(x, 0, WR).scale(1, s, 1))
    # mirrors, handles
    bx, bz = c["dlo"][0]
    for s in (-1, 1):
        y = c["gw"][0] + .155
        A("paint", blob(lambda p: sd_ell(np.c_[p[:, 0], np.abs(p[:, 1]), p[:, 2]], (bx - .10, y, bz + .075), (.085, .115, .066)), (bx - .2, min(s * (y - .13), s * (y + .13)), bz - .01), (bx + .02, max(s * (y - .13), s * (y + .13)), bz + .16), .014))
        A("mirror", extrude(rrect(.17, .09, .03), .004, .001, "x").move(bx - .172, s * y, bz + .076))
        A("black", box(bx - .168, s * y, bz + .076, .010, .178, .098, .004), tube([(bx - .09, s * (y - .16), bz + .01), (bx - .09, s * (y - .07), bz + .045)], .018, 8, 4))
        for d in c["doors"]:
            d = np.array(d)
            hx = d[:, 0].min() + .22 if len(c["doors"]) > 1 else d[:, 0].min() + .24
            hz = c["gw"][2] - .125
            lo, hi = np.array([[hx, s * .4, hz]]), np.array([[hx, s * 1.3, hz]])
            for _ in range(26):
                mm = (lo + hi) / 2
                lo, hi = (mm, hi) if f(mm)[0] < 0 else (lo, mm)
            A("chrome", extrude(rrect(.18, .026, .012), .014, .004, "y").move(hx, lo[0, 1], hz))
    if c.get("rail"):
        for s in (-1, 1):
            y = .952
            A("dark", box(-1.42, s * (y - .022), 1.03, 1.30, .024, .016, .003))
    if c.get("diff"):
        A("plastic", *[box(-2.12, y, .20, .26, .010, .11, .003) for y in (-.36, -.18, 0, .18, .36)])
        for s in (-1, 1):
            A("chrome", tube([(-2.10, s * .56, .27), (-2.27, s * .56, .275)], .045, 20, 3, False, False))
            A("dark", cyl((-2.24, s * .56, .275), .043, .01, "x"))
    # plates and badge
    for nm, sg in (("plateF", 1), ("plateR", -1)):
        z = zs.mean() if sg > 0 else (.70 if "rw" in c else .55)
        lo, hi = 1.2, 3.2
        for _ in range(26):
            mm = (lo + hi) / 2
            lo, hi = (mm, hi) if f(np.array([[sg * mm, 0, z]]))[0] < 0 else (lo, mm)
        x = sg * (lo + .008)
        sc.node(nm, (x, 0, z))
        q = quad_x(.34, .11)
        sc.add(nm, "plate", (q if sg < 0 else q.rot("z", 180)).move(x + sg * .0036, 0, z))
        A("black", extrude(rrect(.352, .122, .012), .012, .002, "x").move(x - sg * .003, 0, z))
    # wheels
    first = None
    for nm, x, s in (("wheelFL", XF, 1), ("wheelFR", XF, -1), ("wheelRL", XR, 1), ("wheelRR", XR, -1)):
        n = sc.node(nm, (x, s * c["TRACK"], WR))
        if first is None:
            wheel_simple(lambda m, *a: sc.add(nm, m, *[q.move(x, c["TRACK"], WR) for q in a]), WR, c["rim"], c["tw"], 5 if name != "city" else 6, ("gunmetal", "machined") if name in ("gt", "x5") else ("alu", "alu"))
            first = nm
        else:
            n.instances = first
            n.rotz = 180 if s < 0 else 0
    return sc


for name in [a for a in sys.argv[1:] if a in CARS] or CARS:
    t = time.time()
    sc = build(name)
    keys = [(n.name, m) for n in sc.nodes.values() for m in n.parts]
    ms = [join(sc.nodes[a].parts[b]) for a, b in keys]
    AO = None
    if "noao" not in sys.argv:
        SEE = ("lens", "tailLens")
        v = ao.bake([m for (a, b), m in zip(keys, ms) if b not in SEE], ms, vox=.018, rays=32)
        AO = {k: np.clip(.18 + 1.0 * a, 0, 1) for k, a in zip(keys, v)}
    print(name, write("raw/%s_raw.glb" % name, sc, AO), "tris", round(time.time() - t, 1), "s", CARS[name]["paint"])
