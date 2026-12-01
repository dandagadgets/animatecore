"""Build a realistic rigged Pakistani character with Blender + MPFB (MakeHuman, CC0 assets).

Run headless:
  blender -b --python tools/make_person.py -- <config.json> <out.glb> [preview.png]

The config is one character:
  {"name": "ali", "gender": 1, "age": 0.45, "weight": 0.5, "muscle": 0.55, "height": 0.55,
   "skin": "young_asian_male", "tone": [0.78, 0.62, 0.5], "hair": "short02", "hair_tint": [0.25,0.2,0.18],
   "eyebrows": "eyebrow001", "eyes": "brown", "shoes": "shoes02",
   "kameez": [0.93,0.91,0.86], "shalwar": [0.93,0.91,0.86], "vest": null, "topi": null, "dupatta": null,
   "kameez_len": 1.0}

The body comes from MakeHuman. The shalwar kameez, waistcoat, cap and dupatta are modelled here
from the body surface so they fit every body shape and share its skin weights.
"""
import bpy, bmesh, sys, json, math, os
import numpy as np
from mathutils import Vector, kdtree

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

argv = sys.argv[sys.argv.index("--") + 1:]
CFG = json.load(open(argv[0]))
OUT = argv[1]
PREVIEW = argv[2] if len(argv) > 2 else ""
TEXDIR = os.path.join(os.path.dirname(os.path.abspath(OUT)), "tex")
os.makedirs(TEXDIR, exist_ok=True)
NAME = CFG["name"]

TORSO = {"spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r", "pelvis"}
ARMS = {"upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r"}
LEGS = {"thigh_l", "thigh_r", "calf_l", "calf_r"}

# ---------------------------------------------------------------- human
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

female = CFG.get("gender", 1) < 0.5
info = HumanService._create_default_human_info_dict()
info["phenotype"].update({k: CFG[k] for k in ["gender", "age", "weight", "muscle", "height"] if k in CFG})
info["phenotype"]["proportions"] = CFG.get("proportions", 0.6)
info["phenotype"]["race"] = {"asian": 0.3, "caucasian": 0.5, "african": 0.2}
if "race" in CFG:
    info["phenotype"]["race"] = CFG["race"]
info["rig"] = "game_engine"
info["eyes"] = "low-poly.mhclo"
info["eyebrows"] = CFG.get("eyebrows", "eyebrow001") + ".mhclo"
info["eyelashes"] = ("eyelashes02" if female else "eyelashes01") + ".mhclo"
if CFG.get("hair"):
    info["hair"] = CFG["hair"] + ".mhclo"
info["clothes"] = [CFG.get("shoes", "shoes01") + ".mhclo"]
info["skin_mhmat"] = CFG["skin"] + ".mhmat"
info["skin_material_type"] = "MAKESKIN"
info["name"] = NAME
settings = HumanService.get_default_deserialization_settings()
settings["subdiv_levels"] = 0
body = HumanService.deserialize_from_dict(info, settings)
rig = body.parent

# Bake the body shape and drop helper geometry.
bpy.context.view_layer.objects.active = body
for o in bpy.context.selected_objects:
    o.select_set(False)
body.select_set(True)
if body.data.shape_keys:
    bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
print("BODY MODS", [(m.name, m.type) for m in body.modifiers])
# Only drop the helper geometry now; the shoes' "hide the foot" masks are applied after the clothes are made
LATE_MASKS = []
for m in list(body.modifiers):
    if m.type == "ARMATURE":
        continue
    if m.type == "MASK" and "helper" not in m.name.lower():
        LATE_MASKS.append(m.name)
        continue
    bpy.ops.object.modifier_apply(modifier=m.name)

# Lower the arms (A-pose -> relaxed) and make that the rest pose, so clothes are built the way they're worn.
from mathutils import Matrix
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
pb = rig.pose.bones
for sd, sg in (("l", 1), ("r", -1)):
    bn = pb["upperarm_" + sd]
    d = (bn.tail - bn.head).normalized()
    ang = math.atan2(d.x, -d.z) - sg * math.radians(9)
    bn.matrix = Matrix.Translation(bn.head) @ Matrix.Rotation(ang, 4, "Y") @ Matrix.Translation(-bn.head) @ bn.matrix
    bpy.context.view_layer.update()
    fa = pb["lowerarm_" + sd]
    fa.matrix = Matrix.Translation(fa.head) @ Matrix.Rotation(math.radians(-10), 4, "X") @ Matrix.Translation(-fa.head) @ fa.matrix
    bpy.context.view_layer.update()
bpy.ops.object.mode_set(mode="OBJECT")
for o in [c for c in rig.children if c.type == "MESH"]:
    for m in list(o.modifiers):
        if m.type == "ARMATURE":
            with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
                bpy.ops.object.modifier_apply(modifier=m.name)
            o.modifiers.new("Armature", "ARMATURE").object = rig
            break
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
bpy.ops.pose.select_all(action="SELECT")
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode="OBJECT")

def bone_head(name):
    return rig.matrix_world @ rig.data.bones[name].head_local

Z_KNEE = bone_head("calf_l").z
Z_ANKLE = bone_head("foot_l").z
Z_HIP = bone_head("thigh_l").z
Z_WAIST = bone_head("spine_01").z + 0.03
Z_NECK = bone_head("neck_01").z
HEIGHT = bone_head("head").z

# ---------------------------------------------------------------- helpers
def dominant(obj):
    names = {g.index: g.name for g in obj.vertex_groups}
    out = []
    for v in obj.data.vertices:
        best, bw = "", 0.0
        for g in v.groups:
            if g.weight > bw and names[g.group] in rig.data.bones:
                best, bw = names[g.group], g.weight
        out.append(best)
    return out

