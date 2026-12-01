class_name Person
extends RefCounted
## A rigged person (exported skinned mesh) with procedural walk / sit / drive / wave poses.

static var scenes := {}
static var tuned := {}
static var use_hd := true
const PED_COUNT := 60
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

## Motion capture (CMU) for idle / walk / run on realistic people.
static var MOCAP: Dictionary = {}
const MC_CHILD := {"clavicle_l": "upperarm_l", "upperarm_l": "lowerarm_l", "lowerarm_l": "hand_l", "hand_l": "middle_01_l",
	"clavicle_r": "upperarm_r", "upperarm_r": "lowerarm_r", "lowerarm_r": "hand_r", "hand_r": "middle_01_r",
	"thigh_l": "calf_l", "calf_l": "foot_l", "foot_l": "ball_l", "thigh_r": "calf_r", "calf_r": "foot_r", "foot_r": "ball_r"}
var mc_bones: Array = []   # [name, bone index, index into mc_bones of nearest mapped ancestor or -1, alignment quat]
var mc_on := false
var mc_phase := 0.0
var mc_idle_phase := 0.0
var mc_w := Vector2.ZERO   # smoothed (walk/run amount, run amount)
var hip_h := 0.9
var foot_rest := {}        # bone index -> rest height above the ground
var ground_fix := 0.0
var mesh_lift := 0.0

static func make(model_id: String, sc: float = 1.0) -> Person:
	var p := Person.new()
	p.id = model_id
	var hd_path := "res://assets/models/people_hd/%s.gltf" % model_id
	p.hd = use_hd and ResourceLoader.exists(hd_path)
	if p.hd and sc < 0.8:
		sc = 1.0  # realistic children are modelled at their real size
	if not p.hd and not ResourceLoader.exists("res://assets/models/people/%s.glb" % model_id):
		model_id = "ped_%d" % (model_id.hash() % 36)  # the old low-poly set only has 36 pedestrians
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
			if mi.mesh != null:
				p.mesh_lift = maxf(p.mesh_lift, -mi.mesh.get_aabb().position.y)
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
		inst.position.y = p.mesh_lift  # shoe soles sit on the ground, not in it
		p._setup_hd()
		p._setup_mocap()
	return p

static func _load_mocap() -> void:
	var d = U.load_json("res://assets/data/mocap.json")
	if d == null:
		return
	var clips := {}
	for cn in d["clips"]:
		var c: Dictionary = d["clips"][cn]
		var rot := {}
		for bn in c["rot"]:
			var arr: Array = []
			for q in c["rot"][bn]:
				arr.append(Quaternion(q[0], q[1], q[2], q[3]))
			rot[bn] = arr
		clips[cn] = {"duration": float(c["duration"]), "stride": float(c["stride"]), "rot": rot, "y": c["y"]}
	var dirs := {}
	for bn in d["dirs"]:
		var v: Array = d["dirs"][bn]
		dirs[bn] = Vector3(v[0], v[1], v[2]).normalized()
	MOCAP = {"clips": clips, "dirs": dirs, "n": int(d["samples"])}

func _setup_mocap() -> void:
	if MOCAP.is_empty():
		_load_mocap()
	if MOCAP.is_empty():
		return
	var names: Array = MOCAP["clips"]["walk"]["rot"].keys()
	var dirs: Dictionary = MOCAP["dirs"]
	var where := {}
	# parents before children
	for i in skel.get_bone_count():
		var nm := skel.get_bone_name(i)
		if not nm in names:
			continue
		var a := Quaternion.IDENTITY
		if dirs.has(nm) and MC_CHILD.has(nm):
			var c := skel.find_bone(MC_CHILD[nm])
			if c >= 0:
				var dir: Vector3 = (vrest[i] as Quaternion) * skel.get_bone_rest(c).origin
				if dir.length() > 0.0001:
					a = Quaternion(dir.normalized(), dirs[nm])
		var par := skel.get_bone_parent(i)
		var anc := -1
		while par >= 0:
			if where.has(par):
				anc = where[par]
				break
			par = skel.get_bone_parent(par)
		where[i] = mc_bones.size()
		mc_bones.append([nm, i, anc, a])
	var th := skel.find_bone("thigh_l")
	if th >= 0:
		hip_h = skel.get_bone_global_rest(th).origin.y + mesh_lift
	for nm in ["foot_l", "foot_r", "ball_l", "ball_r"]:
		var b := skel.find_bone(nm)
		if b >= 0:
			foot_rest[b] = skel.get_bone_global_rest(b).origin.y

