extends Node3D
## ALI - game hub: player, camera, input, interactions, saving, title/pause flow and test hooks.

const KAMEEZ_COUNT := 9
const DAY_SECONDS := 5760.0  # one game day = 96 real minutes (15 game minutes per real minute)
const SAVE_PATH := "user://ali_save.json"

class Player:
	var x := 0.0
	var z := 0.0
	var y := 0.0
	var vx := 0.0
	var vz := 0.0
	var vy := 0.0
	var heading := 0.0
	var model: Person
	var vehicle = null

var W := WorldData.new()
var dn := DayNight.new()
var scen := Scenery.new()
var vehicles := Vehicles.new()
var npcs := Npcs.new()
var missions := Missions.new()
var jobs := Jobs.new()
var vfx := Fx.new()
var weather := Weather.new()
var detail := StreetDetail.new()
var facades := FacadeDetail.new()
var shops := Shops.new()
var interiors := Interiors.new()
var hud: Hud
var audio: AudioMgr
var cam: Camera3D
var player := Player.new()
var models_json: Dictionary
var mode := "loading"
var time := 0.0
var hour := 9.0
var money := 500
var chai_t := 0.0
var kameez_i := 0
var quality := 2
var cam_yaw := 0.0
var cam_pitch := 0.3
var cam_dist := 5.6
var cam_manual := 0.0
var cam_k := 1.0
var shake := 0.0
var cine_t := 0.0
var save_t := 0.0
var has_save := false
var jump_hit := false
var args := {}
var test_frames := 0

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		var kv := a.split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	_setup_input()
	W.load_from("res://assets/data/world.json")
	# mosques are places of worship: their gates are closed to the player and to vehicles
	W.add(["b", -155.0, -150.5, -156.0, -140.0, "mosque"])
	for l in W.data["lamps"]:   # street lamp poles are solid
		W.add_circle(float(l[0]), float(l[1]), 0.2, "lamp")
	models_json = U.load_json("res://assets/data/models.json")
	quality = int(args.get("q", "2"))
	Person.use_hd = not args.has("nohd")
	dn.build(self, quality)
	scen.build(self, W, dn)
	if not args.has("nophoto"):
		PhotoMats.apply(dn.named_mats)
	cam = Camera3D.new()
	cam.fov = 62
	cam.far = 1500
	cam.near = 0.15
	add_child(cam)
	vfx.build(self, dn, quality)
	audio = AudioMgr.new()
	add_child(audio)
	weather.build(self, dn, audio, quality)
	if args.has("weather"):
		weather.set_state(args["weather"])
		weather.rain = 1.0 if args["weather"] == "rain" else 0.0
		weather.wet = weather.rain
		weather.cloud = 1.0 if args["weather"] in ["rain", "smog"] else 0.0
		weather.smog = 1.0 if args["weather"] == "smog" else 0.0
	detail.build(self, W, weather, models_json)
	facades.build(self, quality, W)
	hud = Hud.new()
	add_child(hud)
	hud.setup(self)
	vehicles.setup(self, W, self, models_json)
	shops.setup(self, self)
	for p in W.data["parked"]:
		vehicles.add(p["type"], p["x"], p["z"], p["h"], randi() % 6 if p["type"] != "bike" else 0)
	for v in vehicles.list:
		vehicles.add_headlights(v)
		vfx.exhaust(v)
	vehicles.spawn_traffic(int(args.get("traffic", "24")))
	for tc in vehicles.traffic:
		vfx.exhaust(tc.v)
	var dh: Dictionary = W.places["dhaba"]
	vfx.steam(self, Vector3(dh["steam"][0], dh["steam"][1], dh["steam"][2]))
	var td: Dictionary = W.places["tandoor"]
	vfx.steam(self, Vector3(td["ox"], 1.3, td["oz"]), 10, 0.6)
	npcs.setup(self, W, self, models_json)
	npcs.spawn_peds(int(args.get("peds", "130")))
	npcs.build_pigeons(W.data["pigeonSpots"])
	make_ali()
	missions.setup(self, self)
	interiors.setup(self, self)
	jobs.setup(self, self)
	load_game()
	set_quality(quality)
	mode = "title"
	hud.show_title(has_save)
	if args.has("play"):
		title_play(false)
	if args.has("at"):
		var v := String(args["at"]).split(",")
		player.x = float(v[0]); player.z = float(v[1]); cam_yaw = float(v[2]); player.heading = cam_yaw
		if v.size() > 3: cam_pitch = float(v[3])
		if v.size() > 4: cam_dist = float(v[4])
	if args.has("hour"):
		hour = float(args["hour"])
	if args.has("drive"):
		var dm: String = args["drive"]
		var best = null if vehicles.model_meta.has(dm) else missions.nearest_free(dm)
		if vehicles.model_meta.has(dm):
			best = vehicles.add(str(vehicles.model_meta[dm]["type"]), player.x, player.z, cam_yaw, -1, false, dm)
		if best == null:  # trucks only drive in traffic: park one here for the test shot
			best = vehicles.add(args["drive"], player.x, player.z, cam_yaw)
		if best != null:
			best.x = player.x; best.z = player.z; best.heading = cam_yaw
			vehicles.update_circles(best)
			enter_vehicle(best)
	if args.has("atdoor"):   # test hook: stand in front of door N facing it
		var dd: Array = interiors.doors[int(args["atdoor"])]
		player.x = dd[0].x; player.z = dd[0].y; player.heading = dd[1]; cam_yaw = dd[1]
	if args.has("indoor"):   # test hook: go inside through door N
		interiors.enter(int(args["indoor"]))
	if args.has("hidehud"):
		hud.hud.visible = false
	if args.has("credits"):
		hud.show_credits()
	if args.has("pausemenu"):
		hud.toggle_pause()
	if args.has("job"):   # test hook: start a job straight away (job=savari|naan|chai), atdrop: stand by its first drop
		jobs.call("_start_" + String(args["job"]))
		hud.toast_q.clear()
		if args.has("atdrop") and jobs.drops.size() > 0:
			var dr: Dictionary = jobs.drops[0]
			var h: float = dr["heading"]
			var fs := W.free_spot(dr["x"] + sin(h) * 9.0, dr["z"] + cos(h) * 9.0, 0.6)
			var ph: float = atan2(dr["x"] - fs.x, dr["z"] - fs.y)
			player.x = fs.x; player.z = fs.y; player.heading = ph; cam_yaw = ph
			if player.vehicle != null:
				player.vehicle.x = fs.x; player.vehicle.z = fs.y; player.vehicle.heading = ph
				vehicles.update_circles(player.vehicle)
	if args.has("bigmap"):
		hud.toggle_map()

