class_name Npcs
extends RefCounted
## Pedestrians on sidewalks, standing/sitting NPCs, and pigeons that scatter.

const GREET := [["Assalam-o-Alaikum, Ali!", "Peace be upon you, Ali!"], ["Kya haal hai, jawan?", "How's it going, young man?"], ["Garmi bohat hai aaj!", "It's so hot today!"],
	["Bijli phir chali gayi yaar!", "The power's gone out again!"], ["Chai pi lo, thakaawat utar jaye gi.", "Have some chai, it will refresh you."],
	["Kal match dekha? Kamaal tha!", "Did you watch the match yesterday? Amazing!"], ["Lahore Lahore aye!", "Lahore is Lahore!"],
	["Oye Ali, cricket kab khelo ge?", "Hey Ali, when are you playing cricket?"], ["Aaj aasmaan patangon se bhara hai!", "The sky is full of kites today!"],
	["Bhai, Anarkali kidhar hai?", "Brother, which way to Anarkali?"], ["Aaj to biryani khaani hai.", "I'm having biryani today."], ["Khuda hafiz!", "Goodbye!"],
	["Pehle aap, pehle aap!", "After you, after you!"], ["Traffic dekho zara, tauba!", "Look at this traffic, my goodness!"], ["Petrol phir mehenga ho gaya!", "Petrol got pricier again!"],
	["Shaadi pe zaroor aana!", "Do come to the wedding!"], ["Mashallah, kya mausam hai!", "Mashallah, what weather!"], ["Beta, padhai kaisi chal rahi hai?", "Son, how are your studies going?"]]
const DODGE := [["Oye! Dekh ke chalao!", "Hey! Watch where you drive!"], ["Andha hai kya?!", "Are you blind?!"], ["Aaram se, bhai!", "Easy, brother!"], ["Meri jooti!", "My shoe!"], ["Ammi ko bataun ga!", "I'll tell your mum!"]]
const HIT := [["Haye! Meri kamar!", "Ouch! My back!"], ["Tauba tauba!", "Good grief!"], ["Police bulaun?!", "Shall I call the police?!"], ["Licence hai bhi?!", "Do you even have a licence?!"]]

class Ped:
	var p: Person
	var seg: Array
	var L := 1.0
	var t := 0.0
	var dir := 1.0
	var speed := 1.3
	var lat := 0.0
	var pause := 0.0
	var cool := 0.0
	var state := "walk"
	var vel := Vector3.ZERO
	var x := 0.0
	var y := 0.0
	var z := 0.0
	var heading := 0.0
	var timer := 0.0
	var spin := 0.0
	var look_t := 0.0

class Static:
	var p: Person
	var x := 0.0
	var z := 0.0
	var heading := 0.0
	var base := 0.0
	var pose := "idle"
	var lines: Array = []
	var cool := 0.0
	var talk_t := 0.0
	var busy := false

var game
var W: WorldData
var root: Node3D
var peds: Array = []
var statics: Array = []
var say_cool := 0.0
var people_meta: Array = []
var pig_mm: MultiMesh
var pigeons: Array = []

func setup(parent: Node3D, w: WorldData, g, models_json: Dictionary) -> void:
	W = w
	game = g
	root = Node3D.new()
	root.name = "People"
	parent.add_child(root)
	people_meta = models_json["people"]

func _ped_model() -> Array:
	var m: Dictionary = people_meta[randi() % people_meta.size()]
	while not String(m["name"]).begins_with("ped_"):
		m = people_meta[randi() % people_meta.size()]
	return [m["name"], 0.66 if m["kid"] else randf_range(0.95, 1.05), m["kid"], m["old"]]

func spawn_peds(n: int) -> void:
	var segs: Array = []
	var weights: Array = []
	var total := 0.0
	for s in W.data["walkSegs"]:
		var L := U.dist(s[0], s[1], s[2], s[3])
		if L < 6.0:
			continue
		var bz := 5.0 if absf(s[0] - 105.0) < 4.0 else (2.5 if s[0] > -130 and s[0] < 30 and s[1] > -70 and s[1] < 90 else 1.0)
		segs.append(s); weights.append(L * bz); total += L * bz
	for i in n:
		var r := randf() * total
		var k := 0
		while r > weights[k] and k < segs.size() - 1:
			r -= weights[k]; k += 1
		var mdl := _ped_model()
		var q := Ped.new()
		q.p = Person.make(mdl[0], mdl[1])
		root.add_child(q.p.root)
		q.seg = segs[k]
		q.L = U.dist(q.seg[0], q.seg[1], q.seg[2], q.seg[3])
		q.t = randf(); q.dir = 1.0 if randf() < 0.5 else -1.0
		q.speed = randf_range(1.6, 2.2) if mdl[2] else (randf_range(0.8, 1.1) if mdl[3] else randf_range(1.1, 1.6))
		q.lat = randf_range(-0.7, 0.7)
		var sp := _seg_pos(q)
		q.x = sp.x; q.z = sp.y; q.heading = sp.z
		peds.append(q)

