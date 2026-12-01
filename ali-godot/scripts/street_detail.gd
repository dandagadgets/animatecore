class_name StreetDetail
extends RefCounted
## Lived-in streets: clutter props (MultiMesh), parked bike rows, wall grime/posters/chalking and road damage (decals).

var W: WorldData
var root: Node3D
var rng := RandomNumberGenerator.new()
var props := {}          # name -> {mesh, xforms[]}
var decals: Array = []
var tex := {}
var road_x: Array = []
var road_z: Array = []
var weather: Weather
const WALL_TAGS := {"b": true, "house": true, "wall": true, "fort": true, "mosque": true, "gate": true, "mosque2": true}

func build(parent: Node3D, w: WorldData, wea: Weather, models_json: Dictionary) -> void:
	W = w
	weather = wea
	rng.seed = 1947
	root = Node3D.new()
	root.name = "StreetDetail"
	parent.add_child(root)
	for nd in W.data["nodes"]:
		if not road_x.has(float(nd["x"])):
			road_x.append(float(nd["x"]))
		if not road_z.has(float(nd["z"])):
			road_z.append(float(nd["z"]))
	for n in ["base_grime", "grime_a", "grime_b", "streaks", "paan", "cracks", "cracks_n", "oil", "pothole", "pothole_n", "puddle", "puddle_orm", "manhole", "manhole_n", "skid",
			"poster_0", "poster_1", "poster_2", "poster_3", "poster_4", "chalk_0", "chalk_1", "chalk_2", "chalk_3", "chalk_4"]:
		tex[n] = load("res://assets/textures/decals/%s.png" % n)
	_make_prop_meshes()
	_place_along_streets()
	_place_lanes()
	_place_road_damage()
	_flush_props()
	_bike_rows(models_json)

# ---------------- prop meshes ----------------
func _add(st: SurfaceTool, mesh: PrimitiveMesh, xf: Transform3D, col: Color) -> void:
	var arr := mesh.get_mesh_arrays()
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var nr: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var nb := xf.basis.inverse().transposed()
	for i in idx:
		st.set_color(col)
		st.set_normal((nb * nr[i]).normalized())
		st.add_vertex(xf * v[i])

func _box(st: SurfaceTool, c: Vector3, s: Vector3, col: Color, ry: float = 0.0, rx: float = 0.0) -> void:
	var m := BoxMesh.new()
	m.size = s
	_add(st, m, Transform3D(Basis.from_euler(Vector3(rx, ry, 0)), c), col)

func _cyl(st: SurfaceTool, c: Vector3, rt: float, rb: float, h: float, col: Color, seg: int = 10, rz: float = 0.0) -> void:
	var m := CylinderMesh.new()
	m.top_radius = rt; m.bottom_radius = rb; m.height = h; m.radial_segments = seg; m.rings = 1
	_add(st, m, Transform3D(Basis.from_euler(Vector3(0, 0, rz)), c), col)

func _sph(st: SurfaceTool, c: Vector3, r: float, col: Color, sy: float = 1.0) -> void:
	var m := SphereMesh.new()
	m.radius = r; m.height = r * 2.0; m.radial_segments = 8; m.rings = 5
	_add(st, m, Transform3D(Basis.from_scale(Vector3(1, sy, 1)), c), col)

func _new_prop(name: String, fill: Callable, rough: float = 0.8, metal: float = 0.0) -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	fill.call(st)
	var mesh := st.commit()
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.roughness = rough
	mat.metallic = metal
	mesh.surface_set_material(0, mat)
	props[name] = {"mesh": mesh, "xf": []}

