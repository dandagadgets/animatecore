class_name Missions
extends RefCounted
## Garam Naan, Rickshaw Wala, Gali Cricket, the 15 lost kites, plus mission markers and dialogue lines.

const NAMES := {"ammi": ["Ammi", "e6007e"], "naan": ["Naanwala Rafiq", "d7263d"], "ustad": ["Ustad Bashir", "c79200"], "bilal": ["Bilal", "00a19a"], "ali": ["Ali", "01411c"]}
const DESTS := [["Minar-e-Pakistan", 105, -84], ["Badshahi Masjid", -140, -146], ["Anarkali Bazaar", 105, 100], ["Delhi Gate", 40, 10], ["Lohari Gate", -50, 100], ["Canal Road", -60, 168], ["Mall Road", 220, -80], ["Liberty Chowk", 105, 202], ["Ravi kinara", 0, -215], ["Bhati Gate", -140, 10], ["Gulberg", 220, 202]]

var game
var W: WorldData
var root: Node3D
const ENABLED := false   # story missions are switched off: the city is free roam
var defs := {}
var done := {}
var active = null
var objective = null
var markers := {}
var obj_marker: Node3D
var ammi
var ustad
var bilal
var kids: Array = []
var kite_pickups: Array = []
var kites_found: Array = []
var cricket: Cricket

static func say(k: String, ur: String, en: String) -> Array:
	return [NAMES[k][0], ur, en, Color.html(NAMES[k][1])]

func setup(parent: Node3D, g) -> void:
	game = g
	W = g.W
	root = Node3D.new()
	root.name = "Missions"
	parent.add_child(root)
	defs = {
		"naan": {"title": "Garam Naan", "color": Color("ff7a2a"), "at": W.place("home"), "letter": "N"},
		"rickshaw": {"title": "Rickshaw Wala", "color": Color("ffcc00"), "at": W.place("stand"), "letter": "R"},
		"cricket": {"title": "Gali Cricket", "color": Color("14e0c8"), "at": W.place("cricket"), "letter": "C"},
	}
	var N = g.npcs
	var home := W.place("home")
	var stand := W.place("stand")
	var cr := W.place("cricket")
	ammi = N.add_static("ammi", 0.97, home.x - 1.2, home.y - 0.5, 0.0, "idle", [["Ali beta, idhar aao!", "Ali dear, come here!"]])
	ustad = N.add_static("ustad", 1.0, stand.x + 4, stand.y + 1.2, PI, "idle", [["Rickshaw chalao ge, Ali?", "Want to drive a rickshaw, Ali?"]])
	bilal = N.add_static("bilal", 0.66, cr.x, cr.y + 1.8, PI, "idle", [["Ali bhai! Ek match ho jaye?", "Ali bhai! How about a match?"]])
	kids = [N.add_static("kid_a", 0.66, cr.x + 6, cr.y - 2.4, -1.4), N.add_static("kid_b", 0.66, cr.x - 9, cr.y + 2.6, 1.6)]
	var T: Dictionary = W.places["tandoor"]
	var D: Dictionary = W.places["darzi"]
	var C: Dictionary = W.places["dhaba"]
	N.add_static("naanwala", 1.0, T["x"] - sin(T["face"]) * 1.4, T["z"] - cos(T["face"]) * 1.4, T["face"], "idle", [["Garma garam naan!", "Piping hot naan!"], ["Tandoori naan, kulcha, roghni!", "Tandoori naan, kulcha, roghni!"]])
	N.add_static("darzi", 1.0, D["x"] - sin(D["face"]) * 1.4, D["z"] - cos(D["face"]) * 1.4, D["face"], "idle", [["Naya jora silwa lo, Eid aa rahi hai!", "Get a new outfit stitched, Eid is coming!"]])
	N.add_static("chaiwala", 1.0, C["x"], C["z"] - 1.6, PI, "idle", [["Doodh patti, kadak!", "Milky tea, extra strong!"], ["Chai ho jaye?", "Fancy a chai?"]])
	for s in W.data["dhabaSeats"]:
		N.add_static("ped_%d" % (randi() % Person.PED_COUNT), 1.0, s[0], s[1] + 0.2, PI / 2 if randf() < 0.5 else -PI / 2, "sit", [["Siyasat ki baat na karo yaar.", "Let's not talk politics, man."], ["Chai thandi ho gayi!", "The chai went cold!"]])
	if not ENABLED:
		defs = {}   # no mission markers, prompts or map icons
	for k in defs:
		var m := pillar(defs[k]["color"], 26.0, 1.3)
		var at: Vector2 = defs[k]["at"]
		m.position = Vector3(at.x, 0, at.y)
		root.add_child(m)
		markers[k] = m
	obj_marker = pillar(Color("ffe14d"), 40.0, 2.2)
	obj_marker.visible = false
	root.add_child(obj_marker)
	_init_kites()
	cricket = Cricket.new()
	cricket.setup(self)