func _seg_pos(q: Ped) -> Vector3:
	var s: Array = q.seg
	var dx: float = (s[2] - s[0]) / q.L
	var dz: float = (s[3] - s[1]) / q.L
	var t := clampf(q.t, 0.0, 1.0)
	return Vector3(s[0] + (s[2] - s[0]) * t - dz * q.lat, s[1] + (s[3] - s[1]) * t + dx * q.lat, atan2(dx * q.dir, dz * q.dir))

func update_peds(dt: float, time: float) -> void:
	say_cool -= dt
	var pl = game.player
	var px: float = pl.x
	var pz: float = pl.z
	var veh = pl.vehicle
	for q in peds:
		var near := absf(q.x - px) < 150.0 and absf(q.z - pz) < 150.0
		var dvis := absf(q.x - px) < 110.0 and absf(q.z - pz) < 110.0
		q.p.root.visible = dvis
		if not near:
			continue
		q.cool -= dt
		var close := absf(q.x - px) < 55.0 and absf(q.z - pz) < 55.0
		if q.state == "walk":
			if q.pause > 0.0:
				q.pause -= dt
			else:
				q.t += q.dir * q.speed * dt / q.L
				if q.t > 1.0 or q.t < 0.0:
					q.t = clampf(q.t, 0.0, 1.0); q.dir *= -1.0
					if randf() < 0.5:
						q.pause = randf_range(1.0, 4.0)
				elif randf() < dt * 0.03:
					q.pause = randf_range(2.0, 6.0)
			var sp := _seg_pos(q)
			var dp := U.dist(sp.x, sp.y, px, pz)
			if veh == null and dp < 1.1:
				q.pause = maxf(q.pause, 0.6)
			q.x = sp.x; q.z = sp.y; q.y = 0.0
			q.heading = U.damp_angle(q.heading, sp.z, 8.0, dt)
			if veh == null and dp < 3.5 and q.cool <= 0.0 and say_cool <= 0.0:
				var l: Array = U.pick(GREET)
				game.hud.say(_anchor(q), l[0], l[1], 3.2)
				q.cool = 25.0; say_cool = 3.5; q.look_t = 2.0
			if q.look_t > 0.0:
				q.look_t -= dt
				q.heading = U.damp_angle(q.heading, atan2(px - q.x, pz - q.z), 6.0, dt)
			if veh != null and absf(veh.speed) > 4.0:
				var d := U.dist(q.x, q.z, veh.x, veh.z)
				var sg := signf(veh.speed)
				var fx: float = sin(veh.heading) * sg
				var fz: float = cos(veh.heading) * sg
				var ahead: float = (q.x - veh.x) * fx + (q.z - veh.z) * fz
				var side: float = absf((q.x - veh.x) * fz - (q.z - veh.z) * fx)
				if d < veh.radius + 0.5:
					_knock(q, veh)
				elif ahead > 0.0 and ahead < 9.0 and side < 2.2 and q.cool < 20.0:
					q.state = "dodge"
					var s2 := 1.0 if ((q.x - veh.x) * fz - (q.z - veh.z) * fx) > 0.0 else -1.0
					q.vel = Vector3(fz * s2 * 7.0, 4.5, -fx * s2 * 7.0)
					var l2: Array = U.pick(DODGE)
					game.hud.say(_anchor(q), l2[0], l2[1], 3.0)
					q.cool = 25.0
			if close:
				q.p.anim(dt, 0.0 if q.pause > 0.0 else q.speed, "talk" if (q.look_t > 0.0 and q.pause > 0.0) else "walk", time)
		elif q.state == "dodge" or q.state == "fly":
			q.vel.y -= 18.0 * dt
			q.x += q.vel.x * dt; q.z += q.vel.z * dt; q.y += q.vel.y * dt
			var c := W.collide(q.x, q.z, 0.3)
			q.x = c[0]; q.z = c[1]
			if q.state == "fly":
				q.spin += dt * 9.0
			if q.y <= 0.0:
				q.y = 0.0; q.vel = Vector3(q.vel.x * 0.5, 0, q.vel.z * 0.5)
				if q.state == "fly":
					q.state = "down"; q.timer = 1.6
				else:
					q.state = "return"
			q.p.anim(dt, 0.0, "fall" if q.state == "fly" else "jump", time)
		elif q.state == "down":
			q.timer -= dt
			q.p.anim(dt, 0.0, "fall", time)
			if q.timer <= 0.0:
				q.state = "return"; q.spin = 0.0
		elif q.state == "return":
			var sp2 := _seg_pos(q)
			var d2 := U.dist(q.x, q.z, sp2.x, sp2.y)
			if d2 < 0.2:
				q.state = "walk"
			else:
				var kk := minf(1.0, q.speed * 1.4 * dt / d2)
				q.x += (sp2.x - q.x) * kk; q.z += (sp2.y - q.z) * kk
				q.heading = U.damp_angle(q.heading, atan2(sp2.x - q.x, sp2.y - q.z), 8.0, dt)
			q.p.anim(dt, q.speed * 1.4, "walk", time)
		q.p.root.position = Vector3(q.x, q.y, q.z)
		q.p.root.rotation = Vector3(sin(q.spin) * 0.6 if q.state == "fly" else 0.0, q.heading, 0)

