class_name Jobs
extends RefCounted
## Repeatable jobs, open at any time and separate from the story missions:
##   Rickshaw Savari - taxi fares from the rickshaw stand, one after another until Ali leaves the rickshaw.
##   Naan Delivery   - Rafiq's tandoor sends 2-4 orders at a time to doors around the city, against the clock.
##   Chai Tray       - carry tea on foot from the dhaba to nearby shops; running and jumping spill it.
## Press E at a job's marker to start. Pay grows with an unbroken streak; totals and best streaks are saved.

const ENABLED := true
const DEFS := {
	"savari": {"title": "Rickshaw Savari", "en": "Taxi fares", "color": "ffcc00", "letter": "R"},
	"naan": {"title": "Naan Delivery", "en": "Delivery runs", "color": "ff7a2a", "letter": "N"},
	"chai": {"title": "Chai Tray", "en": "Tea on foot", "color": "14e0c8", "letter": "Ch"},
}
const QUIT_TIME := 12.0      # seconds out of the rickshaw before a savari shift ends
const GETIN_TIME := 90.0     # seconds to find a rickshaw after taking the job

var game
var W: WorldData
var root: Node3D
var spots := {}              # job -> Vector2 where it starts
var markers := {}            # job -> pillar
var stats := {}              # job -> {"runs", "best", "streak", "earned"}
var active = null            # running job: {"k", "stage", "n", "earned", ...}
var objective = null         # {"x", "z", "ur", "en"} for the HUD arrow and the map
var obj_marker: Node3D
var drops: Array = []        # naan / chai customers: {"x", "z", "p": Person, "pillar", "done", "i", "heading"}
var leaving: Array = []      # customers going back inside after a drop: [Person, seconds left]
var bike_doors: Array = []   # doors a bike can pull up to (next to a road)
var walk_doors: Array = []   # every door (for the chai tray)
var was_air := false

func setup(parent: Node3D, g) -> void:
	game = g
	W = g.W
	root = Node3D.new()
	root.name = "Jobs"
	parent.add_child(root)
	load_state({})
	if not ENABLED:
		return
	var T: Dictionary = W.places["tandoor"]
	var tf: float = T["face"]
	var C := W.place("dhaba")
	spots["savari"] = W.place("stand")
	spots["naan"] = W.free_spot(T["x"] + sin(tf) * 2.6, T["z"] + cos(tf) * 2.6, 0.5)
	spots["chai"] = W.free_spot(C.x, C.y - 4.2, 0.5)
	for k in spots:
		var m: Node3D = g.missions.pillar(Color(DEFS[k]["color"]), 22.0, 1.1)
		m.position = Vector3(spots[k].x, 0, spots[k].y)
		root.add_child(m)
		markers[k] = m
	obj_marker = g.missions.pillar(Color("ffe14d"), 40.0, 2.2)
	obj_marker.visible = false
	root.add_child(obj_marker)
	# Rafiq's delivery bike waits on the bazaar street in front of the tandoor
	var bs := W.free_spot(T["x"] + sin(tf) * 5.5, T["z"] + cos(tf) * 5.5 - 4.0, 1.0)
	var bike = g.vehicles.add("bike", bs.x, bs.y, 0.0, 0)
	g.vehicles.add_headlights(bike)
	g.vfx.exhaust(bike)
	for i in g.interiors.doors.size():
		var d: Array = g.interiors.doors[i]
		var at: Vector2 = d[0]
		walk_doors.append(d)
		if g.interiors._road_dist(at.x, at.y) < 3.5:
			bike_doors.append(d)

func load_state(d: Dictionary) -> void:
	for k in DEFS:
		var s: Dictionary = d.get(k, {})
		stats[k] = {"runs": int(s.get("runs", 0)), "best": int(s.get("best", 0)), "streak": int(s.get("streak", 0)), "earned": int(s.get("earned", 0))}