func _make_prop_meshes() -> void:
	_new_prop("chair", _p_chair, 0.45)
	_new_prop("crates", _p_crates)
	_new_prop("cylinder", _p_cylinder, 0.45, 0.2)
	_new_prop("trash", _p_trash, 0.9)
	_new_prop("cooler", _p_cooler, 0.3, 0.7)
	_new_prop("generator", _p_generator, 0.6)
	_new_prop("drum", _p_drum, 0.5)
	_new_prop("bricks", _p_bricks, 0.95)
	_new_prop("cart", _p_cart, 0.8)
	_new_prop("ac", _p_ac, 0.6)
	_new_prop("meter", _p_meter, 0.5, 0.3)
	_new_prop("pots", _p_pots, 0.85)
	_new_prop("tyres", _p_tyres, 0.9)

func _p_chair(st: SurfaceTool) -> void:
	var w := Color("f2f2ee")
	_box(st, Vector3(0, 0.45, 0), Vector3(0.46, 0.04, 0.44), w)
	_box(st, Vector3(0, 0.72, -0.2), Vector3(0.46, 0.5, 0.04), w, 0.0, -0.12)
	for p in [Vector2(-0.2, -0.19), Vector2(0.2, -0.19), Vector2(-0.2, 0.19), Vector2(0.2, 0.19)]:
		_box(st, Vector3(p.x, 0.22, p.y), Vector3(0.04, 0.45, 0.04), w)

func _p_crates(st: SurfaceTool) -> void:
	for i in 3:
		var c := Color("8a5a2b").lerp(Color("b07a3c"), rng.randf())
		_box(st, Vector3(rng.randf_range(-0.05, 0.05), 0.18 + i * 0.36, 0), Vector3(0.55, 0.34, 0.4), c, rng.randf_range(-0.2, 0.2))
		_box(st, Vector3(0, 0.18 + i * 0.36, 0.205), Vector3(0.5, 0.06, 0.01), c.darkened(0.3))

func _p_cylinder(st: SurfaceTool) -> void:
	_cyl(st, Vector3(0, 0.36, 0), 0.15, 0.15, 0.62, Color("2e7d32"))
	_sph(st, Vector3(0, 0.67, 0), 0.15, Color("2e7d32"), 0.5)
	_cyl(st, Vector3(0, 0.78, 0), 0.03, 0.03, 0.12, Color("b0b0b0"))

func _p_trash(st: SurfaceTool) -> void:
	var cols := [Color("1d1d1d"), Color("2b59c3"), Color("eeeeee"), Color("3e3e3e"), Color("7a6a50")]
	for i in 7:
		_sph(st, Vector3(rng.randf_range(-0.6, 0.6), 0.2, rng.randf_range(-0.45, 0.45)), rng.randf_range(0.2, 0.36), cols[i % 5], 0.8)
	var lit := [Color("f0f0f0"), Color("d84315"), Color("fdd835")]
	for i in 10:
		_box(st, Vector3(rng.randf_range(-1.1, 1.1), 0.02, rng.randf_range(-0.8, 0.8)), Vector3(0.18, 0.02, 0.14), lit[i % 3], rng.randf() * 3.0)

func _p_cooler(st: SurfaceTool) -> void:
	_box(st, Vector3(0, 0.35, 0), Vector3(0.5, 0.7, 0.5), Color("8d6e63"))
	_cyl(st, Vector3(0, 0.98, 0), 0.26, 0.26, 0.56, Color("c8ccd0"), 14)
	_cyl(st, Vector3(0, 1.28, 0), 0.24, 0.27, 0.05, Color("9aa0a6"), 14)
	_box(st, Vector3(0, 0.82, 0.29), Vector3(0.05, 0.05, 0.1), Color("d8d8d8"))
	_cyl(st, Vector3(0.18, 0.74, 0.18), 0.04, 0.035, 0.09, Color("d0d0d0"), 8)

func _p_generator(st: SurfaceTool) -> void:
	_box(st, Vector3(0, 0.32, 0), Vector3(0.8, 0.5, 0.55), Color("f2b705"))
	_box(st, Vector3(0, 0.32, 0.28), Vector3(0.5, 0.3, 0.02), Color("2b2b2b"))
	_box(st, Vector3(0, 0.05, 0), Vector3(0.86, 0.1, 0.6), Color("333333"))
	_cyl(st, Vector3(0.3, 0.62, -0.15), 0.04, 0.04, 0.18, Color("555555"), 6)