static func _sample(clip: Dictionary, ph: float, bn: String) -> Quaternion:
	var arr: Array = clip["rot"][bn]
	var n := arr.size()
	var x := fposmod(ph, 1.0) * n
	var i0 := int(x) % n
	return (arr[i0] as Quaternion).slerp(arr[(i0 + 1) % n], x - floorf(x))

static func _sample_y(clip: Dictionary, ph: float) -> float:
	var arr: Array = clip["y"]
	var n := arr.size()
	var x := fposmod(ph, 1.0) * n
	var i0 := int(x) % n
	return lerpf(arr[i0], arr[(i0 + 1) % n], x - floorf(x))

## Idle / walk / run from motion capture, blended by speed, with the feet kept on the ground.
func _anim_mocap(dt: float, speed: float) -> void:
	var clips: Dictionary = MOCAP["clips"]
	var walk: Dictionary = clips["walk"]
	var runc: Dictionary = clips["run"]
	var leg := hip_h * scl  # hip height in metres
	var v_walk: float = walk["stride"] * leg / walk["duration"]
	var v_run: float = runc["stride"] * leg / runc["duration"]
	var move := clampf(speed / maxf(0.6, v_walk * 0.6), 0.0, 1.0)
	var runw := clampf((speed - v_walk) / (v_run - v_walk), 0.0, 1.0)
	var k := 1.0 - exp(-8.0 * dt) if dt > 0.0 else 1.0
	mc_w = mc_w.lerp(Vector2(move, runw), k)
	# advance the shared stride phase so the feet don't slide
	var stride: float = lerpf(walk["stride"], runc["stride"], mc_w.y) * leg
	if speed > 0.05:
		mc_phase += dt * speed / maxf(0.3, stride)
	else:
		mc_phase += dt / lerpf(walk["duration"], runc["duration"], mc_w.y) * mc_w.x
	mc_idle_phase += dt / 4.0  # one slow breath every four seconds
	var W: Array = []
	W.resize(mc_bones.size())
	for j in mc_bones.size():
		var e: Array = mc_bones[j]
		var nm: String = e[0]
		var q := _sample(walk, mc_phase, nm)
		if mc_w.y > 0.001:
			q = q.slerp(_sample(runc, mc_phase, nm), mc_w.y)
		var w: Quaternion = q * (e[3] as Quaternion)
		if mc_w.x < 0.999:
			# standing: relaxed, arms at the sides, with a slow breath and an occasional look around
			var rest := Quaternion.IDENTITY
			var tb := mc_idle_phase * TAU
			if nm == "spine_02":
				rest = U.qxyz(sin(tb) * 0.012, 0, 0)
			elif nm == "head":
				rest = U.qxyz(0.03, sin(tb * 0.37 + phase) * 0.22, 0)
			elif nm == "upperarm_l":
				rest = U.qxyz(sin(tb) * 0.01, 0, 0.04)
			elif nm == "upperarm_r":
				rest = U.qxyz(sin(tb) * 0.01, 0, -0.04)
			elif nm == "lowerarm_l" or nm == "lowerarm_r":
				rest = U.qxyz(-0.12, 0, 0)
			w = rest.slerp(w, mc_w.x)
		W[j] = w
		var pw: Quaternion = W[e[2]] if e[2] >= 0 else Quaternion.IDENTITY
		var i: int = e[1]
		skel.set_bone_pose_rotation(i, ((vpar_inv[i] as Quaternion) * pw.inverse() * w * (vrest[i] as Quaternion)).normalized())
	var y := lerpf(_sample_y(walk, mc_phase), _sample_y(runc, mc_phase), mc_w.y)
	y = lerpf(0.0, y, mc_w.x)
	if hd_idx.has("body"):
		var r: int = hd_idx["body"]
		skel.set_bone_pose_rotation(r, ((vpar_inv[r] as Quaternion) * (vrest[r] as Quaternion)).normalized())
		skel.set_bone_pose_position(r, root_rest + Vector3(0, y * hip_h + ground_fix, 0))
		# plant the lowest foot on the ground (corrects small differences between the actor and the model)
		var low := 1e9
		for b in foot_rest:
			low = minf(low, skel.get_bone_global_pose(b).origin.y - foot_rest[b])
		ground_fix = clampf(ground_fix - low * 0.6, -0.12, 0.12)
	mc_on = true