## Stops whatever job is running without paying (new game, test resets).
func cancel() -> void:
	if active != null:
		_cleanup()
	active = null

# ---------------- starting ----------------
func interactions() -> Array:
	var out: Array = []
	if not ENABLED or active != null or game.missions.active != null:
		return out
	var v = game.player.vehicle
	for k in spots:
		var at: Vector2 = spots[k]
		var from_veh: bool = k == "naan" or (k == "savari" and v != null and v.type == "rickshaw")
		out.append({"x": at.x, "z": at.y, "r": 3.2 if v == null else 6.5, "label": "Kaam: %s · %s" % [DEFS[k]["title"], DEFS[k]["en"]], "act": start.bind(k), "veh": from_veh})
	return out

func start(k: String) -> void:
	var s: Dictionary = stats[k]
	var first: bool = s["runs"] == 0
	var lines: Array
	var cb: Callable
	if k == "savari":
		lines = [Missions.say("ustad", "Shift lagao ge, Ali? Rickshaw lo, savariyan uthao.", "Want a shift, Ali? Take a rickshaw and pick up fares.")]
		if first:
			lines.append(Missions.say("ustad", "Waqt pe pohnchao to tip, lagataar pohnchao to bonus.", "On time earns a tip, one after another earns a bonus."))
			lines.append(Missions.say("ustad", "Rickshaw se utar gaye to shift khatam. Samjhe?", "Get out of the rickshaw and the shift is over. Got it?"))
		lines.append(Missions.say("ali", "Samajh gaya, Ustad ji!", "Got it, Ustad ji!"))
		cb = _start_savari
	elif k == "naan":
		var n := _naan_count()
		lines = [Missions.say("naan", "Ali bhai! %d order tayyar hain, garma garam." % n, "Ali bhai! %d orders ready, piping hot." % n)]
		if first:
			lines.append(Missions.say("naan", "Mera motorcycle bahar khara hai. Naan thanday na hon!", "My motorbike's outside. Don't let the naan go cold!"))
		lines.append(Missions.say("ali", "Abhi pohnchata hoon!", "On my way!"))
		cb = _start_naan
	else:
		var n := _chai_count()
		lines = [["Chaiwala", "%d cup chai, aas paas ki dukaanon pe. Jaldi!" % n, "%d cups of chai for the shops nearby. Quick!" % n, Color("00a19a")]]
		if first:
			lines.append(["Chaiwala", "Bhaago to sambhal ke, aur gaari mein nahi! Chai giri to paise kate.", "Careful if you run, and no vehicles! Spill it and you lose money.", Color("00a19a")])
		lines.append(Missions.say("ali", "Ek boond nahi giregi!", "Not a single drop!"))
		cb = _start_chai
	game.hud.show_dialog(lines, cb)

func _start_savari() -> void:
	active = {"k": "savari", "stage": "getin", "n": 0, "earned": 0, "wait": 0.0, "out_t": 0.0, "pass": null}
	var v = game.player.vehicle
	if v != null and v.type == "rickshaw":
		_new_fare()
	else:
		var r = game.missions.nearest_free("rickshaw")
		set_objective(Vector2(r.x, r.z) if r != null else spots["savari"], "Rickshaw mein baitho", "Get in a rickshaw")

func _naan_count() -> int:
	return 2 + mini(int(stats["naan"]["streak"]), 2)

func _chai_count() -> int:
	return 1 + mini(int(stats["chai"]["streak"]), 2)

func _start_naan() -> void:
	var n := _naan_count()
	var from: Vector2 = spots["naan"]
	var picks := _pick_doors(bike_doors, from, n, 60.0, 240.0, 35.0)
	var route := _make_drops(picks, from, Color(DEFS["naan"]["color"]))
	var limit := route * 1.45 / 10.0 + 12.0 * picks.size() + 15.0
	active = {"k": "naan", "stage": "drops", "n": 0, "earned": 0, "timer": limit, "max": limit}
	_aim_nearest("Naan pohnchao", "Deliver the naan")