func _p_drum(st: SurfaceTool) -> void:
	_cyl(st, Vector3(0, 0.45, 0), 0.29, 0.29, 0.9, Color("1e5fb8"), 12)
	_cyl(st, Vector3(0, 0.3, 0), 0.3, 0.3, 0.04, Color("174a8f"), 12)
	_cyl(st, Vector3(0, 0.62, 0), 0.3, 0.3, 0.04, Color("174a8f"), 12)

func _p_bricks(st: SurfaceTool) -> void:
	for i in 4:
		for j in 3:
			_box(st, Vector3(-0.35 + j * 0.24, 0.05 + i * 0.09, rng.randf_range(-0.03, 0.03)), Vector3(0.22, 0.08, 0.5), Color("a5532f").lerp(Color("c06a40"), rng.randf()), rng.randf_range(-0.05, 0.05))

func _p_cart(st: SurfaceTool) -> void:
	_box(st, Vector3(0, 0.75, 0), Vector3(1.2, 0.08, 2.0), Color("7a4f2a"))
	_box(st, Vector3(0.62, 0.85, 0), Vector3(0.04, 0.2, 2.0), Color("6b4325"))
	_box(st, Vector3(-0.62, 0.85, 0), Vector3(0.04, 0.2, 2.0), Color("6b4325"))
	for sd in [-1.0, 1.0]:
		_cyl(st, Vector3(sd * 0.66, 0.35, -0.3), 0.35, 0.35, 0.06, Color("2a2a2a"), 14, PI / 2)
	_box(st, Vector3(0.3, 0.68, 1.3), Vector3(0.05, 0.05, 0.8), Color("6b4325"), 0.0, 0.3)
	_box(st, Vector3(-0.3, 0.68, 1.3), Vector3(0.05, 0.05, 0.8), Color("6b4325"), 0.0, 0.3)
	var fc: Color = [Color("ff9800"), Color("e53935"), Color("fdd835"), Color("8bc34a")][rng.randi() % 4]
	for i in 14:
		_sph(st, Vector3(rng.randf_range(-0.45, 0.45), 0.92, rng.randf_range(-0.8, 0.8)), 0.13, fc)

func _p_ac(st: SurfaceTool) -> void:
	_box(st, Vector3(0, 0, 0), Vector3(0.8, 0.55, 0.3), Color("e8e8e4"))
	var fan := CylinderMesh.new()
	fan.top_radius = 0.2; fan.bottom_radius = 0.2; fan.height = 0.02; fan.radial_segments = 14
	_add(st, fan, Transform3D(Basis.from_euler(Vector3(PI / 2, 0, 0)), Vector3(0.1, 0, 0.16)), Color("444444"))
	_box(st, Vector3(0, -0.3, 0), Vector3(0.7, 0.04, 0.25), Color("9e9e9e"))

func _p_meter(st: SurfaceTool) -> void:
	_box(st, Vector3(0, 0, 0), Vector3(0.36, 0.5, 0.16), Color("8a9096"))
	_box(st, Vector3(0, 0.05, 0.085), Vector3(0.2, 0.14, 0.01), Color("dfe6ea"))
	_box(st, Vector3(0, -0.6, 0.0), Vector3(0.04, 0.7, 0.04), Color("222222"))

func _p_pots(st: SurfaceTool) -> void:
	for i in 3:
		var x := -0.5 + i * 0.5
		_cyl(st, Vector3(x, 0.18, 0), 0.18, 0.13, 0.36, Color("b5603e"), 10)
		_sph(st, Vector3(x, 0.5, 0), 0.24, Color("3f7a2c").lerp(Color("6a9a45"), rng.randf()), 0.9)