def dup(obj, name):
    o = obj.copy()
    o.data = obj.data.copy()
    o.name = name
    bpy.context.collection.objects.link(o)
    if o.data.has_custom_normals:
        # the body's stored normals would keep its shape in the shading of the cloth
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
    return o

def keep_only(obj, keep):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep[v.index]], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()

def shrink(sel, mesh, rings):
    """Remove `rings` vertex rings from the edge of a selection."""
    sel = list(sel)
    adj = [[] for _ in mesh.vertices]
    for e in mesh.edges:
        a, b = e.vertices
        adj[a].append(b); adj[b].append(a)
    for _ in range(rings):
        sel = [s and all(sel[n] for n in adj[i]) for i, s in enumerate(sel)]
    return sel

def inflate(obj, amount_fn):
    obj.data.update()
    for v in obj.data.vertices:
        v.co = v.co + v.normal * amount_fn(v.co)

def smooth(obj, iters=2, fac=0.5):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for _ in range(iters):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=fac, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(obj.data)
    bm.free()

from mathutils.bvhtree import BVHTree
def pushout(obj, trees, gap):
    """Keep cloth at least `gap` outside the body (and shoes) so nothing pokes through."""
    for v in obj.data.vertices:
        for tr in trees:
            loc, nrm, idx, dist = tr.find_nearest(v.co)
            if loc is None:
                continue
            d = (v.co - loc).dot(nrm)
            if d < gap:
                v.co = loc + nrm * gap + (v.co - loc - nrm * d)

