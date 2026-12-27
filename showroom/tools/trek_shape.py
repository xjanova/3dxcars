"""VELORA TREK: double-cab pickup, 5.35 m. Cab and cargo bed are two separate bodies."""
import numpy as np
from carkit.geom import *

WB, XF, XR, WR, TRACK = 3.22, 1.61, -1.61, 0.395, 0.790
BELT = 1.235

W0 = Prof([(2.7, .84), (2.35, .885), (2.0, .905), (1.61, .915), (1.1, .902), (0, .902), (-1.2, .905), (-1.61, .915), (-2.2, .912), (-2.9, .90)], .12)
Sec = Prof([(.30, -.12), (.46, -.060), (.56, -.022), (.74, -.002), (1.0, .0), (1.10, -.004), (1.20, -.024), (1.32, -.07), (1.5, -.12)], .03, 0, 2.4)
Zt = Prof([(2.7, 1.02), (2.44, 1.085), (2.2, 1.135), (1.8, 1.185), (1.25, 1.225), (1.0, 1.245), (-3, 1.245)], .09)
Zb = Prof([(2.7, .56), (2.45, .50), (2.2, .43), (1.6, .43), (1.0, .455), (-1.3, .455)], .08)
Rf = Prof([(1.7, .66), (1.30, 1.02), (1.05, 1.235), (.72, 1.51), (.44, 1.725), (.22, 1.808), (-.15, 1.838), (-.70, 1.835), (-1.0, 1.805), (-1.3, 1.76)], .075)


def flank(x, z):
    w = W0(x) + Sec(z)
    w = w - .016 * sstep(-1.12, -.8, x) * sstep(1.1, .85, x) * bell(z, .80, .15) + .007 * bell(z, 1.085, .045)
    for xw in (XF, XR):
        rr = np.hypot(x - xw, z - WR)
        w = w + .034 * sstep(.68, .54, rr) * sstep(.30, .42, rr)
    return w


def cab(p):
    x, y, z = p[:, 0], np.abs(p[:, 1]), p[:, 2]
    w = flank(x, z)
    top = Zt(x) + .024 * sstep(.56, .42, y) * sstep(1.12, 1.35, x) * sstep(2.50, 2.2, x) - .020 * (y / .9) ** 4 * sstep(1.1, 1.6, x)
    front = x - (2.515 - .20 * (y / .90) ** 3.6 - .07 * (z - .80) - .55 * np.maximum(z - .98, 0) ** 1.6 - .32 * np.maximum(.62 - z, 0) + .030 * bell(z, .63, .10))
    rear = -(x + 1.085)
    low = smax(y - w, z - top, .075)
    low = smax(low, front, .10)
    low = smax(low, rear, .035)
    low = smax(low, Zb(x) - z, .05)
    s = sstep(-.8, .4, x)
    roof = z - (Rf(x + .20 * y * y * s) - .045 * y * y - .03 * y ** 4)
    gw = .812 - .235 * (z - BELT)
    gr = smax(roof, y - gw, .075)
    gr = smax(gr, -(x + 1.080 - .085 * (z - BELT) - .06 * (y / .7) ** 4), .055)
    gr = smax(gr, .85 - z, .05)
    return smin(low, gr, .042)


def bed(p):
    x, y, z = p[:, 0], np.abs(p[:, 1]), p[:, 2]
    d = smax(y - flank(x, z), z - 1.272, .030)
    d = smax(d, -(x + 2.800 - .055 * (y / .9) ** 5 - .04 * np.maximum(.80 - z, 0)), .035)
    d = smax(d, x + 1.128, .012)
    return smax(d, .52 - z, .03)


AXC = Prof([(2.4, .82), (1.4, .88), (.6, 1.10), (-1.1, 1.12)], .15)
