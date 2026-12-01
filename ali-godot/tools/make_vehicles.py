"""Build the game's vehicles in Blender: auto-rickshaw, compact sedan, 70cc motorbike and decorated truck.
Original designs (no real brands). Same sizes, seats and file names as before, so driving code is unchanged.

  blender -b --python tools/make_vehicles.py -- assets/models/vehicles assets/data/models.json [preview_dir]

Blender axes: front is -Y (becomes +Z in Godot), up is +Z, the driver sits on the right (-X) as in Pakistan.
"""
import bpy, bmesh, sys, os, math, json
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:]
OUT, MODELS = argv[0], argv[1]
PREVIEW = argv[2] if len(argv) > 2 else ""
HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "..", "assets", "textures", "vehicles")

def hexc(h):
    h = h.lstrip("#")
    return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))

def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.curves):
        for b in list(coll):
            coll.remove(b)

# ------------------------------------------------------------------ materials
MATS = {}
def mat(name, col=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, emit=None, emit_k=0.0, image=None, alpha=None, uv_scale=None):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit is not None:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_k
    if image:
        tx = nt.nodes.new("ShaderNodeTexImage")
        tx.image = bpy.data.images.load(os.path.join(TEX, image), check_existing=True)
        nt.links.new(tx.outputs["Color"], b.inputs["Base Color"])
    if alpha is not None:
        b.inputs["Alpha"].default_value = alpha
    MATS[name] = m
    return m

def std_mats(paint):
    MATS.clear()
    return {
        "paint": mat("paint", tuple(c * 0.86 for c in paint), 0.2, 0.0),
        "glass": mat("glass", (0.03, 0.04, 0.05), 0.04, 0.0, alpha=0.45),
        "chrome": mat("chrome", (0.9, 0.9, 0.92), 0.12, 1.0),
        "rubber": mat("rubber", (0.025, 0.025, 0.025), 0.85),
        "dark": mat("dark", (0.04, 0.04, 0.045), 0.6),
        "plastic": mat("plastic", (0.06, 0.06, 0.065), 0.45),
        "rim": mat("rim", (0.55, 0.56, 0.58), 0.3, 1.0),
        "glow": mat("glow", (1, 0.97, 0.9), 0.1, emit=(1, 0.95, 0.85), emit_k=2.0),
        "tail": mat("tail", (0.5, 0.02, 0.02), 0.2, emit=(1, 0.05, 0.03), emit_k=1.5),
        "amber": mat("amber", (0.9, 0.45, 0.02), 0.2, emit=(1, 0.5, 0.05), emit_k=0.8),
        "cloth": mat("cloth", (0.18, 0.12, 0.09), 0.9),
        "plate": mat("plate", image="plate.png", rough=0.4),
    }

# ------------------------------------------------------------------ geometry helpers
PARTS = []
def obj_from_bm(bm, name, m, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.materials.append(m)
    PARTS.append(o)
    return o

def box(c, size, m, bevel=0.0, segs=2, name="box", rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if rot:
        bmesh.ops.rotate(bm, cent=Vector(), matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(c), verts=bm.verts)
    o = obj_from_bm(bm, name, m, smooth=bevel > 0)
    if bevel > 0:
        md = o.modifiers.new("bev", "BEVEL"); md.width = bevel; md.segments = segs; md.limit_method = "NONE"
    return o

def cyl(c, axis, r, length, m, segs=24, name="cyl", r2=None, cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=length)
    q = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized())
    bmesh.ops.rotate(bm, cent=Vector(), matrix=q.to_matrix(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(c), verts=bm.verts)
    return obj_from_bm(bm, name, m)

def tube(pts, r, m, segs=10, name="tube"):
    """A round tube through points (frames, bars)."""
    bm = bmesh.new()
    rings = []
    side = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = d.orthogonal().normalized() if side is None else (side - d * side.dot(d)).normalized()
        up = d.cross(side)
        rings.append([bm.verts.new(p + (side * math.cos(2 * math.pi * k / segs) + up * math.sin(2 * math.pi * k / segs)) * r) for k in range(segs)])
    for i in range(len(rings) - 1):
        for k in range(segs):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % segs], rings[i + 1][(k + 1) % segs], rings[i + 1][k]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    return obj_from_bm(bm, name, m)

def sphere(c, r, m, scale=(1, 1, 1), name="sph", segs=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(6, segs // 2), radius=r)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(c), verts=bm.verts)
    return obj_from_bm(bm, name, m)

def quad(pts, m, uv=((0, 0), (1, 0), (1, 1), (0, 1)), name="quad"):
    bm = bmesh.new()
    vs = [bm.verts.new(Vector(p)) for p in pts]
    f = bm.faces.new(vs)
    ul = bm.loops.layers.uv.new("UVMap")
    for l, t in zip(f.loops, uv):
        l[ul].uv = t
    return obj_from_bm(bm, name, m, smooth=False)

def loft(rings, m, name="loft", cap=True, uv_v=None):
    """Skin a list of equal-length closed rings (lists of Vectors)."""
    bm = bmesh.new()
    ul = bm.loops.layers.uv.new("UVMap")
    vr = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0])
    for i in range(len(vr) - 1):
        for k in range(n):
            f = bm.faces.new((vr[i][k], vr[i][(k + 1) % n], vr[i + 1][(k + 1) % n], vr[i + 1][k]))
            for l, (a, b) in zip(f.loops, ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))):
                l[ul].uv = (b / n, a / (len(vr) - 1))
    if cap:
        bm.faces.new(list(reversed(vr[0]))); bm.faces.new(vr[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name, m)

def superellipse(cx, cz, w, h, y, n=3.0, segs=24):
    pts = []
    for k in range(segs):
        a = 2 * math.pi * k / segs
        c, s = math.cos(a), math.sin(a)
        x = w / 2 * math.copysign(abs(c) ** (2 / n), c)
        z = h / 2 * math.copysign(abs(s) ** (2 / n), s)
        pts.append(Vector((cx + x, y, cz + z)))
    return pts

def wheel(c, r, width, M, style="car", side=1):
    """Tyre with tread profile, rim (spokes or steel), hub. Axis along X."""
    x, y, z = c
    # tyre: a torus with a squared-off tread profile
    tr = r * (0.2 if style == "spoke" else 0.3)
    bm = bmesh.new()
    rings = []
    for i in range(36):
        a = 2 * math.pi * i / 36
        ring = []
        for j in range(12):
            b = 2 * math.pi * j / 12
            cb, sb = math.cos(b), math.sin(b)
            rad = (r - tr / 2) + tr / 2 * math.copysign(abs(cb) ** 0.5, cb)
            off = width / 2 * math.copysign(abs(sb) ** 0.5, sb)
            ring.append(bm.verts.new((x + off, y + math.cos(a) * rad, z + math.sin(a) * rad)))
        rings.append(ring)
    for i in range(36):
        for j in range(12):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % 12], rings[(i + 1) % 36][(j + 1) % 12], rings[(i + 1) % 36][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    t = obj_from_bm(bm, "tyre", M["rubber"])
    if style != "spoke":
        cyl((x, y, z), (1, 0, 0), r - tr * 0.9, width * 0.8, M["rim"], 32, "wheeldisc")
    face = x + side * width * 0.5
    if style == "spoke":
        cyl((face - side * width * 0.5, y, z), (1, 0, 0), r * 0.82, width * 0.3, M["chrome"], 32, "rim", cap=False)
        cyl((x, y, z), (1, 0, 0), r * 0.16, width * 0.9, M["rim"], 16, "hub")
        for k in range(18):
            a = 2 * math.pi * k / 18
            off = (k % 2) * 0.03 - 0.015
            p0 = Vector((x + off, y, z)); p1 = Vector((x, y + math.cos(a) * r * 0.8, z + math.sin(a) * r * 0.8))
            tube([p0, p1], 0.004, M["chrome"], 5, "spoke")
    else:
        cyl((face - side * 0.004, y, z), (1, 0, 0), r * 0.66, 0.02, M["rim"], 32, "rim")
        cyl((face, y, z), (1, 0, 0), r * 0.2, 0.03, M["chrome"], 20, "hubcap")
        nsp = 5 if style == "car" else 8
        for k in range(nsp):
            a = 2 * math.pi * k / nsp + 0.3
            box((face - side * 0.006, y + math.cos(a) * r * 0.42, z + math.sin(a) * r * 0.42), (0.02, r * 0.16, r * 0.1), M["dark"], name="vent",
                rot=Matrix.Rotation(a, 3, "X"))
    return t

def apply_all(o):
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers):
        with bpy.context.temp_override(object=o, active_object=o):
            bpy.ops.object.modifier_apply(modifier=md.name)

