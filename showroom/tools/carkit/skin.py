"""Car skin: one smooth implicit body per car, cut into panels by 2D outlines."""
import numpy as np
from .geom import *


class Skin:
    """Holds the implicit body and the outlines used to cut it."""

    def __init__(self, f, x0, x1, z0, res=0.013, around=5.6):
        self.f = f
        self.mesh = capsule_skin(f, x0, x1, z0, res=res, around=around)

    def nrm(self, p):
        return gradient(self.f, p)

    def fix(self, m):
        """Exact normals after cutting (interpolated ones are slightly off)."""
        return Mesh(m.v, self.nrm(m.v), m.f) if len(m.f) else m

    def cut(self, m, fn, gap=0.004):
        g = metric(fn, self.nrm)
        return split(m, g, gap)


def side_poly(pts, r=0.03, side=0):
    """Field from an outline drawn on the side view (x, z). side: 1 left, -1 right, 0 both."""
    q = round_poly(pts, r)

    def fn(p):
        d = poly_sdf(q, p[:, 0], p[:, 2])
        if side:
            d = np.maximum(d, 0.25 - side * p[:, 1])
        return d
    return fn


def top_poly(pts, r=0.03, zmin=None):
    """Field from an outline drawn on the top view (x, |y|); mirrored about y=0."""
    a = np.array(pts, float)
    full = np.vstack([a, (a * [1, -1])[::-1]])
    q = round_poly(full, r)

    def fn(p):
        d = poly_sdf(q, p[:, 0], p[:, 1])
        return d if zmin is None else np.maximum(d, zmin - p[:, 2])
    return fn


def fan_poly(pts, x0, r=0.012, front=True, both=True):
    """Outline drawn around the nose or tail: (angle in deg from the centre line, z)."""
    a = np.array(pts, float)
    a = np.c_[np.radians(a[:, 0]), a[:, 1]]
    q = round_poly(a, r)

    def fn(p):
        ang = np.arctan2(p[:, 1], (p[:, 0] - x0) * (1 if front else -1))
        ang = np.abs(ang) if both else ang
        return poly_sdf(q, ang, p[:, 2])
    return fn


def all_of(*fs):
    return lambda p: np.max([f(p) for f in fs], axis=0)


def any_of(*fs):
    return lambda p: np.min([f(p) for f in fs], axis=0)


def neg(f):
    return lambda p: -f(p)


def shift(f, d):
    return lambda p: f(p) + d
