"""Reusable car parts: wheels, brakes, suspension, seats, steering wheel, lamps."""
import numpy as np
from .geom import *


# ---------------------------------------------------------------- wheel (left side, outer face +Y, centred at 0)
def tyre(R, rim_r, w, grooves=4, block=0):
    h = w / 2
    sh = R - rim_r
    p = [(rim_r - .004, -h * .80), (rim_r + .006, -h * .92), (rim_r + sh * .35, -h * 1.02), (rim_r + sh * .62, -h * 1.0), (R - .018, -h * .92), (R - .006, -h * .80)]
    g = np.linspace(-h * .72, h * .72, grooves + 2)[1:-1]
    p.append((R - .001, -h * .72))
    for c in g:
        p += [(R, c - .006), (R - .008, c - .0045), (R - .008, c + .0045), (R, c + .006)]
    p.append((R - .001, h * .72))
    q = [(a, -b) for a, b in p[:6]][::-1]
    q.insert(2, (rim_r + sh * .80, h * .985))
    m = lathe(p + q, 72, "y", crease=40)
    out = [m]
    if block:  # shoulder lugs for off-road tyres
        for i in range(block):
            a = 360 / block * i
            for s in (-1, 1):
                out.append(box(0, s * h * .86, R - .012, .05, .040, .026, .005, 1).rot("y", a + (180 / block if s > 0 else 0)))
    return join(out)


def rim_barrel(r, w):
    h = w / 2
    p = [(r + .010, h * .90), (r + .013, h * .97), (r + .006, h * 1.0), (r - .006, h * .97), (r - .012, h * .84), (r - .018, h * .3), (r - .016, -h * .6),
         (r + .008, -h * .86), (r + .012, -h * .93), (r - .004, -h * .93), (r - .024, -h * .62), (r - .026, h * .3), (r - .02, h * .7)]
    return lathe(p + [p[0]], 72, "y", crease=50)


def spoke(r0, r1, a_of, w_of, y_of, th=.028, bev=.004, n=9):
    """One spoke as (back+sides, front face). Functions take t in 0..1."""
    rings, face = [], []
    for t in np.linspace(0, 1, n):
        r = r0 + (r1 - r0) * t
        a, w, y = np.radians(a_of(t)), w_of(t) / 2, y_of(t)
        c = np.array([np.sin(a) * r, y, np.cos(a) * r])
        s = np.array([np.cos(a), 0, -np.sin(a)])
        Y = np.array([0, 1.0, 0])
        b = min(bev, w * .5)
        rings.append([c - s * (w - b), c - s * w - Y * b, c - s * w * .82 - Y * th, c + s * w * .82 - Y * th, c + s * w - Y * b, c + s * (w - b)])
        face.append([c - s * (w - b), c + s * (w - b)])
    R = np.array(rings)
    body = loft(R, closed=False, caps=False, crease=30)
    f = np.array(face)
    k = len(f)
    V = f.reshape(-1, 3)
    i = np.arange(k - 1) * 2
    F = np.vstack([np.c_[i, i + 1, i + 3], np.c_[i, i + 3, i + 2]])
    fm = shade(V, F, 60)
    if fm.n[:, 1].mean() < 0:
        fm = fm.flip()
    a = body.v[body.f]
    fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])
    ctr = R[:, :, :].mean(1)
    cc = a.mean(1)
    near = ctr[np.argmin(((cc[:, None] - ctr[None]) ** 2).sum(-1), 1)]
    if (fn * (cc - near)).sum() < 0:
        body = body.flip()
    return body, fm


