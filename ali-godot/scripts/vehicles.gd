class_name Vehicles
extends RefCounted
## Vehicle models, arcade driving physics for the player, and left-hand traffic AI on the road graph.

const DEF := {
	"rickshaw": {"len": 2.7, "wid": 1.4, "max": 17.0, "accel": 7.5, "brake": 14.0, "turn": 2.1, "seat": Vector3(0, 0.16, 0.32), "pass": Vector3(0, 0.14, -0.75), "horn": "rickshaw", "cam": 6.5, "lean": 0.07,
		"hands": [Vector3(0.33, 1.02, 0.62), Vector3(-0.33, 1.02, 0.62)], "feet": [Vector3(0.14, 0.43, 0.6), Vector3(-0.14, 0.43, 0.6)]},
	"bike": {"len": 1.9, "wid": 0.7, "max": 25.0, "accel": 10.0, "brake": 16.0, "turn": 2.5, "seat": Vector3(0, 0.33, -0.18), "pass": Vector3(0, 0.36, -0.6), "horn": "bike", "cam": 5.5, "lean": 0.32,
		"hands": [Vector3(0.33, 1.03, 0.43), Vector3(-0.33, 1.03, 0.43)], "feet": [Vector3(0.2, 0.33, 0.03), Vector3(-0.2, 0.33, 0.03)]},
	"car": {"len": 3.6, "wid": 1.55, "max": 27.0, "accel": 8.5, "brake": 16.0, "turn": 1.8, "seat": Vector3(-0.35, 0.0, -0.1), "pass": Vector3(0.35, 0.0, -0.1), "horn": "rickshaw", "cam": 7.5, "lean": 0.03,
		"hands": [Vector3(-0.2, 1.0, 0.47), Vector3(-0.5, 1.0, 0.47)], "feet": [Vector3(-0.27, 0.32, 0.82), Vector3(-0.45, 0.32, 0.82)]},
	"truck": {"len": 8.0, "wid": 2.5, "max": 14.0, "accel": 4.0, "brake": 10.0, "turn": 1.2, "seat": Vector3(-0.6, 1.02, 2.3), "pass": Vector3(0.6, 1.02, 2.3), "horn": "truck", "cam": 12.0, "lean": 0.02,
		"hands": [Vector3(-0.44, 2.05, 2.72), Vector3(-0.76, 2.05, 2.72)], "feet": [Vector3(-0.5, 1.12, 2.85), Vector3(-0.72, 1.12, 2.85)]},
}

## Per-model overrides on top of DEF (body styles of the "car" type) and the names shown in showrooms.
const STYLE_DEF := {
	"sedan": {"len": 3.8, "wid": 1.7, "max": 27.0, "accel": 8.5, "seat": Vector3(-0.35, 0.0, -0.08),
		"hands": [Vector3(-0.2, 1.0, 0.4), Vector3(-0.5, 1.0, 0.4)], "feet": [Vector3(-0.27, 0.32, 0.77), Vector3(-0.45, 0.32, 0.77)],
		"wheels": [Vector3(0.72, 0, 1.22), Vector3(-0.72, 0, 1.22), Vector3(0.72, 0, -1.22), Vector3(-0.72, 0, -1.22)]},
	"mini": {"len": 3.3, "wid": 1.4, "max": 23.0, "accel": 7.6, "turn": 2.0, "seat": Vector3(-0.29, 0.0, -0.06), "pass": Vector3(0.29, 0.0, -0.06),
		"hands": [Vector3(-0.14, 1.0, 0.42), Vector3(-0.43, 1.0, 0.42)], "feet": [Vector3(-0.21, 0.32, 0.79), Vector3(-0.37, 0.32, 0.79)],
		"wheels": [Vector3(0.57, 0, 1.06), Vector3(-0.57, 0, 1.06), Vector3(0.57, 0, -1.06), Vector3(-0.57, 0, -1.06)]},
	"van": {"len": 3.3, "wid": 1.42, "max": 21.0, "accel": 6.8, "turn": 1.9, "cam": 8.0, "seat": Vector3(-0.29, 0.28, 0.67), "pass": Vector3(0.29, 0.28, 0.67),
		"hands": [Vector3(-0.15, 1.24, 1.15), Vector3(-0.44, 1.24, 1.15)], "feet": [Vector3(-0.21, 0.4, 1.42), Vector3(-0.37, 0.4, 1.42)],
		"wheels": [Vector3(0.58, 0, 1.08), Vector3(-0.58, 0, 1.08), Vector3(0.58, 0, -1.08), Vector3(-0.58, 0, -1.08)]},
	"hatch": {"len": 3.4, "wid": 1.5, "max": 25.0, "accel": 8.2, "turn": 1.95, "seat": Vector3(-0.31, 0.0, -0.1), "pass": Vector3(0.31, 0.0, -0.1),
		"hands": [Vector3(-0.16, 1.0, 0.38), Vector3(-0.46, 1.0, 0.38)], "feet": [Vector3(-0.23, 0.32, 0.75), Vector3(-0.39, 0.32, 0.75)],
		"wheels": [Vector3(0.62, 0, 1.08), Vector3(-0.62, 0, 1.08), Vector3(0.62, 0, -1.08), Vector3(-0.62, 0, -1.08)]},
}
const MODEL_NAMES := {"sedan": "Sitara 1300", "mini": "Rangeela 800", "hatch": "Chirya 660", "van": "Daaku Carry Dabba", "rickshaw": "Qismat Rickshaw",
	"bike": "Toofan 70", "truck": "Dildar Truck"}