func _start_chai() -> void:
	var n := _chai_count()
	var from: Vector2 = spots["chai"]
	var picks := _pick_doors(walk_doors, from, n, 22.0, 95.0, 14.0)
	var route := _make_drops(picks, from, Color(DEFS["chai"]["color"]))
	var limit := route * 1.3 / 2.9 + 8.0 * picks.size() + 6.0
	active = {"k": "chai", "stage": "drops", "n": 0, "earned": 0, "timer": limit, "max": limit, "tray": 100.0}
	was_air = false
	_aim_nearest("Chai pohnchao", "Deliver the chai")

## Up to n doors between dmin and dmax metres from `from`, at least `gap` metres apart.
func _pick_doors(cands: Array, from: Vector2, n: int, dmin: float, dmax: float, gap: float) -> Array:
	var pool: Array = []
	for d in cands:
		var dd: float = (d[0] as Vector2).distance_to(from)
		if dd > dmin and dd < dmax:
			pool.append(d)
	pool.shuffle()
	var out: Array = []
	for d in pool:
		var ok := true
		for o in out:
			if (o[0] as Vector2).distance_to(d[0]) < gap:
				ok = false
				break
		if ok:
			out.append(d)
			if out.size() >= n:
				break
	return out

## Puts a waiting customer and a small pillar at each door; returns the nearest-neighbour route length.
func _make_drops(picks: Array, from: Vector2, col: Color) -> float:
	drops = []
	for i in picks.size():
		var d: Array = picks[i]
		var door: Vector2 = d[0]
		var h: float = float(d[1]) + PI
		# the customer waits a step out from the door, in front of the marker beam
		var at := W.free_spot(door.x + sin(h) * 1.3, door.y + cos(h) * 1.3, 0.35)
		var p := Person.make("ped_%d" % (randi() % Person.PED_COUNT))
		p.root.position = Vector3(at.x, 0.06, at.y)
		p.root.rotation.y = h
		root.add_child(p.root)
		var pl: Node3D = game.missions.pillar(col, 9.0, 0.55)
		pl.position = Vector3(door.x, 0, door.y)
		root.add_child(pl)
		drops.append({"x": at.x, "z": at.y, "p": p, "pillar": pl, "done": false, "i": i, "heading": h})
	var route := 0.0
	var cur := from
	var left: Array = picks.duplicate()
	while left.size() > 0:
		var bi := 0
		for j in left.size():
			if (left[j][0] as Vector2).distance_to(cur) < (left[bi][0] as Vector2).distance_to(cur):
				bi = j
		route += (left[bi][0] as Vector2).distance_to(cur)
		cur = left[bi][0]
		left.remove_at(bi)
	return route

# ---------------- objective ----------------
func set_objective(pos: Vector2, ur: String, en: String, show_pillar: bool = true) -> void:
	objective = {"x": pos.x, "z": pos.y, "ur": ur, "en": en}
	obj_marker.visible = show_pillar
	obj_marker.position = Vector3(pos.x, 0, pos.y)
	game.hud.objective(objective)

func clear_objective() -> void:
	objective = null
	obj_marker.visible = false
	game.hud.objective(null)

func _aim_nearest(ur: String, en: String) -> void:
	var mp: Vector2 = game.map_pos()
	var best = null
	var bd := 1e9
	for d in drops:
		if not d["done"]:
			var dd := U.dist(d["x"], d["z"], mp.x, mp.y)
			if dd < bd:
				bd = dd
				best = d
	if best == null:
		return
	var left := drops.filter(func(q): return not q["done"]).size()
	if objective == null or objective["x"] != best["x"] or objective["z"] != best["z"]:
		set_objective(Vector2(best["x"], best["z"]), "%s (%d baqi)" % [ur, left], "%s (%d left)" % [en, left], false)

