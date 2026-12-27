"""VELORA TREK interior, diesel engine bay, cargo bed, ladder chassis, wheels, lamps."""
import numpy as np
from carkit.geom import *
from carkit.parts import *
from carkit.cabin import *
from carkit.skin import *
import s7_inner as I
import trek_shape as S
import trek_body as B

DRV = -.37
FL = .600


def build(sc, sk, sb, P, fast=False):
    res = .013 if fast else .0095
    jambs(sc, sk, sb, P)
    doors(sc, sk, P)
    trims(sc, sk, sb, P)
    cabin(sc, sk, res)
    bay(sc, sk, P)
    cargo(sc, sb, P)
    chassis(sc)
    wheels(sc)
    lamps(sc, sk, sb, P)
    outside(sc, sk, sb)


def jambs(sc, sk, sb, P):
    for s in "LR":
        for d, poly in (("doorF", B.DOOR_F), ("doorR", B.DOOR_R)):
            j = ring_band(sk, P[d + s], B.doorj(poly), .058, .050)
            lo, hi = clip(j, lambda p: p[:, 2] - S.BELT + .01)
            sc.add("body", "paint", lo)
            sc.add("body", "trim", hi)
            sc.add("body", "seal", rim(j, .05, .002, 1))
    sc.add("body", "paint", panel(ring_band(sk, P["hood"], B.HOOD, .055, .042), .05, .002))


def doors(sc, sk, P):
    for s, sd in (("L", 1), ("R", -1)):
        for d, poly, x0, x1, fr in (("doorF", B.DOOR_F, -.035, 1.04, True), ("doorR", B.DOOR_R, -.97, -.035, False)):
            k = d + s
            at = door_card(sk, P[k + "_p"], B.doorf(poly), lambda p, poly=poly, sd=sd: np.maximum(poly(p), .3 - sd * p[:, 1]), x0, x1, B.belt, sc, k, sd,
                           arm=(.915, .970), zlo=.545, deep=.085, ins="leather2", accent="orange", top_mat="trim")
            door_hardware(sc, k, at, sd, x0, x1, B.belt, (.915, .970), fr, zsp=.665)
            hx = x0 + .165
            c = np.array([[hx, sd * .5, 1.075]])
            lo, hi = c.copy(), c + [0, sd * .8, 0]
            for _ in range(30):
                m = (lo + hi) / 2
                lo, hi = (m, hi) if sk.f(m)[0] < 0 else (lo, m)
            y = lo[0, 1]
            sc.add(k, "dark", extrude(rrect(.125, .052, .024), .003, .001, "y").move(hx, y + sd * .0012, 1.072))
            sc.add(k, "chrome", tube([(hx - .098, y - sd * .004, 1.075), (hx - .085, y + sd * .030, 1.075), (hx + .085, y + sd * .030, 1.075), (hx + .098, y - sd * .004, 1.075)], .0105, 12, 24))
            sc.add(k, "steel", cyl((x1 - .010, sd * .845, .72), .013, .08, "z"), cyl((x1 - .010, sd * .845, 1.02), .013, .08, "z"))


def trims(sc, sk, sb, P):
    b = P["body"]
    m, _ = clip(b, lambda p: np.maximum(np.maximum(S.BELT - .03 - p[:, 2], p[:, 0] - .34), -1.5 - p[:, 0]))
    for f in (B.WSHIELD, B.RWIN, B.DLO):
        _, m = clip(m, lambda p, f=f: f(p) - .008)
    sc.add("body", "liner", panel(offset(m, .034), .030, .004))
    I.a_pillar(sc, sk, [(.93, .735), (.70, .712), (.46, .655), (.36, .625)], [(.875, 1.247), (.63, 1.440), (.43, 1.605), (.30, 1.680)])
    low, _ = clip(b, lambda p: np.maximum(np.maximum(p[:, 2] - S.BELT, p[:, 0] - 1.06), -1.5 - p[:, 0]))
    sc.add("body", "trim", offset(low, .052))
    fr, _ = clip(b, lambda p: np.maximum(1.06 - p[:, 0], p[:, 2] - 1.19))
    sc.add("body", "dark", offset(fr, .020))
    sc.add("body", "dark", offset(P["bumpF"], .024))
    sc.add("body", "dark", offset(clip(P["bed"], lambda p: p[:, 2] - .80)[0], .016))
    # cab back wall below the rear window, seen from the bed gap
    A2 = lambda m, *a: sc.add("body", m, *a)
    A2("trim", box(-1.030, 0, .93, .030, 1.52, .66, .012))