func pillar(col: Color, h: float, r: float) -> Node3D:
	var n := Node3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = r; cm.bottom_radius = r; cm.height = h
	cm.cap_top = false; cm.cap_bottom = false; cm.radial_segments = 24
	var mi := MeshInstance3D.new()
	mi.mesh = cm
	var sm := ShaderMaterial.new()
	sm.shader = load("res://shaders/pillar.gdshader")
	sm.set_shader_parameter("color", col)
	mi.material_override = sm
	mi.position.y = h / 2
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.add_child(mi)
	var tm := TorusMesh.new()
	tm.inner_radius = r * 0.85; tm.outer_radius = r * 1.12
	var ring := MeshInstance3D.new()
	ring.mesh = tm
	var rm := StandardMaterial3D.new()
	rm.albedo_color = col
	rm.emission_enabled = true
	rm.emission = col
	rm.emission_energy_multiplier = 1.5
	ring.material_override = rm
	ring.scale = Vector3(1, 0.15, 1)
	ring.position.y = 0.12
	ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.add_child(ring)
	n.set_meta("mat", sm)
	n.set_meta("ring", ring)
	return n

func start(k: String) -> void:
	var g = game
	if k == "naan":
		var cb := func():
			active = {"k": k, "stage": "tandoor"}
			var t: Dictionary = W.places["tandoor"]
			set_objective(Vector2(t["x"], t["z"]), "Anarkali Bazaar ke tandoor tak jao", "Go to the tandoor in Anarkali Bazaar")
		g.hud.show_dialog([
			say("ammi", "Ali beta! Ghar mein roti khatam ho gayi hai.", "Ali, my son! We're out of bread at home."),
			say("ammi", "Anarkali ke tandoor se garam naan le aao. Jaldi!", "Get hot naan from the tandoor in Anarkali. Quickly!"),
			say("ali", "Ji Ammi, abhi gaya aur abhi aaya!", "Yes Ammi, I'll be right back!"),
			say("ammi", "Bahar motorcycle khari hai, woh le jao. Aur dheere chalana!", "The motorbike's parked outside, take it. And drive slowly!"),
		], cb)
	elif k == "rickshaw":
		var cb := func():
			active = {"k": k, "stage": "getin", "count": 0, "earned": 0}
			var r = nearest_free("rickshaw")
			set_objective(Vector2(r.x, r.z) if r != null else W.place("stand"), "Rickshaw mein baitho", "Get in a rickshaw")
		g.hud.show_dialog([
			say("ustad", "Ali! Aaj mera driver chhutti pe hai.", "Ali! My driver's taken the day off."),
			say("ustad", "Rickshaw chalao, 3 savariyan pohnchao. Kamai aadhi aadhi!", "Drive a rickshaw and deliver 3 passengers. We split the fares!"),
			say("ali", "Pakka, Ustad ji! Lahore ki har gali mujhe pata hai.", "Deal, Ustad ji! I know every street in Lahore."),
		], cb)
	elif k == "cricket":
		var cb := func():
			active = {"k": k, "stage": "play"}
			clear_objective()
			cricket.begin()
		g.hud.show_dialog([
			say("bilal", "Ali bhai! Hamari team ko ek batsman chahiye.", "Ali bhai! Our team needs a batsman."),
			say("bilal", "12 gendein, 30 runs banao. Teen out, phir game khatam.", "12 balls, score 30 runs. Three outs and it is over."),
			say("bilal", "Aur suno: kisi ka sheesha toota to OUT. Gali ka qanoon hai!", "And listen: break someone's window and you're OUT. Street rules!"),
			say("ali", "Chalo phir! Aaj chhakke hi chhakke!", "Let's go! Nothing but sixes today!"),
		], cb)

