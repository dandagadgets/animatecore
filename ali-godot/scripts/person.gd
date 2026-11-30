class_name Person
extends RefCounted
## A rigged person (exported skinned mesh) with procedural walk / sit / drive / wave poses.

static var scenes := {}
static var tuned := {}
const BONES := ["body", "hips", "legL", "shinL", "legR", "shinR", "torso", "armL", "foreL", "handL", "armR", "foreR", "handR", "head"]

var root: Node3D
var skel: Skeleton3D
var bi := {}
var phase := 0.0
var scl := 1.0
var id := ""
var rot := {}

static func make(model_id: String, sc: float = 1.0) -> Person:
	var p := Person.new()
	p.id = model_id
	if not scenes.has(model_id):
		scenes[model_id] = load("res://assets/models/people/%s.glb" % model_id)
	var inst: Node3D = scenes[model_id].instantiate()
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
	tuned[model_id] = true
	p.phase = randf() * 6.0
	return p

func bone_node(bone: String) -> BoneAttachment3D:
	var ba := BoneAttachment3D.new()
	ba.bone_name = bone
	skel.add_child(ba)
	return ba

func _rotb(bone: String, v: Vector3) -> void:
	if bi.has(bone):
		skel.set_bone_pose_rotation(bi[bone], U.qxyz(v.x, v.y, v.z))

func _apply(body_y: float, body_rx: float) -> void:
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
