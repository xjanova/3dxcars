"""Saleswoman: one implicit body, cut into clothes, skinned to a small skeleton.

Space: X forward, Y left, Z up, metres. Bones have no rest rotation, so the app can pose them with plain angles.
"""
import json, struct, sys, time
import numpy as np
from carkit.geom import *
from carkit.glb import conv
from carkit import ao

H = np.array
SH, EL, WR_ = H([-.012, .148, 1.392]), H([-.020, .245, 1.150]), H([.010, .318, .925])
JOINTS = {   # name: (parent, position, tail used for the weights)
    "hips": (None, (0, 0, .975), (0, 0, 1.03)), "spine": ("hips", (0, 0, 1.085), (0, 0, 1.18)), "chest": ("spine", (0, 0, 1.215), (0, 0, 1.36)),
    "neck": ("chest", (-.012, 0, 1.425), (-.004, 0, 1.49)), "head": ("neck", (-.002, 0, 1.500), (0, 0, 1.70)),
}
for s, k in ((1, "L"), (-1, "R")):
    m = H([1, s, 1])
    JOINTS["arm" + k] = ("chest", SH * m, EL * m)
    JOINTS["fore" + k] = ("arm" + k, EL * m, WR_ * m)
    JOINTS["hand" + k] = ("fore" + k, WR_ * m, (WR_ + [.012, .040, -.11]) * m)
    JOINTS["leg" + k] = ("hips", H([0, .082, .925]) * m, H([.012, .084, .515]) * m)
    JOINTS["shin" + k] = ("leg" + k, H([.012, .084, .515]) * m, H([-.022, .084, .125]) * m)
    JOINTS["foot" + k] = ("shin" + k, H([-.022, .084, .125]) * m, H([.115, .088, .03]) * m)
NAMES = list(JOINTS)
POS = np.array([JOINTS[n][1] for n in NAMES], float)
TAIL = np.array([JOINTS[n][2] for n in NAMES], float)


def ell(p, c, r):
    return sd_ell(p, c, r)


def mir(p):
    return np.c_[p[:, 0], np.abs(p[:, 1]), p[:, 2]]


A_ = Prof([(.84, .140), (.90, .130), (.96, .119), (1.02, .102), (1.085, .084), (1.12, .083), (1.20, .092), (1.28, .101), (1.36, .090), (1.42, .062), (1.47, .045)], .025, .5, 1.7)
B_ = Prof([(.84, .192), (.90, .186), (.96, .172), (1.02, .144), (1.085, .114), (1.12, .112), (1.20, .128), (1.28, .143), (1.36, .150), (1.40, .128), (1.44, .070), (1.47, .045)], .022, .5, 1.7)


def torso(p):
    q = mir(p)
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    xc = .004 * (z > 0) - .012 * bell(z, 1.38, .08) + .010 * bell(z, .98, .10) * -1
    a, b = A_(z), B_(z)
    r = np.sqrt(((x - xc) / a) ** 2 + (y / b) ** 2)
    d = (r - 1) * np.minimum(a, b) * .92
    d = smin(d, ell(q, (.054, .060, 1.272), (.058, .060, .060)), .055)
    d = smin(d, ell(q, SH + [0, -.012, -.004], (.048, .050, .050)), .05)
    return d


def jacket(p):
    d = smax(torso(p), p[:, 2] - 1.445, .01)
    # open front below the button, curved hem
    hem = .838 + .050 * bell(p[:, 1], .0, .035) * (p[:, 0] > 0)
    return smax(d, hem - p[:, 2], .008)


def sleeves(p):
    q = mir(p)
    d = smin(sd_cap(q, SH + [0, -.004, -.006], EL, .0465, .0365), sd_cap(q, EL, WR_ + (EL - WR_) * .10, .0365, .0315), .012)
    d = d + .0022 * np.sin(q[:, 2] * 95 + q[:, 0] * 40) * bell(q[:, 2], EL[2], .05)
    return smax(d, -(q - (WR_ + (EL - WR_) * .06)) @ norm((EL - WR_)[None])[0], .004)