## Leaving motion capture: put the bones that only mocap drives back to rest.
func _end_mocap() -> void:
	for e in mc_bones:
		var i: int = e[1]
		skel.set_bone_pose_rotation(i, ((vpar_inv[i] as Quaternion) * (vrest[i] as Quaternion)).normalized())
	ground_fix = 0.0
	mc_on = false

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
			mat.metallic_specular = 0.6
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
var punch_t := 0.0
var punch_side := 1.0
const PUNCH_LEN := 0.42

## Throw a jab (alternates hands). The arm is driven by IK on top of whatever the body is doing.
func punch() -> void:
	punch_t = PUNCH_LEN
	punch_side = -punch_side

func anim(dt: float, speed: float, pose: String, t: float) -> void:
	_anim_body(dt, speed, pose, t)
	if punch_t > 0.0:
		punch_t = maxf(0.0, punch_t - dt)
		_punch_overlay()

func _punch_overlay() -> void:
	var k := 1.0 - punch_t / PUNCH_LEN           # 0 -> 1 over the punch
	var ext := sin(clampf(k / 0.45, 0.0, 1.0) * PI * 0.5) if k < 0.45 else 1.0 - (k - 0.45) / 0.55
	ext = clampf(ext, 0.0, 1.0)
	var sd := "r" if punch_side > 0.0 else "l"
	if hd:
		var t := root.global_transform
		var fwd := t.basis.z.normalized()
		var side := t.basis.x.normalized() * (-1.0 if sd == "r" else 1.0)
		var chest := t.origin + Vector3(0, 1.32 * scl, 0) + side * 0.12
		var guard := chest + fwd * 0.22 + side * 0.08 - Vector3(0, 0.12, 0)
		var hitp := chest + fwd * 0.62 + side * 0.02
		var tgt := guard.lerp(hitp, ext)
		_ik("upperarm_" + sd, "lowerarm_" + sd, "hand_" + sd, tgt, tgt + side * 0.5 - Vector3(0, 0.4, 0) - fwd * 0.2)
		# the other hand comes up to guard the face
		var os := "l" if sd == "r" else "r"
		var g2 := chest - side * 0.24 + fwd * 0.25 + Vector3(0, 0.12, 0)
		_ik("upperarm_" + os, "lowerarm_" + os, "hand_" + os, g2, g2 - side * 0.5 - Vector3(0, 0.4, 0))
	else:
		var r := rot.duplicate()
		r["armR" if sd == "r" else "armL"] = Vector3(-1.5 * ext - 0.4, 0, 0)
		r["foreR" if sd == "r" else "foreL"] = Vector3(-0.3 * (1.0 - ext), 0, 0)
		rot = r
		_apply(0.0, 0.0)