def finish(path):
    for o in PARTS:
        if o.modifiers:
            apply_all(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in PARTS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_image_format="AUTO", export_yup=True)
    print("EXPORTED", os.path.basename(path), "tris", tris)
    return o

# ------------------------------------------------------------------ car: compact four-door sedan
# Body styles (all original designs, no real makes or badges):
#   sedan   - compact four-door saloon
#   mini    - "Rangeela 800": small, boxy, upright 800cc four-door of the kind that fills Pakistani streets
#   hatch   - "Chirya 660": tall little five-door hatchback
STYLES = {
    "sedan": {"L": 3.8, "W": 1.7, "hood": (0.68, 0.94), "boot": (0.95, 0.87), "ws": (0.29, 0.43), "rf": (0.72, 0.88), "rh": 1.42,
              "wy": 1.22, "wr": 0.3, "A": 0.33, "C": 0.79, "P": [0.585], "hatch": False, "box": False, "lamp": "twin",
              "seatz": 0.46, "steerz": 1.0},
    # small, light, very upright 800cc saloon: thin pillars, big glass, short stubby boot, little 12-inch wheels
    "mini": {"L": 3.3, "W": 1.4, "hood": (0.7, 0.86), "boot": (0.89, 0.86), "ws": (0.255, 0.395), "rf": (0.765, 0.865), "rh": 1.39,
             "wy": 1.06, "wr": 0.25, "A": 0.3, "C": 0.775, "P": [0.565], "hatch": False, "box": True, "lamp": "rect",
             "seatz": 0.46, "steerz": 1.0},
    "hatch": {"L": 3.4, "W": 1.5, "hood": (0.68, 0.9), "boot": (0.93, 0.9), "ws": (0.275, 0.4), "rf": (0.88, 0.985), "rh": 1.46,
              "wy": 1.08, "wr": 0.27, "A": 0.305, "C": 0.85, "P": [0.6], "hatch": True, "box": False, "lamp": "twin",
              "seatz": 0.46, "steerz": 1.0},
    # one-box microvan: flat nose, near-vertical windscreen, tall flat roof, sliding door, long side glass
    "van": {"L": 3.3, "W": 1.42, "hood": (0.92, 0.98), "boot": (0.97, 0.95), "ws": (0.04, 0.14), "rf": (0.975, 0.997), "rh": 1.86,
            "wy": 1.08, "wr": 0.25, "A": 0.19, "C": 0.955, "P": [0.43, 0.7], "hatch": True, "box": True, "lamp": "rect",
            "seatz": 0.74, "steerz": 1.24, "flatsides": True, "seams": [0.045, 0.43, 0.7], "rows": 3},
}

