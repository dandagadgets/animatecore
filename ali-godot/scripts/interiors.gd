class_name Interiors
extends RefCounted
## Enterable buildings. 80 % of the city's buildings get a wooden street door; pressing E there takes Ali into one of
## a few furnished interiors (a family home, a shop, a bethak/sitting room, a tailor's room), and the inside door
## brings him back to the street. Interiors are built once, far away from the city, as in many open-world games.

const ORIGIN := Vector3(2000.0, 0.0, 2000.0)
const ROOM := Vector3(9.0, 3.3, 7.0)
const KINDS := ["ghar", "dukaan", "bethak", "ghar2"]
const NAMES := {"ghar": "Ghar · Home", "dukaan": "Dukaan · Shop", "bethak": "Bethak · Sitting room", "ghar2": "Ghar · Home"}

var game
var W
var doors: Array = []        # [Vector2 outside point, heading into building, kind index]
var rooms: Array = []        # per kind: {"spawn": Vector2, "exit": Vector2}
var inside := false
var back_to := Vector3.ZERO  # x, z, heading outside
var fan_blades: Array = []
var grid := {}               # 10 m cell -> door indices

func setup(parent: Node3D, g) -> void:
	game = g
	W = g.W
	var root := Node3D.new()
	root.name = "Interiors"
	parent.add_child(root)
	_place_doors(root)
	for k in KINDS.size():
		_build_room(root, k)

# ---------------- doors on the street side of 80 % of buildings ----------------
func _road_dist(x: float, z: float) -> float:
	var best := 1e9
	for s in W.data["roadSegs"]:
		var a := Vector2(s[0], s[1])
		var b := Vector2(s[2], s[3])
		var p := Vector2(x, z)
		var ab := b - a
		var t := clampf((p - a).dot(ab) / maxf(ab.length_squared(), 0.0001), 0.0, 1.0)
		best = minf(best, p.distance_to(a + ab * t))
	return best

func _place_doors(root: Node3D) -> void:
	var d = U.load_json("res://assets/data/facades.json")
	if d == null:
		return
	var xf: Array = []
	var i := -1
	for f in d["facades"]:
		i += 1
		var cx: float = f[0]; var w: float = f[3]; var h: float = f[4]; var dd: float = f[5]; var cz: float = f[2]
		if h < 4.0 or w < 4.0 or dd < 4.0:
			continue
		if (i * 7919) % 10 >= 8:      # 80 % of buildings
			continue
		var faces := [[Vector2(cx + w / 2.0, cz), Vector2(1, 0), dd], [Vector2(cx - w / 2.0, cz), Vector2(-1, 0), dd],
			[Vector2(cx, cz + dd / 2.0), Vector2(0, 1), w], [Vector2(cx, cz - dd / 2.0), Vector2(0, -1), w]]
		faces.sort_custom(func(a, b): return _road_dist(a[0].x + a[1].x * 2.0, a[0].y + a[1].y * 2.0) < _road_dist(b[0].x + b[1].x * 2.0, b[0].y + b[1].y * 2.0))
		for fc in faces:
			var c: Vector2 = fc[0]
			var n: Vector2 = fc[1]
			var along := Vector2(-n.y, n.x)
			# keep clear of the building's corners and of anything standing in front of the door
			var off := along * (float(fc[2]) * 0.18 * (1.0 if i % 2 else -1.0))
			var out := c + off + n * 0.9
			if W.blocked(out.x, out.y, 0.35):
				continue
			var kind := (i * 31) % KINDS.size()
			var di := doors.size()
			doors.append([out, atan2(-n.x, -n.y), kind])
			var key := Vector2i(floori(out.x / 10.0), floori(out.y / 10.0))
			if not grid.has(key):
				grid[key] = []
			grid[key].append(di)
			var p3 := Vector3(c.x + off.x + n.x * 0.05, 1.15, c.y + off.y + n.y * 0.05)
			xf.append(Transform3D(Basis(Vector3(-n.y, 0, n.x) * 1.25, Vector3(0, 2.3, 0), Vector3(n.x, 0, n.y) * 0.1), p3))
			break
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var bm := BoxMesh.new()
	bm.size = Vector3.ONE
	mm.mesh = bm
	mm.instance_count = xf.size()
	for k in xf.size():
		mm.set_instance_transform(k, xf[k])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = _door_mat()
	root.add_child(mi)
	print("INTERIORS doors ", doors.size())