## Map icons: job stands when nothing is running, otherwise the numbered drops or the objective.
func icons() -> Array:
	var out: Array = []
	if not ENABLED:
		return out
	if active == null:
		if game.missions.active == null:
			for k in spots:
				out.append({"x": spots[k].x, "z": spots[k].y, "c": Color(DEFS[k]["color"]), "l": DEFS[k]["letter"], "pin": true})
		return out
	if drops.size() > 0:
		for d in drops:
			if not d["done"]:
				out.append({"x": d["x"], "z": d["z"], "c": Color(DEFS[active["k"]]["color"]), "l": str(d["i"] + 1), "pin": true})
	elif objective != null:
		out.append({"x": objective["x"], "z": objective["z"], "c": Color("ffe14d"), "l": "!", "pin": true})
	return out

# ---------------- every frame ----------------
func _pulse(m: Node3D, cp: Vector3, t: float, dt: float, base: float = 0.75) -> void:
	(m.get_meta("ring") as Node3D).rotation.y += dt
	var fade := clampf((U.dist(cp.x, cp.z, m.position.x, m.position.z) - 5.0) / 20.0, 0.06, 1.0)
	(m.get_meta("mat") as ShaderMaterial).set_shader_parameter("strength", (base + sin(t * 3.0) * 0.2) * fade)

func update(dt: float, t: float) -> void:
	if not ENABLED:
		return
	var cp: Vector3 = game.cam.global_position
	var idle: bool = active == null and game.missions.active == null
	for k in markers:
		var m: Node3D = markers[k]
		m.visible = idle
		if idle:
			_pulse(m, cp, t, dt)
	if obj_marker.visible:
		_pulse(obj_marker, cp, t, dt, 1.0)
	var p = game.player
	for d in drops:
		if d["done"]:
			continue
		var pr: Person = d["p"]
		var dd := U.dist(p.x, p.z, d["x"], d["z"])
		pr.root.visible = dd < 160.0
		if dd < 60.0:
			var want: float = atan2(p.x - d["x"], p.z - d["z"]) if dd < 25.0 else d["heading"]
			pr.root.rotation.y = U.damp_angle(pr.root.rotation.y, want, 4.0, dt)
			pr.anim(dt, 0.0, "wave" if dd < 25.0 else "idle", t)
		_pulse(d["pillar"], cp, t, dt)
	for i in range(leaving.size() - 1, -1, -1):
		var l: Array = leaving[i]
		l[1] -= dt
		(l[0] as Person).anim(dt, 0.0, "talk", t)
		if l[1] <= 0.0:
			(l[0] as Person).root.queue_free()
			leaving.remove_at(i)
	if active == null:
		return
	match active["k"]:
		"savari": _update_savari(dt, t)
		"naan": _update_drops(dt, t)
		"chai": _update_drops(dt, t)

func on_crash() -> void:
	var a = active
	if a == null or a["k"] != "savari" or a["stage"] != "drop":
		return
	a["crashes"] += 1
	var v = game.player.vehicle
	if v != null:
		var i := randi() % 3
		game.hud.say(func() -> Vector3: return Vector3(v.x, 2.6, v.z), ["Aaram se bhai! Jaan pyari hai!", "Ya Allah! Dheere!", "Rickshaw hai ya roller coaster?!"][i], ["Easy, brother! I value my life!", "Oh God! Slow down!", "Is this a rickshaw or a roller coaster?!"][i], 2.5)