func _p_tyres(st: SurfaceTool) -> void:
	for i in 4:
		_cyl(st, Vector3(rng.randf_range(-0.04, 0.04), 0.1 + i * 0.2, 0), 0.32, 0.32, 0.18, Color("1b1b1b"), 14)

func _put(name: String, x: float, z: float, y: float = 0.0, yaw: float = 0.0, s: float = 1.0) -> void:
	props[name]["xf"].append(Transform3D(Basis.from_euler(Vector3(0, yaw, 0)).scaled(Vector3(s, s, s)), Vector3(x, y, z)))
	if PROP_FOOT.has(name) and y < 0.5:   # props standing on the ground are solid
		W.add_circle(x, z, PROP_FOOT[name] * s * 0.42, "prop")

const PROP_FOOT := {"chair": 0.75, "crates": 0.9, "cylinder": 0.55, "trash": 0.7, "cooler": 0.75, "generator": 1.0, "drum": 0.75,
	"bricks": 1.0, "cart": 1.6, "pots": 0.9, "tyres": 0.9}

## Dark soft blobs on the pavement under each prop (contact shadows), all in one MultiMesh.
func _prop_shadows() -> void:
	var xs: Array = []
	for name in props:
		if not PROP_FOOT.has(name):
			continue
		for t in props[name]["xf"]:
			var tr: Transform3D = t
			var f: float = PROP_FOOT[name] * tr.basis.get_scale().x
			xs.append(Transform3D(Basis(tr.basis.get_rotation_quaternion()).scaled(Vector3(f, 1, f)), tr.origin + Vector3(0, 0.012, 0)))
	if xs.is_empty():
		return
	var img := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	for y in 64:
		for x in 64:
			var d := Vector2(x - 31.5, y - 31.5).length() / 32.0
			img.set_pixel(x, y, Color(0, 0, 0, pow(clampf(1.0 - d, 0.0, 1.0), 1.5) * 0.75))
	img.generate_mipmaps()
	var m := StandardMaterial3D.new()
	m.albedo_texture = ImageTexture.create_from_image(img)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.disable_receive_shadows = true
	var pm := PlaneMesh.new()
	pm.size = Vector2.ONE
	pm.material = m
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = pm
	mm.instance_count = xs.size()
	for i in xs.size():
		mm.set_instance_transform(i, xs[i])
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mmi.visibility_range_end = 120.0
	root.add_child(mmi)

func _flush_props() -> void:
	_prop_shadows()
	for name in props:
		var p: Dictionary = props[name]
		var list: Array = p["xf"]
		if list.is_empty():
			continue
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = p["mesh"]
		mm.instance_count = list.size()
		for i in list.size():
			mm.set_instance_transform(i, list[i])
		var mmi := MultiMeshInstance3D.new()
		mmi.multimesh = mm
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		mmi.visibility_range_end = 160.0
		root.add_child(mmi)

# ---------------- decals ----------------
func _decal(albedo: String, pos: Vector3, basis: Basis, size: Vector3, normal: String = "", mix: float = 1.0, orm: String = "") -> Decal:
	var d := Decal.new()
	d.texture_albedo = tex[albedo]
	if normal != "":
		d.texture_normal = tex[normal]
	if orm != "":
		d.texture_orm = tex[orm]
	d.size = size
	d.albedo_mix = mix
	d.transform = Transform3D(basis, pos)
	d.distance_fade_enabled = true
	d.distance_fade_begin = 55.0
	d.distance_fade_length = 20.0
	d.cull_mask = 1
	d.upper_fade = 0.15
	d.lower_fade = 0.15
	root.add_child(d)
	decals.append(d)
	return d

## Decal flat on a wall whose outward normal is n (horizontal), centred at p.
func _wall_decal(albedo: String, p: Vector3, n: Vector3, w: float, h: float, normal: String = "", mix: float = 1.0) -> void:
	var x := Vector3.UP.cross(n)
	_decal(albedo, p + n * 0.05, Basis(x, n, -Vector3.UP), Vector3(w, 0.7, h), normal, mix)

