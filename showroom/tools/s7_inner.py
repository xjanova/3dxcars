"""NEXARA S7 interior, front bay, boot, underbody, wheels, lamps."""
import numpy as np
from carkit.geom import *
from carkit.parts import *
from carkit.cabin import *
from carkit.skin import *
import s7_shape as S
import s7_body as B

DRV = -.37      # right-hand drive (Thailand)
FL = .315       # cabin floor height


def build(sc, sk, P, fast=False):
    A = sc.add
    res = .013 if fast else .009
    jambs(sc, sk, P)
    doors(sc, sk, P)
    trims(sc, sk, P)
    cabin(sc, res)
    bay(sc, sk, P)
    boot(sc, sk, P)
    under(sc)
    wheels(sc)
    lamps(sc, sk, P)
    outside(sc, sk)


def jambs(sc, sk, P):
    for s, sd in (("L", 1), ("R", -1)):
        for d, poly in (("doorF", B.DOOR_F), ("doorR", B.DOOR_R)):
            fn = B.doorj(poly)
            j = ring_band(sk, P[d + s], fn, .055, .046)
            lo, hi = clip(j, lambda p: p[:, 2] - B.belt(p[:, 0]) + .01)
            sc.add("body", "paint", lo)
            sc.add("body", "trim", hi)
            sc.add("body", "seal", rim(j, .05, .002, 1))
    j = ring_band(sk, P["hood"], B.HOOD, .05, .040)
    sc.add("body", "paint", panel(j, .05, .002))
    j = ring_band(sk, P["hatch"], B.hatch, .05, .040)
    sc.add("body", "paint", panel(j, .05, .002))


def doors(sc, sk, P):
    for s, sd in (("L", 1), ("R", -1)):
        for d, poly, x0, x1, fr in (("doorF", B.DOOR_F, -.19, .97, True), ("doorR", B.DOOR_R, -1.10, -.19, False)):
            k = d + s
            fn = B.doorf(poly)
            at = door_card(sk, P[k + "_p"], fn, lambda p, poly=poly, sd=sd: np.maximum(poly(p), .3 - sd * p[:, 1]), x0, x1, B.belt, sc, k, sd)
            door_hardware(sc, k, at, sd, x0, x1, B.belt, (.60, .66), fr)
            # flush outside handle
            hx = x0 + .16 if fr else x0 + .20
            c = np.array([[hx, sd * .5, .845]])
            lo, hi = c.copy(), c + [0, sd * .8, 0]
            for _ in range(30):
                m = (lo + hi) / 2
                lo, hi = (m, hi) if sk.f(m)[0] < 0 else (lo, m)
            h = extrude(rrect(.185, .026, .012), .010, .004, "y").move(hx, lo[0, 1] + sd * .001, .845)
            sc.add(k, "chrome", h)
            sc.add(k, "steel", cyl((x1 - .012 if fr else x1 - .012, sd * .86, .50), .012, .07, "z"), cyl((x1 - .012, sd * .86, .76), .012, .07, "z"))
            sc.add(k, "steel", box(x0 + .035 if fr else x0 + .13, sd * .855, .74, .012, .035, .06, .004))


def trims(sc, sk, P):
    b = P["body"]
    # headliner and pillar trims: the body skin pushed inwards
    _, m = clip(b, lambda p: -(p[:, 2] - B.belt(p[:, 0]) + .02))
    m, _ = clip(b, lambda p: np.maximum(np.maximum(B.belt(p[:, 0]) - .03 - p[:, 2], p[:, 0] - 1.02), -1.36 - p[:, 0]))
    solid = m
    for f in (B.WSHIELD, B.ROOFGL, B.DLO):
        _, solid = clip(solid, lambda p, f=f: f(p) - .006)
    solid, _ = clip(solid, lambda p: np.maximum(.96 - p[:, 2], p[:, 0] - .24))
    sc.add("body", "liner", panel(offset(solid, .030), .027, .004))
    a_pillar(sc, sk, [(.915, .70), (.60, .665), (.34, .615), (.20, .575)], [(.93, .968), (.60, 1.135), (.28, 1.272), (.10, 1.318)])
    # roof glass sunshade frame + inside of the wings
    low, _ = clip(b, lambda p: np.maximum(np.maximum(p[:, 2] - B.belt(p[:, 0]) + .0, p[:, 0] - 1.0), -1.32 - p[:, 0]))
    sc.add("body", "trim", offset(low, .052))
    fr, _ = clip(b, lambda p: np.maximum(1.0 - p[:, 0], B.arch(p) * 0 + p[:, 2] - .93))
    sc.add("body", "dark", offset(fr, .018))
    rr, _ = clip(b, lambda p: np.maximum(p[:, 0] + 1.28, p[:, 2] - 1.02))
    sc.add("body", "dark", offset(rr, .020))
    for k in ("bumpF", "bumpR"):
        sc.add("body", "dark", offset(P[k], .022))


