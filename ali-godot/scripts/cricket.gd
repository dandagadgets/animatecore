class_name Cricket
extends RefCounted
## Gali cricket: 12 balls, score 30. Time your shot; break a window and you're out.

var M
var game
var on := false
var BX := 0.0
var Z := 0.0
var runs := 0
var balls := 12
var wk := 0
var state := "ready"
var t := 0.0
var swing_t := 0.0
var swung := -1.0
var hit := false
var fly := {}
var kind := 0
var scored := false
var wicket_fall := 0.0
var last_runs := 0
var T := 0.0
var v := 0.0
var line := 0.0
var rel_t := 0.0
var tb := 0.0
var vy0 := 0.0
var ball: MeshInstance3D
var wicket: Node3D
var bat: Node3D
var bowler
var keeper

func setup(m) -> void:
	M = m
	game = m.game
	var c: Dictionary = game.W.data["cricket"]
	BX = c["BX"]; Z = c["Z"]
	wicket = Node3D.new()
	for i in 4:
		var bm := BoxMesh.new()
		bm.size = Vector3(0.42, 0.16, 0.22)
		var mi := MeshInstance3D.new()
		mi.mesh = bm
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color("a5532f") if i % 2 else Color("b8643c")
		mat.roughness = 0.9
		mi.material_override = mat
		mi.position.y = 0.08 + i * 0.17
		wicket.add_child(mi)
	wicket.position = Vector3(BX + 0.9, 0.05, Z)
	M.root.add_child(wicket)
	ball = MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 0.11; sm.height = 0.22
	ball.mesh = sm
	var bmat := StandardMaterial3D.new()
	bmat.albedo_color = Color("c8f02a")
	bmat.emission_enabled = true
	bmat.emission = Color("4a5a00")
	ball.material_override = bmat
	ball.visible = false
	M.root.add_child(ball)

func begin() -> void:
	on = true
	runs = 0; balls = 12; wk = 0; state = "ready"; t = 0.0
	game.mode = "cricket"
	game.exit_vehicle(true)
	var p = game.player
	p.x = BX; p.z = Z; p.heading = -PI / 2
	var hand: Node3D = p.model.bone_node("handR")
	bat = Node3D.new()
	var blade := MeshInstance3D.new()
	var bb := BoxMesh.new()
	bb.size = Vector3(0.09, 0.7, 0.035)
	blade.mesh = bb
	var wm := StandardMaterial3D.new()
	wm.albedo_color = Color("d9b37a")
	blade.material_override = wm
	blade.position.y = -0.5
	bat.add_child(blade)
	bat.position = Vector3(0, -0.03, 0.03)
	hand.add_child(bat)
	bat.set_meta("attach", hand)
	bowler = M.bilal
	bowler.busy = true
	keeper = M.kids[0]
	keeper.x = BX + 5.5; keeper.z = Z - 0.6; keeper.base = -PI / 2
	keeper.p.root.position = Vector3(keeper.x, 0, keeper.z)
	game.hud.cricket(self)
	next_ball(1.2)

func next_ball(delay: float) -> void:
	state = "runup"; t = -delay; swung = -1.0; hit = false; ball.visible = false
	fly = {}; kind = 0; wicket_fall = 0.0

func swing() -> void:
	if not on or swing_t > 0.0:
		return
	swing_t = 0.28
	if state == "ball" and swung < 0.0:
		swung = game.time

