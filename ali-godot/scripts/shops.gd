class_name Shops
extends RefCounted
## Sitara Motors (car showroom) and Ustad Pappu Garage (upgrades and respray), both on the north edge of the
## Minar park along the main road. Bought vehicles are owned: they are saved with their upgrades and colour and
## wait at the showroom forecourt (or wherever Ali last left them) when the game is loaded.

const SHOWROOM := Vector3(152.0, 0.0, -93.0)   # forecourt centre
const GARAGE := Vector3(56.0, 0.0, -93.0)
## model name -> price. All names are made up; no real makes, badges or logos.
const STOCK := [["bike_11", 2000], ["rickshaw_0", 3500], ["mini_17", 6000], ["hatch_20", 8000], ["van_23", 10000], ["car_8", 15000]]
const UPGRADES := {
	"engine": {"name": "Engine tuning", "ur": "Injan", "max": 3, "price": [800, 1600, 3000]},
	"brakes": {"name": "Brakes", "ur": "Brake", "max": 2, "price": [500, 1200]},
	"tyres": {"name": "Tyres and suspension", "ur": "Tyre", "max": 2, "price": [600, 1400]},
}
const PAINTS := [["Safaid · White", "f4f4f0"], ["Lal · Red", "b71c1c"], ["Neela · Blue", "1e4fa0"], ["Hara · Green", "1f7a3a"],
	["Kaala · Black", "1c1c1c"], ["Chandi · Silver", "b9bec3"], ["Peela · Yellow", "f2b705"], ["Maroon", "6d1a2a"]]
const PAINT_PRICE := 400

var game
var owned: Array = []      # [{model, upg: {engine, brakes, tyres}, color, x, z, h}]
var displays: Array = []   # showroom cars on the forecourt

func setup(parent: Node3D, g) -> void:
	game = g
	var root := Node3D.new()
	root.name = "Shops"
	parent.add_child(root)
	_build_showroom(root)
	_build_garage(root)

# ---------------- buildings ----------------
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

func _box(root: Node3D, c: Vector3, size: Vector3, m: Material, collide: bool = false) -> void:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = m
	mi.position = c
	root.add_child(mi)
	if collide:
		game.W.add(["b", c.x - size.x / 2.0, c.x + size.x / 2.0, c.z - size.z / 2.0, c.z + size.z / 2.0, "b"])

func _sign(root: Node3D, pos: Vector3, ur: String, en: String, bg: Color, w: float) -> void:
	_box(root, pos, Vector3(w, 1.5, 0.12), _mat(bg, 0.5))
	var hud = game.hud
	for k in 2:
		var lb := Label3D.new()
		lb.text = ur if k == 0 else en
		lb.font = hud.f_urdu if k == 0 else hud.f_xbold
		lb.font_size = 96 if k == 0 else 64
		lb.pixel_size = 0.006
		lb.modulate = Color("ffcc00") if k == 0 else Color.WHITE
		lb.outline_size = 0
		lb.position = pos + Vector3(0, 0.25 if k == 0 else -0.45, -0.07)
		lb.rotation.y = PI
		root.add_child(lb)