# ---------------- rickshaw savari ----------------
func _new_fare() -> void:
	var a: Dictionary = active
	var p = game.player
	var best := Vector2.ZERO
	var found := false
	for i in 60:
		var s: Array = U.pick(W.data["roadSegs"])
		var t := randf_range(0.15, 0.85)
		var x := lerpf(s[0], s[2], t)
		var z := lerpf(s[1], s[3], t)
		var d := U.dist(x, z, p.x, p.z)
		if d > 45.0 and d < 190.0 and not W.blocked(x, z, 0.4):
			best = Vector2(x, z)
			found = true
			break
	if not found:
		var s0: Array = W.data["roadSegs"][0]
		best = Vector2(s0[0], s0[1])
	var pp := Person.make("ped_%d" % (randi() % Person.PED_COUNT))
	pp.root.position = Vector3(best.x, 0.06, best.y)
	root.add_child(pp.root)
	a["pass"] = pp; a["px"] = best.x; a["pz"] = best.y; a["stage"] = "pickup"
	set_objective(best, "Savari utha lo (ruk ke)", "Pick up the passenger (stop next to them)")

func _update_savari(dt: float, t: float) -> void:
	var a: Dictionary = active
	var g = game
	var p = g.player
	var v = p.vehicle
	var in_r: bool = v != null and v.type == "rickshaw"
	var st: String = a["stage"]
	if st == "getin":
		a["wait"] += dt
		if in_r:
			_new_fare()
		elif a["wait"] > GETIN_TIME:
			_end("Ustad naraz!", "Rickshaw tak hi nahi pohnche · Shift cancelled")
		else:
			var r = g.missions.nearest_free("rickshaw")
			if r != null and objective != null:
				objective["x"] = r.x; objective["z"] = r.z
				obj_marker.position = Vector3(r.x, 0, r.z)
		return
	if in_r:
		a["out_t"] = 0.0
	else:
		a["out_t"] += dt
		var left: float = QUIT_TIME - a["out_t"]
		g.hud.hint("Rickshaw mein wapas baitho: %ds" % ceili(left), "Back in, or the shift ends")
		if left <= 0.0:
			_end("Shift khatam", "")
			return
	if st == "wait":
		a["wait"] -= dt
		if a["wait"] <= 0.0:
			_new_fare()
	elif st == "pickup":
		var pp: Person = a["pass"]
		pp.anim(dt, 0.0, "wave", t)
		pp.root.rotation.y = atan2(p.x - a["px"], p.z - a["pz"])
		if in_r and U.dist(v.x, v.z, a["px"], a["pz"]) < 8.0 and absf(v.speed) < 3.0:
			pp.root.get_parent().remove_child(pp.root)
			v.node.add_child(pp.root)
			pp.root.position = v.def["pass"]
			pp.root.rotation = Vector3.ZERO
			pp.anim(0.0, 0.0, "sit", 0.0)
			var others: Array = Missions.DESTS.filter(func(d): return U.dist(d[1], d[2], v.x, v.z) > 120.0)
			var d: Array = U.pick(others if others.size() > 0 else Missions.DESTS)
			a["dest"] = d; a["stage"] = "drop"; a["t0"] = t; a["veh"] = v
			a["dist"] = U.dist(d[1], d[2], v.x, v.z); a["par"] = a["dist"] / 9.0 + 25.0; a["crashes"] = 0
			g.hud.say(func() -> Vector3: return Vector3(v.x, 2.6, v.z), U.pick(["Bhai, %s chalo!" % d[0], "%s le chalo, jaldi!" % d[0], "Assalam-o-Alaikum. %s jana hai." % d[0]]), "To %s, please!" % d[0], 3.5)
			set_objective(Vector2(d[1], d[2]), "Savari ko %s pohnchao" % d[0], "Take the passenger to %s" % d[0])
	elif st == "drop":
		var el: float = t - a["t0"]
		var par: float = a["par"]
		var streak: int = stats["savari"]["streak"]
		g.hud.timer(clampf(1.0 - el / par, 0.0, 1.0), ("Tip time: %ds%s" % [ceili(par - el), ("  ·  Lagataar %d" % streak) if streak > 0 else ""]) if el < par else "Late! No tip")
		var d2: Array = a["dest"]
		if in_r and U.dist(v.x, v.z, d2[1], d2[2]) < 9.0 and absf(v.speed) < 3.0:
			var fare := roundi((60.0 + a["dist"] * 0.4) / 10.0) * 10
			var fast: bool = el < par and a["crashes"] < 2
			var tip := roundi(fare * 0.5 / 10.0) * 10 if fast else 0
			var s: Dictionary = stats["savari"]
			s["streak"] = s["streak"] + 1 if fast else 0
			var bonus: int = mini(maxi(s["streak"] - 1, 0), 5) * 20
			var pay: int = fare + tip + bonus
			(a["pass"] as Person).root.queue_free()
			a["pass"] = null
			g.hud.timer(-1)
			a["n"] += 1
			_pay("savari", pay)
			var ln: Array
			if fast:
				ln = ["Waah! Kya speed hai, Formula One!", "Wow, what speed!"]
			elif a["crashes"] >= 2:
				ln = ["Agli baar bus le lun ga!", "Next time I'm taking the bus!"]
			else:
				ln = ["Shukriya bhai, Allah hafiz.", "Thanks brother, goodbye."]
			g.hud.say(func() -> Vector3: return Vector3(v.x, 2.6, v.z), ln[0], ln[1], 3.5)
			var extra := ""
			if tip > 0: extra += "  ·  Tip %d" % tip
			if bonus > 0: extra += "  ·  Lagataar bonus %d" % bonus
			g.hud.toast("Kiraya: +Rs %d" % pay, "Savari %d  ·  Fare %d%s" % [a["n"], fare, extra], Color(DEFS["savari"]["color"]))
			a["stage"] = "wait"; a["wait"] = 1.2
			clear_objective()