var model_meta := {}   # model name -> models.json entry

class Vehicle:
	var type := ""
	var def: Dictionary
	var node: Node3D
	var x := 0.0
	var z := 0.0
	var heading := 0.0
	var speed := 0.0
	var steer := 0.0
	var lean := 0.0
	var traffic := false
	var parked := true
	var occupied := false
	var circ: Array = []
	var crash_t := 0.0
	var bumped := 0.0
	var lights: Array = []
	var radius := 1.0
	var model := ""
	var style := ""
	var vel := Vector2.ZERO      # world-space velocity (x, z): lets the car slide a little instead of turning on rails
	var slip := 0.0              # sideways speed, for tyre sounds / effects

var list: Array = []
var root: Node3D
var models: Dictionary = {}   # type -> [model names]
var W: WorldData
var game

func setup(parent: Node3D, w: WorldData, g, models_json: Dictionary) -> void:
	W = w
	game = g
	root = Node3D.new()
	root.name = "Vehicles"
	parent.add_child(root)
	for v in models_json["vehicles"]:
		model_meta[v["name"]] = v
		var t: String = v["type"]
		if not models.has(t):
			models[t] = []
		models[t].append(v["name"])

func add(type: String, x: float, z: float, h: float, variant: int = -1, traffic: bool = false, model_name: String = "") -> Vehicle:
	var v := Vehicle.new()
	v.type = type
	v.def = DEF[type]
	var names: Array = models[type]
	var nm: String = names[variant % names.size()] if variant >= 0 else U.pick(names)
	if model_name != "":
		nm = model_name
	v.model = nm
	v.style = str(model_meta.get(nm, {}).get("style", "sedan" if type == "car" else type))
	if STYLE_DEF.has(v.style):
		v.def = DEF[type].duplicate()
		v.def.merge(STYLE_DEF[v.style], true)
	v.node = Node3D.new()
	var inst: Node3D = load("res://assets/models/vehicles/%s.glb" % nm).instantiate()
	v.node.add_child(inst)
	for m in inst.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		mi.layers = 2
		if mi.mesh != null:
			for s in mi.mesh.get_surface_count():
				var mat := mi.mesh.surface_get_material(s) as StandardMaterial3D
				if mat != null:
					_tune_mat(mat)
	root.add_child(v.node)
	_contact_shadow(v)
	v.x = x; v.z = z; v.heading = h
	v.traffic = traffic
	v.parked = not traffic
	v.radius = v.def["wid"] * 0.55
	update_circles(v)
	sync(v, 0.0)
	list.append(v)
	return v

static var blob_tex: ImageTexture
static var tyre_tex: ImageTexture

static func _soft_blob(size: int, power: float, squareness: float) -> ImageTexture:
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	for y in size:
		for x in size:
			var u := absf(x / float(size - 1) * 2.0 - 1.0)
			var w := absf(y / float(size - 1) * 2.0 - 1.0)
			var d := pow(pow(u, squareness) + pow(w, squareness), 1.0 / squareness)
			var a := pow(clampf(1.0 - d, 0.0, 1.0), power)
			img.set_pixel(x, y, Color(0, 0, 0, a))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