func _anchor(q) -> Callable:
	return func() -> Vector3: return Vector3(q.x, 2.3 * q.p.scl, q.z)

func _knock(q: Ped, veh) -> void:
	q.state = "fly"
	var sp: float = absf(veh.speed)
	var sg := signf(veh.speed)
	q.vel = Vector3(sin(veh.heading) * sg * sp * 0.55, 3.0 + sp * 0.25, cos(veh.heading) * sg * sp * 0.55)
	q.spin = 0.0
	veh.speed *= 0.6
	game.audio.play("crash", 0.5)
	var l: Array = U.pick(HIT)
	game.hud.say(_anchor(q), l[0], l[1], 3.0)
	q.cool = 25.0

const PUNCHED := [["Oye! Maarta kyun hai?!", "Hey! Why are you hitting me?!"], ["Pagal ho gaya hai kya?!", "Have you lost it?!"],
	["Main tumhari Ammi ko bataunga!", "I'm telling your mum!"], ["Tameez seekho, larke!", "Learn some manners, boy!"]]

## Ali's punch: knock back any pedestrian just in front of him. Returns how many were hit.
func punch_hit(x: float, z: float, heading: float) -> int:
	var fx := sin(heading)
	var fz := cos(heading)
	var n := 0
	for q in peds:
		if q.state != "walk" and q.state != "return":
			continue
		var dx: float = q.x - x
		var dz: float = q.z - z
		var d := sqrt(dx * dx + dz * dz)
		if d < 1.35 and d > 0.01 and (dx * fx + dz * fz) / d > 0.45:
			q.state = "fly"
			q.vel = Vector3(fx * 3.2, 2.6, fz * 3.2)
			q.spin = 0.0
			var l: Array = U.pick(PUNCHED)
			game.hud.say(_anchor(q), l[0], l[1], 2.6)
			q.cool = 20.0
			n += 1
	return n

# ---------------- standing / sitting NPCs ----------------
func add_static(model_id: String, sc: float, x: float, z: float, heading: float, pose: String = "idle", lines: Array = []) -> Static:
	var s := Static.new()
	s.p = Person.make(model_id, sc)
	s.p.root.position = Vector3(x, 0, z)
	s.p.root.rotation.y = heading
	root.add_child(s.p.root)
	s.x = x; s.z = z; s.heading = heading; s.base = heading; s.pose = pose; s.lines = lines
	s.cool = randf() * 5.0
	statics.append(s)
	W.add_circle(x, z, 0.35, "npc")
	return s

