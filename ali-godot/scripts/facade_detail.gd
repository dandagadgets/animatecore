class_name FacadeDetail
extends RefCounted
## Real depth on the painted building fronts: concrete chajjas (sunshades) over the windows, sills, window
## frames, balconies with iron railings and AC units. They are placed exactly where the facade texture paints its
## windows (4 m bays x 3.5 m floors, see tools/export_from_web.js -> facades.json) and drawn with MultiMesh, so
## tens of thousands of pieces cost only a few draw calls.

const BAY := 4.0
const FLOOR := 3.5
const WW := 4.0 * 124.0 / 256.0

var parts := {}   # part name -> Array of [Transform3D, Color]
var game_W
var lamps := {}   # 4 m grid cell -> lamp positions (keep balconies and AC units clear of lamp posts)

var road_segs: Array = []

func _road_near(x: float, z: float, r: float) -> bool:
	var p := Vector2(x, z)
	for sg in road_segs:
		var a := Vector2(sg[0], sg[1])
		var ab := Vector2(sg[2], sg[3]) - a
		var t := clampf((p - a).dot(ab) / maxf(ab.length_squared(), 0.0001), 0.0, 1.0)
		if p.distance_to(a + ab * t) < r:
			return true
	return false

func _near_lamp(p: Vector3) -> bool:
	var cx := floori(p.x / 4.0)
	var cz := floori(p.z / 4.0)
	for dx in [-1, 0, 1]:
		for dz in [-1, 0, 1]:
			for l in lamps.get(Vector2i(cx + dx, cz + dz), []):
				if Vector2(p.x - l.x, p.z - l.y).length() < 1.8:
					return true
	return false

## Pieces are grouped per part and per 100 m chunk, so off-screen and distant chunks are culled.
func _add(part: String, t: Transform3D, c: Color = Color.WHITE) -> void:
	var key := "%s|%d|%d" % [part, floori(t.origin.x / 100.0), floori(t.origin.z / 100.0)]
	if not parts.has(key):
		parts[key] = []
	parts[key].append([t, c])

func build(parent: Node3D, quality: int, world = null) -> void:
	game_W = world
	var d = U.load_json("res://assets/data/facades.json")
	if d == null:
		return
	var cells: Dictionary = d["cells"]
	var wd = U.load_json("res://assets/data/world.json")
	if wd != null:
		road_segs = wd["roadSegs"]
		for l in wd["lamps"]:
			var k := Vector2i(floori(float(l[0]) / 4.0), floori(float(l[1]) / 4.0))
			if not lamps.has(k):
				lamps[k] = []
			lamps[k].append(Vector2(l[0], l[1]))
	for f in d["facades"]:
		var cx: float = f[0]; var y: float = f[1]; var cz: float = f[2]
		var w: float = f[3]; var h: float = f[4]; var dd: float = f[5]; var ry: float = f[6]; var off: float = f[7]
		if ry != 0.0 or h < 5.0:
			continue
		# walls: origin corner, direction the texture runs along, outward normal, length
		var faces := [
			[Vector3(cx + w / 2, 0, cz + dd / 2), Vector3(0, 0, -1), Vector3(1, 0, 0), dd],
			[Vector3(cx - w / 2, 0, cz - dd / 2), Vector3(0, 0, 1), Vector3(-1, 0, 0), dd],
			[Vector3(cx - w / 2, 0, cz + dd / 2), Vector3(1, 0, 0), Vector3(0, 0, 1), w],
			[Vector3(cx + w / 2, 0, cz - dd / 2), Vector3(-1, 0, 0), Vector3(0, 0, -1), w],
		]
		for F in faces:
			_wall(F[0], F[1], F[2], F[3], y, h, off, cells, quality)
	var mats := {}
	var total := 0
	for key in parts:
		var part: String = key.split("|")[0]
		if not mats.has(part):
			mats[part] = _material(part)
		_emit(parent, part, parts[key], mats[part])
		total += parts[key].size()
	print("FACADE pieces ", total, " in ", parts.size(), " chunks")