func _ground_decal(albedo: String, x: float, z: float, s: float, normal: String = "", mix: float = 1.0, orm: String = "") -> Decal:
	return _decal(albedo, Vector3(x, 0.05, z), Basis.from_euler(Vector3(0, rng.randf() * TAU, 0)), Vector3(s, 0.8, s), normal, mix, orm)

## Walk outwards from (x,z) along n until we touch a wall collider. Returns the wall point or null.
func _find_wall(x: float, z: float, n: Vector2, maxd: float):
	var d := 0.0
	while d < maxd:
		var px := x + n.x * d
		var pz := z + n.y * d
		var k := floori(px / WorldData.CELL) * 10007 + floori(pz / WorldData.CELL)
		if W.grid.has(k):
			for i in W.grid[k]:
				var c: Array = W.cols[i]
				if c[0] == "b" and WALL_TAGS.has(c[5]) and px > c[1] and px < c[2] and pz > c[3] and pz < c[4]:
					return Vector2(px - n.x * 0.02, pz - n.y * 0.02)
		d += 0.25
	return null

func _wall_dressing(wx: float, wz: float, n: Vector3, rich: bool) -> void:
	var r := rng.randf()
	var p := Vector3(wx, 0, wz)
	# continuous dirty band at the bottom of the wall
	_wall_decal("base_grime", p + Vector3(0, 0.55, 0), n, rng.randf_range(4.5, 6.5), rng.randf_range(0.9, 1.2), "", 0.35)
	if r < 0.42:
		pass  # plain clean plaster (no blotchy stains)
	elif r < 0.6:
		_wall_decal("poster_%d" % rng.randi_range(0, 4), p + Vector3(0, rng.randf_range(1.5, 2.3), 0), n, 0.75, 1.0)
		if rng.randf() < 0.6:
			_wall_decal("poster_%d" % rng.randi_range(0, 4), p + Vector3(0.0, rng.randf_range(1.5, 2.3), 0) - Vector3.UP.cross(n) * 0.8, n, 0.75, 1.0)
	elif r < 0.7:
		_wall_decal("chalk_%d" % rng.randi_range(0, 4), p + Vector3(0, rng.randf_range(2.0, 3.0), 0), n, 3.6, 0.9)
	elif r < 0.78:
		_wall_decal("paan", p + Vector3(0, rng.randf_range(0.5, 1.1), 0), n, 0.8, 0.8)
	elif r < 0.86:
		_wall_decal("cracks", p + Vector3(0, rng.randf_range(1.0, 4.0), 0), n, 2.0, 2.0, "cracks_n")
	if rng.randf() < (0.35 if rich else 0.2):
		_put("ac", wx + n.x * 0.16, wz + n.z * 0.16, rng.randf_range(3.2, 5.0), atan2(n.x, n.z))
	if rng.randf() < 0.18:
		_put("meter", wx + n.x * 0.09, wz + n.z * 0.09, 1.7, atan2(n.x, n.z))