func _setup_input() -> void:
	var keys := {"fwd": [KEY_W, KEY_UP], "back": [KEY_S, KEY_DOWN], "left": [KEY_A, KEY_LEFT], "right": [KEY_D, KEY_RIGHT], "run": [KEY_SHIFT], "jump": [KEY_SPACE], "act": [KEY_E, KEY_F, KEY_ENTER], "horn": [KEY_H], "map": [KEY_M], "pause": [KEY_ESCAPE, KEY_P], "punch": [KEY_Q]}
	for a in keys:
		if not InputMap.has_action(a):
			InputMap.add_action(a, 0.2)
		for k in keys[a]:
			var e := InputEventKey.new()
			e.physical_keycode = k
			InputMap.action_add_event(a, e)
	var axes := {"fwd": [JOY_AXIS_LEFT_Y, -1.0], "back": [JOY_AXIS_LEFT_Y, 1.0], "left": [JOY_AXIS_LEFT_X, -1.0], "right": [JOY_AXIS_LEFT_X, 1.0]}
	for a in axes:
		var j := InputEventJoypadMotion.new()
		j.axis = axes[a][0]; j.axis_value = axes[a][1]
		InputMap.action_add_event(a, j)
	for a in ["accel", "reverse"]:
		if not InputMap.has_action(a):
			InputMap.add_action(a, 0.1)
		var t := InputEventJoypadMotion.new()
		t.axis = JOY_AXIS_TRIGGER_RIGHT if a == "accel" else JOY_AXIS_TRIGGER_LEFT
		t.axis_value = 1.0
		InputMap.action_add_event(a, t)
	var buttons := {"jump": JOY_BUTTON_A, "act": JOY_BUTTON_X, "horn": JOY_BUTTON_Y, "run": JOY_BUTTON_B, "map": JOY_BUTTON_BACK, "pause": JOY_BUTTON_START, "punch": JOY_BUTTON_RIGHT_SHOULDER}
	for a in buttons:
		var b := InputEventJoypadButton.new()
		b.button_index = buttons[a]
		InputMap.action_add_event(a, b)

func make_ali() -> void:
	var old: Person = player.model
	var m := Person.make("ali_%d" % (kameez_i % KAMEEZ_COUNT), 1.0)
	if old != null:
		var par := old.root.get_parent()
		par.remove_child(old.root)
		par.add_child(m.root)
		m.root.transform = old.root.transform
		old.root.queue_free()
	else:
		add_child(m.root)
	player.model = m

func place_at_home() -> void:
	if player.vehicle != null:
		exit_vehicle(true)
	var H: Dictionary = W.data["homeDoor"]
	player.x = H["x"] + 8.0; player.z = H["z"] + 2.4
	player.heading = -PI / 2 - 0.25
	cam_yaw = player.heading

func new_game() -> void:
	money = 500; hour = 9.0; missions.done = {}; missions.apply_kites([]); kameez_i = 0; shops.load_state([])
	jobs.cancel(); jobs.load_state({})
	make_ali(); place_at_home(); hud.money(money, 0); save()

func save_state() -> Dictionary:
	var v = player.vehicle
	return {"v": 1, "money": money, "hour": hour, "done": missions.done, "kites": missions.kites_found, "kameez": kameez_i, "owned": shops.save_state(), "jobs": jobs.stats, "x": v.x if v != null else player.x, "z": v.z if v != null else player.z}

func save() -> void:
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(save_state()))

func load_game() -> void:
	place_at_home()
	var d = U.load_json(SAVE_PATH) if not args.has("fresh") else null
	has_save = d != null
	if d == null:
		hud.money(money, 0)
		return
	money = int(d.get("money", 500)); hour = float(d.get("hour", 9.0)); missions.done = d.get("done", {})
	missions.apply_kites(d.get("kites", [])); kameez_i = int(d.get("kameez", 0))
	shops.load_state(d.get("owned", []))
	jobs.load_state(d.get("jobs", {}))
	make_ali()
	var fs := W.free_spot(float(d.get("x", player.x)), float(d.get("z", player.z)), 0.5)
	player.x = fs.x; player.z = fs.y
	hud.money(money, 0)

func set_quality(q: int) -> void:
	quality = q
	dn.apply_quality(q)
	vfx.apply_quality(q)
	weather.apply_quality(q)
	# Low / Medium / High / Ultra: render scale, anti-aliasing, shadow and AO quality, detail distance
	var vp := get_viewport()
	vp.scaling_3d_scale = [0.7, 0.85, 1.0, 1.0][q]
	vp.msaa_3d = [Viewport.MSAA_DISABLED, Viewport.MSAA_2X, Viewport.MSAA_4X, Viewport.MSAA_4X][q]
	vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if q <= 1 else Viewport.SCREEN_SPACE_AA_DISABLED
	vp.use_taa = q == 3
	vp.mesh_lod_threshold = [4.0, 2.0, 1.0, 0.5][q]
	RenderingServer.directional_shadow_atlas_set_size([1024, 2048, 4096, 8192][q], true)
	RenderingServer.directional_soft_shadow_filter_set_quality([RenderingServer.SHADOW_QUALITY_HARD, RenderingServer.SHADOW_QUALITY_SOFT_LOW, RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM, RenderingServer.SHADOW_QUALITY_SOFT_HIGH][q])
	RenderingServer.environment_set_ssao_quality([RenderingServer.ENV_SSAO_QUALITY_VERY_LOW, RenderingServer.ENV_SSAO_QUALITY_LOW, RenderingServer.ENV_SSAO_QUALITY_MEDIUM, RenderingServer.ENV_SSAO_QUALITY_HIGH][q], q <= 1, 0.5, 2, 50.0, 300.0)