def coat(p):
    return smin(jacket(p), sleeves(p), .040)


def trousers(p):
    q = mir(p)
    h, kn, an = H([-.004, .078, .93]), H([.012, .084, .515]), H([-.020, .084, .145])
    d = smin(sd_cap(q, h, kn, .084, .0585), sd_cap(q, kn, an, .0585, .0520), .006)
    d = smin(d, ell(q, (-.030, .070, .915), (.084, .080, .085)), .04)
    d = smin(d, ell(p, (0, 0, .94), (.085, .130, .07)), .03)
    d = d + .0015 * np.sin(q[:, 2] * 80) * bell(q[:, 2], .515, .05) - .0014 * bell(np.abs(q[:, 1] - .084), 0, .004) * (q[:, 0] > .02)
    return smax(d, .118 - q[:, 2], .004)


def hand(p):
    q = mir(p) - WR_
    ax = norm(H([[.012, .040, -.11]]))[0]
    side = norm(np.cross(ax, H([0, 1.0, .35]))[None])[0]     # across the palm (roughly forward)
    n = np.cross(side, ax)
    u, v, w = q @ ax, q @ side, q @ n
    r = np.c_[u, v, w]
    d = sd_box(r, (.040, .002, 0), (.042, .034, .013), .012)
    d = smin(d, sd_cap(r, (-.045, 0, 0), (.01, 0, 0), .0215, .024), .02)
    for i, (y, ln) in enumerate(((.027, .062), (.0095, .072), (-.0085, .068), (-.0255, .052))):
        d = smin(d, sd_cap(r, (.072, y, .001), (.072 + ln, y * 1.12, -.010 - .004 * i), .0088, .0066), .007)
    d = smin(d, sd_cap(r, (.018, .030, -.004), (.060, .056, -.016), .0110, .0078), .012)
    return d


def head(p):
    q = mir(p)
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    d = ell(q, (-.010, 0, 1.612), (.092, .0765, .098))
    d = smin(d, ell(q, (.026, 0, 1.553), (.058, .0585, .064)), .045)
    d = smin(d, ell(q, (.055, 0, 1.507), (.022, .021, .017)), .040)                    # chin
    d = smin(d, ell(q, (.046, .034, 1.560), (.030, .024, .026)), .030)                 # cheeks
    d = d + .0050 * bell(y, .033, .020) * bell(z, 1.596, .017) * (x > .02)             # eye sockets
    nose = sd_cap(q, (.079, 0, 1.600), (.0945, 0, 1.5665), .0062, .0088)
    d = smin(d, nose, .013)
    d = smin(d, ell(q, (.0865, .0085, 1.5640), (.0075, .0065, .0060)), .008)           # nostril wings
    lip = smin(ell(q, (.0855, 0, 1.5415), (.0085, .0165, .0050)), ell(q, (.0830, 0, 1.5330), (.0090, .0145, .0058)), .003)
    d = smin(d, lip, .006)
    ear = ell(q, (-.012, .078, 1.578), (.018, .008, .028))
    d = smin(d, ear, .008)
    nk = sd_cap(p, (-.020, 0, 1.375), (-.008, 0, 1.535), .0455, .0425)
    d = smin(d, nk, .022)
    body = smax(smax(torso(p) + .0080, y - .105, .01), z - 1.455, .01)
    return smax(smin(d, body, .034), 1.300 - p[:, 2], .01)