def smooth_groups(obj, names, iters=12, grow=7):
    """Flatten small body details (nipples) so cloth lies smoothly over them."""
    ids = [obj.vertex_groups[n].index for n in names if n in obj.vertex_groups]
    if not ids:
        return
    bm = bmesh.new(); bm.from_mesh(obj.data)
    dl = bm.verts.layers.deform.active
    sel = {v for v in bm.verts if dl and any(i in v[dl] for i in ids)}
    core = set(sel)
    ring = set(core)
    layers = []
    for _ in range(grow):
        ring = {n for v in ring for e in v.link_edges for n in e.verts} - set().union(*layers, core) if layers else {n for v in ring for e in v.link_edges for n in e.verts} - core
        layers.append(ring)
    # strong smoothing in the middle, fading out over the rings so no crease is left
    for it in range(iters):
        bmesh.ops.smooth_vert(bm, verts=list(core), factor=0.7, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        for li, lay in enumerate(layers):
            f = 0.6 * (1.0 - (li + 1) / (len(layers) + 1))
            bmesh.ops.smooth_vert(bm, verts=list(lay), factor=f, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(obj.data); bm.free()

def add_solidify(obj, t):
    m = obj.modifiers.new("solid", "SOLIDIFY")
    m.thickness = t
    m.offset = -1
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_move_to_index(modifier="solid", index=0)
    bpy.ops.object.modifier_apply(modifier="solid")

RES = CFG.get("texres", 1024)

def _cached(key, ext):
    path = os.path.join(TEXDIR, key + ext)
    if os.path.exists(path):
        return bpy.data.images.load(path, check_existing=True), path
    return None, path

def weave_tex(name, col, pattern="weave"):
    """Cotton weave texture (albedo already tinted) so clothes read as fabric up close. Shared by colour."""
    key = "cloth_%s_%02x%02x%02x" % (pattern, *[int(min(1.0, c) * 255) for c in col])
    im, path = _cached(key, ".jpg")
    if im:
        return im
    n = 256
    y, x = np.mgrid[0:n, 0:n] / n
    rng = np.random.default_rng(7)
    warp = 0.5 + 0.5 * np.sin(x * 2 * np.pi * 48)
    weft = 0.5 + 0.5 * np.sin(y * 2 * np.pi * 48)
    w = 0.95 + 0.025 * (warp * weft) + 0.015 * rng.standard_normal((n, n)).clip(-2, 2)
    if pattern == "check":
        w *= 0.8 + 0.2 * ((np.floor(x * 8) + np.floor(y * 8)) % 2)
    img = np.ones((n, n, 4), np.float32)
    for c in range(3):
        img[:, :, c] = np.clip(w * col[c], 0, 1)
    tmp = bpy.data.images.new(key + "_tmp", n, n, alpha=False)
    tmp.pixels.foreach_set(img.ravel())
    tmp.filepath_raw = path
    tmp.file_format = "JPEG"
    tmp.save()
    bpy.data.images.remove(tmp)
    return bpy.data.images.load(path, check_existing=True)

def strands_tex(col, dens=0.5):
    """Short hair strands with alpha, for beards and moustaches (several shells give depth)."""
    key = "beard_%02x%02x%02x_%d" % (*[int(min(1.0, c) * 255) for c in col], int(dens * 100))
    im, path = _cached(key, ".png")
    if im:
        return im
    n = 256
    rng = np.random.default_rng(int(dens * 100))
    a = np.zeros((n, n), np.float32)
    for _ in range(int(9000 * dens)):
        x0, y0 = rng.integers(0, n, 2)
        ln = rng.integers(2, 6)
        dx = rng.uniform(-0.4, 0.4)
        for k in range(ln):
            a[(y0 + k) % n, int(x0 + dx * k) % n] = 1.0
    a = np.clip(a, 0, 1)
    img = np.ones((n, n, 4), np.float32)
    for c in range(3):
        img[:, :, c] = col[c] * (0.7 + 0.5 * rng.random((n, n)))
    img[:, :, 3] = a
    tmp = bpy.data.images.new(key + "_tmp", n, n, alpha=True)
    tmp.pixels.foreach_set(img.ravel())
    tmp.filepath_raw = path
    tmp.file_format = "PNG"
    tmp.save()
    bpy.data.images.remove(tmp)
    return bpy.data.images.load(path, check_existing=True)

def make_mat(name, image=None, color=(1, 1, 1), rough=0.85, alpha=False, normal=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    if image is not None:
        tx = nt.nodes.new("ShaderNodeTexImage")
        tx.image = image
        nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha:
            nt.links.new(tx.outputs["Alpha"], bsdf.inputs["Alpha"])
    if normal is not None:
        nx = nt.nodes.new("ShaderNodeTexImage")
        nx.image = normal
        normal.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(nx.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return m

def tinted_copy(path, tint, name, alpha=False, res=None):
    """Darken / warm a MakeHuman texture towards a South Asian skin or hair colour. Shared by tint."""
    key = "%s_%02x%02x%02x" % (os.path.splitext(os.path.basename(path))[0], *[int(min(1.0, c) * 255) for c in tint])
    if res:
        key += "_%d" % res
    im, out = _cached(key, ".png" if alpha else ".jpg")
    if im:
        return im
    src = bpy.data.images.load(path)
    if res and src.size[0] > res:
        src.scale(res, res)
    w, h = src.size
    px = np.empty(w * h * 4, np.float32)
    src.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    for c in range(3):
        px[:, c] *= tint[c]
    tmp = bpy.data.images.new(key + "_tmp", w, h, alpha=alpha)
    tmp.pixels.foreach_set(px.ravel())
    tmp.filepath_raw = out
    tmp.file_format = "PNG" if alpha else "JPEG"
    tmp.save()
    bpy.data.images.remove(tmp)
    return bpy.data.images.load(out, check_existing=True)

def first_image(mat):
    if mat is None or not mat.use_nodes:
        return None, None
    diff, nor = None, None
    stack = [mat.node_tree]
    while stack:
        t = stack.pop()
        for n in t.nodes:
            if n.type == "TEX_IMAGE" and n.image:
                nm = n.image.name.lower()
                if "normal" in nm or "nor" in nm.split(".")[0][-4:]:
                    nor = nor or n.image
                elif diff is None:
                    diff = n.image
            if n.type == "GROUP" and n.node_tree:
                stack.append(n.node_tree)
    return diff, nor

# ---------------------------------------------------------------- body materials
skin_img, _ = first_image(body.active_material)
skin = tinted_copy(bpy.path.abspath(skin_img.filepath), CFG.get("tone", [0.8, 0.64, 0.52]), NAME + "_skin", res=RES)
body.data.materials.clear()
body.data.materials.append(make_mat(NAME + "_skin", skin, rough=0.55))

from bl_ext.user_default.mpfb.services.objectservice import ObjectService
from bl_ext.user_default.mpfb.services.assetservice import AssetService
for o in rig.children:
    if o == body or o.type != "MESH":
        continue
    for m in list(o.modifiers):
        if m.type != "ARMATURE":
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=m.name)
    d, nrm = first_image(o.active_material)
    kind = ObjectService.get_object_type(o).lower()
    print("ASSET", o.name, kind, d.name if d else None)
    if kind == "eyes":
        eye = bpy.data.images.load(AssetService.find_asset_absolute_path(CFG.get("eyes", "brown") + "_eye.png", "eyes"))
        mat = make_mat(NAME + "_eyes", eye, rough=0.12)
    elif kind in ("hair", "eyebrows", "eyelashes"):
        tint = CFG.get("hair_tint", [0.35, 0.3, 0.28])
        if kind == "eyelashes":
            tint = [0.15, 0.13, 0.12]
        im = tinted_copy(bpy.path.abspath(d.filepath), tint, NAME + "_" + kind, alpha=True, res=512 if kind != "hair" else 1024) if d else None
        mat = make_mat(NAME + "_" + kind, im, rough=0.55, alpha=True, normal=nrm if kind == "hair" else None)
    else:
        # cut the sock off: the shalwar cuff covers the ankle
        bm = bmesh.new(); bm.from_mesh(o.data)
        za = (rig.matrix_world @ rig.data.bones["foot_l"].head_local).z
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > za - 0.012], context="VERTS")
        bm.to_mesh(o.data); bm.free()
        sc = CFG.get("shoe_tint", [1.0, 1.0, 1.0])
        im = tinted_copy(bpy.path.abspath(d.filepath), sc, NAME + "_shoes", res=512) if d else None
        mat = make_mat(NAME + "_shoes", im, rough=0.5, normal=nrm)
    o.data.materials.clear()
    o.data.materials.append(mat)

# ---------------------------------------------------------------- clothes from the body surface
dom = dominant(body)
co = [body.matrix_world @ v.co for v in body.data.vertices]
nv = len(co)
_eg = body.vertex_groups.get("ears")
EARS = set(v.index for v in body.data.vertices if _eg and any(g.group == _eg.index for g in v.groups))
HEAD_TOP = max(co[i].z for i in range(nv) if dom[i] == "head")

def head_ellipse(zb):
    """Centre and half-widths of the skull (ears ignored) at a height."""
    pts = [co[i] for i in range(nv) if dom[i] == "head" and i not in EARS and abs(co[i].z - zb) < 0.012]
    hx = sum(p.x for p in pts) / len(pts); hy = sum(p.y for p in pts) / len(pts)
    return hx, hy, max(abs(p.x - hx) for p in pts), max(abs(p.y - hy) for p in pts)
loose = CFG.get("loose", 1.0)
cx = 0.0
chest = [i for i in range(nv) if dom[i] in TORSO and abs(co[i].z - (Z_NECK - 0.12)) < 0.03]
cy_chest = sum(co[i].y for i in chest) / len(chest)

# neckline: a tilted plane, lower at the front (-Y is the front in Blender)
NECK_P = Vector((0.0, cy_chest, Z_NECK - 0.005))
NECK_N = Vector((0.0, -0.5, 1.0)).normalized()
def neck_d(p):
    return (p - NECK_P).dot(NECK_N)
# cuffs: a plane across each forearm a little before the wrist
WRIST = {}
for sd in "lr":
    h = bone_head("hand_" + sd)
    dd = (h - bone_head("lowerarm_" + sd)).normalized()
    WRIST[sd] = (h - dd * 0.03, dd)
def wrist_d(p):
    sd = "l" if p.x > 0 else "r"
    pp, dd = WRIST[sd]
    return (p - pp).dot(dd)

def kameez_sel(i, slack=0.0):
    p = co[i]
    ok = dom[i] in ARMS or (dom[i] in TORSO and p.z > Z_WAIST - 0.06) or dom[i] == "neck_01" or dom[i].startswith("hand")
    return ok and neck_d(p) < slack and wrist_d(p) < slack

dg = bpy.context.evaluated_depsgraph_get()
_soft = dup(body, "collider")
_soft.modifiers.clear()
smooth_groups(_soft, ["nipple", "nippleTip"])
smooth(_soft, 8, 0.5)
BODY_BVH = BVHTree.FromPolygons([v.co.copy() for v in _soft.data.vertices], [tuple(p.vertices) for p in _soft.data.polygons])
bpy.data.objects.remove(_soft, do_unlink=True)
shoe_objs = [o for o in rig.children if o.type == "MESH" and ObjectService.get_object_type(o).lower() == "clothes"]
SHOE_BVH = [BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons]) for o in shoe_objs]