# ---------------- naan delivery / chai tray ----------------
func _update_drops(dt: float, t: float) -> void:
	var a: Dictionary = active
	var k: String = a["k"]
	var g = game
	var p = g.player
	var v = p.vehicle
	a["timer"] -= dt
	if k == "chai":
		if v != null:
			a["tray"] = 0.0
		elif p.y > 0.05 and not was_air:
			a["tray"] -= 12.0
		elif Vector2(p.vx, p.vz).length() > 3.2:
			a["tray"] -= dt * 3.0
		was_air = p.y > 0.05
		a["tray"] = maxf(a["tray"], 0.0)
		if a["tray"] <= 0.0:
			g.audio.play("glass_break", 0.5)
			_end("Chai gir gayi!", "Tray khaali · The tray is empty", false)
			return
	if a["timer"] <= 0.0:
		_end("Naan thanday ho gaye!" if k == "naan" else "Chai thandi ho gayi!", "Baqi order cancel · Remaining orders cancelled", false)
		return
	var tl := ceili(a["timer"])
	if k == "naan":
		g.hud.timer(a["timer"] / a["max"], "Naan garam: %ds  ·  %d/%d" % [tl, a["n"], drops.size()])
	else:
		g.hud.timer(a["timer"] / a["max"], "Chai garam: %ds  ·  Tray %d%%  ·  %d/%d" % [tl, roundi(a["tray"]), a["n"], drops.size()])
	if k == "naan":
		_aim_nearest("Naan pohnchao", "Deliver the naan")
	else:
		_aim_nearest("Chai pohnchao", "Deliver the chai")
	for d in drops:
		if d["done"]:
			continue
		var ok := false
		if v != null:
			ok = k == "naan" and U.dist(v.x, v.z, d["x"], d["z"]) < 9.0 and absf(v.speed) < 4.0
		else:
			ok = U.dist(p.x, p.z, d["x"], d["z"]) < 2.6
		if ok:
			_deliver(d)
			break

