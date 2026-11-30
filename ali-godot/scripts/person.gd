class_name Person
extends RefCounted
## A rigged person (exported skinned mesh) with procedural walk / sit / drive / wave poses.

static var scenes := {}
static var tuned := {}
static var use_hd := true
const BONES := ["body", "hips", "legL", "shinL", "legR", "shinR", "torso", "armL", "foreL", "handL", "armR", "foreR", "handR", "head", "footL", "footR"]
## Realistic (MakeHuman) people use a game-engine rig; the procedural poses are retargeted onto it.
const HD_MAP := {"hips": "pelvis", "legL": "thigh_l", "shinL": "calf_l", "legR": "thigh_r", "shinR": "calf_r",
	"torso": "spine_01", "armL": "upperarm_l", "foreL": "lowerarm_l", "handL": "hand_l",
	"armR": "upperarm_r", "foreR": "lowerarm_r", "handR": "hand_r", "head": "head", "body": "Root",
	"footL": "foot_l", "footR": "foot_r"}
const HD_DOWN := ["upperarm_l", "lowerarm_l", "hand_l", "upperarm_r", "lowerarm_r", "hand_r"]

var root: Node3D
var skel: Skeleton3D
var bi := {}
var phase := 0.0
var scl := 1.0
var id := ""
var rot := {}
var hd := false
var vrest: Array = []      # per bone: "virtual rest" global rotation (arms hanging down)
var vpar_inv: Array = []   # per bone: inverse of the parent's virtual rest
var hd_idx := {}           # old bone name -> bone index
var root_rest := Vector3.ZERO

static func make(model_id: String, sc: float = 1.0) -> Person:
	var p := Person.new()
	p.id = model_id
	var hd_path := "res://assets/models/people_hd/%s.gltf" % model_id
	p.hd = use_hd and ResourceLoader.exists(hd_path)
	if p.hd and sc < 0.8:
		sc = 1.0  # realistic children are modelled at their real size
	if not scenes.has(model_id + str(p.hd)):
		scenes[model_id + str(p.hd)] = load(hd_path if p.hd else "res://assets/models/people/%s.glb" % model_id)
	var inst: Node3D = scenes[model_id + str(p.hd)].instantiate()
	p.root = Node3D.new()
	p.root.add_child(inst)
	p.root.scale = Vector3.ONE * sc
	p.scl = sc
	var sk := inst.find_children("*", "Skeleton3D", true, false)
	p.skel = sk[0]
	for i in p.skel.get_bone_count():
		p.bi[p.skel.get_bone_name(i)] = i
	for m in inst.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		mi.layers = 2
		if p.hd:
			# far-away people are culled; the importer's LODs handle the middle distance
			mi.visibility_range_end = 160.0
			mi.visibility_range_end_margin = 10.0
			if mi.mesh != null and not tuned.has(model_id + "hd"):
				_tune_hd(mi.mesh)
			continue
		if mi.mesh != null and not tuned.has(model_id):
			for s in mi.mesh.get_surface_count():
				var mat := mi.mesh.surface_get_material(s) as StandardMaterial3D
				if mat != null:
					mat.rim_enabled = true
					mat.rim = 0.35
					mat.rim_tint = 0.6
					mat.subsurf_scatter_enabled = true
					mat.subsurf_scatter_strength = 0.12
					mat.roughness = 0.75
	tuned[model_id + ("hd" if p.hd else "")] = true
	p.phase = randf() * 6.0
	if p.hd:
		p._setup_hd()
	return p

static var cloth_normal: NoiseTexture2D

static func _noise_normal(freq: float, strength: float, octaves: int) -> NoiseTexture2D:
	var nz := FastNoiseLite.new()
	nz.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	nz.frequency = freq
	nz.fractal_octaves = octaves
	var t := NoiseTexture2D.new()
	t.width = 512
	t.height = 512
	t.seamless = true
	t.as_normal_map = true
	t.bump_strength = strength
	t.noise = nz
	return t

static func _tune_hd(mesh: Mesh) -> void:
	if cloth_normal == null:
		cloth_normal = _noise_normal(0.012, 10.0, 3)   # soft folds and creases
	for s in mesh.get_surface_count():
		var mat := mesh.surface_get_material(s) as StandardMaterial3D
		if mat == null:
			continue
		var n := mat.resource_name.to_lower()
		mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
		if n.ends_with("_skin"):
			mat.roughness = 0.6
			mat.subsurf_scatter_enabled = true
			mat.subsurf_scatter_strength = 0.06
			mat.subsurf_scatter_skin_mode = true
			mat.rim_enabled = true
			mat.rim = 0.15
			mat.rim_tint = 0.7
		elif n.ends_with("_hair"):
			mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS
			mat.cull_mode = BaseMaterial3D.CULL_DISABLED
			mat.roughness = 0.5
			mat.specular = 0.6
		elif "facehair" in n or n.ends_with("_eyebrows") or n.ends_with("_eyelashes"):
			mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
			mat.alpha_scissor_threshold = 0.35
			mat.alpha_antialiasing_mode = BaseMaterial3D.ALPHA_ANTIALIASING_ALPHA_TO_COVERAGE
			mat.cull_mode = BaseMaterial3D.CULL_DISABLED
		elif n.ends_with("_eyes"):
			mat.roughness = 0.08
			mat.clearcoat_enabled = true
			mat.clearcoat = 1.0
		elif n.ends_with("_shoes"):
			mat.roughness = 0.45
		else:
			# cotton: matte with a soft sheen at grazing angles
			mat.roughness = 0.95
			mat.albedo_color = Color(0.86, 0.86, 0.86)
			mat.rim_enabled = true
			mat.rim = 0.08
			mat.rim_tint = 0.9
			mat.cull_mode = BaseMaterial3D.CULL_DISABLED
			mat.normal_enabled = true
			mat.normal_texture = cloth_normal
			mat.normal_scale = 0.9