kam_sel = [kameez_sel(i, 0.025) for i in range(nv)]
kam = dup(body, NAME + "_kameez")
keep_only(kam, kam_sel)
smooth_groups(kam, ["nipple", "nippleTip"])
kam.data.update()
inflate(kam, lambda c: 0.016 + 0.012 * loose * max(0.0, min(1.0, (Z_NECK - 0.1 - c.z) / 0.25)))
for _ in range(3):
    smooth(kam, 4, 0.7)
    pushout(kam, [BODY_BVH], 0.008)

def drape(obj, z_top, z_bot, amount=0.9):
    """Loose cotton hangs from the chest: below z_top every row is at least as wide as the rows above it."""
    od = dominant(obj)
    SE, RH = 40, 0.02
    rows = {}
    pts = []
    for j, v in enumerate(obj.data.vertices):
        if od[j] not in TORSO or not (z_bot < v.co.z < z_top + 0.06):
            continue
        dx, dy = v.co.x, v.co.y - cy_chest
        a = int(((math.atan2(dy, dx) / (2 * math.pi)) % 1.0) * SE) % SE
        r = int((z_top + 0.06 - v.co.z) / RH)
        rr = math.hypot(dx, dy)
        rows.setdefault(r, [0.0] * SE)[a] = max(rows.setdefault(r, [0.0] * SE)[a], rr)
        pts.append((v, a, r, rr))
    nr = max(rows) + 1 if rows else 0
    env, run = [], [0.0] * SE
    for r in range(nr):
        cur = rows.get(r, [0.0] * SE)
        cur = [max(cur[(k - 1) % SE], cur[k], cur[(k + 1) % SE]) for k in range(SE)]
        run = [max(run[k], cur[k]) for k in range(SE)]
        env.append([(run[(k - 1) % SE] + 2 * run[k] + run[(k + 1) % SE]) / 4 for k in range(SE)])
    for v, a, r, rr in pts:
        if v.co.z > z_top or rr < 1e-4:
            continue
        t = min(1.0, (z_top - v.co.z) / 0.06)
        target = max(rr, env[r][a])
        nrr = rr + (target - rr) * amount * t
        v.co.x = v.co.x * nrr / rr
        v.co.y = cy_chest + (v.co.y - cy_chest) * nrr / rr

drape(kam, Z_NECK - 0.17, Z_WAIST - 0.08, 0.85 * loose)
smooth(kam, 3, 0.5)

def bisect(obj, p0, n, side_x=0):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    geom = [e for e in bm.verts] + [e for e in bm.edges] + [e for e in bm.faces]
    if side_x:
        fs = [f for f in bm.faces if f.calc_center_median().x * side_x > 0.05]
        geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=p0, plane_no=n, clear_outer=True)
    bm.to_mesh(obj.data)
    bm.free()

bisect(kam, NECK_P + NECK_N * 0.012, NECK_N)
for sd, sx in (("l", 1), ("r", -1)):
    bisect(kam, WRIST[sd][0] + WRIST[sd][1] * 0.004, WRIST[sd][1], sx)

# band collar: raise the neck edge
bm = bmesh.new()
bm.from_mesh(kam.data)
dl = bm.verts.layers.deform.active
neck_edges = [e for e in bm.edges if e.is_boundary and all(v.co.z > Z_NECK - 0.16 for v in e.verts)]
if neck_edges:
    ret = bmesh.ops.extrude_edge_only(bm, edges=neck_edges)
    nvs = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    for v in nvs:
        v.co.z += 0.024
        v.co.x *= 0.985
        v.co.y = cy_chest + (v.co.y - cy_chest) * 0.985
bm.to_mesh(kam.data)
bm.free()

# ---- skirt (daaman): from the waist to the knee, draping over hips and legs, side slits
band_sel = [i for i in range(nv) if (dom[i] in TORSO or dom[i] in LEGS) and dom[i] not in ARMS]
cy = sum(co[i].y for i in band_sel if abs(co[i].z - Z_HIP) < 0.04) / max(1, sum(1 for i in band_sel if abs(co[i].z - Z_HIP) < 0.04))
SECT = 48
top = Z_WAIST + 0.02
length = CFG.get("kameez_len", 1.0)
hem = Z_KNEE + 0.02 - (length - 1.0) * 0.25
ROWS = 16
env = []
running = [0.0] * SECT
kdom = dominant(kam)
ring = [0.0] * SECT
for j, v in enumerate(kam.data.vertices):
    if kdom[j] in TORSO and abs(v.co.z - top) < 0.02:
        a = int(((math.atan2(v.co.y - cy, v.co.x - cx) / (2 * math.pi)) % 1.0) * SECT) % SECT
        ring[a] = max(ring[a], math.hypot(v.co.x - cx, v.co.y - cy))