func _place_along_streets() -> void:
	for s in W.data["roadSegs"]:
		var x0: float = s[0]
		var z0: float = s[1]
		var x1: float = s[2]
		var z1: float = s[3]
		var vertical := absf(x0 - x1) < 0.01
		var n := Vector2.ZERO
		if vertical:
			var rx: float = road_x.reduce(func(a, b): return b if absf(b - x0) < absf(a - x0) else a)
			n = Vector2(signf(x0 - rx), 0)
		else:
			var rz: float = road_z.reduce(func(a, b): return b if absf(b - z0) < absf(a - z0) else a)
			n = Vector2(0, signf(z0 - rz))
		var L := U.dist(x0, z0, x1, z1)
		var t := rng.randf_range(0.0, 4.0)
		while t < L:
			var px := lerpf(x0, x1, t / L)
			var pz := lerpf(z0, z1, t / L)
			var wall = _find_wall(px, pz, n, 4.0)
			if wall != null:
				_wall_dressing(wall.x, wall.y, Vector3(-n.x, 0, -n.y), true)
				var r := rng.randf()
				var qx: float = wall.x - n.x * 0.55
				var qz: float = wall.y - n.y * 0.55
				var face := atan2(-n.x, -n.y)
				if r < 0.1:
					_put("chair", qx, qz, 0.12, face + rng.randf_range(-0.6, 0.6))
					if rng.randf() < 0.5:
						_put("chair", qx + n.y * 0.6, qz + n.x * 0.6, 0.12, face + rng.randf_range(-0.6, 0.6))
				elif r < 0.17:
					_put("crates", qx, qz, 0.12, face)
				elif r < 0.22:
					_put("cylinder", qx, qz, 0.12, rng.randf() * 3.0)
				elif r < 0.27:
					_put("crates", qx, qz, 0.12, face)  # no loose generators sitting in the walkway
				elif r < 0.31:
					_put("cooler", qx, qz, 0.12, face)
				elif r < 0.35:
					_put("drum", qx, qz, 0.12)
				elif r < 0.39:
					_put("pots", qx, qz, 0.12, face + PI / 2)
				elif r < 0.42:
					_put("tyres", qx, qz, 0.12)
				elif r < 0.46:
					_put("trash", wall.x - n.x * 1.1, wall.y - n.y * 1.1, 0.12, rng.randf() * 3.0)
				elif r < 0.49:
					_put("bricks", qx, qz, 0.12, face + PI / 2)
			t += rng.randf_range(3.0, 6.5)

func _place_lanes() -> void:
	var road_keys := {}
	for s in W.data["roadSegs"]:
		road_keys[str(s)] = true
	for s in W.data["walkSegs"]:
		if road_keys.has(str(s)):
			continue
		var x0: float = s[0]
		var z0: float = s[1]
		var x1: float = s[2]
		var z1: float = s[3]
		var L := U.dist(x0, z0, x1, z1)
		var dir := Vector2(x1 - x0, z1 - z0) / L
		var t := rng.randf_range(0.0, 3.0)
		while t < L:
			var px := lerpf(x0, x1, t / L)
			var pz := lerpf(z0, z1, t / L)
			for sd in [-1.0, 1.0]:
				var n: Vector2 = Vector2(-dir.y, dir.x) * sd
				var wall = _find_wall(px, pz, n, 6.0)
				if wall != null and rng.randf() < 0.55:
					_wall_dressing(wall.x, wall.y, Vector3(-n.x, 0, -n.y), false)
					if rng.randf() < 0.16:
						_put(U.pick(["crates", "cylinder", "drum", "pots", "chair", "trash"]), wall.x - n.x * 0.5, wall.y - n.y * 0.5, 0.05, atan2(-n.x, -n.y))
			if rng.randf() < 0.12:
				var pd := _ground_decal("puddle", px + rng.randf_range(-1.5, 1.5), pz + rng.randf_range(-1.5, 1.5), rng.randf_range(1.6, 3.0), "", 0.55, "puddle_orm")
				weather.add_puddle(pd)
			t += rng.randf_range(3.5, 7.0)