def cabin(sc, sk, res):
    A = sc.add
    b = lambda m, *a: sc.add("body", m, *a)
    tub_floor(sc, "body", -1.05, 1.10, .815, FL, .085, .15)
    sill(sc, "body", -.86, 1.02, .825, .455, .640, .10)
    mats(sc, "body", FL, [(.50, .42), (.50, -.42), (-.28, .42), (-.28, -.42)], .40, .44, "rubber")
    b("carpet", grid(.90, 1.16, -.78, .78, lambda X, Y: FL + (X - .90) * 1.25, 8, 8))
    ztop = 1.215

    def dash(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        ay = np.abs(y)
        xb = x + .07 * (ay / .8) ** 2
        up = sd_box(np.c_[xb, y, z], (.90, 0, ztop - .062), (.205, .80, .060), .034)
        lo = sd_box(np.c_[xb + .25 * (z - .98), y, z], (.89, 0, .975), (.155, .79, .105), .034)
        hood = sd_box(np.c_[xb, y - DRV, z], (.755, 0, ztop - .004), (.080, .20, .024), .020)
        d = smin(up, lo, .02)
        # stepped shelf on the passenger side
        d = smax(d, -sd_box(np.c_[xb, y - .43, z], (.66, 0, ztop - .040), (.10, .27, .018), .010), .012)
        stack = sd_box(np.c_[xb + .25 * (z - .98), y, z], (.80, 0, .93), (.13, .135, .21), .035)
        return smin(smin(d, hood, .03), stack, .03)

    D = blob(dash, (.50, -.82, .68), (1.14, .82, 1.27), res * 1.3)
    D, _ = clip(D, lambda p: np.abs(p[:, 1]) - .795)
    top, low = clip(D, lambda p: 1.082 - p[:, 2])
    b("trim", top)
    band, rest = clip(low, lambda p: np.maximum(1.022 - p[:, 2], .30 - np.abs(p[:, 1] + 0) * 1.0 - .1))
    b("leather2", band)
    b("trim", rest)

    def face_x(y, z):
        lo, hi = .30, .90
        for _ in range(26):
            m = (lo + hi) / 2
            lo, hi = (lo, m) if dash(np.array([[m, y, z]]))[0] < 0 else (m, hi)
        return lo
    ys = np.linspace(-.775, .775, 60)
    for z, h, mat, off in ((1.082, .006, "orange", .002), (1.020, .004, "alu", .002)):
        X = np.array([face_x(y, z) for y in ys]) - off
        R = [[(X[i] + .006, ys[i], z - h / 2), (X[i], ys[i], z - h / 2 + .001), (X[i], ys[i], z + h / 2 - .001), (X[i] + .006, ys[i], z + h / 2)] for i in range(60)]
        b(mat, loft(np.array(R)[::-1], closed=False, caps=False, crease=50))
    # round corner vents, square centre vents
    for y in (-.67, .67):
        x = face_x(y, 1.145)
        b("alu", lathe([(.046, .008), (.054, .002), (.056, -.012)], 36, "x").scale(-1, 1, 1).move(x, y, 1.145))
        b("black", lathe([(0, 0), (.046, 0)], 30, "x").scale(-1, 1, 1).move(x, y, 1.145))
        b("plastic", *[box(x - .006, y, 1.145 + k, .006, .080 - abs(k) * .7, .003, .001) for k in (-.022, -.008, .008, .022)])
    for y in (-.095, .095):
        x = face_x(y, 1.00)
        b("alu", box(x + .004, y, .985, .020, .118, .058, .008))
        b("black", box(x + .000, y, .985, .020, .108, .048, .005))
        b("plastic", *[box(x - .010, y, .985 + k, .006, .100, .003, .001) for k in (-.014, 0, .014)])
    # ---- screens
    sc.node("screenC", (.612, 0, 1.146))
    b("black", extrude(rrect(.300, .190, .014), .016, .004, "x").rot("y", 7).move(.627, 0, 1.146))
    A("screenC", "screen", I.quad_x(.284, .172).rot("y", 7).move(.6178, 0, 1.146))
    sc.node("screenD", (.618, DRV, 1.184))
    b("black", extrude(rrect(.34, .128, .020), .012, .003, "x").rot("y", 14).move(.632, DRV, 1.177))
    A("screenD", "screen", I.quad_x(.322, .112).rot("y", 14).move(.6248, DRV, 1.1775))
    # climate knobs and switch rows
    x = face_x(0, .885)
    b("black", box(x + .002, 0, .885, .016, .245, .058, .006))
    for y in (-.088, 0, .088):
        b("alu", lathe([(0, .030), (.018, .030), (.0225, .026), (.0235, 0)], 30, "x").scale(-1, 1, 1).move(x - .004, y, .885))
        b("orange", box(x - .0345, y, .899, .001, .003, .010, .0003))
    b("plastic", *[box(x + .004, y, .825, .014, .030, .022, .004) for y in np.linspace(-.095, .095, 6)])
    # glove box line and handle
    x = face_x(.45, .955)
    b("dark", box(x + .001, .45, .955, .004, .062, .018, .003))
    # ---- steering
    c = (.545, DRV, 1.045)
    sc.node("steer", c, axis=[.88, .47, 0], open=120)
    steering_wheel(lambda m, *a: [A("steer", m, q.rot("y", -28).move(*c)) for q in a], .188, .0165, False)
    b("plastic", tube([(.575, DRV, 1.03), (.80, DRV, .91)], [.036, .048], 16, 5, False))
    for s in (-1, 1):
        b("plastic", tube([(.60, DRV + s * .03, 1.025), (.585, DRV + s * .12, 1.05), (.57, DRV + s * .170, 1.06)], [.009, .009, .007], 8, 10))
    pedals(I.A2(sc, "body"), .97, DRV + .02, FL + .02)
    b("rubber", box(.96, DRV + .18, FL + .10, .014, .07, .22, .004).rot("y", -30, (.96, 0, FL + .10)))
    # ---- console: gear lever, parking brake, 4x4 dial
    con = lambda p: smin(sd_box(p, (.06, 0, .745), (.42, .125, .105), .030), sd_box(p, (-.16, 0, .860), (.17, .118, .045), .028), .03)
    m = blob(con, (-.40, -.15, .62), (.52, .15, .93), res * 1.2)
    lid, rest = clip(m, lambda p: np.maximum(.846 - p[:, 2], p[:, 0] - .03))
    b("leather2", lid)
    b("trim", rest)
    b("plastic", box(.255, 0, .851, .36, .200, .008, .004))
    b("carpet", extrude(np.array([(-.225, .60), (-.200, .80), (-.12, .905), (.12, .905), (.200, .80), (.225, .60)]), .66, .012, "x").move(.80, 0, 0))
    b("rubber", lathe([(.052, 0), (.044, .012), (.030, .040), (.018, .062)], 28, "z").move(.33, 0, .853))
    b("chrome", tube([(.33, 0, .90), (.322, 0, .985)], .0075, 10, 3, False))
    b("leather2", blob(lambda p: sd_ell(p, (.318, 0, 1.005), (.024, .023, .036)), (.28, -.04, .96), (.36, .04, 1.05), .006))
    b("alu", lathe([(0, .0), (.012, -.001), (.013, -.004)], 20, "z").move(.318, 0, 1.0415))
    b("alu", lathe([(0, .022), (.022, .022), (.027, .018), (.028, 0)], 32, "z").move(.185, .045, .855))
    b("orange", box(.200, .045, .8775, .012, .003, .001, .0003))
    for y in (-.052, .045):
        b("chrome", lathe([(.037, .0), (.041, .003), (.042, -.002)], 32, "z").move(.095, y, .856))
        b("dark", lathe([(.037, .001), (.035, -.05), (0, -.05)], 28, "z").flip().move(.095, y, .858))
    b("leather2", tube([(.10, -.095, .875), (.22, -.098, .915), (.29, -.098, .930)], [.014, .015, .016], 12, 14))
    b("chrome", cyl((.302, -.098, .932), .007, .012, "x"))
    # ---- seats
    o = seat(res, .25, .62, 17, .25, .85)
    sp = split_seat(o, "leather2", "tan")
    for s, y in (("L", .39), ("R", -.39)):
        nm = "seat" + s
        sc.node(nm, (0, y, FL), slide=[-.15, 0, 0])
        for k, v in sp.items():
            A(nm, k, *[q.move(.10, y, FL + .02) for q in v])
        for k, v in seat_base(base=.25).items():
            A(nm, k, *[(q if y > 0 else q.scale(1, -1, 1)).move(.10, y, FL + .02) for q in v])
        w = lambda p: sd_box(np.c_[(p[:, 0] + .205) * .956 + (p[:, 2] - 1.0) * .292, p[:, 1], (p[:, 2] - 1.0) * .956 - (p[:, 0] + .205) * .292], (0, 0, 0), (.018, .190, .25), .017)
        A(nm, "plastic", blob(w, (-.42, -.21, .72), (-.02, .21, 1.28), res * 1.3).move(-.006, y, 0))
        sg = 1 if y > 0 else -1
        A(nm, "red", box(-.02, y - sg * .272, FL + .30, .022, .014, .030, .003))
        A(nm, "black", box(-.02, y - sg * .272, FL + .262, .026, .020, .050, .004))
        b("black", belt_strap([(-.115, sg * .690, 1.60), (-.10, sg * .710, 1.35), (-.09, sg * .735, .95), (-.085, sg * .755, .70)], .046, 16, (1, 0, 0)))
        b("chrome", box(-.118, sg * .686, 1.615, .03, .012, .045, .004))
    I.rear_bench(sc, res, -.70, .66, FL, .235, 13, ("leather2", "tan"))
    # ---- roof furniture
    b("black", box(.30, 0, 1.742, .13, .17, .030, .012))
    b("led", *[box(.29, s * .04, 1.7255, .032, .024, .004, .002) for s in (-1, 1)])
    b("black", tube([(.475, 0, 1.672), (.455, 0, 1.645), (.448, 0, 1.625)], .007, 8, 6))
    b("black", extrude(rrect(.245, .068, .026), .022, .008, "x").rot("y", -8).move(.445, 0, 1.592))
    b("mirror", extrude(rrect(.232, .056, .022), .002, .0005, "x").rot("y", -8).move(.4335, 0, 1.5915))
    for y in (-.37, .37):
        b("liner", extrude(rrect(.17, .36, .03), .016, .006).rot("y", 28).move(.43, y, 1.688))
    for s in (-1, 1):
        for x in (.14, -.60):
            b("liner", tube([(x + .10, s * .600, 1.735), (x + .07, s * .578, 1.698), (x - .07, s * .578, 1.698), (x - .10, s * .600, 1.735)], .010, 8, 14))


def bay(sc, sk, P):
    """2.0 litre twin-turbo diesel, fitted lengthways."""
    A = lambda m, *a: sc.add("bay", m, *a)
    sc.node("bay")
    A("paint", box(1.135, 0, .90, .03, 1.50, .60, .012))
    A("dark", box(1.156, 0, .92, .012, 1.42, .50, .012))
    for s in (-1, 1):
        A("dark", box(1.64, s * .645, .91, .98, .012, .36, .004))
        A("paint", box(1.62, s * .700, 1.090, .92, .11, .020, .006))
        for r, fl in ((.468, True), (.472, False)):
            m = lathe([(r, .56), (r, .90)], 40, "y", arc=(-12, 192)).move(S.XF, 0, S.WR + .015).scale(1, s, 1)
            A("dark", m.flip() if fl else m)
        A("dark", lathe([(.47, .56), (.14, .56)], 40, "y", arc=(-12, 192)).move(S.XF, 0, S.WR + .015).scale(1, s, 1))
        # coil tower top
        A("iron", lathe([(0, 1.02), (.085, 1.018), (.100, 1.004), (.112, .95), (.12, .88)], 36, "z").move(S.XF - .03, s * .560, 0))
        A("steel", bolts([(S.XF - .03 + np.cos(a) * .066, s * .560 + np.sin(a) * .066, 1.026) for a in np.radians([90, 210, 330])], .010, .014))
    # ---- engine block, head, sump
    X0, X1 = 1.30, 1.90
    xc, L = (X0 + X1) / 2, X1 - X0
    blk = lambda p: sd_box(p, (xc, 0, .77), (L / 2, .150, .15), .022) - .006 * bell(np.mod(p[:, 0] - X0, .115), .0575, .018) * (p[:, 2] < .88)
    A("iron", blob(blk, (X0 - .05, -.19, .58), (X1 + .05, .19, .95), .012))
    A("cast", box(xc, 0, .955, L - .01, .30, .075, .014))
    A("steel", bolts([(X0 + .04 + i * .104, s * .140, .996) for i in range(6) for s in (-1, 1)], .009, .010))
    A("gunmetal", box(xc, 0, 1.005, L - .04, .26, .045, .016))
    A("cast", box(xc - .02, 0, .575, L - .12, .24, .11, .03))
    # plastic engine cover, sculpted
    cov = lambda p: smax(sd_box(p, (xc - .01, 0, 1.055), (L / 2 - .035, .150, .030), .022) - .010 * bell(np.abs(p[:, 1]), .085, .022) * sstep(1.04, 1.07, p[:, 2])
                         + .004 * (np.abs(np.mod(p[:, 0] - X0, .06) - .03) < .006) * (np.abs(p[:, 1]) > .108), -9 * np.ones(len(p)), .01)
    A("plastic", blob(cov, (X0 - .02, -.19, 1.0), (X1 + .02, .19, 1.12), .0085))
    A("alu", box(xc - .01, 0, 1.0905, .32, .085, .006, .003))
    A("orange", box(xc + .10, 0, 1.0945, .055, .012, .002, .0006))
    A("label", *[box(xc - .06 + i * .030, 0, 1.0943, .018, .040, .0012, .0004) for i in range(4)])
    A("yellow", lathe([(0, .026), (.028, .026), (.034, .021), (.035, 0)], 12, "z", 20).move(xc - .22, .115, 1.040))
    A("yellow", tube([(1.62, -.165, 1.045), (1.62, -.185, 1.065), (1.62, -.205, 1.045), (1.62, -.185, 1.030)], .005, 8, 14))
    A("steel", tube([(1.62, -.18, 1.035), (1.60, -.20, .80), (1.58, -.17, .62)], .006, 8, 14))
    # ---- front accessory drive
    fx = X1 + .035
    A("gunmetal", extrude(np.array([(-.13, .62), (.13, .62), (.15, .80), (.12, .98), (-.12, .98), (-.15, .80)]), .05, .008, "x").move(X1 + .01, 0, 0))
    for y, z, r in ((0, .665, .085), (.0, .845, .062), (.175, .80, .042), (-.180, .79, .058), (.115, .72, .030), (-.10, .905, .030)):
        A("steel", lathe([(0, .012), (r * .35, .012), (r * .45, .004), (r * .8, .004), (r, .016), (r, -.014), (0, -.014)], 36, "x").move(fx + .020, y, z))
    bp = [(0, .578), (.09, .655), (.150, .765), (.219, .800), (.175, .845), (.118, .755), (.063, .845), (0, .909), (-.10, .937), (-.165, .85), (-.24, .79), (-.18, .728), (-.075, .62), (0, .578)]
    A("rubber", loft([[(fx + .012, y, z), (fx + .032, y, z), (fx + .032, y * .985, .78 + (z - .78) * .985), (fx + .012, y * .985, .78 + (z - .78) * .985)] for y, z, _ in path([(a, c, 0) for a, c in bp], 90)], caps=False, crease=50))
    A("alu", lathe([(0, -.075), (.055, -.075), (.068, -.06), (.070, .035), (.058, .05), (0, .05)], 36, "x").move(1.83, .205, .80))
    A("alu", lathe([(0, -.075), (.05, -.075), (.060, -.06), (.060, .04), (0, .05)], 36, "x").move(1.83, -.200, .79))
    A("copper", lathe([(.0705, -.02), (.0712, -.018), (.0712, .012), (.0705, .014)], 36, "x").move(1.83, .205, .80))
    # ---- right side (driver): exhaust manifold with heat shield and twin turbos
    A("steel", blob(lambda p: sd_box(p, (1.58, .195, .93), (.20, .040, .060), .03) + .004 * np.cos(p[:, 0] * 130) * (p[:, 1] > .2), (1.34, .13, .84), (1.82, .26, 1.02), .009))
    for x, r in ((1.44, .062), (1.60, .048)):
        A("iron", blob(lambda p: smin(np.hypot(np.hypot(p[:, 1] - .275, p[:, 2] - .855) - r * .75, (p[:, 0] - x) * 1.0) - r * .55, sd_cap(p, (x, .275, .855 + r), (x + .02, .36, .855 + r), r * .42), .02), (x - .1, .15, .72), (x + .1, .40, 1.0), .009))
        A("alu", blob(lambda p: smin(np.hypot(np.hypot(p[:, 1] - .275, p[:, 2] - .855) - r * .75, (p[:, 0] - x - .085) * 1.0) - r * .50, sd_cap(p, (x + .085, .275, .855 - r), (x + .085, .37, .855 - r), r * .40), .02), (x - .02, .15, .72), (x + .16, .40, 1.0), .009))
        A("steel", lathe([(r * 1.1, 0), (r * 1.22, 0), (r * 1.22, .012), (r * 1.1, .012)], 28, "x").move(x + .035, .275, .855))
    # ---- intake: air box (front left), snorkel, charge pipes
    ab = lambda p: smin(sd_box(p, (1.90, .475, .985), (.135, .120, .085), .025), sd_box(p, (2.08, .50, 1.03), (.08, .07, .035), .02), .03)
    m = blob(ab, (1.72, .32, .86), (2.20, .62, 1.10), .010)
    a, c = clip(m, lambda p: p[:, 2] - .995)
    A("plastic", a, c)
    A("black", box(1.90, .475, .997, .280, .250, .010, .003))
    A("steel", *[box(1.90 + a, .475 + c, 1.0, .018, .012, .040, .003) for a, c in ((-.142, 0), (.0, .124), (.0, -.124))])
    A("label", box(1.90, .475, 1.0715, .12, .07, .001, .0003))
    A("rubber", tube([(1.78, .44, .985), (1.70, .42, .98), (1.62, .40, .95), (1.555, .345, .90)], [.040, .040, .036, .032], 18, 40, True, True, 12))
    A("alu", tube([(1.70, .345, .80), (1.86, .345, .73), (2.05, .32, .66), (2.17, .28, .66)], .028, 16, 40))
    A("rubber", tube([(2.06, .32, .66), (2.12, .30, .66)], .032, 16, 6, False), tube([(2.10, -.31, .66), (2.05, -.33, .67)], .032, 16, 6, False))
    A("alu", tube([(2.17, -.28, .66), (2.04, -.33, .68), (1.90, -.33, .86), (1.80, -.25, .99), (1.72, -.18, .99)], .028, 16, 50))
    A("cast", blob(lambda p: smin(sd_box(p, (1.56, -.195, .955), (.21, .035, .040), .02), np.min([sd_cap(p, (x, -.13, .94), (x, -.20, .955), .024) for x in (1.40, 1.50, 1.61, 1.72)], 0), .02), (1.30, -.27, .86), (1.82, -.09, 1.03), .010))
    # common rail and injector lines
    A("steel", tube([(1.36, -.105, 1.045), (1.82, -.105, 1.045)], .011, 12, 3, False))
    for x in (1.42, 1.53, 1.64, 1.75):
        A("steel", tube([(x, -.105, 1.045), (x + .012, -.070, 1.085), (x + .02, -.03, 1.075)], .0038, 6, 14))
    # ---- battery (front right), fuse box, ECU
    A("black", box(1.93, -.485, .925, .245, .180, .185, .012))
    A("plastic", box(1.93, -.485, 1.020, .252, .187, .022, .006))
    A("label", box(1.93, -.485, 1.0315, .15, .10, .002, .0005))
    A("red", box(2.025, -.425, 1.037, .046, .046, .024, .007))
    A("black", box(1.835, -.425, 1.035, .036, .036, .020, .005))
    A("steel", box(1.93, -.485, 1.034, .022, .22, .005, .002))
    A("red", tube([(2.02, -.40, 1.04), (1.98, -.36, 1.03), (1.80, -.36, 1.01), (1.66, -.42, 1.02)], .008, 8, 26))
    A("black", tube([(1.83, -.41, 1.035), (1.80, -.36, 1.0), (1.76, -.40, .93), (1.72, -.52, .90)], .008, 8, 20))
    A("plastic", box(1.545, -.545, 1.055, .24, .150, .075, .014))
    A("black", box(1.545, -.545, 1.096, .22, .130, .012, .006))
    A("label", box(1.545, -.545, 1.1035, .12, .07, .001, .0003))
    A("alu", box(1.30, .545, 1.010, .20, .150, .035, .006), *[box(1.30, .545 + k, 1.031, .19, .006, .010, .001) for k in np.linspace(-.06, .06, 8)])
    A("rubber", tube([(1.47, -.48, 1.05), (1.40, -.36, 1.08), (1.36, -.22, 1.06), (1.40, -.14, 1.05)], .012, 10, 28, True, True, 24))
    A("rubber", tube([(1.20, .50, 1.02), (1.19, .30, 1.10), (1.19, -.10, 1.10), (1.24, -.40, 1.08), (1.44, -.50, 1.07)], .011, 10, 50, True, True, 40))
    # ---- coolant and washer bottles
    tk = lambda p: sd_box(p, (1.62, .545, 1.02), (.075, .080, .070), .030)
    A("tank", blob(tk, (1.52, .44, .92), (1.72, .65, 1.13), .009))
    A("coolant", blob(lambda p: np.maximum(tk(p) + .006, p[:, 2] - 1.035), (1.52, .44, .92), (1.72, .65, 1.13), .009))
    A("black", lathe([(0, .036), (.028, .035), (.034, .029), (.035, 0)], 28, "z").move(1.60, .545, 1.080))
    A("yellow", lathe([(0, .0368), (.015, .0366)], 20, "z").move(1.60, .545, 1.080))
    A("rubber", tube([(1.68, .52, .97), (1.80, .30, .96), (1.95, .20, .98), (2.14, .16, .985)], .019, 14, 36), tube([(1.90, -.06, .87), (2.0, -.12, .80), (2.14, -.22, .70)], .021, 14, 26))
    A("rubber", tube([(1.23, .12, .95), (1.27, .10, .99), (1.31, .08, .97)], .013, 10, 12), tube([(1.17, .20, .95), (1.27, .20, .99), (1.34, .19, .94)], .013, 10, 14))
    A("coolant", lathe([(0, .024), (.022, .023), (.026, .018), (.027, 0)], 24, "z").move(2.19, .60, 1.055))
    # ---- brake booster, master cylinder, ABS
    A("gunmetal", lathe([(0, .10), (.045, .10), (.065, .085), (.125, .055), (.130, .035), (.130, .020), (.115, .0), (0, .0)], 44, "x").move(1.165, DRV - .03, 1.02))
    A("alu", tube([(1.26, DRV - .03, 1.02), (1.38, DRV - .03, 1.02)], .020, 14, 3, False))
    A("tank", box(1.33, DRV - .03, 1.070, .125, .060, .045, .014))
    A("yellow", box(1.33, DRV - .03, 1.062, .105, .048, .022, .008))
    A("black", cyl((1.33, DRV - .03, 1.102), .023, .020))
    A("alu", box(1.30, -.60, .90, .11, .09, .10, .008))
    A("black", box(1.36, -.60, .90, .05, .10, .11, .008))
    for i in range(4):
        A("steel", tube([(1.27 + i * .022, -.57, .955), (1.27 + i * .022, -.50, 1.00 - i * .008), (1.35 + i * .01, -.44, .985)], .0032, 6, 16))
    # ---- radiator pack with fan shroud
    A("black", box(2.215, 0, .80, .030, 1.02, .46, .008), box(2.265, 0, .78, .022, .98, .42, .006))
    A("alu", *[box(2.279, 0, z, .004, .94, .004, .001, 1) for z in np.linspace(.60, .96, 20)])
    A("alu", box(2.300, 0, .62, .045, .70, .13, .010))
    A("plastic", box(2.185, 0, 1.040, .075, 1.04, .032, .012), box(2.16, 0, .80, .035, .74, .44, .012))
    A("dark", lathe([(0, 0), (.195, 0)], 40, "x").scale(-1, 1, 1).move(2.1415, 0, .80))
    A("plastic", lathe([(.195, .0), (.207, .0), (.207, -.045), (.195, -.045), (.195, .0)], 44, "x").move(2.140, 0, .80))
    for i in range(9):
        A("black", box(0, 0, .110, .007, .060, .150, .003).rot("z", 30).rot("x", 40 * i).move(2.118, 0, .80))
    A("black", lathe([(0, -.022), (.040, -.022), (.052, -.010), (.054, .012)], 30, "x").move(2.118, 0, .80))
    A("steel", box(2.16, 0, 1.075, .06, .10, .030, .006))
    # bonnet inner frame, prop rod
    h = P["hood"]
    g = metric(B.HOOD, sk.nrm, near=.3)

    def dep(p):
        e, ay = -g(p), np.abs(p[:, 1])
        rib = np.max([bell(ay, .32, .06), bell(p[:, 0], 1.75, .06), sstep(.13, .07, e), bell(ay - (p[:, 0] - 1.2) * .28, 0, .05)], 0)
        return .026 + .024 * rib * sstep(.012, .03, e)
    sc.add("hood", "paint", recompute_normals(offset(h, dep(h.v))))
    pad, _ = clip(h, lambda p: g(p) + .155)
    sc.add("hood", "liner2", panel(offset(pad, .056), .010, .002).flip().flip())
    sc.add("hood", "steel", tube([(2.34, -.03, 1.065), (2.35, -.03, 1.030), (2.35, .03, 1.030), (2.34, .03, 1.065)], .006, 8, 14))
    A("steel", tube([(2.10, -.60, 1.085), (1.60, -.67, 1.115)], .0055, 8, 4, False))


def cargo(sc, sb, P):
    A = lambda m, *a: sc.add("body", m, *a)
    x0, x1, w, zf, zt = -2.728, -1.185, .765, .800, 1.268
    # corrugated floor
    n = 13
    ys = np.linspace(-w, w, n * 8 + 1)
    prof = lambda y: zf + .012 * sstep(-.25, .25, np.cos(y / (2 * w / n) * 2 * np.pi))
    A("bedliner", grid(x0, x1, -w, w, lambda X, Y: prof(Y), 4, n * 10))
    for s in (-1, 1):
        A("bedliner", box((x0 + x1) / 2, s * (w + .006), (zf + zt) / 2, x1 - x0, .012, zt - zf, .003, 1))
        A("bedliner", *[box(x, s * (w - .004), (zf + zt) / 2 + .02, .06, .014, zt - zf - .10, .006) for x in (-2.60, -2.22, -1.44, -1.28)])
        A("bedliner", box(S.XR, s * (w - .085), zf + .055, .98, .20, .150, .045, 3))
        A("dark", lathe([(.470, .56), (.470, .90)], 40, "y", arc=(-12, 192)).move(S.XR, 0, S.WR + .015).scale(1, s, 1).flip())
        A("dark", lathe([(.47, .56), (.14, .56)], 40, "y", arc=(-12, 192)).move(S.XR, 0, S.WR + .015).scale(1, s, 1))
        for x in (-2.62, -1.30):
            A("chrome", tube([(x + .03, s * (w - .004), 1.13), (x + .03, s * (w - .034), 1.125), (x - .03, s * (w - .034), 1.125), (x - .03, s * (w - .004), 1.13)], .006, 8, 16))
        # sports bar
        A("black", tube([(-1.95, s * .845, 1.285), (-1.70, s * .818, 1.40), (-1.48, s * .780, 1.52), (-1.33, s * .725, 1.63), (-1.26, s * .640, 1.700), (-1.245, s * .52, 1.728), (-1.24, s * .35, 1.735), (-1.24, s * .17, 1.736), (-1.24, 0, 1.736)], .034, 18, 70))
        A("black", tube([(-1.24, s * .845, 1.285), (-1.26, s * .80, 1.46), (-1.30, s * .735, 1.62)], .030, 16, 24))
        A("plastic", *[box(x, s * .840, 1.283, .16, .080, .020, .006) for x in (-1.92, -1.25)])
    A("bedliner", box(x1 + .006, 0, (zf + zt) / 2, .012, w * 2, zt - zf, .003, 1))
    A("led", box(-1.235, 0, 1.697, .030, .34, .012, .004))
    # tailgate inner skin
    g = P["gate_p"]
    G = lambda m, *a: sc.add("tailgate", m, *a)
    G("bedliner", box(-2.738, 0, .955, .014, 1.47, .59, .004))
    G("bedliner", *[box(-2.728, y, .955, .012, .10, .50, .006) for y in np.linspace(-.60, .60, 7)])
    G("plastic", box(-2.757, 0, 1.262, .070, 1.485, .018, .006))
    G("black", box(-2.8035, 0, 1.165, .020, .230, .065, .012))
    G("chrome", box(-2.8145, 0, 1.180, .010, .19, .020, .005))
    G("dark", cyl((-2.8125, 0, 1.147), .010, .012, "x"))
    for s in (-1, 1):
        G("steel", box(-2.745, s * .742, 1.18, .030, .012, .05, .004))
        A("steel", tube([(-2.70, s * .760, 1.16), (-2.715, s * .755, .98), (-2.735, s * .750, .82)], .004, 6, 10))
    A("dark", box(-1.106, 0, .88, .010, 1.66, .74, .002))
    # letters on the gate are drawn as a node so the app can hide them
    sc.add("tailgate", "alu", *_letters("TREK", .150, .072))


def _letters(txt, pitch, h):
    """Blocky stamped letters on the tailgate, readable from behind."""
    L = {"T": [((0, 1), (1, 1)), ((.5, 1), (.5, 0))], "R": [((0, 0), (0, 1)), ((0, 1), (1, 1)), ((1, 1), (1, .5)), ((1, .5), (0, .5)), ((.45, .5), (1, 0))],
         "E": [((0, 0), (0, 1)), ((0, 1), (1, 1)), ((0, .5), (.8, .5)), ((0, 0), (1, 0))], "K": [((0, 0), (0, 1)), ((0, .45), (1, 1)), ((.25, .6), (1, 0))]}
    out, w, t = [], .078, .013
    x0 = -(len(txt) - 1) * pitch / 2 - w / 2
    for i, c in enumerate(txt):
        for a, b in L[c]:
            p = np.array([x0 + i * pitch + a[0] * w, a[1] * h]), np.array([x0 + i * pitch + b[0] * w, b[1] * h])
            d = p[1] - p[0]
            ln = np.hypot(*d)
            m = box(0, 0, 0, ln + t, t, .004, .0012, 1).rot("z", np.degrees(np.arctan2(d[1], d[0])))
            c0 = (p[0] + p[1]) / 2
            # plane (u, v) -> gate surface seen from behind: u runs to -y
            v = m.v + [c0[0], c0[1], 0]
            q = Mesh(np.c_[-2.803 - v[:, 2], -v[:, 0], .875 + v[:, 1]], np.c_[-m.n[:, 2], -m.n[:, 0], m.n[:, 1]], m.f)
            a_ = q.v[q.f]
            fn = np.cross(a_[:, 1] - a_[:, 0], a_[:, 2] - a_[:, 0])
            if (fn * q.n[q.f[:, 0]]).sum() < 0:
                q = Mesh(q.v, q.n, q.f[:, ::-1])
            out.append(q)
    return out


def chassis(sc):
    A = lambda m, *a: sc.add("under", m, *a)
    sc.node("under")
    # ---- ladder frame
    for s in (-1, 1):
        r = [(2.32, .40, .50), (1.95, .41, .50), (1.55, .43, .52), (1.15, .46, .46), (.9, .47, .43), (-.9, .50, .43), (-1.2, .50, .50), (-1.6, .50, .62), (-2.0, .50, .60), (-2.72, .50, .56)]
        c = path([(a, s * b, z) for a, b, z in r], 60)
        hw, hh = .034, .062
        A("iron", loft([[(q[0], q[1] - hw, q[2] - hh), (q[0], q[1] + hw, q[2] - hh), (q[0], q[1] + hw, q[2] + hh), (q[0], q[1] - hw, q[2] + hh)] for q in c], crease=40))
        for x in (.95, .1, -.8):
            A("rubber", cyl((x, s * .56, .485), .040, .05))
            A("iron", box(x, s * .54, .455, .10, .10, .012, .003))
        # leaf spring pack
        for i in range(4):
            q = 1 - i * .20
            xs = np.linspace(-.66 * q, .66 * q, 16)
            y = s * .555
            z = lambda x: .335 + i * -.011 + .155 * (x / .66) ** 2
            A("gunmetal", loft([[(S.XR + x, y - .030, z(x) - .005), (S.XR + x, y + .030, z(x) - .005), (S.XR + x, y + .030, z(x) + .005), (S.XR + x, y - .030, z(x) + .005)] for x in xs], crease=40))
        A("steel", tube([(S.XR - .07, s * .52, .42), (S.XR - .07, s * .52, .28), (S.XR - .07, s * .59, .28), (S.XR - .07, s * .59, .42)], .007, 8, 20), tube([(S.XR + .07, s * .52, .42), (S.XR + .07, s * .52, .28), (S.XR + .07, s * .59, .28), (S.XR + .07, s * .59, .42)], .007, 8, 20))
        A("rubber", *[cyl((S.XR + k * .67, s * .555, .492), .026, .075, "y") for k in (-1, 1)])
        A("gold", tube([(S.XR - .10, s * .42, .30), (S.XR - .34, s * .44, .62)], .026, 14, 3, False))
        A("chrome", tube([(S.XR - .21, s * .428, .45), (S.XR - .38, s * .443, .67)], .013, 10, 3, False))
        # running board
        A("alu", tube([(1.03, s * .80, .43), (1.00, s * .87, .428), (.93, s * .903, .425), (.80, s * .905, .425), (.40, s * .905, .425), (0, s * .905, .425), (-.40, s * .905, .425), (-.72, s * .905, .425), (-.84, s * .903, .425), (-.90, s * .87, .428), (-.93, s * .80, .43)], .032, 16, 80))
        A("rubber", box(.05, s * .905, .458, 1.60, .055, .010, .004))
        A("iron", *[tube([(x, s * .52, .43), (x, s * .86, .425)], .016, 10, 3, False) for x in (.75, .05, -.65)])
        # mud flaps
        A("rubber", box(1.13, s * .80, .33, .010, .24, .27, .004), box(-2.09, s * .80, .33, .010, .24, .27, .004))
    for x, z in ((2.28, .50), (1.10, .44), (.35, .42), (-.45, .42), (-1.10, .47), (-2.05, .60), (-2.66, .56)):
        A("iron", tube([(x, -.47, z), (x, .47, z)], .030, 14, 3, False))
    # ---- front suspension
    X = S.XF
    for s in (-1, 1):
        y1 = s * .69
        A("iron", I._arm([(X + .19, s * .36, .345), (X - .20, s * .36, .345)], (X, y1, .285), .034))
        A("iron", I._arm([(X + .11, s * .46, .665), (X - .13, s * .46, .665)], (X, s * .655, .640), .022))
        A("rubber", *[cyl((X + a, s * .36, .345), .036, .06, "x") for a in (.19, -.20)])
        A("cast", blob(lambda p: smin(sd_cap(p, (X, s * .685, .29), (X - .01, s * .66, .635), .034), sd_cap(p, (X, s * .66, .395), (X, s * .715, .395), .070), .04), (X - .12, min(s * .56, s * .78), .22), (X + .12, max(s * .56, s * .78), .70), .013))
        A("gold", tube([(X - .03, s * .545, .33), (X - .03, s * .555, .62)], .032, 14, 3, False))
        A("orange", coil((X - .03, s * .555, .47), .066, .40, 6.5, .0085))
        A("steel", tube([(X + .02, s * .20, .44), (X, s * .66, .395)], .016, 12, 3, False))
        A("rubber", tube([(X + .02, s * .22, .437), (X + .015, s * .33, .425)], [.054, .026], 16, 24, False, True, 5), tube([(X, s * .54, .408), (X, s * .64, .397)], [.026, .054], 16, 24, False, True, 5))
        A("steel", tube([(X + .17, s * .30, .36), (X + .14, s * .68, .345)], .011, 10, 3, False))
        A("rubber", tube([(X + .17, s * .22, .36), (X + .165, s * .37, .357)], [.030, .018], 14, 24, False, True, 7))
    A("cast", blob(lambda p: smin(sd_ell(p, (X + .01, .06, .43), (.13, .15, .105)), sd_cap(p, (X - .02, .06, .43), (X - .22, .06, .44), .050), .05), (X - .28, -.12, .30), (X + .17, .25, .56), .013))
    A("alu", tube([(X + .17, -.24, .36), (X + .17, .24, .36)], .030, 14, 3, False))
    A("steel", tube([(X + .30, -.50, .40), (X + .32, -.38, .45), (X + .32, .38, .45), (X + .30, .50, .40)], .013, 10, 40))
    # skid plate
    A("gunmetal", extrude(np.array([(2.24, -.34), (2.24, .34), (1.86, .40), (1.40, .34), (1.40, -.34), (1.86, -.40)]), .006, .002).move(0, 0, .335).rot("y", -6, (1.9, 0, .335)))
    A("steel", bolts([(x, y, .329 + (x - 1.9) * .105) for x, y in ((2.16, .28), (2.16, -.28), (1.50, .28), (1.50, -.28))], .011, .008))
    # ---- gearbox, transfer case, propshafts
    gb = lambda p: smin(smin(sd_cap(p, (1.24, 0, .72), (1.05, 0, .68), .175, .150), sd_cap(p, (1.05, 0, .66), (.45, 0, .60), .125, .085), .06), sd_box(p, (.25, .06, .56), (.14, .17, .085), .05), .06)
    A("cast", blob(gb, (.05, -.24, .40), (1.40, .30, .92), .015))
    A("steel", bolts([(1.225, np.cos(a) * .178, .72 + np.sin(a) * .178) for a in np.linspace(0, 2 * np.pi, 12, endpoint=False)], .010, .02, "x"))
    A("iron", box(.75, 0, .485, .40, .24, .055, .02))
    A("steel", tube([(.10, 0, .56), (-1.40, 0, .425)], .040, 18, 3, False), tube([(.36, .16, .53), (1.36, .08, .44)], .028, 16, 3, False))
    A("iron", *[box(x, 0, z, .07, .07, .07, .018).rot("y", 5) for x, z in ((.08, .56), (-.62, .496), (-1.38, .427))])
    # ---- rear live axle
    A("iron", tube([(S.XR, -.66, .395), (S.XR, .66, .395)], .046, 18, 3, False))
    A("iron", blob(lambda p: smin(sd_ell(p, (S.XR - .02, 0, .395), (.165, .165, .160)), sd_cap(p, (S.XR + .05, 0, .40), (S.XR + .26, 0, .42), .060), .05), (S.XR - .22, -.2, .20), (S.XR + .32, .2, .60), .013))
    A("cast", lathe([(0, -.150), (.075, -.140), (.125, -.095), (.150, -.05), (.155, -.03)], 36, "x").move(S.XR - .05, 0, .395))
    A("steel", bolts([(S.XR - .105, np.cos(a) * .135, .395 + np.sin(a) * .135) for a in np.linspace(0, 2 * np.pi, 10, endpoint=False)], .009, .010, "x"))
    # ---- exhaust with muffler
    A("steel", tube([(1.42, .33, .72), (1.20, .32, .55), (.90, .27, .44), (.40, .30, .40)], .030, 16, 40), tube([(.05, .30, .40), (-.55, .32, .40), (-.75, .30, .42)], .028, 16, 24),
      tube([(-1.12, .30, .43), (-1.40, .32, .60), (-1.75, .34, .64), (-2.10, .40, .52), (-2.40, .60, .46), (-2.52, .76, .44)], .027, 16, 60))
    A("alu", lathe([(0, -.17), (.05, -.17), (.075, -.14), (.078, .14), (.05, .17), (0, .17)], 32, "x").move(.22, .30, .40))
    A("steel", lathe([(0, -.19), (.06, -.19), (.095, -.165), (.098, .165), (.06, .19), (0, .19)], 32, "x").scale(1, 1.15, .82).move(-.94, .30, .425))
    A("chrome", tube([(-2.50, .74, .44), (-2.58, .84, .435)], .034, 18, 3, False))
    A("dark", cyl((-2.583, .846, .435), .028, .006, "x"))
    # ---- fuel tank and spare wheel
    A("plastic", blob(lambda p: sd_box(p, (-.30, -.285, .435), (.48, .145, .100), .040) + .006 * bell(np.mod(p[:, 0], .24), .12, .02), (-.85, -.46, .30), (.25, -.10, .57), .016))
    A("steel", *[box(x, -.285, .333, .035, .30, .004, .001) for x in (-.02, -.58)])
    sp = []
    wheel_simple(lambda m, *a: sp.extend((m, q) for q in a), .375, .22, .23, 5, ("steel", "steel"))
    for m, q in sp:
        A(m, q.rot("x", -90).move(-2.32, 0, .50))


def wheels(sc):
    first = None
    for nm, x, s in (("wheelFL", S.XF, 1), ("wheelFR", S.XF, -1), ("wheelRL", S.XR, 1), ("wheelRR", S.XR, -1)):
        n = sc.node(nm, (x, s * S.TRACK, S.WR))
        nb = sc.node("hub" + nm[-2:], (x, s * S.TRACK, S.WR))
        if first is None:
            wheel_offroad(lambda m, *a: sc.add(nm, m, *[q.move(x, S.TRACK, S.WR) for q in a]), S.WR, .228, .255)
            brake(lambda m, *a: sc.add(nb.name, m, *[q.move(x, S.TRACK, S.WR) for q in a]), .160, cal="gunmetal", drilled=False)
            first = nm
        else:
            n.instances, nb.instances = first, "hubFL"
            if s < 0:
                n.rotz = nb.rotz = 180


def lamps(sc, sk, sb, P):
    A = lambda m, *a: sc.add("body", m, *a)
    a, _ = clip(P["body"], metric(B.HEAD, sk.nrm), -.001)
    a = sk.fix(a)
    A("dark", offset(a, .060).flip())
    A("black", rim(a, .060, .001, 1))
    g = metric(B.HEAD, sk.nrm)
    drl, _ = clip(a, lambda p: np.maximum(np.abs(g(p) + .013) - .0055, 1.012 - p[:, 2] - 9 * (np.arctan2(np.abs(p[:, 1]), p[:, 0] - 1.3) > np.radians(46))))
    A("led", offset(drl, .010).flip(), rim(offset(drl, .010).flip(), .018, .001, 1))

    def on_skin(ang, z):
        d = np.array([np.cos(np.radians(ang)), np.sin(np.radians(ang)), 0])
        t = np.linspace(.3, 1.6, 700)
        q = np.array([1.30, 0, z]) + t[:, None] * d
        return q[np.argmax(sk.f(q) > 0)], d
    for s in (-1, 1):
        for ang in (29.5, 36.0, 42.0):
            c, d = on_skin(s * ang, .985)
            lens_projector(A, c - d * .040, .0235, (1, s * .22, 0))
        c, d = on_skin(s * 47.5, .985)
        A("amber", box(0, 0, 0, .010, .050, .050, .004).rot("z", s * 47).move(*(c - d * .035)))
        c, d = on_skin(s * 35.5, .690)
        lens_projector(A, c - d * .030, .032, (1, s * .10, 0))
        A("black", lathe([(.036, .004), (.052, -.004), (.054, -.02)], 32, "x").rot("z", s * 20).move(*(c - d * .030)))
    # tail lamps
    t, _ = clip(P["bed"], metric(B.tail, sb.nrm), -.001)
    t = sb.fix(t)
    A("dark", offset(t, .036).flip())
    gt = metric(B.tail, sb.nrm)
    ring, core = clip(t, lambda p: -(gt(p) + .026))
    r2, _ = clip(ring, lambda p: gt(p) + .010)
    A("tail", offset(r2, .012).flip())
    mid, _ = clip(core, lambda p: np.abs(p[:, 2] - 1.095) - .030)
    A("tail", offset(mid, .016).flip())
    mid, _ = clip(core, lambda p: np.abs(p[:, 2] - 1.005) - .022)
    A("amber", offset(mid, .016).flip())
    # high stop lamp on the cab
    A("tail", box(-1.028, 0, 1.768, .012, .22, .016, .004))
    # fuel filler behind the flap
    y = 1.2
    while sb.f(np.array([[-1.315, y, 1.03]]))[0] > 0:
        y -= .002
    A("dark", box(-1.315, y - .060, 1.03, .175, .012, .175, .01))
    A("black", I._tray(-1.315, y - .003, 1.03, .176, .176, .056))
    A("black", lathe([(0, .014), (.034, .014), (.042, .008), (.043, -.02)], 32, "y").move(-1.315, y - .036, 1.03))
    A("plastic", box(-1.315, y - .017, 1.03, .062, .016, .014, .004))
    A("yellow", box(-1.315, y - .0515, 1.095, .10, .002, .022, .0005))


def outside(sc, sk, sb):
    A = lambda m, *a: sc.add("body", m, *a)
    # ---- grille
    for z, h, mat in ((.985, .032, "chrome"), (.845, .032, "gunmetal")):
        ys = np.linspace(-.44, .44, 40)
        X = np.array([I.sk_x(sk, y, z) for y in ys]) - .010
        R = [[(X[i] - .03, ys[i], z - h / 2), (X[i], ys[i], z - h / 2 + .004), (X[i], ys[i], z + h / 2 - .004), (X[i] - .03, ys[i], z + h / 2)] for i in range(40)]
        m = loft(R, closed=True, caps=True, crease=40)
        A(mat, m if (m.n[:, 0] * (m.v[:, 0] - X.mean() + .015)).sum() > 0 else m.flip())
    # hexagon mesh behind the bars
    ys = np.linspace(-.46, .46, 30)
    X = np.array([I.sk_x(sk, y, .90) for y in ys]) - .052
    fx = lambda y: np.interp(y, ys, X)
    A("dark", *[box(fx(0) - .055, 0, .905, .006, .94, .36, .002)])
    hexs = []
    k = 0
    for j, z in enumerate(np.arange(.762, 1.042, .026)):
        for y in np.arange(-.445 + (j % 2) * .0225, .446, .045):
            hexs.append(tube([(fx(y), y + np.cos(a) * .0245, z + np.sin(a) * .0165) for a in np.radians([30, 90, 150, 210])], .0026, 4, 4, False, False))
    A("plastic", *hexs)
    x = I.sk_x(sk, 0, .915)
    A("black", lathe([(0, .004), (.062, .002), (.070, -.012), (.070, -.05)], 6, "x", 20).move(x + .002, 0, .915))
    A("orange", *[box(0, s * .016, 0, .006, .012, .068, .002).rot("x", s * 26).move(x + .008, 0, .915) for s in (-1, 1)])
    # tow hooks, skid, plates
    for s in (-1, 1):
        A("orange", tube([(2.44, s * .30, .565), (2.535, s * .30, .560), (2.55, s * .335, .560), (2.535, s * .37, .560), (2.44, s * .37, .565)], .011, 10, 24))
    for nm, x, z, t in (("plateF", I.sk_x(sk, 0, .690) + .004, .700, 3), ("plateR", -2.905, .560, -8)):
        sc.node(nm, (x, 0, z))
        sg = 1 if x > 0 else -1
        q = I.quad_x(.34, .11)
        q = q if sg < 0 else q.rot("z", 180)
        sc.add(nm, "plate", q.rot("y", t).move(x + sg * .0036, 0, z))
        A("black", extrude(rrect(.352, .122, .012), .006, .002, "x").rot("y", t).move(x, 0, z))
    # rear step bumper
    A("gunmetal", box(-2.865, 0, .575, .115, 1.20, .16, .022, 3))
    for s in (-1, 1):
        A("gunmetal", box(-2.835, s * .735, .585, .150, .36, .16, .026, 3).rot("z", s * 7, (-2.835, s * .6, 0)))
        A("rubber", box(-2.860, s * .66, .660, .10, .30, .010, .004))
        A("red", box(-2.918, s * .66, .560, .006, .11, .030, .002).rot("z", s * 7, (-2.918, s * .6, 0)))
    A("rubber", box(-2.870, 0, .660, .085, .60, .010, .004))
    A("iron", box(-2.88, 0, .44, .16, .07, .07, .006))
    A("chrome", lathe([(0, .052), (.018, .047), (.026, .028), (.018, .008), (.018, -.02)], 24, "z").move(-2.99, 0, .455))
    A("iron", box(-2.965, 0, .425, .09, .05, .016, .004))
    # ---- mirrors
    for s in (-1, 1):
        nm = "doorF" + ("L" if s > 0 else "R")
        f = lambda p: smax(sd_box(np.c_[p[:, 0] - .15 * (np.abs(p[:, 1]) - 1.02), np.abs(p[:, 1]), p[:, 2]], (.80, 1.020, 1.345), (.062, .105, .092), .050), .762 - p[:, 0] + .10 * (np.abs(p[:, 1]) - 1.02), .012)
        lo, hi = ((.68, .88, 1.22), (.92, 1.16, 1.47)) if s > 0 else ((.68, -1.16, 1.22), (.92, -.88, 1.47))
        m = blob(f, lo, hi, .010)
        gl, sh = clip(m, lambda p: p[:, 0] - (.766 + .10 * (np.abs(p[:, 1]) - 1.02)))
        up, dn = clip(sh, lambda p: 1.300 - p[:, 2])
        sc.add(nm, "paint", up)
        sc.add(nm, "plastic", dn)
        sc.add(nm, "black", gl)
        sc.add(nm, "mirror", extrude(rrect(.172, .140, .036), .003, .001, "x").rot("z", s * 6).move(.758, s * 1.022, 1.350))
        sc.add(nm, "plastic", tube([(.83, s * .80, 1.262), (.82, s * .87, 1.272), (.81, s * .95, 1.300)], [.040, .030, .028], 14, 10))
        sc.add(nm, "amber", box(.868, s * 1.060, 1.335, .010, .085, .012, .003).rot("z", -s * 9, (.868, s * 1.06, 1.335)))
    # wipers, antenna, roof rails
    for y0, y1 in ((-.08, -.66), (.52, -.04)):
        A("black", tube([(1.095, y0, 1.232), (1.055, (y0 + y1) / 2, 1.252), (1.015, y1, 1.272)], [.011, .007, .004], 6, 12))
        A("rubber", box(1.020, (y0 + y1) / 2 - .03, 1.275, .012, abs(y1 - y0), .010, .003))
    A("black", blob(lambda p: smax(sd_ell(p, (-.86, 0, 1.815), (.085, .026, .065)), 1.80 - p[:, 2], .01), (-.97, -.05, 1.77), (-.75, .05, 1.90), .007))
    for s in (-1, 1):
        A("alu", tube([(.13, s * .600, 1.798), (.10, s * .602, 1.826), (.03, s * .604, 1.842), (-.15, s * .604, 1.846), (-.35, s * .604, 1.846), (-.55, s * .604, 1.845), (-.72, s * .604, 1.840), (-.79, s * .602, 1.824), (-.82, s * .600, 1.796)], .013, 10, 70))