for k in range(SECT):
    if ring[k] == 0.0:
        ring[k] = max(ring[(k - 1) % SECT], ring[(k + 1) % SECT])
for r in range(ROWS + 1):
    z = top + (hem - top) * r / ROWS
    cur = [0.0] * SECT
    for i in band_sel:
        if abs(co[i].z - z) < 0.035:
            dx, dy = co[i].x - cx, co[i].y - cy
            a = int(((math.atan2(dy, dx) / (2 * math.pi)) % 1.0) * SECT) % SECT
            cur[a] = max(cur[a], math.hypot(dx, dy))
    # fill empty sectors from neighbours, then make the cloth drape (never tighter lower down)
    for k in range(SECT):
        if cur[k] == 0.0:
            cur[k] = max(cur[(k - 1) % SECT], cur[(k + 1) % SECT])
    sm = [(cur[(k - 1) % SECT] + 2 * cur[k] + cur[(k + 1) % SECT]) / 4 for k in range(SECT)]
    # cloth hangs: it may narrow slowly below the hips, but never cuts into the body
    running = [max(running[k] - 0.0035, sm[k] + 0.014) for k in range(SECT)]
    t = r / ROWS
    if r == 0:
        running = [ring[k] + 0.004 for k in range(SECT)]
    env.append([running[k] + 0.012 * t * loose for k in range(SECT)])

bm = bmesh.new()
grid = []
slit_row = int(ROWS * 0.25)
for r in range(ROWS + 1):
    z = top + (hem - top) * r / ROWS
    row = []
    for k in range(SECT + 1):
        a = 2 * math.pi * (k % SECT) / SECT
        rad = env[r][k % SECT]
        row.append(bm.verts.new((cx + math.cos(a) * rad, cy + math.sin(a) * rad, z)))
    grid.append(row)