func nearest_free(type: String):
	var best = null
	var bd := 1e9
	var p = game.player
	for v in game.vehicles.list:
		if not v.traffic and not v.occupied and v.type == type:
			var d := U.dist(v.x, v.z, p.x, p.z)
			if d < bd:
				bd = d; best = v
	return best

func set_objective(pos: Vector2, ur: String, en: String) -> void:
	objective = {"x": pos.x, "z": pos.y, "ur": ur, "en": en}
	var on_marker := false
	if active == null:
		for k in defs:
			if (defs[k]["at"] as Vector2).distance_to(pos) < 4.0:
				on_marker = true
	obj_marker.visible = not on_marker
	obj_marker.position = Vector3(pos.x, 0, pos.y)
	game.hud.objective(objective)

func clear_objective() -> void:
	objective = null
	obj_marker.visible = false
	game.hud.objective(null)

func finish(k: String, reward: int, title: String) -> void:
	done[k] = true
	active = null
	clear_objective()
	game.hud.timer(-1)
	game.add_money(reward)
	game.hud.toast(title, "%s  ·  +Rs %d" % [defs[k]["title"], reward], defs[k]["color"])
	game.audio.play("mission_win", 0.8)
	game.save()

func interactions() -> Array:
	var out: Array = []
	if active == null:
		for k in defs:
			var at: Vector2 = defs[k]["at"]
			out.append({"x": at.x, "z": at.y, "r": 3.2, "label": ("Dobara khelo: " if done.get(k, false) else "Mission: ") + defs[k]["title"], "act": start.bind(k), "veh": false})
	if active != null and active["k"] == "naan" and active["stage"] == "tandoor":
		var t: Dictionary = W.places["tandoor"]
		out.append({"x": t["x"], "z": t["z"], "r": 4.5, "label": "Naan khareedo (Rs 120)", "act": buy_naan, "veh": true})
	return out

func buy_naan() -> void:
	var cb := func():
		game.add_money(-120)
		active["stage"] = "home"; active["timer"] = 150.0; active["max"] = 150.0
		set_objective(W.place("home"), "Naan thanday honay se pehle ghar pohncho!", "Get home before the naan go cold!")
	game.hud.show_dialog([
		say("naan", "Aao Ali bhai! Chhe naan, garma garam. 120 rupay.", "Come, Ali bhai! Six naan, piping hot. Rs 120."),
		say("ali", "Yeh lo. Jaldi pack kar do, Ammi intezaar kar rahi hain!", "Here you go. Pack them fast, Ammi's waiting!"),
		say("naan", "Bhaag ke jao, naan thanday na ho jayein!", "Run, before the naan go cold!"),
	], cb)

func new_fare() -> void:
	var a: Dictionary = active
	var p = game.player
	var best := Vector2.ZERO
	var found := false
	for i in 40:
		var s: Array = U.pick(W.data["roadSegs"])
		var t := randf_range(0.2, 0.8)
		var x := lerpf(s[0], s[2], t)
		var z := lerpf(s[1], s[3], t)
		var d := U.dist(x, z, p.x, p.z)
		if d > 90.0 and d < 280.0:
			best = Vector2(x, z); found = true
			break
	if not found:
		var s0: Array = W.data["roadSegs"][0]
		best = Vector2(s0[0], s0[1])
	var pass_p := Person.make("ped_%d" % (randi() % Person.PED_COUNT))
	pass_p.root.position = Vector3(best.x, 0.12, best.y)
	root.add_child(pass_p.root)
	a["pass"] = pass_p; a["px"] = best.x; a["pz"] = best.y; a["stage"] = "pickup"
	set_objective(best, "Savari utha lo (ruk ke)", "Pick up the passenger (stop next to them)")

