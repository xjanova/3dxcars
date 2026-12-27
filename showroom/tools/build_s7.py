import sys, time
import numpy as np
from carkit.geom import *
from carkit.glb import Scene, write
from carkit import ao
t0 = time.time()
import s7_body
fast = "fast" in sys.argv
sc = Scene()
sc.node("body")
sk, parts = s7_body.build(sc, .02 if fast else .013)
print("body", round(time.time() - t0, 1))
try:
    import s7_inner
    s7_inner.build(sc, sk, parts, fast)
    print("inner", round(time.time() - t0, 1))
except ImportError as e:
    print("no inner", e)
SEE = ("glass", "lens", "tailLens", "tank", "glassDark")
keys = [(n.name, m) for n in sc.nodes.values() for m in n.parts]
ms = [join(sc.nodes[a].parts[b]) for a, b in keys]
AO = None
if "noao" not in sys.argv:
    v = ao.bake([m for (a, b), m in zip(keys, ms) if b not in SEE], ms, vox=.016 if fast else .012, rays=24 if fast else 48)
    AO = {k: np.clip(.16 + 1.02 * a, 0, 1) for k, a in zip(keys, v)}
    print("ao", round(time.time() - t0, 1))
print(write("raw/s7_raw.glb", sc, AO, uv_mats=("leather", "leather2", "tan", "trim", "trimLight", "carpet", "bedliner")), "tris", round(time.time() - t0, 1), "s")