def build_car(paint, style="sedan"):
    M = std_mats(paint)
    S = STYLES[style]
    L, Wd = S["L"], S["W"]
    kx, ky = Wd / 1.7, L / 3.8   # accessory positions scale with the body
    h0, h1 = S["hood"]
    b0, b1 = S["boot"]
    ws0, ws1 = S["ws"]
    rf0, rf1 = S["rf"]
    rh = S["rh"]
    def zb(s):   # beltline / hood / boot height
        if s < ws0 + 0.01: return h0 + (h1 - h0) * (s / (ws0 + 0.01)) ** 0.5
        if s > 0.8: return b0 - (b0 - b1) * ((s - 0.8) / 0.2) ** 1.5
        return h1 + (b0 - h1) * (s - ws0) / (0.8 - ws0)
    def roof(s):
        if s < ws0 or s > rf1: return None
        if s < ws1: return h1 + (rh - h1) * ((s - ws0) / (ws1 - ws0)) ** 0.85
        if s < rf0: return rh - 0.03 * (s - ws1) / (rf0 - ws1)
        end = b0 + 0.02 if not S["hatch"] else zb(rf1) + 0.02
        return rh - 0.03 - (rh - 0.03 - end) * ((s - rf0) / (rf1 - rf0)) ** (1.2 if not S["hatch"] else 2.2)
    def width(s):
        if S.get("flatsides"):
            e = min(s, 1 - s)
            return Wd * (0.9 + 0.1 * min(1.0, e / 0.06) ** 0.5)
        return Wd * ((0.86 if S["box"] else 0.8) + (0.14 if S["box"] else 0.2) * math.sin(math.pi * min(1, max(0, s * 1.0))) ** (0.18 if S["box"] else 0.3))
    rings = []
    N = 44
    for i in range(N + 1):
        s = i / N
        s = 0.5 - 0.5 * math.cos(math.pi * s)  # denser at the ends
        y = -L / 2 + s * L
        w = width(s)
        z0 = 0.2 + 0.12 * max(0.0, abs(s - 0.5) * 2 - 0.82) / 0.18
        b = zb(s)
        r = roof(s)
        g = 0.0 if r is None else min(1.0, (r - b) / 0.12)
        top = b + 0.015 if r is None else max(r, b + 0.015)
        if S["box"]:
            # crisp, slab-sided: tight corners and very little tumblehome
            th = 0.07 if not S.get("flatsides") else 0.035
            half = [(0.0, z0), (w / 2 - 0.04, z0), (w / 2, z0 + 0.06), (w / 2 + 0.004, (z0 + b) / 2), (w / 2, b - 0.025), (w / 2 - 0.025, b),
                    (w / 2 - 0.04 - 0.02 * g, b + (0.03 if g > 0 else 0.003)), (w / 2 - th * g - 0.2 * (1 - g), top - 0.035 * g + 0.002),
                    (w / 2 - (th + 0.06) * g - 0.35 * (1 - g), top), (0.0, top + 0.002)]
        else:
            half = [(0.0, z0), (w / 2 - 0.1, z0), (w / 2, z0 + 0.14), (w / 2 + 0.01, (z0 + b) / 2), (w / 2 - 0.01, b - 0.04), (w / 2 - 0.05, b),
                    (w / 2 - 0.08 - 0.06 * g, b + (0.04 if g > 0 else 0.004)), (w / 2 - 0.2 * (1 - g) - 0.19 * g - 0.12 * (1 - g), top - 0.05 * g + 0.002),
                    (w / 2 - 0.42 * (1 - g) - 0.3 * g, top), (0.0, top + 0.004)]
        pts = [Vector((x, y, z)) for x, z in half] + [Vector((-x, y, z)) for x, z in reversed(half[1:-1])]
        rings.append(pts)
    body = loft(rings, M["paint"], "body")
    sub = body.modifiers.new("sub", "SUBSURF"); sub.levels = 2; sub.render_levels = 2
    apply_all(body)
    # wheel arches
    wy, wr = S["wy"], S["wr"]
    wz = wr + 0.01
    for yy in (-wy, wy):
        cut = cyl((0, yy, wz), (1, 0, 0), wr + 0.06, Wd + 0.4, M["dark"], 40, "arch")
        PARTS.remove(cut)
        bo = body.modifiers.new("arch", "BOOLEAN"); bo.object = cut; bo.operation = "DIFFERENCE"; bo.solver = "EXACT"
        apply_all(body)
        bpy.data.objects.remove(cut, do_unlink=True)
        liner = cyl((0, yy, wz), (1, 0, 0), wr + 0.055, Wd - 0.1, M["dark"], 40, "liner", cap=False)
        for v in liner.data.vertices:
            if v.co.z < wz - 0.05:
                v.co.z = wz - 0.05
    # A-pillar width: side glass starts this far behind the windscreen edge, so the pillar is part of the body
    pw = 0.085 / L
    def glass_top(s):
        r1 = roof(s)
        r2 = roof(max(s - pw, ws0))
        if r1 is None:
            return -1.0
        return min(r1, r2 if r2 is not None else r1) - 0.03
    # glass: windows are the greenhouse faces that aren't pillars
    body.data.materials.append(M["glass"])
    gi = 1
    for p in body.data.polygons:
        c = p.center
        s = (c.y + L / 2) / L
        r = roof(s)
        if r is None or c.z < zb(s) + 0.035:
            continue
        side = abs(p.normal.x) > 0.55
        if side and c.z < glass_top(s):
            pillar = s < S["A"] or s > S["C"] or any(abs(s - q) < 0.022 for q in S["P"])
            if not pillar:
                p.material_index = gi
        elif p.normal.y < -0.25 and ws0 + 0.01 < s < ws1 and abs(c.x) < Wd / 2 - 0.2 * kx:
            p.material_index = gi
        elif p.normal.y > 0.25 and rf0 + 0.005 < s < rf1 - 0.003 and abs(c.x) < Wd / 2 - 0.22 * kx and c.z < rh - 0.06:
            p.material_index = gi
    # wheels
    for yy in (-wy, wy):
        for sd in (1, -1):
            wheel((sd * (Wd / 2 - 0.13), yy, wz), wr, 0.19 if style == "sedan" else 0.17, M, "car", sd)
    # lights, grille, bumpers, plates: placed on the body surface found by ray casting
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([v.co.copy() for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
    def surf(x, z, front=True):
        hit = tree.ray_cast(Vector((x, -5 if front else 5, z)), Vector((0, 1 if front else -1, 0)))
        return hit[0].y if hit[0] is not None else (-L / 2 if front else L / 2)
    lz = h0 - (0.16 if style == "van" else 0.06)  # headlamp height follows the bonnet
    tz = b1 - 0.08               # tail lamps under the boot lid / hatch
    for sd in (1, -1):
        lx = 0.52 * kx
        hy = surf(sd * lx, lz)
        if style == "van":
            pass  # the van has its own lamp band, built below
        elif S["lamp"] == "rect":
            # square lamps, very much of their era
            box((sd * lx, hy + 0.01, lz), (0.3, 0.06, 0.18), M["chrome"], 0.02, name="bezel")
            box((sd * lx, hy - 0.02, lz), (0.26, 0.04, 0.14), M["glow"], 0.02, name="headlight")
        else:
            box((sd * lx, hy + 0.01, lz), (0.36 * kx, 0.06, 0.16), M["chrome"], 0.025, name="bezel")
            box((sd * lx, hy - 0.01, lz), (0.32 * kx, 0.04, 0.12), M["plastic"], 0.02, name="lampbox")
            for dx in (-0.075 * kx, 0.075 * kx):
                cyl((sd * lx + dx, hy - 0.03, lz), (0, 1, 0), 0.052, 0.02, M["chrome"], 20, "reflector")
                cyl((sd * lx + dx, hy - 0.04, lz), (0, 1, 0), 0.044, 0.012, M["glow"], 20, "headlight")
        if style != "van":
            box((sd * 0.62 * kx, surf(sd * 0.62 * kx, lz - 0.14) - 0.01, lz - 0.14), (0.1, 0.05, 0.05), M["amber"], 0.01, name="indicator")
        tlx = 0.55 * kx
        ty = surf(sd * tlx, tz, False)
        box((sd * tlx, ty - 0.005, tz), (0.4 * kx, 0.05, 0.16), M["chrome"], 0.02, name="tailbezel")
        box((sd * (tlx + 0.05 * kx), ty + 0.02, tz), (0.26 * kx, 0.04, 0.12), M["tail"], 0.015, name="taillight")
        box((sd * (tlx - 0.14 * kx), ty + 0.02, tz), (0.1 * kx, 0.04, 0.12), M["amber"], 0.015, name="tailind")
        my = -L / 2 + (ws0 + 0.05) * L
        mz = h1 + 0.06
        box((sd * (Wd / 2 + 0.08), my, mz), (0.14, 0.07, 0.1), M["plastic"], 0.025, name="mirror")
        box((sd * (Wd / 2 + 0.08), my + 0.04, mz), (0.11, 0.01, 0.075), M["chrome"], name="mirrorglass")
        tube([Vector((sd * (Wd / 2 - 0.06), my - 0.03, mz - 0.03)), Vector((sd * (Wd / 2 + 0.03), my - 0.01, mz - 0.01))], 0.012, M["plastic"], 6, "mirrorarm")
        for sh in [q - 0.045 for q in S["P"]] + ([] if S.get("seams") else [S["C"] - 0.14]):
            yy = -L / 2 + sh * L
            hz = zb(sh) - 0.06
            hit = tree.ray_cast(Vector((sd * 3.0, yy, hz)), Vector((-sd, 0, 0)))
            if hit[0] is not None:
                box((hit[0].x + sd * 0.01, yy, hz), (0.02, 0.14, 0.025), M["chrome"], 0.008, name="handle")
        # door lines
        for sy in S.get("seams", [S["A"] + 0.037] + S["P"] + [S["C"] - 0.115]):
            yy = -L / 2 + sy * L
            ztop = zb(min(max(sy, 0.0), 1.0)) - 0.02
            hit = tree.ray_cast(Vector((sd * 3.0, yy, (0.3 + ztop) / 2)), Vector((-sd, 0, 0)))
            if hit[0] is not None:
                box((hit[0].x + sd * 0.002, yy, (0.3 + ztop) / 2), (0.008, 0.008, ztop - 0.3), M["dark"], name="seam")
    gy = surf(0, lz)
    if style == "van":
        # one wide black band across the nose holding big rectangular lamps, with a slatted grille between them
        bz = lz
        band_y = gy - 0.02
        box((0, band_y, bz), (Wd - 0.08, 0.05, 0.27), M["plastic"], 0.03, name="lampband")
        for sd in (1, -1):
            box((sd * 0.47, band_y - 0.03, bz), (0.36, 0.03, 0.2), M["chrome"], 0.02, name="lampbezel")
            box((sd * 0.47, band_y - 0.045, bz), (0.32, 0.02, 0.16), M["glow"], 0.015, name="headlight")
            box((sd * 0.47, band_y - 0.05, bz), (0.012, 0.01, 0.15), M["chrome"], name="lampdivider")
            box((sd * (Wd / 2 - 0.03), band_y + 0.06, bz), (0.05, 0.12, 0.16), M["amber"], 0.015, name="sideindicator")
        box((0, band_y - 0.03, bz), (0.5, 0.03, 0.2), M["dark"], 0.01, name="grille")
        for k in range(5):
            box((0, band_y - 0.05, bz - 0.07 + k * 0.035), (0.48, 0.015, 0.012), M["chrome"], name="grillebar")
        # rounded roof brow over the windscreen
        r_s = ws1 + 0.004
        brow = []
        for k in range(17):
            x_ = -Wd / 2 + 0.07 + (Wd - 0.14) * k / 16
            hit = tree.ray_cast(Vector((x_, -L / 2 + r_s * L, 3.0)), Vector((0, 0, -1)))
            if hit[0] is not None:
                brow.append(hit[0] + Vector((0, -0.02, 0.01)))
        if len(brow) > 3:
            tube(brow, 0.045, M["paint"], 10, "brow")
    else:
        box((0, gy, lz), (0.6 * kx, 0.05, 0.13), M["plastic"], 0.02, name="grille")
        for k in range(4):
            box((0, gy - 0.027, lz - 0.045 + k * 0.03), (0.58 * kx, 0.01, 0.008), M["chrome"], name="grillebar")
    by = surf(0, 0.36)
    rby = surf(0, 0.4, False)
    if style == "van":
        # wide black wrap-around bumpers, a black skirt along each side and the sliding-door rail
        box((0, by + 0.04, 0.4), (Wd + 0.05, 0.2, 0.3), M["plastic"], 0.05, name="fbumper")
        for sd in (1, -1):
            cyl((sd * 0.5, by - 0.065, 0.42), (0, 1, 0), 0.045, 0.02, M["chrome"], 16, "foglamp")
            cyl((sd * 0.5, by - 0.072, 0.42), (0, 1, 0), 0.036, 0.01, M["glow"], 16, "fog")
        for sd in (1, -1):
            box((sd * (Wd / 2 - 0.02), by + 0.22, 0.36), (0.08, 0.3, 0.2), M["plastic"], 0.03, name="fbumpercorner")
            box((sd * (Wd / 2 - 0.02), rby - 0.2, 0.38), (0.08, 0.28, 0.2), M["plastic"], 0.03, name="rbumpercorner")
            for (y0, y1) in ((-L / 2 + 0.55, -wy + 0.33), (-wy + 0.38, wy - 0.33)):
                box((sd * (Wd / 2 + 0.006), (y0 + y1) / 2, 0.33), (0.025, y1 - y0, 0.13), M["plastic"], 0.01, name="skirt")
            rail_z = zb(0.6) + 0.02
            hit = tree.ray_cast(Vector((sd * 3.0, -L / 2 + 0.68 * L, rail_z)), Vector((-sd, 0, 0)))
            if hit[0] is not None:
                box((hit[0].x + sd * 0.012, -L / 2 + 0.8 * L, rail_z), (0.02, 0.32 * L, 0.025), M["plastic"], 0.006, name="doorrail")
        box((0, rby - 0.03, 0.38), (Wd + 0.04, 0.16, 0.2), M["plastic"], 0.04, name="rbumper")
    else:
        box((0, by + 0.02, 0.36), (Wd * 0.9, 0.12, 0.15), M["chrome"] if style == "mini" else M["plastic"], 0.05, name="fbumper")
        box((0, rby - 0.02, 0.4), (Wd * 0.9, 0.12, 0.15), M["chrome"] if style == "mini" else M["plastic"], 0.05, name="rbumper")
    fy = by - (0.065 if style == "van" else 0.045)
    pz = 0.37 if style == "van" else 0.31
    quad([(-0.26, fy, pz), (0.26, fy, pz), (0.26, fy, pz + 0.11), (-0.26, fy, pz + 0.11)], M["plate"], name="fplate")
    ry2 = surf(0, 0.58, False) + 0.005
    quad([(0.26, ry2, 0.52), (-0.26, ry2, 0.52), (-0.26, ry2, 0.63), (0.26, ry2, 0.63)], M["plate"],
         uv=((0, 0), (1, 0), (1, 1), (0, 1)), name="rplate")
    # interior seen through the glass (positions follow the windscreen)
    dash_y = -L / 2 + (ws0 + 0.02) * L + 0.12
    seat_y = dash_y + 0.63
    sxx = 0.35 * kx
    sz = S["seatz"]
    for sx in (-sxx, sxx):
        box((sx, seat_y, sz), (0.5 * kx, 0.5, 0.13), M["cloth"], 0.04, name="seat")
        box((sx, seat_y + 0.25, sz + 0.32), (0.48 * kx, 0.12, 0.6), M["cloth"], 0.04, name="seatback", rot=Matrix.Rotation(-0.2, 3, "X"))
    rear_y = min(seat_y + 0.7, -L / 2 + (rf0 - 0.02) * L)
    for row in range(S.get("rows", 2) - 1):
        ry_ = rear_y + row * 0.78
        box((0, ry_, sz), (1.3 * kx, 0.5, 0.13), M["cloth"], 0.04, name="rearseat")
        box((0, ry_ + 0.23, sz + 0.3), (1.3 * kx, 0.12, 0.55), M["cloth"], 0.04, name="rearback")
    if S.get("flatsides"):
        box((0, 0.0, 0.32), (Wd - 0.12, L - 0.4, 0.06), M["dark"], name="floor")
    # definition: chrome belt line, black window surrounds and pillars, roof drip rails, rubber side moulding
    for sd in (1, -1):
        def side_x(s, inset):
            hit = tree.ray_cast(Vector((sd * 3.0, -L / 2 + s * L, zb(s) + 0.012)), Vector((-sd, 0, 0)))
            return (hit[0].x if hit[0] is not None else sd * (width(s) / 2 - 0.05)) + sd * inset
        belt = [Vector((side_x(s, 0.006), -L / 2 + s * L, zb(s) + 0.012)) for s in [ws0 + 0.03 + (rf1 - ws0 - 0.1) * k / 16 for k in range(17)]]
        tube(belt, 0.012, M["chrome"], 6, "beltline")
        drip = []
        for s_r in [ws1 + 0.01 + (rf0 - ws1 - 0.03) * k / 14 for k in range(15)]:
            r = roof(s_r)
            if r is None:
                continue
            hit = tree.ray_cast(Vector((sd * 3.0, -L / 2 + s_r * L, r - 0.035)), Vector((-sd, 0, 0)))
            if hit[0] is not None:
                drip.append(hit[0] + Vector((sd * 0.006, 0, 0)))
        if len(drip) > 2:
            tube(drip, 0.01, M["plastic"], 6, "driprail")
        for (y0, y1) in ((-L / 2 + 0.95 * ky * 1.0, -0.47 * ky), (-0.42 * ky, 0.1 * ky), (0.15 * ky, 0.64 * ky), (0.7 * ky, L / 2 - 0.9 * ky)):
            if y1 - y0 < 0.1:
                continue
            hit = tree.ray_cast(Vector((sd * 3.0, (y0 + y1) / 2, 0.6)), Vector((-sd, 0, 0)))
            if hit[0] is not None:
                box((hit[0].x + sd * 0.012, (y0 + y1) / 2, 0.6), (0.025, y1 - y0, 0.045), M["plastic"], 0.008, name="moulding")
        hit = tree.ray_cast(Vector((sd * 3.0, 0.0, 0.27)), Vector((-sd, 0, 0)))
        if hit[0] is not None:
            box((hit[0].x, 0.0, 0.27), (0.04, (wy * 2 - wr * 2 - 0.25), 0.1), M["plastic"], 0.02, name="rocker")
    box((0, dash_y + 0.05, min(h1 - 0.11, S["steerz"] - 0.14)), (1.4 * kx, 0.3, 0.16), M["plastic"], 0.05, name="dash")
    seal = mat("seal", (0.02, 0.02, 0.022), 0.6)
    def side_pt(sd, s_, z_, out=0.004):
        hit = tree.ray_cast(Vector((sd * 3.0, -L / 2 + s_ * L, z_)), Vector((-sd, 0, 0)))
        return None if hit[0] is None else hit[0] + Vector((sd * out, 0, 0))
    def top_pt(x_, s_, out=0.004):
        hit = tree.ray_cast(Vector((x_, -L / 2 + s_ * L, 3.0)), Vector((0, 0, -1)))
        return None if hit[0] is None else hit[0] + hit[1] * out
    def seal_loop(pts):
        pts = [p for p in pts if p is not None]
        if len(pts) > 3:
            tube(pts + [pts[0]], 0.016, seal, 6, "seal")
    for sd in (1, -1):
        # side windows: front door and rear door (or rear quarter)
        bounds = [S["A"]] + S["P"] + [S["C"]]
        for a0, a1 in [(bounds[k] + (0.004 if k == 0 else 0.024), bounds[k + 1] - (0.004 if k + 1 == len(bounds) - 1 else 0.024)) for k in range(len(bounds) - 1)]:
            loop = []
            n = 10
            for k in range(n + 1):           # along the bottom (belt line)
                s_ = a0 + (a1 - a0) * k / n
                loop.append(side_pt(sd, s_, zb(s_) + 0.035))
            for k in range(1, 5):            # up the rear edge
                z_ = zb(a1) + 0.035 + (roof(a1) - 0.03 - zb(a1) - 0.035) * k / 4
                loop.append(side_pt(sd, a1, z_))
            for k in range(n, -1, -1):       # along the top (under the roof / behind the A-pillar)
                s_ = a0 + (a1 - a0) * k / n
                gt = glass_top(s_)
                if gt > zb(s_) + 0.05:
                    loop.append(side_pt(sd, s_, gt))
            for k in range(3, 0, -1):        # down the front edge
                z_ = zb(a0) + 0.035 + ((roof(a0) or zb(a0) + 0.1) - 0.03 - zb(a0) - 0.035) * k / 4
                loop.append(side_pt(sd, a0, z_))
            seal_loop(loop)
    # windscreen and rear window
    for (a0, a1, lim) in ((ws0 + 0.012, ws1 - 0.004, Wd / 2 - 0.2 * kx), (rf0 + 0.012, rf1 - 0.012, Wd / 2 - 0.22 * kx)):
        loop = []
        for k in range(9):
            loop.append(top_pt(-lim + 2 * lim * k / 8, a0))
        for k in range(1, 6):
            loop.append(top_pt(lim, a0 + (a1 - a0) * k / 6))
        for k in range(8, -1, -1):
            loop.append(top_pt(-lim + 2 * lim * k / 8, a1))
        for k in range(5, 0, -1):
            loop.append(top_pt(-lim, a0 + (a1 - a0) * k / 6))
        seal_loop(loop)
    tl = 0.35  # steering wheel tilted towards the driver
    swy = dash_y + 0.18
    stz = S["steerz"]
    if S.get("flatsides"):
        tl = 0.9  # van: wheel lies flatter, like a bus
    tube([Vector((-sxx + 0.17 * math.cos(a), swy + 0.17 * math.sin(a) * math.sin(tl), stz + 0.17 * math.sin(a) * math.cos(tl)))
          for a in [2 * math.pi * k / 24 for k in range(25)]], 0.018, M["plastic"], 8, "steer")
    tube([Vector((-sxx, swy, stz)), Vector((-sxx, swy - 0.2, stz - 0.2))], 0.025, M["plastic"], 8, "column")
    print("CARGEOM", style, "seat_y", round(seat_y, 3), "seat_z", sz, "steer_y", round(swy, 3), "steer_z", stz, "sx", round(sxx, 3), "wheels", wy, "x", round(Wd / 2 - 0.13, 3))
    return M

# ------------------------------------------------------------------ auto-rickshaw
def build_rickshaw(paint, trim):
    M = std_mats(paint)
    M["trim"] = mat("trim", trim, 0.3)
    M["art"] = mat("art0", image="rickshaw_art.png", rough=0.4)
    M["canvas"] = mat("canvas", (0.035, 0.035, 0.035), 0.75)
    M["seat"] = mat("seatcloth", (0.45, 0.04, 0.06), 0.7)
    # front cowl (nose) lofted from a narrow front to the cabin width
    rings = []
    for i in range(13):
        t = i / 12
        y = -1.38 + 0.95 * t
        w = 0.42 + 0.88 * (t ** 0.7)
        h = 0.55 + 0.45 * (t ** 0.8)
        cz = 0.38 + h / 2 - 0.05
        rings.append(superellipse(0, cz, w, h, y, 3.2, 28))
    cowl = loft(rings, M["paint"], "cowl")
    sub = cowl.modifiers.new("sub", "SUBSURF"); sub.levels = 1
    box((0, -1.36, 0.72), (0.2, 0.06, 0.14), M["glow"], 0.04, name="headlamp")
    cyl((0, -1.37, 0.72), (0, 1, 0), 0.12, 0.05, M["chrome"], 24, "lampring")
    box((0, -1.3, 0.5), (0.36, 0.05, 0.1), M["plate"], name="fplate")
    tube([Vector((-0.32, -1.25, 0.36)), Vector((-0.2, -1.36, 0.38)), Vector((0.2, -1.36, 0.38)), Vector((0.32, -1.25, 0.36))], 0.022, M["chrome"], 8, "bumper")
    for sd in (1, -1):
        box((sd * 0.3, -1.25, 0.86), (0.06, 0.05, 0.04), M["amber"], 0.01, name="ind")
    # floor, rear body, mudguards
    box((0, 0.35, 0.36), (1.32, 1.85, 0.08), M["dark"], 0.02, name="floor")
    rb = box((0, 0.85, 0.55), (1.38, 0.95, 0.42), M["paint"], 0.08, 3, name="rearbody")
    box((0, 1.33, 0.6), (1.2, 0.04, 0.3), M["art"], name="rearart")
    for sd in (1, -1):
        box((sd * 0.6, 1.33, 0.42), (0.14, 0.04, 0.08), M["tail"], 0.02, name="tail")
    box((0, 1.34, 0.32), (0.4, 0.03, 0.1), M["plate"], name="rplate")
    # wheels: one front, two rear
    wheel((0, -1.05, 0.22), 0.22, 0.12, M, "rick", 1)
    tube([Vector((0, -1.05, 0.22)), Vector((0, -0.88, 0.95))], 0.025, M["chrome"], 8, "fork")
    for sd in (1, -1):
        wheel((sd * 0.62, 0.85, 0.22), 0.22, 0.13, M, "rick", sd)
        rings = []
        for k in range(10):
            a = math.pi * k / 9
            rings.append(Vector((sd * 0.62, 0.85 + math.cos(a) * 0.27, 0.22 + math.sin(a) * 0.27)))
        tube(rings, 0.07, M["paint"], 8, "mudguard")
    # driver seat, handlebar
    box((0, -0.33, 0.66), (0.42, 0.34, 0.1), M["seat"], 0.04, name="dseat")
    tube([Vector((-0.32, -0.62, 1.02)), Vector((0, -0.66, 1.0)), Vector((0.32, -0.62, 1.02))], 0.016, M["chrome"], 8, "handlebar")
    for sd in (1, -1):
        cyl((sd * 0.36, -0.62, 1.02), (1, 0, 0), 0.025, 0.1, M["rubber"], 10, "grip")
    tube([Vector((0, -0.66, 1.0)), Vector((0, -0.88, 0.95))], 0.022, M["chrome"], 8, "stem")
    # passenger bench with backrest
    box((0, 0.72, 0.8), (1.2, 0.42, 0.14), M["seat"], 0.05, name="bench")
    box((0, 0.98, 1.08), (1.2, 0.1, 0.48), M["seat"], 0.04, name="benchback", rot=Matrix.Rotation(-0.15, 3, "X"))
    for k in range(5):
        box((-0.48 + k * 0.24, 0.72, 0.875), (0.02, 0.4, 0.01), M["trim"], name="piping")
    # windscreen
    quad([(-0.58, -0.88, 1.02), (0.58, -0.88, 1.02), (0.55, -0.72, 1.68), (-0.55, -0.72, 1.68)], M["glass"], name="windscreen")
    for sd in (1, -1):
        tube([Vector((sd * 0.6, -0.88, 1.0)), Vector((sd * 0.58, -0.72, 1.72))], 0.018, M["chrome"], 8, "pillar")
        for py in (0.1, 1.28):
            tube([Vector((sd * 0.67, py, 0.6)), Vector((sd * 0.7, py, 1.64))], 0.028, M["chrome"], 10, "post")
            cyl((sd * 0.67, py, 0.62), (0, 0, 1), 0.045, 0.05, M["chrome"], 12, "postfoot")
        tube([Vector((sd * 0.72, -0.8, 1.63)), Vector((sd * 0.72, 1.33, 1.63))], 0.022, M["chrome"], 8, "roofrail")
        # chrome trim along the widest line of the cowl, and a rubbing strip lower down
        for zoff, mtl, rr in ((0.0, "chrome", 0.012), (-0.18, "dark", 0.016)):
            pts = []
            for i in range(13):
                t = i / 12
                y = -1.32 + 0.88 * t
                w = 0.42 + 0.88 * (t ** 0.7)
                h = 0.55 + 0.45 * (t ** 0.8)
                cz = 0.38 + h / 2 - 0.05
                pts.append(Vector((sd * (w / 2 + 0.006), y, cz + zoff * (h / 1.0))))
            tube(pts, rr, M[mtl], 6, "cowltrim")
        box((sd * 0.73, -0.75, 1.55), (0.08, 0.03, 0.06), M["chrome"], 0.01, name="mirror")
    # canopy: arched canvas roof with closed back
    rings = []
    for i in range(9):
        y = -0.8 + 2.15 * i / 8
        pts = []
        for k in range(17):
            a = math.pi * k / 16
            x = math.cos(a) * 0.74
            z = 1.62 + math.sin(a) * 0.22
            pts.append(Vector((x, y, z)))
        rings.append(pts)
    bm = bmesh.new()
    vr = [[bm.verts.new(p) for p in r] for r in rings]
    for i in range(len(vr) - 1):
        for k in range(16):
            bm.faces.new((vr[i][k], vr[i][k + 1], vr[i + 1][k + 1], vr[i + 1][k]))
    roof = obj_from_bm(bm, "canopy", M["canvas"])
    so = roof.modifiers.new("sol", "SOLIDIFY"); so.thickness = 0.025
    # side skirts of the canopy and the back panel
    for sd in (1, -1):
        box((sd * 0.73, 0.85, 1.25), (0.03, 0.95, 0.72), M["canvas"], 0.01, name="sideback")
        box((sd * 0.745, 0.85, 1.25), (0.012, 0.9, 0.2), M["art"], name="sideart")
    box((0, 1.33, 1.25), (1.46, 0.03, 0.75), M["canvas"], 0.01, name="back")
    box((0, 1.35, 1.32), (0.7, 0.02, 0.22), M["glass"], 0.02, name="backwindow")
    # chrome edge and tassels along the roof
    tube([Vector((math.cos(math.pi * k / 16) * 0.75, -0.81, 1.62 + math.sin(math.pi * k / 16) * 0.23)) for k in range(17)], 0.015, M["chrome"], 6, "roofedge")
    # string of coloured bulbs mounted on a rail under the front of the visor
    cols = ["e6007e", "ffcc00", "00a19a", "ff6a00", "2b59c3"]
    rail = [Vector((math.cos(math.pi * k / 16) * 0.72, -0.82, 1.6 + math.sin(math.pi * k / 16) * 0.2)) for k in range(17)]
    tube(rail, 0.009, M["chrome"], 6, "bulbrail")
    for k in range(1, 16, 1):
        p = rail[k]
        cyl((p.x, p.y, p.z - 0.022), (0, 0, 1), 0.012, 0.03, M["chrome"], 8, "socket")
        c = hexc(cols[k % 5])
        sphere((p.x, p.y, p.z - 0.05), 0.02, mat("glowbulb%d" % (k % 5), c, 0.2, emit=c, emit_k=1.5), (1, 1, 1.2), "bulb", 10)
    return M

# ------------------------------------------------------------------ 70cc motorbike
def build_bike(paint):
    M = std_mats(paint)
    M["seat"] = mat("seat", (0.02, 0.02, 0.02), 0.5)
    M["engine"] = mat("engine", (0.45, 0.46, 0.47), 0.4, 0.8)
    wr = 0.3
    fy, ry = -0.66, 0.63
    wheel((0, fy, wr), wr, 0.07, M, "spoke", 1)
    wheel((0, ry, wr), wr, 0.08, M, "spoke", 1)
    head = Vector((0, -0.45, 0.86))
    for sd in (1, -1):
        tube([Vector((sd * 0.07, fy, wr)), head + Vector((sd * 0.07, 0.02, -0.05))], 0.018, M["chrome"], 8, "fork")
    tube([head, Vector((0, -0.1, 0.42)), Vector((0, 0.15, 0.38))], 0.028, M["paint"], 10, "downtube")
    tube([head, Vector((0, 0.05, 0.78)), Vector((0, 0.6, 0.72))], 0.022, M["paint"], 10, "toptube")
    for sd in (1, -1):
        tube([Vector((sd * 0.09, 0.5, 0.74)), Vector((sd * 0.08, ry, wr)), Vector((sd * 0.09, 0.15, 0.36))], 0.016, M["chrome"], 8, "swingarm")
        tube([Vector((sd * 0.1, 0.45, 0.74)), Vector((sd * 0.1, 0.62, 0.36))], 0.022, M["chrome"], 8, "shock")
    sphere((0, -0.17, 0.86), 0.17, M["paint"], (0.95, 1.5, 0.62), "tank")
    box((0, -0.17, 0.86), (0.02, 0.36, 0.02), M["chrome"], name="tankstripe")
    box((0, 0.3, 0.82), (0.24, 0.62, 0.08), M["seat"], 0.04, 3, name="seat")
    for sd in (1, -1):
        box((sd * 0.11, 0.3, 0.62), (0.03, 0.3, 0.2), M["paint"], 0.03, name="sidepanel")
    box((0, -0.06, 0.38), (0.22, 0.3, 0.26), M["engine"], 0.03, name="engine")
    for k in range(5):
        box((0, -0.12, 0.42 + k * 0.035), (0.26, 0.16, 0.012), M["engine"], name="fin")
    cyl((0.12, 0.02, 0.32), (1, 0, 0), 0.08, 0.04, M["engine"], 20, "cover")
    tube([Vector((0.06, -0.15, 0.3)), Vector((0.12, -0.05, 0.2)), Vector((0.15, 0.3, 0.22)), Vector((0.16, 0.62, 0.3))], 0.022, M["chrome"], 10, "exhaust")
    cyl((0.16, 0.55, 0.29), (0, 1, 0.2), 0.045, 0.32, M["chrome"], 16, "muffler")
    for c, y0, y1, z in ((fy, -0.9, -0.42, wr + 0.06), (ry, 0.35, 0.95, wr + 0.06)):
        pts = []
        for k in range(10):
            a = math.pi * (0.15 + 0.7 * k / 9)
            pts.append(Vector((0, c - math.cos(a) * (wr + 0.05), wr + math.sin(a) * (wr + 0.05))))
        tube(pts, 0.05, M["paint"] if c == fy else M["chrome"], 10, "mudguard")
    tube([Vector((-0.34, -0.42, 1.03)), Vector((0, -0.47, 0.99)), Vector((0.34, -0.42, 1.03))], 0.012, M["chrome"], 8, "handlebar")
    for sd in (1, -1):
        cyl((sd * 0.36, -0.42, 1.03), (1, 0, 0), 0.02, 0.1, M["rubber"], 10, "grip")
        tube([Vector((sd * 0.22, -0.44, 1.02)), Vector((sd * 0.26, -0.44, 1.2))], 0.006, M["chrome"], 6, "mirrorstem")
        cyl((sd * 0.26, -0.44, 1.22), (0, 1, 0), 0.04, 0.015, M["chrome"], 16, "mirror")
        box((sd * 0.14, -0.6, 0.86), (0.04, 0.04, 0.03), M["amber"], 0.01, name="ind")
    cyl((0, -0.6, 0.9), (0, 1, 0), 0.085, 0.1, M["chrome"], 24, "headlampshell")
    cyl((0, -0.65, 0.9), (0, 1, 0), 0.075, 0.01, M["glow"], 24, "headlamp")
    cyl((0, -0.46, 1.06), (0, 0.3, 1), 0.05, 0.04, M["dark"], 16, "speedo")
    box((0, 0.72, 0.62), (0.12, 0.05, 0.05), M["tail"], 0.015, name="tail")
    for sd in (1, -1):
        cyl((sd * 0.17, -0.03, 0.31), (1, 0, 0), 0.016, 0.16, M["rubber"], 10, "footpeg")
    box((0, 0.66, 0.74), (0.3, 0.2, 0.02), M["chrome"], name="rack")
    box((0, 0.88, 0.46), (0.22, 0.01, 0.07), M["plate"], name="plate")
    tube([Vector((0, 0.72, 0.6)), Vector((0, 0.86, 0.48))], 0.008, M["chrome"], 6, "platebracket")
    return M

# ------------------------------------------------------------------ decorated truck
def build_truck(paint, art):
    M = std_mats(paint)
    M["art"] = mat("art0", image=art, rough=0.45)
    M["side"] = mat("art1", image=art.replace("truck_art", "truck_side"), rough=0.45)
    M["wood"] = mat("wood", (0.35, 0.2, 0.09), 0.6)
    M["chain"] = mat("chainmat", (0.8, 0.8, 0.82), 0.25, 1.0)
    W = 2.5
    wr = 0.5
    # chassis
    for sd in (1, -1):
        box((sd * 0.45, 0.0, 0.72), (0.14, 7.6, 0.24), M["dark"], name="rail")
    # bonnet (nose) and cab
    rings = []
    for i in range(9):
        t = i / 8
        y = -3.95 + 0.95 * t
        rings.append(superellipse(0, 1.35 + 0.1 * t, 1.5 + 0.35 * t ** 0.5, 0.8 + 0.25 * t, y, 4.0, 28))
    nose = loft(rings, M["paint"], "nose")
    nose.modifiers.new("sub", "SUBSURF").levels = 1
    cab = box((0, -2.45, 1.85), (W - 0.05, 1.15, 1.6), M["paint"], 0.1, 3, name="cab")
    box((0, -3.99, 1.3), (1.3, 0.04, 0.55), M["chrome"], 0.02, name="grille")
    for k in range(7):
        box((0, -4.02, 1.08 + k * 0.075), (1.25, 0.02, 0.02), M["dark"], name="grillebar")
    box((0, -4.05, 0.82), (W + 0.05, 0.16, 0.22), M["chrome"], 0.05, name="fbumper")
    box((0, -4.14, 0.82), (0.5, 0.02, 0.14), M["plate"], name="fplate")
    for sd in (1, -1):
        cyl((sd * 0.95, -3.9, 1.35), (0, 1, 0), 0.15, 0.12, M["chrome"], 24, "lampring")
        cyl((sd * 0.95, -3.97, 1.35), (0, 1, 0), 0.12, 0.02, M["glow"], 24, "headlamp")
        box((sd * 1.18, -3.9, 1.0), (0.1, 0.06, 0.08), M["amber"], 0.01, name="ind")
        # door art and window
        box((sd * (W / 2 - 0.01), -2.45, 1.45), (0.04, 0.95, 0.7), M["art"], 0.01, name="doorart")
        box((sd * (W / 2 - 0.0), -2.4, 2.25), (0.04, 0.8, 0.55), M["glass"], 0.02, name="sidewin")
        cyl((sd * 1.42, -3.05, 2.3), (0, 1, 0), 0.12, 0.03, M["chrome"], 16, "mirror")
        tube([Vector((sd * 1.22, -2.95, 2.0)), Vector((sd * 1.42, -3.05, 2.2))], 0.015, M["chrome"], 6, "mirrorarm")
        # bead chains: loops sagging between bumper hooks, and short tails ending in little bells
        hooks = [sd * (0.25 + k * 0.22) for k in range(5)]
        for k in range(4):
            x0, x1 = hooks[k], hooks[k + 1]
            for j in range(1, 10):
                t = j / 10
                sag = 0.13 * math.sin(math.pi * t)
                sphere((x0 + (x1 - x0) * t, -4.16, 0.73 - sag), 0.011, M["chain"], (1, 1, 1), "bead", 6)
        for hx in hooks:
            for j in range(7):
                sphere((hx, -4.165, 0.72 - j * 0.03), 0.011, M["chain"], (1, 1, 1), "bead", 6)
            cyl((hx, -4.165, 0.5), (0, 0, 1), 0.022, 0.035, M["chain"], 10, "bell", r2=0.008)
    # split windscreen
    for sd in (1, -1):
        quad([(sd * 0.05, -3.03, 2.0), (sd * 1.12, -3.03, 2.0), (sd * 1.1, -2.98, 2.55), (sd * 0.05, -2.98, 2.55)] if sd > 0 else
             [(-1.12, -3.03, 2.0), (-0.05, -3.03, 2.0), (-0.05, -2.98, 2.55), (-1.1, -2.98, 2.55)], M["glass"], name="screen")
    # the crown (taj) above the windscreen: tall shaped art board with chrome edge
    bm = bmesh.new()
    ul = bm.loops.layers.uv.new("UVMap")
    outline = []
    for k in range(25):
        t = k / 24
        x = -1.25 + 2.5 * t
        z = 2.65 + 0.85 * math.sin(math.pi * t) ** 0.6 + 0.12 * math.sin(t * math.pi * 6) ** 2
        outline.append((x, z))
    bot = [bm.verts.new((x, -3.0, 2.6)) for x, _ in outline]
    top = [bm.verts.new((x, -3.08, z)) for x, z in outline]
    for k in range(24):
        f = bm.faces.new((bot[k], bot[k + 1], top[k + 1], top[k]))
        for l, (u, v) in zip(f.loops, ((k / 24, 0), ((k + 1) / 24, 0), ((k + 1) / 24, 1), (k / 24, 1))):
            l[ul].uv = (u, v * 0.85 + 0.12)
    crown = obj_from_bm(bm, "crown", M["art"], smooth=False)
    crown.modifiers.new("sol", "SOLIDIFY").thickness = 0.05
    tube([Vector((x, -3.09, z)) for x, z in outline], 0.025, M["chrome"], 8, "crownedge")
    # cargo body: tall wooden sides covered in art, open top with frame
    by0, by1 = -1.85, 3.85
    bl = by1 - by0
    box((0, (by0 + by1) / 2, 1.0), (W, bl, 0.12), M["wood"], 0.02, name="deck")
    for sd in (1, -1):
        box((sd * W / 2, (by0 + by1) / 2, 1.75), (0.06, bl, 1.4), M["wood"], 0.02, name="side")
        quad([(sd * (W / 2 + 0.035), by0 + 0.05, 1.1), (sd * (W / 2 + 0.035), by1 - 0.05, 1.1), (sd * (W / 2 + 0.035), by1 - 0.05, 2.4),
              (sd * (W / 2 + 0.035), by0 + 0.05, 2.4)] if sd > 0 else
             [(sd * (W / 2 + 0.035), by1 - 0.05, 1.1), (sd * (W / 2 + 0.035), by0 + 0.05, 1.1), (sd * (W / 2 + 0.035), by0 + 0.05, 2.4),
              (sd * (W / 2 + 0.035), by1 - 0.05, 2.4)], M["side"], name="sideart")
        # extension rails above the sides
        for k in range(9):
            y = by0 + 0.1 + k * (bl - 0.2) / 8
            box((sd * W / 2, y, 2.95), (0.06, 0.08, 1.0), M["wood"], name="stake")
        box((sd * W / 2, (by0 + by1) / 2, 3.45), (0.08, bl, 0.08), M["wood"], name="toprail")
        box((sd * W / 2, (by0 + by1) / 2, 2.85), (0.05, bl, 0.05), M["chrome"], name="midrail")
    box((0, by0, 2.0), (W, 0.08, 1.9), M["wood"], name="front")
    box((0, by1, 1.75), (W, 0.06, 1.4), M["wood"], name="tailgate")
    quad([(1.2, by1 + 0.035, 1.1), (-1.2, by1 + 0.035, 1.1), (-1.2, by1 + 0.035, 2.4), (1.2, by1 + 0.035, 2.4)], M["art"], name="rearart")
    box((0, by1 + 0.08, 0.82), (W, 0.16, 0.2), M["chrome"], 0.04, name="rbumper")
    box((0, by1 + 0.17, 0.82), (0.5, 0.02, 0.14), M["plate"], name="rplate")
    for sd in (1, -1):
        box((sd * 1.0, by1 + 0.1, 1.05), (0.2, 0.05, 0.1), M["tail"], 0.02, name="tail")
        box((sd * 1.0, by1 - 0.1, 0.45), (0.45, 0.02, 0.5), M["art"], name="mudflap")
    # wheels: single front axle, dual rear tandem
    for yy in (-2.95,):
        for sd in (1, -1):
            wheel((sd * 1.0, yy, wr), wr, 0.3, M, "truck", sd)
    for yy in (1.95, 2.95):
        for sd in (1, -1):
            wheel((sd * 1.0, yy, wr), wr, 0.28, M, "truck", sd)
            wheel((sd * 0.7, yy, wr), wr, 0.26, M, "truck", sd)
        for sd in (1, -1):
            box((sd * 1.1, yy, 1.05), (0.45, 0.95, 0.06), M["dark"], name="fender")
    # interior
    box((-0.6, -2.3, 1.55), (0.6, 0.5, 0.14), M["cloth"], 0.04, name="seat")
    box((0.6, -2.3, 1.55), (0.6, 0.5, 0.14), M["cloth"], 0.04, name="seat")
    box((0, -2.0, 1.95), (W - 0.2, 0.12, 0.7), M["cloth"], 0.04, name="back")
    box((0, -2.88, 1.85), (W - 0.2, 0.25, 0.22), M["plastic"], 0.04, name="dash")
    tube([Vector((-0.6 + 0.2 * math.cos(a), -2.75, 2.05 + 0.2 * math.sin(a))) for a in [2 * math.pi * k / 24 for k in range(25)]], 0.02, M["plastic"], 8, "steer")
    return M

def preview(path, dist, height, target_z):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"; sc.cycles.samples = 32; sc.cycles.use_denoising = True
    sc.render.resolution_x = 960; sc.render.resolution_y = 600
    sc.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.62, 0.66, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(-40)); bpy.context.collection.objects.link(sun)
    fl = bpy.data.meshes.new("fl"); fl.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
    fo = bpy.data.objects.new("floor", fl); bpy.context.collection.objects.link(fo)
    fo.data.materials.append(mat("floor", (0.3, 0.3, 0.3), 0.9))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); cam.data.lens = 50
    bpy.context.collection.objects.link(cam)
    cam.location = Vector((dist * 0.75, -dist, height))
    cam.rotation_euler = (Vector((0, 0, target_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam; sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

# ------------------------------------------------------------------ build every variant the game uses
os.makedirs(OUT, exist_ok=True)
vlist = json.load(open(MODELS))["vehicles"]
TRIM = {"rickshaw_0": "#ffcc00", "rickshaw_1": "#ffffff", "rickshaw_2": "#ffcc00", "rickshaw_3": "#ff6a00", "rickshaw_4": "#e6007e"}
ART = {"truck_14": "truck_art_0.png", "truck_15": "truck_art_2.png", "truck_16": "truck_art_1.png"}
only = os.environ.get("ONLY", "")
done_preview = set()
for v in vlist:
    nm, t, col = v["name"], v["type"], hexc(v["color"])
    if only and t not in only.split(","):
        continue
    clear(); PARTS.clear()
    if t == "car":
        build_car(col, v.get("style", "sedan"))
    elif t == "rickshaw":
        build_rickshaw(col, hexc(TRIM.get(nm, "#ffcc00")))
    elif t == "bike":
        build_bike(col)
    elif t == "truck":
        build_truck(col, ART.get(nm, "truck_art_0.png"))
    o = finish(os.path.join(OUT, nm + ".glb"))
    pkey = v.get("style", t)
    if PREVIEW and pkey not in done_preview:
        done_preview.add(pkey)
        size = {"car": (6.5, 2.4, 0.7), "rickshaw": (5.5, 2.2, 0.9), "bike": (3.6, 1.6, 0.55), "truck": (13, 4.5, 1.8)}[t]
        preview(os.path.join(PREVIEW, pkey + ".png"), *size)
