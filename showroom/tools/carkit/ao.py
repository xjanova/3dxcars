"""Ambient occlusion baked per vertex by marching rays through a voxel grid."""
import numpy as np
from numba import njit, prange


def _samples(m, step):
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    L = np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1))
    k = np.clip(np.ceil(L / step).astype(int), 1, 60)
    out = []
    for q in np.unique(k):
        s = k == q
        i, j = np.meshgrid(np.arange(q + 1), np.arange(q + 1), indexing="ij")
        ok = i + j <= q
        u, w = (i[ok] / q), (j[ok] / q)
        out.append((a[s, None] + (b - a)[s, None] * u[None, :, None] + (c - a)[s, None] * w[None, :, None]).reshape(-1, 3))
    return np.vstack(out)


@njit(parallel=True, fastmath=True, cache=True)
def _march(occ, lo, inv, P, N, dirs, start, reach, ground):
    n = P.shape[0]
    nx, ny, nz = occ.shape
    out = np.zeros(n, np.float32)
    for i in prange(n):
        nrm = N[i]
        if abs(nrm[2]) < 0.9:
            tx, ty, tz = -nrm[1], nrm[0], 0.0
        else:
            tx, ty, tz = 0.0, -nrm[2], nrm[1]
        l = (tx * tx + ty * ty + tz * tz) ** 0.5 + 1e-9
        tx /= l; ty /= l; tz /= l
        bx = nrm[1] * tz - nrm[2] * ty
        by = nrm[2] * tx - nrm[0] * tz
        bz = nrm[0] * ty - nrm[1] * tx
        acc = 0.0
        for d in range(dirs.shape[0]):
            a, b, c = dirs[d, 0], dirs[d, 1], dirs[d, 2]
            dx = tx * a + bx * b + nrm[0] * c
            dy = ty * a + by * b + nrm[1] * c
            dz = tz * a + bz * b + nrm[2] * c
            t = start
            lit = 1.0
            ox = P[i, 0] + nrm[0] * start * 0.6
            oy = P[i, 1] + nrm[1] * start * 0.6
            oz = P[i, 2] + nrm[2] * start * 0.6
            st = 1.0 / inv
            while t < reach:
                x, y, z = ox + dx * t, oy + dy * t, oz + dz * t
                if z < 0:
                    lit = ground
                    break
                ix, iy, iz = int((x - lo[0]) * inv), int((y - lo[1]) * inv), int((z - lo[2]) * inv)
                if ix < 0 or iy < 0 or iz < 0 or ix >= nx or iy >= ny or iz >= nz:
                    if dz > 0:
                        break
                elif occ[ix, iy, iz]:
                    lit = 0.75 * (t / reach) ** 1.3
                    break
                t += st
                st *= 1.035
            acc += lit
        out[i] = acc / dirs.shape[0]
    return out


def bake(solids, targets, vox=0.012, rays=40, reach=0.9, ground=0.55):
    """solids: meshes that block light. targets: meshes to shade."""
    S = np.vstack([_samples(m, vox * 0.7) for m in solids if len(m.f)])
    lo = S.min(0) - vox * 2
    dim = np.ceil((S.max(0) - lo) / vox).astype(int) + 3
    occ = np.zeros(dim, np.uint8)
    ix = ((S - lo) / vox).astype(int)
    occ[ix[:, 0], ix[:, 1], ix[:, 2]] = 1
    g = (np.arange(rays) + 0.5) / rays
    ph = np.arange(rays) * np.pi * (3 - 5 ** 0.5)
    r = np.sqrt(g)
    dirs = np.c_[r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - g)]
    P = np.vstack([m.v for m in targets])
    N = np.vstack([m.n for m in targets])
    a = _march(occ, lo, 1.0 / vox, P, N, dirs, vox * 1.6, reach, ground)
    out, k = [], 0
    for m in targets:
        out.append(a[k:k + len(m.v)])
        k += len(m.v)
    return out
