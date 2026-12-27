import sys, time
import numpy as np
from carkit.geom import *
from carkit.glb import Scene, write
from carkit import ao
import trek_body, trek_inner
t0 = time.time()
fast = "fast" in sys.argv
sc = Scene()
sc.node("body")
sk, sb, parts = trek_body.build(sc, .02 if fast else .0135)
print("body", round(time.time() - t0, 1))
trek_inner.build(sc, sk, sb, parts, fast)
print("inner", round(time.time() - t0, 1))
SEE = ("glass", "lens", "tailLens", "tank", "glassDark")
keys = [(n.name, m) for n in sc.nodes.values() for m in n.parts if len(join(n.parts[m]).f)]
ms = [join(sc.nodes[a].parts[b]) for a, b in keys]
AO = None
if "noao" not in sys.argv:
    v = ao.bake([m for (a, b), m in zip(keys, ms) if b not in SEE], ms, vox=.018 if fast else .013, rays=24 if fast else 44)
    AO = {k: np.clip(.16 + 1.02 * a, 0, 1) for k, a in zip(keys, v)}
    print("ao", round(time.time() - t0, 1))
print(write("raw/trek_raw.glb", sc, AO, uv_mats=("leather", "leather2", "tan", "trim", "trimLight", "carpet", "bedliner")), "tris", round(time.time() - t0, 1), "s")