func end_game(win: bool) -> void:
	on = false
	game.mode = "play"
	ball.visible = false
	game.hud.cricket(null)
	var att: Node = bat.get_meta("attach")
	if att.get_parent() is BoneAttachment3D:
		att = att.get_parent()
	att.queue_free()
	bowler.busy = false
	bowler.p.root.position = Vector3(bowler.x, 0, bowler.z)
	var cr: Vector2 = game.W.place("cricket")
	keeper.x = cr.x + 6; keeper.z = cr.y - 2.4; keeper.base = -1.4
	keeper.p.root.position = Vector3(keeper.x, 0, keeper.z)
	var lines: Array
	if win:
		lines = [Missions.say("bilal", "Waah Ali bhai! %d runs! Boom Boom Ali!" % runs, "Wow Ali bhai! %d runs! Boom Boom Ali!" % runs), Missions.say("bilal", "Yeh lo, team ki taraf se inaam!", "Here's a prize from the team!")]
	else:
		lines = [Missions.say("bilal", "Sirf %d runs... koi baat nahi, kal phir khelenge!" % runs, "Only %d runs... never mind, we'll play again tomorrow!" % runs)]
	var cb := func():
		if win:
			M.finish("cricket", 400, "Gali ka Hero!")
		else:
			M.active = null
	game.hud.show_dialog(lines, cb)