## Build the virtual rest pose (arms hanging down) the old procedural angles are relative to.
func _setup_hd() -> void:
	var n := skel.get_bone_count()
	vrest.resize(n)
	vpar_inv.resize(n)
	var order: Array = []
	var seen := {}
	while order.size() < n:
		for i in n:
			var par := skel.get_bone_parent(i)
			if not seen.has(i) and (par < 0 or seen.has(par)):
				order.append(i)
				seen[i] = true
	for i in order:
		var par := skel.get_bone_parent(i)
		var pv: Quaternion = vrest[par] if par >= 0 else Quaternion.IDENTITY
		var g: Quaternion = (pv * skel.get_bone_rest(i).basis.get_rotation_quaternion()).normalized()
		var nm := skel.get_bone_name(i)
		if nm in HD_DOWN:
			# bone direction: towards its first child
			var dir := Vector3.ZERO
			for c in skel.get_bone_children(i):
				dir = g * skel.get_bone_rest(c).origin
				break
			if dir.length() > 0.0001:
				var want := Vector3(0.06 if nm.ends_with("_l") else -0.06, -1.0, 0.0).normalized()
				g = (Quaternion(dir.normalized(), want) * g).normalized()
		vrest[i] = g
		vpar_inv[i] = pv.inverse()
		skel.set_bone_pose_rotation(i, (pv.inverse() * g).normalized())
	for k in HD_MAP:
		var bi_ := skel.find_bone(HD_MAP[k])
		if bi_ >= 0:
			hd_idx[k] = bi_
	if hd_idx.has("body"):
		root_rest = skel.get_bone_rest(hd_idx["body"]).origin

## A node that follows a bone. For realistic people it is re-oriented so props keep the old hand frame.
func bone_node(bone: String) -> Node3D:
	var ba := BoneAttachment3D.new()
	ba.bone_name = HD_MAP.get(bone, bone) if hd else bone
	skel.add_child(ba)
	if not hd:
		return ba
	var fix := Node3D.new()
	var i := skel.find_bone(ba.bone_name)
	if i >= 0:
		fix.quaternion = (vrest[i] as Quaternion).inverse()
	ba.add_child(fix)
	return fix

func _rotb(bone: String, v: Vector3) -> void:
	if bi.has(bone):
		skel.set_bone_pose_rotation(bi[bone], U.qxyz(v.x, v.y, v.z))

func _apply_hd(body_y: float, body_rx: float) -> void:
	var hips_q := U.qxyz(0, 0, 0)
	# keep the feet nearly flat: undo most of the hip + knee pitch at the ankle
	for sd in ["L", "R"]:
		if not rot.has("foot" + sd):
			var lg: Vector3 = rot.get("leg" + sd, Vector3.ZERO)
			var sh: Vector3 = rot.get("shin" + sd, Vector3.ZERO)
			rot["foot" + sd] = Vector3(-(lg.x + sh.x) * 0.75, 0, 0)
	for b in BONES:
		if b == "body" or not hd_idx.has(b):
			continue
		var v: Vector3 = rot.get(b, Vector3.ZERO)
		var q := U.qxyz(v.x, v.y, v.z)
		if b == "hips":
			hips_q = q
		elif b == "torso":
			# the old hips only turned the legs; the new pelvis carries the spine, so undo it there
			q = hips_q.inverse() * q
		var i: int = hd_idx[b]
		skel.set_bone_pose_rotation(i, (vpar_inv[i] * q * vrest[i]).normalized())
	if hd_idx.has("body"):
		var r: int = hd_idx["body"]
		skel.set_bone_pose_position(r, root_rest + Vector3(0, body_y, 0))
		skel.set_bone_pose_rotation(r, (vpar_inv[r] * U.qxyz(body_rx, 0, 0) * vrest[r]).normalized())

func _apply(body_y: float, body_rx: float) -> void:
	if hd:
		_apply_hd(body_y, body_rx)
		return
	for b in BONES:
		if b == "body":
			continue
		_rotb(b, rot.get(b, Vector3.ZERO))
	if bi.has("body"):
		skel.set_bone_pose_position(bi["body"], Vector3(0, body_y, 0))
		skel.set_bone_pose_rotation(bi["body"], U.qxyz(body_rx, 0, 0))