## Ambient-occlusion style contact shadows: a soft dark footprint under the body and a tight one under each tyre.
func _contact_shadow(v: Vehicle) -> void:
	if blob_tex == null:
		blob_tex = _soft_blob(64, 1.4, 3.0)
		tyre_tex = _soft_blob(32, 1.8, 2.0)
	var L: float = v.def["len"]
	var Wd: float = v.def["wid"]
	var body := Decal.new()
	body.texture_albedo = blob_tex
	body.size = Vector3(Wd + 0.5, 1.2, L + 0.6)
	body.position = Vector3(0, 0.3, 0)
	body.albedo_mix = 1.0
	body.modulate = Color(1, 1, 1, 0.72)
	body.upper_fade = 0.2
	body.lower_fade = 0.2
	body.cull_mask = 1  # only the ground, not the vehicle itself
	v.node.add_child(body)
	var wheels: Array = v.def["wheels"] if v.def.has("wheels") else {
		"car": [Vector3(0.72, 0, 1.22), Vector3(-0.72, 0, 1.22), Vector3(0.72, 0, -1.22), Vector3(-0.72, 0, -1.22)],
		"rickshaw": [Vector3(0, 0, 1.05), Vector3(0.62, 0, -0.85), Vector3(-0.62, 0, -0.85)],
		"bike": [Vector3(0, 0, 0.66), Vector3(0, 0, -0.63)],
		"truck": [Vector3(1.0, 0, 2.95), Vector3(-1.0, 0, 2.95), Vector3(0.85, 0, -1.95), Vector3(-0.85, 0, -1.95), Vector3(0.85, 0, -2.95), Vector3(-0.85, 0, -2.95)],
	}.get(v.type, [])
	for wp in wheels:
		var d := Decal.new()
		d.texture_albedo = tyre_tex
		var big: bool = v.type == "truck"
		d.size = Vector3(0.75 if big else 0.42, 0.8, 1.1 if big else 0.6)
		d.position = wp + Vector3(0, 0.2, 0)
		d.modulate = Color(1, 1, 1, 0.9)
		d.cull_mask = 1
		v.node.add_child(d)

## Respray one vehicle (its own copy of the paint material, other cars of the same model keep theirs).
func repaint(v: Vehicle, col: Color) -> void:
	for m in v.node.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		if mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var mat := mi.mesh.surface_get_material(s) as StandardMaterial3D
			if mat != null and mat.resource_name.begins_with("paint"):
				var mine := mat.duplicate() as StandardMaterial3D
				mine.albedo_color = col
				mi.set_surface_override_material(s, mine)

var tuned := {}
## Paint gets clear coat, glass is see-through, lamps light up at night, painted art shows from both sides.
func _tune_mat(mat: StandardMaterial3D) -> void:
	if tuned.has(mat):
		return
	tuned[mat] = true
	var n := mat.resource_name
	if n.begins_with("paint"):
		mat.clearcoat_enabled = true
		mat.clearcoat = 0.7
		mat.clearcoat_roughness = 0.12
	elif n.begins_with("glass"):
		mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		# tinted, reflective glass: you see the driver, not the window frames on the far side
		mat.albedo_color = Color(0.035, 0.045, 0.055, 0.8)
		mat.roughness = 0.02
		mat.metallic = 0.25
		mat.metallic_specular = 0.9
		mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	elif n.begins_with("glow") or n.begins_with("tail") or n.begins_with("amber"):
		mat.emission_enabled = true
		game.dn.emis_mats.append([mat, 3.0 if n.begins_with("glow") else 1.6])
	elif n.begins_with("art") or n.begins_with("canvas") or n.begins_with("plate"):
		mat.cull_mode = BaseMaterial3D.CULL_DISABLED
		mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	elif n.begins_with("chrome") or n.begins_with("chain"):
		mat.roughness = 0.12

func add_headlights(v: Vehicle) -> void:
	var front: float = v.def["len"] * 0.5
	var spread: float = 0.0 if v.type == "bike" or v.type == "rickshaw" else v.def["wid"] * 0.35
	for s in ([0.0] if spread == 0.0 else [-spread, spread]):
		var l := SpotLight3D.new()
		l.position = Vector3(s, 0.9, front)
		l.rotation = Vector3(-0.12, PI, 0)
		l.light_color = Color("fff1d0")
		l.spot_range = 30.0
		l.spot_angle = 32.0
		l.light_energy = 0.0
		l.shadow_enabled = false
		v.node.add_child(l)
		v.lights.append(l)