func _build_showroom(root: Node3D) -> void:
	var c := SHOWROOM
	_box(root, c + Vector3(0, 0.07, 0), Vector3(22, 0.14, 15), _mat(Color("d8d2c4"), 0.6, "tiles", 0.5))
	# glass showroom behind the forecourt (park side), open to the road
	var b := c + Vector3(0, 0, -11.5)
	var wall := _mat(Color("eeeae2"), 0.7, "plain", 0.4)
	_box(root, b + Vector3(0, 2.6, -3.6), Vector3(18, 5.2, 0.3), wall, true)
	_box(root, b + Vector3(-8.85, 2.6, 0), Vector3(0.3, 5.2, 7.5), wall, true)
	_box(root, b + Vector3(8.85, 2.6, 0), Vector3(0.3, 5.2, 7.5), wall, true)
	_box(root, b + Vector3(0, 5.35, 0), Vector3(18.4, 0.3, 7.8), _mat(Color("3a3f44"), 0.4))
	var glass := StandardMaterial3D.new()
	glass.albedo_color = Color(0.1, 0.15, 0.18, 0.35)
	glass.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	glass.roughness = 0.03
	glass.metallic = 0.3
	_box(root, b + Vector3(0, 2.3, 3.6), Vector3(17.4, 4.6, 0.06), glass, true)
	for x in [-8.7, -4.35, 0.0, 4.35, 8.7]:
		_box(root, b + Vector3(x, 2.3, 3.6), Vector3(0.14, 4.6, 0.14), _mat(Color("2a2d31"), 0.4))
	_box(root, b + Vector3(0, 0.08, 0), Vector3(17.4, 0.16, 7.2), _mat(Color("f4f4f2"), 0.15, "marble", 0.5))
	_sign(root, b + Vector3(0, 6.3, 3.75), "ستارہ موٹرز", "SITARA MOTORS", Color("0b3d91"), 9.0)
	# flags and bunting posts
	for x in [-10.5, 10.5]:
		_box(root, c + Vector3(x, 2.5, 6.8), Vector3(0.12, 5.0, 0.12), _mat(Color("c8ccd0"), 0.3))
	# display cars on the forecourt, angled to the road
	var xs := [-7.5, -2.5, 2.5, 7.5]
	var picks := ["mini_18", "hatch_21", "van_24", "car_7"]
	for i in 4:
		var v = game.vehicles.add(str(game.vehicles.model_meta[picks[i]]["type"]), c.x + xs[i], c.z - 1.5, 0.35 * (1 if i % 2 else -1), -1, false, picks[i])
		v.parked = true
		v.occupied = true   # display only: can't be driven off
		displays.append(v)

func _build_garage(root: Node3D) -> void:
	var c := GARAGE
	_box(root, c + Vector3(0, 0.07, 0), Vector3(20, 0.14, 15), _mat(Color("8a8278"), 0.95, "asphalt", 0.5))
	var b := c + Vector3(0, 0, -11.5)
	var wall := _mat(Color("c9b48f"), 0.9, "brick", 0.35)
	_box(root, b + Vector3(0, 2.5, -3.6), Vector3(16, 5.0, 0.3), wall, true)
	_box(root, b + Vector3(-7.85, 2.5, 0), Vector3(0.3, 5.0, 7.5), wall, true)
	_box(root, b + Vector3(7.85, 2.5, 0), Vector3(0.3, 5.0, 7.5), wall, true)
	_box(root, b + Vector3(0, 5.15, 0), Vector3(16.4, 0.3, 7.8), _mat(Color("5d5348"), 0.8))
	_box(root, b + Vector3(0, 0.05, 0), Vector3(15.4, 0.1, 7.2), _mat(Color("4a4744"), 0.9))
	# half-open rolling shutter, workbench, tyre stacks, oil drums, a car lift
	_box(root, b + Vector3(0, 4.4, 3.6), Vector3(15.4, 1.2, 0.08), _mat(Color("7f8a8f"), 0.5))
	_box(root, b + Vector3(-5.5, 0.5, -2.9), Vector3(3.2, 1.0, 0.9), _mat(Color("5a3b22"), 0.8))
	for k in 4:
		for j in 3:
			var t := MeshInstance3D.new()
			var tm := CylinderMesh.new()
			tm.top_radius = 0.33; tm.bottom_radius = 0.33; tm.height = 0.22
			t.mesh = tm
			t.material_override = _mat(Color("171717"), 0.9)
			t.position = b + Vector3(5.6 + (k % 2) * 0.8, 0.11 + j * 0.23, -2.6 + (k / 2) * 0.8)
			root.add_child(t)
	for k in 3:
		var d := MeshInstance3D.new()
		var dm := CylinderMesh.new()
		dm.top_radius = 0.29; dm.bottom_radius = 0.29; dm.height = 0.9
		d.mesh = dm
		d.material_override = _mat([Color("1e5fb8"), Color("b71c1c"), Color("2e7d32")][k], 0.5)
		d.position = b + Vector3(-7.0 + k * 0.65, 0.45, 2.4)
		root.add_child(d)
	for x in [-1.3, 1.3]:
		_box(root, c + Vector3(x, 0.25, -4.5), Vector3(0.5, 0.36, 4.2), _mat(Color("c62828"), 0.5))
	_sign(root, b + Vector3(0, 6.1, 3.75), "استاد پپو گیراج", "USTAD PAPPU GARAGE", Color("b71c1c"), 9.5)