def a_pillar(sc, sk, wind, door, inset=.098, over=.026, mat="liner"):
    """Rounded cover over the inside of both A-pillars. wind = (x, y) edge of the windscreen, door = (x, z) edge of the side window, dash first."""
    wind, door = np.array(wind)[::-1], np.array(door)[::-1]
    hi, lo = min(wind[-1, 0], door[-1, 0]), max(wind[0, 0], door[0, 0])
    X = np.linspace(hi + .05, lo - .17, 32)
    line = lambda P: np.polyval(np.polyfit(P[:, 0], P[:, 1], 2), X)
    yw, zd = line(wind), line(door)
    a = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    sq = lambda c, e: np.sign(c) * np.abs(c) ** e
    for s in (-1, 1):
        R = []
        for x, y, z in zip(X, yw, zd):
            W = np.array([x, s * y, sk_z(sk, x, s * y)])
            f, g = .3, 1.2
            for _ in range(26):
                m = (f + g) / 2
                f, g = (m, g) if sk.f(np.array([[x, s * m, z]]))[0] < 0 else (f, m)
            D = np.array([x, s * f, z])
            u = W - D; L = np.linalg.norm(u); u /= L
            c = (W + D) / 2
            n = np.asarray(sk.nrm(c[None]))[0]; n = n - u * (n @ u); n /= np.linalg.norm(n)
            c = c - n * (.012 + (inset - .012) * sstep(lo - .17, lo - .05, x))  # the top end sinks into the headliner
            R.append(c + np.outer(sq(np.cos(a), .75), u) * (L / 2 + over) + np.outer(sq(np.sin(a), .75), n) * .013)
        R = np.array(R)
        t = R[1].mean(0) - R[0].mean(0)
        r = R[0] - R[0].mean(0)
        if np.cross(r[0], r[1]) @ t > 0:
            R = R[:, ::-1]
        m = loft(R)
        k = m.f[: len(m.f) // 2]
        q = np.cross(m.v[k[:, 1]] - m.v[k[:, 0]], m.v[k[:, 2]] - m.v[k[:, 0]])
        out = m.v[k].mean(1) - R.mean(1)[np.argmin(np.abs(R.mean(1)[None, :, 0] - m.v[k].mean(1)[:, None, 0]), 1)]
        sc.add("body", mat, m if (q * out).sum() > 0 else m.flip())


def cabin(sc, res):
    A = sc.add
    tub_floor(sc, "body", -1.12, .98, .815, FL, .035, .14)
    sill(sc, "body", -.90, .96, .835, .20, .372, .10)
    mats(sc, "body", FL, [(.42, .40), (.42, -.40), (-.52, .40), (-.52, -.40)])
    # toe board and bulkhead
    A("body", "carpet", grid(.80, 1.10, -.78, .78, lambda X, Y: FL + .0 + (X - .80) * 1.3, 8, 8))
    # ---- dashboard
    ztop = .905

    def dash(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        ay = np.abs(y)
        xb = x + .10 * (ay / .8) ** 2                 # wraps towards the doors
        up = sd_box(np.c_[xb, y, z - .018 * (ay / .8) ** 2], (.80, 0, ztop - .060), (.205, .80, .058), .045)
        lo = sd_box(np.c_[xb + .32 * (z - .70), y, z], (.80, 0, .690), (.150, .79, .080), .050)
        hood = sd_box(np.c_[xb, y - DRV, z], (.665, 0, ztop - .012), (.060, .185, .020), .018)
        d = smin(up, lo, .03)
        return smin(d, hood, .03)

    D = blob(dash, (.5, -.82, .58), (1.05, .82, .97), res * 1.25)
    D, _ = clip(D, lambda p: np.abs(p[:, 1]) - .795)
    top, low = clip(D, lambda p: .762 - p[:, 2])
    A("body", "leather2", top)
    kn, rest = clip(low, lambda p: .735 - p[:, 2])
    A("body", "trim", kn)
    A("body", "leather", rest)
    # inlay strip with light line and slim vents
    n = 40
    ys = np.linspace(-.775, .775, n)

    def face_x(y, z):
        lo, hi = .30, .80
        for _ in range(26):
            m = (lo + hi) / 2
            if dash(np.array([[m, y, z]]))[0] < 0:
                hi = m
            else:
                lo = m
        return lo
    for z, h, mat, off in ((.752, .024, "wood", .0025), (.7705, .003, "ambient", .004), (.7335, .002, "gold", .004)):
        X = np.array([face_x(y, z) for y in ys]) - off
        R = [[(X[i] + .006, ys[i], z - h / 2), (X[i], ys[i], z - h / 2 + .001), (X[i], ys[i], z + h / 2 - .001), (X[i] + .006, ys[i], z + h / 2)] for i in range(n)]
        A("body", mat, loft(R, closed=False, caps=False, crease=50).flip() if False else loft(np.array(R)[::-1], closed=False, caps=False, crease=50))
    for y, w in ((-.66, .15), (.66, .15), (.0, .26)):
        x = face_x(y, .80) - .001
        A("body", "black", box(x + .010, y, .803, .030, w, .030, .006))
        A("body", "plastic", *[box(x - .004, y, .803 + k, .012, w - .014, .0025, .001) for k in (-.008, 0, .008)])
        A("body", "chrome", box(x - .005, y, .803, .006, .012, .020, .002))
    # ---- screens (planes face the cabin; canvas textures are applied in the browser)
    sc.node("screenC", (.560, 0, .800))
    fr = extrude(rrect(.43, .252, .016), .012, .003, "x").rot("y", 8).move(.566, 0, .805)
    A("body", "black", fr)
    A("body", "alu", box(.60, 0, .800, .055, .10, .05, .01))
    A("screenC", "screen", quad_x(.415, .238).rot("y", 8).move(.5586, 0, .805))
    sc.node("screenD", (.60, DRV, .880))
    A("body", "black", extrude(rrect(.31, .112, .012), .010, .003, "x").rot("y", 14).move(.606, DRV, .890))
    A("screenD", "screen", quad_x(.300, .102).rot("y", 14).move(.5998, DRV, .8905))
    # ---- steering
    sc.node("steer", (.440, DRV, .792), axis=[.90, .43, 0], open=120)
    st = []
    steering_wheel(lambda m, *a: [A("steer", m, q.rot("y", -25).move(.440, DRV, .792)) for q in a])
    A("body", "plastic", tube([(.47, DRV, .778), (.68, DRV, .68)], [.034, .046], 16, 5, False))
    A("body", "plastic", tube([(.50, DRV + .03, .775), (.485, DRV + .12, .80), (.47, DRV + .165, .808)], [.008, .008, .006], 8, 10))
    A("body", "plastic", tube([(.50, DRV - .03, .775), (.485, DRV - .12, .80), (.47, DRV - .165, .808)], [.008, .008, .006], 8, 10))
    pedals(A2(sc, "body"), .86, DRV + .02, FL + .02)
    A("body", "alu", box(.84, DRV + .17, FL + .10, .012, .06, .20, .004).rot("y", -30, (.84, 0, FL + .10)))
    # ---- centre console
    con = lambda p: smin(sd_box(p, (-.06, 0, .435), (.34, .118, .115), .035), sd_box(np.c_[p[:, 0] + (p[:, 2] - .5) * -.5, p[:, 1], p[:, 2]], (.36, 0, .53), (.22, .105, .055), .03), .06)
    c = blob(con, (-.45, -.14, .30), (.72, .14, .66), res * 1.2)
    a, b = clip(c, lambda p: np.abs(p[:, 1]) - .098)
    A("body", "trim", b)
    A("body", "leather2", a)
    A("body", "leather", blob(lambda p: sd_box(p, (-.23, 0, .562), (.155, .100, .026), .024), (-.42, -.12, .52), (-.05, .12, .60), res))
    A("body", "black", box(.12, 0, .550, .30, .180, .012, .005))
    A("body", "wood", box(.12, 0, .5555, .29, .170, .006, .002))
    for y in (-.043, .043):
        A("body", "chrome", lathe([(.036, .0), (.040, .003), (.041, -.002)], 32, "z").move(.03, y, .559))
        A("body", "dark", lathe([(.036, .001), (.034, -.05), (0, -.05)], 28, "z").flip().move(.03, y, .561))
    A("body", "leather2", box(.20, 0, .560, .13, .150, .006, .003))
    A("body", "alu", lathe([(0, .030), (.014, .029), (.020, .022), (.021, .0), (.023, -.004)], 32, "z").move(.335, 0, .60))
    A("body", "gold", lathe([(.0212, .010), (.0225, .008), (.0212, .006)], 32, "z").move(.335, 0, .60))
    A("body", "ambient", *[box(-.05, s * .1195, .47, .58, .002, .004, .0005) for s in (-1, 1)])
    A("body", "black", box(-.392, 0, .505, .012, .15, .07, .006))
    A("body", "plastic", *[box(-.399, 0, .515 + k, .006, .13, .003, .001) for k in (-.012, 0, .012)])
    # ---- seats
    o = seat(res)
    parts_ = split_seat(o)
    for s, y in (("L", .37), ("R", -.37)):
        nm = "seat" + s
        sc.node(nm, (-.10, y, FL), slide=[-.16, 0, 0])
        for k, v in parts_.items():
            A(nm, k, *[q.move(-.05, y, FL - .035) for q in v])
        for k, v in seat_base().items():
            A(nm, k, *[(q if y > 0 else q.scale(1, -1, 1)).move(-.05, y, FL - .035) for q in v])
        # shell on the back of the seat
        w = lambda p: sd_box(np.c_[(p[:, 0] + .345) * .94 + (p[:, 2] - .62) * .342, p[:, 1], (p[:, 2] - .62) * .94 - (p[:, 0] + .345) * .342], (0, 0, 0), (.018, .185, .25), .017)
        A(nm, "plastic", blob(w, (-.55, -.2, .36), (-.15, .2, .90), res * 1.3).move(-.012, y, -.0))
        A(nm, "red", box(-.155, y + (.268 if y < 0 else -.268), FL + .235, .022, .014, .030, .003))
        A(nm, "black", box(-.155, y + (.268 if y < 0 else -.268), FL + .200, .026, .020, .050, .004))
        sg = 1 if y > 0 else -1
        A("body", "black", belt_strap([(-.30, sg * .665, 1.18), (-.27, sg * .685, .95), (-.255, sg * .72, .62), (-.25, sg * .755, .40)], .046, 16, (1, 0, 0)))
        A("body", "chrome", box(-.31, sg * .660, 1.195, .03, .012, .045, .004))
    rear_bench(sc, res)
    # ---- roof furniture
    A("body", "black", box(.155, 0, 1.285, .11, .15, .028, .012))
    A("body", "led", *[box(.150, s * .035, 1.269, .030, .022, .004, .002) for s in (-1, 1)])
    A("body", "black", tube([(.36, 0, 1.285), (.33, 0, 1.255), (.325, 0, 1.235)], .007, 8, 6))
    A("body", "black", extrude(rrect(.235, .062, .026), .022, .008, "x").rot("y", -8).move(.322, 0, 1.205))
    A("body", "mirror", extrude(rrect(.222, .050, .022), .002, .0005, "x").rot("y", -8).move(.3105, 0, 1.2045))
    for y in (-.36, .36):
        A("body", "liner", extrude(rrect(.34, .13, .03), .014, .006).rot("y", 24).move(.36, y, 1.262))
    for sg in (-1, 1):
        for x in (.12, -.72):
            A("body", "liner", tube([(x + .09, sg * .545, 1.318), (x + .06, sg * .525, 1.288), (x - .06, sg * .525, 1.288), (x - .09, sg * .545, 1.318)], .009, 8, 14))


def A2(sc, node):
    return lambda m, *a: sc.add(node, m, *a)


def quad_x(w, h):
    """Rectangle facing -X (towards the rear of the car)."""
    v = np.array([(0, w / 2, -h / 2), (0, -w / 2, -h / 2), (0, -w / 2, h / 2), (0, w / 2, h / 2)], float)
    return Mesh(v, np.tile([-1.0, 0, 0], (4, 1)), [(0, 1, 2), (0, 2, 3)]).flip().flip() if False else _face(v, (-1, 0, 0))


def _face(v, n):
    f = np.array([(0, 1, 2), (0, 2, 3)])
    c = np.cross(v[1] - v[0], v[2] - v[0])
    if c @ np.array(n, float) < 0:
        f = f[:, ::-1]
    return Mesh(v, np.tile(np.array(n, float), (4, 1)), f)


def rear_bench(sc, res, X=-.98, W=.66, FL=FL, h=.195, tilt=27, mats_=("leather", "leather2")):
    A = sc.add
    base = FL + h

    def g(d, a, dep=.006, wd=.006):
        return d + dep * np.exp(-(a / wd) ** 2)

    def cush(p):
        x, y, z = p[:, 0] - X, p[:, 1], p[:, 2] - base
        q = np.c_[x, y, z - .10 * (x - .1)]
        d = sd_box(q, (.06, 0, 0), (.255, W, .075), .055)
        ay = np.abs(y)
        d = d + .018 * bell(ay, .34, .16) * (z > 0)
        for c in (.13, .56):
            d = g(d, ay - c)
        for k in (-.06, .06, .18):
            d = d + .004 * np.exp(-((x - k) / .007) ** 2) * (ay > .13) * (ay < .56)
        return d

    def back(p):
        q = np.c_[(p[:, 0] - X + .15), p[:, 1], p[:, 2] - base]
        a = np.radians(tilt)
        x, z = q[:, 0] * np.cos(a) + q[:, 2] * np.sin(a), -q[:, 0] * np.sin(a) + q[:, 2] * np.cos(a)
        ay = np.abs(q[:, 1])
        ww = W - .10 * sstep(.25, .6, z)
        d = sd_box(np.c_[x, ay * W / ww, z], (0, 0, .30), (.065, W, .30), .05)
        d = d + .018 * bell(ay, .34, .15)
        for c in (.13, .54):
            d = g(d, ay - c)
        for k in np.linspace(.14, .46, 4):
            d = d + .004 * np.exp(-((z - k) / .007) ** 2) * (ay > .13) * (ay < .54)
        for c in (0., .34):
            d = smin(d, sd_box(np.c_[x, ay - c if c else ay, z], (.0, 0, .665), (.040, .105, .060), .036), .02)
        return d

    for f, lo, hi in ((cush, (X - .24, -.72, base - .12), (X + .36, .72, base + .12)), (back, (X - .60, -.72, base - .05), (X + .06, .72, base + .72))):
        m = blob(f, lo, hi, res * 1.25)
        ins, rest = clip(m, lambda p: np.abs(np.abs(p[:, 1]) - .345) - .20)
        st, rest = clip(rest, lambda p: np.abs(np.abs(p[:, 1]) - .345) - .2035)
        A("body", mats_[1], ins)
        A("body", "stitch", st)
        A("body", mats_[0], rest)
    A("body", "carpet", box(X + .10, 0, FL + h / 2 - .04, .42, W * 2 + .04, h - .07, .02))
    for y in (-.34, -.05, .34):
        A("body", "red", box(X - .075, y + .06, base + .085, .03, .022, .014, .003))


def bay(sc, sk, P):
    """Front compartment: motor, inverter, cooling, 12 V battery."""
    A = lambda m, *a: sc.add("bay", m, *a)
    sc.node("bay")
    # structure
    A("dark", grid(1.02, 2.12, -.60, .60, lambda X, Y: .235 + 0 * X, 6, 6))
    A("paint", box(1.035, 0, .60, .03, 1.36, .66, .01))
    A("dark", box(1.055, 0, .62, .012, 1.30, .56, .01))
    for s in (-1, 1):
        A("paint", box(1.62, s * .575, .47, 1.05, .055, .13, .015))
        A("dark", box(1.50, s * .592, .47, .80, .010, .30, .003))
        for x in (S.XF,):
            f = lambda p: np.maximum(np.maximum(np.hypot(p[:, 0] - x, p[:, 2] - S.WR) - .415, .60 - np.abs(p[:, 1])), .30 - p[:, 2])
        # wheel house: half drum
        A("dark", lathe([(.412, .60), (.412, .93)], 40, "y", arc=(-12, 192)).move(S.XF, 0, S.WR).scale(1, s, 1).flip())
        A("dark", lathe([(.414, .60), (.414, .93)], 40, "y", arc=(-12, 192)).move(S.XF, 0, S.WR).scale(1, s, 1))
        A("dark", lathe([(.412, .60), (.10, .60)], 40, "y", arc=(-12, 192)).move(S.XF, 0, S.WR).scale(1, s, 1))
        # strut tower
        A("paint", lathe([(0, .765), (.075, .763), (.090, .752), (.105, .70), (.12, .60)], 36, "z").move(S.XF - .02, s * .585, 0))
        A("rubber", lathe([(0, .786), (.030, .785), (.042, .775), (.045, .762)], 28, "z").move(S.XF - .02, s * .585, 0))
        A("steel", bolts([(S.XF - .02 + np.cos(a) * .062, s * .585 + np.sin(a) * .062, .768) for a in np.radians([30, 150, 270])], .009, .012))
        A("steel", bolt((S.XF - .02, s * .585, .792), .011, .014))
    A("alu", tube([(S.XF - .02, -.56, .785), (S.XF - .13, -.40, .800), (S.XF - .13, .40, .800), (S.XF - .02, .56, .785)], .013, 12, 40))
    A("alu", *[box(S.XF - .02, s * .57, .778, .10, .06, .008, .003) for s in (-1, 1)])
    # ---- motor (axis across the car)
    mx, mz = 1.60, .435
    r = .128
    prof = [(0, -.20), (.055, -.20), (.060, -.185), (.105, -.182), (.118, -.170), (r, -.150)]
    for k in np.linspace(-.13, .09, 9):
        prof += [(r, k - .008), (r + .010, k - .005), (r + .010, k + .005), (r, k + .008)]
    prof += [(r, .115), (r + .012, .120), (r + .012, .150), (.110, .165), (.05, .170), (.05, .19), (0, .19)]
    A("cast", lathe(prof, 48, "y", crease=30).move(mx, -.06, mz))
    A("steel", bolts([(mx + np.cos(a) * (r - .010), -.232, mz + np.sin(a) * (r - .010)) for a in np.linspace(0, 2 * np.pi, 10, endpoint=False)], .008, .008, "y"))
    A("steel", bolts([(mx + np.cos(a) * (r + .001), .096, mz + np.sin(a) * (r + .001)) for a in np.linspace(0, 2 * np.pi, 12, endpoint=False)], .008, .016, "y"))
    gear = lambda p: smin(smin(sd_cap(p, (mx, .12, mz), (mx, .23, mz), .125), sd_cap(p, (mx - .17, .12, mz - .06), (mx - .17, .22, mz - .06), .100), .05),
                          sd_box(p, (mx - .08, .17, mz - .10), (.15, .045, .06), .02), .04) + .004 * np.cos(np.arctan2(p[:, 2] - mz, p[:, 0] - mx) * 12) * bell(p[:, 1], .245, .02)
    A("cast", blob(gear, (1.28, -.02, .20), (1.78, .40, .60), .011))
    A("steel", bolts([(mx + np.cos(a) * .10, .358, mz + np.sin(a) * .10) for a in np.linspace(0, 2 * np.pi, 9, endpoint=False)], .008, .008, "y"))
    A("gold", box(mx, -.02, mz + r + .010, .09, .10, .004, .001))
    A("label", box(mx, -.02, mz + r + .0125, .078, .088, .002, .0005))
    # ---- inverter and charger stack
    A("alu", box(1.435, -.04, .655, .40, .44, .085, .014, 3))
    A("alu", *[box(1.435, y, .703, .36, .007, .018, .002, 1) for y in np.linspace(-.23, .15, 20)])
    A("steel", bolts([(1.435 + sx * .185, -.04 + sy, .700) for sx in (-1, 1) for sy in (-.205, -.10, 0, .10, .205)], .007, .006))
    A("black", box(1.435, -.04, .7125, .24, .22, .012, .006))
    A("label", box(1.435, -.04, .7195, .20, .10, .002, .0005))
    A("orange", box(1.350, -.115, .7195, .030, .030, .0025, .0005))
    A("plastic", box(1.665, -.20, .650, .10, .16, .10, .015))
    for k, y in enumerate((-.16, -.20, -.24)):
        A("orange", tube([(1.63, y, .665), (1.72, y, .655), (1.755, y + .01, .58), (1.70, y + .03, .50), (mx + .06, y + .05, mz + .085)], .0125, 12, 34))
        A("black", cyl((1.625, y, .665), .017, .022, "x"))
    A("orange", tube([(1.28, .12, .66), (1.18, .16, .64), (1.12, .10, .52), (1.10, 0, .36), (1.02, 0, .24)], .016, 12, 40, ribs=26))
    A("orange", tube([(1.28, -.18, .66), (1.20, -.24, .63), (1.16, -.30, .50), (1.13, -.32, .30)], .013, 12, 34))
    A("black", *[cyl((1.262, y, .66), .022, .030, "x") for y in (.12, -.18)])
    # ---- 12 V battery (left) with terminals
    A("black", box(1.235, -.435, .60, .19, .245, .17, .012))
    A("plastic", box(1.235, -.435, .690, .196, .251, .022, .006))
    A("label", box(1.235, -.435, .7015, .10, .16, .002, .0005))
    A("red", box(1.300, -.345, .708, .040, .045, .022, .006))
    A("black", box(1.300, -.525, .706, .034, .036, .018, .005))
    A("red", tube([(1.318, -.345, .708), (1.37, -.36, .70), (1.40, -.33, .67)], .007, 8, 14))
    A("black", tube([(1.318, -.525, .705), (1.38, -.56, .68), (1.42, -.575, .60)], .007, 8, 14))
    # ---- coolant bottle (right, blue)
    tk = lambda p: smin(sd_box(p, (1.265, .430, .610), (.085, .115, .085), .032), sd_cap(p, (1.265, .445, .68), (1.265, .445, .725), .034), .03)
    A("tank", blob(tk, (1.15, .28, .50), (1.38, .58, .78), .009))
    fluid = lambda p: np.maximum(tk(p) + .006, p[:, 2] - .655)
    A("coolant", blob(fluid, (1.15, .28, .50), (1.38, .58, .78), .009))
    cap = [(0, .783), (.030, .782), (.036, .776), (.037, .752), (.034, .750)]
    A("black", lathe(cap, 32, "z").move(1.265, .445, 0))
    A("yellow", lathe([(0, .7838), (.016, .7836)], 20, "z").move(1.265, .445, 0))
    A("rubber", tube([(1.30, .52, .54), (1.42, .54, .50), (1.60, .50, .46), (1.86, .44, .50), (1.98, .40, .52)], .016, 12, 40))
    A("rubber", tube([(1.34, .36, .56), (1.40, .30, .56), (1.44, .22, .60), (1.44, .19, .64)], .013, 12, 26))
    # washer bottle, brake fluid
    A("tank", blob(lambda p: sd_box(p, (1.80, .47, .55), (.075, .055, .08), .025), (1.70, .39, .45), (1.90, .55, .66), .01))
    A("coolant", box(1.80, .47, .52, .135, .095, .085, .02))
    A("plastic", tube([(1.80, .47, .63), (1.80, .47, .665)], .020, 12, 3, False), cyl((1.80, .47, .672), .027, .014))
    A("tank", box(1.13, -.20, .72, .075, .11, .055, .016))
    A("yellow", box(1.13, -.20, .708, .060, .095, .022, .008))
    A("black", cyl((1.13, -.20, .757), .024, .020))
    A("black", lathe([(0, .0), (.105, -.004), (.115, -.02), (.115, -.05)], 36, "x").move(1.115, DRV + .02, .60))
    # ---- heat pump manifold + pipes
    A("alu", box(1.80, .20, .56, .13, .16, .10, .012))
    for i, (y, z) in enumerate(((.15, .62), (.21, .62), (.27, .62))):
        A("gunmetal", cyl((1.80, y, z + .012), .020, .055), cyl((1.80, y, z + .042), .012, .012))
    A("alu", tube([(1.74, .16, .56), (1.70, .10, .57), (1.70, -.02, .56), (1.78, -.10, .53), (1.95, -.14, .52)], .007, 10, 36))
    A("alu", tube([(1.74, .24, .54), (1.72, .32, .54), (1.80, .37, .54), (1.96, .36, .53)], .009, 10, 30))
    A("gunmetal", lathe([(0, -.10), (.05, -.10), (.058, -.09), (.058, .08), (.045, .10), (0, .10)], 32, "y").move(1.84, -.02, .36))
    # ---- radiator pack
    A("black", box(2.055, 0, .455, .028, 1.04, .35, .008))
    A("steel", *[box(2.036, 0, z, .008, .96, .003, .001, 1) for z in np.linspace(.31, .63, 22)])
    A("plastic", box(2.03, 0, .628, .06, .98, .03, .012))
    A("plastic", extrude(ngon(40, .165), .03, .004, "x").move(2.005, -.22, .47), extrude(ngon(40, .165), .03, .004, "x").move(2.005, .22, .47))
    for y in (-.22, .22):
        A("dark", lathe([(.0, .0), (.150, .0)], 36, "x").flip().move(1.9885, y, .47))
        for i in range(7):
            A("gunmetal", box(0, 0, .085, .006, .042, .115, .003).rot("z", 28).rot("x", 360 / 7 * i).move(1.982, y, .47))
        A("black", cyl((1.980, y, .47), .034, .022, "x"))
    # moulded covers cut from the bonnet skin itself, so they follow the opening
    hs = P["hood"]
    gh = metric(B.HOOD, sk.nrm, near=.4)

    def cov(p):
        e = -gh(p)
        ay = np.abs(p[:, 1])
        tower = .118 - np.hypot(p[:, 0] - S.XF + .02, ay - .585)
        edge = np.maximum(e - .155 + .05 * sstep(1.5, 1.2, p[:, 0]), 1.24 - p[:, 0])
        return np.maximum(smin(edge, 1.905 + .10 * bell(ay, 0, .22) - p[:, 0], .06), tower)
    c, _ = clip(hs, lambda p: np.maximum(cov(p), gh(p) + .052))
    c = sk.fix(c)
    dep = lambda p: .052 + .022 * sstep(.0, .05, -cov(p)) * 0 + .010 * bell(np.abs(p[:, 1]), .30, .02) + .010 * bell(np.abs(p[:, 1]), .15, .02)
    cv = recompute_normals(offset(c, dep(c.v))).flip()
    A("plastic", panel(cv, .035, .005))
    A("chrome", *[cyl((x, s * y, sk_z(sk, x, y) - .050), .011, .006) for x, y in ((2.02, .30), (1.98, .50), (1.75, .60)) for s in (-1, 1)])
    A("chrome", tube([(2.10, -.05, .672), (2.13, 0, .672), (2.10, .05, .672)], .006, 8, 10))
    # bonnet inner frame
    h = P["hood_p"]
    g = metric(B.HOOD, sk.nrm, near=.3)

    def dep(p):
        e = -g(p)
        ay = np.abs(p[:, 1])
        rib = np.maximum(bell(ay, .30 + .10 * (p[:, 0] - 1.7), .055), bell(ay, .0, .05))
        rib = np.maximum(rib, bell(p[:, 0], 1.66 + .1 * ay, .055))
        rib = np.maximum(rib, sstep(.12, .07, e))
        return .026 + .026 * rib * sstep(.012, .03, e)
    sc.add("hood", "gunmetal", recompute_normals(offset(h, dep(h.v))))
    sc.add("hood", "steel", tube([(2.16, -.03, .655), (2.17, -.03, .625), (2.17, .03, .625), (2.16, .03, .655)], .005, 8, 14))
    for s in (-1, 1):
        A("steel", tube([(1.12, s * .635, .835), (1.32, s * .655, .815)], .009, 10, 4, False))


def sk_z(sk, x, y):
    """Height of the outer skin above a plan position."""
    lo, hi = .4, 2.0
    for _ in range(26):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if sk.f(np.array([[x, y, m]]))[0] < 0 else (lo, m)
    return lo


def sk_x(sk, y, z, front=True):
    """Nose (or tail) position of the outer skin at a height."""
    s = 1 if front else -1
    lo, hi = 1.6, 3.2
    for _ in range(26):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if sk.f(np.array([[s * m, y, z]]))[0] < 0 else (lo, m)
    return s * lo


def boot(sc, sk, P):
    A = lambda m, *a: sc.add("body", m, *a)
    A("carpet", grid(-2.44, -1.22, -.55, .55, lambda X, Y: .520 + 0 * X, 6, 6))
    for s in (-1, 1):
        A("carpet", _wall([(-1.22, .55), (-1.75, .56), (-2.20, .60), (-2.42, .56)], .515, .90, s))
        A("dark", lathe([(.412, .60), (.412, .94)], 40, "y", arc=(-12, 192)).move(S.XR, 0, S.WR).scale(1, s, 1).flip())
        A("dark", lathe([(.412, .60), (.10, .60)], 40, "y", arc=(-12, 192)).move(S.XR, 0, S.WR).scale(1, s, 1))
        A("led", box(-2.05, s * .585, .78, .05, .008, .020, .003))
        A("steel", tube([(-1.22, s * .575, .99), (-1.62, s * .60, .90)], .009, 10, 4, False))
        A("chrome", tube([(-1.40, s * .50, .525), (-1.42, s * .47, .540), (-1.46, s * .47, .540), (-1.48, s * .50, .525)], .004, 6, 10))
    A("trim", panel(grid(-2.45, -2.36, -.50, .50, lambda X, Y: .690 - .03 * (np.abs(Y) / .5) ** 2, 4, 20), .17, .006))
    A("alu", box(-2.41, 0, .694, .055, .74, .006, .002))
    A("steel", box(-2.47, 0, .70, .03, .05, .02, .005))
    # luggage set so the boot shows its size
    for x, y, w, h, m in ((-1.92, .20, .42, .22, "navyCase"), (-1.92, -.26, .36, .20, "goldCase")):
        c = "leather2" if m == "navyCase" else "tan"
        A(c, box(x, y, .525 + h / 2, .52, w, h, .035, 3))
        A("gold", *[box(x + k, y, .525 + h / 2, .012, w + .004, h + .004, .034, 3) for k in (-.12, .12)])
        A("black", tube([(x + .10, y - w / 2, .525 + h / 2), (x + .07, y - w / 2 - .035, .525 + h / 2), (x - .07, y - w / 2 - .035, .525 + h / 2), (x - .10, y - w / 2, .525 + h / 2)], .008, 8, 14))
    # hatch inner trim
    h = P["hatch_p"]
    g = metric(B.hatch, sk.nrm, near=.3)
    keep, edge = clip(h, g, -.045)
    dep = lambda m: .028 + .030 * sstep(.045, .08, -g(m.v)) * sstep(0, .05, B.RGLASS(m.v))
    sc.add("hatch", "trim", recompute_normals(offset(keep, dep(keep))))
    sc.add("hatch", "paint", offset(edge, .028))


def _wall(pts, z0, z1, s):
    p = path([(a, b, 0) for a, b in pts], 16)
    R = [[(q[0], q[1] * s, z) for z in np.linspace(z0, z1, 6)] for q in p]
    m = loft(R, closed=False, caps=False, crease=50)
    return m if (m.n[:, 1].mean() < 0) == (s > 0) else m.flip()


def under(sc):
    A = lambda m, *a: sc.add("under", m, *a)
    sc.node("under")
    # ---- battery tray
    A("alu", box(0, 0, .205, 1.98, 1.42, .095, .016, 3))
    A("cast", box(0, 0, .1545, 1.86, 1.30, .008, .004))
    A("alu", *[box(x, 0, .1500, .034, 1.24, .010, .004) for x in np.linspace(-.80, .80, 9)])
    A("alu", *[box(0, y, .1500, 1.80, .030, .010, .004) for y in (-.42, 0, .42)])
    A("steel", bolts([(x, s * .680, .156) for x in np.linspace(-.93, .93, 15) for s in (-1, 1)] + [(s * .955, y, .156) for y in np.linspace(-.6, .6, 9) for s in (-1, 1)], .010, .012))
    A("orange", box(.62, .21, .1445, .16, .10, .002, .0005))
    A("label", box(.62, -.21, .1445, .22, .12, .002, .0005))
    A("yellow", box(.40, .21, .1445, .06, .06, .002, .0005))
    # ---- battery cells, shown by the x-ray view
    sc.node("cells")
    for i in range(6):
        for j in range(2):
            x, y = -.80 + i * .32, (-.33, .33)[j]
            sc.add("cells", "cell", box(x, y, .278, .29, .60, .050, .008))
            sc.add("cells", "ambient", *[box(x, y + k, .3045, .26, .006, .002, .0005) for k in np.linspace(-.24, .24, 7)])
            sc.add("cells", "copper", box(x, y, .3055, .020, .54, .003, .001))
    # ---- front and rear subframes with suspension
    for X, rear in ((S.XF, False), (S.XR, True)):
        k = -1 if rear else 1
        ring = [(X + k * .27, -.36, .215), (X + k * .27, .36, .215), (X + k * .05, .42, .20), (X - k * .26, .38, .215), (X - k * .26, -.38, .215), (X + k * .05, -.42, .20), (X + k * .27, -.36, .215)]
        A("iron", tube(ring[:2], .032, 12, 8, False), tube([ring[1], ring[2], ring[3]], .030, 12, 20), tube([ring[3], ring[4]], .032, 12, 8, False), tube([ring[4], ring[5], ring[6]], .030, 12, 20))
        for s in (-1, 1):
            y0, y1 = s * .40, s * .715
            A("alu", _arm([(X + k * .17, y0, .205), (X - k * .16, y0, .205)], (X, y1, .195), .030))
            A("rubber", *[cyl((X + a, y0, .205), .030, .05, "x") for a in (k * .17, -k * .16)])
            A("alu", _arm([(X + .09, s * .43, .47), (X - .10, s * .43, .47)], (X, s * .69, .485), .018))
            A("cast", blob(lambda p: smin(sd_cap(p, (X, s * .715, .20), (X - k * .02, s * .70, .48), .030), sd_cap(p, (X, s * .69, .355), (X, s * .745, .355), .060), .04), (X - .1, min(s * .6, s * .8), .14), (X + .1, max(s * .6, s * .8), .54), .012))
            A("steel", bolt((X, y1, .162), .014, .014))
            # damper + spring
            A("gunmetal", tube([(X - .02, s * .62, .24), (X - .02, s * .60, .50)], .026, 14, 3, False))
            A("chrome", tube([(X - .02, s * .60, .50), (X - .02, s * .588, .70)], .011, 10, 3, False))
            A("gold", coil((X - .02, s * .603, .40), .056, .30, 6.0, .0075))
            # half shaft with boots
            zc = .355
            A("steel", tube([(X + (.12 if not rear else .06), s * .28, .39), (X, s * .70, zc)], .015, 12, 3, False))
            A("rubber", tube([(X + (.10 if not rear else .05), s * .33, .387), (X + .05, s * .43, .378)], [.050, .024], 16, 24, False, True, 5))
            A("rubber", tube([(X + .02, s * .58, .364), (X, s * .67, .357)], [.024, .050], 16, 24, False, True, 5))
            if not rear:
                A("steel", tube([(X - .15, s * .34, .30), (X - .13, s * .70, .30)], .010, 10, 3, False))
                A("rubber", tube([(X - .15, s * .26, .30), (X - .145, s * .40, .30)], [.026, .017], 14, 24, False, True, 7))
            else:
                A("alu", tube([(X + .17, s * .42, .26), (X + .06, s * .70, .24)], .013, 10, 3, False))
            A("steel", tube([(X + k * .22, s * .52, .30), (X + k * .10, s * .60, .27)], .008, 8, 3, False))
        A("steel", tube([(X + k * .22, -.52, .30), (X + k * .24, -.42, .255), (X + k * .24, .42, .255), (X + k * .22, .52, .30)], .011, 10, 40))
        if not rear:
            A("alu", tube([(X - .15, -.28, .30), (X - .15, .28, .30)], .030, 14, 3, False))
    # rear motor
    mx, mz = -1.44, .385
    r = .125
    prof = [(0, -.20), (.10, -.19), (r, -.165)]
    for q in np.linspace(-.14, .10, 9):
        prof += [(r, q - .008), (r + .010, q - .005), (r + .010, q + .005), (r, q + .008)]
    prof += [(r + .012, .12), (r + .012, .15), (.05, .17), (0, .17)]
    A("cast", lathe(prof, 44, "y", crease=30).move(mx, -.06, mz))
    A("cast", blob(lambda p: smin(sd_cap(p, (mx, .13, mz), (mx, .22, mz), .118), sd_cap(p, (mx + .15, .13, mz - .02), (mx + .15, .20, mz - .02), .095), .05), (-1.60, .0, .22), (-1.14, .36, .54), .012))
    A("steel", bolts([(mx + np.cos(a) * .098, .340, mz + np.sin(a) * .098) for a in np.linspace(0, 2 * np.pi, 9, endpoint=False)], .008, .008, "y"))
    A("orange", tube([(-.98, .10, .23), (-1.10, .06, .27), (-1.22, -.02, .36), (-1.32, -.10, .46)], .015, 12, 30, ribs=22))
    # ---- aero covers with ducts and fasteners
    fp = [(2.22, .36), (2.10, .66), (1.90, .74), (1.86, .52), (1.80, .44), (1.12, .44), (1.06, .74), (1.00, .74)]
    for pts, z in ((fp, .176),):
        poly = np.array(pts + [(a, -b) for a, b in pts[::-1]])
        A("under", extrude(poly, .008, .002).move(0, 0, z))
    rp = [(-1.00, .74), (-1.06, .74), (-1.12, .40), (-1.70, .40), (-1.78, .46), (-1.86, .72), (-2.10, .72), (-2.36, .56)]
    poly = np.array(rp + [(a, -b) for a, b in rp[::-1]])
    m = extrude(poly, .008, .002)
    lift = lambda x: .176 + .13 * sstep(-1.75, -2.4, x)
    m.v[:, 2] += lift(m.v[:, 0])
    A("under", m)
    A("under", *[box(-2.10, y, .245, .42, .008, .085, .003).rot("y", -11, (-2.10, y, .245)) for y in (-.42, -.21, 0, .21, .42)])
    A("steel", bolts([(x, y, .171) for x, y in ((2.12, .30), (2.12, -.30), (1.70, .40), (1.70, -.40), (1.20, .40), (1.20, -.40), (1.95, .60), (1.95, -.60), (-1.2, .36), (-1.2, -.36), (-1.65, .36), (-1.65, -.36))], .010, .006))
    A("dark", *[extrude(np.array([(1.62, y), (1.46, y + .05), (1.44, y), (1.46, y - .05)]), .003, .0005).move(0, 0, .1712) for y in (-.18, .18)])
    A("dark", *[box(1.95, 0, .171, .012, .36, .003, .001).move(-k * .035) for k in range(5)])
    # side skirts under the sills with jacking points
    for s in (-1, 1):
        A("under", box(0, s * .775, .176, 1.92, .115, .014, .005))
        A("rubber", *[cyl((x, s * .775, .163), .032, .016) for x in (.80, -.80)])


def _arm(a, b, r):
    b = np.array(b, float)
    f = lambda p: smin(np.minimum(sd_cap(p, a[0], b, r, r * .8), sd_cap(p, a[1], b, r, r * .8)), sd_cap(p, a[0], a[1], r * .55), r * 1.6)
    pts = np.array([*a, b])
    return blob(f, pts.min(0) - r * 1.4, pts.max(0) + r * 1.4, .012)


def wheels(sc):
    sc.node("wheelMesh")
    first = None
    for nm, x, s in (("wheelFL", S.XF, 1), ("wheelFR", S.XF, -1), ("wheelRL", S.XR, 1), ("wheelRR", S.XR, -1)):
        n = sc.node(nm, (x, s * S.TRACK, S.WR))
        nb = sc.node("hub" + nm[-2:], (x, s * S.TRACK, S.WR))
        if first is None:
            wheel_turbine(lambda m, *a: sc.add(nm, m, *[q.move(x, S.TRACK, S.WR) for q in a]), S.WR, .258, .245)
            brake(lambda m, *a: sc.add(nb.name, m, *[q.move(x, S.TRACK, S.WR) for q in a]))
            first = nm
        else:
            n.instances, nb.instances = first, "hubFL"
            if s < 0:
                n.rotz = nb.rotz = 180
    del sc.nodes["wheelMesh"]


def lamps(sc, sk, P):
    A = lambda m, *a: sc.add("body", m, *a)
    # headlight bowls sit behind the clear lens, following the skin
    src = P["bumpF"]
    a, _ = clip(join([src, P["body"]]), metric(B.HEAD, sk.nrm), -.001)
    a = sk.fix(a)
    A("dark", offset(a, .055).flip())
    A("black", rim(a, .055, .001, 1))
    g = metric(B.HEAD, sk.nrm)
    drl, _ = clip(a, lambda p: np.maximum(np.abs(g(p) + .0135) - .0045, .0 - p[:, 2] + .0))
    drl, _ = clip(drl, lambda p: (p[:, 2] - .60) - .9)
    A("led", offset(drl, .010).flip(), rim(offset(drl, .010).flip(), .018, .001, 1))
    for s in (-1, 1):
        for ang, z in ((31.5, .632), (37.5, .652), (43.5, .682)):
            d = np.array([np.cos(np.radians(ang)), s * np.sin(np.radians(ang)), 0])
            t = np.linspace(.3, 1.3, 400)
            q = np.array([1.30, 0, z]) + t[:, None] * d
            i = np.argmax(sk.f(q) > 0)
            c = q[i] - d * .034
            lens_projector(A, c, .0165, (1, s * .25, -.02))
    # tail light internals
    t, _ = clip(join([P["hatch"]]), metric(B.TAIL, sk.nrm), -.001)
    t2, _ = clip(join([P["body"], P["bumpR"]]), metric(B.TAIL, sk.nrm), -.001)
    for nd, q in (("hatch", sk.fix(t)), ("body", sk.fix(t2))):
        sc.add(nd, "dark", offset(q, .034).flip())
        bar, _ = clip(q, lambda p: np.abs(p[:, 2] - .868 - .018 * sstep(.4, .95, np.abs(p[:, 1]))) - .0075)
        sc.add(nd, "tail", offset(bar, .012).flip())
        for k in (-.020, .020):
            bar, _ = clip(q, lambda p: np.maximum(np.abs(p[:, 2] - .868 - k - .018 * sstep(.4, .95, np.abs(p[:, 1]))) - .003, .45 - np.abs(p[:, 1])))
            sc.add(nd, "tail", offset(bar, .012).flip())
    # charge port behind the flap (left rear)
    c = np.array([-1.93, .0, .80])
    y = 1.2
    while sk.f(np.array([[c[0], y, c[2]]]))[0] > 0:
        y -= .002
    A("dark", box(-1.93, y - .062, .80, .165, .012, .125, .01))
    A("black", _tray(-1.93, y - .003, .80, .166, .126, .058))
    A("plastic", cyl((-1.93, y - .040, .815), .036, .04, "y"), cyl((-1.93, y - .040, .765), .024, .04, "y"))
    A("chrome", *[cyl((-1.93 + np.cos(q) * .018, y - .019, .815 + np.sin(q) * .018), .0045, .004, "y", .001, 10) for q in np.radians([90, 162, 234, 306, 18])])
    A("orange", *[cyl((-1.93 + k, y - .019, .765), .007, .004, "y", .001, 12) for k in (-.011, .011)])
    A("ambient", box(-1.93, y - .012, .855, .10, .006, .004, .001))


def _tray(x, y, z, w, h, d):
    o = rrect(w, h, .03)
    R = [[(x + a, y - k, z + b) for a, b in o] for k in (0, d)]
    m = loft(R, closed=True, caps=False, crease=50)
    c = m.v - np.array([x, y - d / 2, z])
    return m.flip() if (m.n * c)[:, [0, 2]].sum() > 0 else m


def outside(sc, sk):
    """Mirrors, wipers, badges, plates, grille louvres."""
    A = lambda m, *a: sc.add("body", m, *a)
    for s in (-1, 1):
        f = lambda p: smax(sd_ell(np.c_[p[:, 0] - .22 * (np.abs(p[:, 1]) - 1.0), np.abs(p[:, 1]), p[:, 2]], (.80, 1.005, 1.045), (.105, .118, .062)), .735 - p[:, 0] + .10 * (np.abs(p[:, 1]) - 1.0), .02)
        lo, hi = ((.66, .86, .96), (.95, 1.15, 1.13)) if s > 0 else ((.66, -1.15, .96), (.95, -.86, 1.13))
        nm = "doorF" + ("L" if s > 0 else "R")
        m = blob(f, lo, hi, .009)
        gl, sh = clip(m, lambda p: p[:, 0] - (.738 + .10 * (np.abs(p[:, 1]) - 1.0)))
        up, dn = clip(sh, lambda p: 1.022 - p[:, 2])
        sc.add(nm, "paint", up)
        sc.add(nm, "black", dn)
        sc.add(nm, "black", gl)
        sc.add(nm, "mirror", extrude(rrect(.185, .088, .034), .003, .001, "x").rot("z", s * 6).move(.731, s * 1.005, 1.046))
        sc.add(nm, "black", tube([(.80, s * .855, .965), (.80, s * .90, .985), (.80, s * .945, 1.015)], [.030, .022, .020], 12, 10).scale(1, 1, 1))
        sc.add(nm, "amber", box(.885, s * 1.045, 1.040, .012, .10, .005, .002).rot("z", -s * 24, (.885, s * 1.045, 1.04)))
    # wipers
    for y0, y1 in ((-.10, -.62), (.45, -.06)):
        A("black", tube([(1.10, y0, .925), (1.07, (y0 + y1) / 2, .945), (1.03, y1, .945)], [.010, .006, .004], 6, 12))
        A("rubber", box(1.045, (y0 + y1) / 2 - .03, .952, .012, abs(y1 - y0) * 1.0, .010, .003))
    # nose badge and script
    bx = sk_x(sk, 0, .560)
    A("gold", lathe([(0, .006), (.024, .005), (.030, .002), (.031, -.006)], 36, "x").rot("y", -8).move(bx + .001, 0, .560))
    # active grille louvres
    for z in np.linspace(.300, .405, 5):
        A("plastic", box(2.288, 0, z, .030, .92 - abs(z - .36) * 1.2, .006, .002).rot("y", -18, (2.288, 0, z)))
    # plates
    for nm, x, z, t in (("plateF", sk_x(sk, 0, .345) + .006, .345, 0), ("plateR", -2.552, .60, 4)):
        sc.node(nm, (x, 0, z))
        sg = 1 if x > 0 else -1
        q = quad_x(.34, .11)
        q = q if sg < 0 else q.rot("z", 180)
        sc.add(nm, "plate", q.rot("y", t).move(x + sg * .0036, 0, z))
        A("black", extrude(rrect(.352, .122, .012), .006, .002, "x").rot("y", t).move(x, 0, z))
    A("led", box(-2.555, 0, .665, .012, .12, .008, .002))