func update(dt: float) -> void:
	if not on:
		return
	var now: float = game.time
	t += dt
	swing_t = maxf(0.0, swing_t - dt)
	var p: Person = game.player.model
	var sw := 1.0 - swing_t / 0.28 if swing_t > 0.0 else 0.0
	p.set_pose({"armR": Vector3(-2.3 + sw * 3.2, 0, -0.3), "armL": Vector3(-2.0 + sw * 2.8, 0, 0.5), "foreL": Vector3(-0.5, 0, 0), "foreR": Vector3(-0.5, 0, 0),
		"torso": Vector3(0.12, -0.5 + sw * 1.1, 0), "legL": Vector3(-0.25, 0, 0), "legR": Vector3(0.2, 0, 0), "shinL": Vector3(0.25, 0, 0), "shinR": Vector3(0.3, 0, 0), "head": Vector3(0, 0.35, 0)}, -0.04)
	var RX0 := BX - 17.0
	var RX := BX - 12.0
	if state == "runup":
		var k := clampf(t / 1.3, 0.0, 1.0)
		bowler.x = lerpf(RX0, RX, k); bowler.z = Z
		bowler.p.root.position = Vector3(bowler.x, 0, bowler.z)
		bowler.p.root.rotation.y = PI / 2
		bowler.p.anim(dt, 6.0 if t > 0.0 else 0.0, "walk", now)
		if t >= 1.3:
			var sp := randf_range(11.0, 15.0) + (12 - balls) * 0.3
			var D := BX - 0.5 - RX
			T = D / sp; v = sp; line = randf_range(-0.4, 0.4)
			var bounce_x := BX - randf_range(2.2, 6.0)
			rel_t = now
			tb = (bounce_x - RX) / sp
			vy0 = (0.05 - 2.0 + 0.5 * 9.8 * tb * tb) / tb
			state = "ball"
			ball.visible = true
	elif state == "ball":
		var tt := now - rel_t
		var x := RX + v * tt
		var y := 0.0
		var z := Z + line * clampf(tt / T, 0.0, 1.0)
		if tt < tb:
			y = 2.0 + vy0 * tt - 4.9 * tt * tt
		else:
			var vyb := -(vy0 - 9.8 * tb) * 0.55
			var u := tt - tb
			y = 0.05 + vyb * u - 4.9 * u * u
		ball.position = Vector3(x, maxf(0.05, y), z)
		if swung > 0.0 and not hit:
			var dt2 := swung - (rel_t + T)
			var q := absf(dt2)
			if q < 0.17:
				hit = true
				game.audio.play("bat_hit", 1.0)
				var ang := clampf(dt2 * 5.0, -0.9, 0.9) + randf_range(-0.15, 0.15)
				kind = 6 if q < 0.05 else (4 if q < 0.1 else (1 if randf() < 0.6 else 2))
				var spd := 24.0 if kind == 6 else (26.0 if kind == 4 else 11.0)
				fly = {"p": Vector3(BX - 0.5, 0.8, z), "v": Vector3(-cos(ang) * spd, 15.0 if kind == 6 else (2.5 if kind == 4 else 3.0), sin(ang) * spd)}
				state = "fly"; t = 0.0
		if state == "ball" and x >= BX + 0.7:
			if absf(line) < 0.24:
				result("OUT!", "Bowled! Eentein gir gayin", 0, true)
				wicket_fall = 1.0
				game.audio.play("crash", 0.6)
			else:
				result("Dot ball", "Khaali gend", 0, false)
	elif state == "fly":
		var fp: Vector3 = fly["p"]
		var fv: Vector3 = fly["v"]
		fv.y -= 9.8 * dt
		fp += fv * dt
		if (fp.z < Z - 4.2 or fp.z > Z + 4.2) and fp.y < 9.0:
			fv.z *= -0.6; fp.z = clampf(fp.z, Z - 4.2, Z + 4.2); fv.x *= 0.8
		if fp.y < 0.1:
			fp.y = 0.1; fv.y = -fv.y * 0.45; fv.x *= 0.75; fv.z *= 0.75
		fly["p"] = fp; fly["v"] = fv
		ball.position = fp
		if t > (1.0 if kind == 6 else 0.7) and not scored:
			scored = true
			if kind == 6 and randf() < 0.16:
				game.audio.play("glass_break", 0.8)
				var w: Array = U.pick(game.W.data["windowSpots"])
				game.hud.say(func() -> Vector3: return Vector3(w[0], w[1] + 1.4, w[2]), "Kis ne toda mera sheesha?!", "Who broke my window?!", 3.5)
				var bw = bowler
				game.hud.say(func() -> Vector3: return Vector3(bw.x, 1.6, bw.z), "Bhaago!!", "Run!!", 2.5)
				result("OUT!", "Sheesha toot gaya! Gali ka qanoon", 0, true)
			elif kind == 6:
				game.audio.play("kids_cheer", 0.8)
				result("CHHAKKA!", "Chhat ke upar se! +6", 6, false)
			elif kind == 4:
				game.audio.play("kids_cheer", 0.8)
				result("CHAUKA!", "Deewar se lagi! +4", 4, false)
			else:
				result("%d run%s" % [kind, "" if kind == 1 else "s"], "Bhaago bhaago!", kind, false)
	elif state == "result":
		if wicket_fall > 0.0:
			wicket_fall -= dt
			wicket.rotation.z = (1.0 - wicket_fall) * 1.4
		if t > 2.2:
			wicket.rotation.z = 0.0
			scored = false
			if runs >= 30:
				end_game(true); return
			if balls <= 0 or wk >= 3:
				end_game(false); return
			next_ball(0.4)
	if state != "runup":
		bowler.p.root.position = Vector3(bowler.x, 0, bowler.z)
		bowler.p.anim(dt, 0.0, "wave" if (state == "result" and last_runs >= 4) else "idle", now)
		bowler.p.root.rotation.y = PI / 2
	keeper.p.root.rotation.y = -PI / 2

func result(big: String, small: String, r: int, out: bool) -> void:
	state = "result"; t = 0.0; balls -= 1; runs += r; last_runs = r
	if out:
		wk += 1
	game.hud.cricket_msg(big, small)
	game.hud.cricket(self)

func camera(cam: Camera3D, dt: float) -> void:
	var target_pos := Vector3(BX + 3.6, 2.3, Z + 0.9)
	var look := Vector3(BX - 14, 1.0, Z)
	if not fly.is_empty() and (state == "fly" or (state == "result" and kind > 0 and wicket_fall <= 0.0)):
		var fp: Vector3 = fly["p"]
		target_pos = Vector3(BX + 3, 3 + minf(fp.y, 14.0) * 0.4, Z + 1.5)
		look = fp
	cam.position = cam.position.lerp(target_pos, 1.0 - exp(-6.0 * dt))
	cam.look_at(look, Vector3.UP)