func _wall(o: Vector3, u: Vector3, n: Vector3, length: float, y: float, h: float, off: float, cells: Dictionary, quality: int) -> void:
	# a box lying on the wall: s along, out from the wall, base height, size (along, height, out)
	var basis_for := func(sz: Vector3) -> Basis:
		return Basis(u * sz.x, Vector3(0, sz.y, 0), n * sz.z)
	var mid := o + u * (length / 2.0) + n * 6.0
	var road_facing := _road_near(mid.x, mid.z, 7.5)
	var s0 := (ceilf(off * 4.0) / 4.0 - off) * 16.0
	var sb := s0 - BAY
	while sb < length:
		var sc := sb + BAY / 2.0
		sb += BAY
		if sc - 1.3 < 0.3 or sc + 1.3 > length - 0.3:
			continue
		var bx := int(floorf(fposmod(sc / 16.0 + off, 1.0) * 4.0)) % 4
		var y0 := 0.0
		while y0 + FLOOR <= h - 0.3:
			var vmid := fposmod((y0 + FLOOR / 2.0) / 14.0, 1.0)
			var fy := int(floorf((1.0 - vmid) * 4.0)) % 4
			var key := str(fy * 4 + bx)
			var top := y + y0 + FLOOR
			y0 += FLOOR
			if not cells.has(key):
				continue
			var c: Dictionary = cells[key]
			if _near_lamp(o + u * sc + n * 0.6):
				continue
			var put := func(part: String, s: float, out: float, base: float, sz: Vector3, col: Color = Color.WHITE) -> void:
				var p := o + u * s + n * (out + sz.z / 2.0) + Vector3(0, base + sz.y / 2.0, 0)
				_add(part, Transform3D(basis_for.call(sz), p), col)
			var ground := top - y < FLOOR + 0.1
			if ground and (not bool(c["door"]) or road_facing):
				continue   # ground floor facing a road: shop shutters and street props live there
			if float(c["kind"]) < 0.1:
				put.call("ac", sc - 0.04, 0.0, top - FLOOR * 0.62 - 0.27, Vector3(0.86, 0.55, 0.55))
				continue
			var door: bool = c["door"]
			var wy0 := top - FLOOR * (196.0 + (26.0 if door else 0.0)) / 256.0
			var wy1 := top - FLOOR * 46.0 / 256.0
			put.call("chajja", sc, 0.0, top - FLOOR * 42.0 / 256.0, Vector3(WW + 0.55, 0.09, 0.55))
			if door:
				var dep := 0.45 if ground else 0.95   # ground floor: a shallow French-balcony ledge
				put.call("slab", sc, 0.0, wy0 - 0.12, Vector3(WW + 0.3, 0.12, dep))
				if ground:   # a ground-floor ledge is something you bump into
					var lc: Vector3 = o + u * sc + n * (dep / 2.0)
					var hx: float = absf(u.x) * (WW + 0.3) / 2.0 + absf(n.x) * dep / 2.0
					var hz: float = absf(u.z) * (WW + 0.3) / 2.0 + absf(n.z) * dep / 2.0
					game_W.add(["b", lc.x - hx, lc.x + hx, lc.z - hz, lc.z + hz, "rail"])
				put.call("railing", sc, dep - 0.06, wy0, Vector3(WW + 0.22, 0.95, 0.03))
				for sd in [-1.0, 1.0]:
					put.call("railing", sc + sd * (WW + 0.2) / 2.0, 0.02, wy0, Vector3(0.03, 0.95, dep - 0.06))
				put.call("rail", sc, dep - 0.08, wy0 + 0.95, Vector3(WW + 0.26, 0.05, 0.07))
			else:
				put.call("sill", sc, 0.0, wy0 - 0.07, Vector3(WW + 0.25, 0.07, 0.15))
			if quality >= 1:
				var fc := Color.html(str(c.get("fc", "#ffffff")))
				for sd in [-1.0, 1.0]:
					put.call("frame", sc + sd * (WW / 2.0 + 0.02), 0.0, wy0, Vector3(0.1, wy1 - wy0, 0.07), fc)
				if not bool(c["arched"]):
					put.call("frame", sc, 0.0, wy1 - 0.02, Vector3(WW + 0.24, 0.12, 0.07), fc)

func _material(part: String) -> Material:
	var m := StandardMaterial3D.new()
	m.roughness = 0.85
	match part:
		"chajja", "slab", "sill":
			m.albedo_color = Color("e9e3d6")
			m.albedo_texture = load("res://assets/textures/photo/plain_diff.jpg")
			m.normal_enabled = true
			m.normal_texture = load("res://assets/textures/photo/plain_nor.jpg")
			m.uv1_triplanar = true
			m.uv1_scale = Vector3(0.5, 0.5, 0.5)
		"frame":
			m.vertex_color_use_as_albedo = true
			m.roughness = 0.6
		"railing":
			# wrought-iron bars: a cut-out texture on a thin panel
			var img := Image.create(64, 64, false, Image.FORMAT_RGBA8)
			img.fill(Color(0, 0, 0, 0))
			for x in 64:
				for y in 64:
					var bar := (x % 8) < 2
					var band := y < 3 or (y > 30 and y < 33)
					var curl := absf(Vector2(fposmod(float(x), 16.0) - 8.0, float(y) - 18.0).length() - 5.0) < 1.2
					if bar or band or curl:
						img.set_pixel(x, y, Color(0.12, 0.12, 0.13, 1))
			img.generate_mipmaps()
			m.albedo_texture = ImageTexture.create_from_image(img)
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
			m.alpha_scissor_threshold = 0.5
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
			m.uv1_triplanar = true
			m.uv1_scale = Vector3(1.0, 1.05, 1.0)
			m.metallic = 0.6
			m.roughness = 0.5
		"rail":
			m.albedo_color = Color("202022")
			m.metallic = 0.6
			m.roughness = 0.5
		"ac":
			m.albedo_color = Color("dcdcd6")
			m.roughness = 0.5
	return m

func _emit(parent: Node3D, part: String, items: Array, mat: Material) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = part == "frame"
	var bm := BoxMesh.new()
	bm.size = Vector3.ONE
	mm.mesh = bm
	mm.instance_count = items.size()
	for i in items.size():
		mm.set_instance_transform(i, items[i][0])
		if mm.use_colors:
			mm.set_instance_color(i, items[i][1])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if part in ["chajja", "slab", "ac", "railing"] else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = 320.0
	mi.visibility_range_end_margin = 20.0
	mi.name = "facade_" + part
	parent.add_child(mi)
