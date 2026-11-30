class_name Scenery
extends RefCounted
## Static city, trees, water, wires, kites in the sky, cheel birds.

var root: Node3D
var W: WorldData
var kite_mm: MultiMesh
var kites: Array = []
var kite_lines: ImmediateMesh
var bird_mm: MultiMesh
var birds: Array = []
const KITE_COLS := ["e6007e", "ffcc00", "00a19a", "ff6a00", "2b59c3", "d7263d", "7ac943", "ffffff", "01411c"]

func build(parent: Node3D, w: WorldData, dn: DayNight) -> void:
	W = w
	root = Node3D.new()
	root.name = "Scenery"
	parent.add_child(root)
	var city: Node3D = load("res://assets/models/city.glb").instantiate()
	root.add_child(city)
	for mi in city.find_children("*", "MeshInstance3D", true, false):
		(mi as MeshInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	dn.register_city(city)
	_water(dn)
	_trees()
	_wires()
	_sky_kites()
	_birds()
	for l in W.data["lamps"]:
		dn.lamps.append(Vector2(l[0], l[1]))
	# warm light under the bazaar bunting, at the dhaba and the tandoor
	for zz in range(-60, 92, 18):
		dn.add_fixed_light(root, Vector3(105, 5.6, zz), Color("ffd08a"), 14.0, 2.2)
	var dh: Dictionary = W.places["dhaba"]
	dn.add_fixed_light(root, Vector3(dh["x"] - 5, 3.0, dh["z"] + 3), Color("cfe6ff"), 12.0, 2.0)
	var td: Dictionary = W.places["tandoor"]
	dn.add_fixed_light(root, Vector3(td["ox"], 1.6, td["oz"]), Color("ff7a2a"), 6.0, 1.6)
	dn.add_fixed_light(root, Vector3(-50, 6, 12), Color("ffd08a"), 18.0, 2.0)

func _water(dn: DayNight) -> void:
	var mat := ShaderMaterial.new()
	mat.shader = load("res://shaders/water.gdshader")
	dn.water_mats.append(mat)
	for spec in [[Vector3(10, 0.07, -437), Vector2(1600, 400)], [Vector3(10, 0.08, 185), Vector2(600, 10)]]:
		var mi := MeshInstance3D.new()
		var pm := PlaneMesh.new()
		pm.size = spec[1]
		pm.subdivide_width = 4
		pm.subdivide_depth = 4
		mi.mesh = pm
		mi.material_override = mat
		mi.position = spec[0]
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mi)

func _trees() -> void:
	var data: Array = U.load_json("res://assets/data/trees.json")
	var leaf_shader: Shader = load("res://shaders/leaves.gdshader")
	for k in data.size():
		var spec: Dictionary = data[k]
		var list: Array = spec["list"]
		var scene: Node3D = load("res://assets/models/tree%d.glb" % k).instantiate()
		for part in ["trunk", "crown"]:
			var src := scene.find_child(part, true, false) as MeshInstance3D
			if src == null:
				continue
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_colors = part == "crown"
			mm.mesh = src.mesh
			mm.instance_count = list.size()
			for i in list.size():
				var e: Array = list[i]
				var bs := Basis(Vector3(e[0], e[1], e[2]), Vector3(e[4], e[5], e[6]), Vector3(e[8], e[9], e[10]))
				mm.set_instance_transform(i, Transform3D(bs, Vector3(e[12], e[13], e[14])))
				if part == "crown":
					mm.set_instance_color(i, Color(e[16], e[17], e[18]))
			var mmi := MultiMeshInstance3D.new()
			mmi.multimesh = mm
			if part == "crown":
				# each species has its own leaf texture (taken from the model's material)
				var leaf := ShaderMaterial.new()
				leaf.shader = leaf_shader
				var src_mat := src.mesh.surface_get_material(0) as BaseMaterial3D
				if src_mat != null:
					leaf.set_shader_parameter("leaf_tex", src_mat.albedo_texture)
				leaf.set_shader_parameter("wind", 0.012 if spec["species"] == "palm" else 0.018)
				mmi.material_override = leaf
			mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
			root.add_child(mmi)
		scene.queue_free()

func _wires() -> void:
	var im := ImmediateMesh.new()
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("1d1d1d")
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	im.surface_begin(Mesh.PRIMITIVE_LINES, mat)
	for w in W.data["wires"]:
		var p0 := Vector3(w[0], w[1], w[2])
		for s in range(1, 7):
			var t := s / 6.0
			var p1 := Vector3(lerpf(w[0], w[3], t), lerpf(w[1], w[4], t) - sin(t * PI) * w[6], lerpf(w[2], w[5], t))
			im.surface_add_vertex(p0)
			im.surface_add_vertex(p1)
			p0 = p1
	im.surface_end()
	var mi := MeshInstance3D.new()
	mi.mesh = im
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(mi)