func _door_mat() -> StandardMaterial3D:
	# carved wooden door: two leaves with panels and a brass knocker, drawn once
	var img := Image.create(128, 256, false, Image.FORMAT_RGBA8)
	for y in 256:
		for x in 128:
			var wood := 0.32 + 0.06 * sin(y * 0.35 + sin(x * 0.2) * 2.0) + 0.03 * sin(x * 1.7)
			var c := Color(wood * 1.25, wood * 0.8, wood * 0.45)
			var lx := x % 64
			var panel := (lx > 10 and lx < 54) and ((y > 18 and y < 112) or (y > 136 and y < 238))
			if not panel:
				c = c.darkened(0.25)
			if x == 63 or x == 64 or x < 3 or x > 124 or y < 3 or y > 252:
				c = Color(0.12, 0.07, 0.04)
			if (Vector2(x, y) - Vector2(56, 128)).length() < 4.0 or (Vector2(x, y) - Vector2(72, 128)).length() < 4.0:
				c = Color(0.85, 0.65, 0.25)
			img.set_pixel(x, y, c)
	img.generate_mipmaps()
	var m := StandardMaterial3D.new()
	m.albedo_texture = ImageTexture.create_from_image(img)
	m.roughness = 0.7
	m.uv1_triplanar = false
	return m