## pose: walk | idle | sit | drive | wave | talk | jump | fall
func anim(dt: float, speed: float, pose: String, t: float) -> void:
	rot = {"armL": Vector3(0, 0, 0.07), "armR": Vector3(0, 0, -0.07), "foreL": Vector3(-0.15, 0, 0), "foreR": Vector3(-0.15, 0, 0)}
	var body_y := 0.0
	var body_rx := 0.0
	if pose == "sit" or pose == "drive":
		body_y = -0.4
		rot["legL"] = Vector3(-1.5, 0, 0.08); rot["legR"] = Vector3(-1.5, 0, -0.08)
		rot["shinL"] = Vector3(1.45, 0, 0); rot["shinR"] = Vector3(1.45, 0, 0)
		if pose == "drive":
			rot["armL"] = Vector3(-0.75, 0, -0.1); rot["armR"] = Vector3(-0.75, 0, 0.1)
			rot["foreL"] = Vector3(-0.75, 0, 0); rot["foreR"] = Vector3(-0.75, 0, 0)
		else:
			rot["armL"] = Vector3(-0.25, 0, 0.07); rot["armR"] = Vector3(-0.25, 0, -0.07)
			var f := -0.9 + sin(t * 1.3 + phase) * 0.1
			rot["foreL"] = Vector3(f, 0, 0); rot["foreR"] = Vector3(f, 0, 0)
			rot["head"] = Vector3(0, sin(t * 0.5 + phase) * 0.4, 0)
		_apply(body_y, 0.0)
		return
	if pose == "fall":
		rot["armL"] = Vector3(0, 0, 1.2); rot["armR"] = Vector3(0, 0, -1.2)
		rot["legL"] = Vector3(-0.3, 0, 0); rot["shinL"] = Vector3(0.6, 0, 0)
		_apply(0.2, -1.5)
		return
	if pose == "jump":
		rot["legL"] = Vector3(-0.7, 0, 0); rot["shinL"] = Vector3(1.1, 0, 0)
		rot["legR"] = Vector3(0.2, 0, 0); rot["shinR"] = Vector3(0.7, 0, 0)
		rot["armL"] = Vector3(0, 0, 0.9); rot["armR"] = Vector3(0, 0, -0.9)
		rot["foreL"] = Vector3(-0.6, 0, 0); rot["foreR"] = Vector3(-0.6, 0, 0)
		_apply(0.0, 0.0)
		return
	var amp := clampf(speed / 4.0, 0.0, 1.2)
	var run := clampf((speed - 4.0) / 3.0, 0.0, 1.0)
	phase += dt * (2.4 + speed * 1.5)
	var ph := phase
	var sw := sin(ph) * (0.55 + run * 0.25) * amp
	rot["legL"] = Vector3(sw, 0, 0); rot["legR"] = Vector3(-sw, 0, 0)
	rot["shinL"] = Vector3(maxf(0.0, sin(ph - 1.3)) * (0.75 + run * 0.6) * amp + 0.05 * amp, 0, 0)
	rot["shinR"] = Vector3(maxf(0.0, sin(ph + PI - 1.3)) * (0.75 + run * 0.6) * amp + 0.05 * amp, 0, 0)
	rot["armL"] = Vector3(-sw * 0.85, 0, 0.07); rot["armR"] = Vector3(sw * 0.85, 0, -0.07)
	rot["foreL"] = Vector3(-0.2 - maxf(0.0, sw) * 0.5 - run * 0.7, 0, 0)
	rot["foreR"] = Vector3(-0.2 - maxf(0.0, -sw) * 0.5 - run * 0.7, 0, 0)
	rot["torso"] = Vector3(0.04 * amp + run * 0.12, sin(ph) * 0.09 * amp, 0)
	rot["hips"] = Vector3(0, -sin(ph) * 0.07 * amp, 0)
	body_y = (absf(cos(ph)) - 0.6) * 0.06 * amp
	if amp < 0.05:
		var bb := sin(t * 1.8 + phase)
		rot["torso"] = Vector3(bb * 0.012, 0, 0)
		rot["armL"] = Vector3(0, 0, 0.08 + bb * 0.015); rot["armR"] = Vector3(0, 0, -0.08 - bb * 0.015)
		rot["head"] = Vector3(0, sin(t * 0.4 + phase) * 0.25, 0)
	if pose == "wave":
		rot["armR"] = Vector3(0, 0, -2.5)
		rot["foreR"] = Vector3(0, 0, -0.4 + sin(t * 9.0) * 0.45)
	elif pose == "talk":
		rot["armR"] = Vector3(-0.4 + sin(t * 4.0 + phase) * 0.2, 0, -0.07)
		rot["foreR"] = Vector3(-0.9, 0, 0)
		rot["armL"] = Vector3(-0.2, 0, 0.07)
		rot["foreL"] = Vector3(-0.6 + sin(t * 3.0) * 0.15, 0, 0)
		rot["head"] = Vector3(sin(t * 5.0) * 0.04, sin(t * 1.5) * 0.15, 0)
	_apply(body_y, body_rx)

## Directly set a pose (used by cricket batting).
func set_pose(r: Dictionary, body_y: float) -> void:
	rot = r
	_apply(body_y, 0.0)