def hair(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ay = np.abs(y)
    part = .024
    cap = ell(p, (-.020, 0, 1.628), (.1110, .0950, .1120)) + .004 * bell(y, part, .006) * (x > -.06)
    side = np.where(y > part, (y - part) / .070, (part - y) / .100)
    line = 1.688 - .062 * np.clip(side, 0, 1.6) ** 1.9
    win = np.maximum(np.maximum(.024 + .012 * sstep(1.62, 1.56, z) - x, z - line), ay - .0715)
    cap = smax(smax(cap, -win, .008), 1.50 - z, .02)
    d = cap

    def lock(pts, r, k=.012):
        c = 1e3 + 0 * x
        P = path(pts, 12)
        rr = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(r)), r)
        for i in range(len(P) - 1):
            c = np.minimum(c, sd_cap(p, P[i], P[i + 1], rr[i], rr[i + 1]))
        return c
    # side-swept fringe framing the face
    for s in (-1, 1):
        for j in range(4):
            o, w = .013 * j, .55 * j
            out = .034 if s > 0 else .052
            P = [(.036 - o, .024 + s * .004, 1.732 - .002 * j), (.058 - o, .024 + s * out, 1.702 + .003 * j), (.057 - o, s * .080, 1.655), (.040 - o, s * (.092 + .002 * j), 1.590),
                 (.040 - o + .006 * np.sin(w), s * (.100 + .003 * j), 1.520), (.026 - o - .006 * np.sin(w), s * (.112 + .002 * j), 1.450), (.040 - o * 1.4, s * (.097 + .004 * j), 1.385 - .008 * j)]
            d = smin(d, lock(P, (.006, .0095, .0105, .0115, .0140, .0150, .0040)), .007)
    # wavy lengths
    for s in (-1, 1):
        for i, (a, ln, r) in enumerate(((78, .0, .029), (102, .01, .031), (126, .015, .032), (150, .015, .032), (174, .010, .032))):
            t = np.radians(a)
            C, S = np.cos(t), s * np.sin(t)
            f = i * 1.3 + (s > 0) * .9
            pts = []
            for k in range(6):
                u = k / 5
                w = .011 * np.sin(u * 8.5 + f) * u ** .6
                rad = 1 + .22 * np.sin(min(u * 1.35, 1) * np.pi / 2) - .10 * u ** 4
                pts.append((C * .092 * rad - .022 + w * .9, S * .090 * rad + s * w, 1.625 - u * (.232 + ln)))
            d = smin(d, lock(pts, (r * .8, r * 1.05, r * 1.1, r * 1.05, r * .9, r * .38)), .016)
    th = np.arctan2(y, x + .02)
    k = sstep(.025, .070, np.hypot(x + .02, y))
    d = d + k * (.0014 * np.sin(th * 26 + z * 22) + .0008 * np.sin(th * 47 - z * 14 + 1.3))
    d = smax(d, -(sd_cap(p, (-.012, 0, 1.36), (-.006, 0, 1.55), .048, .048)), .008)
    face = ell(p, (.030, 0, 1.590), (.078, .0690, .100))
    return smax(d, -face, .006)


def shoe(p):
    q = mir(p)
    y = .086
    foot = smin(sd_cap(q, (-.030, y, .108), (.055, y, .040), .031, .026), sd_cap(q, (.055, y, .036), (.112, y, .022), .029, .014), .02)
    foot = smin(foot, sd_cap(q, (-.022, y, .160), (-.026, y, .105), .030, .030), .02)
    return smax(foot, .006 - q[:, 2], .004)


def heel():
    return [lathe([(0, .112), (.022, .110), (.017, .085), (.0085, .045), (.0065, .004), (.0075, .001), (0, .001)], 18, "z").move(-.046, s * .086, 0) for s in (-1, 1)]