func update_circles(v: Vehicle) -> void:
	var L: float = v.def["len"]
	var wd: float = v.def["wid"]
	var n := maxi(1, roundi(L / wd))
	var r := wd * 0.55
	var fx := sin(v.heading)
	var fz := cos(v.heading)
	v.circ.clear()
	for i in n:
		var o := 0.0 if n == 1 else (float(i) / (n - 1) - 0.5) * (L - wd)
		v.circ.append(Vector3(v.x + fx * o, v.z + fz * o, r))

const ROAD_TOP := 0.045  # asphalt surface height, so tyres sit on the road instead of in it

func sync(v: Vehicle, t: float) -> void:
	var y := ROAD_TOP
	if v.type == "rickshaw" and absf(v.speed) > 1.0:
		y += absf(sin(t * 22.0 + v.x)) * 0.025
	v.node.position = Vector3(v.x, y, v.z)
	v.node.rotation = Vector3(0, v.heading, v.lean)

## Grip per vehicle type: how quickly sideways sliding is killed (higher = more planted).
const GRIP := {"car": 7.5, "rickshaw": 6.5, "bike": 9.0, "truck": 5.5}

## Player driving. inp: {thr (-1..1), steer (-1..1), brake (handbrake)}. Old keys f/b/l/r still work.
func drive(v: Vehicle, inp: Dictionary, dt: float) -> void:
	var D := v.def
	var fx := sin(v.heading)
	var fz := cos(v.heading)
	var fwd := Vector2(fx, fz)
	var right := Vector2(fz, -fx)
	# current forward / sideways speed from the velocity vector
	if v.vel == Vector2.ZERO and absf(v.speed) > 0.01:
		v.vel = fwd * v.speed
	var spd := v.vel.dot(fwd)
	var side := v.vel.dot(right)
	var thr: float = inp.get("thr", (1.0 if inp.get("f", false) else 0.0) - (1.0 if inp.get("b", false) else 0.0))
	var maxs: float = D["max"] * (1.0 + game.boost_mult())
	if thr > 0.05:
		if spd < -0.5:
			spd += D["brake"] * thr * dt          # pressing gas while rolling back = brake first
		else:
			spd += D["accel"] * thr * dt * (1.0 - clampf(spd / (maxs * 1.02), 0.0, 1.0)) * (1.25 if spd < 4.0 else 1.0)
	elif thr < -0.05:
		if spd > 0.5:
			spd -= D["brake"] * -thr * dt
		else:
			spd -= D["accel"] * 0.6 * -thr * dt   # reverse
	else:
		spd = U.damp(spd, 0.0, 0.45, dt)          # rolling resistance + engine braking
	var hand: bool = inp.get("brake", false)
	if hand:
		spd = U.damp(spd, 0.0, 1.6, dt)
	spd = clampf(spd, -D["max"] * 0.35, maxs)
	# steering: quick to turn in, quicker to straighten, softer at high speed
	var st := clampf((1.0 if inp.get("l", false) else 0.0) - (1.0 if inp.get("r", false) else 0.0) + float(inp.get("steer", 0.0)), -1.0, 1.0)
	var rate := 9.0 if absf(st) < absf(v.steer) or signf(st) != signf(v.steer) else 5.5
	v.steer = U.damp(v.steer, st, rate, dt)
	var low := clampf(absf(spd) / 3.5, 0.0, 1.0)
	var high := 1.0 - 0.45 * clampf(absf(spd) / float(D["max"]), 0.0, 1.0)
	var yaw: float = v.steer * D["turn"] * low * high * (1.4 if hand else 1.0) * signf(spd)
	v.heading += yaw * dt
	fx = sin(v.heading); fz = cos(v.heading)
	fwd = Vector2(fx, fz); right = Vector2(fz, -fx)
	# tyres pull the velocity towards where the vehicle points; the handbrake lets the back step out
	var grip: float = GRIP.get(v.type, 7.0) * float(D.get("grip_mult", 1.0)) * (0.3 if hand and absf(spd) > 6.0 else 1.0)
	side = U.damp(side, 0.0, grip, dt)
	v.vel = fwd * spd + right * side
	v.slip = side
	var nx := v.x + v.vel.x * dt
	var nz := v.z + v.vel.y * dt
	var off := maxf(0.0, D["len"] / 2.0 - D["wid"] / 2.0)
	var r: float = D["wid"] * 0.55
	var hit := false
	var hnx := 0.0
	var hnz := 0.0
	var offs := [off, -off] if off > 0.0 else [0.0]
	for _it in 2:
		for o in offs:
			var cx: float = nx + fx * o
			var cz: float = nz + fz * o
			var c := W.collide(cx, cz, r)
			if c[2]:
				nx += c[0] - cx; nz += c[1] - cz
				hit = true; hnx += c[3]; hnz += c[4]
	for ov in list:
		if ov == v or absf(ov.x - nx) > 12.0 or absf(ov.z - nz) > 12.0:
			continue
		for a in ov.circ:
			for o in offs:
				var cx2: float = nx + fx * o
				var cz2: float = nz + fz * o
				var dx: float = cx2 - a.x
				var dz: float = cz2 - a.y
				var d := sqrt(dx * dx + dz * dz)
				var m: float = a.z + r
				if d < m and d > 0.0001:
					nx += dx / d * (m - d); nz += dz / d * (m - d)
					hit = true; hnx += dx / d; hnz += dz / d
					if ov.traffic:
						ov.bumped = 1.5
	if hit:
		var l := maxf(0.0001, sqrt(hnx * hnx + hnz * hnz))
		var n := Vector2(hnx / l, hnz / l)
		var into := -v.vel.dot(n)
		if into > 0.0:
			# scrape along walls; only hard, head-on hits bounce back a little
			v.vel += n * into * (1.0 + (0.25 if into > 6.0 else 0.0))
			v.vel *= 0.92 if into < 4.0 else 0.7
		if into > 7.0 and v.crash_t <= 0.0:
			game.on_crash(into)
			v.crash_t = 0.6
	v.crash_t -= dt
	v.speed = v.vel.dot(fwd)
	v.x = nx; v.z = nz
	v.lean = U.damp(v.lean, -v.steer * D["lean"] * clampf(absf(v.speed) / 10.0, 0.0, 1.0) * signf(v.speed) - side * 0.01, 6.0, dt)
	update_circles(v)