func update(dt: float, t: float) -> void:
	var g = game
	var p = g.player
	var a = active
	var cp: Vector3 = g.cam.global_position
	for k in markers:
		var m: Node3D = markers[k]
		m.visible = a == null
		(m.get_meta("ring") as Node3D).rotation.y += dt
		var fade := clampf((U.dist(cp.x, cp.z, m.position.x, m.position.z) - 5.0) / 20.0, 0.06, 1.0)
		(m.get_meta("mat") as ShaderMaterial).set_shader_parameter("strength", (0.75 + sin(t * 3.0) * 0.2) * fade)
	var of := clampf((U.dist(cp.x, cp.z, obj_marker.position.x, obj_marker.position.z) - 5.0) / 20.0, 0.06, 1.0)
	(obj_marker.get_meta("mat") as ShaderMaterial).set_shader_parameter("strength", of)
	_update_kites(dt, t)
	if a == null:
		return
	if a["k"] == "naan" and a["stage"] == "home":
		a["timer"] -= dt
		g.hud.timer(maxf(0.0, a["timer"]) / a["max"], ("Naan garam: %ds" % ceili(a["timer"])) if a["timer"] > 0.0 else "Naan thanday ho gaye!")
		var home := W.place("home")
		if U.dist(p.x, p.z, home.x, home.y) < 5.0 and not g.hud.dialog_open:
			g.hud.timer(-1)
			var hot: bool = a["timer"] > 0.0
			a["stage"] = "arrived"
			if p.vehicle != null:
				g.exit_vehicle(true)
			var lines: Array
			if hot:
				lines = [say("ammi", "Shabash mera beta! Garma garam naan!", "Well done, my son! Piping hot naan!"), say("ammi", "Chalo, haath dho lo. Khaana lag gaya hai.", "Go wash your hands. Dinner is served."), say("ali", "Ammi ke haath ka saalan, aur kya chahiye!", "Ammi's curry, what more could I want!")]
			else:
				lines = [say("ammi", "Yeh to thanday ho gaye... raste mein cricket khel rahe thay?", "These have gone cold... were you playing cricket on the way?"), say("ali", "Nahi Ammi, traffic tha! Qasam se!", "No Ammi, it was the traffic! I swear!")]
			g.hud.show_dialog(lines, finish.bind("naan", 300 if hot else 60, "Ammi khush ho gayin!" if hot else "Naan thanday..."))
	elif a["k"] == "rickshaw":
		var v = p.vehicle
		var in_r: bool = v != null and v.type == "rickshaw"
		var st: String = a["stage"]
		if st == "wait":
			a["wait"] -= dt
			if a["wait"] <= 0.0:
				if a["count"] >= 3:
					finish("rickshaw", 250, "Rickshaw Wala!")
				else:
					new_fare()
		elif st == "getin":
			if in_r:
				new_fare()
			else:
				var r = nearest_free("rickshaw")
				if r != null:
					objective["x"] = r.x; objective["z"] = r.z
					obj_marker.position = Vector3(r.x, 0, r.z)
		elif st == "pickup":
			var pp: Person = a["pass"]
			pp.anim(dt, 0.0, "wave", t)
			pp.root.rotation.y = atan2(p.x - a["px"], p.z - a["pz"])
			if not in_r:
				g.hud.hint("Rickshaw mein wapas baitho!", "Get back in the rickshaw!")
			elif U.dist(v.x, v.z, a["px"], a["pz"]) < 8.0 and absf(v.speed) < 3.0:
				root.remove_child(pp.root)
				v.node.add_child(pp.root)
				pp.root.position = v.def["pass"]
				pp.root.rotation = Vector3.ZERO
				pp.anim(0.0, 0.0, "sit", 0.0)
				var others: Array = DESTS.filter(func(d): return U.dist(d[1], d[2], v.x, v.z) > 140.0)
				var d: Array = U.pick(others if others.size() > 0 else DESTS)
				a["dest"] = d; a["stage"] = "drop"; a["t0"] = t
				a["dist"] = U.dist(d[1], d[2], v.x, v.z); a["par"] = a["dist"] / 9.0 + 25.0; a["crashes"] = 0
				g.hud.say(func() -> Vector3: return Vector3(v.x, 2.6, v.z), U.pick(["Bhai, %s chalo!" % d[0], "%s le chalo, jaldi!" % d[0], "Assalam-o-Alaikum. %s jana hai." % d[0]]), "To %s, please!" % d[0], 3.5)
				set_objective(Vector2(d[1], d[2]), "Savari ko %s pohnchao" % d[0], "Take the passenger to %s" % d[0])
		elif st == "drop":
			var el: float = t - a["t0"]
			var par: float = a["par"]
			g.hud.timer(clampf(1.0 - el / par, 0.0, 1.0), ("Tip time: %ds" % ceili(par - el)) if el < par else "Late! No tip")
			var d2: Array = a["dest"]
			if not in_r:
				g.hud.hint("Rickshaw mein wapas baitho!", "Get back in the rickshaw!")
			elif U.dist(v.x, v.z, d2[1], d2[2]) < 9.0 and absf(v.speed) < 3.0:
				var fare := roundi((60.0 + a["dist"] * 0.4) / 10.0) * 10
				var fast: bool = el < par and a["crashes"] < 2
				var tip := roundi(fare * 0.5 / 10.0) * 10 if fast else 0
				var pay := fare + tip
				var pp2: Person = a["pass"]
				pp2.root.queue_free()
				a["pass"] = null
				g.hud.timer(-1)
				a["count"] += 1; a["earned"] += pay
				g.add_money(roundi(pay / 2.0))
				var ln: Array
				if fast:
					ln = ["Waah! Kya speed hai, Formula One!", "Wow, what speed!"]
				elif a["crashes"] >= 2:
					ln = ["Agli baar bus le lun ga!", "Next time I'm taking the bus!"]
				else:
					ln = ["Shukriya bhai, Allah hafiz.", "Thanks brother, goodbye."]
				g.hud.say(func() -> Vector3: return Vector3(v.x, 2.6, v.z), ln[0], ln[1], 3.5)
				g.hud.toast("Kiraya: Rs %d%s" % [fare, (" + tip %d" % tip) if tip > 0 else ""], "Aapka hissa: Rs %d  ·  Savari %d/3" % [roundi(pay / 2.0), a["count"]], Color("ffcc00"))
				a["stage"] = "wait"; a["wait"] = 1.4 if a["count"] >= 3 else 1.2
	elif a["k"] == "cricket":
		cricket.update(dt)