func title_play(fresh: bool) -> void:
	if mode != "title":
		return
	if fresh:
		new_game()
	hud.title.visible = false
	hud.hud.visible = not args.has("hidehud")
	mode = "play"
	cam_yaw = player.heading
	audio.start()
	if not args.has("nocapture"):
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if not missions.done.get("naan", false):
		if Missions.ENABLED:
			missions.set_objective(W.place("home"), "Ammi bula rahi hain, ghar jaein", "Ammi is calling you, go home")
	if not args.has("job"):
		hud.toast("Lahore mein khush aamdeed!", "WASD: Chalo · Shift: Bhaago · E: Baat / Gaari · Q: Mukka · M: Naqsha", Color("ffcc00"), 5.0)

func add_money(n: int) -> void:
	money = maxi(0, money + n)
	hud.money(money, n)
	if n > 0:
		audio.play("coins", 0.6)

func boost_mult() -> float:
	return 0.0

func on_crash(impact: float) -> void:
	audio.play("crash", 0.8)
	shake = maxf(shake, minf(1.0, impact / 15.0))
	if player.vehicle != null:
		vfx.spark_at(Vector3(player.vehicle.x + sin(player.vehicle.heading) * 1.2, 0.6, player.vehicle.z + cos(player.vehicle.heading) * 1.2))
	missions.on_crash()
	jobs.on_crash()

func push_player(x: float, z: float) -> void:
	player.x = x; player.z = z

func enter_vehicle(v) -> void:
	player.vehicle = v
	v.parked = false; v.occupied = true; v.speed = 0.0; v.vel = Vector2.ZERO
	var r := player.model.root
	r.get_parent().remove_child(r)
	v.node.add_child(r)
	r.position = v.def["seat"]
	r.rotation = Vector3.ZERO
	player.model.anim(0.0, 0.0, "drive", 0.0)
	cam_yaw = v.heading
	audio.horn(v.def["horn"], 0.6)
	var nm := "Rickshaw" if v.type == "rickshaw" else ("Motorcycle" if v.type == "bike" else "Gaari")
	hud.toast(nm, "W/S chalao · A/D mudo · Space brake · H horn · E utro", Color("ffcc00"), 2.2)

func exit_vehicle(force: bool = false) -> void:
	var v = player.vehicle
	if v == null:
		return
	if not force and absf(v.speed) > 5.0:
		return
	var r := player.model.root
	v.node.remove_child(r)
	add_child(r)
	var lx := cos(v.heading)
	var lz := -sin(v.heading)
	var off: float = v.def["wid"] / 2.0 + 0.7
	var x: float = v.x + lx * off
	var z: float = v.z + lz * off
	if W.blocked(x, z, 0.4):
		x = v.x - lx * off; z = v.z - lz * off
	var fs := W.free_spot(x, z, 0.4)
	player.x = fs.x; player.z = fs.y; player.heading = v.heading; player.vx = 0.0; player.vz = 0.0
	v.speed = 0.0; v.vel = Vector2.ZERO; v.parked = true; v.occupied = false
	player.vehicle = null

# ---------- interactions ----------
func interactions() -> Array:
	var out: Array = missions.interactions() if jobs.active == null else []
	out.append_array(jobs.interactions())
	out.append_array(shops.interactions())
	out.append_array(interiors.interactions())
	var P := W.places
	var dh: Dictionary = P["dhaba"]
	out.append({"x": dh["x"], "z": dh["z"], "r": 3.0, "label": "Chai piyo · Have tea · Rs 30", "act": buy.bind(30, "chai"), "veh": false})
	var dz: Dictionary = P["darzi"]
	out.append({"x": dz["x"], "z": dz["z"], "r": 3.0, "label": "Naya jora silwao · New outfit · Rs 150", "act": buy.bind(150, "darzi"), "veh": false})
	var mn: Dictionary = P["minar"]
	out.append({"x": mn["x"], "z": mn["z"], "r": 4.0, "label": "Minar ke upar jao · Go up the Minar · Rs 50", "act": buy.bind(50, "minar"), "veh": false})
	if player.vehicle == null:
		for v in vehicles.list:
			if not v.traffic and not v.occupied:
				var d := U.dist(v.x, v.z, player.x, player.z)
				if d < v.def["len"] / 2.0 + 1.6:
					var nm := "Rickshaw chalao · Drive" if v.type == "rickshaw" else ("Motorcycle chalao · Ride" if v.type == "bike" else "Gaari chalao · Drive")
					out.append({"x": v.x, "z": v.z, "r": 99.0, "label": nm, "act": enter_vehicle.bind(v), "veh": false, "d": d - 1.0})
	return out