func _anim_body(dt: float, speed: float, pose: String, t: float) -> void:
	if hd and not mc_bones.is_empty():
		if pose == "walk" or pose == "idle":
			_anim_mocap(dt, speed)
			return
		if mc_on:
			_end_mocap()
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
		rot["armL"] = Vector3(-0.35, 0, 0.3); rot["armR"] = Vector3(0.25, 0, -0.3)
		rot["foreL"] = Vector3(-0.7, 0, 0); rot["foreR"] = Vector3(-0.7, 0, 0)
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

## Two-bone IK: bend a limb (upper, lower) so its end bone reaches a world-space target.
## The elbow/knee bends towards `pole` (world space). Realistic people only.
func _ik(upper: String, lower: String, end: String, target: Vector3, pole: Vector3) -> void:
	var ui := skel.find_bone(upper)
	var li := skel.find_bone(lower)
	var ei := skel.find_bone(end)
	if ui < 0 or li < 0 or ei < 0:
		return
	var inv := skel.global_transform.affine_inverse()
	var T := inv * target
	var P := inv * pole
	var gu := skel.get_bone_global_pose(ui)
	var gl := skel.get_bone_global_pose(li)
	var ge := skel.get_bone_global_pose(ei)
	var S := gu.origin
	var l1 := (gl.origin - S).length()
	var l2 := (ge.origin - gl.origin).length()
	var to_t := T - S
	var dist := clampf(to_t.length(), absf(l1 - l2) + 0.01, l1 + l2 - 0.005)
	var dir := to_t.normalized()
	var a := (l1 * l1 - l2 * l2 + dist * dist) / (2.0 * dist)
	var h := sqrt(maxf(l1 * l1 - a * a, 0.0))
	var pv := (P - S)
	pv = (pv - dir * pv.dot(dir)).normalized()
	var E := S + dir * a + pv * h
	# upper bone: swing its current direction onto the elbow
	var cur_u := (gl.origin - S).normalized()
	var new_gu_basis := Basis(Quaternion(cur_u, (E - S).normalized())) * gu.basis
	var par := skel.get_bone_parent(ui)
	var pg := skel.get_bone_global_pose(par).basis if par >= 0 else Basis()
	skel.set_bone_pose_rotation(ui, (pg.inverse() * new_gu_basis).get_rotation_quaternion())
	# lower bone: swing onto the target
	gl = skel.get_bone_global_pose(li)
	ge = skel.get_bone_global_pose(ei)
	var cur_l := (ge.origin - gl.origin).normalized()
	var new_gl_basis := Basis(Quaternion(cur_l, (T - gl.origin).normalized())) * gl.basis
	var gu2 := skel.get_bone_global_pose(ui).basis
	skel.set_bone_pose_rotation(li, (gu2.inverse() * new_gl_basis).get_rotation_quaternion())

## Put hands on the controls and feet on pegs / floor. Points are in the vehicle's local space.
func reach(vehicle: Node3D, hands: Array, feet: Array) -> void:
	if not hd or vehicle == null:
		return
	var vt := vehicle.global_transform
	var up := vt.basis.y
	var fwd := vt.basis.z
	if hands.size() == 2:
		for k in 2:
			var sd := "l" if k == 0 else "r"
			var side := vt.basis.x * (1.0 if k == 0 else -1.0)
			var tgt: Vector3 = vt * (hands[k] as Vector3)
			_ik("upperarm_" + sd, "lowerarm_" + sd, "hand_" + sd, tgt, tgt + side * 0.6 - up * 0.5 - fwd * 0.3)
	if feet.size() == 2:
		for k in 2:
			var sd := "l" if k == 0 else "r"
			var side := vt.basis.x * (1.0 if k == 0 else -1.0)
			var tgt: Vector3 = vt * (feet[k] as Vector3)
			_ik("thigh_" + sd, "calf_" + sd, "foot_" + sd, tgt, tgt + fwd * 0.8 + up * 0.5 + side * 0.15)

## Directly set a pose (used by cricket batting).
func set_pose(r: Dictionary, body_y: float) -> void:
	if mc_on:
		_end_mocap()
	rot = r
	_apply(body_y, 0.0)