# ---------------- interactions ----------------
func interactions() -> Array:
	var out: Array = []
	out.append({"x": SHOWROOM.x, "z": SHOWROOM.z + 3.0, "r": 6.0, "label": "Gaari khareedo · Buy a vehicle", "act": open_showroom, "veh": false})
	out.append({"x": GARAGE.x, "z": GARAGE.z, "r": 7.0, "label": "Gaari tune karao · Garage", "act": open_garage, "veh": true})
	return out

func _name(model: String) -> String:
	var meta: Dictionary = game.vehicles.model_meta.get(model, {})
	var st := str(meta.get("style", meta.get("type", "")))
	return str(game.vehicles.MODEL_NAMES.get(st, model))

func _owns(model: String) -> bool:
	for o in owned:
		if o["model"] == model:
			return true
	return false

func open_showroom() -> void:
	var items: Array = []
	for s in STOCK:
		var m: String = s[0]
		var have := _owns(m)
		items.append({"label": _name(m) + ("   (aap ki hai · owned)" if have else ""), "price": -1 if have else int(s[1]),
			"act": buy.bind(m, int(s[1])), "enabled": not have})
	game.hud.show_menu("Sitara Motors", "Nayi gaari khareedo · Buy a vehicle   ·   Aap ke paas Rs %s" % game.hud._fmt(game.money), items)

func buy(model: String, price: int) -> void:
	if game.money < price:
		game.hud.toast("Paise kam hain!", "Kuch kamao pehle · Not enough rupees", Color("d7263d"))
		return
	game.add_money(-price)
	var spot := Vector2(SHOWROOM.x - 8.0 + 4.0 * (owned.size() % 5), SHOWROOM.z + 4.5)
	var o := {"model": model, "upg": {"engine": 0, "brakes": 0, "tyres": 0}, "color": "", "x": spot.x, "z": spot.y, "h": PI / 2.0}
	owned.append(o)
	var v = _spawn(o)
	game.hud.close_menu()
	game.audio.play("mission_win", 0.7)
	game.hud.toast("Mubarak ho!", "%s ab aap ki hai · is yours" % _name(model), Color("0b3d91"))
	game.save()
	return

func _spawn(o: Dictionary):
	var meta: Dictionary = game.vehicles.model_meta[o["model"]]
	var v = game.vehicles.add(str(meta["type"]), float(o["x"]), float(o["z"]), float(o["h"]), -1, false, o["model"])
	v.set_meta("owned", o)
	apply(v)
	return v

## Engine, brakes and tyres change the handling; colour respray is per car.
func apply(v) -> void:
	if not v.has_meta("owned"):
		return
	var o: Dictionary = v.get_meta("owned")
	var u: Dictionary = o["upg"]
	v.def = v.def.duplicate()
	var base: Dictionary = v.get_meta("base_def") if v.has_meta("base_def") else v.def.duplicate()
	v.set_meta("base_def", base)
	v.def["max"] = float(base["max"]) * (1.0 + 0.12 * int(u.get("engine", 0)))
	v.def["accel"] = float(base["accel"]) * (1.0 + 0.18 * int(u.get("engine", 0)))
	v.def["brake"] = float(base["brake"]) * (1.0 + 0.25 * int(u.get("brakes", 0)))
	v.def["grip_mult"] = 1.0 + 0.18 * int(u.get("tyres", 0))
	v.def["turn"] = float(base["turn"]) * (1.0 + 0.06 * int(u.get("tyres", 0)))
	if str(o.get("color", "")) != "":
		game.vehicles.repaint(v, Color.html(str(o["color"])))