func buy(cost: int, what: String) -> void:
	if money < cost:
		hud.toast("Paise kam hain!", "Kuch kamao pehle · Not enough rupees", Color("d7263d"))
		return
	add_money(-cost)
	if what == "chai":
		chai_t = 60.0
		hud.toast("Kadak chai!", "Ali ki raftaar tez  ·  60s", Color("00a19a"))
		hud.say(func() -> Vector3: return Vector3(player.x, 2.4, player.z), "Waah! Mazaa aa gaya!", "Wow, that hits the spot!")
	elif what == "darzi":
		kameez_i += 1
		make_ali()
		audio.play("kite_pickup", 0.7)
		hud.toast("Naya jora!", "Kya baat hai, dulha lag rahe ho!", Color("2b59c3"))
		save()
	elif what == "minar":
		mode = "cine"; cine_t = 0.0
		hud.toast("Minar-e-Pakistan", "Lahore ka nazara", Color("01411c"), 2.5)

func pick_interaction():
	var v = player.vehicle
	var x: float = v.x if v != null else player.x
	var z: float = v.z if v != null else player.z
	var best = null
	var bd := 1e9
	for c in interactions():
		if v != null and not c["veh"]:
			continue
		var d: float = c["d"] if c.has("d") else U.dist(c["x"], c["z"], x, z)
		var r: float = 9.0 if c["r"] == 99.0 else c["r"]
		if d < r and d < bd:
			bd = d; best = c
	if best == null and v != null and absf(v.speed) < 5.0:
		best = {"label": "Utro · Get out", "act": exit_vehicle.bind(false)}
	return best

func action() -> void:
	if hud.dialog_open:
		hud.dialog_next(); return
	if Time.get_ticks_msec() - hud.dialog_closed_at < 450:
		return
	if mode == "cricket":
		missions.cricket.swing(); return
	if mode != "play":
		return
	var c = pick_interaction()
	if c != null:
		(c["act"] as Callable).call()

## Where Ali is on the city map (inside a building: the street door he came in by).
func map_pos() -> Vector2:
	if interiors.inside:
		return Vector2(interiors.back_to.x, interiors.back_to.y)
	var v = player.vehicle
	return Vector2(v.x, v.z) if v != null else Vector2(player.x, player.z)

var punch_cool := 0.0

func throw_punch() -> void:
	if mode != "play" or player.vehicle != null or hud.dialog_open or hud.menu_open or Time.get_ticks_msec() / 1000.0 < punch_cool:
		return
	punch_cool = Time.get_ticks_msec() / 1000.0 + 0.45
	player.model.punch()
	get_tree().create_timer(0.16).timeout.connect(func():
		var n: int = npcs.punch_hit(player.x, player.z, player.heading)
		if n > 0:
			audio.play("bat_hit", 0.45, 0.7))

func horn() -> void:
	if player.vehicle != null:
		audio.horn(player.vehicle.def["horn"])
	else:
		hud.say(func() -> Vector3: return Vector3(player.x, 2.35, player.z), U.pick(["Oye!", "Oye hoye!", "Chalo bhai!"]), "")

# ---------- input ----------
func _unhandled_input(e: InputEvent) -> void:
	if hud.menu_open and e is InputEventKey and e.pressed and not e.echo:
		var k: int = (e as InputEventKey).physical_keycode
		if k >= KEY_1 and k <= KEY_9:
			hud.menu_pick(k - KEY_1)
			return
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED and mode in ["play", "cricket"]:
		cam_yaw -= e.relative.x * 0.0035
		cam_pitch = clampf(cam_pitch + e.relative.y * 0.0028, 0.05, 1.15)
		cam_manual = 2.2
	elif e is InputEventMouseButton and e.pressed:
		if mode == "cricket" and e.button_index == MOUSE_BUTTON_LEFT:
			missions.cricket.swing()
		elif mode == "play" and not hud.pause_open and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED and not args.has("nocapture"):
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		elif mode == "play" and e.button_index == MOUSE_BUTTON_LEFT and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			throw_punch()
		if e.button_index == MOUSE_BUTTON_WHEEL_UP:
			cam_dist = clampf(cam_dist - 0.4, 3.0, 12.0)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			cam_dist = clampf(cam_dist + 0.4, 3.0, 12.0)

func _poll_actions() -> void:
	if mode == "title":
		if Input.is_action_just_pressed("act") or Input.is_action_just_pressed("jump"):
			title_play(false)
		return
	if hud.menu_open:
		if Input.is_action_just_pressed("pause") or Input.is_action_just_pressed("act"):
			hud.close_menu()
		return
	if Input.is_action_just_pressed("pause"):
		if hud.bigmap.visible:
			hud.toggle_map()
		else:
			hud.toggle_pause()
	if hud.pause_open:
		return
	if Input.is_action_just_pressed("map"):
		hud.toggle_map()
	if Input.is_action_just_pressed("punch"):
		throw_punch()
	if Input.is_action_just_pressed("act"):
		action()
	if Input.is_action_just_pressed("jump"):
		if hud.dialog_open:
			hud.dialog_next()
		elif mode == "cricket":
			missions.cricket.swing()
		else:
			jump_hit = true
	if Input.is_action_just_pressed("horn"):
		horn()

# ---------- frame ----------
## Mouse is captured while playing and visible in menus (title, pause, map, dialogs).
func _sync_mouse() -> void:
	if args.has("nocapture") or not get_window().has_focus():
		return
	var menu: bool = mode == "title" or hud.pause_open or hud.title.visible or hud.bigmap.visible or hud.dialog_open or hud.credits_ui.visible or hud.menu_open
	var want := Input.MOUSE_MODE_VISIBLE if menu or mode == "cine" else Input.MOUSE_MODE_CAPTURED
	if Input.mouse_mode != want:
		Input.mouse_mode = want