func _deliver(d: Dictionary) -> void:
	var a: Dictionary = active
	var k: String = a["k"]
	var g = game
	d["done"] = true
	(d["pillar"] as Node3D).queue_free()
	var pr: Person = d["p"]
	leaving.append([pr, 2.5])
	a["n"] += 1
	var s: Dictionary = stats[k]
	var frac: float = a["timer"] / a["max"]
	var pay: int
	var sub: String
	if k == "naan":
		var tip := 20 if frac > 0.35 else 0
		pay = 70 + mini(s["streak"], 5) * 10 + tip
		sub = "Order %d/%d%s" % [a["n"], drops.size(), "  ·  Tip 20" if tip > 0 else ""]
		var ln: Array = U.pick([["Waah, abhi tak garam hain!", "Wow, still hot!"], ["Shukriya beta, Allah khush rakhe.", "Thank you son, God bless."], ["Bas? Do aur hote to maza aata!", "That's all? Two more would've been great!"]])
		g.hud.say(func() -> Vector3: return Vector3(d["x"], 2.35, d["z"]), ln[0], ln[1], 3.0)
	else:
		var tray: float = a["tray"]
		var tip := 20 if tray >= 75.0 else (10 if tray >= 45.0 else 0)
		pay = 30 + mini(s["streak"], 5) * 5 + tip
		sub = "Cup %d/%d  ·  Tray %d%%%s" % [a["n"], drops.size(), roundi(tray), ("  ·  Tip %d" % tip) if tip > 0 else ""]
		var ln: Array = [["Waah, kadak chai!", "Ah, strong chai!"], ["Aadhi to raste mein gira di!", "Half of it is on the street!"]][0 if tray >= 45.0 else 1]
		g.hud.say(func() -> Vector3: return Vector3(d["x"], 2.35, d["z"]), ln[0], ln[1], 3.0)
	_pay(k, pay)
	g.hud.toast("+Rs %d" % pay, sub, Color(DEFS[k]["color"]), 2.0)
	if a["n"] >= drops.size():
		var bonus := 40 * drops.size() if k == "naan" else 25 * drops.size()
		s["streak"] += 1
		_pay(k, bonus, false)
		_end("Saare order pohnch gaye!" if k == "naan" else "Saari chai pohnch gayi!", "Bonus Rs %d" % bonus, true)
	else:
		objective = null
		g.audio.play("kite_pickup", 0.6)

func _pay(k: String, amount: int, count: bool = true) -> void:
	game.add_money(amount)
	active["earned"] += amount
	stats[k]["earned"] += amount
	if count:
		stats[k]["runs"] += 1

# ---------------- ending ----------------
func _cleanup() -> void:
	var a: Dictionary = active
	if a.get("pass") != null:
		(a["pass"] as Person).root.queue_free()
		a["pass"] = null
	for d in drops:
		if not d["done"]:
			(d["pillar"] as Node3D).queue_free()
			leaving.append([d["p"], 1.5])
	drops = []
	clear_objective()
	game.hud.timer(-1)

## ok = true for a fully delivered naan/chai round; false breaks the streak.
func _end(title: String, note: String, ok: bool = true) -> void:
	var a: Dictionary = active
	var k: String = a["k"]
	var s: Dictionary = stats[k]
	_cleanup()
	if k != "savari" and not ok:
		s["streak"] = 0
	var score: int = a["n"] if k == "savari" else s["streak"]
	var record: bool = score > s["best"]
	if record:
		s["best"] = score
	var parts: Array = []
	if note != "":
		parts.append(note)
	if k == "savari":
		parts.append("Savariyan %d" % a["n"])
	parts.append("Kamai Rs %d" % a["earned"])
	if record and score > 1:
		parts.append("Naya record!")
	elif k != "savari" and s["streak"] > 0:
		parts.append("Lagataar %d" % s["streak"])
	active = null
	game.hud.toast(title, "  ·  ".join(parts), Color(DEFS[k]["color"]), 4.0)
	if ok and a["earned"] > 0:
		game.audio.play("mission_win", 0.6)
	game.save()