def weights(v, only=None, power=5.0):
    """Distance based weights to bone segments, four strongest kept."""
    ids = list(range(len(NAMES))) if only is None else [NAMES.index(n) for n in only]
    D = np.stack([sd_cap(v, POS[i], TAIL[i], 0) for i in ids], 1) + .012
    # legs and arms must not leak across the middle
    for c, i in enumerate(ids):
        n = NAMES[i]
        if n[-1] in "LR" and n not in ("hips",):
            s = 1 if n[-1] == "L" else -1
            D[:, c] *= 1 + 6 * sstep(.01, .05, -s * v[:, 1])
    if only is not None and "armL" in only and "hips" in only:
        # sleeves follow the arms, the body of the coat never does
        q = sstep(.022, -.022, sleeves(v) - jacket(v))
        for c, i in enumerate(ids):
            limb = NAMES[i][:3] in ("arm", "for")
            D[:, c] *= 1 + 9 * ((1 - q) if limb else q)
    W = D ** -power
    k = min(4, len(ids))
    o = np.argsort(-W, 1)[:, :k]
    w = np.take_along_axis(W, o, 1)
    w /= w.sum(1, keepdims=True)
    J = np.zeros((len(v), 4), np.uint8)
    X = np.zeros((len(v), 4))
    J[:, :k], X[:, :k] = np.array(ids)[o], w
    return J, X


