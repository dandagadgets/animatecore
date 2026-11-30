"""Build the three city tree species (neem, ashoka, date palm) as game-ready models.

  blender -b --python tools/make_trees.py -- assets/models

Each tree0/1/2.glb holds a "trunk" mesh (photo bark, CC0 Poly Haven) and a "crown" mesh of leaf cards
(textures from tools/leaf_textures.py). Crown normals point away from the crown centre so the foliage is lit
as one soft volume instead of as flat cards. Same names and sizes as the old trees, so trees.json still fits.
"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, Quaternion

OUT = sys.argv[sys.argv.index("--") + 1]
TEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "textures", "trees")
UP = Vector((0, 0, 1))

def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)

def bark_mat(name, prefix, tile_v=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = bpy.data.images.load(os.path.join(TEX, prefix + "_diff.jpg"))
    nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
    nx = nt.nodes.new("ShaderNodeTexImage")
    nx.image = bpy.data.images.load(os.path.join(TEX, prefix + "_nor.jpg"))
    nx.image.colorspace_settings.name = "Non-Color"
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(nx.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.9
    return m

def leaf_mat(name, png):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = bpy.data.images.load(os.path.join(TEX, png))
    nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tx.outputs["Alpha"], bsdf.inputs["Alpha"])
    return m

class Builder:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")

    def tube(self, pts, radii, sides=8, v_scale=1.0, u_scale=1.0):
        """A tapered tube through points (with ring UVs)."""
        rings = []
        vacc = 0.0
        prev_side = None
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            side = prev_side if prev_side is not None else d.orthogonal().normalized()
            side = (side - d * side.dot(d)).normalized()
            prev_side = side
            up2 = d.cross(side)
            ring = []
            for k in range(sides + 1):
                a = 2 * math.pi * k / sides
                ring.append(self.bm.verts.new(p + (side * math.cos(a) + up2 * math.sin(a)) * radii[i]))
            if i > 0:
                vacc += (pts[i] - pts[i - 1]).length / (2 * math.pi * max(radii[i], 0.05)) * v_scale
            rings.append((ring, vacc))
        for i in range(len(rings) - 1):
            r0, v0 = rings[i]; r1, v1 = rings[i + 1]
            for k in range(sides):
                f = self.bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
                for l, (uu, vv) in zip(f.loops, ((k, v0), (k + 1, v0), (k + 1, v1), (k, v1))):
                    l[self.uv].uv = (uu / sides * u_scale, vv)
        return rings

    def card(self, base, out, up_hint, w, h, uv=(0, 0, 1, 1)):
        """A leaf card: its bottom edge at `base`, extending `h` along `out`."""
        out = out.normalized()
        side = out.cross(up_hint)
        if side.length < 1e-3:
            side = out.orthogonal()
        side.normalize()
        p0 = base - side * w / 2; p1 = base + side * w / 2
        p2 = p1 + out * h; p3 = p0 + out * h
        vs = [self.bm.verts.new(p) for p in (p0, p1, p2, p3)]
        f = self.bm.faces.new(vs)
        u0, v0, u1, v1 = uv
        for l, t in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
            l[self.uv].uv = t
        return f

    def to_object(self, name, mat, centre=None, smooth=True):
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = smooth
        if centre is not None:
            # foliage lit as a volume: normals point away from the crown centre
            ns = []
            for l in me.loops:
                n = me.vertices[l.vertex_index].co - centre
                n.z = n.z * 0.6 + 0.35
                ns.append(n.normalized())
            me.normals_split_custom_set(ns)
        return ob

def rand_dir(rng, elev_lo, elev_hi, az=None):
    az = rng.uniform(0, 2 * math.pi) if az is None else az
    el = math.radians(rng.uniform(elev_lo, elev_hi))
    return Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))

def bent_path(p0, d, length, n, droop=0.0, rng=None, wobble=0.08):
    pts = [p0.copy()]
    p = p0.copy(); dd = d.copy()
    for i in range(n):
        if rng:
            dd = (dd + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * wobble).normalized()
        dd = (dd - UP * droop).normalized()
        p = p + dd * (length / n)
        pts.append(p.copy())
    return pts

def export(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_image_format="AUTO",
                              export_yup=True, export_apply=True)
    print("EXPORTED", path)

# ------------------------------------------------------------------ neem: broad, dense, rounded crown
def neem(rng):
    trunk = Builder(); crown = Builder()
    base = Vector((0, 0, 0))
    tp = bent_path(base, Vector((0.05, 0.02, 1)).normalized(), 2.7, 6, 0, rng, 0.04)
    trunk.tube(tp, [0.26 - 0.1 * i / 6 for i in range(7)], 10, 1.0)
    # root flare
    trunk.tube([Vector((0, 0, -0.05)), Vector((0, 0, 0.35))], [0.36, 0.25], 10)
    top = tp[-1]
    centre = Vector((0, 0, 4.9))
    tips = []
    for b in range(6):
        d = rand_dir(rng, 30, 55, b * 2 * math.pi / 6 + rng.uniform(-0.3, 0.3))
        start = tp[rng.randint(4, 6)]
        bp = bent_path(start, d, rng.uniform(2.2, 3.0), 5, 0.04, rng, 0.12)
        trunk.tube(bp, [0.13 - 0.1 * i / 5 for i in range(6)], 7, 1.0)
        for s in range(5):
            st = bp[rng.randint(2, 5)]
            d2 = (d + rand_dir(rng, 10, 60) * 0.9).normalized()
            sp = bent_path(st, d2, rng.uniform(0.9, 1.5), 3, 0.05, rng, 0.15)
            trunk.tube(sp, [0.04, 0.03, 0.022, 0.015], 5, 1.0)
            tips += sp[1:]
    # leaf cards on the twigs, plus fill so the crown reads as a solid canopy
    for t in tips:
        for k in range(4):
            out = (t - centre).normalized()
            out = (out + rand_dir(rng, -30, 70) * 0.9).normalized()
            crown.card(t + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2))), out,
                       rand_dir(rng, -90, 90), rng.uniform(1.0, 1.5), rng.uniform(1.0, 1.5))
    for k in range(220):
        # points inside an ellipsoid shell
        d = rand_dir(rng, -35, 90)
        r = rng.uniform(0.55, 1.0)
        p = centre + Vector((d.x * 2.6 * r, d.y * 2.6 * r, d.z * 1.9 * r))
        out = (d + rand_dir(rng, -60, 90) * 0.6).normalized()
        crown.card(p, out, rand_dir(rng, -90, 90), rng.uniform(1.0, 1.4), rng.uniform(1.0, 1.4))
    return trunk, crown, centre, "bark_brown_02", "neem_leaves.png"

# ------------------------------------------------------------------ ashoka: tall, narrow, drooping leaves
def ashoka(rng):
    trunk = Builder(); crown = Builder()
    tp = bent_path(Vector((0, 0, 0)), UP, 8.9, 12, 0, rng, 0.015)
    trunk.tube(tp, [0.17 * (1 - i / 12) + 0.02 for i in range(13)], 8, 1.0)
    centre = Vector((0, 0, 4.8))
    z = 0.6
    while z < 9.2:
        t = (z - 0.6) / 8.6
        rad = 1.25 * (1 - t) ** 0.8 + 0.25
        for k in range(11):
            az = rng.uniform(0, 2 * math.pi)
            p = Vector((math.cos(az) * rad * rng.uniform(0.2, 0.7), math.sin(az) * rad * rng.uniform(0.2, 0.7), z))
            out = Vector((math.cos(az) * 0.45, math.sin(az) * 0.45, -1.0)).normalized()
            crown.card(p + Vector((math.cos(az), math.sin(az), 0)) * rad * 0.35 + Vector((0, 0, 0.5)), out,
                       Vector((-math.sin(az), math.cos(az), 0)), rng.uniform(0.65, 0.9), rng.uniform(0.8, 1.1))
        z += 0.2
    return trunk, crown, centre, "bark_brown_02", "ashoka_leaves.png"

# ------------------------------------------------------------------ date palm: curved ringed trunk, arching fronds
def palm(rng):
    trunk = Builder(); crown = Builder()
    n = 16
    tp = [Vector((1.6 * (i / n) ** 2, 0.0, 8.2 * i / n)) for i in range(n + 1)]
    radii = [0.24 + 0.1 * max(0, 1 - i / 2) - 0.05 * i / n for i in range(n + 1)]
    trunk.tube(tp, radii, 10, 2.0)
    top = tp[-1]
    centre = top + Vector((0, 0, 0.3))
    for k in range(20):
        az = k * 2.399 + rng.uniform(-0.2, 0.2)
        el = rng.uniform(-35, 55)
        d = Vector((math.cos(az) * math.cos(math.radians(el)), math.sin(az) * math.cos(math.radians(el)), math.sin(math.radians(el))))
        ln = rng.uniform(3.0, 3.8)
        pts = [top.copy()]
        p = top.copy(); dd = d.copy()
        for s in range(10):
            dd = (dd - UP * 0.07).normalized()
            p = p + dd * ln / 10
            pts.append(p.copy())
        side = d.cross(UP).normalized()
        # frond strip, slightly V-shaped across its width
        rows = []
        for s, q in enumerate(pts):
            w = 0.55 * math.sin(math.pi * (0.1 + 0.9 * s / 10)) ** 0.5
            nrm = side.cross((pts[min(s + 1, 10)] - pts[max(s - 1, 0)]).normalized())
            rows.append([crown.bm.verts.new(q - side * w - nrm * 0.12 * w), crown.bm.verts.new(q), crown.bm.verts.new(q + side * w - nrm * 0.12 * w)])
        for s in range(10):
            for c in range(2):
                f = crown.bm.faces.new((rows[s][c], rows[s][c + 1], rows[s + 1][c + 1], rows[s + 1][c]))
                for l, (uu, vv) in zip(f.loops, ((c / 2, s / 10), ((c + 1) / 2, s / 10), ((c + 1) / 2, (s + 1) / 10), (c / 2, (s + 1) / 10))):
                    l[crown.uv].uv = (uu, vv)
    return trunk, crown, centre, "palm_tree_bark", "palm_frond.png"

os.makedirs(OUT, exist_ok=True)
for k, fn in enumerate([neem, ashoka, palm]):
    clear()
    rng = random.Random(10 + k)
    trunk, crown, centre, bark, leaves = fn(rng)
    to = trunk.to_object("trunk", bark_mat("bark", bark))
    co = crown.to_object("crown", leaf_mat("leaves", leaves), centre)
    print("TREE", k, "trunk tris", sum(len(p.vertices) - 2 for p in to.data.polygons), "crown tris", sum(len(p.vertices) - 2 for p in co.data.polygons))
    export(os.path.join(OUT, "tree%d.glb" % k), [to, co])