func update_statics(dt: float, time: float) -> void:
	var px: float = game.player.x
	var pz: float = game.player.z
	for s in statics:
		var d := U.dist(s.x, s.z, px, pz)
		s.p.root.visible = d < 140.0
		if d > 140.0 or s.busy:
			continue
		if s.pose != "sit" and d < 7.0:
			s.heading = U.damp_angle(s.heading, atan2(px - s.x, pz - s.z), 4.0, dt)
		else:
			s.heading = U.damp_angle(s.heading, s.base, 2.0, dt)
		s.p.root.rotation.y = s.heading
		s.cool -= dt
		if s.lines.size() > 0 and d < 9.0 and s.cool <= 0.0 and game.player.vehicle == null and not game.hud.dialog_open:
			var l: Array = U.pick(s.lines)
			var ss = s
			game.hud.say(func() -> Vector3: return Vector3(ss.x, 2.35 * ss.p.scl, ss.z), l[0], l[1], 3.2)
			s.cool = randf_range(10.0, 18.0); s.talk_t = 2.2
		if s.talk_t > 0.0:
			s.talk_t -= dt
		if d < 60.0:
			s.p.anim(dt, 0.0, "sit" if s.pose == "sit" else ("wave" if s.pose == "wave" else ("talk" if s.talk_t > 0.0 else "idle")), time)

# ---------------- pigeons ----------------
func build_pigeons(spots: Array) -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var box := func(c: Vector3, s: Vector3, col: Color):
		var bm := BoxMesh.new()
		bm.size = s
		var arr := bm.get_mesh_arrays()
		var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var norms: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
		var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
		for i in idx:
			st.set_color(col)
			st.set_normal(norms[i])
			st.add_vertex(verts[i] + c)
	box.call(Vector3(0, 0.07, 0), Vector3(0.16, 0.14, 0.3), Color("8a8f99"))
	box.call(Vector3(0, 0.17, 0.13), Vector3(0.1, 0.1, 0.1), Color("6d7480"))
	box.call(Vector3(0.11, 0.1, 0), Vector3(0.08, 0.03, 0.22), Color("a3a8b1"))
	box.call(Vector3(-0.11, 0.1, 0), Vector3(0.08, 0.03, 0.22), Color("a3a8b1"))
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	pig_mm = MultiMesh.new()
	pig_mm.transform_format = MultiMesh.TRANSFORM_3D
	pig_mm.mesh = st.commit()
	pig_mm.instance_count = spots.size() * 10
	for sp in spots:
		for i in 10:
			var hx: float = sp[0] + randf_range(-3, 3)
			var hz: float = sp[1] + randf_range(-3, 3)
			pigeons.append({"h": Vector3(hx, 0.05, hz), "p": Vector3(hx, 0.05, hz), "v": Vector3.ZERO, "yaw": randf() * 6.0, "state": "peck", "t": randf() * 3.0})
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = pig_mm
	mmi.material_override = mat
	root.add_child(mmi)

func update_pigeons(dt: float, time: float, px: float, pz: float, running: bool) -> void:
	for i in pigeons.size():
		var b: Dictionary = pigeons[i]
		var p: Vector3 = b["p"]
		var d := U.dist(p.x, p.z, px, pz)
		var roll := 0.0
		var bob := 0.0
		if b["state"] == "peck":
			b["t"] -= dt
			if b["t"] < 0.0:
				b["t"] = randf_range(0.4, 2.0); b["yaw"] += randf_range(-1.5, 1.5)
			bob = maxf(0.0, sin(time * 9.0 + i)) * 0.03
			if d < (7.0 if running else 3.2):
				b["state"] = "fly"
				var a := atan2(p.x - px, p.z - pz) + randf_range(-0.6, 0.6)
				b["v"] = Vector3(sin(a) * 6.0, randf_range(5, 8), cos(a) * 6.0); b["yaw"] = a; b["t"] = randf_range(7, 11)
				if i % 10 == 0:
					game.audio.play("pigeons", 0.5)
		else:
			b["t"] -= dt
			var v: Vector3 = b["v"]
			v.y -= 1.2 * dt
			b["v"] = v
			p += v * dt
			p.y = maxf(0.05, p.y)
			if b["t"] < 0.0:
				var h: Vector3 = b["h"]
				p.x = U.damp(p.x, h.x, 0.8, dt); p.z = U.damp(p.z, h.z, 0.8, dt); p.y = U.damp(p.y, 0.05, 1.2, dt)
				if U.dist(p.x, p.z, h.x, h.z) < 0.4 and p.y < 0.15:
					b["state"] = "peck"; p.y = 0.05
			roll = sin(time * 30.0 + i) * 0.5
		b["p"] = p
		pig_mm.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(0, b["yaw"], roll), EULER_ORDER_YXZ), p + Vector3(0, bob, 0)))