def build(res=1.0):
    P = []          # (material, mesh, J, W, uv or None)

    def put(mat, m, only=None, uv=None, power=5.0):
        if m is not None and len(m.f):
            J, W = weights(m.v, only, power)
            P.append([mat, m, J, W, uv])
    arms = ["chest", "armL", "foreL", "armR", "foreR"]
    trunk = ["hips", "spine", "chest", "neck", "armL", "armR", "foreL", "foreR"]
    # ---- coat with V neck, lapels, sash and belt
    C = blob(coat, (-.16, -.40, .84), (.16, .40, 1.47), .0075 * res)
    f = lambda p: p[:, 0] > .0
    vneck = lambda p: np.where(f(p), np.abs(p[:, 1] - .004) - np.clip((p[:, 2] - 1.215) * .300, -.02, .06), .1)
    inner, rest = clip(C, vneck)
    lap, rest = clip(rest, lambda p: np.maximum(vneck(p) - .030 * sstep(1.215, 1.30, p[:, 2]) - .004 + .012 * sstep(1.345, 1.355, p[:, 2]) * sstep(1.375, 1.365, p[:, 2]), 1.208 - p[:, 2]))
    top_, blouse = clip(inner, lambda p: 1.318 - p[:, 2])
    put("blouse", offset(blouse, .007).flip(), trunk)
    put("suit", rest, trunk, None, 4)
    put("suit", rim(rest, .010, .002, 1), trunk)
    L = offset(lap, -.0045).flip()
    put("lapel", join([L, rim(L, .007, .0018, 2)]), trunk)
    # sash: her left shoulder to the right waist, front and back
    a, b = H([.118, 1.45]), H([-.075, 1.085])
    d = (b - a) / np.linalg.norm(b - a)
    nrm_ = H([-d[1], d[0]])
    dist = lambda p: (p[:, 1:] - a) @ nrm_
    T = blob(torso, (-.16, -.19, 1.04), (.16, .19, 1.47), .0075 * res)
    S, _ = clip(T, lambda p: np.maximum(np.abs(dist(p)) - .0290, np.maximum(1.075 - p[:, 2], p[:, 2] - 1.452)))
    S = offset(S, -.0095).flip()
    uv = lambda m: np.c_[dist(m.v) / .058 + .5, (m.v[:, 1:] - a) @ d / .116]
    E = join([S, rim(S, .006, .0015, 2)])
    put("sash", E, trunk, uv(E))
    bl, _ = clip(T, lambda p: np.abs(p[:, 2] - 1.092) - .0125)
    bl = offset(bl, -.0110).flip()
    put("belt", join([bl, rim(bl, .006, .0018, 2)]), ["hips", "spine", "chest"])
    put("gold", box(.108, -.010, 1.092, .010, .052, .030, .004), ["spine"])
    put("gold", box(.114, -.010, 1.092, .006, .022, .036, .003), ["spine"])
    # hanging end of the sash
    n = 26
    zz = np.linspace(1.082, .725, n)
    xx = np.maximum(A_(np.maximum(zz, .87)) + .012, .1) + .010 * np.sin((1.08 - zz) * 9) + .004
    yy = -.032 - .030 * (1.082 - zz) / .36
    R = [[(xx[i], yy[i] - .017, zz[i]), (xx[i] + .003, yy[i] - .017, zz[i]), (xx[i] + .003, yy[i] + .017, zz[i]), (xx[i], yy[i] + .017, zz[i])] for i in range(n)]
    h = loft(R, crease=40)
    put("sash", h, ["hips"], np.c_[(h.v[:, 1] - np.interp(-h.v[:, 2], -zz, yy)) / .034 + .5, (1.082 - h.v[:, 2]) / .116])
    put("gold", box(xx[-1] + .0015, yy[-1], .722, .006, .037, .012, .002), ["hips"])
    # buttons and pocket flaps
    put("gold", lathe([(0, .004), (.007, .003), (.008, -.002)], 16, "x").move(.099, .006, 1.150), ["spine", "chest"])
    # ---- trousers, shoes
    put("trouser", blob(trousers, (-.17, -.20, .105), (.13, .20, 1.10), .0085 * res), ["hips", "legL", "shinL", "legR", "shinR"], None, 6)
    sh = blob(shoe, (-.08, -.13, 0), (.14, .13, .20), .0065 * res)
    up, vis = clip(sh, lambda p: np.where(np.abs(p[:, 0]) < 9, .082 + .24 * np.maximum(.030 - p[:, 0], -.02) - p[:, 2], 0))
    put("skin", up, ["footL", "footR"])
    put("shoe", join([vis, *heel()]), ["footL", "footR"])
    # ---- hands
    put("skin", blob(hand, (-.06, -.40, .74), (.09, .40, .99), .0042 * res), ["foreL", "handL", "foreR", "handR"], None, 7)
    # ---- head, neck and hair
    hd = blob(head, (-.13, -.13, 1.28), (.14, .13, 1.73), .0044 * res)
    face, back = clip(hd, lambda p: np.maximum(-.005 - p[:, 0], 1.488 - p[:, 2]))
    put("face", face, ["head"], np.c_[.5 - face.v[:, 1] / .200, (face.v[:, 2] - 1.470) / .250])
    put("skin", back, ["head", "neck", "chest"], None, 4)
    J, W = P[-1][2], P[-1][3]
    k = sstep(1.47, 1.505, back.v[:, 2])       # solid head above the jaw line
    e = np.zeros_like(W)
    hi = NAMES.index("head")
    for c in range(4):
        e[:, c] = W[:, c] * (1 - k) + k * (J[:, c] == hi)
    P[-1][3] = e / e.sum(1, keepdims=True)
    hr = blob(hair, (-.17, -.17, 1.34), (.13, .17, 1.77), .0045 * res)
    put("hair", hr, ["head", "chest"], None, 2)
    k = sstep(1.50, 1.38, hr.v[:, 2]) * .45
    J, W = np.zeros((len(hr.v), 4), np.uint8), np.zeros((len(hr.v), 4))
    J[:, 0], J[:, 1] = hi, NAMES.index("chest")
    W[:, 0], W[:, 1] = 1 - k, k
    P[-1][2:4] = J, W
    for s in (-1, 1):
        put("gold", join([lathe([(0, .008), (.0045, .005), (.0055, 0), (.0045, -.005), (0, -.008)], 14, "z").move(.004, s * .0885, 1.540),
                          lathe([(0, .010), (.003, .006), (.006, -.006), (0, -.012)], 12, "z").move(.004, s * .0890, 1.520)]), ["head"])
    return P