static func kite_mesh(s: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var pts := [Vector3(0, 0.9, 0), Vector3(0.62, 0.1, 0), Vector3(0, -0.7, 0), Vector3(-0.62, 0.1, 0)]
	for tri in [[0, 1, 2], [0, 2, 3]]:
		for idx in tri:
			st.set_normal(Vector3(0, 0, 1))
			st.add_vertex(pts[idx] * s)
	return st.commit()

func _sky_kites() -> void:
	var tops: Array = W.data["roofTops"]
	if tops.is_empty():
		tops = [[0, 10, 0]]
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.roughness = 0.6
	kite_mm = MultiMesh.new()
	kite_mm.transform_format = MultiMesh.TRANSFORM_3D
	kite_mm.use_colors = true
	kite_mm.mesh = kite_mesh(1.6)
	kite_mm.instance_count = 34
	for i in 34:
		var t: Array = U.pick(tops)
		kites.append({"a": Vector3(t[0], t[1] + 1.2, t[2]), "h": randf_range(30, 70), "r": randf_range(8, 22), "ph": randf() * 6.0, "sp": randf_range(0.3, 0.7), "dir": randf() * 6.0})
		kite_mm.set_instance_color(i, Color.html(U.pick(KITE_COLS)))
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = kite_mm
	mmi.material_override = mat
	root.add_child(mmi)
	kite_lines = ImmediateMesh.new()
	var lm := MeshInstance3D.new()
	lm.mesh = kite_lines
	var lmat := StandardMaterial3D.new()
	lmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	lmat.albedo_color = Color(1, 1, 1, 0.35)
	lmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	lm.material_override = lmat
	lm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(lm)

func _birds() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for v in [Vector3(0, 0, 0.5), Vector3(-1.6, 0.15, -0.3), Vector3(0, 0, -0.2), Vector3(0, 0, 0.5), Vector3(0, 0, -0.2), Vector3(1.6, 0.15, -0.3), Vector3(0, 0, -0.2), Vector3(-0.25, 0, -0.9), Vector3(0.25, 0, -0.9)]:
		st.set_normal(Vector3.UP)
		st.add_vertex(v * 1.3)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("2a2420")
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	bird_mm = MultiMesh.new()
	bird_mm.transform_format = MultiMesh.TRANSFORM_3D
	bird_mm.mesh = st.commit()
	bird_mm.instance_count = 18
	for i in 18:
		birds.append({"c": Vector2(randf_range(-200, 250), randf_range(-200, 250)), "r": randf_range(20, 60), "h": randf_range(55, 95), "sp": randf_range(0.08, 0.16) * (1 if randf() < 0.5 else -1), "ph": randf() * 6.0})
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = bird_mm
	mmi.material_override = mat
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(mmi)

func update(t: float) -> void:
	kite_lines.clear_surfaces()
	kite_lines.surface_begin(Mesh.PRIMITIVE_LINES)
	for i in kites.size():
		var k: Dictionary = kites[i]
		var a: float = k["dir"] + sin(t * k["sp"] * 0.4 + k["ph"]) * 0.5
		var base: Vector3 = k["a"]
		var p := Vector3(base.x + sin(a) * k["r"] + sin(t * k["sp"] * 2.1 + k["ph"]) * 2.5, base.y + k["h"] + sin(t * k["sp"] * 1.7 + k["ph"]) * 3.0, base.z + cos(a) * k["r"])
		var bs := Basis.from_euler(Vector3(-0.3, a + PI, sin(t * k["sp"] * 3.0 + k["ph"]) * 0.5), EULER_ORDER_YXZ)
		kite_mm.set_instance_transform(i, Transform3D(bs, p))
		kite_lines.surface_add_vertex(base)
		kite_lines.surface_add_vertex(p - Vector3(0, 1, 0))
	kite_lines.surface_end()
	for i in birds.size():
		var b: Dictionary = birds[i]
		var a2: float = b["ph"] + t * b["sp"]
		var c: Vector2 = b["c"]
		var pos := Vector3(c.x + cos(a2) * b["r"], b["h"] + sin(t * 0.3 + b["ph"]) * 4.0, c.y + sin(a2) * b["r"])
		var bs2 := Basis.from_euler(Vector3(0, -a2 + (0.0 if b["sp"] > 0 else PI), -0.35 if b["sp"] > 0 else 0.35), EULER_ORDER_YXZ)
		bird_mm.set_instance_transform(i, Transform3D(bs2, pos))