# ---------------- traffic ----------------
class TrafficCar:
	var v: Vehicle
	var from := 0
	var to := 0
	var s := 0.0
	var L := 1.0
	var dx := 0.0
	var dz := 1.0
	var cruise := 10.0
	var blocked := 0.0
	var ghost := 0.0
	var honk := 3.0

var traffic: Array = []
var nodes: Array = []

func spawn_traffic(n: int) -> void:
	for nd in W.data["nodes"]:
		var outs: Array = []
		for o in nd["out"]:
			outs.append(int(o))
		nodes.append({"x": float(nd["x"]), "z": float(nd["z"]), "out": outs})
	var kinds := ["rickshaw", "rickshaw", "rickshaw", "car", "car", "bike", "bike", "rickshaw", "car", "truck"]
	for i in n:
		var type: String = kinds[i % kinds.size()]
		var a := (i * 7) % nodes.size()
		var outs: Array = nodes[a]["out"]
		var tc := TrafficCar.new()
		tc.from = a
		tc.to = outs[i % outs.size()]
		tc.s = randf_range(0.0, 40.0)
		tc.cruise = randf_range(7.0, 9.0) if type == "truck" else (randf_range(11.0, 14.0) if type == "bike" else randf_range(9.0, 12.5))
		tc.honk = randf_range(2.0, 8.0)
		var v := add(type, 0, 0, 0, i, true)
		add_headlights(v)
		var driver := Person.make("ped_%d" % (i % Person.PED_COUNT))
		driver.anim(0.0, 0.0, "drive", 0.0)
		driver.root.position = v.def["seat"]
		v.node.add_child(driver.root)
		driver.reach(v.node, v.def["hands"], v.def["feet"])
		tc.v = v
		_set_edge(tc)
		var tp := _target(tc)
		v.x = tp.x; v.z = tp.y; v.heading = atan2(tc.dx, tc.dz)
		update_circles(v)
		traffic.append(tc)

func _set_edge(t: TrafficCar) -> void:
	var A: Dictionary = nodes[t.from]
	var B: Dictionary = nodes[t.to]
	t.L = U.dist(A["x"], A["z"], B["x"], B["z"])
	t.dx = (B["x"] - A["x"]) / t.L
	t.dz = (B["z"] - A["z"]) / t.L