uv_l = bm.loops.layers.uv.new("UVMap")
side_a = [0, SECT // 2]  # +x and -x sides (character's left / right) get slits
for r in range(ROWS):
    for k in range(SECT):
        f = bm.faces.new((grid[r][k], grid[r][k + 1], grid[r + 1][k + 1], grid[r + 1][k]))
        for l, (rr, kk) in zip(f.loops, ((r, k), (r, k + 1), (r + 1, k + 1), (r + 1, k))):
            l[uv_l].uv = (kk / SECT * 3.0, rr / ROWS * 1.2)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
me = bpy.data.meshes.new(NAME + "_daaman")
bm.to_mesh(me)
bm.free()
skirt = bpy.data.objects.new(NAME + "_daaman", me)
bpy.context.collection.objects.link(skirt)
skirt.parent = rig
for f in me.polygons:
    f.use_smooth = True
# outward normals
me.update()
if sum((p.center - Vector((cx, cy, p.center.z))).dot(p.normal) for p in me.polygons) < 0:
    me.flip_normals()

# weights: near the waist follow the body, lower down blend the two thighs + pelvis
kd = kdtree.KDTree(nv)
for i in band_sel:
    kd.insert(co[i], i)
kd.balance()
bw = {g.index: g.name for g in body.vertex_groups}
groups = {}
def vg(o, name):
    key = (o.name, name)
    if key not in groups:
        groups[key] = o.vertex_groups.get(name) or o.vertex_groups.new(name=name)
    return groups[key]
for v in me.vertices:
    acc = {}
    t = max(0.0, min(1.0, (top - v.co.z) / (top - hem)))
    for (p, i, d) in kd.find_n(v.co, 10):
        w = 1.0 / (d + 0.02)
        for g in body.data.vertices[i].groups:
            n = bw[g.group]
            if n in rig.data.bones:
                acc[n] = acc.get(n, 0.0) + g.weight * w
    tot = sum(acc.values()) or 1.0
    acc = {k: a / tot for k, a in acc.items()}
    # cloth hangs: lower rows follow the legs only partly
    side = "l" if v.co.x - cx > 0 else "r"
    blend = {"pelvis": 0.45 * t, "thigh_" + side: 0.25 * t}
    final = {k: a * (1.0 - 0.7 * t) for k, a in acc.items()}
    for k, a in blend.items():
        final[k] = final.get(k, 0.0) + a
    tot = sum(final.values())
    for k, a in final.items():
        if a / tot > 0.01:
            vg(skirt, k).add([v.index], a / tot, "REPLACE")
skirt.modifiers.new("Armature", "ARMATURE").object = rig

# ---- shalwar: baggy trousers with soft folds, gathered at the ankle, visible under the hem
sh_sel = [dom[i] in ("thigh_l", "thigh_r", "calf_l", "calf_r", "foot_l", "foot_r") and co[i].z < Z_KNEE + 0.16 and co[i].z > Z_ANKLE - 0.03 for i in range(nv)]
shal = dup(body, NAME + "_shalwar")
keep_only(shal, sh_sel)
smooth(shal, 3, 0.6)
for v in shal.data.vertices:
    side = "l" if v.co.x > 0 else "r"
    k = bone_head("calf_" + side)
    a = bone_head("foot_" + side)
    t = max(0.0, min(1.0, (v.co.z - a.z) / (k.z - a.z)))
    axis = a.lerp(k, t)
    if v.co.z > k.z:
        hp = bone_head("thigh_" + side)
        axis = k.lerp(hp, min(1.0, (v.co.z - k.z) / (hp.z - k.z)))
    off = Vector((v.co.x - axis.x, v.co.y - axis.y, 0))
    ang = math.atan2(off.y, off.x)
    bag = 0.006 + 0.016 * loose * min(1.0, t * 1.6) ** 0.7
    bag *= 1.0 + 0.12 * math.sin(ang * 7 + v.co.z * 23) * min(1.0, t * 2)
    if off.length > 1e-4:
        v.co += off.normalized() * bag
smooth(shal, 2, 0.4)
pushout(shal, [BODY_BVH] + SHOE_BVH, 0.006)

extras = []
# ---- beard / moustache: a thin shell of short strands over the lower face
if CFG.get("beard") or CFG.get("stache"):
    lips_g = body.vertex_groups.get("lips")
    fh = dup(body, NAME + "_facehair")
    lip_idx = [v.index for v in fh.data.vertices if lips_g and any(g.group == lips_g.index for g in v.groups)]
    fco = [v.co.copy() for v in fh.data.vertices]
    L = sum((fco[i] for i in lip_idx), Vector()) / max(1, len(lip_idx))
    lip_top = max(fco[i].z for i in lip_idx)
    lip_set = set(lip_idx)
    hv = [i for i, v in enumerate(fh.data.vertices) if dom[i] == "head"]
    hc = sum((fco[i] for i in hv), Vector()) / len(hv)
    fdom = dom  # fh is a straight copy of the (untrimmed) body
    sel = []
    for i, p in enumerate(fco):
        if i in lip_set or fdom[i] not in ("head", "neck_01"):
            sel.append(False); continue
        dz = p.z - L.z
        frontish = p.y < hc.y + 0.005
        st = 0.0 < p.z - lip_top < 0.017 and abs(p.x) < 0.03 + (p.z - lip_top) * 0.4 and p.y < L.y + 0.012
        bd = CFG.get("beard") and frontish and -0.095 < dz < 0.012 + max(0.0, abs(p.x) - 0.03) * 0.9 and abs(p.x) < 0.075 and (fdom[i] == "head" or (p.y < hc.y - 0.02 and dz > -0.12))
        sel.append(bool(st or bd))
    keep_only(fh, sel)
    fh.data.update()
    uvl = fh.data.uv_layers.active
    if uvl:
        for d in uvl.data:
            d.uv = (d.uv[0] * 40.0, d.uv[1] * 40.0)
    hcol = CFG.get("hair_tint", [0.12, 0.1, 0.09])
    shells = [(0.0012, 0.75), (0.003, 0.5), (0.005, 0.32)] if CFG.get("beard") else [(0.0012, 0.6), (0.0028, 0.4)]
    for si, (off, dens) in enumerate(shells):
        sh = dup(fh, NAME + "_facehair%d" % si)
        sh.data.update()
        for v in sh.data.vertices:
            v.co = v.co + v.normal * off
        sh.data.materials.clear()
        sh.data.materials.append(make_mat(NAME + "_facehair%d" % si, strands_tex(hcol, dens), rough=0.7, alpha=True))
    bpy.data.objects.remove(fh, do_unlink=True)

if CFG.get("pagri"):
    head_top = HEAD_TOP
    hx, hy, ex, ey = head_ellipse(head_top - 0.05)
    bm = bmesh.new()
    seg = 40
    rings = []
    hs = [head_top - 0.085, head_top - 0.055, head_top - 0.025, head_top + 0.005, head_top + 0.03, head_top + 0.042]
    hs = [head_top - 0.065, head_top - 0.04, head_top - 0.012, head_top + 0.012, head_top + 0.03, head_top + 0.04]
    rs = [1.0, 1.1, 1.14, 1.1, 0.85, 0.4]
    for h, r2 in zip(hs, rs):
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            fold = 1.0 + 0.035 * math.sin(a * 5 + h * 90)
            ring.append(bm.verts.new((hx + math.cos(a) * (ex + 0.018) * r2 * fold, hy + math.sin(a) * (ey + 0.018) * r2 * fold, h)))
        rings.append(ring)
    for rr in range(len(rings) - 1):
        for k in range(seg):
            bm.faces.new((rings[rr][k], rings[rr][(k + 1) % seg], rings[rr + 1][(k + 1) % seg], rings[rr + 1][k]))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uvl = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[uvl].uv = (math.atan2(l.vert.co.y - hy, l.vert.co.x - hx) * 2, l.vert.co.z * 20)
    me = bpy.data.meshes.new(NAME + "_pagri")
    bm.to_mesh(me); bm.free()
    pg = bpy.data.objects.new(NAME + "_pagri", me)
    bpy.context.collection.objects.link(pg)
    pg.parent = rig
    pg.vertex_groups.new(name="head").add(list(range(len(me.vertices))), 1.0, "REPLACE")
    pg.modifiers.new("Armature", "ARMATURE").object = rig
    for f in me.polygons:
        f.use_smooth = True
    extras.append((pg, CFG["pagri"], "pagri"))

body_full = dup(body, NAME + "_bodyfull")  # untrimmed copy for garments made later
# ---- hide body under the clothes (keeps a couple of rings so there are no gaps)
cover = [False] * nv
for i in range(nv):
    if kameez_sel(i) and not dom[i].startswith("hand") and dom[i] != "neck_01":
        cover[i] = True
    elif (dom[i] in LEGS or dom[i] == "pelvis") and co[i].z > Z_ANKLE + 0.05:
        cover[i] = True
    elif dom[i] in TORSO and co[i].z <= Z_WAIST:
        cover[i] = True
cover = shrink(cover, body.data, 2)
keep_only(body, [not c for c in cover])

# ---- optional waistcoat
if CFG.get("vest"):
    ua = bone_head("upperarm_l")
    # a thin layer straight over the kameez (which already fits the body), then cut to shape
    vest = dup(kam, NAME + "_vest")
    vdom = dominant(vest)
    keep_only(vest, [v.co.z > Z_WAIST - 0.06 and not (vdom[j] in ARMS and v.co.z < ua.z - 0.03) and vdom[j] not in ("hand_l", "hand_r")
                     for j, v in enumerate(vest.data.vertices)])
    smooth_groups(vest, ["nipple", "nippleTip"], iters=20, grow=9)
    vest.data.update()
    inflate(vest, lambda c: 0.007)
    zv = Z_NECK - 0.27
    bm = bmesh.new(); bm.from_mesh(vest.data)
    def cut(p0, n, clear):
        g = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(bm, geom=g, plane_co=p0, plane_no=n, clear_outer=clear)
    cut(Vector((ua.x - 0.025, 0, ua.z)), Vector((1, 0, 0)), True)           # armholes
    cut(Vector((-ua.x + 0.025, 0, ua.z)), Vector((-1, 0, 0)), True)
    cut(Vector((0, 0, Z_WAIST + 0.035)), Vector((0, 0, -1)), True)         # hem: above where the kameez skirt starts
    k = 0.42
    cut(Vector((0, 0, zv)), Vector((1, 0, -k)), False)                     # V neck edges
    cut(Vector((0, 0, zv)), Vector((-1, 0, -k)), False)
    bm.faces.ensure_lookup_table()
    # round opening for the neck (collar off), so the straps stay on the shoulders
    npts = [co[i] for i in range(nv) if dom[i] == "neck_01"]
    ncx = sum(p.x for p in npts) / len(npts); ncy = sum(p.y for p in npts) / len(npts)
    nr = sorted(math.hypot(p.x - ncx, p.y - ncy) for p in npts)[int(len(npts) * 0.9)]
    def neck_hole(c):
        return c.z > Z_NECK - 0.08 and math.hypot(c.x - ncx, c.y - ncy) < nr + 0.03
    dead = [f for f in bm.faces if (lambda c: (c.y < cy_chest - 0.04 and abs(c.x) < min((c.z - zv) * k, 0.075)) or neck_hole(c))(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(vest.data); bm.free()
    SB = BVHTree.FromPolygons([v.co.copy() for v in skirt.data.vertices], [tuple(p.vertices) for p in skirt.data.polygons])
    KB2 = BVHTree.FromPolygons([v.co.copy() for v in kam.data.vertices], [tuple(p.vertices) for p in kam.data.polygons])
    pushout(vest, [KB2, SB], 0.012)
    # a waistcoat moves with the chest and shoulders, not the arms
    for sd in "lr":
        ga = vest.vertex_groups.get("upperarm_" + sd)
        gc = vest.vertex_groups.get("clavicle_" + sd) or vest.vertex_groups.new(name="clavicle_" + sd)
        if ga:
            for v in vest.data.vertices:
                for g in v.groups:
                    if g.group == ga.index and g.weight > 0:
                        gc.add([v.index], g.weight, "ADD")
            vest.vertex_groups.remove(ga)
    extras.append((vest, CFG["vest"], "vest"))

# ---- optional topi (prayer cap)
if CFG.get("topi"):
    head_top = HEAD_TOP
    hx, hy, ex, ey = head_ellipse(head_top - 0.045)
    bm = bmesh.new()
    seg = 32
    rings = []
    for rr in range(5):
        h = head_top - 0.05 + rr * 0.016 if rr < 4 else head_top + 0.018
        r2 = 1.0 if rr < 4 else 0.9
        rings.append([bm.verts.new((hx + math.cos(2 * math.pi * k / seg) * (ex + 0.014) * r2, hy + math.sin(2 * math.pi * k / seg) * (ey + 0.014) * r2, h)) for k in range(seg)])
    for rr in range(4):
        for k in range(seg):
            bm.faces.new((rings[rr][k], rings[rr][(k + 1) % seg], rings[rr + 1][(k + 1) % seg], rings[rr + 1][k]))
    bm.faces.new(rings[4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(NAME + "_topi")
    bm.to_mesh(me); bm.free()
    topi = bpy.data.objects.new(NAME + "_topi", me)
    bpy.context.collection.objects.link(topi)
    topi.parent = rig
    topi.vertex_groups.new(name="head").add(list(range(len(me.vertices))), 1.0, "REPLACE")
    topi.modifiers.new("Armature", "ARMATURE").object = rig
    # cap must not be covered by hair
    extras.append((topi, CFG["topi"], "topi"))

# ---- optional dupatta: a shawl over the shoulders hanging down the back
def panel(name, src_objs, x0, x1, z0, z1, gap, nx=8, nz=24):
    """A cloth panel hanging down the front, laid over the given surfaces, skinned like the nearest one."""
    verts_all, faces_all = [], []
    for o in src_objs:
        base = len(verts_all)
        verts_all += [v.co.copy() for v in o.data.vertices]
        faces_all += [tuple(base + k for k in p.vertices) for p in o.data.polygons]
    tree = BVHTree.FromPolygons(verts_all, faces_all)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    grid = []
    for iz in range(nz + 1):
        z = z0 + (z1 - z0) * iz / nz
        row = []
        for ix in range(nx + 1):
            x = x0 + (x1 - x0) * ix / nx
            hit = tree.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
            p = (hit[0] + Vector((0, -gap, 0))) if hit[0] is not None else Vector((x, cy_chest - 0.15, z))
            row.append(bm.verts.new(p))
        grid.append(row)
    for iz in range(nz):
        for ix in range(nx):
            f = bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
            for l, (a, b) in zip(f.loops, ((iz, ix), (iz, ix + 1), (iz + 1, ix + 1), (iz + 1, ix))):
                l[uvl].uv = (b / nx, a / nz * 3)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    if sum(p.normal.y for p in me.polygons) > 0:
        me.flip_normals()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.parent = rig
    # weights from the closest point of the kameez
    kd2 = kdtree.KDTree(len(kam.data.vertices))
    for v in kam.data.vertices:
        kd2.insert(v.co, v.index)
    kd2.balance()
    kn = {g.index: g.name for g in kam.vertex_groups}
    for v in me.vertices:
        _, idx, _ = kd2.find(v.co)
        for g in kam.data.vertices[idx].groups:
            if kn[g.group] in rig.data.bones:
                (ob.vertex_groups.get(kn[g.group]) or ob.vertex_groups.new(name=kn[g.group])).add([v.index], g.weight, "REPLACE")
    ob.modifiers.new("Armature", "ARMATURE").object = rig
    for f in me.polygons:
        f.use_smooth = True
    return ob

if CFG.get("dupatta"):
    # worn round the neck and over the shoulders, both ends hanging down the front
    dp = dup(kam, NAME + "_dupatta")
    ua = bone_head("upperarm_l")
    keep_only(dp, [v.co.z > Z_NECK - 0.085 and abs(v.co.x) < ua.x - 0.005 for v in dp.data.vertices])
    dp.data.update()
    inflate(dp, lambda c: 0.01)
    KB = BVHTree.FromPolygons([v.co.copy() for v in kam.data.vertices], [tuple(p.vertices) for p in kam.data.polygons])
    for _ in range(3):
        smooth(dp, 4, 0.6)
        pushout(dp, [KB], 0.008)
    extras.append((dp, CFG["dupatta"], "dupatta"))
    for sx in (1, -1):
        xa, xb = sorted((sx * ua.x * 0.22, sx * ua.x * 0.78))
        tail = panel(NAME + "_dupatta_tail", [kam, skirt], xa, xb, Z_NECK - 0.06, Z_WAIST - 0.22, 0.01)
        extras.append((tail, CFG["dupatta"], "dupatta"))

# ---------------------------------------------------------------- fabric materials
kcol = CFG.get("kameez", [0.92, 0.9, 0.85])
scol = CFG.get("shalwar", kcol)
kmat = make_mat(NAME + "_kameez", weave_tex(NAME + "_kameez_tex", kcol, CFG.get("pattern", "weave")), rough=0.9)
smat = make_mat(NAME + "_shalwar", weave_tex(NAME + "_shalwar_tex", scol), rough=0.9)
for o, m in ((kam, kmat), (skirt, kmat), (shal, smat)):
    o.data.materials.clear(); o.data.materials.append(m)
for o, col, kind in extras:
    o.data.materials.clear()
    o.data.materials.append(make_mat(NAME + "_" + kind, weave_tex(NAME + "_" + kind + "_tex", col, "check" if kind == "dupatta" and CFG.get("dupatta_check") else "weave"), rough=0.85))

for o in (kam, shal) + tuple(e[0] for e in extras):
    for f in o.data.polygons:
        f.use_smooth = True
add_solidify(kam, 0.004)
add_solidify(skirt, 0.004)
add_solidify(shal, 0.004)
for o, _, kind in extras:
    if kind in ("vest", "dupatta"):
        add_solidify(o, 0.004)

bpy.data.objects.remove(body_full, do_unlink=True)
bpy.context.view_layer.objects.active = body
for mn in LATE_MASKS:
    if mn in body.modifiers:
        bpy.ops.object.modifier_apply(modifier=mn)

# ---------------------------------------------------------------- export
bpy.ops.object.select_all(action="DESELECT")
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = NAME
rig.name = NAME + "_rig"
# Godot's glTF importer makes LODs; keep triangle count sensible
tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
print("TRIS", tris, "HEIGHT", round(HEIGHT, 3))

bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
rig.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLTF_SEPARATE", export_texture_dir="tex", use_selection=True,
                          export_skins=True, export_animations=False, export_apply=False, export_yup=True,
                          export_image_format="AUTO", export_morph=False)
print("EXPORTED", OUT)

# ---------------------------------------------------------------- optional preview render
if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 48
    sc.cycles.use_denoising = True
    sc.render.resolution_x = 900
    sc.render.resolution_y = 1200
    sc.view_settings.view_transform = "AgX"
    # relaxed arms for the picture
    world = bpy.data.worlds.new("w"); sc.world = world; world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.5, 0.45, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
    bpy.context.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "AREA"))
    fill.data.energy = 120; fill.data.size = 2
    fill.location = (1.5, -2.0, 1.6)
    fill.rotation_euler = (math.radians(65), 0, math.radians(35))
    bpy.context.collection.objects.link(fill)
    floor = bpy.data.meshes.new("floor")
    floor.from_pydata([(-5, -5, 0), (5, -5, 0), (5, 5, 0), (-5, 5, 0)], [], [(0, 1, 2, 3)])
    fo = bpy.data.objects.new("floor", floor); bpy.context.collection.objects.link(fo)
    fo.data.materials.append(make_mat("floor", color=(0.35, 0.3, 0.26), rough=0.9))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 70
    bpy.context.collection.objects.link(cam)
    target = Vector((0, 0, HEIGHT * 0.55))
    cam.location = Vector((1.2, -4.6, HEIGHT * 0.62))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    # side view
    cam.location = Vector((4.6, -0.6, HEIGHT * 0.62))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = PREVIEW.replace(".png", "_side.png")
    bpy.ops.render.render(write_still=True)
    # face close-up
    cam.data.lens = 85
    ht = Vector((0, 0, HEIGHT + 0.06))
    cam.location = Vector((0.35, -1.25, HEIGHT + 0.1))
    cam.rotation_euler = (ht - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.resolution_x = 900; sc.render.resolution_y = 900
    sc.render.filepath = PREVIEW.replace(".png", "_face.png")
    bpy.ops.render.render(write_still=True)