func on_crash() -> void:
	var a = active
	if a != null and a["k"] == "rickshaw" and a["stage"] == "drop":
		a["crashes"] += 1
		var v = game.player.vehicle
		if v != null:
			var i := randi() % 3
			game.hud.say(func() -> Vector3: return Vector3(v.x, 2.6, v.z), ["Aaram se bhai! Jaan pyari hai!", "Ya Allah! Dheere!", "Rickshaw hai ya roller coaster?!"][i], ["Easy, brother! I value my life!", "Oh God! Slow down!", "Is this a rickshaw or a roller coaster?!"][i], 2.5)

# ---------------- lost kites ----------------
func _init_kites() -> void:
	var spots: Array = W.data["kiteSpots"]
	var km := Scenery.kite_mesh(1.4)
	for i in spots.size():
		var col := Color.html(Scenery.KITE_COLS[i % Scenery.KITE_COLS.size()])
		var n := Node3D.new()
		var k := MeshInstance3D.new()
		k.mesh = km
		var m := StandardMaterial3D.new()
		m.albedo_color = col
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		m.emission_enabled = true
		m.emission = col
		m.emission_energy_multiplier = 0.6
		k.material_override = m
		k.position.y = 1.6
		n.add_child(k)
		var pl := pillar(col, 4.0, 0.9)
		n.add_child(pl)
		n.position = Vector3(spots[i][0], 0, spots[i][1])
		root.add_child(n)
		kite_pickups.append({"node": n, "kite": k, "x": spots[i][0], "z": spots[i][1], "i": i, "got": false})

func apply_kites(found: Array) -> void:
	kites_found = []
	for f in found:
		kites_found.append(int(f))
	for k in kite_pickups:
		k["got"] = kites_found.has(k["i"])
		(k["node"] as Node3D).visible = not k["got"]

func _update_kites(dt: float, t: float) -> void:
	var p = game.player
	var r := 3.4 if p.vehicle != null else 2.2
	for k in kite_pickups:
		if k["got"]:
			continue
		var km: MeshInstance3D = k["kite"]
		km.rotation.y = t * 1.6 + k["i"]
		km.position.y = 1.6 + sin(t * 2.0 + k["i"]) * 0.25
		if U.dist(p.x, p.z, k["x"], k["z"]) < r:
			k["got"] = true
			(k["node"] as Node3D).visible = false
			kites_found.append(k["i"])
			game.audio.play("kite_pickup", 0.8)
			var n := kites_found.size()
			var total := kite_pickups.size()
			if n >= total:
				game.add_money(1500)
				game.hud.toast("PATANG BAAZ!", "Saari %d patangein mil gayin! +Rs 1500" % total, Color("e6007e"))
				game.audio.play("mission_win", 0.8)
			else:
				game.add_money(50)
				game.hud.toast("Patang mil gayi!", "%d/%d  ·  +Rs 50" % [n, total], Color("e6007e"))
			game.save()