func _target(t: TrafficCar) -> Vector2:
	var A: Dictionary = nodes[t.from]
	var h := atan2(t.dx, t.dz)
	var lane := 4.2 if t.v.type == "bike" else 3.0
	return Vector2(A["x"] + t.dx * t.s + cos(h) * lane, A["z"] + t.dz * t.s - sin(h) * lane)

func update_traffic(dt: float, time: float, px: float, pz: float, pv: Vehicle, night: float) -> void:
	for t in traffic:
		var v: Vehicle = t.v
		var fx := sin(v.heading)
		var fz := cos(v.heading)
		var want: float = t.cruise
		if t.L - t.s < 12.0:
			want *= 0.6
		var block_d := 99.0
		var by_player := false
		var look: float = 4.0 + v.def["len"] / 2.0 + v.speed * 0.9
		var halfw: float = v.def["wid"] * 0.5
		var cands: Array = []
		if t.ghost <= 0.0:
			for o in traffic:
				if o != t and absf(o.v.x - v.x) < 30.0 and absf(o.v.z - v.z) < 30.0:
					for c in o.v.circ:
						cands.append([c, false])
		if pv != null:
			for c in pv.circ:
				cands.append([c, true])
		else:
			cands.append([Vector3(px, pz, 0.5), true])
		for ov in list:
			if ov.parked and absf(ov.x - v.x) < 25.0 and absf(ov.z - v.z) < 25.0:
				for c in ov.circ:
					cands.append([c, false])
		for cc in cands:
			var c: Vector3 = cc[0]
			var rx := c.x - v.x
			var rz := c.y - v.z
			var ah := rx * fx + rz * fz
			var sd := absf(rx * fz - rz * fx)
			if ah > 0.0 and ah < look + c.z and sd < halfw + c.z + 0.3 and ah < block_d:
				block_d = ah; by_player = cc[1]
		if block_d < 99.0:
			want = 0.0 if block_d < v.def["len"] / 2.0 + 2.0 else want * clampf((block_d - v.def["len"] / 2.0 - 2.0) / look, 0.0, 1.0)
			t.blocked += dt
		else:
			t.blocked = maxf(0.0, t.blocked - dt * 2.0)
		if v.bumped > 0.0:
			v.bumped -= dt; want = 0.0
		t.ghost -= dt
		if t.blocked > 6.0 and not by_player:
			t.ghost = 3.0; t.blocked = 0.0
		t.honk -= dt
		if t.honk < 0.0 and (t.blocked > 1.2 or randf() < dt * 0.02):
			var dd := U.dist(v.x, v.z, px, pz)
			if dd < 70.0:
				game.audio.horn(v.def["horn"], clampf(1.0 - dd / 70.0, 0.0, 1.0) * 0.8)
			t.honk = randf_range(3.0, 9.0)
		var acc := 3.5 if want > v.speed else 9.0
		v.speed = clampf(v.speed + signf(want - v.speed) * minf(absf(want - v.speed), acc * dt), 0.0, 30.0)
		t.s += v.speed * dt
		if t.s >= t.L:
			var outs: Array = []
			for o in nodes[t.to]["out"]:
				if o != t.from:
					outs.append(o)
			var nxt: int = U.pick(outs) if outs.size() > 0 else t.from
			t.s -= t.L; t.from = t.to; t.to = nxt
			_set_edge(t)
		var tp := _target(t)
		var ox := v.x
		var oz := v.z
		v.x = U.damp(v.x, tp.x, 4.0, dt); v.z = U.damp(v.z, tp.y, 4.0, dt)
		var mx := v.x - ox
		var mz := v.z - oz
		if mx * mx + mz * mz > 0.000001:
			v.heading = U.damp_angle(v.heading, atan2(mx, mz), 9.0, dt)
		v.lean = U.damp(v.lean, -U.wrap_angle(atan2(t.dx, t.dz) - v.heading) * 0.6, 4.0, dt) if v.type == "bike" else 0.0
		update_circles(v)
		if pv == null:
			for c in v.circ:
				var dx: float = px - c.x
				var dz: float = pz - c.y
				var d := sqrt(dx * dx + dz * dz)
				var m: float = c.z + 0.4
				if d < m and d > 0.0001:
					game.push_player(c.x + dx / d * m, c.y + dz / d * m)
		var vis := absf(v.x - px) < 230.0 and absf(v.z - pz) < 230.0
		v.node.visible = vis
		if vis:
			sync(v, time)
			for l in v.lights:
				(l as SpotLight3D).light_energy = night * 4.0