func open_garage() -> void:
	var v = game.player.vehicle
	if v == null:
		game.hud.toast("Gaari le kar aao", "Bring a vehicle into the garage", Color("b71c1c"))
		return
	if not v.has_meta("owned"):
		game.hud.say(func() -> Vector3: return Vector3(GARAGE.x, 2.4, GARAGE.z - 9.0), "Ye gaari aap ki nahi, beta!", "This car isn't yours, son!")
		return
	var o: Dictionary = v.get_meta("owned")
	var items: Array = []
	for k in UPGRADES:
		var U_: Dictionary = UPGRADES[k]
		var lv := int(o["upg"].get(k, 0))
		if lv >= int(U_["max"]):
			items.append({"label": "%s · %s   (full)" % [U_["ur"], U_["name"]], "price": -1, "act": func(): pass, "enabled": false})
		else:
			items.append({"label": "%s · %s  level %d" % [U_["ur"], U_["name"], lv + 1], "price": int(U_["price"][lv]), "act": upgrade.bind(v, k), "enabled": true})
	items.append({"label": "Naya rang · Respray", "price": PAINT_PRICE, "act": open_paint.bind(v), "enabled": true})
	game.hud.show_menu("Ustad Pappu Garage", "%s   ·   Aap ke paas Rs %s" % [_name(v.model), game.hud._fmt(game.money)], items)

func upgrade(v, k: String) -> void:
	var o: Dictionary = v.get_meta("owned")
	var lv := int(o["upg"].get(k, 0))
	var price := int(UPGRADES[k]["price"][lv])
	if game.money < price:
		game.hud.toast("Paise kam hain!", "Kuch kamao pehle · Not enough rupees", Color("d7263d"))
		return
	game.add_money(-price)
	o["upg"][k] = lv + 1
	apply(v)
	game.audio.play("coins", 0.8)
	game.hud.toast("Kaam ho gaya!", "%s level %d" % [UPGRADES[k]["name"], lv + 1], Color("b71c1c"))
	game.save()
	open_garage()

func open_paint(v) -> void:
	var items: Array = []
	for p in PAINTS:
		items.append({"label": p[0], "price": PAINT_PRICE, "act": paint.bind(v, str(p[1])), "enabled": true})
	game.hud.show_menu("Naya rang · Respray", "Rang chuno · Pick a colour", items)

func paint(v, hex: String) -> void:
	if game.money < PAINT_PRICE:
		game.hud.toast("Paise kam hain!", "Kuch kamao pehle · Not enough rupees", Color("d7263d"))
		return
	game.add_money(-PAINT_PRICE)
	var o: Dictionary = v.get_meta("owned")
	o["color"] = hex
	apply(v)
	game.audio.play("coins", 0.8)
	game.save()
	open_garage()

# ---------------- save / load ----------------
func save_state() -> Array:
	for v in game.vehicles.list:
		if v.has_meta("owned"):
			var o: Dictionary = v.get_meta("owned")
			o["x"] = v.x; o["z"] = v.z; o["h"] = v.heading
	return owned

func load_state(list: Array) -> void:
	for v in game.vehicles.list.duplicate():
		if v.has_meta("owned"):
			v.node.queue_free()
			game.vehicles.list.erase(v)
	owned = []
	for o in list:
		if game.vehicles.model_meta.has(str(o.get("model", ""))):
			var d: Dictionary = o
			if not d.has("upg"):
				d["upg"] = {}
			var fs: Vector2 = game.W.free_spot(float(d.get("x", SHOWROOM.x)), float(d.get("z", SHOWROOM.z + 4.5)), 1.2)
			d["x"] = fs.x; d["z"] = fs.y
			owned.append(d)
			_spawn(d)