func _process(dt: float) -> void:
	_sync_mouse()
	dt = minf(dt, 0.05)
	_poll_actions()
	var paused := hud.pause_open
	if not paused:
		time += dt
		if mode in ["play", "cricket", "cine"] and not args.has("freeze"):
			hour = fmod(hour + dt * 24.0 / DAY_SECONDS, 24.0)
	var p := player
	if mode == "play" and not hud.dialog_open and not hud.menu_open and not paused:
		if p.vehicle != null:
			var v = p.vehicle
			var mv := Input.get_vector("left", "right", "back", "fwd")
			# analog: stick / keys for gas and brake, plus the controller triggers
			var thr := clampf(mv.y + Input.get_action_strength("accel") - Input.get_action_strength("reverse"), -1.0, 1.0)
			vehicles.drive(v, {"thr": thr, "steer": -mv.x, "brake": Input.is_action_pressed("jump")}, dt)
			p.x = v.x; p.z = v.z
		else:
			_update_foot(dt)
	elif p.vehicle != null:
		p.vehicle.speed = U.damp(p.vehicle.speed, 0.0, 3.0, dt)
	elif mode != "cricket":
		p.model.anim(dt, 0.0, "idle", time)
		p.model.root.position = Vector3(p.x, 0.06, p.z)
		p.model.root.rotation.y = p.heading
	if not paused:
		for v in vehicles.list:
			if not v.traffic:
				vehicles.sync(v, time)
		vehicles.update_traffic(dt, time, p.x, p.z, p.vehicle, dn.night)
		npcs.update_peds(dt, time)
		npcs.update_statics(dt, time)
		var running := p.vehicle != null or Vector2(p.vx, p.vz).length() > 5.0
		npcs.update_pigeons(dt, time, p.x, p.z, running)
		scen.update(time)
		interiors.update(dt)
		missions.update(dt, time)
		jobs.update(dt, time)
	if mode == "cricket":
		p.model.root.position = Vector3(p.x, 0.06, p.z)
		p.model.root.rotation.y = p.heading
	if p.vehicle != null:
		p.model.anim(0.0, 0.0, "drive", time)
		p.model.reach(p.vehicle.node, p.vehicle.def["hands"], p.vehicle.def["feet"])
		for l in p.vehicle.lights:
			(l as SpotLight3D).light_energy = dn.night * 5.0
	chai_t = maxf(0.0, chai_t - dt)
	_update_camera(dt)
	var fx: float = p.vehicle.x if p.vehicle != null else p.x
	var fz: float = p.vehicle.z if p.vehicle != null else p.z
	var focus := Vector3(-50, 0, 10) if mode == "title" else Vector3(fx, 0, fz)
	dn.update(hour, focus, cam.global_position, time, dt)
	var hour_dt := dt * 24.0 / DAY_SECONDS if (mode in ["play", "cricket", "cine"] and not paused and not args.has("freeze")) else 0.0
	weather.update(dt, hour_dt, cam.global_position, dn.sun)
	vfx.update(dt, p.vehicle.speed if p.vehicle != null else 0.0, weather.flash)
	if mode in ["play", "cricket", "cine"]:
		var c := mode == "play" and not hud.dialog_open
		var pi = pick_interaction() if c else null
		hud.prompt(pi["label"] if pi != null else "")
		hud.update(dt)
		var crowd := maxf(maxf(_near(105, 10, 90.0, fx, fz), _near(W.places["chowk"]["x"], W.places["chowk"]["z"], 80.0, fx, fz)), _near(W.places["dhaba"]["x"], W.places["dhaba"]["z"], 40.0, fx, fz) * 0.6)
		var vk: String = p.vehicle.type if p.vehicle != null else ""
		audio.update(dt, dn.night, crowd, fx > -260 and fx < 280 and fz > -220 and fz < 210, vk, p.vehicle.speed if p.vehicle != null else 0.0, p.vehicle != null)
	save_t += dt
	if save_t > 8.0 and mode == "play":
		save_t = 0.0
		save()
	_test_hooks()

func _near(x: float, z: float, r: float, fx: float, fz: float) -> float:
	return clampf(1.0 - U.dist(fx, fz, x, z) / r, 0.0, 1.0)

func _update_foot(dt: float) -> void:
	var p := player
	var mv := Input.get_vector("left", "right", "back", "fwd")
	var fx := sin(cam_yaw)
	var fz := cos(cam_yaw)
	var rx := -cos(cam_yaw)
	var rz := sin(cam_yaw)
	var dx := fx * mv.y + rx * mv.x
	var dz := fz * mv.y + rz * mv.x
	var run := Input.is_action_pressed("run")
	if args.has("autowalk"):  # test hook: walk (or run) straight ahead
		dx = sin(p.heading); dz = cos(p.heading)
		run = args["autowalk"] == "run"
	var spd := (5.2 if run else 2.0) * (1.4 if chai_t > 0.0 else 1.0)
	p.vx = U.damp(p.vx, dx * spd, 11.0, dt)
	p.vz = U.damp(p.vz, dz * spd, 11.0, dt)
	var c := W.collide(p.x + p.vx * dt, p.z + p.vz * dt, 0.35)
	p.x = c[0]; p.z = c[1]
	for v in vehicles.list:
		# every vehicle is solid to Ali: parked, display cars and moving traffic alike
		if v != p.vehicle and absf(v.x - p.x) < 6.0 and absf(v.z - p.z) < 6.0:
			for a in v.circ:
				var ddx: float = p.x - a.x
				var ddz: float = p.z - a.y
				var d := sqrt(ddx * ddx + ddz * ddz)
				var m: float = a.z + 0.35
				if d < m and d > 0.0001:
					p.x = a.x + ddx / d * m; p.z = a.y + ddz / d * m
	var sp := Vector2(p.vx, p.vz).length()
	if sp > 0.3:
		p.heading = U.damp_angle(p.heading, atan2(p.vx, p.vz), 12.0, dt)
	if jump_hit and p.y <= 0.001:
		p.vy = 6.3
	jump_hit = false
	p.vy -= 20.0 * dt
	p.y = maxf(0.0, p.y + p.vy * dt)
	if p.y == 0.0 and p.vy < 0.0:
		p.vy = 0.0
	p.model.root.position = Vector3(p.x, 0.06 + p.y, p.z)
	p.model.root.rotation.y = p.heading
	p.model.anim(dt, sp, "jump" if p.y > 0.05 else "walk", time)