def wheel_turbine(sc_add, R=.355, rim=.258, w=.250, n=10):
    """EV wheel: blade spokes, dark flanks, machined faces."""
    sc_add("rubber", tyre(R, rim, w))
    sc_add("gunmetal", rim_barrel(rim, w))
    h = w / 2
    for i in range(n):
        base = 360 / n * i
        b, f = spoke(.050, rim - .012, lambda t: base + 16 * t ** 1.4, lambda t: .030 + .030 * t ** 1.6 + .012 * (1 - t) ** 4,
                     lambda t: h * (.52 - .16 * np.sin(np.pi * min(t * 1.05, 1)) + .30 * t ** 3), .026)
        sc_add("gunmetal", b)
        sc_add("machined", f)
        b, f = spoke(.120, rim - .012, lambda t: base + 5 - 6 * t, lambda t: .010 + .010 * t, lambda t: h * (.40 - .05 * t + .36 * t ** 3), .02, .003)
        sc_add("gunmetal", b, f)
    sc_add("gunmetal", lathe([(0, h * .50), (.050, h * .50), (.066, h * .44), (.070, h * .20), (.060, h * .1), (0, h * .1)], 40, "y"))
    sc_add("gold", lathe([(0, h * .545), (.024, h * .54), (.030, h * .52), (.031, h * .49)], 32, "y"))
    for i in range(5):
        a = np.radians(72 * i + 18)
        sc_add("steel", cyl((np.sin(a) * .046, h * .52, np.cos(a) * .046), .0085, .012, "y", .002, 6))
    _valve(sc_add, rim, h)


def wheel_offroad(sc_add, R=.395, rim=.228, w=.265, n=6):
    """Pickup wheel: six split spokes and all-terrain tyre."""
    sc_add("rubber", tyre(R, rim, w, 3, 26))
    sc_add("gunmetal", rim_barrel(rim, w))
    h = w / 2
    for i in range(n):
        base = 360 / n * i
        for s in (-1, 1):
            b, f = spoke(.052, rim - .012, lambda t: base + s * (5 + 7 * t), lambda t: .030 + .012 * t,
                         lambda t: h * (.60 - .10 * np.sin(np.pi * t) + .20 * t ** 3), .034, .005)
            sc_add("gunmetal", b)
            sc_add("machined", f)
    sc_add("gunmetal", lathe([(0, h * .60), (.050, h * .60), (.072, h * .52), (.075, h * .2), (0, h * .1)], 40, "y"))
    sc_add("black", lathe([(0, h * .68), (.030, h * .67), (.034, h * .62), (.034, h * .58)], 32, "y"))
    for i in range(6):
        a = np.radians(60 * i + 30)
        sc_add("chrome", cyl((np.sin(a) * .054, h * .63, np.cos(a) * .054), .010, .020, "y", .003, 6))
    _valve(sc_add, rim, h)


def wheel_simple(sc_add, R, rim, w, n=5, mats=("alu", "alu")):
    """Light wheel for show cars."""
    p = [(rim - .004, -w * .42), (R - .02, -w * .5), (R, -w * .38), (R, w * .38), (R - .02, w * .5), (rim + .01, w * .47), (rim - .004, w * .42)]
    sc_add("rubber", lathe(p, 48, "y", 30))
    sc_add(mats[0], lathe([(rim + .008, w * .46), (rim - .004, w * .48), (rim - .014, w * .36), (rim - .02, -w * .4)], 48, "y", 50))
    sc_add("dark", lathe([(0, -w * .05), (rim - .015, -w * .05)], 32, "y"))
    sc_add("disc", lathe([(0, w * .02), (rim * .72, w * .02), (rim * .72, 0)], 32, "y"))
    for i in range(n):
        for s in (-1, 1):
            b, f = spoke(.045, rim - .008, lambda t: 360 / n * i + s * (4 + 9 * t), lambda t: .026 + .010 * t, lambda t: w * (.26 - .04 * np.sin(np.pi * t) + .12 * t ** 3), .02, .003, 6)
            sc_add(mats[0], b)
            sc_add(mats[1], f)
    sc_add(mats[0], lathe([(0, w * .29), (.045, w * .28), (.062, w * .22), (.062, .0)], 24, "y"))


def _valve(sc_add, rim, h):
    sc_add("rubber", tube([(0, h * .72, rim - .012), (0, h * .86, rim - .035)], .004, 6, 3))


