"""Small GLB writer. Model space (X fwd, Y left, Z up) -> glTF (X fwd, Y up, Z right)."""
import json
import struct
import numpy as np
from .geom import weld


def conv(v):
    return np.c_[v[:, 0], v[:, 2], -v[:, 1]]


class Node:
    def __init__(self, name, pivot=(0, 0, 0), parent=None, extras=None):
        self.name, self.pivot, self.parent = name, np.array(pivot, float), parent
        self.extras = extras or {}
        self.parts = {}          # material -> [Mesh]
        self.instances = None    # name of a node whose mesh is shared
        self.rotz = 0

    def add(self, mat, *meshes):
        self.parts.setdefault(mat, []).extend(m for m in meshes if m is not None and len(m.f))
        return self


class Scene:
    def __init__(self):
        self.nodes = {}

    def node(self, name, pivot=(0, 0, 0), parent=None, **extras):
        if name not in self.nodes:
            self.nodes[name] = Node(name, pivot, parent, extras)
        return self.nodes[name]

    def add(self, name, mat, *meshes):
        return self.node(name).add(mat, *meshes)


def write(path, scene, ao=None, extras=None, uv_mats=()):
    """ao: {(node, mat): array}. Meshes are given in car space, nodes hold the pivot."""
    buf = bytearray()
    views, accs, meshes, nodes, mats, midx = [], [], [], [], [], {}

    def view(data, target):
        while len(buf) % 4:
            buf.append(0)
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(data), "target": target})
        buf.extend(data)
        return len(views) - 1

    order = list(scene.nodes.values())
    index = {n.name: i for i, n in enumerate(order)}
    mesh_of = {}
    for n in order:
        prims = []
        for mat, ms in n.parts.items():
            if mat not in midx:
                midx[mat] = len(mats)
                mats.append({"name": mat, "pbrMetallicRoughness": {}})
            from .geom import join
            m = join(ms)
            if not len(m.f):
                continue
            col = None if ao is None else ao.get((n.name, mat))
            v = conv(m.v - n.pivot).astype("<f4")
            nn = conv(m.n)
            nn = (nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)).astype("<f4")
            at = {}
            accs.append({"bufferView": view(v.tobytes(), 34962), "componentType": 5126, "count": len(v), "type": "VEC3",
                         "min": v.min(0).tolist(), "max": v.max(0).tolist()})
            at["POSITION"] = len(accs) - 1
            accs.append({"bufferView": view(nn.tobytes(), 34962), "componentType": 5126, "count": len(v), "type": "VEC3"})
            at["NORMAL"] = len(accs) - 1
            if col is None:
                col = np.ones(len(v))
            if True:
                c = np.repeat(np.clip(np.asarray(col)[:, None] * 255, 0, 255).astype(np.uint8), 4, 1)
                c[:, 3] = 255
                accs.append({"bufferView": view(c.tobytes(), 34962), "componentType": 5121, "normalized": True,
                             "count": len(v), "type": "VEC4"})
                at["COLOR_0"] = len(accs) - 1
            if mat in uv_mats or hasattr(m, "uv"):
                a = np.abs(m.n)
                k = a.argmax(1)
                p = m.v
                u = np.where(k == 0, p[:, 1], p[:, 0])
                w = np.where(k == 2, p[:, 1], p[:, 2])
                t = np.c_[u, w].astype("<f4")
                accs.append({"bufferView": view(t.tobytes(), 34962), "componentType": 5126, "count": len(v), "type": "VEC2"})
                at["TEXCOORD_0"] = len(accs) - 1
            ix = m.f.astype("<u4").ravel()
            accs.append({"bufferView": view(ix.tobytes(), 34963), "componentType": 5125, "count": len(ix), "type": "SCALAR"})
            prims.append({"attributes": at, "indices": len(accs) - 1, "material": midx[mat]})
        if prims:
            meshes.append({"name": n.name, "primitives": prims})
            mesh_of[n.name] = len(meshes) - 1
    for n in order:
        par = scene.nodes[n.parent].pivot if n.parent else np.zeros(3)
        t = conv((n.pivot - par)[None])[0]
        d = {"name": n.name, "translation": [float(q) for q in t]}
        if n.rotz:
            a = np.radians(n.rotz) / 2
            d["rotation"] = [0, float(np.sin(a)), 0, float(np.cos(a))]
        if n.instances:
            d["mesh"] = mesh_of[n.instances]
        elif n.name in mesh_of:
            d["mesh"] = mesh_of[n.name]
        if n.extras:
            d["extras"] = n.extras
        kids = [index[k.name] for k in order if k.parent == n.name]
        if kids:
            d["children"] = kids
        nodes.append(d)
    roots = [i for i, n in enumerate(order) if not n.parent]
    while len(buf) % 4:
        buf.append(0)
    g = {"asset": {"version": "2.0", "generator": "3DxCars carkit"}, "scene": 0,
         "scenes": [{"nodes": roots, "extras": extras or {}}], "nodes": nodes, "meshes": meshes, "materials": mats,
         "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
    js = json.dumps(g).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js)
        f.write(struct.pack("<I4s", len(buf), b"BIN\0") + bytes(buf))
    return sum(a["count"] for a in accs if a["type"] == "SCALAR") // 3