func _update_camera(dt: float) -> void:
	var p := player
	var v = p.vehicle
	if mode == "title":
		var a := time * 0.05
		cam.position = Vector3(-50 + sin(a) * 175, 75, 10 + cos(a) * 175)
		cam.look_at(Vector3(-50, 5, 10), Vector3.UP)
		return
	if mode == "cricket":
		missions.cricket.camera(cam, dt)
		return
	if args.has("cam"):
		var c := String(args["cam"]).split(",")
		cam.position = Vector3(float(c[0]), float(c[1]), float(c[2]))
		cam.look_at(Vector3(float(c[3]), float(c[4]), float(c[5])), Vector3.UP)
		if c.size() > 6:
			cam.fov = float(c[6])
		return
	if mode == "cine":
		cine_t += dt
		var M: Dictionary = W.data["minarTop"]
		var a2 := cine_t * 0.22 + cam_yaw
		var r := 9.0 + cine_t * 2.5
		var k := U.smooth(clampf(cine_t / 2.0, 0.0, 1.0))
		cam.position = Vector3(M["x"] + sin(a2) * r, lerpf(4.0, M["y"] + 4.0, k), M["z"] + cos(a2) * r)
		cam.look_at(Vector3(M["x"] - sin(a2) * 60.0, lerpf(30.0, 8.0, k), M["z"] - cos(a2) * 60.0), Vector3.UP)
		if cine_t > 11.0:
			mode = "play"
		return
	var tx: float = v.x if v != null else p.x
	var tz: float = v.z if v != null else p.z
	var ty: float = 1.7 if v != null else 1.45 + p.y * 0.4
	var jx := Input.get_joy_axis(0, JOY_AXIS_RIGHT_X)
	var jy := Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y)
	if absf(jx) > 0.15 or absf(jy) > 0.15:
		cam_yaw -= jx * 2.4 * dt
		cam_pitch = clampf(cam_pitch + jy * 1.6 * dt, 0.05, 1.15)
		cam_manual = 2.2
	cam_manual -= dt
	var moving: bool = absf(v.speed) > 1.5 if v != null else Vector2(p.vx, p.vz).length() > 0.6
	if cam_manual <= 0.0 and moving:
		var target_yaw: float = p.heading
		if v != null:
			target_yaw = v.heading
			if v.speed > 3.0 and v.vel.length() > 3.0:
				target_yaw = lerp_angle(v.heading, atan2(v.vel.x, v.vel.y), 0.5)  # look into a slide
		cam_yaw = U.damp_angle(cam_yaw, target_yaw, 3.2 if v != null else 0.9, dt)
	var dist: float = (v.def["cam"] + absf(v.speed) * 0.08) if v != null else cam_dist
	var pitch: float = maxf(cam_pitch, 0.2) if v != null else cam_pitch
	var ox := -sin(cam_yaw) * cos(pitch) * dist
	var oz := -cos(cam_yaw) * cos(pitch) * dist
	var oy := sin(pitch) * dist
	var k2 := 1.0
	for i in range(1, 11):
		var f := i / 10.0
		if W.cam_blocked(tx + ox * f, tz + oz * f, ty + oy * f):
			k2 = maxf(0.12, (i - 1.5) / 10.0)
			break
	cam_k = k2 if k2 < cam_k else U.damp(cam_k, k2, 3.0, dt)
	shake = maxf(0.0, shake - dt * 2.5)
	var sh := shake * 0.35
	cam.position = Vector3(tx + ox * cam_k + randf_range(-0.5, 0.5) * sh, ty + oy * cam_k + 0.2 + randf_range(-0.5, 0.5) * sh, tz + oz * cam_k + randf_range(-0.5, 0.5) * sh)
	if interiors.inside:
		cam.position.y = minf(cam.position.y, 2.95)   # stay under the ceiling
	cam.look_at(Vector3(tx, ty, tz), Vector3.UP)
	var fov_t := 62.0 + (minf(14.0, absf(v.speed) * 0.5) if v != null else 0.0)
	cam.fov = U.damp(cam.fov, fov_t, 3.0, dt)

# ---------- automated test hooks (only active with command-line args) ----------
func _test_hooks() -> void:
	if not args.has("test"):
		return
	test_frames += 1
	if args["test"] == "decals" and test_frames == 3:
		var walls := 0
		for d in detail.decals:
			if absf((d as Decal).transform.basis.y.y) < 0.5:
				walls += 1
				if walls <= 3:
					print("TEST wall decal at ", (d as Decal).global_position, " y=", (d as Decal).transform.basis.y, " size=", (d as Decal).size, " tex=", (d as Decal).texture_albedo.resource_path)
		print("TEST decals total=%d walls=%d props=%d" % [detail.decals.size(), walls, detail.props.size()])
		get_tree().quit()
	if args["test"] == "smoke" and test_frames == 30:
		print("TEST smoke ok: peds=%d traffic=%d vehicles=%d money=%d mode=%s" % [npcs.peds.size(), vehicles.traffic.size(), vehicles.list.size(), money, mode])
		get_tree().quit()
	if args["test"] == "jobs" and test_frames == 5:
		_run_jobs_test()
	if args["test"] == "missions" and test_frames == 5:
		_run_mission_test()
	if args["test"] == "drive" and test_frames == 5:
		_run_drive_test()
	if args["test"] == "shops" and test_frames == 5:
		_run_shop_test()
	if args["test"] == "interiors" and test_frames == 5:
		var d: Array = interiors.doors[0]
		player.x = d[0].x; player.z = d[0].y
		var it = pick_interaction()
		print("TEST interiors doors=%d near_door=%s" % [interiors.doors.size(), it["label"] if it != null else "none"])
		interiors.enter(0)
		var it2 = pick_interaction()
		print("TEST inside=%s at %.0f,%.0f prompt=%s" % [interiors.inside, player.x, player.z, it2["label"] if it2 != null else "none"])
		for i in 30:
			_update_foot(1.0 / 30.0)
		print("TEST walked inside, still in room=%s at %.1f,%.1f" % [player.x > 1900.0, player.x, player.z])
		interiors.leave()
		print("TEST outside again=%s blocked=%s" % [not interiors.inside, W.blocked(player.x, player.z, 0.3)])
		get_tree().quit()
	if args["test"] == "punch" and test_frames == 5:
		var q = npcs.peds[0]
		q.state = "walk"
		q.x = player.x + sin(player.heading) * 0.9; q.z = player.z + cos(player.heading) * 0.9
		player.model.punch()
		for i in 10:
			player.model.anim(0.03, 0.0, "idle", time)
		var n: int = npcs.punch_hit(player.x, player.z, player.heading)
		print("TEST punch hit=%d ped_state=%s hd=%s" % [n, q.state, player.model.hd])
		get_tree().quit()
		get_tree().quit()