def brake(sc_add, r=.178, y=-.012, cal="caliper", drilled=True):
    """Ventilated disc and caliper, wheel frame, outer face +Y."""
    for s in (0, -.018):
        sc_add("disc", lathe([(.098, y + s), (r - .002, y + s), (r, y + s - .002), (r, y + s - .007), (.098, y + s - .008)], 56, "y"))
    sc_add("iron", lathe([(.05, y + .016), (.088, y + .016), (.098, y + .008), (.100, y - .02), (0.05, y - .02)], 40, "y"))
    sc_add("iron", lathe([(.105, y - .008), (r - .006, y - .008), (r - .006, y - .018), (.105, y - .018)], 40, "y"))
    if drilled:
        for i in range(24):
            for k, rr in enumerate((.118, .137, .157)):
                a = np.radians(i * 15 + k * 5)
                sc_add("dark", cyl((np.sin(a) * rr, y + .0003, np.cos(a) * rr), .0032, .0012, "y", .0002, 8))
    # caliper hugging the disc, rear side of the wheel
    A = np.radians(np.linspace(-34, 34, 13))
    ro, ri = r + .020, r - .058
    for y0, y1, mat in ((y + .006, y + .036, cal), (y - .060, y - .028, cal)):
        o = np.r_[np.c_[-np.cos(A) * ro, np.sin(A) * ro], np.c_[-np.cos(A[::-1] * .86) * ri, np.sin(A[::-1] * .86) * ri]]
        sc_add(mat, extrude(o, y1 - y0, .005, "y").move(0, (y0 + y1) / 2, 0))
    o = np.r_[np.c_[-np.cos(A) * ro, np.sin(A) * ro], np.c_[-np.cos(A[::-1]) * (r + .003), np.sin(A[::-1]) * (r + .003)]]
    sc_add(cal, extrude(o, .09, .004, "y").move(0, y - .012, 0))
    sc_add("rubber", tube([(-.17, y - .06, .10), (-.12, y - .13, .16), (-.02, y - .20, .22)], .006, 8, 14))


def coil(c, r, h, turns, wire, seg=8):
    n = int(turns * 18)
    t = np.linspace(0, 1, n)
    a = t * turns * 2 * np.pi
    return tube(np.c_[c[0] + np.cos(a) * r, c[1] + np.sin(a) * r, c[2] + t * h], wire, seg, n, smooth=False)


def bolt(p, r=.009, h=.006, axis="z"):
    return cyl(p, r, h, axis, .0015, 6)


def bolts(ps, r=.009, h=.006, axis="z"):
    return join([bolt(p, r, h, axis) for p in ps])


# ---------------------------------------------------------------- seats (faces +X, centred on Y, z=0 at the floor)
def _rot2(p, o, deg):
    a = np.radians(deg)
    q = p - np.array(o, float)
    return np.c_[q[:, 0] * np.cos(a) + q[:, 2] * np.sin(a), q[:, 1], -q[:, 0] * np.sin(a) + q[:, 2] * np.cos(a)]