func _place_road_damage() -> void:
	var nodes: Array = W.data["nodes"]
	var seen := {}
	for i in nodes.size():
		for o in nodes[i]["out"]:
			var j := int(o)
			var key := "%d-%d" % [mini(i, j), maxi(i, j)]
			if seen.has(key):
				continue
			seen[key] = true
			var A: Dictionary = nodes[i]
			var B: Dictionary = nodes[j]
			var L := U.dist(A["x"], A["z"], B["x"], B["z"])
			var dx: float = (B["x"] - A["x"]) / L
			var dz: float = (B["z"] - A["z"]) / L
			var t := rng.randf_range(8.0, 16.0)
			while t < L - 8.0:
				var off := rng.randf_range(-4.5, 4.5)
				var px: float = A["x"] + dx * t - dz * off
				var pz: float = A["z"] + dz * t + dx * off
				if not (pz > 178.0 and pz < 192.0):
					var r := rng.randf()
					if r < 0.3:
						_ground_decal("oil", px, pz, rng.randf_range(1.2, 2.6), "", 0.85)
					elif r < 0.45:
						_ground_decal("pothole", px, pz, rng.randf_range(1.0, 1.8), "pothole_n", 0.95)
					elif r < 0.62:
						_ground_decal("cracks", px, pz, rng.randf_range(2.0, 3.5), "cracks_n", 0.9)
					elif r < 0.7:
						_ground_decal("manhole", A["x"] + dx * t, A["z"] + dz * t, 0.9, "manhole_n", 1.0)
					elif r < 0.78:
						_ground_decal("skid", px, pz, rng.randf_range(3.0, 5.0), "", 0.7)
					if rng.randf() < 0.3:
						var pd := _ground_decal("puddle", A["x"] + dx * t + dz * 5.2, A["z"] + dz * t - dx * 5.2, rng.randf_range(1.5, 3.2), "", 0.55, "puddle_orm")
						weather.add_puddle(pd)
				t += rng.randf_range(10.0, 22.0)

# ---------------- parked bike rows outside shops ----------------
func _bike_rows(models_json: Dictionary) -> void:
	var bike_names: Array = []
	for v in models_json["vehicles"]:
		if v["type"] == "bike":
			bike_names.append(v["name"])
	var per_variant := {}
	for n in bike_names:
		per_variant[n] = []
	for s in W.data["roadSegs"]:
		if rng.randf() > 0.35:
			continue
		var x0: float = s[0]
		var z0: float = s[1]
		var x1: float = s[2]
		var z1: float = s[3]
		var L := U.dist(x0, z0, x1, z1)
		var dir := Vector2(x1 - x0, z1 - z0) / L
		var start := rng.randf_range(4.0, maxf(5.0, L - 14.0))
		var count := rng.randi_range(3, 7)
		var vertical := absf(x0 - x1) < 0.01
		var n := Vector2.ZERO
		if vertical:
			var rx: float = road_x.reduce(func(a, b): return b if absf(b - x0) < absf(a - x0) else a)
			n = Vector2(signf(x0 - rx), 0)
		else:
			var rz: float = road_z.reduce(func(a, b): return b if absf(b - z0) < absf(a - z0) else a)
			n = Vector2(0, signf(z0 - rz))
		for k in count:
			var t := start + k * 0.9
			if t > L - 2.0:
				break
			var px := lerpf(x0, x1, t / L) - n.x * 0.9
			var pz := lerpf(z0, z1, t / L) - n.y * 0.9
			var yaw := atan2(n.x, n.y) + rng.randf_range(-0.25, 0.25) + PI
			per_variant[U.pick(bike_names)].append(Transform3D(Basis.from_euler(Vector3(0, yaw, 0.12)), Vector3(px, 0.12, pz)))
			W.add_circle(px, pz, 0.35, "cart")
	for nm in per_variant:
		var xfs: Array = per_variant[nm]
		if xfs.is_empty():
			continue
		var scene: Node3D = load("res://assets/models/vehicles/%s.glb" % nm).instantiate()
		for mi in scene.find_children("*", "MeshInstance3D", true, false):
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = (mi as MeshInstance3D).mesh
			mm.instance_count = xfs.size()
			var local: Transform3D = (mi as MeshInstance3D).transform
			for i in xfs.size():
				mm.set_instance_transform(i, xfs[i] * local)
			var mmi := MultiMeshInstance3D.new()
			mmi.multimesh = mm
			mmi.layers = 2
			mmi.visibility_range_end = 140.0
			root.add_child(mmi)
		scene.queue_free()