func _sim(n: int) -> void:
	for i in n:
		_process(0.016)

func _close_dialog() -> void:
	var k := 0
	while hud.dialog_open and k < 10:
		hud.dialog_next(); k += 1
	hud.dialog_closed_at = 0

func _run_mission_test() -> void:
	var out: Array = []
	if mode == "title":
		title_play(true)
	var home := W.place("home")
	player.x = home.x; player.z = home.y + 1.0
	_sim(2)
	var pi = pick_interaction()
	out.append("prompt at home: %s" % (pi["label"] if pi != null else "none"))
	action(); _close_dialog(); _sim(2)
	out.append("naan stage: %s" % missions.active["stage"])
	var bike = missions.nearest_free("bike")
	player.x = bike.x + 1.2; player.z = bike.z
	_sim(2)
	action(); _sim(2)
	out.append("in vehicle: %s" % (player.vehicle != null))
	var t: Dictionary = W.places["tandoor"]
	player.vehicle.x = t["x"]; player.vehicle.z = t["z"] + 3.0; player.vehicle.speed = 0.0; player.vehicle.vel = Vector2.ZERO
	_sim(3)
	action(); _close_dialog(); _sim(2)
	out.append("after tandoor: stage=%s money=%d" % [missions.active["stage"], money])
	player.vehicle.x = home.x + 2.0; player.vehicle.z = home.y + 1.5
	_sim(3); _close_dialog(); _sim(2)
	out.append("naan done: %s money=%d" % [missions.done.get("naan", false), money])
	# rickshaw fares
	missions.start("rickshaw"); _close_dialog(); _sim(2)
	var rk = missions.nearest_free("rickshaw")
	enter_vehicle(rk); _sim(3)
	for f in 3:
		var a: Dictionary = missions.active
		rk.x = a["px"] + 2.0; rk.z = a["pz"]; rk.speed = 0.0; rk.vel = Vector2.ZERO; _sim(3)
		var d: Array = a["dest"]
		rk.x = d[1]; rk.z = d[2]; rk.speed = 0.0; rk.vel = Vector2.ZERO; _sim(3)
		_sim(100)
	out.append("rickshaw done: %s money=%d" % [missions.done.get("rickshaw", false), money])
	exit_vehicle(true); _sim(2)
	# cricket with perfect, good, ok and missed shots
	var cr := W.place("cricket")
	player.x = cr.x; player.z = cr.y + 0.5; _sim(2)
	action(); _close_dialog(); _sim(2)
	out.append("cricket mode: %s" % mode)
	for err in [0.0, 0.07, 0.13, 0.4, 0.0, 0.0]:
		var swung := false
		for i in 900:
			_process(0.01)
			var C = missions.cricket
			if C.state == "ball" and not swung and time >= C.rel_t + C.T - err:
				C.swing(); swung = true
			if swung and C.state == "result":
				break
		out.append("ball err=%.2f -> runs=%d wk=%d balls=%d msg=%s" % [err, missions.cricket.runs, missions.cricket.wk, missions.cricket.balls, hud.crmsg_big.text])
		for i in 300:
			if missions.cricket.state != "result":
				break
			_process(0.01)
	# kites
	var k0: Dictionary = missions.kite_pickups[0]
	player.x = k0["x"]; player.z = k0["z"]
	if mode == "cricket":
		missions.cricket.end_game(false); _close_dialog()
	_sim(2)
	out.append("kites found: %d money=%d" % [missions.kites_found.size(), money])
	for l in out:
		print("TEST ", l)