def seat(res=.011, w=.25, h=.62, recline=20, base=.23, sport=1.0, head=True):
    """Front seat. Returns dict of cushion and backrest solids split by material."""

    def groove(d, y0, dep=.007, wd=.006):
        return d + dep * np.exp(-(y0 / wd) ** 2)

    def cushion(p):
        q = _rot2(p, (0, 0, base), 6)
        x, y, z = q[:, 0], np.abs(q[:, 1]), q[:, 2]
        d = sd_box(q, (.03, 0, .035), (.265, w - .035, .065), .055)
        b = sd_cap(np.c_[x, y, z], (-.20, w - .035, .070), (.22, w - .045, .060), .058 * sport)
        d = smin(d, b, .05)
        d = smin(d, sd_cap(np.c_[x, y, z], (.27, 0, .035), (.27, w - .08, .035), .062), .05)
        d = groove(d, (y - (w - .105)))
        for k in np.linspace(-.12, .16, 4):
            d = d + .005 * np.exp(-((x - k) / .007) ** 2) * (y < w - .105)
        return d

    def back(p):
        q = _rot2(p, (-.215, 0, base + .07), recline)
        x, y, z = q[:, 0], np.abs(q[:, 1]), q[:, 2]
        ww = w - .02 - .055 * sstep(.35, h, z)
        d = np.maximum(sd_box(np.c_[x, y * (w - .02) / ww, z], (-.02 - .02 * bell(0, 0, 1), 0, h / 2), (.055, w - .035, h / 2), .05), -1)
        b = sd_cap(np.c_[x, y, z], (.030, w - .045, .06), (.012, w - .085, h - .13), .050 * sport, .034)
        d = smin(d, b, .055)
        d = smin(d, sd_box(np.c_[x + .015 * bell(z, .22, .15), y, z], (.012, 0, .20), (.050, w - .13, .13), .05), .06)
        d = groove(d, (y - (w - .125 - .03 * sstep(.3, h, z))))
        for k in np.linspace(.12, h - .16, 5):
            d = d + .005 * np.exp(-((z - k) / .007) ** 2) * (y < w - .125) * (x > -.02)
        return d

    def rest(p):
        q = _rot2(p, (-.215, 0, base + .07), recline)
        return sd_box(q, (.0, 0, h + .115), (.045, .130, .085), .042)

    lo, hi = (-.62, -w - .06, base - .10), (.40, w + .06, base + h + .30)
    out = {}
    c = blob(cushion, (-.3, -w - .06, base - .1), (.40, w + .06, base + .22), res)
    b = blob(back, (-.62, -w - .06, base), (.06, w + .06, base + h + .12), res)
    out["cushion"], out["back"] = c, b
    if head:
        out["head"] = blob(rest, (-.66, -.16, base + h - .02), (-.10, .16, base + h + .32), res)
        a = np.radians(recline)
        for s in (-1, 1):
            f = lambda u, v: (-.215 + u * np.cos(a) - v * np.sin(a), s * .06, base + .07 + u * np.sin(a) + v * np.cos(a))
            out["post%d" % s] = tube([f(0, h - .02), f(0, h + .08)], .0065, 8, 3)
    out["frame"] = (w, base, h, recline)
    return out


def split_seat(o, main_="leather", ins="leather2", w=.25):
    """Assign leather, centre insert and stitching by position."""
    r = {}
    for k in ("cushion", "back"):
        m = o[k]
        wd = w - .105 if k == "cushion" else w - .135
        front = (lambda p: -p[:, 2] - 9) if k == "cushion" else (lambda p: p[:, 0] * 0 - 9)
        fn = lambda p: np.maximum(np.abs(p[:, 1]) - wd, front(p))
        a, b = clip(m, fn, 0)
        s, b = clip(b, lambda p: np.abs(p[:, 1]) - wd - .0035)
        up = lambda p: .0 - 0 * p[:, 0]
        r.setdefault(ins, []).append(a)
        r.setdefault("stitch", []).append(s)
        r.setdefault(main_, []).append(b)
    if "head" in o:
        r.setdefault(main_, []).append(o["head"])
        r.setdefault("chrome", []).extend([o["post-1"], o["post1"]])
    return r


def seat_base(w=.25, base=.23):
    """Rails, side trims and switches under a front seat."""
    out = {"plastic": [], "steel": [], "alu": []}
    for s in (-1, 1):
        out["steel"].append(box(0, s * (w - .07), .025, .62, .035, .03, .006))
        out["plastic"].append(extrude(np.array([(-.30, .06), (.24, .08), (.27, .13), (.22, .20), (-.20, .21), (-.31, .17)]), .028, .008, "y").move(0, s * (w + .012), 0))
    out["plastic"].append(box(0, 0, base - .06, .46, w * 1.7, .06, .02))
    out["alu"].append(box(.06, w + .029, .155, .085, .008, .016, .004))
    out["alu"].append(box(-.03, w + .029, .160, .016, .008, .045, .004))
    return out


def belt_strap(pts, w=.046, n=26, up=(0, 1, 0)):
    c = path(pts, n)
    t = norm(np.gradient(c, axis=0))
    s = norm(np.cross(t, np.array(up, float)))
    s = norm(np.cross(t, s))
    k = np.cross(t, s) * .0012
    R = [[c[i] - s[i] * w / 2 - k[i], c[i] + s[i] * w / 2 - k[i], c[i] + s[i] * w / 2 + k[i], c[i] - s[i] * w / 2 + k[i]] for i in range(n)]
    return loft(R, crease=40)