def write(path, P, AO):
    buf, views, accs, prims, mats, idx = bytearray(), [], [], [], [], {}

    def acc(a, comp, typ, target=None, **kw):
        while len(buf) % 4:
            buf.append(0)
        b = a.tobytes()
        v = {"buffer": 0, "byteOffset": len(buf), "byteLength": len(b)}
        if target:
            v["target"] = target
        views.append(v)
        buf.extend(b)
        accs.append({"bufferView": len(views) - 1, "componentType": comp, "count": len(a) if typ != "SCALAR" else a.size, "type": typ, **kw})
        return len(accs) - 1
    by = {}
    for i, (mat, m, J, W, uv) in enumerate(P):
        by.setdefault(mat, []).append((m, J, W, uv, AO[i]))
    for mat, L in by.items():
        idx[mat] = len(mats)
        mats.append({"name": mat, "pbrMetallicRoughness": {}})
        m = join([q[0] for q in L])
        J, W, a = np.vstack([q[1] for q in L]), np.vstack([q[2] for q in L]), np.concatenate([q[4] for q in L])
        v = conv(m.v).astype("<f4")
        n = conv(m.n)
        n = (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)).astype("<f4")
        c = np.repeat(np.clip(a[:, None] * 255, 0, 255).astype(np.uint8), 4, 1)
        c[:, 3] = 255
        at = {"POSITION": acc(v, 5126, "VEC3", 34962, min=v.min(0).tolist(), max=v.max(0).tolist()), "NORMAL": acc(n, 5126, "VEC3", 34962),
              "COLOR_0": acc(c, 5121, "VEC4", 34962, normalized=True), "JOINTS_0": acc(J.astype(np.uint8), 5121, "VEC4", 34962), "WEIGHTS_0": acc(W.astype("<f4"), 5126, "VEC4", 34962)}
        if L[0][3] is not None:
            at["TEXCOORD_0"] = acc(np.vstack([q[3] for q in L]).astype("<f4"), 5126, "VEC2", 34962)
        prims.append({"attributes": at, "indices": acc(m.f.astype("<u4").ravel(), 5125, "SCALAR", 34963), "material": idx[mat]})
    ibm = np.tile(np.eye(4), (len(NAMES), 1, 1))
    ibm[:, 3, :3] = -conv(POS)            # column-major storage
    ib = acc(ibm.astype("<f4").reshape(-1, 16), 5126, "MAT4")
    nodes = []
    for i, n in enumerate(NAMES):
        par = JOINTS[n][0]
        t = conv((POS[i] - (POS[NAMES.index(par)] if par else 0))[None])[0]
        d = {"name": n, "translation": [float(q) for q in t]}
        ch = [NAMES.index(k) for k in NAMES if JOINTS[k][0] == n]
        if ch:
            d["children"] = ch
        nodes.append(d)
    nodes.append({"name": "mesh", "mesh": 0, "skin": 0})
    g = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0, len(nodes) - 1]}], "nodes": nodes, "meshes": [{"primitives": prims}], "materials": mats,
         "skins": [{"joints": list(range(len(NAMES))), "inverseBindMatrices": ib, "skeleton": 0}], "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": 0}]}
    while len(buf) % 4:
        buf.append(0)
    g["buffers"][0]["byteLength"] = len(buf)
    js = json.dumps(g).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(buf)) + struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(buf), b"BIN\0") + bytes(buf))


if __name__ == "__main__":
    t = time.time()
    P = build(1.5 if "fast" in sys.argv else 1.0)
    ms = [q[1] for q in P]
    A = ao.bake(ms, ms, vox=.008, rays=40)
    FL = {"hair": .78, "face": .72, "skin": .55}
    A = [np.clip(FL.get(q[0], .30) + (1.12 - FL.get(q[0], .30)) * a, 0, 1) for a, q in zip(A, P)]
    write("raw/npc_raw.glb", P, A)
    print(sum(len(m.f) for m in ms), "tris", round(time.time() - t, 1), "s", {q[0]: 0 for q in P}.keys())