## Repeatable jobs: three rickshaw fares and a quit, two naan rounds (one on time, one gone cold), chai on foot and a spill.
func _run_jobs_test() -> void:
	var out: Array = []
	if mode == "title":
		title_play(true)
	var J: Jobs = jobs
	# rickshaw savari
	var sp: Vector2 = J.spots["savari"]
	player.x = sp.x; player.z = sp.y; _sim(2)
	var pi = pick_interaction()
	out.append("prompt at stand: %s" % (pi["label"] if pi != null else "none"))
	action(); _close_dialog(); _sim(2)
	out.append("savari stage: %s" % J.active["stage"])
	var rk = missions.nearest_free("rickshaw")
	enter_vehicle(rk); _sim(3)
	for f in 3:
		var a: Dictionary = J.active
		rk.x = a["px"] + 2.0; rk.z = a["pz"]; rk.speed = 0.0; rk.vel = Vector2.ZERO; _sim(3)
		var d: Array = a["dest"]
		rk.x = d[1]; rk.z = d[2]; rk.speed = 0.0; rk.vel = Vector2.ZERO; _sim(3)
		out.append("fare %d: stage=%s money=%d streak=%d" % [f + 1, J.active["stage"], money, J.stats["savari"]["streak"]])
		_sim(90)
	exit_vehicle(true)
	for i in 800:
		_process(0.02)
		if J.active == null:
			break
	out.append("savari quit: active=%s stats=%s" % [J.active != null, J.stats["savari"]])
	# naan delivery: an on-time round, then a round that goes cold
	for round in 2:
		var ns: Vector2 = J.spots["naan"]
		if player.vehicle == null:
			player.x = ns.x; player.z = ns.y
		else:
			player.vehicle.x = ns.x; player.vehicle.z = ns.y; player.vehicle.speed = 0.0
		_sim(2)
		pi = pick_interaction()
		out.append("prompt at tandoor: %s" % (pi["label"] if pi != null else "none"))
		action(); _close_dialog(); _sim(2)
		out.append("naan round %d: drops=%d timer=%.0f" % [round + 1, J.drops.size(), J.active["timer"]])
		if player.vehicle == null:
			var bk = missions.nearest_free("bike")
			out.append("bike near tandoor: %.1f m" % U.dist(bk.x, bk.z, ns.x, ns.y))
			enter_vehicle(bk); _sim(2)
		if round == 1:
			J.active["timer"] = 0.01; _sim(3)
		else:
			for dr in J.drops.duplicate():
				player.vehicle.x = dr["x"] + 3.0; player.vehicle.z = dr["z"]; player.vehicle.speed = 0.0; player.vehicle.vel = Vector2.ZERO
				_sim(3)
		out.append("naan after round %d: active=%s money=%d stats=%s" % [round + 1, J.active != null, money, J.stats["naan"]])
	exit_vehicle(true); _sim(2)
	# chai tray on foot, then a spilled tray
	for round in 2:
		var cs: Vector2 = J.spots["chai"]
		player.x = cs.x; player.z = cs.y; _sim(2)
		pi = pick_interaction()
		out.append("prompt at dhaba: %s" % (pi["label"] if pi != null else "none"))
		action(); _close_dialog(); _sim(2)
		out.append("chai round %d: cups=%d timer=%.0f" % [round + 1, J.drops.size(), J.active["timer"]])
		if round == 1:
			J.active["tray"] = 0.01; player.vx = 6.0; _sim(1)
		else:
			for dr in J.drops.duplicate():
				player.x = dr["x"] + 1.0; player.z = dr["z"]; _sim(3)
		out.append("chai after round %d: active=%s money=%d stats=%s" % [round + 1, J.active != null, money, J.stats["chai"]])
	save()
	var sv = U.load_json(SAVE_PATH)
	out.append("saved jobs: %s" % (sv["jobs"] if sv != null else "none"))
	for l in out:
		print("TEST ", l)
	get_tree().quit()

## Driving check: launch, top speed, cornering, a handbrake slide and a wall hit for every vehicle type.
func _run_drive_test() -> void:
	for t in ["car", "rickshaw", "bike", "truck"]:
		var v = vehicles.add(t, -235.0, 100.0, PI / 2.0)  # long straight road along +x
		var dt := 1.0 / 60.0
		var t60 := -1.0
		for i in 600:
			vehicles.drive(v, {"thr": 1.0, "steer": 0.0, "brake": false}, dt)
			if t60 < 0.0 and v.speed > 13.9:
				t60 = i * dt
		var top: float = v.speed
		var h0: float = v.heading
		for i in 60:
			vehicles.drive(v, {"thr": 1.0, "steer": 1.0, "brake": false}, dt)
		var turn: float = rad_to_deg(absf(angle_difference(h0, v.heading)))
		var max_slip := 0.0
		for i in 60:
			vehicles.drive(v, {"thr": 0.3, "steer": 1.0, "brake": true}, dt)
			max_slip = maxf(max_slip, absf(v.slip))
		var stop_t := 0.0
		while v.speed > 0.5 and stop_t < 10.0:
			vehicles.drive(v, {"thr": -1.0, "steer": 0.0, "brake": false}, dt)
			stop_t += dt
		print("TEST drive %s: 0-50km/h %.1fs, top %.0f km/h, 1s full-lock turn %.0f deg, handbrake slide %.1f m/s, stop %.1fs" % [t, t60, top * 3.6, turn, max_slip, stop_t])
		v.node.queue_free()
		vehicles.list.erase(v)
	get_tree().quit()

## Shop check: buy a car, upgrade and respray it at the garage, then save and load it back.
func _run_shop_test() -> void:
	money = 20000
	shops.open_showroom()
	print("TEST showroom items: ", hud.menu_items.size(), " open=", hud.menu_open)
	shops.buy("mini_17", 6000)
	var v = null
	for c in vehicles.list:
		if c.has_meta("owned"):
			v = c
	print("TEST bought: ", v != null, " money=", money, " owned=", shops.owned.size())
	var max0: float = v.def["max"]
	enter_vehicle(v)
	shops.open_garage()
	print("TEST garage items: ", hud.menu_items.size())
	shops.upgrade(v, "engine"); shops.upgrade(v, "engine"); shops.upgrade(v, "tyres")
	shops.paint(v, "b71c1c")
	print("TEST upgraded: max %.1f -> %.1f grip %.2f money=%d color=%s" % [max0, v.def["max"], v.def["grip_mult"], money, shops.owned[0]["color"]])
	save()
	var d = U.load_json(SAVE_PATH)
	shops.load_state(d["owned"])
	var v2 = null
	for c in vehicles.list:
		if c.has_meta("owned"):
			v2 = c
	print("TEST reloaded: ", v2 != null, " engine=", v2.get_meta("owned")["upg"]["engine"], " max=%.1f" % v2.def["max"])
	get_tree().quit()