# ---------------------------------------------------------------- steering wheel (axis = +X towards the front, centred at 0)
def steering_wheel(add, r=.182, tubr=.0155, flat=True):
    t = np.linspace(0, 2 * np.pi, 73)
    y, z = np.sin(t) * r, np.cos(t) * r
    if flat:
        z = np.where(z < -r * .80, -r * .80 + (z + r * .80) * .25, z)
    ring = np.c_[t * 0, y, z]
    add("leather2", tube(ring, tubr, 14, 73, smooth=False, caps=False).scale(1.15, 1, 1))
    for a0, a1 in ((62, 118), (242, 298)):
        k = (np.degrees(t) >= a0) & (np.degrees(t) <= a1)
        add("trim", tube(ring[k], tubr * 1.09, 14, k.sum(), smooth=False).scale(1.15, 1, 1))
    hub = lambda p: smin(sd_box(p, (.012, 0, -.005), (.026, .070, .052), .035), sd_cap(p, (.018, 0, -.04), (.012, 0, -.13), .017, .014), .03)
    arm = lambda p: smin(hub(p), sd_cap(np.c_[p[:, 0], np.abs(p[:, 1]), p[:, 2]], (.016, .05, .002), (.004, r - .005, .010), .020, .015), .03)
    add("trim", blob(arm, (-.05, -.2, -.17), (.06, .2, .08), .007))
    add("alu", *[box(-.012, s * .105, .004, .010, .050, .020, .004) for s in (-1, 1)])
    add("black", *[box(-.017, s * (.090 + .015 * i), .004, .005, .010, .012, .002) for s in (-1, 1) for i in range(3)])
    add("gold", lathe([(0, -.0175), (.012, -.0170), (.014, -.014)], 24, "x"))
    add("plastic", *[tube([(.035, s * .04, .01), (.040, s * .12, .035), (.036, s * .165, .030)], [.007, .008, .006], 8, 10) for s in (-1, 1)])


def pedals(add, x, y, z, clutch=False):
    items = [(-.07, .045, .13), (.045, .085, .055)] if not clutch else [(-.09, .042, .13), (.02, .07, .055), (.12, .07, .055)]
    for dy, w, h in items:
        add("alu", box(x, y + dy, z + .06 + h / 2 * .5, .010, w, h, .004).rot("y", -28, (x, y, z + .08)))
        add("rubber", *[box(x - .006, y + dy, z + .06 + h / 2 * .5 + k, .004, w * .8, .006, .001).rot("y", -28, (x, y, z + .08)) for k in np.linspace(-h * .35, h * .35, 4)])
        add("steel", tube([(x + .01, y + dy, z + .09), (x + .06, y + dy, z + .20), (x + .10, y + dy, z + .30)], .007, 8, 8))


# ---------------------------------------------------------------- lamps
def lens_projector(add, c, r=.026, axis=(1, 0, 0), mat="beam"):
    """LED projector: bezel, bowl, lens. Axis is the light direction."""
    a = norm(np.array(axis, float))
    yaw, pit = np.degrees(np.arctan2(a[1], a[0])), np.degrees(np.arcsin(a[2]))
    P = lambda m: m.rot("y", -pit).rot("z", yaw).move(*c)
    add("chrome", P(lathe([(r * 1.02, .0), (r * 1.22, .004), (r * 1.22, -.012), (r * .9, -.03)], 28, "x")))
    add(mat, P(lathe([(0, .012), (r * .45, .009), (r * .85, .0), (r, -.010)], 28, "x", 60)))


def louvre(z0, z1, n, x, y0, y1, t=.006, tilt=25):
    return [box(x, (y0 + y1) / 2, z, .035, y1 - y0, t, .002, 1).rot("y", tilt, (x, 0, z)) for z in np.linspace(z0, z1, n)]