# ---------------- rooms ----------------
func _mat(col: Color, rough: float = 0.8, tex: String = "", scale: float = 1.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = rough
	if tex != "":
		m.albedo_texture = load("res://assets/textures/photo/%s_diff.jpg" % tex)
		m.normal_enabled = true
		m.normal_texture = load("res://assets/textures/photo/%s_nor.jpg" % tex)
		m.uv1_triplanar = true
		m.uv1_scale = Vector3.ONE * scale
	return m

func _box(root: Node3D, c: Vector3, size: Vector3, m: Material, collide: bool = false) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = m
	mi.position = c
	root.add_child(mi)
	if collide:
		W.add(["b", c.x - size.x / 2.0, c.x + size.x / 2.0, c.z - size.z / 2.0, c.z + size.z / 2.0, "b"])
	return mi

func _cyl(root: Node3D, c: Vector3, r: float, h: float, m: Material) -> void:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = r; cm.bottom_radius = r; cm.height = h
	mi.mesh = cm
	mi.material_override = m
	mi.position = c
	root.add_child(mi)

func _build_room(root: Node3D, k: int) -> void:
	var kind: String = KINDS[k]
	var o := ORIGIN + Vector3(k * 30.0, 0, 0)
	var r := Node3D.new()
	r.name = "room_" + kind
	root.add_child(r)
	var hx := ROOM.x / 2.0
	var hz := ROOM.z / 2.0
	var wall_col: Color = [Color("e9dcc4"), Color("d6e4dc"), Color("efe2c8"), Color("dfe3ef")][k]
	var wall := _mat(wall_col, 0.9, "plain", 0.5)
	var floor_m := _mat(Color("c9b79c"), 0.6, "tiles", 0.6) if kind != "bethak" else _mat(Color("d8d4cc"), 0.3, "marble", 0.6)
	_box(r, o + Vector3(0, -0.05, 0), Vector3(ROOM.x, 0.1, ROOM.z), floor_m)
	_box(r, o + Vector3(0, ROOM.y + 0.05, 0), Vector3(ROOM.x, 0.1, ROOM.z), _mat(Color("f4f1ea"), 0.9))
	_box(r, o + Vector3(0, ROOM.y / 2.0, -hz - 0.1), Vector3(ROOM.x, ROOM.y, 0.2), wall, true)
	_box(r, o + Vector3(-hx - 0.1, ROOM.y / 2.0, 0), Vector3(0.2, ROOM.y, ROOM.z), wall, true)
	_box(r, o + Vector3(hx + 0.1, ROOM.y / 2.0, 0), Vector3(0.2, ROOM.y, ROOM.z), wall, true)
	# front wall with the door (door at +z, slightly right of centre)
	_box(r, o + Vector3(-hx / 2.0 - 0.4, ROOM.y / 2.0, hz + 0.1), Vector3(hx - 0.8 + 0.0, ROOM.y, 0.2), wall, true)
	_box(r, o + Vector3(hx / 2.0 + 0.4, ROOM.y / 2.0, hz + 0.1), Vector3(hx - 0.8 + 0.0, ROOM.y, 0.2), wall, true)
	_box(r, o + Vector3(0, ROOM.y - 0.45, hz + 0.1), Vector3(1.6, 0.9, 0.2), wall)
	var door := _box(r, o + Vector3(0, 1.2, hz + 0.16), Vector3(1.3, 2.4, 0.08), _door_mat())
	W.add(["b", o.x - 0.8, o.x + 0.8, o.z + hz, o.z + hz + 0.4, "b"])
	# skirting and a window with daylight on the back wall
	var trim := _mat(Color("6b4a2f"), 0.6)
	_box(r, o + Vector3(0, 0.08, -hz + 0.02), Vector3(ROOM.x, 0.16, 0.04), trim)
	var glow := StandardMaterial3D.new()
	glow.albedo_color = Color(0.85, 0.9, 1.0)
	glow.emission_enabled = true
	glow.emission = Color(0.85, 0.92, 1.0)
	glow.emission_energy_multiplier = 1.6
	_box(r, o + Vector3(-2.0, 1.9, -hz + 0.01), Vector3(1.6, 1.3, 0.02), glow)
	for x in [-2.6, -2.0, -1.4]:
		_box(r, o + Vector3(x, 1.9, -hz + 0.04), Vector3(0.04, 1.3, 0.04), _mat(Color("2a2a2a"), 0.5))
	# light: warm bulb + soft fill
	var lamp := OmniLight3D.new()
	lamp.position = o + Vector3(0, ROOM.y - 0.5, 0)
	lamp.light_color = Color("ffe2b0")
	lamp.light_energy = 2.2
	lamp.omni_range = 9.0
	lamp.shadow_enabled = true
	r.add_child(lamp)
	var fill := OmniLight3D.new()
	fill.position = o + Vector3(-2.0, 1.9, -hz + 1.2)
	fill.light_color = Color("cfe0ff")
	fill.light_energy = 0.9
	fill.omni_range = 6.0
	r.add_child(fill)
	# ceiling fan
	var fan := Node3D.new()
	fan.position = o + Vector3(0.5, ROOM.y - 0.35, 0.3)
	r.add_child(fan)
	_cyl(fan, Vector3(0, 0.15, 0), 0.03, 0.3, _mat(Color("444444"), 0.4))
	_cyl(fan, Vector3.ZERO, 0.12, 0.1, _mat(Color("8c8c8c"), 0.4))
	for a in 3:
		var bl := MeshInstance3D.new()
		var bbm := BoxMesh.new()
		bbm.size = Vector3(0.7, 0.02, 0.13)
		bl.mesh = bbm
		bl.material_override = _mat(Color("8c8c8c"), 0.4)
		bl.position = Vector3(cos(a * TAU / 3.0) * 0.42, 0, sin(a * TAU / 3.0) * 0.42)
		bl.rotation.y = -a * TAU / 3.0
		fan.add_child(bl)
	fan_blades.append(fan)
	var wood := _mat(Color("7a4b2a"), 0.6, "wood", 1.0)
	var cloth := _mat([Color("b71c1c"), Color("1e4fa0"), Color("6a1b9a"), Color("00796b")][k], 0.9)
	match kind:
		"ghar", "ghar2":
			# charpai, rug, sofa, TV on a table, a cupboard, family picture
			_box(r, o + Vector3(2.4, 0.45, -1.8), Vector3(2.0, 0.08, 1.0), _mat(Color("d8c49a"), 0.95), true)
			for p in [Vector2(1.45, -2.25), Vector2(3.35, -2.25), Vector2(1.45, -1.35), Vector2(3.35, -1.35)]:
				_box(r, o + Vector3(p.x, 0.22, p.y), Vector3(0.08, 0.44, 0.08), wood)
			_box(r, o + Vector3(0, 0.01, 0.6), Vector3(3.2, 0.02, 2.2), cloth)
			_box(r, o + Vector3(-3.2, 0.4, 0.8), Vector3(0.9, 0.8, 2.2), cloth, true)
			_box(r, o + Vector3(1.0, 0.35, 2.6), Vector3(1.6, 0.7, 0.5), wood, true)
			_box(r, o + Vector3(1.0, 1.0, 2.6), Vector3(1.1, 0.65, 0.08), _mat(Color("101010"), 0.2))
			_box(r, o + Vector3(-3.6, 1.0, -2.7), Vector3(1.4, 2.0, 0.6), wood, true)
			_box(r, o + Vector3(1.5, 2.1, -hz + 0.03), Vector3(0.7, 0.5, 0.03), _mat(Color("c9a227"), 0.4))
		"dukaan":
			# shelves of goods, a counter with a till, sacks of rice and lentils
			for y in [0.4, 1.0, 1.6, 2.2]:
				_box(r, o + Vector3(0, y, -hz + 0.35), Vector3(7.5, 0.05, 0.6), wood)
				for j in 18:
					var bc: Color = [Color("e6007e"), Color("ffcc00"), Color("00a19a"), Color("ff6a00"), Color("2b59c3"), Color("f4f4f0")][(j + int(y * 10)) % 6]
					_box(r, o + Vector3(-3.4 + j * 0.4, y + 0.17, -hz + 0.35), Vector3(0.28, 0.3, 0.3), _mat(bc, 0.6))
			_box(r, o + Vector3(1.6, 0.5, -0.4), Vector3(3.0, 1.0, 0.8), wood, true)
			_box(r, o + Vector3(2.4, 1.1, -0.4), Vector3(0.45, 0.2, 0.35), _mat(Color("2a2a2a"), 0.4))
			for j in 4:
				_cyl(r, o + Vector3(-3.4 + j * 0.65, 0.35, 1.4), 0.28, 0.7, _mat(Color("cdb78c"), 0.95))
			W.add(["b", o.x - 3.75, o.x - 1.2, o.z + 1.1, o.z + 1.7, "b"])
			W.add(["b", o.x - hx, o.x + hx, o.z - hz, o.z - hz + 0.7, "b"])
			game.npcs.add_static("ped_%d" % (17 + k), 1.0, o.x + 1.6, o.z - 1.2, 0.0, "idle",
				[["Aaiye, kya chahiye?", "Welcome, what do you need?"], ["Aaj sab kuch taaza hai!", "Everything's fresh today!"]])
		"bethak":
			# floor seating (gaddas with bolsters), low table with tea, a carpet and a wall hanging
			_box(r, o + Vector3(0, 0.01, -0.4), Vector3(6.0, 0.02, 4.0), _mat(Color("8b1e2f"), 0.95))
			for x in [-2.5, -0.8, 0.9, 2.6]:
				_box(r, o + Vector3(x, 0.12, -2.8), Vector3(1.6, 0.24, 0.9), _mat(Color("e8dcc0"), 0.9), true)
				_cyl(r, o + Vector3(x, 0.4, -3.15), 0.18, 1.2, cloth)
			_box(r, o + Vector3(0, 0.25, -0.8), Vector3(1.6, 0.06, 0.9), wood, true)
			for x in [-0.4, 0.0, 0.4]:
				_cyl(r, o + Vector3(x, 0.33, -0.8), 0.04, 0.1, _mat(Color("f4f4f0"), 0.3))
			_box(r, o + Vector3(2.2, 2.0, -hz + 0.03), Vector3(1.8, 1.0, 0.03), _mat(Color("01411c"), 0.6))
			game.npcs.add_static("ustad" if k == 2 else "ped_20", 1.0, o.x - 2.5, o.z - 2.6, 0.0, "sit",
				[["Baitho beta, chai piyo.", "Sit down, son, have some tea."], ["Purane Lahore ki baat hi aur thi.", "Old Lahore was something else."]])
	rooms.append({"spawn": Vector2(o.x + 0.6, o.z + hz - 2.6), "exit": Vector2(o.x, o.z + hz - 0.5)})

# ---------------- entering and leaving ----------------
func update(dt: float) -> void:
	for f in fan_blades:
		(f as Node3D).rotation.y += dt * 9.0

func interactions() -> Array:
	var out: Array = []
	var p = game.player
	if p.vehicle != null:
		return out
	if inside:
		for i in rooms.size():
			var e: Vector2 = rooms[i]["exit"]
			out.append({"x": e.x, "z": e.y, "r": 1.6, "label": "Bahar jao · Go outside", "act": leave, "veh": false})
		return out
	var key := Vector2i(floori(p.x / 10.0), floori(p.z / 10.0))
	for dx in [-1, 0, 1]:
		for dz in [-1, 0, 1]:
			for di in grid.get(key + Vector2i(dx, dz), []):
				var dd: Array = doors[di]
				var dp: Vector2 = dd[0]
				out.append({"x": dp.x, "z": dp.y, "r": 2.2, "label": "Andar jao · %s" % NAMES[KINDS[dd[2]]], "act": enter.bind(di), "veh": false})
	return out

func enter(di: int) -> void:
	var dd: Array = doors[di]
	var p = game.player
	back_to = Vector3(dd[0].x, dd[0].y, dd[1] + PI)
	var room: Dictionary = rooms[dd[2]]
	var sp: Vector2 = room["spawn"]
	p.x = sp.x; p.z = sp.y; p.heading = PI
	p.vx = 0.0; p.vz = 0.0
	game.cam_yaw = PI
	game.cam_dist = 3.4
	game.cam_pitch = 0.5    # look down into the room
	inside = true
	_set_outdoor_fx(false)
	game.audio.play("coins", 0.25, 0.6)

func leave() -> void:
	var p = game.player
	p.x = back_to.x; p.z = back_to.y; p.heading = back_to.z
	game.cam_yaw = back_to.z
	game.cam_dist = 5.5
	game.cam_pitch = 0.3
	inside = false
	_set_outdoor_fx(true)

func _set_outdoor_fx(on: bool) -> void:
	if game.weather.rain_fx != null:
		game.weather.rain_fx.visible = on
